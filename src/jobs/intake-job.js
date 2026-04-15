const fs = require('fs');
const path = require('path');

const { adaptManualJobInput } = require('../sources/adapters/manual-job-adapter');
const { normalizeJob } = require('./normalize-job');
const { scoreJobAgainstProfile } = require('./score-job');
const { getDatabase, closeDatabase } = require('../storage/db');
const {
  createJobPosting,
  findJobPostingByCanonicalUrl,
  getJobPostingById,
  saveMatchScore,
  saveRiskAssessment,
  updateJobPostingContent,
  updateJobPostingStatus
} = require('../storage/repositories/job-repository');
const { getLatestProfile } = require('../storage/repositories/profile-repository');
const { evaluateJobTrust } = require('../trust/evaluate-job');
const { saveCheckpoint, replaceCheckpoint } = require('../workflow/checkpoint-store');
const { WORKFLOW_STATES } = require('../workflow/state-machine');

const REEVALUATE_EXISTING_STATES = new Set([
  WORKFLOW_STATES.DISCOVERED,
  WORKFLOW_STATES.NORMALIZED,
  WORKFLOW_STATES.TRUST_CHECKED,
  WORKFLOW_STATES.BLOCKED,
  WORKFLOW_STATES.REVIEW_REQUIRED,
  WORKFLOW_STATES.SCORED
]);

function buildTrustSummary(evaluation) {
  return {
    decision: evaluation.decision,
    riskScore: evaluation.riskScore,
    triggeredRuleCodes: evaluation.triggeredRules.map((rule) => rule.code)
  };
}

function buildMatchSummary(matchScore) {
  if (!matchScore) {
    return null;
  }

  return {
    overallScore: matchScore.overallScore,
    skillOverlapScore: matchScore.skillOverlapScore,
    roleAlignmentScore: matchScore.roleAlignmentScore,
    seniorityScore: matchScore.seniorityScore,
    domainRelevanceScore: matchScore.domainRelevanceScore,
    explanationText: matchScore.explanationText
  };
}

function computeMatchScore(db, normalizedJob, jobPostingId, evaluation) {
  const latestProfile = getLatestProfile(db);
  if (!latestProfile || evaluation.decision === 'block') {
    return null;
  }

  const matchScore = scoreJobAgainstProfile(normalizedJob, latestProfile);
  saveMatchScore(db, {
    jobPostingId,
    candidateProfileId: latestProfile.id,
    overallScore: matchScore.overallScore,
    skillOverlapScore: matchScore.skillOverlapScore,
    roleAlignmentScore: matchScore.roleAlignmentScore,
    seniorityScore: matchScore.seniorityScore,
    domainRelevanceScore: matchScore.domainRelevanceScore,
    explanationText: matchScore.explanationText,
    computedAt: matchScore.computedAt
  });

  return matchScore;
}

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

function buildRawJobFromArgs(args) {
  return {
    sourceUrl: args['source-url'] || '',
    finalUrl: args['final-url'] || '',
    title: args.title || '',
    companyName: args['company-name'] || '',
    locationText: args.location || '',
    employmentType: args['employment-type'] || '',
    descriptionText: args.description || '',
    postedAtText: args['posted-at'] || '',
    recruiterEmail: args['recruiter-email'] || '',
    contactChannels: args['contact-channels'] || '',
    attachmentNames: args['attachment-names'] || '',
    notes: args.notes || '',
    employerVerified: args['employer-verified'] === 'true'
  };
}

function loadRawJob(args) {
  if (args.input) {
    return JSON.parse(fs.readFileSync(path.resolve(args.input), 'utf8'));
  }

  return buildRawJobFromArgs(args);
}

function usage() {
  return [
    'Usage:',
    '  node src/jobs/intake-job.js --input path/to/job.json',
    '  node src/jobs/intake-job.js --source-url https://jobs.example.com/role --company-name Example --title "Software Engineer" --description "..."',
    '',
    'Optional flags:',
    '  --final-url <url>',
    '  --location <text>',
    '  --employment-type <text>',
    '  --posted-at <text>',
    '  --recruiter-email <email>',
    '  --contact-channels whatsapp,linkedin',
    '  --attachment-names offer.pdf',
    '  --notes "extra notes"',
    '  --employer-verified true',
    '  --refresh-existing true',
    '  --output path/to/intake.json'
  ].join('\n');
}

function determinePostTrustState(decision, profileAvailable) {
  if (decision === 'block') {
    return WORKFLOW_STATES.BLOCKED;
  }

  if (decision === 'review') {
    return WORKFLOW_STATES.REVIEW_REQUIRED;
  }

  return profileAvailable ? WORKFLOW_STATES.SCORED : WORKFLOW_STATES.TRUST_CHECKED;
}

