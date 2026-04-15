const { buildAnswerForField, defaultFieldSpecs, parseFieldSpecs } = require('./answer-from-resume');

function buildActions(supportedAnswers, manualQuestions) {
  const actions = [];
  let stepOrder = 1;

  actions.push({
    stepOrder: stepOrder += 0,
    actionType: 'verify_target_form',
    expectedVerification: 'Confirm the correct application form and company context are visible.',
    payload: {
      stage: 'preflight'
    },
    status: 'pending'
  });

  stepOrder += 1;

  const fileAnswers = supportedAnswers.filter((answer) => answer.type === 'file');
  const textAnswers = supportedAnswers.filter((answer) => answer.type !== 'file');

  for (const answer of fileAnswers) {
    actions.push({
      stepOrder,
      actionType: 'upload_resume',
      expectedVerification: `Verify that the '${answer.label}' file upload shows the selected file.`,
      payload: {
        fieldId: answer.fieldId,
        label: answer.label,
        value: answer.value
      },
      status: 'pending'
    });
    stepOrder += 1;
  }

  for (const answer of textAnswers) {
    actions.push({
      stepOrder,
      actionType: 'fill_field',
      expectedVerification: `Verify that the '${answer.label}' field contains the expected value.`,
      payload: {
        fieldId: answer.fieldId,
        label: answer.label,
        type: answer.type,
        value: answer.value
      },
      status: 'pending'
    });
    stepOrder += 1;
  }

  for (const manualQuestion of manualQuestions) {
    actions.push({
      stepOrder,
      actionType: 'manual_input_required',
      expectedVerification: `Obtain user input for '${manualQuestion.label}' before continuing.`,
      payload: manualQuestion,
      status: 'blocked'
    });
    stepOrder += 1;
  }

  actions.push({
    stepOrder,
    actionType: 'review_before_submit',
    expectedVerification: 'Review the filled application and pause before any submit action.',
    payload: {
      manualQuestionsCount: manualQuestions.length
    },
    status: 'pending'
  });

  return actions;
}

function buildApplicationPlan(jobRecord, profileRecord, fieldSpecsInput) {
  const fieldSpecs = fieldSpecsInput && fieldSpecsInput.length > 0
    ? parseFieldSpecs(fieldSpecsInput)
    : defaultFieldSpecs();

  const supportedAnswers = [];
  const manualQuestions = [];

  for (const fieldSpec of fieldSpecs) {
    const answer = buildAnswerForField(fieldSpec, profileRecord, jobRecord);
    if (answer.supported) {
      supportedAnswers.push(answer);
    } else {
      manualQuestions.push({
        fieldId: answer.fieldId,
        label: answer.label,
        reason: answer.reason,
        required: true
      });
    }
  }

  const actions = buildActions(supportedAnswers, manualQuestions);
  const planJson = {
    jobId: jobRecord.id,
    title: jobRecord.title,
    companyName: jobRecord.company_name,
    sourceUrl: jobRecord.final_url || jobRecord.source_url,
    supportedAnswerCount: supportedAnswers.length,
    manualQuestionCount: manualQuestions.length,
    fields: fieldSpecs
  };

  return {
    status: 'draft_prepared',
    resumeFilePath: profileRecord.resume_file_path,
    supportedAnswers,
    manualQuestions,
    actions,
    planJson
  };
}

module.exports = {
  buildApplicationPlan
};