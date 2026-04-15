const { spawnSync } = require('child_process');

const filesToCheck = [
  'playwright-edge-mcp.js',
  'scripts/set-mcp-owner.js',
  'scripts/mcp-init-page.js',
  'src/profile/profile-schema.js',
  'src/profile/extract-resume.js',
  'src/storage/db.js',
  'src/storage/repositories/profile-repository.js',
  'src/storage/repositories/job-repository.js',
  'src/storage/repositories/application-plan-repository.js',
  'src/storage/init-db.js',
  'src/storage/seed-profile.js',
  'src/workflow/state-machine.js',
  'src/workflow/checkpoint-store.js',
  'src/sources/source-registry.js',
  'src/sources/adapters/manual-job-adapter.js',
  'src/sources/adapters/lever-job-adapter.js',
  'src/sources/fetch-job-from-url.js',
  'src/jobs/job-schema.js',
  'src/jobs/normalize-job.js',
  'src/jobs/score-job.js',
  'src/jobs/intake-job.js',
  'src/jobs/fetch-and-intake-job.js',
  'src/planner/cover-letter.js',
  'src/planner/application-preferences.js',
  'src/planner/answer-from-resume.js',
  'src/planner/official-ats-fields.js',
  'src/planner/build-application-plan.js',
  'src/planner/build-application-plan-cli.js',
  'src/planner/apply-manual-answer-cli.js',
  'src/evidence/evidence-store.js',
  'src/evidence/latest-job-status.js',
  'src/executor/field-discovery.js',
  'src/executor/browser-plan-runner.js',
  'src/executor/execute-plan-cli.js',
  'src/trust/evaluate-job.js',
  'src/trust/evaluate-job-cli.js',
  'src/review/review-jobs-cli.js',
  'scripts/prepare-official-ats-job.js'
];

for (const filePath of filesToCheck) {
  const result = spawnSync(process.execPath, ['--check', filePath], {
    stdio: 'inherit'
  });

  if (result.status !== 0) {
    process.exit(result.status || 1);
  }
}

const leverAdapterCheck = spawnSync(process.execPath, ['scripts/check-lever-job-adapter.js'], {
  stdio: 'inherit'
});

if (leverAdapterCheck.status !== 0) {
  process.exit(leverAdapterCheck.status || 1);
}

const ashbyAdapterCheck = spawnSync(process.execPath, ['scripts/check-ashby-job-adapter.js'], {
  stdio: 'inherit'
});

if (ashbyAdapterCheck.status !== 0) {
  process.exit(ashbyAdapterCheck.status || 1);
}

const greenhouseAdapterCheck = spawnSync(process.execPath, ['scripts/check-greenhouse-job-adapter.js'], {
  stdio: 'inherit'
});

if (greenhouseAdapterCheck.status !== 0) {
  process.exit(greenhouseAdapterCheck.status || 1);
}

const fetchJobCheck = spawnSync(process.execPath, ['scripts/check-fetch-job-from-url.js'], {
  stdio: 'inherit'
});

if (fetchJobCheck.status !== 0) {
  process.exit(fetchJobCheck.status || 1);
}

const fetchAndIntakeJobCheck = spawnSync(process.execPath, ['scripts/check-fetch-and-intake-job.js'], {
  stdio: 'inherit'
});

if (fetchAndIntakeJobCheck.status !== 0) {
  process.exit(fetchAndIntakeJobCheck.status || 1);
}

const latestJobStatusCheck = spawnSync(process.execPath, ['scripts/check-latest-job-status.js'], {
  stdio: 'inherit'
});

if (latestJobStatusCheck.status !== 0) {
  process.exit(latestJobStatusCheck.status || 1);
}

const coverLetterCheck = spawnSync(process.execPath, ['scripts/check-cover-letter-generation.js'], {
  stdio: 'inherit'
});

if (coverLetterCheck.status !== 0) {
  process.exit(coverLetterCheck.status || 1);
}

const applicationPreferencesCheck = spawnSync(process.execPath, ['scripts/check-application-preferences.js'], {
  stdio: 'inherit'
});

if (applicationPreferencesCheck.status !== 0) {
  process.exit(applicationPreferencesCheck.status || 1);
}

const trustEvaluationCheck = spawnSync(process.execPath, ['scripts/check-evaluate-job-trust.js'], {
  stdio: 'inherit'
});

if (trustEvaluationCheck.status !== 0) {
  process.exit(trustEvaluationCheck.status || 1);
}

const fieldDiscoveryCheck = spawnSync(process.execPath, ['scripts/check-field-discovery.js'], {
  stdio: 'inherit'
});

if (fieldDiscoveryCheck.status !== 0) {
  process.exit(fieldDiscoveryCheck.status || 1);
}