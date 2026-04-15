const fs = require('fs');
const path = require('path');

const {
  buildLatestStatusAliasPath,
  buildLatestStatusSummaryAliasPath,
  writeLatestStatusAlias
} = require('../evidence/latest-job-status');
const { fetchJobFromUrl } = require('../sources/fetch-job-from-url');
const { intakeJob } = require('./intake-job');

function cleanString(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function appendArgValue(args, key, value) {
  if (args[key] === undefined) {
    args[key] = value;
    return;
  }

  if (Array.isArray(args[key])) {
    args[key].push(value);
    return;
  }

  args[key] = [args[key], value];
}

function parseArgList(value) {
  if (!value) {
    return [];
  }

  if (Array.isArray(value)) {
    return value.flatMap((entry) => parseArgList(entry));
  }

  return String(value)
    .split(',')
    .map(cleanString)
    .filter(Boolean);
}

function unique(values) {
  return [...new Set(values.filter(Boolean))];
}

function artifactDirectory(jobPostingId) {
  return path.join(process.cwd(), 'data', 'artifacts', `job-${jobPostingId}`);
}

function resolveJobPostingId(response) {
  return Number(response?.intake?.jobPosting?.id || response?.intake?.existingJob?.id || 0) || null;
}

function buildLatestFetchAliasPath(response) {
  const jobPostingId = resolveJobPostingId(response);
  if (!jobPostingId) {
    return null;
  }

  return path.join(artifactDirectory(jobPostingId), 'latest-fetch.json');
}

function buildLatestFetchSummaryAliasPath(response) {
  const jobPostingId = resolveJobPostingId(response);
  if (!jobPostingId) {
    return null;
  }

  return path.join(artifactDirectory(jobPostingId), 'latest-fetch-summary.txt');
}

function writeLatestFetchAlias(filePath, response) {
  if (!filePath) {
    return null;
  }

  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(response, null, 2)}\n`, 'utf8');
  return filePath;
}

function buildFetchSummaryText(response) {
  const fetchedJob = response?.fetchedJob || {};
  const storedJob = response?.intake?.existingJob || response?.intake?.jobPosting || {};
  const intakeOutcome = response?.intake?.duplicate
    ? response?.intake?.refreshed
      ? 'refreshed_existing'
      : 'duplicate_existing'
    : 'created_new';
  const jobPostingId = resolveJobPostingId(response) || '';

  return [
    'Latest Fetch Summary',
    `Adapter: ${cleanString(response?.adapter)}`,
    `Fetched URL: ${cleanString(response?.fetchedUrl)}`,
    `Final URL: ${cleanString(response?.finalUrl)}`,
    `Content URL: ${cleanString(fetchedJob?.rawInput?.contentUrl || fetchedJob?.finalUrl)}`,
    `Title: ${cleanString(fetchedJob?.title || storedJob?.title)}`,
    `Company: ${cleanString(fetchedJob?.companyName || storedJob?.company_name)}`,
    `Location: ${cleanString(fetchedJob?.locationText || storedJob?.location_text)}`,
    `Employment Type: ${cleanString(fetchedJob?.employmentType || storedJob?.employment_type)}`,
    `Posted At: ${cleanString(fetchedJob?.postedAtText || storedJob?.posted_at_text)}`,
    `Job Posting ID: ${cleanString(jobPostingId)}`,
    `Intake Outcome: ${intakeOutcome}`,
    `Stored Job Status: ${cleanString(storedJob?.status || response?.intake?.finalState)}`,
    `Latest Fetch JSON: ${cleanString(response?.aliases?.latestFetchJsonPath)}`
  ].join('\n');
}

function writeLatestFetchSummary(filePath, response) {
  if (!filePath) {
    return null;
  }

  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${buildFetchSummaryText(response)}\n`, 'utf8');
  return filePath;
}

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
      appendArgValue(args, normalized, nextValue);
      index += 1;
    } else {
      appendArgValue(args, normalized, 'true');
    }
  }

  return args;
}

function loadUrlsFromFile(filePath) {
  const absolutePath = path.resolve(filePath);
  const content = fs.readFileSync(absolutePath, 'utf8');

  try {
    const parsed = JSON.parse(content);
    if (!Array.isArray(parsed)) {
      throw new Error('URLs file JSON content must be an array.');
    }

    return parsed
      .map((entry) => {
        if (typeof entry === 'string') {
          return cleanString(entry);
        }

        return cleanString(entry?.url || entry?.sourceUrl || entry?.source_url);
      })
      .filter(Boolean);
  } catch (error) {
    if (!(error instanceof SyntaxError)) {
      throw error;
    }
  }

  return content
    .split(/\r?\n/)
    .map(cleanString)
    .filter((line) => line && !line.startsWith('#'));
}

function collectFetchUrls(args) {
  const inlineUrls = [
    ...parseArgList(args.url),
    ...parseArgList(args.urls),
    ...parseArgList(args['source-url'])
  ];
  const fileUrls = parseArgList(args['urls-file']).flatMap((filePath) => loadUrlsFromFile(filePath));

  return unique([...inlineUrls, ...fileUrls]);
}

