const fs = require('fs');
const path = require('path');

function cleanString(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function artifactDirectory(jobId) {
  return path.join(process.cwd(), 'data', 'artifacts', `job-${jobId}`);
}

function buildLatestStatusAliasPath(jobId) {
  return path.join(artifactDirectory(jobId), 'latest-status.json');
}

function buildLatestStatusSummaryAliasPath(jobId) {
  return path.join(artifactDirectory(jobId), 'latest-status-summary.txt');
}

function readJsonFileIfExists(filePath) {
  if (!filePath || !fs.existsSync(filePath)) {
    return null;
  }

  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function existingPath(filePath) {
  return filePath && fs.existsSync(filePath) ? filePath : null;
}

function resolveFetchIntakeOutcome(fetchResponse) {
  if (!fetchResponse) {
    return null;
  }

  if (!fetchResponse?.intake?.duplicate) {
    return 'created_new';
  }

  return fetchResponse?.intake?.refreshed ? 'refreshed_existing' : 'duplicate_existing';
}

function toDisplayValue(value, fallback = '(not available)') {
  const normalized = cleanString(value);
  return normalized || fallback;
}

function formatList(values, emptyLabel = 'none') {
  if (!Array.isArray(values) || values.length === 0) {
    return emptyLabel;
  }

  return values.map((value) => toDisplayValue(value)).join(', ');
}

function formatSubmitButtons(buttons) {
  if (!Array.isArray(buttons) || buttons.length === 0) {
    return 'none';
  }

  return buttons
    .map((button) => {
      const text = toDisplayValue(button?.text);
      const selector = cleanString(button?.selector);
      return selector ? `${text} (${selector})` : text;
    })
    .join(', ');
}

function mergeSection(baseSection, overrides) {
  return overrides ? { ...baseSection, ...overrides } : baseSection;
}

function buildLatestStatusSummary(jobId, overrides = {}) {
  const jobDir = artifactDirectory(jobId);
  const latestFetchJsonPath = path.join(jobDir, 'latest-fetch.json');
  const latestFetchSummaryPath = path.join(jobDir, 'latest-fetch-summary.txt');
  const latestReadyJsonPath = path.join(jobDir, 'latest-ready.json');
  const latestReadyScreenshotPath = path.join(jobDir, 'latest-ready.png');
  const fetchResponse = readJsonFileIfExists(latestFetchJsonPath);
  const readinessSummary = readJsonFileIfExists(latestReadyJsonPath);
  const storedJob = fetchResponse?.intake?.existingJob || fetchResponse?.intake?.jobPosting || {};
  const storedJobStatus = readinessSummary?.job?.status || storedJob.status || null;
  const readyToSubmit =
    typeof readinessSummary?.readyToSubmit === 'boolean'
      ? readinessSummary.readyToSubmit
      : storedJobStatus === 'ready_to_submit'
        ? true
        : storedJobStatus
          ? false
          : null;

  const summary = {
    generatedAt: new Date().toISOString(),
    job: {
      id: Number(readinessSummary?.job?.id || storedJob.id || jobId) || jobId,
      title: readinessSummary?.job?.title || fetchResponse?.fetchedJob?.title || storedJob.title || null,
      companyName:
        readinessSummary?.job?.companyName || fetchResponse?.fetchedJob?.companyName || storedJob.company_name || null,
      status: storedJobStatus
    },
    workflow: {
      storedJobStatus,
      checkpointState: readinessSummary?.checkpoint?.state || null,
      lastCompletedStep: readinessSummary?.checkpoint?.lastCompletedStep || null,
      currentUrl: readinessSummary?.checkpoint?.currentUrl || fetchResponse?.finalUrl || null,
      readyToSubmit
    },
    fetch: {
      adapter: fetchResponse?.adapter || null,
      fetchedUrl: fetchResponse?.fetchedUrl || null,
      finalUrl: fetchResponse?.finalUrl || null,
      contentUrl: fetchResponse?.fetchedJob?.rawInput?.contentUrl || fetchResponse?.fetchedJob?.finalUrl || null,
      title: fetchResponse?.fetchedJob?.title || storedJob.title || null,
      companyName: fetchResponse?.fetchedJob?.companyName || storedJob.company_name || null,
      locationText: fetchResponse?.fetchedJob?.locationText || storedJob.location_text || null,
      employmentType: fetchResponse?.fetchedJob?.employmentType || storedJob.employment_type || null,
      postedAtText: fetchResponse?.fetchedJob?.postedAtText || storedJob.posted_at_text || null,
      descriptionLength:
        typeof fetchResponse?.fetchedJob?.descriptionText === 'string'
          ? fetchResponse.fetchedJob.descriptionText.length
          : typeof storedJob.description_text === 'string'
            ? storedJob.description_text.length
            : null,
      intakeOutcome: resolveFetchIntakeOutcome(fetchResponse)
    },
    readiness: {
      status: readinessSummary?.status || null,
      readyToSubmit,
      currentUrl: readinessSummary?.currentUrl || null,
      missingRequiredFields: readinessSummary ? readinessSummary.missingRequiredFields || [] : null,
      fieldCount: readinessSummary?.fieldCount || null,
      actionableSubmitButtons: readinessSummary ? readinessSummary.actionableSubmitButtons || [] : null
    },
    aliases: {
      latestStatusJsonPath: buildLatestStatusAliasPath(jobId),
      latestStatusSummaryPath: buildLatestStatusSummaryAliasPath(jobId),
      latestFetchJsonPath: existingPath(latestFetchJsonPath),
      latestFetchSummaryPath: existingPath(latestFetchSummaryPath),
      latestReadyJsonPath: existingPath(latestReadyJsonPath),
      latestReadyScreenshotPath: existingPath(latestReadyScreenshotPath),
      reviewResultPath: readinessSummary?.evidence?.reviewResultPath || null,
      reviewScreenshotPath: readinessSummary?.evidence?.reviewScreenshotPath || null,
      submissionResultPath: null,
      submissionScreenshotPath: null
    }
  };

  return {
    generatedAt: overrides.generatedAt || summary.generatedAt,
    job: mergeSection(summary.job, overrides.job),
    workflow: mergeSection(summary.workflow, overrides.workflow),
    fetch: mergeSection(summary.fetch, overrides.fetch),
    readiness: mergeSection(summary.readiness, overrides.readiness),
    aliases: mergeSection(summary.aliases, overrides.aliases)
  };
}

function buildLatestStatusSummaryText(summary) {
  return [
    'Latest Status Summary',
    `Generated At: ${toDisplayValue(summary?.generatedAt)}`,
    `Job Posting ID: ${toDisplayValue(summary?.job?.id)}`,
    `Title: ${toDisplayValue(summary?.job?.title)}`,
    `Company: ${toDisplayValue(summary?.job?.companyName)}`,
    `Stored Job Status: ${toDisplayValue(summary?.workflow?.storedJobStatus)}`,
    `Ready To Submit: ${toDisplayValue(summary?.workflow?.readyToSubmit, 'unknown')}`,
    `Readiness Status: ${toDisplayValue(summary?.readiness?.status)}`,
    `Checkpoint State: ${toDisplayValue(summary?.workflow?.checkpointState)}`,
    `Last Completed Step: ${toDisplayValue(summary?.workflow?.lastCompletedStep)}`,
    `Current URL: ${toDisplayValue(summary?.workflow?.currentUrl)}`,
    `Adapter: ${toDisplayValue(summary?.fetch?.adapter)}`,
    `Fetched URL: ${toDisplayValue(summary?.fetch?.fetchedUrl)}`,
    `Final URL: ${toDisplayValue(summary?.fetch?.finalUrl)}`,
    `Content URL: ${toDisplayValue(summary?.fetch?.contentUrl)}`,
    `Location: ${toDisplayValue(summary?.fetch?.locationText)}`,
    `Employment Type: ${toDisplayValue(summary?.fetch?.employmentType)}`,
    `Posted At: ${toDisplayValue(summary?.fetch?.postedAtText)}`,
    `Description Length: ${toDisplayValue(summary?.fetch?.descriptionLength)}`,
    `Intake Outcome: ${toDisplayValue(summary?.fetch?.intakeOutcome)}`,
    `Missing Required Fields: ${formatList(summary?.readiness?.missingRequiredFields)}`,
    `Actionable Submit Buttons: ${formatSubmitButtons(summary?.readiness?.actionableSubmitButtons)}`,
    `Latest Status JSON: ${toDisplayValue(summary?.aliases?.latestStatusJsonPath)}`,
    `Latest Fetch JSON: ${toDisplayValue(summary?.aliases?.latestFetchJsonPath)}`,
    `Latest Fetch Summary: ${toDisplayValue(summary?.aliases?.latestFetchSummaryPath)}`,
    `Latest Ready JSON: ${toDisplayValue(summary?.aliases?.latestReadyJsonPath)}`,
    `Latest Ready Screenshot: ${toDisplayValue(summary?.aliases?.latestReadyScreenshotPath)}`,
    `Review Result: ${toDisplayValue(summary?.aliases?.reviewResultPath)}`,
    `Review Screenshot: ${toDisplayValue(summary?.aliases?.reviewScreenshotPath)}`,
    `Submission Result: ${toDisplayValue(summary?.aliases?.submissionResultPath)}`,
    `Submission Screenshot: ${toDisplayValue(summary?.aliases?.submissionScreenshotPath)}`
  ].join('\n');
}

function writeLatestStatusAlias(jobId, overrides = {}) {
  const filePath = buildLatestStatusAliasPath(jobId);
  const summaryPath = buildLatestStatusSummaryAliasPath(jobId);
  const summary = buildLatestStatusSummary(jobId, overrides);

  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(summary, null, 2)}\n`, 'utf8');
  fs.writeFileSync(summaryPath, `${buildLatestStatusSummaryText(summary)}\n`, 'utf8');

  return {
    latestStatusJsonPath: filePath,
    latestStatusSummaryPath: summaryPath,
    summary
  };
}

module.exports = {
  artifactDirectory,
  buildLatestStatusAliasPath,
  buildLatestStatusSummaryAliasPath,
  buildLatestStatusSummary,
  buildLatestStatusSummaryText,
  writeLatestStatusAlias
};