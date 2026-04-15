function toJson(value) {
  return JSON.stringify(value ?? null);
}

function nowIso() {
  return new Date().toISOString();
}

function createJobPosting(db, job) {
  const timestamp = nowIso();
  const statement = db.prepare(`
    INSERT INTO job_posting (
      external_job_id,
      title,
      company_name,
      source_url,
      final_url,
      source_domain,
      final_domain,
      location_text,
      employment_type,
      description_text,
      posted_at_text,
      apply_flow_type,
      status,
      raw_job_json,
      created_at,
      updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const result = statement.run(
    job.externalJobId || null,
    job.title || null,
    job.companyName || null,
    job.sourceUrl,
    job.finalUrl || null,
    job.sourceDomain || null,
    job.finalDomain || null,
    job.locationText || null,
    job.employmentType || null,
    job.descriptionText || null,
    job.postedAtText || null,
    job.applyFlowType || null,
    job.status || 'discovered',
    toJson(job),
    timestamp,
    timestamp
  );

  return Number(result.lastInsertRowid);
}

function updateJobPostingContent(db, jobPostingId, job) {
  const timestamp = nowIso();
  db.prepare(
    `
      UPDATE job_posting
      SET external_job_id = ?,
          title = ?,
          company_name = ?,
          source_url = ?,
          final_url = ?,
          source_domain = ?,
          final_domain = ?,
          location_text = ?,
          employment_type = ?,
          description_text = ?,
          posted_at_text = ?,
          apply_flow_type = ?,
          raw_job_json = ?,
          updated_at = ?
      WHERE id = ?
    `
  ).run(
    job.externalJobId || null,
    job.title || null,
    job.companyName || null,
    job.sourceUrl,
    job.finalUrl || null,
    job.sourceDomain || null,
    job.finalDomain || null,
    job.locationText || null,
    job.employmentType || null,
    job.descriptionText || null,
    job.postedAtText || null,
    job.applyFlowType || null,
    toJson(job),
    timestamp,
    jobPostingId
  );

  return getJobPostingById(db, jobPostingId);
}

function updateJobPostingStatus(db, jobPostingId, status) {
  db.prepare('UPDATE job_posting SET status = ?, updated_at = ? WHERE id = ?').run(
    status,
    nowIso(),
    jobPostingId
  );

  return getJobPostingById(db, jobPostingId);
}

function findJobPostingByCanonicalUrl(db, sourceUrl, finalUrl) {
  const row = db
    .prepare(
      `
        SELECT * FROM job_posting
        WHERE source_url = ? OR final_url = ? OR source_url = ? OR final_url = ?
        ORDER BY id DESC
        LIMIT 1
      `
    )
    .get(sourceUrl || '', finalUrl || '', finalUrl || '', sourceUrl || '');

  return row ? getJobPostingById(db, row.id) : null;
}

function getJobPostingById(db, jobPostingId) {
  const row = db.prepare('SELECT * FROM job_posting WHERE id = ?').get(jobPostingId);
  if (!row) {
    return null;
  }

  return {
    id: row.id,
    external_job_id: row.external_job_id,
    title: row.title,
    company_name: row.company_name,
    source_url: row.source_url,
    final_url: row.final_url,
    source_domain: row.source_domain,
    final_domain: row.final_domain,
    location_text: row.location_text,
    employment_type: row.employment_type,
    description_text: row.description_text,
    posted_at_text: row.posted_at_text,
    apply_flow_type: row.apply_flow_type,
    status: row.status,
    raw_job_json: row.raw_job_json ? JSON.parse(row.raw_job_json) : null,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

function saveRiskAssessment(db, assessment) {
  const statement = db.prepare(`
    INSERT INTO job_risk_assessment (
      job_posting_id,
      decision,
      risk_score,
      triggered_rules_json,
      source_assessment_json,
      review_notes,
      evaluation_json,
      evaluated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const result = statement.run(
    assessment.jobPostingId,
    assessment.decision,
    assessment.riskScore,
    toJson(assessment.triggeredRules || []),
    toJson(assessment.sourceAssessment || null),
    assessment.reviewNotes || null,
    toJson(assessment.evaluation || null),
    assessment.evaluatedAt || nowIso()
  );

  return Number(result.lastInsertRowid);
}

function getLatestRiskAssessment(db, jobPostingId) {
  const row = db
    .prepare(
      'SELECT * FROM job_risk_assessment WHERE job_posting_id = ? ORDER BY id DESC LIMIT 1'
    )
    .get(jobPostingId);

  if (!row) {
    return null;
  }

  return {
    id: row.id,
    jobPostingId: row.job_posting_id,
    decision: row.decision,
    riskScore: row.risk_score,
    triggeredRules: row.triggered_rules_json ? JSON.parse(row.triggered_rules_json) : [],
    sourceAssessment: row.source_assessment_json ? JSON.parse(row.source_assessment_json) : null,
    reviewNotes: row.review_notes,
    evaluation: row.evaluation_json ? JSON.parse(row.evaluation_json) : null,
    evaluatedAt: row.evaluated_at
  };
}

function saveMatchScore(db, matchScore) {
  const statement = db.prepare(`
    INSERT INTO job_match_score (
      job_posting_id,
      candidate_profile_id,
      overall_score,
      skill_overlap_score,
      role_alignment_score,
      seniority_score,
      domain_relevance_score,
      explanation_text,
      computed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const result = statement.run(
    matchScore.jobPostingId,
    matchScore.candidateProfileId,
    matchScore.overallScore,
    matchScore.skillOverlapScore,
    matchScore.roleAlignmentScore,
    matchScore.seniorityScore,
    matchScore.domainRelevanceScore,
    matchScore.explanationText || null,
    matchScore.computedAt || nowIso()
  );

  return Number(result.lastInsertRowid);
}

function getLatestMatchScore(db, jobPostingId) {
  const row = db
    .prepare('SELECT * FROM job_match_score WHERE job_posting_id = ? ORDER BY id DESC LIMIT 1')
    .get(jobPostingId);

  if (!row) {
    return null;
  }

  return {
    id: row.id,
    jobPostingId: row.job_posting_id,
    candidateProfileId: row.candidate_profile_id,
    overallScore: row.overall_score,
    skillOverlapScore: row.skill_overlap_score,
    roleAlignmentScore: row.role_alignment_score,
    seniorityScore: row.seniority_score,
    domainRelevanceScore: row.domain_relevance_score,
    explanationText: row.explanation_text,
    computedAt: row.computed_at
  };
}

function saveReviewDecision(db, reviewDecision) {
  const statement = db.prepare(`
    INSERT INTO review_decision (
      job_posting_id,
      decision,
      notes,
      decision_json,
      created_at
    ) VALUES (?, ?, ?, ?, ?)
  `);

  const result = statement.run(
    reviewDecision.jobPostingId,
    reviewDecision.decision,
    reviewDecision.notes || null,
    toJson(reviewDecision),
    reviewDecision.createdAt || nowIso()
  );

  return Number(result.lastInsertRowid);
}

function getLatestReviewDecision(db, jobPostingId) {
  const row = db
    .prepare('SELECT * FROM review_decision WHERE job_posting_id = ? ORDER BY id DESC LIMIT 1')
    .get(jobPostingId);

  if (!row) {
    return null;
  }

  return {
    id: row.id,
    jobPostingId: row.job_posting_id,
    decision: row.decision,
    notes: row.notes,
    decisionJson: row.decision_json ? JSON.parse(row.decision_json) : null,
    createdAt: row.created_at
  };
}

function listJobPostings(db) {
  const rows = db.prepare('SELECT * FROM job_posting ORDER BY id DESC').all();

  return rows.map((row) => getJobPostingById(db, row.id));
}

module.exports = {
  createJobPosting,
  updateJobPostingContent,
  getJobPostingById,
  updateJobPostingStatus,
  findJobPostingByCanonicalUrl,
  saveRiskAssessment,
  getLatestRiskAssessment,
  saveMatchScore,
  getLatestMatchScore,
  saveReviewDecision,
  getLatestReviewDecision,
  listJobPostings
};