const fs = require('fs');
const path = require('path');

const {
  buildLatestStatusAliasPath,
  buildLatestStatusSummaryAliasPath,
  writeLatestStatusAlias
} = require('../evidence/latest-job-status');
const { getDatabase, closeDatabase } = require('../storage/db');
const { saveEvidenceArtifact, listEvidenceArtifacts } = require('../evidence/evidence-store');
const {
  getLatestApplicationPlanForJob,
  getApplicationActionById,
  getNextPendingAction,
  updateApplicationAction,
  updateApplicationPlan
} = require('../storage/repositories/application-plan-repository');
const { getJobPostingById, updateJobPostingStatus } = require('../storage/repositories/job-repository');
const { getCheckpoint, saveCheckpoint } = require('../workflow/checkpoint-store');
const { WORKFLOW_STATES } = require('../workflow/state-machine');
const {
  createBrowserExecutionSession,
  closeBrowserExecutionSession,
  navigateToApplicationPage,
  capturePageScreenshot,
  discoverApplicationSurface,
  openApplicationSurface,
  runAutomaticPlan,
  submitReadyApplication
} = require('./browser-plan-runner');

const INSPECT_REPLAY_ACTION_TYPES = new Set(['verify_target_form', 'upload_resume', 'fill_field']);

function cleanString(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function parseArgs(argv) {
  const args = {};
  const positionals = [];

  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (!value.startsWith('--')) {
      positionals.push(value);
      continue;
    }

    const normalized = value.slice(2);
    const nextValue = argv[index + 1];
    if (nextValue && !nextValue.startsWith('--')) {
      args[normalized] = nextValue;
      index += 1;
    } else {
      args[normalized] = 'true';
    }
  }

  return { args, positionals };
}

function usage() {
  return [
    'Usage:',
    '  node src/executor/execute-plan-cli.js show --job-id 4',
    '  node src/executor/execute-plan-cli.js ready --job-id 4 --headless true',
    '  node src/executor/execute-plan-cli.js ready --job-id 4 --headless true --json-only true',
    '  node src/executor/execute-plan-cli.js ready --job-id 4 --headless true --artifacts-only true',
    '  node src/executor/execute-plan-cli.js discover --job-id 4 --headless true',
    '  node src/executor/execute-plan-cli.js run --job-id 4 --headless false',
    '  node src/executor/execute-plan-cli.js inspect --job-id 4 --headless true',
    '  node src/executor/execute-plan-cli.js submit --job-id 4 --headless false --confirm-submit true',
    '  node src/executor/execute-plan-cli.js submit --job-id 4 --headless false --confirm-submit true --pause-on-challenge true',
    '  node src/executor/execute-plan-cli.js start --job-id 4',
    '  node src/executor/execute-plan-cli.js complete --job-id 4 --action-id 12 --current-url https://jobs.example.com/apply --note "Field verified"',
    '',
    'Notes:',
    '  start refuses to continue while blocked manual-input actions remain.',
    '  ready performs a fresh non-mutating review inspection and returns only submit-readiness details.',
    '  ready supports --json-only true for a concise state summary and --artifacts-only true for alias/evidence paths.',
    '  discover opens the application page and captures field discovery evidence without mutating the plan.',
    '  run executes safe browser steps up to the final review gate and never submits the form.',
    '  inspect replays safe steps to the final review gate and captures fresh evidence without mutating workflow state.',
    '  submit replays safe steps, clicks the live submit button, requires --confirm-submit true, and can keep the browser open for manual challenge/submit completion with --pause-on-challenge true.',
    '  complete writes a local note artifact into data/artifacts/ and advances step state.'
  ].join('\n');
}

function toBool(value, fallback) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  const normalized = String(value).trim().toLowerCase();
  return normalized === '1' || normalized === 'true' || normalized === 'yes' || normalized === 'on';
}

function toNumber(value, fallback) {
  const numericValue = Number(value);
  return Number.isFinite(numericValue) ? numericValue : fallback;
}

function buildExecutionOptions(jobId, args) {
  return {
    jobId,
    headless: toBool(args.headless, false),
    slowMo: toNumber(args['slow-mo'], 0),
    pauseOnChallenge: toBool(args['pause-on-challenge'], false),
    challengeTimeoutMs: toNumber(args['challenge-timeout-ms'], 300000),
    maxActions: toNumber(args['max-actions'], 25),
    actionTimeoutMs: toNumber(args['action-timeout-ms'], 15000),
    navigationTimeoutMs: toNumber(args['navigation-timeout-ms'], 60000)
  };
}

