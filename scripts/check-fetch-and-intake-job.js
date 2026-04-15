const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const {
  buildBatchResultItem,
  collectFetchUrls,
  loadUrlsFromFile,
  parseArgs
} = require('../src/jobs/fetch-and-intake-job');

const parsedArgs = parseArgs([
  '--url',
  'https://jobs.lever.co/example/job-1',
  '--url',
  'https://job-boards.greenhouse.io/example/jobs/2',
  '--refresh-existing',
  'true'
]);

assert.deepEqual(parsedArgs.url, [
  'https://jobs.lever.co/example/job-1',
  'https://job-boards.greenhouse.io/example/jobs/2'
]);
assert.equal(parsedArgs['refresh-existing'], 'true');

const tempDir = path.join(process.cwd(), 'data', 'test-temp');
const textFilePath = path.join(tempDir, 'batch-urls.txt');
const jsonFilePath = path.join(tempDir, 'batch-urls.json');
fs.mkdirSync(tempDir, { recursive: true });
fs.writeFileSync(
  textFilePath,
  '# comment line\nhttps://jobs.lever.co/example/job-1\nhttps://job-boards.greenhouse.io/example/jobs/2\n',
  'utf8'
);
fs.writeFileSync(
  jsonFilePath,
  `${JSON.stringify([
    'https://jobs.ashbyhq.com/example/3',
    { url: 'https://job-boards.greenhouse.io/example/jobs/4' }
  ])}\n`,
  'utf8'
);

assert.deepEqual(loadUrlsFromFile(textFilePath), [
  'https://jobs.lever.co/example/job-1',
  'https://job-boards.greenhouse.io/example/jobs/2'
]);
assert.deepEqual(loadUrlsFromFile(jsonFilePath), [
  'https://jobs.ashbyhq.com/example/3',
  'https://job-boards.greenhouse.io/example/jobs/4'
]);

const collectedUrls = collectFetchUrls({
  url: ['https://jobs.lever.co/example/job-1', 'https://job-boards.greenhouse.io/example/jobs/2'],
  'urls-file': [textFilePath, jsonFilePath],
  urls: 'https://jobs.ashbyhq.com/example/3'
});

assert.deepEqual(collectedUrls, [
  'https://jobs.lever.co/example/job-1',
  'https://job-boards.greenhouse.io/example/jobs/2',
  'https://jobs.ashbyhq.com/example/3',
  'https://job-boards.greenhouse.io/example/jobs/4'
]);

const batchItem = buildBatchResultItem('https://jobs.lever.co/example/job-1', {
  adapter: 'lever',
  finalUrl: 'https://jobs.lever.co/example/job-1',
  fetchedJob: {
    title: 'Software Engineer',
    companyName: 'Example Co',
    locationText: 'Remote'
  },
  intake: {
    duplicate: false,
    refreshed: false,
    jobPosting: {
      id: 42,
      status: 'review_required'
    }
  },
  aliases: {
    latestFetchJsonPath: 'data/artifacts/job-42/latest-fetch.json'
  }
});

assert.deepEqual(batchItem, {
  url: 'https://jobs.lever.co/example/job-1',
  ok: true,
  attempts: 1,
  adapter: 'lever',
  finalUrl: 'https://jobs.lever.co/example/job-1',
  jobPostingId: 42,
  title: 'Software Engineer',
  companyName: 'Example Co',
  locationText: 'Remote',
  status: 'review_required',
  duplicate: false,
  refreshed: false,
  aliases: {
    latestFetchJsonPath: 'data/artifacts/job-42/latest-fetch.json'
  }
});

fs.rmSync(tempDir, { recursive: true, force: true });