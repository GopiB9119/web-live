const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const { saveEvidenceArtifact } = require('../src/evidence/evidence-store');
const {
  capturePageScreenshot,
  closeBrowserExecutionSession,
  createBrowserExecutionSession,
  openApplicationSurface
} = require('../src/executor/browser-plan-runner');
const { buildApplicationPlan } = require('../src/planner/build-application-plan');
const { canPlanForStatus, shouldAdvanceWorkflow } = require('../src/planner/build-application-plan-cli');
const { buildOfficialFieldSpecs } = require('../src/planner/official-ats-fields');
const { decide } = require('../src/review/review-jobs-cli');
const { resolveJobSource } = require('../src/sources/source-registry');
const { getDatabase, closeDatabase } = require('../src/storage/db');
const {
  createApplicationPlan,
  getLatestApplicationPlanForJob
} = require('../src/storage/repositories/application-plan-repository');
const { getLatestProfile } = require('../src/storage/repositories/profile-repository');
const { getJobPostingById, updateJobPostingStatus } = require('../src/storage/repositories/job-repository');
const { getCheckpoint, saveCheckpoint, replaceCheckpoint } = require('../src/workflow/checkpoint-store');
const { WORKFLOW_STATES } = require('../src/workflow/state-machine');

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

function toBool(value, fallback = false) {
  if (value === undefined) {
    return fallback;
  }

  return String(value).trim().toLowerCase() === 'true';
}

function usage() {
  return [
    'Usage:',
    '  node scripts/prepare-official-ats-job.js --job-id 113 --headless true',
    '  node scripts/prepare-official-ats-job.js --job-id 113 --headless false --submit true --confirm-submit true --pause-on-challenge true',
    '',
    'Behavior:',
    '  - Verifies the job is on an official ATS or allowlisted career host.',
    '  - Auto-approves review-required or scored jobs for the official ATS workflow.',
    '  - Discovers the live form, plans only for fields that are actually present, and optionally runs ready/submit.'
  ].join('\n');
}

function ensureOfficialSource(jobRecord) {
  const assessment = resolveJobSource(
    {
      sourceUrl: jobRecord.source_url,
      finalUrl: jobRecord.final_url || jobRecord.source_url,
      title: jobRecord.title,
      companyName: jobRecord.company_name,
      descriptionText: jobRecord.description_text
    },
    { employerVerified: true }
  );

  const categories = new Set([
    assessment.sourceClassification?.category,
    assessment.finalClassification?.category,
    assessment.sourceCategory
  ]);

  if (!categories.has('approved_ats') && !categories.has('company_career_site')) {
    throw new Error(
      `Job ${jobRecord.id} is not classified as an official ATS or allowlisted company career site.`
    );
  }

  return assessment;
}

function runNodeJson(scriptPath, args) {
  const result = spawnSync(process.execPath, [scriptPath, ...args], {
    cwd: process.cwd(),
    encoding: 'utf8'
  });

  if (result.status !== 0) {
    throw new Error((result.stderr || result.stdout || '').trim() || `Command failed: ${scriptPath}`);
  }

  return JSON.parse((result.stdout || '').trim());
}

function buildExecutorArgs(command, jobId, args, overrides = {}) {
  const headless = overrides.headless ?? toBool(args.headless, command === 'ready');
  const executorArgs = [command, '--job-id', `${jobId}`, '--headless', headless ? 'true' : 'false'];

  const passthroughOptions = [
    'slow-mo',
    'action-timeout-ms',
    'navigation-timeout-ms',
    'challenge-timeout-ms',
    'max-actions'
  ];

  for (const optionName of passthroughOptions) {
    if (args[optionName] !== undefined) {
      executorArgs.push(`--${optionName}`, `${args[optionName]}`);
    }
  }

  if (command === 'ready') {
    executorArgs.push('--json-only', 'true');
  }

  if (command === 'submit') {
    executorArgs.push('--confirm-submit', overrides.confirmSubmit ? 'true' : 'false');
    executorArgs.push('--pause-on-challenge', overrides.pauseOnChallenge ? 'true' : 'false');
  }

  return executorArgs;
}

