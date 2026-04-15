const { assertValidTransition, isKnownState } = require('./state-machine');

function toJson(value) {
  return JSON.stringify(value ?? {});
}

function getCheckpoint(db, jobPostingId) {
  const row = db.prepare('SELECT * FROM workflow_checkpoint WHERE job_posting_id = ?').get(jobPostingId);
  if (!row) {
    return null;
  }

  return {
    id: row.id,
    jobPostingId: row.job_posting_id,
    state: row.state,
    lastCompletedStep: row.last_completed_step,
    currentUrl: row.current_url,
    checkpoint: row.checkpoint_json ? JSON.parse(row.checkpoint_json) : {},
    updatedAt: row.updated_at
  };
}

function upsertCheckpoint(db, input, options = {}) {
  const validateTransition = options.validateTransition !== false;

  if (!input || !input.jobPostingId) {
    throw new Error('jobPostingId is required to save a checkpoint');
  }

  if (!input.state || !isKnownState(input.state)) {
    throw new Error(`Unknown workflow state: ${input?.state}`);
  }

  const existing = getCheckpoint(db, input.jobPostingId);
  if (validateTransition && existing && existing.state !== input.state) {
    assertValidTransition(existing.state, input.state);
  }

  const updatedAt = new Date().toISOString();
  const payload = toJson(input.checkpoint);

  if (existing) {
    db.prepare(`
      UPDATE workflow_checkpoint
      SET state = ?, last_completed_step = ?, current_url = ?, checkpoint_json = ?, updated_at = ?
      WHERE job_posting_id = ?
    `).run(
      input.state,
      input.lastCompletedStep || null,
      input.currentUrl || null,
      payload,
      updatedAt,
      input.jobPostingId
    );
  } else {
    db.prepare(`
      INSERT INTO workflow_checkpoint (
        job_posting_id,
        state,
        last_completed_step,
        current_url,
        checkpoint_json,
        updated_at
      ) VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      input.jobPostingId,
      input.state,
      input.lastCompletedStep || null,
      input.currentUrl || null,
      payload,
      updatedAt
    );
  }

  return getCheckpoint(db, input.jobPostingId);
}

function saveCheckpoint(db, input) {
  return upsertCheckpoint(db, input, { validateTransition: true });
}

function replaceCheckpoint(db, input) {
  return upsertCheckpoint(db, input, { validateTransition: false });
}

module.exports = {
  getCheckpoint,
  saveCheckpoint,
  replaceCheckpoint
};