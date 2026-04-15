const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const DEFAULT_DB_PATH = path.join(process.cwd(), 'data', 'app.db');

let cachedDatabase = null;
let cachedDatabasePath = '';

function resolveDatabasePath(dbPath) {
  return path.resolve(dbPath || process.env.JOB_AGENT_DB_PATH || DEFAULT_DB_PATH);
}

function applyPragmas(db) {
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');
}

function migrateDatabase(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS candidate_profile (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      resume_file_path TEXT NOT NULL,
      full_name TEXT,
      location TEXT,
      email TEXT,
      phone TEXT,
      summary TEXT,
      experience_years_claimed INTEGER,
      raw_profile_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS candidate_skill (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      candidate_profile_id INTEGER NOT NULL,
      category TEXT NOT NULL,
      skill_name TEXT NOT NULL,
      source_text TEXT,
      FOREIGN KEY (candidate_profile_id) REFERENCES candidate_profile(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS candidate_education (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      candidate_profile_id INTEGER NOT NULL,
      degree TEXT,
      institution TEXT,
      location TEXT,
      graduation_year TEXT,
      source_json TEXT,
      FOREIGN KEY (candidate_profile_id) REFERENCES candidate_profile(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS candidate_experience (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      candidate_profile_id INTEGER NOT NULL,
      title TEXT,
      company TEXT,
      date_range TEXT,
      overview TEXT,
      highlights_json TEXT,
      source_json TEXT,
      FOREIGN KEY (candidate_profile_id) REFERENCES candidate_profile(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS job_posting (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      external_job_id TEXT,
      title TEXT,
      company_name TEXT,
      source_url TEXT NOT NULL,
      final_url TEXT,
      source_domain TEXT,
      final_domain TEXT,
      location_text TEXT,
      employment_type TEXT,
      description_text TEXT,
      posted_at_text TEXT,
      apply_flow_type TEXT,
      status TEXT NOT NULL DEFAULT 'discovered',
      raw_job_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS job_risk_assessment (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_posting_id INTEGER NOT NULL,
      decision TEXT NOT NULL,
      risk_score INTEGER NOT NULL,
      triggered_rules_json TEXT NOT NULL,
      source_assessment_json TEXT,
      review_notes TEXT,
      evaluation_json TEXT,
      evaluated_at TEXT NOT NULL,
      FOREIGN KEY (job_posting_id) REFERENCES job_posting(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS job_match_score (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_posting_id INTEGER NOT NULL,
      candidate_profile_id INTEGER NOT NULL,
      overall_score INTEGER NOT NULL,
      skill_overlap_score INTEGER,
      role_alignment_score INTEGER,
      seniority_score INTEGER,
      domain_relevance_score INTEGER,
      explanation_text TEXT,
      computed_at TEXT NOT NULL,
      FOREIGN KEY (job_posting_id) REFERENCES job_posting(id) ON DELETE CASCADE,
      FOREIGN KEY (candidate_profile_id) REFERENCES candidate_profile(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS application_plan (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_posting_id INTEGER NOT NULL,
      candidate_profile_id INTEGER NOT NULL,
      resume_file_path TEXT NOT NULL,
      supported_answers_json TEXT NOT NULL,
      manual_questions_json TEXT NOT NULL,
      plan_json TEXT,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (job_posting_id) REFERENCES job_posting(id) ON DELETE CASCADE,
      FOREIGN KEY (candidate_profile_id) REFERENCES candidate_profile(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS application_action (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      application_plan_id INTEGER NOT NULL,
      step_order INTEGER NOT NULL,
      action_type TEXT NOT NULL,
      target_selector TEXT,
      expected_verification TEXT,
      payload_json TEXT,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (application_plan_id) REFERENCES application_plan(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS workflow_checkpoint (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_posting_id INTEGER NOT NULL UNIQUE,
      state TEXT NOT NULL,
      last_completed_step TEXT,
      current_url TEXT,
      checkpoint_json TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (job_posting_id) REFERENCES job_posting(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS evidence_artifact (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_posting_id INTEGER NOT NULL,
      artifact_type TEXT NOT NULL,
      file_path TEXT NOT NULL,
      metadata_json TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (job_posting_id) REFERENCES job_posting(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS review_decision (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_posting_id INTEGER NOT NULL,
      decision TEXT NOT NULL,
      notes TEXT,
      decision_json TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (job_posting_id) REFERENCES job_posting(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_candidate_skill_profile_id ON candidate_skill(candidate_profile_id);
    CREATE INDEX IF NOT EXISTS idx_candidate_experience_profile_id ON candidate_experience(candidate_profile_id);
    CREATE INDEX IF NOT EXISTS idx_job_posting_source_domain ON job_posting(source_domain);
    CREATE INDEX IF NOT EXISTS idx_job_posting_final_domain ON job_posting(final_domain);
    CREATE INDEX IF NOT EXISTS idx_job_risk_assessment_job_posting_id ON job_risk_assessment(job_posting_id);
    CREATE INDEX IF NOT EXISTS idx_job_match_score_job_posting_id ON job_match_score(job_posting_id);
    CREATE INDEX IF NOT EXISTS idx_application_plan_job_posting_id ON application_plan(job_posting_id);
    CREATE INDEX IF NOT EXISTS idx_evidence_artifact_job_posting_id ON evidence_artifact(job_posting_id);
    CREATE INDEX IF NOT EXISTS idx_review_decision_job_posting_id ON review_decision(job_posting_id);
  `);
}

function initializeDatabase(options = {}) {
  const dbPath = resolveDatabasePath(options.dbPath);
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const db = new DatabaseSync(dbPath);
  applyPragmas(db);
  migrateDatabase(db);

  return { db, dbPath };
}

function getDatabase(options = {}) {
  const dbPath = resolveDatabasePath(options.dbPath);

  if (!options.fresh && cachedDatabase && cachedDatabasePath === dbPath) {
    return cachedDatabase;
  }

  if (!options.fresh && cachedDatabase && cachedDatabasePath !== dbPath) {
    cachedDatabase.close();
    cachedDatabase = null;
    cachedDatabasePath = '';
  }

  const { db } = initializeDatabase({ dbPath });

  if (!options.fresh) {
    cachedDatabase = db;
    cachedDatabasePath = dbPath;
  }

  return db;
}

function closeDatabase() {
  if (!cachedDatabase) {
    return;
  }

  cachedDatabase.close();
  cachedDatabase = null;
  cachedDatabasePath = '';
}

module.exports = {
  DEFAULT_DB_PATH,
  resolveDatabasePath,
  initializeDatabase,
  getDatabase,
  closeDatabase,
  migrateDatabase
};