async function discoverOfficialFieldSpecs(db, jobRecord, args) {
  const session = await createBrowserExecutionSession({
    headless: toBool(args.headless, true),
    slowMo: Number(args['slow-mo'] || 0),
    actionTimeoutMs: Number(args['action-timeout-ms'] || 15000),
    navigationTimeoutMs: Number(args['navigation-timeout-ms'] || 60000)
  });

  try {
    const surface = await openApplicationSurface(
      session.page,
      jobRecord.final_url || jobRecord.source_url,
      { applyEntryTimeoutMs: Number(args['apply-entry-timeout-ms'] || 15000) }
    );
    const discovery = surface.discovery;
    const screenshotPath = await capturePageScreenshot(session.page, jobRecord.id, 'official-ats-discovery');
    const selected = buildOfficialFieldSpecs(discovery, {
      minimumScore: Number(args['minimum-score'] || 40)
    });

    const discoveryArtifact = saveEvidenceArtifact(db, {
      jobPostingId: jobRecord.id,
      artifactType: 'official-field-discovery',
      content: JSON.stringify(discovery, null, 2),
      extension: 'json',
      metadata: {
        command: 'prepare-official-ats-job',
        url: discovery.url,
        fieldCount: discovery.fields.length,
        submitButtonCount: discovery.submitButtons.length,
        preApplyAction: surface.preApplyAction || null
      }
    });
    const selectionArtifact = saveEvidenceArtifact(db, {
      jobPostingId: jobRecord.id,
      artifactType: 'official-field-selection',
      content: JSON.stringify(selected, null, 2),
      extension: 'json',
      metadata: {
        command: 'prepare-official-ats-job',
        url: discovery.url,
        selectedFieldCount: selected.fieldSpecs.length
      }
    });
    const screenshotArtifact = saveEvidenceArtifact(db, {
      jobPostingId: jobRecord.id,
      artifactType: 'official-field-discovery-screenshot',
      filePath: screenshotPath,
      metadata: {
        command: 'prepare-official-ats-job',
        url: discovery.url
      }
    });

    return {
      discovery,
      fieldSpecs: selected.fieldSpecs,
      diagnostics: selected.diagnostics,
      evidence: [discoveryArtifact, selectionArtifact, screenshotArtifact]
    };
  } finally {
    await closeBrowserExecutionSession(session);
  }
}

