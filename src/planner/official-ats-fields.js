const { rankFieldMatches } = require('../executor/field-discovery');

const OFFICIAL_FIELD_PRIORITY = Object.freeze([
  'first_name',
  'last_name',
  'full_name',
  'email',
  'phone',
  'location',
  'city',
  'state',
  'country',
  'education_institution',
  'education_degree',
  'resume_file_path',
  'linkedin_url',
  'latest_company',
  'latest_role_title',
  'professional_summary',
  'years_of_experience',
  'skills_summary',
  'notice_period',
  'expected_salary',
  'work_authorization',
  'requires_sponsorship',
  'account_password',
  'account_password_confirmation',
  'cover_letter'
]);

const OPTIONAL_FIELDS = new Set([
  'linkedin_url',
  'professional_summary',
  'skills_summary',
  'notice_period',
  'expected_salary',
  'work_authorization',
  'requires_sponsorship',
  'account_password_confirmation',
  'cover_letter'
]);

function cleanString(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function humanizeFieldId(fieldId) {
  return cleanString(fieldId).replace(/_/g, ' ');
}

function inferFieldSpecType(candidate) {
  if (!candidate) {
    return 'text';
  }

  if (candidate.type === 'file') {
    return 'file';
  }

  if (candidate.tagName === 'textarea') {
    return 'textarea';
  }

  if (candidate.tagName === 'select') {
    return 'select';
  }

  if (['checkbox', 'radio', 'email', 'tel', 'url', 'number', 'password'].includes(candidate.type)) {
    return candidate.type;
  }

  return 'text';
}

function buildDiscoveryAction(fieldId) {
  return {
    actionType: fieldId === 'resume_file_path' || fieldId === 'cover_letter' ? 'upload_resume' : 'fill_field',
    payload: {
      fieldId,
      label: humanizeFieldId(fieldId)
    }
  };
}

function shouldUseCandidate(fieldId, candidate, minimumScore) {
  if (!candidate) {
    return false;
  }

  if (candidate.normalizedFieldId === fieldId) {
    return true;
  }

  if (Number(candidate.semanticScore || 0) >= 25) {
    return true;
  }

  return Number(candidate.score || 0) >= minimumScore;
}

function buildOfficialFieldSpecs(discovery, options = {}) {
  const fieldPriority = Array.isArray(options.fieldPriority) && options.fieldPriority.length > 0
    ? options.fieldPriority
    : OFFICIAL_FIELD_PRIORITY;
  const minimumScore = Number.isFinite(Number(options.minimumScore))
    ? Number(options.minimumScore)
    : 40;
  const selectedFieldSpecs = [];
  const diagnostics = [];
  const usedSelectors = new Set();

  for (const fieldId of fieldPriority) {
    const ranked = rankFieldMatches(discovery, buildDiscoveryAction(fieldId), { limit: 1 });
    const topCandidate = ranked.topCandidates[0] || null;
    diagnostics.push({
      fieldId,
      topCandidate
    });

    if (!shouldUseCandidate(fieldId, topCandidate, minimumScore)) {
      continue;
    }

    if (topCandidate.selector && usedSelectors.has(topCandidate.selector)) {
      continue;
    }

    selectedFieldSpecs.push({
      fieldId,
      label: humanizeFieldId(fieldId),
      type: inferFieldSpecType(topCandidate),
      required: !OPTIONAL_FIELDS.has(fieldId)
    });

    if (topCandidate.selector) {
      usedSelectors.add(topCandidate.selector);
    }
  }

  return {
    fieldSpecs: selectedFieldSpecs,
    selectedFieldIds: selectedFieldSpecs.map((field) => field.fieldId),
    diagnostics
  };
}

module.exports = {
  OFFICIAL_FIELD_PRIORITY,
  buildOfficialFieldSpecs
};