function mergeActionPayload(action, result) {
  return {
    ...(action.payload || {}),
    execution: {
      lastRunAt: new Date().toISOString(),
      resolvedFieldId: result.resolvedField?.normalizedFieldId || null,
      resolvedFieldLabel: result.resolvedField?.labelText || null,
      verification: result.verification || null
    }
  };
}

function saveJsonEvidence(db, jobId, artifactType, payload, metadata) {
  return saveEvidenceArtifact(db, {
    jobPostingId: jobId,
    artifactType,
    content: JSON.stringify(payload, null, 2),
    extension: 'json',
    metadata
  });
}

function saveScreenshotEvidence(db, jobId, artifactType, filePath, metadata) {
  return saveEvidenceArtifact(db, {
    jobPostingId: jobId,
    artifactType,
    filePath,
    metadata
  });
}

function loadContext(db, jobId) {
  const job = getJobPostingById(db, jobId);
  if (!job) {
    throw new Error(`Job not found: ${jobId}`);
  }

  const plan = getLatestApplicationPlanForJob(db, jobId);
  if (!plan) {
    throw new Error(`No application plan found for job ${jobId}.`);
  }

  return { job, plan, checkpoint: getCheckpoint(db, jobId) };
}

function isFieldMatchDiagnostics(diagnostics) {
  return Boolean(
    diagnostics &&
      typeof diagnostics === 'object' &&
      Array.isArray(diagnostics.topCandidates) &&
      typeof diagnostics.targetFieldId === 'string'
  );
}

function ensureExecutablePlan(plan) {
  const blockedActions = plan.actions.filter((action) => action.status === 'blocked');
  if (blockedActions.length > 0) {
    const blockedFields = blockedActions.map((action) => action.payload?.fieldId || action.id).join(', ');
    throw new Error(`Execution is blocked by unresolved manual input actions: ${blockedFields}`);
  }
}

function summarize(db, jobId) {
  const context = loadContext(db, jobId);
  const nextAction = getNextPendingAction(db, context.plan.id);

  return {
    job: context.job,
    plan: context.plan,
    checkpoint: context.checkpoint,
    nextAction,
    evidence: listEvidenceArtifacts(db, jobId)
  };
}

function artifactDirectory(jobId) {
  return path.join(process.cwd(), 'data', 'artifacts', `job-${jobId}`);
}

function writeLatestReadyAliases(jobId, readinessSummary) {
  const jobDir = artifactDirectory(jobId);
  fs.mkdirSync(jobDir, { recursive: true });

  const latestJsonPath = path.join(jobDir, 'latest-ready.json');
  const latestScreenshotPath = path.join(jobDir, 'latest-ready.png');

  const screenshotSourcePath = readinessSummary?.evidence?.reviewScreenshotPath;
  if (screenshotSourcePath && fs.existsSync(screenshotSourcePath)) {
    fs.copyFileSync(screenshotSourcePath, latestScreenshotPath);
  }

  const aliases = {
    latestReadyJsonPath: latestJsonPath,
    latestReadyScreenshotPath:
      screenshotSourcePath && fs.existsSync(screenshotSourcePath) ? latestScreenshotPath : null
  };

  fs.writeFileSync(
    `${latestJsonPath}`,
    `${JSON.stringify({ ...readinessSummary, aliases: { ...(readinessSummary.aliases || {}), ...aliases } }, null, 2)}\n`,
    'utf8'
  );

  return aliases;
}

function selectReadinessOutputMode(readinessSummary, args) {
  const jsonOnly = toBool(args['json-only'], false);
  const artifactsOnly = toBool(args['artifacts-only'], false);

  if (jsonOnly && artifactsOnly) {
    throw new Error('ready output modes are mutually exclusive: choose either --json-only true or --artifacts-only true.');
  }

  if (jsonOnly) {
    return {
      status: readinessSummary.status,
      readyToSubmit: readinessSummary.readyToSubmit,
      currentUrl: readinessSummary.currentUrl,
      missingRequiredFields: readinessSummary.missingRequiredFields,
      fieldCount: readinessSummary.fieldCount,
      job: readinessSummary.job,
      checkpoint: readinessSummary.checkpoint
    };
  }

  if (artifactsOnly) {
    return {
      status: readinessSummary.status,
      readyToSubmit: readinessSummary.readyToSubmit,
      evidence: readinessSummary.evidence,
      aliases: readinessSummary.aliases
    };
  }

  return readinessSummary;
}

