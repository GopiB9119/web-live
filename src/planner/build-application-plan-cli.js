const fs = require('fs');
const path = require('path');

const { getDatabase, closeDatabase } = require('../storage/db');
const { getJobPostingById, updateJobPostingStatus } = require('../storage/repositories/job-repository');
const { getLatestProfile } = require('../storage/repositories/profile-repository');
const {
  createApplicationPlan,
  getLatestApplicationPlanForJob
} = require('../storage/repositories/application-plan-repository');
const { buildApplicationPlan } = require('./build-application-plan');
const { getCheckpoint, saveCheckpoint, replaceCheckpoint } = require('../workflow/checkpoint-store');
const { WORKFLOW_STATES } = require('../workflow/state-machine');

function parseArgs(argv) {
  const args = {};

  for (let index = 0; index < argv.length; index += 1) {
    const key = argv[index];
    if (!key.startsWith('--')) {
      continue;
    }

    const normalizedKey = key.slice(2);
    const nextValue = argv[index + 1];
    if (nextValue && !nextValue.startsWith('--')) {
      args[normalizedKey] = nextValue;
      index += 1;
    } else {
      args[normalizedKey] = 'true';
    }
  }

  return args;
}

function usage() {
  return [
    'Usage:',
    '  node src/planner/build-application-plan-cli.js --job-id 2',
    '  node src/planner/build-application-plan-cli.js --job-id 2 --fields full_name,email,phone,resume_file_path,linkedin_url',
    '  node src/planner/build-application-plan-cli.js --job-id 2 --fields-file path/to/fields.json',
    '',
    'Rules:',
    '  By default, the job must already be shortlisted.',
    '  Use --allow-unapproved true only when you explicitly want to plan before approval.'
  ].join('\n');
}

function loadFieldSpecs(args) {
  if (args['fields-file']) {
    const filePath = path.resolve(args['fields-file']);
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  }

  if (args.fields) {
    return args.fields.split(',').map((value) => value.trim()).filter(Boolean);
  }

  return null;
}

function canPlanForStatus(status, allowUnapproved) {
  if (status === WORKFLOW_STATES.SHORTLISTED || status === WORKFLOW_STATES.DRAFT_PREPARED) {
    return true;
  }

  if (allowUnapproved && (status === WORKFLOW_STATES.SCORED || status === WORKFLOW_STATES.REVIEW_REQUIRED)) {
    return true;
  }

  return false;
}

function shouldAdvanceWorkflow(status) {
  return status === WORKFLOW_STATES.SHORTLISTED || status === WORKFLOW_STATES.DRAFT_PREPARED;
}

function shouldResetPlanningCheckpoint(checkpoint) {
  if (!checkpoint) {
    return true;
  }

  return ![WORKFLOW_STATES.SHORTLISTED, WORKFLOW_STATES.DRAFT_PREPARED].includes(checkpoint.state);
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const jobId = Number(args['job-id']);
  if (!jobId) {
    console.error(usage());
    process.exit(1);
  }

  const allowUnapproved = args['allow-unapproved'] === 'true';
  const db = getDatabase();
  const jobRecord = getJobPostingById(db, jobId);
  if (!jobRecord) {
    console.error(`Job not found: ${jobId}`);
    process.exit(1);
  }

  if (!canPlanForStatus(jobRecord.status, allowUnapproved)) {
    console.error(
      `Job ${jobId} is in status '${jobRecord.status}'. Planning requires 'shortlisted' unless --allow-unapproved true is provided.`
    );
    process.exit(1);
  }

  const latestProfile = getLatestProfile(db);
  if (!latestProfile) {
    console.error('No stored profile found. Run npm run profile:sync first.');
    process.exit(1);
  }

  const fieldSpecs = loadFieldSpecs(args);
  const plan = buildApplicationPlan(jobRecord, latestProfile, fieldSpecs);
  const storedPlan = createApplicationPlan(db, {
    jobPostingId: jobRecord.id,
    candidateProfileId: latestProfile.id,
    resumeFilePath: plan.resumeFilePath,
    supportedAnswers: plan.supportedAnswers,
    manualQuestions: plan.manualQuestions,
    actions: plan.actions,
    planJson: plan.planJson,
    status: plan.status
  });

  const workflowAdvanced = shouldAdvanceWorkflow(jobRecord.status);
  let jobStatus = jobRecord.status;

  if (workflowAdvanced) {
    updateJobPostingStatus(db, jobRecord.id, WORKFLOW_STATES.DRAFT_PREPARED);
    const checkpointInput = {
      jobPostingId: jobRecord.id,
      state: WORKFLOW_STATES.DRAFT_PREPARED,
      lastCompletedStep: 'draft_prepared',
      currentUrl: jobRecord.final_url || jobRecord.source_url,
      checkpoint: {
        phase: 'draft_prepared',
        applicationPlanId: storedPlan.id,
        manualQuestionsCount: storedPlan.manualQuestions.length,
        supportedAnswersCount: storedPlan.supportedAnswers.length
      }
    };
    const existingCheckpoint = getCheckpoint(db, jobRecord.id);

    if (shouldResetPlanningCheckpoint(existingCheckpoint)) {
      replaceCheckpoint(db, checkpointInput);
    } else {
      saveCheckpoint(db, checkpointInput);
    }
    jobStatus = WORKFLOW_STATES.DRAFT_PREPARED;
  }

  const latestPlan = getLatestApplicationPlanForJob(db, jobRecord.id);
  const response = {
    jobId: jobRecord.id,
    jobStatus,
    workflowAdvanced,
    applicationPlan: latestPlan
  };

  if (args.output) {
    const outputPath = path.resolve(args.output);
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(outputPath, `${JSON.stringify(response, null, 2)}\n`, 'utf8');
  }

  process.stdout.write(`${JSON.stringify(response, null, 2)}\n`);
  closeDatabase();
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(`Failed to build application plan: ${error.message}`);
    process.exit(1);
  }
}

module.exports = {
  parseArgs,
  loadFieldSpecs,
  canPlanForStatus,
  shouldAdvanceWorkflow,
  shouldResetPlanningCheckpoint
};