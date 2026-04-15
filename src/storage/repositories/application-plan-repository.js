function toJson(value) {
  return JSON.stringify(value ?? null);
}

function nowIso() {
  return new Date().toISOString();
}

function createApplicationPlan(db, plan) {
  const timestamp = nowIso();
  const planStatement = db.prepare(`
    INSERT INTO application_plan (
      job_posting_id,
      candidate_profile_id,
      resume_file_path,
      supported_answers_json,
      manual_questions_json,
      plan_json,
      status,
      created_at,
      updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const planResult = planStatement.run(
    plan.jobPostingId,
    plan.candidateProfileId,
    plan.resumeFilePath,
    toJson(plan.supportedAnswers || []),
    toJson(plan.manualQuestions || []),
    toJson(plan.planJson || null),
    plan.status,
    timestamp,
    timestamp
  );

  const applicationPlanId = Number(planResult.lastInsertRowid);
  const actionStatement = db.prepare(`
    INSERT INTO application_action (
      application_plan_id,
      step_order,
      action_type,
      target_selector,
      expected_verification,
      payload_json,
      status,
      created_at,
      updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const action of plan.actions || []) {
    actionStatement.run(
      applicationPlanId,
      action.stepOrder,
      action.actionType,
      action.targetSelector || null,
      action.expectedVerification || null,
      toJson(action.payload || null),
      action.status || 'pending',
      timestamp,
      timestamp
    );
  }

  return getApplicationPlanById(db, applicationPlanId);
}

function getApplicationPlanById(db, applicationPlanId) {
  const row = db.prepare('SELECT * FROM application_plan WHERE id = ?').get(applicationPlanId);
  if (!row) {
    return null;
  }

  const actions = db
    .prepare('SELECT * FROM application_action WHERE application_plan_id = ? ORDER BY step_order, id')
    .all(applicationPlanId)
    .map((actionRow) => ({
      id: actionRow.id,
      stepOrder: actionRow.step_order,
      actionType: actionRow.action_type,
      targetSelector: actionRow.target_selector,
      expectedVerification: actionRow.expected_verification,
      payload: actionRow.payload_json ? JSON.parse(actionRow.payload_json) : null,
      status: actionRow.status,
      createdAt: actionRow.created_at,
      updatedAt: actionRow.updated_at
    }));

  return {
    id: row.id,
    jobPostingId: row.job_posting_id,
    candidateProfileId: row.candidate_profile_id,
    resumeFilePath: row.resume_file_path,
    supportedAnswers: row.supported_answers_json ? JSON.parse(row.supported_answers_json) : [],
    manualQuestions: row.manual_questions_json ? JSON.parse(row.manual_questions_json) : [],
    planJson: row.plan_json ? JSON.parse(row.plan_json) : null,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    actions
  };
}

function getLatestApplicationPlanForJob(db, jobPostingId) {
  const row = db
    .prepare('SELECT id FROM application_plan WHERE job_posting_id = ? ORDER BY id DESC LIMIT 1')
    .get(jobPostingId);

  return row ? getApplicationPlanById(db, row.id) : null;
}

function getApplicationActionById(db, actionId) {
  const row = db.prepare('SELECT * FROM application_action WHERE id = ?').get(actionId);
  if (!row) {
    return null;
  }

  return {
    id: row.id,
    applicationPlanId: row.application_plan_id,
    stepOrder: row.step_order,
    actionType: row.action_type,
    targetSelector: row.target_selector,
    expectedVerification: row.expected_verification,
    payload: row.payload_json ? JSON.parse(row.payload_json) : null,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function listApplicationActions(db, applicationPlanId) {
  return db
    .prepare('SELECT id FROM application_action WHERE application_plan_id = ? ORDER BY step_order, id')
    .all(applicationPlanId)
    .map((row) => getApplicationActionById(db, row.id));
}

function updateApplicationPlan(db, applicationPlanId, updates) {
  const current = getApplicationPlanById(db, applicationPlanId);
  if (!current) {
    return null;
  }

  const merged = {
    supportedAnswers: updates.supportedAnswers ?? current.supportedAnswers,
    manualQuestions: updates.manualQuestions ?? current.manualQuestions,
    planJson: updates.planJson ?? current.planJson,
    status: updates.status ?? current.status,
    updatedAt: new Date().toISOString()
  };

  db.prepare(`
    UPDATE application_plan
    SET supported_answers_json = ?, manual_questions_json = ?, plan_json = ?, status = ?, updated_at = ?
    WHERE id = ?
  `).run(
    toJson(merged.supportedAnswers),
    toJson(merged.manualQuestions),
    toJson(merged.planJson),
    merged.status,
    merged.updatedAt,
    applicationPlanId
  );

  return getApplicationPlanById(db, applicationPlanId);
}

function updateApplicationAction(db, actionId, updates) {
  const current = getApplicationActionById(db, actionId);
  if (!current) {
    return null;
  }

  const next = {
    actionType: updates.actionType ?? current.actionType,
    targetSelector: updates.targetSelector ?? current.targetSelector,
    expectedVerification: updates.expectedVerification ?? current.expectedVerification,
    payload: updates.payload ?? current.payload,
    status: updates.status ?? current.status,
    updatedAt: new Date().toISOString()
  };

  db.prepare(`
    UPDATE application_action
    SET action_type = ?, target_selector = ?, expected_verification = ?, payload_json = ?, status = ?, updated_at = ?
    WHERE id = ?
  `).run(
    next.actionType,
    next.targetSelector || null,
    next.expectedVerification || null,
    toJson(next.payload),
    next.status,
    next.updatedAt,
    actionId
  );

  return getApplicationActionById(db, actionId);
}

function getNextPendingAction(db, applicationPlanId) {
  const row = db
    .prepare(
      `
        SELECT id FROM application_action
        WHERE application_plan_id = ? AND status IN ('pending', 'blocked', 'in_progress')
        ORDER BY step_order, id
        LIMIT 1
      `
    )
    .get(applicationPlanId);

  return row ? getApplicationActionById(db, row.id) : null;
}

module.exports = {
  createApplicationPlan,
  getApplicationPlanById,
  getLatestApplicationPlanForJob,
  getApplicationActionById,
  listApplicationActions,
  updateApplicationPlan,
  updateApplicationAction,
  getNextPendingAction
};