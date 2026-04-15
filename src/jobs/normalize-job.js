const { parseUrl, resolveJobSource } = require('../sources/source-registry');
const { WORKFLOW_STATES } = require('../workflow/state-machine');
const { cleanString, ensureStringArray, validateNormalizedJob } = require('./job-schema');

function inferApplyFlowType(sourceAssessment) {
  switch (sourceAssessment.sourceCategory) {
    case 'company_career_site':
      return 'company_career_site';
    case 'approved_ats':
      return 'ats_application';
    case 'review_board':
      return 'job_board_redirect';
    case 'blocked_host':
      return 'blocked_host';
    default:
      return 'unknown';
  }
}

function normalizeJob(rawJob) {
  const source = parseUrl(rawJob.sourceUrl);
  if (!source) {
    throw new Error(`Invalid source URL: ${rawJob.sourceUrl || ''}`);
  }

  const final = parseUrl(rawJob.finalUrl || rawJob.sourceUrl);
  if (!final) {
    throw new Error(`Invalid final URL: ${rawJob.finalUrl || ''}`);
  }

  const sourceAssessment = resolveJobSource(
    {
      sourceUrl: source.href,
      finalUrl: final.href,
      companyName: rawJob.companyName,
      title: rawJob.title,
      descriptionText: rawJob.descriptionText
    },
    { employerVerified: Boolean(rawJob.employerVerified) }
  );

  const normalizedJob = {
    externalJobId: cleanString(rawJob.externalJobId) || null,
    sourceUrl: source.href,
    finalUrl: final.href,
    sourceDomain: source.host,
    finalDomain: final.host,
    title: cleanString(rawJob.title),
    companyName: cleanString(rawJob.companyName),
    locationText: cleanString(rawJob.locationText) || null,
    employmentType: cleanString(rawJob.employmentType) || null,
    descriptionText: cleanString(rawJob.descriptionText),
    postedAtText: cleanString(rawJob.postedAtText) || null,
    applyFlowType: inferApplyFlowType(sourceAssessment),
    sourceType: sourceAssessment.sourceCategory,
    status: WORKFLOW_STATES.NORMALIZED,
    recruiterEmail: cleanString(rawJob.recruiterEmail) || null,
    contactChannels: ensureStringArray(rawJob.contactChannels),
    attachmentNames: ensureStringArray(rawJob.attachmentNames),
    notes: cleanString(rawJob.notes) || null,
    employerVerified: Boolean(rawJob.employerVerified),
    rawSource: rawJob.rawInput || rawJob
  };

  const validationErrors = validateNormalizedJob(normalizedJob);
  if (validationErrors.length > 0) {
    throw new Error(`Normalized job failed validation: ${validationErrors.join(' ')}`);
  }

  return normalizedJob;
}

module.exports = {
  normalizeJob,
  inferApplyFlowType
};