function usage() {
  return [
    'Usage:',
    '  node src/jobs/fetch-and-intake-job.js --url https://jobs.lever.co/company/role',
    '  node src/jobs/fetch-and-intake-job.js --url https://jobs.lever.co/company/role --url https://job-boards.greenhouse.io/company/jobs/1234567',
    '  node src/jobs/fetch-and-intake-job.js --urls-file data/jobs/urls.txt',
    '',
    'Optional flags:',
    '  --output path/to/intake.json',
    '  --employer-verified true',
    '  --refresh-existing true',
    '  --continue-on-error true'
  ].join('\n');
}

async function fetchAndIntakeSingleUrl(urlValue, args) {
  const fetched = await fetchJobFromUrl(urlValue, {
    employerVerified: args['employer-verified'] === 'true'
  });
  const intake = intakeJob(fetched.job, {
    refreshExisting: args['refresh-existing'] === 'true'
  });
  const response = {
    adapter: fetched.adapter,
    fetchedUrl: fetched.fetchedUrl,
    finalUrl: fetched.finalUrl,
    fetchedJob: fetched.job,
    intake
  };

  const latestFetchAliasPath = buildLatestFetchAliasPath(response);
  const latestFetchSummaryAliasPath = buildLatestFetchSummaryAliasPath(response);
  if (latestFetchAliasPath) {
    const jobPostingId = resolveJobPostingId(response);
    const latestStatusAliasPath = buildLatestStatusAliasPath(jobPostingId);
    const latestStatusSummaryAliasPath = buildLatestStatusSummaryAliasPath(jobPostingId);
    response.aliases = {
      latestFetchJsonPath: latestFetchAliasPath,
      latestFetchSummaryPath: latestFetchSummaryAliasPath,
      latestStatusJsonPath: latestStatusAliasPath,
      latestStatusSummaryPath: latestStatusSummaryAliasPath
    };
    writeLatestFetchAlias(latestFetchAliasPath, response);
    writeLatestFetchSummary(latestFetchSummaryAliasPath, response);
    writeLatestStatusAlias(jobPostingId);
  }

  return response;
}

async function fetchAndIntakeWithRetry(urlValue, args) {
  let lastError = null;

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      return {
        response: await fetchAndIntakeSingleUrl(urlValue, args),
        attempts: attempt
      };
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError;
}

function buildBatchResultItem(urlValue, response, attempts = 1) {
  const jobPostingId = resolveJobPostingId(response);
  const storedJob = response?.intake?.existingJob || response?.intake?.jobPosting || {};

  return {
    url: urlValue,
    ok: true,
    attempts,
    adapter: response.adapter,
    finalUrl: response.finalUrl,
    jobPostingId,
    title: response?.fetchedJob?.title || storedJob?.title || null,
    companyName: response?.fetchedJob?.companyName || storedJob?.company_name || null,
    locationText: response?.fetchedJob?.locationText || storedJob?.location_text || null,
    status: storedJob?.status || response?.intake?.finalState || null,
    duplicate: Boolean(response?.intake?.duplicate),
    refreshed: Boolean(response?.intake?.refreshed),
    aliases: response.aliases || null
  };
}

async function fetchAndIntakeManyUrls(urls, args) {
  const continueOnError = args['continue-on-error'] !== 'false';
  const results = [];

  for (const urlValue of urls) {
    try {
      const { response, attempts } = await fetchAndIntakeWithRetry(urlValue, args);
      results.push(buildBatchResultItem(urlValue, response, attempts));
    } catch (error) {
      if (!continueOnError) {
        throw error;
      }

      results.push({
        url: urlValue,
        ok: false,
        attempts: 2,
        error: error.message
      });
    }
  }

  return {
    totalUrls: urls.length,
    succeeded: results.filter((result) => result.ok).length,
    failed: results.filter((result) => !result.ok).length,
    results
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const urls = collectFetchUrls(args);
  if (urls.length === 0) {
    console.error(usage());
    process.exit(1);
  }

  const response =
    urls.length === 1
      ? (await fetchAndIntakeWithRetry(urls[0], args)).response
      : await fetchAndIntakeManyUrls(urls, args);

  if (args.output) {
    const outputPath = path.resolve(args.output);
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(outputPath, `${JSON.stringify(response, null, 2)}\n`, 'utf8');
  }

  if (urls.length > 1 && response.failed > 0) {
    process.exitCode = 1;
  }

  process.stdout.write(`${JSON.stringify(response, null, 2)}\n`);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`Failed to fetch and intake job: ${error.message}`);
    process.exit(1);
  });
}

module.exports = {
  parseArgs,
  loadUrlsFromFile,
  collectFetchUrls,
  resolveJobPostingId,
  buildLatestFetchAliasPath,
  buildLatestFetchSummaryAliasPath,
  buildFetchSummaryText,
  writeLatestFetchAlias,
  writeLatestFetchSummary,
  buildBatchResultItem
};