function intakeJob(rawJob, options = {}) {
  const db = options.db || getDatabase();
  const shouldClose = !options.db;

  try {
    const adaptedJob = adaptManualJobInput(rawJob);
    const normalizedJob = normalizeJob(adaptedJob);
    const existing = findJobPostingByCanonicalUrl(db, normalizedJob.sourceUrl, normalizedJob.finalUrl);

    if (existing) {
      if (options.refreshExisting) {
        const refreshedJob = updateJobPostingContent(db, existing.id, {
          ...normalizedJob,
          status: existing.status
        });

        if (!REEVALUATE_EXISTING_STATES.has(existing.status)) {
          return {
            duplicate: true,
            refreshed: true,
            existingJob: refreshedJob
          };
        }

        const evaluation = evaluateJobTrust(normalizedJob, {
          employerVerified: normalizedJob.employerVerified
        });
        saveRiskAssessment(db, {
          jobPostingId: existing.id,
          decision: evaluation.decision,
          riskScore: evaluation.riskScore,
          triggeredRules: evaluation.triggeredRules,
          sourceAssessment: evaluation.sourceAssessment,
          evaluation
        });

        const matchScore = computeMatchScore(db, normalizedJob, existing.id, evaluation);
        const finalState = determinePostTrustState(evaluation.decision, Boolean(matchScore));
        updateJobPostingStatus(db, existing.id, finalState);
        replaceCheckpoint(db, {
          jobPostingId: existing.id,
          state: finalState,
          lastCompletedStep: finalState,
          currentUrl: normalizedJob.finalUrl,
          checkpoint: {
            phase: finalState,
            riskDecision: evaluation.decision,
            matchScore: matchScore ? matchScore.overallScore : null,
            reintake: true,
            previousState: existing.status
          }
        });

        return {
          duplicate: true,
          refreshed: true,
          existingJob: getJobPostingById(db, existing.id),
          trust: buildTrustSummary(evaluation),
          match: buildMatchSummary(matchScore),
          finalState
        };
      }

      return {
        duplicate: true,
        existingJob: existing
      };
    }

    const jobPostingId = createJobPosting(db, normalizedJob);
    saveCheckpoint(db, {
      jobPostingId,
      state: WORKFLOW_STATES.NORMALIZED,
      lastCompletedStep: 'normalized',
      currentUrl: normalizedJob.finalUrl,
      checkpoint: {
        phase: 'normalized',
        sourceUrl: normalizedJob.sourceUrl,
        finalUrl: normalizedJob.finalUrl
      }
    });

    saveCheckpoint(db, {
      jobPostingId,
      state: WORKFLOW_STATES.TRUST_CHECKED,
      lastCompletedStep: 'trust_checked',
      currentUrl: normalizedJob.finalUrl,
      checkpoint: {
        phase: 'trust_checked'
      }
    });

    const evaluation = evaluateJobTrust(normalizedJob, {
      employerVerified: normalizedJob.employerVerified
    });
    saveRiskAssessment(db, {
      jobPostingId,
      decision: evaluation.decision,
      riskScore: evaluation.riskScore,
      triggeredRules: evaluation.triggeredRules,
      sourceAssessment: evaluation.sourceAssessment,
      evaluation
    });

    const matchScore = computeMatchScore(db, normalizedJob, jobPostingId, evaluation);

    const finalState = determinePostTrustState(evaluation.decision, Boolean(matchScore));
    updateJobPostingStatus(db, jobPostingId, finalState);
    saveCheckpoint(db, {
      jobPostingId,
      state: finalState,
      lastCompletedStep: finalState,
      currentUrl: normalizedJob.finalUrl,
      checkpoint: {
        phase: finalState,
        riskDecision: evaluation.decision,
        matchScore: matchScore ? matchScore.overallScore : null
      }
    });

    return {
      jobPosting: getJobPostingById(db, jobPostingId),
      trust: buildTrustSummary(evaluation),
      match: buildMatchSummary(matchScore),
      finalState
    };
  } finally {
    if (shouldClose) {
      closeDatabase();
    }
  }
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const rawJob = loadRawJob(args);

  if (!(rawJob.sourceUrl || rawJob.source_url || rawJob.url || rawJob.jobUrl)) {
    console.error(usage());
    process.exit(1);
  }

  const response = intakeJob(rawJob, {
    refreshExisting: args['refresh-existing'] === 'true'
  });

  if (args.output) {
    const outputPath = path.resolve(args.output);
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(outputPath, `${JSON.stringify(response, null, 2)}\n`, 'utf8');
  }

  process.stdout.write(`${JSON.stringify(response, null, 2)}\n`);
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(`Failed to intake job: ${error.message}`);
    process.exit(1);
  }
}

module.exports = {
  parseArgs,
  buildRawJobFromArgs,
  determinePostTrustState,
  intakeJob
};