function buildReviewInspectionPlan(plan) {
  const actions = [...(plan.actions || [])].sort((left, right) => left.stepOrder - right.stepOrder);
  const reviewActionIndex = actions.findIndex((action) => action.actionType === 'review_before_submit');
  if (reviewActionIndex === -1) {
    throw new Error('Latest plan does not include a review_before_submit action.');
  }

  const nonReplayableActions = actions
    .slice(0, reviewActionIndex)
    .filter((action) => !INSPECT_REPLAY_ACTION_TYPES.has(action.actionType));
  if (nonReplayableActions.length > 0) {
    throw new Error(
      `Cannot inspect review boundary because earlier actions are not replay-safe: ${nonReplayableActions
        .map((action) => action.actionType)
        .join(', ')}`
    );
  }

  const blockedActions = actions
    .slice(0, reviewActionIndex)
    .filter((action) => ['blocked', 'failed'].includes(action.status));
  if (blockedActions.length > 0) {
    throw new Error(
      `Cannot inspect review boundary while earlier actions are blocked: ${blockedActions
        .map((action) => action.id)
        .join(', ')}`
    );
  }

  return {
    ...plan,
    actions: actions.map((action, index) => {
      if (index < reviewActionIndex) {
        return { ...action, status: 'completed' };
      }

      if (index === reviewActionIndex) {
        return { ...action, status: 'pending' };
      }

      return { ...action, status: 'completed' };
    })
  };
}

function startExecution(db, jobId) {
  const context = loadContext(db, jobId);
  ensureExecutablePlan(context.plan);

  updateJobPostingStatus(db, jobId, WORKFLOW_STATES.APPROVED_FOR_FILL);
  saveCheckpoint(db, {
    jobPostingId: jobId,
    state: WORKFLOW_STATES.APPROVED_FOR_FILL,
    lastCompletedStep: 'approved_for_fill',
    currentUrl: context.job.final_url || context.job.source_url,
    checkpoint: {
      ...(context.checkpoint?.checkpoint || {}),
      phase: 'approved_for_fill'
    }
  });

  updateJobPostingStatus(db, jobId, WORKFLOW_STATES.BROWSER_FILLING);
  updateApplicationPlan(db, context.plan.id, { status: 'browser_filling' });
  const startedCheckpoint = saveCheckpoint(db, {
    jobPostingId: jobId,
    state: WORKFLOW_STATES.BROWSER_FILLING,
    lastCompletedStep: 'browser_filling',
    currentUrl: context.job.final_url || context.job.source_url,
    checkpoint: {
      ...(context.checkpoint?.checkpoint || {}),
      phase: 'browser_filling'
    }
  });

  return {
    job: getJobPostingById(db, jobId),
    plan: getLatestApplicationPlanForJob(db, jobId),
    checkpoint: startedCheckpoint,
    nextAction: getNextPendingAction(db, context.plan.id)
  };
}

async function discoverInBrowser(db, jobId, args) {
  const context = loadContext(db, jobId);
  const executionOptions = buildExecutionOptions(jobId, args);
  const session = await createBrowserExecutionSession(executionOptions);

  try {
    const targetUrl = context.checkpoint?.currentUrl || context.job.final_url || context.job.source_url;
    const surface = await openApplicationSurface(session.page, targetUrl, executionOptions);
    const discovery = surface.discovery;
    const screenshotPath = await capturePageScreenshot(session.page, jobId, 'discover-browser-surface');

    const discoveryArtifact = saveJsonEvidence(db, jobId, 'field-discovery', discovery, {
      command: 'discover',
      url: discovery.url,
      fieldCount: discovery.fields.length,
      submitButtonCount: discovery.submitButtons.length,
      preApplyAction: surface.preApplyAction || null
    });
    const screenshotArtifact = saveScreenshotEvidence(db, jobId, 'field-discovery-screenshot', screenshotPath, {
      command: 'discover',
      url: discovery.url
    });

    return {
      job: context.job,
      plan: context.plan,
      discovery,
      evidence: [discoveryArtifact, screenshotArtifact]
    };
  } finally {
    await closeBrowserExecutionSession(session);
  }
}

