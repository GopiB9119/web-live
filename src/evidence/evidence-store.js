const fs = require('fs');
const path = require('path');

function nowStamp() {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

function artifactRoot() {
  return path.join(process.cwd(), 'data', 'artifacts');
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function toJson(value) {
  return JSON.stringify(value ?? null);
}

function saveEvidenceArtifact(db, input) {
  const createdAt = new Date().toISOString();
  let filePath = input.filePath ? path.resolve(input.filePath) : '';

  if (!filePath && input.content !== undefined) {
    const jobDir = path.join(artifactRoot(), `job-${input.jobPostingId}`);
    ensureDir(jobDir);
    const extension = input.extension || 'txt';
    filePath = path.join(jobDir, `${nowStamp()}-${input.artifactType}.${extension}`);
    fs.writeFileSync(filePath, String(input.content), 'utf8');
  }

  if (!filePath) {
    throw new Error('Either filePath or content is required to save evidence.');
  }

  db.prepare(`
    INSERT INTO evidence_artifact (
      job_posting_id,
      artifact_type,
      file_path,
      metadata_json,
      created_at
    ) VALUES (?, ?, ?, ?, ?)
  `).run(
    input.jobPostingId,
    input.artifactType,
    filePath,
    toJson(input.metadata || null),
    createdAt
  );

  return {
    jobPostingId: input.jobPostingId,
    artifactType: input.artifactType,
    filePath,
    metadata: input.metadata || null,
    createdAt
  };
}

function listEvidenceArtifacts(db, jobPostingId) {
  return db
    .prepare('SELECT * FROM evidence_artifact WHERE job_posting_id = ? ORDER BY id')
    .all(jobPostingId)
    .map((row) => ({
      id: row.id,
      jobPostingId: row.job_posting_id,
      artifactType: row.artifact_type,
      filePath: row.file_path,
      metadata: row.metadata_json ? JSON.parse(row.metadata_json) : null,
      createdAt: row.created_at
    }));
}

module.exports = {
  saveEvidenceArtifact,
  listEvidenceArtifacts
};