const { getDatabase, closeDatabase } = require('../storage/db');
const {
  getLatestApplicationPlanForJob,
  updateApplicationAction,
  updateApplicationPlan
} = require('../storage/repositories/application-plan-repository');

function parseArgs(argv) {
  const args = {};

  for (let index = 0; index < argv.length; index += 1) {
    const key = argv[index];
    if (!key.startsWith('--')) {
      continue;
    }

    const normalized = key.slice(2);
    const nextValue = argv[index + 1];
    if (nextValue && !nextValue.startsWith('--')) {
      args[normalized] = nextValue;
      index += 1;
    } else {
      args[normalized] = 'true';
    }
  }

  return args;
}

function usage() {
  return [
    'Usage:',
    '  node src/planner/apply-manual-answer-cli.js --job-id 2 --field linkedin_url --value https://linkedin.com/in/example',
    '',
    'Optional flags:',
    '  --label "LinkedIn URL"',
    '  --type text'
  ].join('\n');
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const jobId = Number(args['job-id']);
  const fieldId = String(args.field || '').trim();
  const value = args.value;

  if (!jobId || !fieldId || value === undefined) {
    console.error(usage());
    process.exit(1);
  }

  const db = getDatabase();
  const plan = getLatestApplicationPlanForJob(db, jobId);
  if (!plan) {
    console.error(`No application plan found for job ${jobId}.`);
    process.exit(1);
  }

  const manualQuestion = plan.manualQuestions.find((question) => question.fieldId === fieldId);
  if (!manualQuestion) {
    console.error(`Manual question '${fieldId}' not found in the latest plan for job ${jobId}.`);
    process.exit(1);
  }

  const supportedAnswer = {
    supported: true,
    fieldId,
    label: args.label || manualQuestion.label,
    type: args.type || 'text',
    value,
    source: 'manual_input'
  };

  const updatedSupportedAnswers = [...plan.supportedAnswers, supportedAnswer];
  const updatedManualQuestions = plan.manualQuestions.filter((question) => question.fieldId !== fieldId);
  const updatedPlanJson = {
    ...(plan.planJson || {}),
    supportedAnswerCount: updatedSupportedAnswers.length,
    manualQuestionCount: updatedManualQuestions.length
  };

  const action = plan.actions.find(
    (entry) => entry.actionType === 'manual_input_required' && entry.payload?.fieldId === fieldId
  );
  if (!action) {
    console.error(`No manual-input action found for field '${fieldId}'.`);
    process.exit(1);
  }

  updateApplicationAction(db, action.id, {
    actionType: 'fill_field',
    expectedVerification: `Verify that the '${supportedAnswer.label}' field contains the manual value.`,
    payload: {
      fieldId: supportedAnswer.fieldId,
      label: supportedAnswer.label,
      type: supportedAnswer.type,
      value: supportedAnswer.value,
      source: supportedAnswer.source
    },
    status: 'pending'
  });

  const updatedPlan = updateApplicationPlan(db, plan.id, {
    supportedAnswers: updatedSupportedAnswers,
    manualQuestions: updatedManualQuestions,
    planJson: updatedPlanJson
  });

  process.stdout.write(`${JSON.stringify(updatedPlan, null, 2)}\n`);
  closeDatabase();
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(`Failed to apply manual answer: ${error.message}`);
    process.exit(1);
  }
}

module.exports = {
  parseArgs
};