async function runExecution(db, jobId, args) {
  let context = loadContext(db, jobId);
  if (context.job.status !== WORKFLOW_STATES.BROWSER_FILLING && context.job.status !== WORKFLOW_STATES.READY_TO_SUBMIT) {
    startExecution(db, jobId);
    context = loadContext(db, jobId);
  }

  const executionOptions = buildExecutionOptions(jobId, args);
  const savedEvidence = [];
  const session = await createBrowserExecutionSession(executionOptions);

  try {
    const execution = await runAutomaticPlan(session.page, context.job, context.plan, {
      ...executionOptions,
      startUrl: context.checkpoint?.currentUrl || context.job.final_url || context.job.source_url,
      onActionStart: async (action, meta) => {
        if (!meta.replay) {
          updateApplicationAction(db, action.id, { status: 'in_progress' });
        }
      },
      onActionSuccess: async (action, result, meta) => {
        if (result.screenshotPath) {
          savedEvidence.push(
            saveScreenshotEvidence(db, jobId, 'execution-screenshot', result.screenshotPath, {
              actionId: action.id,
              actionType: action.actionType,
              replay: meta.replay,
              currentUrl: result.currentUrl
            })
          );
        }

        savedEvidence.push(
          saveJsonEvidence(
            db,
            jobId,
            'execution-result',
            {
              actionId: action.id,
              actionType: action.actionType,
              replay: meta.replay,
              verification: result.verification || null,
              resolvedField: result.resolvedField || null,
              currentUrl: result.currentUrl
            },
            {
              actionId: action.id,
              actionType: action.actionType,
              replay: meta.replay
            }
          )
        );

        if (result.discovery && (action.actionType === 'verify_target_form' || action.actionType === 'review_before_submit')) {
          savedEvidence.push(
            saveJsonEvidence(db, jobId, 'field-discovery', result.discovery, {
              actionId: action.id,
              actionType: action.actionType,
              replay: meta.replay,
              url: result.currentUrl,
              fieldCount: result.discovery.fields.length
            })
          );
        }

        if (meta.replay) {
          return;
        }

        const nextStatus = result.blocked ? 'blocked' : 'completed';
        updateApplicationAction(db, action.id, {
          status: nextStatus,
          targetSelector: result.targetSelector || action.targetSelector,
          payload: mergeActionPayload(action, result)
        });

        let planStatus = 'browser_filling';
        let workflowState = WORKFLOW_STATES.BROWSER_FILLING;
        if (result.blocked) {
          planStatus = 'paused';
          workflowState = WORKFLOW_STATES.PAUSED;
        } else if (action.actionType === 'review_before_submit') {
          planStatus = 'ready_to_submit';
          workflowState = WORKFLOW_STATES.READY_TO_SUBMIT;
        }

        updateApplicationPlan(db, context.plan.id, { status: planStatus });
        updateJobPostingStatus(db, jobId, workflowState);
        const nextAction = getNextPendingAction(db, context.plan.id);
        saveCheckpoint(db, {
          jobPostingId: jobId,
          state: workflowState,
          lastCompletedStep: `action:${action.id}`,
          currentUrl: result.currentUrl,
          checkpoint: {
            ...(getCheckpoint(db, jobId)?.checkpoint || {}),
            phase: workflowState,
            lastCompletedActionId: action.id,
            nextActionId: nextAction ? nextAction.id : null,
            lastTargetSelector: result.targetSelector || action.targetSelector || null
          }
        });
      },
      onActionFailure: async (action, error, failureDetails, meta) => {
        if (failureDetails.screenshotPath) {
          savedEvidence.push(
            saveScreenshotEvidence(db, jobId, 'execution-failure-screenshot', failureDetails.screenshotPath, {
              actionId: action.id,
              actionType: action.actionType,
              replay: meta.replay,
              currentUrl: failureDetails.currentUrl
            })
          );
        }

        savedEvidence.push(
          saveJsonEvidence(
            db,
            jobId,
            'execution-failure',
            {
              actionId: action.id,
              actionType: action.actionType,
              replay: meta.replay,
              error: error.message,
              currentUrl: failureDetails.currentUrl,
              diagnostics: error.diagnostics || null
            },
            {
              actionId: action.id,
              actionType: action.actionType,
              replay: meta.replay
            }
          )
        );

        if (isFieldMatchDiagnostics(error.diagnostics)) {
          savedEvidence.push(
            saveJsonEvidence(
              db,
              jobId,
              'execution-match-diagnostics',
              {
                actionId: action.id,
                actionType: action.actionType,
                replay: meta.replay,
                error: error.message,
                currentUrl: failureDetails.currentUrl,
                diagnostics: error.diagnostics
              },
              {
                actionId: action.id,
                actionType: action.actionType,
                replay: meta.replay,
                targetFieldId: error.diagnostics.targetFieldId,
                candidateCount: error.diagnostics.candidateCount ?? null
              }
            )
          );
        }

        if (meta.replay) {
          return;
        }

        updateApplicationAction(db, action.id, { status: 'failed' });
        updateApplicationPlan(db, context.plan.id, { status: 'paused' });
        updateJobPostingStatus(db, jobId, WORKFLOW_STATES.PAUSED);
        saveCheckpoint(db, {
          jobPostingId: jobId,
          state: WORKFLOW_STATES.PAUSED,
          lastCompletedStep: `failed_action:${action.id}`,
          currentUrl: failureDetails.currentUrl,
          checkpoint: {
            ...(getCheckpoint(db, jobId)?.checkpoint || {}),
            phase: 'paused',
            failedActionId: action.id,
            failureMessage: error.message,
            failureDiagnostics: error.diagnostics || null
          }
        });
      }
    });

    return {
      status: execution.status,
      blocker: execution.blocker || null,
      results: execution.results,
      job: getJobPostingById(db, jobId),
      plan: getLatestApplicationPlanForJob(db, jobId),
      checkpoint: getCheckpoint(db, jobId),
      evidence: listEvidenceArtifacts(db, jobId)
    };
  } finally {
    await closeBrowserExecutionSession(session);
  }
}

