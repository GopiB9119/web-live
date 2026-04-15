const NORMALIZED_JOB_FIELDS = Object.freeze([
  'externalJobId',
  'sourceUrl',
  'finalUrl',
  'sourceDomain',
  'finalDomain',
  'title',
  'companyName',
  'locationText',
  'employmentType',
  'descriptionText',
  'postedAtText',
  'applyFlowType',
  'sourceType',
  'status',
  'contactChannels',
  'attachmentNames',
  'recruiterEmail',
  'notes',
  'rawSource'
]);

function cleanString(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function ensureStringArray(value) {
  if (!value) {
    return [];
  }

  return Array.isArray(value)
    ? value.map(cleanString).filter(Boolean)
    : [cleanString(value)].filter(Boolean);
}

function validateNormalizedJob(job) {
  const errors = [];

  if (!job || typeof job !== 'object') {
    errors.push('Normalized job payload must be an object.');
    return errors;
  }

  if (!job.sourceUrl) {
    errors.push('sourceUrl is required.');
  }

  if (!job.sourceDomain) {
    errors.push('sourceDomain is required.');
  }

  if (!job.finalDomain) {
    errors.push('finalDomain is required.');
  }

  if (!job.title) {
    errors.push('title is required for a reviewable normalized job.');
  }

  if (!job.companyName) {
    errors.push('companyName is required for a reviewable normalized job.');
  }

  return errors;
}

module.exports = {
  NORMALIZED_JOB_FIELDS,
  cleanString,
  ensureStringArray,
  validateNormalizedJob
};