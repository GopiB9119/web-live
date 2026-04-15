const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const {
  buildLatestStatusAliasPath,
  buildLatestStatusSummaryAliasPath,
  writeLatestStatusAlias
} = require('../src/evidence/latest-job-status');

const jobId = 999901;
const jobDir = path.join(process.cwd(), 'data', 'artifacts', `job-${jobId}`);
const latestFetchJsonPath = path.join(jobDir, 'latest-fetch.json');
const latestFetchSummaryPath = path.join(jobDir, 'latest-fetch-summary.txt');
const latestReadyJsonPath = path.join(jobDir, 'latest-ready.json');
const latestReadyScreenshotPath = path.join(jobDir, 'latest-ready.png');
const latestStatusSummaryPath = buildLatestStatusSummaryAliasPath(jobId);

fs.rmSync(jobDir, { recursive: true, force: true });
fs.mkdirSync(jobDir, { recursive: true });

fs.writeFileSync(
  latestFetchJsonPath,
  `${JSON.stringify(
    {
      adapter: 'lever',
      fetchedUrl: 'https://jobs.example.com/example/apply',
      finalUrl: 'https://jobs.example.com/example/apply',
      fetchedJob: {
        title: 'Senior Software Engineer',
        companyName: 'Example Co',
        locationText: 'Remote',
        employmentType: 'Full-time',
        descriptionText: 'Example description text',
        postedAtText: '2026-04-01',
        rawInput: {
          contentUrl: 'https://jobs.example.com/example'
        }
      },
      intake: {
        duplicate: true,
        existingJob: {
          id: jobId,
          title: 'Senior Software Engineer',
          company_name: 'Example Co',
          status: 'ready_to_submit',
          location_text: 'Remote',
          employment_type: 'Full-time',
          posted_at_text: '2026-04-01',
          description_text: 'Example description text'
        }
      },
      aliases: {
        latestFetchJsonPath,
        latestFetchSummaryPath,
        latestStatusJsonPath: buildLatestStatusAliasPath(jobId),
        latestStatusSummaryPath
      }
    },
    null,
    2
  )}\n`,
  'utf8'
);
fs.writeFileSync(latestFetchSummaryPath, 'Latest Fetch Summary\n', 'utf8');

fs.writeFileSync(
  latestReadyJsonPath,
  `${JSON.stringify(
    {
      status: 'ready',
      readyToSubmit: true,
      currentUrl: 'https://jobs.example.com/example/apply',
      missingRequiredFields: [],
      fieldCount: 8,
      actionableSubmitButtons: [
        {
          text: 'Submit application',
          selector: '#btn-submit',
          visible: true,
          disabled: false,
          isSubmitAction: true
        }
      ],
      evidence: {
        reviewResultPath: path.join(jobDir, 'review-inspection-result.json'),
        reviewScreenshotPath: path.join(jobDir, 'review-before-submit.png')
      },
      job: {
        id: jobId,
        title: 'Senior Software Engineer',
        companyName: 'Example Co',
        status: 'ready_to_submit'
      },
      checkpoint: {
        state: 'ready_to_submit',
        lastCompletedStep: 'action:10',
        currentUrl: 'https://jobs.example.com/example/apply'
      },
      aliases: {
        latestReadyJsonPath,
        latestReadyScreenshotPath,
        latestStatusJsonPath: buildLatestStatusAliasPath(jobId),
        latestStatusSummaryPath
      }
    },
    null,
    2
  )}\n`,
  'utf8'
);
fs.writeFileSync(latestReadyScreenshotPath, 'placeholder', 'utf8');

const result = writeLatestStatusAlias(jobId);
const latestStatus = JSON.parse(fs.readFileSync(result.latestStatusJsonPath, 'utf8'));
const latestStatusSummary = fs.readFileSync(result.latestStatusSummaryPath, 'utf8');

assert.equal(result.latestStatusJsonPath, buildLatestStatusAliasPath(jobId));
assert.equal(result.latestStatusSummaryPath, latestStatusSummaryPath);
assert.equal(latestStatus.job.id, jobId);
assert.equal(latestStatus.job.companyName, 'Example Co');
assert.equal(latestStatus.workflow.readyToSubmit, true);
assert.equal(latestStatus.fetch.adapter, 'lever');
assert.equal(latestStatus.fetch.intakeOutcome, 'duplicate_existing');
assert.equal(latestStatus.fetch.locationText, 'Remote');
assert.equal(latestStatus.readiness.status, 'ready');
assert.deepEqual(latestStatus.readiness.missingRequiredFields, []);
assert.equal(latestStatus.aliases.latestFetchSummaryPath, latestFetchSummaryPath);
assert.equal(latestStatus.aliases.latestReadyScreenshotPath, latestReadyScreenshotPath);
assert.equal(latestStatus.aliases.latestStatusSummaryPath, latestStatusSummaryPath);
assert.match(latestStatusSummary, /Latest Status Summary/);
assert.match(latestStatusSummary, /Company: Example Co/);
assert.match(latestStatusSummary, /Ready To Submit: true/);
assert.match(latestStatusSummary, /Actionable Submit Buttons: Submit application \(#btn-submit\)/);

fs.rmSync(jobDir, { recursive: true, force: true });