async function inspectReviewBoundary(db, jobId, args) {
  const context = loadContext(db, jobId);
  const inspectionPlan = buildReviewInspectionPlan(context.plan);
  const executionOptions = buildExecutionOptions(jobId, args);
  const savedEvidence = [];
  const session = await createBrowserExecutionSession(executionOptions);

  try {
    const execution = await runAutomaticPlan(session.page, context.job, inspectionPlan, {
      ...executionOptions,
      startUrl: context.checkpoint?.currentUrl || context.job.final_url || context.job.source_url,
      onActionSuccess: async (action, result, meta) => {
        if (meta.replay) {
          return;
        }

        if (result.screenshotPath) {
          savedEvidence.push(
            saveScreenshotEvidence(db, jobId, 'review-inspection-screenshot', result.screenshotPath, {
              command: 'inspect',
              actionId: action.id,
              actionType: action.actionType,
              currentUrl: result.currentUrl
            })
          );
        }

        savedEvidence.push(
          saveJsonEvidence(
            db,
            jobId,
            'review-inspection-result',
            {
              actionId: action.id,
              actionType: action.actionType,
              verification: result.verification || null,
              currentUrl: result.currentUrl
            },
            {
              command: 'inspect',
              actionId: action.id,
              actionType: action.actionType
            }
          )
        );

        if (result.discovery) {
          savedEvidence.push(
            saveJsonEvidence(db, jobId, 'review-inspection-discovery', result.discovery, {
              command: 'inspect',
              actionId: action.id,
              actionType: action.actionType,
              url: result.currentUrl,
              fieldCount: result.discovery.fields.length
            })
          );
        }
      },
      onActionFailure: async (action, error, failureDetails) => {
        if (failureDetails.screenshotPath) {
          savedEvidence.push(
            saveScreenshotEvidence(
              db,
              jobId,
              'review-inspection-failure-screenshot',
              failureDetails.screenshotPath,
              {
                command: 'inspect',
                actionId: action.id,
                actionType: action.actionType,
                currentUrl: failureDetails.currentUrl
              }
            )
          );
        }

        savedEvidence.push(
          saveJsonEvidence(
            db,
            jobId,
            'review-inspection-failure',
            {
              actionId: action.id,
              actionType: action.actionType,
              error: error.message,
              currentUrl: failureDetails.currentUrl,
              diagnostics: error.diagnostics || null
            },
            {
              command: 'inspect',
              actionId: action.id,
              actionType: action.actionType
            }
          )
        );
      }
    });

    return {
      status: execution.status,
      blocker: execution.blocker || null,
      results: execution.results,
      job: context.job,
      plan: context.plan,
      checkpoint: context.checkpoint,
      evidence: savedEvidence
    };
  } finally {
    await closeBrowserExecutionSession(session);
  }
}

