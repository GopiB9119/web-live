const { getDatabase, closeDatabase } = require('../storage/db');
const {
  getJobPostingById,
  getLatestMatchScore,
  getLatestReviewDecision,
  getLatestRiskAssessment,
  listJobPostings,
  saveReviewDecision,
  updateJobPostingStatus
} = require('../storage/repositories/job-repository');
const { getCheckpoint, saveCheckpoint } = require('../workflow/checkpoint-store');
const { WORKFLOW_STATES } = require('../workflow/state-machine');

function parseArgs(argv) {
  const args = {};
  const positionals = [];

  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (!value.startsWith('--')) {
      positionals.push(value);
      continue;
    }

    const key = value.slice(2);
    const nextValue = argv[index + 1];
    if (nextValue && !nextValue.startsWith('--')) {
      args[key] = nextValue;
      index += 1;
    } else {
      args[key] = 'true';
    }
  }

  return { args, positionals };
}

function usage() {
  return [
    'Usage:',
    '  node src/review/review-jobs-cli.js list',
    '  node src/review/review-jobs-cli.js decide --job-id 1 --decision approve --notes "Looks good"',
    '',
    'Decisions:',
    '  approve -> shortlisted',
    '  reject  -> rejected',
    '  defer   -> paused'
  ].join('\n');
}

function mapDecisionToState(decision) {
  switch (decision) {
    case 'approve':
      return WORKFLOW_STATES.SHORTLISTED;
    case 'reject':
      return WORKFLOW_STATES.REJECTED;
    case 'defer':
      return WORKFLOW_STATES.PAUSED;
    default:
      throw new Error(`Unsupported review decision: ${decision}`);
  }
}

function listQueue(db) {
  const jobs = listJobPostings(db);
  return jobs.map((job) => ({
    id: job.id,
    title: job.title,
    companyName: job.company_name,
    status: job.status,
    sourceDomain: job.final_domain || job.source_domain,
    trust: getLatestRiskAssessment(db, job.id),
    match: getLatestMatchScore(db, job.id),
    review: getLatestReviewDecision(db, job.id)
  }));
}

function decide(db, args) {
  const jobId = Number(args['job-id']);
  const decision = String(args.decision || '').trim().toLowerCase();
  if (!jobId || !decision) {
    throw new Error('job-id and decision are required');
  }

  const job = getJobPostingById(db, jobId);
  if (!job) {
    throw new Error(`Job not found: ${jobId}`);
  }

  const targetState = mapDecisionToState(decision);
  saveReviewDecision(db, {
    jobPostingId: jobId,
    decision,
    notes: args.notes || null,
    targetState
  });
  updateJobPostingStatus(db, jobId, targetState);

  const checkpoint = getCheckpoint(db, jobId);
  saveCheckpoint(db, {
    jobPostingId: jobId,
    state: targetState,
    lastCompletedStep: `review:${decision}`,
    currentUrl: checkpoint?.currentUrl || job.final_url || job.source_url,
    checkpoint: {
      ...(checkpoint?.checkpoint || {}),
      reviewDecision: decision,
      reviewNotes: args.notes || null,
      reviewState: targetState
    }
  });

  return {
    jobId,
    decision,
    targetState,
    job: getJobPostingById(db, jobId),
    review: getLatestReviewDecision(db, jobId)
  };
}

function main() {
  const { args, positionals } = parseArgs(process.argv.slice(2));
  const command = positionals[0] || 'list';
  const db = getDatabase();

  let result;
  if (command === 'list') {
    result = listQueue(db);
  } else if (command === 'decide') {
    result = decide(db, args);
  } else {
    console.error(usage());
    process.exit(1);
  }

  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  closeDatabase();
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(`Failed to review jobs: ${error.message}`);
    process.exit(1);
  }
}

module.exports = {
  parseArgs,
  mapDecisionToState,
  listQueue,
  decide
};