function storeApplicationPlan(db, jobRecord, profileRecord, plan) {
  const storedPlan = createApplicationPlan(db, {
    jobPostingId: jobRecord.id,
    candidateProfileId: profileRecord.id,
    resumeFilePath: plan.resumeFilePath,
    supportedAnswers: plan.supportedAnswers,
    manualQuestions: plan.manualQuestions,
    actions: plan.actions,
    planJson: plan.planJson,
    status: plan.status
  });

  if (shouldAdvanceWorkflow(jobRecord.status)) {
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

    if (!existingCheckpoint || ![WORKFLOW_STATES.SHORTLISTED, WORKFLOW_STATES.DRAFT_PREPARED].includes(existingCheckpoint.state)) {
      replaceCheckpoint(db, checkpointInput);
    } else {
      saveCheckpoint(db, checkpointInput);
    }
  }

  return getLatestApplicationPlanForJob(db, jobRecord.id);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const jobId = Number(args['job-id']);
  if (!jobId) {
    throw new Error(usage());
  }

  const db = getDatabase();

  try {
    let jobRecord = getJobPostingById(db, jobId);
    if (!jobRecord) {
      throw new Error(`Job not found: ${jobId}`);
    }

    const sourceAssessment = ensureOfficialSource(jobRecord);
    const profileRecord = getLatestProfile(db);
    if (!profileRecord) {
      throw new Error('No stored profile found. Run npm run profile:sync first.');
    }

    let review = null;
    if (jobRecord.status === WORKFLOW_STATES.REVIEW_REQUIRED || jobRecord.status === WORKFLOW_STATES.SCORED) {
      review = decide(db, {
        'job-id': `${jobId}`,
        decision: 'approve',
        notes: 'Auto-approved for official ATS preparation.'
      });
      jobRecord = review.job;
    }

    const resumeFromReadyToSubmit = jobRecord.status === WORKFLOW_STATES.READY_TO_SUBMIT;

    if (!canPlanForStatus(jobRecord.status, false) && !resumeFromReadyToSubmit) {
      throw new Error(
        `Job ${jobId} is in status '${jobRecord.status}'. Official ATS preparation requires review_required, scored, shortlisted, draft_prepared, or ready_to_submit.`
      );
    }

    let discoverySummary = null;
    let storedPlan = getLatestApplicationPlanForJob(db, jobId);

    if (!resumeFromReadyToSubmit) {
      discoverySummary = await discoverOfficialFieldSpecs(db, jobRecord, args);
      if (discoverySummary.fieldSpecs.length === 0) {
        throw new Error(`No supported official ATS fields were discovered for job ${jobId}.`);
      }

      const plan = buildApplicationPlan(jobRecord, profileRecord, discoverySummary.fieldSpecs);
      storedPlan = storeApplicationPlan(db, jobRecord, profileRecord, plan);
    }

    if (!storedPlan) {
      throw new Error(`No application plan is available for job ${jobId}.`);
    }

    const response = {
      jobId,
      sourceAssessment,
      review,
      discovery: discoverySummary
        ? {
            url: discoverySummary.discovery.url,
            title: discoverySummary.discovery.title,
            fieldCount: discoverySummary.discovery.fields.length,
            submitButtonCount: discoverySummary.discovery.submitButtons.length,
            selectedFieldIds: discoverySummary.fieldSpecs.map((field) => field.fieldId),
            evidence: discoverySummary.evidence
          }
        : null,
      applicationPlan: storedPlan,
      ready: null,
      submit: null,
      next: null
    };

    if (storedPlan.manualQuestions.length === 0) {
      const wantsSubmit = toBool(args.submit, false);
      const readinessCommand = wantsSubmit && !resumeFromReadyToSubmit ? 'run' : 'ready';
      response.ready = runNodeJson(
        path.join('src', 'executor', 'execute-plan-cli.js'),
        buildExecutorArgs(readinessCommand, jobId, args, {
          headless: toBool(args.headless, !wantsSubmit && !resumeFromReadyToSubmit)
        })
      );

      if (wantsSubmit) {
        if (!toBool(args['confirm-submit'], false)) {
          throw new Error('Submitting requires --confirm-submit true.');
        }

        if (response.ready.readyToSubmit !== true && response.ready.status !== 'ready_to_submit') {
          throw new Error(
            response.ready?.blocker?.message ||
              `Job ${jobId} could not reach the live review gate before submission.`
          );
        }

        response.submit = runNodeJson(
          path.join('src', 'executor', 'execute-plan-cli.js'),
          buildExecutorArgs('submit', jobId, args, {
            headless: toBool(args.headless, false),
            confirmSubmit: true,
            pauseOnChallenge: toBool(args['pause-on-challenge'], true)
          })
        );
      } else {
        response.next = 'Ready evidence captured. Re-run with --submit true --confirm-submit true when you want the live submit step.';
      }
    } else {
      response.next = 'Manual questions remain. Answer them truthfully or set JOB_AGENT_ACCOUNT_PASSWORD if the page requires account creation.';
    }

    if (args.output) {
      const outputPath = path.resolve(args.output);
      fs.mkdirSync(path.dirname(outputPath), { recursive: true });
      fs.writeFileSync(outputPath, `${JSON.stringify(response, null, 2)}\n`, 'utf8');
    }

    process.stdout.write(`${JSON.stringify(response, null, 2)}\n`);
  } finally {
    closeDatabase();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`Failed to prepare official ATS job: ${error.message}`);
    process.exit(1);
  });
}