function summarizeSubmitButtons(submitButtons) {
  return (submitButtons || []).map((button) => ({
    text: cleanString(button.text),
    visible: Boolean(button.visible),
    disabled: Boolean(button.disabled),
    selector: button.selector || null,
    isSubmitAction: /submit/i.test(cleanString(button.text))
  }));
}

function buildReadinessSummary(inspection) {
  const reviewResult = (inspection.results || []).find(
    (result) => result.actionType === 'review_before_submit' && !result.replay
  );
  if (!reviewResult) {
    throw new Error('Inspection did not produce a fresh review_before_submit result.');
  }

  const verification = reviewResult.verification || {};
  const missingRequiredFields = Array.isArray(verification.missingRequiredFields)
    ? verification.missingRequiredFields
    : [];
  const submitButtons = summarizeSubmitButtons(verification.submitButtons);
  const actionableSubmitButtons = submitButtons.filter(
    (button) => button.isSubmitAction && button.visible && !button.disabled
  );
  const readinessStatus =
    inspection.status === 'ready_to_submit' &&
    missingRequiredFields.length === 0 &&
    actionableSubmitButtons.length > 0
      ? 'ready'
      : 'blocked';

  const resultArtifact = (inspection.evidence || []).find(
    (artifact) => artifact.artifactType === 'review-inspection-result'
  );
  const screenshotArtifact = (inspection.evidence || []).find(
    (artifact) => artifact.artifactType === 'review-inspection-screenshot'
  );

  return {
    status: readinessStatus,
    readyToSubmit: readinessStatus === 'ready',
    currentUrl: reviewResult.currentUrl || inspection.checkpoint?.currentUrl || null,
    missingRequiredFields,
    fieldCount: verification.fieldCount || null,
    submitButtons,
    actionableSubmitButtons,
    evidence: {
      reviewResultPath: resultArtifact?.filePath || null,
      reviewScreenshotPath: screenshotArtifact?.filePath || null
    },
    job: inspection.job
      ? {
          id: inspection.job.id,
          title: inspection.job.title,
          companyName: inspection.job.company_name,
          status: inspection.job.status
        }
      : null,
    checkpoint: inspection.checkpoint
      ? {
          state: inspection.checkpoint.state,
          lastCompletedStep: inspection.checkpoint.lastCompletedStep,
          currentUrl: inspection.checkpoint.currentUrl
        }
      : null
  };
}

async function getSubmitReadiness(db, jobId, args) {
  const inspection = await inspectReviewBoundary(db, jobId, args);
  const readinessSummary = buildReadinessSummary(inspection);
  const aliases = writeLatestReadyAliases(jobId, {
    ...readinessSummary,
    aliases: {
      latestStatusJsonPath: buildLatestStatusAliasPath(jobId),
      latestStatusSummaryPath: buildLatestStatusSummaryAliasPath(jobId)
    }
  });
  writeLatestStatusAlias(jobId);

  return selectReadinessOutputMode(
    {
      ...readinessSummary,
      aliases: {
        ...aliases,
        latestStatusJsonPath: buildLatestStatusAliasPath(jobId),
        latestStatusSummaryPath: buildLatestStatusSummaryAliasPath(jobId)
      }
    },
    args
  );
}

function ensureSubmitConfirmed(args) {
  if (!toBool(args['confirm-submit'], false)) {
    throw new Error('submit is irreversible and requires --confirm-submit true.');
  }
}

