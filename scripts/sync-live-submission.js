const { getDatabase, closeDatabase } = require('../src/storage/db');
const { updateJobPostingStatus } = require('../src/storage/repositories/job-repository');
const {
  getLatestApplicationPlanForJob,
  updateApplicationPlan
} = require('../src/storage/repositories/application-plan-repository');
const { getCheckpoint, saveCheckpoint } = require('../src/workflow/checkpoint-store');
const { WORKFLOW_STATES } = require('../src/workflow/state-machine');
const { saveEvidenceArtifact } = require('../src/evidence/evidence-store');
const { writeLatestStatusAlias } = require('../src/evidence/latest-job-status');

function parseArgs(argv) {
  const args = {};

  for (let index = 2; index < argv.length; index += 1) {
    const part = argv[index];
    if (!part.startsWith('--')) {
      continue;
    }

    const key = part.slice(2);
    const value = argv[index + 1];
    if (!value || value.startsWith('--')) {
      throw new Error(`Missing value for --${key}`);
    }

    args[key] = value;
    index += 1;
  }

  return args;
}

function getForwardStates(currentState) {
  switch (currentState) {
    case null:
    case undefined:
    case WORKFLOW_STATES.REVIEW_REQUIRED:
    case WORKFLOW_STATES.SCORED:
      return [
        WORKFLOW_STATES.SHORTLISTED,
        WORKFLOW_STATES.DRAFT_PREPARED,
        WORKFLOW_STATES.APPROVED_FOR_FILL,
        WORKFLOW_STATES.BROWSER_FILLING,
        WORKFLOW_STATES.READY_TO_SUBMIT,
        WORKFLOW_STATES.SUBMITTED
      ];
    case WORKFLOW_STATES.SHORTLISTED:
      return [
        WORKFLOW_STATES.DRAFT_PREPARED,
        WORKFLOW_STATES.APPROVED_FOR_FILL,
        WORKFLOW_STATES.BROWSER_FILLING,
        WORKFLOW_STATES.READY_TO_SUBMIT,
        WORKFLOW_STATES.SUBMITTED
      ];
    case WORKFLOW_STATES.DRAFT_PREPARED:
      return [
        WORKFLOW_STATES.APPROVED_FOR_FILL,
        WORKFLOW_STATES.BROWSER_FILLING,
        WORKFLOW_STATES.READY_TO_SUBMIT,
        WORKFLOW_STATES.SUBMITTED
      ];
    case WORKFLOW_STATES.APPROVED_FOR_FILL:
      return [
        WORKFLOW_STATES.BROWSER_FILLING,
        WORKFLOW_STATES.READY_TO_SUBMIT,
        WORKFLOW_STATES.SUBMITTED
      ];
    case WORKFLOW_STATES.BROWSER_FILLING:
      return [WORKFLOW_STATES.READY_TO_SUBMIT, WORKFLOW_STATES.SUBMITTED];
    case WORKFLOW_STATES.READY_TO_SUBMIT:
      return [WORKFLOW_STATES.SUBMITTED];
    case WORKFLOW_STATES.SUBMITTED:
      return [];
    default:
      throw new Error(`Unsupported checkpoint state for sync: ${currentState}`);
  }
}

function buildCheckpointPayload(state, confirmationUrl, confirmationText) {
  return {
    phase: state,
    confirmationUrl,
    confirmationText
  };
}

function main() {
  const args = parseArgs(process.argv);
  const jobId = Number.parseInt(args['job-id'], 10);
  const company = args.company;
  const title = args.title;
  const sourceUrl = args['source-url'] || args['confirmation-url'];
  const confirmationUrl = args['confirmation-url'];
  const confirmationText = args['confirmation-text'];

  if (!Number.isInteger(jobId)) {
    throw new Error('--job-id must be an integer');
  }

  if (!company || !title || !confirmationUrl || !confirmationText) {
    throw new Error(
      '--company, --title, --confirmation-url, and --confirmation-text are required'
    );
  }

  const db = getDatabase();

  try {
    updateJobPostingStatus(db, jobId, WORKFLOW_STATES.SUBMITTED);

    const existingCheckpoint = getCheckpoint(db, jobId);
    const states = getForwardStates(existingCheckpoint?.state ?? null);

    for (const state of states) {
      saveCheckpoint(db, {
        jobPostingId: jobId,
        state,
        lastCompletedStep: state === WORKFLOW_STATES.SUBMITTED ? 'submitted' : state,
        currentUrl: state === WORKFLOW_STATES.SUBMITTED ? confirmationUrl : sourceUrl,
        checkpoint: buildCheckpointPayload(state, confirmationUrl, confirmationText)
      });
    }

    const plan = getLatestApplicationPlanForJob(db, jobId);
    if (plan) {
      updateApplicationPlan(db, plan.id, { status: 'submitted' });
    }

    const artifact = saveEvidenceArtifact(db, {
      jobPostingId: jobId,
      artifactType: 'submission-note',
      content: JSON.stringify(
        {
          submitted: true,
          company,
          title,
          sourceUrl,
          confirmationUrl,
          confirmationText,
          syncedAt: new Date().toISOString()
        },
        null,
        2
      ),
      extension: 'json',
      metadata: {
        source: 'live-web-sync',
        sourceUrl,
        confirmationUrl
      }
    });

    const alias = writeLatestStatusAlias(jobId, {
      job: { status: WORKFLOW_STATES.SUBMITTED },
      workflow: {
        storedJobStatus: WORKFLOW_STATES.SUBMITTED,
        checkpointState: WORKFLOW_STATES.SUBMITTED,
        lastCompletedStep: 'submitted',
        currentUrl: confirmationUrl,
        readyToSubmit: false
      },
      readiness: {
        status: 'submitted',
        readyToSubmit: false,
        currentUrl: confirmationUrl,
        missingRequiredFields: [],
        actionableSubmitButtons: []
      },
      aliases: {
        submissionResultPath: artifact.filePath,
        submissionScreenshotPath: null
      }
    });

    console.log(
      JSON.stringify(
        {
          jobId,
          checkpointStateBefore: existingCheckpoint?.state ?? null,
          artifactPath: artifact.filePath,
          latestStatusJsonPath: alias.latestStatusJsonPath
        },
        null,
        2
      )
    );
  } finally {
    closeDatabase();
  }
}

main();