async function submitJobApplication(db, jobId, args) {
  ensureSubmitConfirmed(args);

  const context = loadContext(db, jobId);
  if (context.job.status !== WORKFLOW_STATES.READY_TO_SUBMIT) {
    throw new Error(`Job ${jobId} is not at the submit gate. Current status: ${context.job.status}`);
  }

  const inspectionPlan = buildReviewInspectionPlan(context.plan);
  const executionOptions = buildExecutionOptions(jobId, args);
  const savedEvidence = [];
  const session = await createBrowserExecutionSession(executionOptions);

  try {
    await navigateToApplicationPage(session.page, context.checkpoint?.currentUrl || context.job.final_url || context.job.source_url);

    const execution = await runAutomaticPlan(session.page, context.job, inspectionPlan, {
      ...executionOptions,
      startUrl: context.checkpoint?.currentUrl || context.job.final_url || context.job.source_url,
      onActionSuccess: async (action, result, meta) => {
        if (meta.replay) {
          return;
        }

        if (result.screenshotPath) {
          savedEvidence.push(
            saveScreenshotEvidence(db, jobId, 'submission-review-screenshot', result.screenshotPath, {
              command: 'submit',
              actionId: action.id,
              actionType: action.actionType,
              currentUrl: result.currentUrl
            })
          );
        }

        savedEvidence.push(
          saveJsonEvidence(
            db,
            jobId,
            'submission-review-result',
            {
              actionId: action.id,
              actionType: action.actionType,
              verification: result.verification || null,
              currentUrl: result.currentUrl
            },
            {
              command: 'submit',
              actionId: action.id,
              actionType: action.actionType
            }
          )
        );
      },
      onActionFailure: async (action, error, failureDetails) => {
        if (failureDetails.screenshotPath) {
          savedEvidence.push(
            saveScreenshotEvidence(db, jobId, 'submission-failure-screenshot', failureDetails.screenshotPath, {
              command: 'submit',
              actionId: action.id,
              actionType: action.actionType,
              currentUrl: failureDetails.currentUrl
            })
          );
        }

        savedEvidence.push(
          saveJsonEvidence(
            db,
            jobId,
            'submission-failure',
            {
              phase: 'review_gate',
              actionId: action.id,
              actionType: action.actionType,
              error: error.message,
              currentUrl: failureDetails.currentUrl,
              diagnostics: error.diagnostics || null
            },
            {
              command: 'submit',
              phase: 'review_gate',
              actionId: action.id,
              actionType: action.actionType
            }
          )
        );
      }
    });

    if (execution.status !== 'ready_to_submit') {
      throw new Error(execution.blocker?.message || 'Failed to reach the live review gate before submission.');
    }

    const reviewResult = [...(execution.results || [])]
      .reverse()
      .find((result) => result.actionType === 'review_before_submit' && !result.replay);
    if (!reviewResult) {
      throw new Error('Submit flow did not produce a review_before_submit result.');
    }

    const submission = await submitReadyApplication(session.page, reviewResult.discovery, executionOptions);
    const submissionScreenshotEvidence = saveScreenshotEvidence(
      db,
      jobId,
      'submission-screenshot',
      submission.screenshotPath,
      {
        command: 'submit',
        currentUrl: submission.currentUrl,
        submitted: submission.submitted
      }
    );
    const submissionResultEvidence = saveJsonEvidence(
      db,
      jobId,
      'submission-result',
      submission,
      {
        command: 'submit',
        currentUrl: submission.currentUrl,
        submitted: submission.submitted
      }
    );
    savedEvidence.push(submissionScreenshotEvidence, submissionResultEvidence);

    if (!submission.submitted) {
      if (submission.verificationError) {
        throw new Error(`The site rejected the application after the submit attempt: ${submission.verificationError}`);
      }

      if (submission.humanVerificationRequired && !submission.humanVerificationCleared) {
        throw new Error(
          'A human-verification challenge appeared after the submit click. Solve it manually with --pause-on-challenge true, then let the command continue.'
        );
      }

      if (submission.timedOutWaitingForOutcome) {
        throw new Error(
          'The submit attempt is still pending after manual wait time expired. Keep the browser open longer or rerun with a larger --challenge-timeout-ms value.'
        );
      }

      if (submission.pageClosed) {
        throw new Error('The browser window closed before a submission confirmation or site error was detected.');
      }

      throw new Error('The submit click completed, but no submission confirmation or explicit site error was detected.');
    }

    updateApplicationPlan(db, context.plan.id, { status: 'submitted' });
    updateJobPostingStatus(db, jobId, WORKFLOW_STATES.SUBMITTED);
    const checkpoint = saveCheckpoint(db, {
      jobPostingId: jobId,
      state: WORKFLOW_STATES.SUBMITTED,
      lastCompletedStep: 'submitted',
      currentUrl: submission.currentUrl,
      checkpoint: {
        ...(context.checkpoint?.checkpoint || {}),
        phase: 'submitted',
        submittedAt: new Date().toISOString(),
        submittedUrl: submission.currentUrl,
        confirmationText: submission.confirmationText,
        reviewResultPath: submissionResultEvidence.filePath,
        reviewScreenshotPath: submissionScreenshotEvidence.filePath
      }
    });

    const latestStatus = writeLatestStatusAlias(jobId, {
      job: {
        status: WORKFLOW_STATES.SUBMITTED
      },
      workflow: {
        storedJobStatus: WORKFLOW_STATES.SUBMITTED,
        checkpointState: WORKFLOW_STATES.SUBMITTED,
        lastCompletedStep: 'submitted',
        currentUrl: submission.currentUrl,
        readyToSubmit: false
      },
      readiness: {
        status: 'submitted',
        readyToSubmit: false,
        currentUrl: submission.currentUrl,
        missingRequiredFields: [],
        actionableSubmitButtons: []
      },
      aliases: {
        submissionResultPath: submissionResultEvidence.filePath,
        submissionScreenshotPath: submissionScreenshotEvidence.filePath
      }
    });

    return {
      status: 'submitted',
      job: getJobPostingById(db, jobId),
      plan: getLatestApplicationPlanForJob(db, jobId),
      checkpoint,
      submission,
      evidence: savedEvidence,
      aliases: {
        latestStatusJsonPath: latestStatus.latestStatusJsonPath,
        latestStatusSummaryPath: latestStatus.latestStatusSummaryPath
      }
    };
  } finally {
    await closeBrowserExecutionSession(session);
  }
}

function completeAction(db, jobId, args) {
  const context = loadContext(db, jobId);
  const actionId = Number(args['action-id']);
  if (!actionId) {
    throw new Error('action-id is required for complete');
  }

  const action = getApplicationActionById(db, actionId);
  if (!action || action.applicationPlanId !== context.plan.id) {
    throw new Error(`Action ${actionId} does not belong to the latest plan for job ${jobId}.`);
  }

  updateApplicationAction(db, actionId, { status: 'completed' });

  const note = args.note || `Completed action ${actionId}`;
  const evidence = saveEvidenceArtifact(db, {
    jobPostingId: jobId,
    artifactType: 'execution-note',
    content: note,
    extension: 'txt',
    metadata: {
      actionId,
      actionType: action.actionType,
      currentUrl: args['current-url'] || null
    }
  });

  const nextAction = getNextPendingAction(db, context.plan.id);
  let nextState = WORKFLOW_STATES.BROWSER_FILLING;
  let planStatus = 'browser_filling';
  if (!nextAction) {
    nextState = WORKFLOW_STATES.READY_TO_SUBMIT;
    planStatus = 'ready_to_submit';
  }

  updateApplicationPlan(db, context.plan.id, { status: planStatus });
  updateJobPostingStatus(db, jobId, nextState);
  const checkpoint = saveCheckpoint(db, {
    jobPostingId: jobId,
    state: nextState,
    lastCompletedStep: `action:${actionId}`,
    currentUrl: args['current-url'] || context.job.final_url || context.job.source_url,
    checkpoint: {
      ...(context.checkpoint?.checkpoint || {}),
      phase: nextState,
      lastCompletedActionId: actionId,
      nextActionId: nextAction ? nextAction.id : null
    }
  });

  return {
    completedAction: getApplicationActionById(db, actionId),
    nextAction,
    job: getJobPostingById(db, jobId),
    plan: getLatestApplicationPlanForJob(db, jobId),
    checkpoint,
    evidence
  };
}

async function main() {
  const { args, positionals } = parseArgs(process.argv.slice(2));
  const command = positionals[0] || 'show';
  const jobId = Number(args['job-id']);
  if (!jobId) {
    console.error(usage());
    process.exit(1);
  }

  const db = getDatabase();
  let result;
  if (command === 'show') {
    result = summarize(db, jobId);
  } else if (command === 'ready') {
    result = await getSubmitReadiness(db, jobId, args);
  } else if (command === 'submit') {
    result = await submitJobApplication(db, jobId, args);
  } else if (command === 'discover') {
    result = await discoverInBrowser(db, jobId, args);
  } else if (command === 'run') {
    result = await runExecution(db, jobId, args);
  } else if (command === 'inspect') {
    result = await inspectReviewBoundary(db, jobId, args);
  } else if (command === 'start') {
    result = startExecution(db, jobId);
  } else if (command === 'complete') {
    result = completeAction(db, jobId, args);
  } else {
    console.error(usage());
    process.exit(1);
  }

  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  closeDatabase();
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`Failed to execute application plan: ${error.message}`);
    process.exit(1);
  });
}

module.exports = {
  parseArgs,
  summarize,
  getSubmitReadiness,
  submitJobApplication,
  startExecution,
  discoverInBrowser,
  runExecution,
  inspectReviewBoundary,
  completeAction
};