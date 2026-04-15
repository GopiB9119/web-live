const { resolveApplicationPreference } = require('./application-preferences');
const { buildCoverLetterAnswer } = require('./cover-letter');

function cleanString(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function splitLocation(location) {
  const parts = cleanString(location)
    .split(',')
    .map(cleanString)
    .filter(Boolean);

  return {
    city: parts[0] || null,
    state: parts[1] || null,
    country: parts[2] || null
  };
}

function splitPersonName(fullName) {
  const honorifics = new Set(['mr', 'mr.', 'mrs', 'mrs.', 'ms', 'ms.', 'dr', 'dr.']);
  const parts = cleanString(fullName)
    .split(/\s+/)
    .map((part) => cleanString(part))
    .filter(Boolean)
    .filter((part) => !honorifics.has(part.toLowerCase()));

  if (parts.length === 0) {
    return {
      firstName: null,
      lastName: null
    };
  }

  if (parts.length === 1) {
    return {
      firstName: parts[0],
      lastName: null
    };
  }

  return {
    firstName: parts[0],
    lastName: parts[parts.length - 1]
  };
}

function hasValue(value) {
  return value !== null && value !== undefined && `${value}`.trim() !== '';
}

function preferEntry(baseEntry, preferredEntry) {
  return preferredEntry && hasValue(preferredEntry.value) ? preferredEntry : baseEntry;
}

function flattenSkills(profileRecord) {
  return Object.values(profileRecord.skills || {})
    .flatMap((values) => values || [])
    .map(cleanString)
    .filter(Boolean);
}

function latestExperience(profileRecord) {
  return (profileRecord.experience || [])[0] || null;
}

function normalizeFieldId(fieldId) {
  const normalized = cleanString(fieldId)
    .toLowerCase()
    .replace(/[^a-z0-9\s_-]+/g, '')
    .replace(/[\s-]+/g, '_');
  const aliases = {
    name: 'full_name',
    full_name: 'full_name',
    full_name_text: 'full_name',
    first_name: 'first_name',
    firstname: 'first_name',
    given_name: 'first_name',
    last_name: 'last_name',
    lastname: 'last_name',
    family_name: 'last_name',
    surname: 'last_name',
    email: 'email',
    email_address: 'email',
    phone: 'phone',
    phone_number: 'phone',
    mobile: 'phone',
    location: 'location',
    current_location: 'location',
    city: 'city',
    state: 'state',
    country: 'country',
    resume: 'resume_file_path',
    resume_file: 'resume_file_path',
    resume_file_path: 'resume_file_path',
    resume_upload: 'resume_file_path',
    summary: 'professional_summary',
    professional_summary: 'professional_summary',
    about_me: 'professional_summary',
    years_of_experience: 'years_of_experience',
    total_experience: 'years_of_experience',
    experience_years: 'years_of_experience',
    skills: 'skills_summary',
    skills_summary: 'skills_summary',
    tech_stack: 'skills_summary',
    latest_role_title: 'latest_role_title',
    most_recent_role: 'latest_role_title',
    most_recent_title: 'latest_role_title',
    current_role: 'latest_role_title',
    current_job_title: 'latest_role_title',
    current_title: 'latest_role_title',
    current_company: 'latest_company',
    latest_company: 'latest_company',
    most_recent_company: 'latest_company',
    most_recent_employer: 'latest_company',
    where_have_you_most_recently_worked: 'latest_company',
    company: 'latest_company',
    employer: 'latest_company',
    education_institution: 'education_institution',
    school: 'education_institution',
    school_name: 'education_institution',
    school_school: 'education_institution',
    institution: 'education_institution',
    college: 'education_institution',
    university: 'education_institution',
    education_degree: 'education_degree',
    degree: 'education_degree',
    linkedin: 'linkedin_url',
    linkedin_profile: 'linkedin_url',
    linkedin_url: 'linkedin_url',
    github: 'github_url',
    github_url: 'github_url',
    portfolio: 'portfolio_url',
    portfolio_url: 'portfolio_url',
    notice_period: 'notice_period',
    availability: 'notice_period',
    available_to_start: 'notice_period',
    expected_salary: 'expected_salary',
    salary_expectation: 'expected_salary',
    salary_expectations: 'expected_salary',
    current_salary: 'current_salary',
    work_authorization: 'work_authorization',
    authorized_to_work: 'work_authorization',
    employment_authorization: 'work_authorization',
    right_to_work: 'work_authorization',
    requires_sponsorship: 'requires_sponsorship',
    require_sponsorship: 'requires_sponsorship',
    needs_sponsorship: 'requires_sponsorship',
    sponsorship_required: 'requires_sponsorship',
    visa_sponsorship: 'requires_sponsorship',
    requires_visa_sponsorship: 'requires_sponsorship',
    visa_status: 'visa_status',
    account_password: 'account_password',
    create_password: 'account_password',
    password: 'account_password',
    confirm_password: 'account_password_confirmation',
    password_confirmation: 'account_password_confirmation',
    reenter_password: 'account_password_confirmation',
    cover_letter: 'cover_letter'
  };

  return aliases[normalized] || normalized;
}

function defaultFieldSpecs() {
  return [
    { fieldId: 'full_name', label: 'Full name', type: 'text', required: true },
    { fieldId: 'email', label: 'Email address', type: 'text', required: true },
    { fieldId: 'phone', label: 'Phone number', type: 'text', required: true },
    { fieldId: 'location', label: 'Current location', type: 'text', required: true },
    { fieldId: 'resume_file_path', label: 'Resume upload', type: 'file', required: true },
    {
      fieldId: 'professional_summary',
      label: 'Professional summary',
      type: 'textarea',
      required: false
    },
    {
      fieldId: 'years_of_experience',
      label: 'Total years of experience',
      type: 'number',
      required: false
    },
    { fieldId: 'skills_summary', label: 'Skills summary', type: 'textarea', required: false }
  ];
}

function parseFieldSpecs(input) {
  if (!input || input.length === 0) {
    return defaultFieldSpecs();
  }

  return input.map((entry) => {
    if (typeof entry === 'string') {
      const normalized = normalizeFieldId(entry);
      return {
        fieldId: normalized,
        label: normalized.replace(/_/g, ' '),
        type: normalized === 'resume_file_path' ? 'file' : 'text',
        required: true
      };
    }

    const normalized = normalizeFieldId(entry.fieldId || entry.field || entry.name);
    return {
      fieldId: normalized,
      label: cleanString(entry.label || normalized.replace(/_/g, ' ')),
      type: cleanString(entry.type || (normalized === 'resume_file_path' ? 'file' : 'text')),
      required: entry.required !== false
    };
  });
}

function buildAnswerCatalog(profileRecord, jobRecord) {
  const profile = profileRecord.profile || {};
  const rawProfile = profileRecord.raw_profile_json || {};
  const location = splitLocation(profile.location);
  const name = splitPersonName(profile.full_name);
  const skills = flattenSkills(profileRecord);
  const mostRecentExperience = latestExperience(profileRecord);
  const education = (profileRecord.education || [])[0] || null;
  const latestCompanyPreference = resolveApplicationPreference('latest_company', jobRecord, profileRecord);
  const latestRolePreference = resolveApplicationPreference('latest_role_title', jobRecord, profileRecord);

  return {
    full_name: {
      value: profile.full_name || null,
      source: rawProfile.source_provenance?.profile?.full_name || profile.full_name || null
    },
    first_name: {
      value: name.firstName,
      source: rawProfile.source_provenance?.profile?.full_name || profile.full_name || null
    },
    last_name: {
      value: name.lastName,
      source: rawProfile.source_provenance?.profile?.full_name || profile.full_name || null
    },
    email: {
      value: profile.email || null,
      source: rawProfile.source_provenance?.profile?.email || profile.email || null
    },
    phone: {
      value: profile.phone || null,
      source: rawProfile.source_provenance?.profile?.phone || profile.phone || null
    },
    location: {
      value: profile.location || null,
      source: rawProfile.source_provenance?.profile?.location || profile.location || null
    },
    city: {
      value: location.city,
      source: rawProfile.source_provenance?.profile?.location || profile.location || null
    },
    state: {
      value: location.state,
      source: rawProfile.source_provenance?.profile?.location || profile.location || null
    },
    country: {
      value: location.country,
      source: rawProfile.source_provenance?.profile?.location || profile.location || null
    },
    resume_file_path: {
      value: profileRecord.resume_file_path || rawProfile.resume_file_path || null,
      source: profileRecord.resume_file_path || rawProfile.resume_file_path || null
    },
    professional_summary: {
      value: profile.summary || null,
      source: rawProfile.source_provenance?.profile?.summary || profile.summary || null
    },
    years_of_experience: {
      value:
        profile.experience_years_claimed !== undefined && profile.experience_years_claimed !== null
          ? String(profile.experience_years_claimed)
          : null,
      source:
        rawProfile.source_provenance?.profile?.summary || String(profile.experience_years_claimed || '') || null
    },
    skills_summary: {
      value: skills.length > 0 ? skills.join(', ') : null,
      source: rawProfile.source_provenance?.skills || null
    },
    latest_role_title: preferEntry(
      {
        value: mostRecentExperience?.title || null,
        source: mostRecentExperience?.source_json?.header || mostRecentExperience?.title || null
      },
      latestRolePreference
    ),
    latest_company: preferEntry(
      {
        value: mostRecentExperience?.company || null,
        source: mostRecentExperience?.source_json?.header || mostRecentExperience?.company || null
      },
      latestCompanyPreference
    ),
    education_institution: {
      value: education?.institution || null,
      source: education?.source_json?.institution || education?.institution || null
    },
    education_degree: {
      value: education?.degree || null,
      source: education?.source_json?.degree || education?.degree || null
    },
    linkedin_url: resolveApplicationPreference('linkedin_url', jobRecord, profileRecord),
    notice_period: resolveApplicationPreference('notice_period', jobRecord, profileRecord),
    expected_salary: resolveApplicationPreference('expected_salary', jobRecord, profileRecord),
    work_authorization: resolveApplicationPreference('work_authorization', jobRecord, profileRecord),
    requires_sponsorship: resolveApplicationPreference('requires_sponsorship', jobRecord, profileRecord),
    visa_status: resolveApplicationPreference('visa_status', jobRecord, profileRecord),
    account_password: resolveApplicationPreference('account_password', jobRecord, profileRecord),
    account_password_confirmation: resolveApplicationPreference(
      'account_password_confirmation',
      jobRecord,
      profileRecord
    )
  };
}

function buildAnswerForField(fieldSpec, profileRecord, jobRecord) {
  if (fieldSpec.fieldId === 'cover_letter') {
    return buildCoverLetterAnswer(fieldSpec, profileRecord, jobRecord);
  }

  const catalog = buildAnswerCatalog(profileRecord, jobRecord);
  const entry = catalog[fieldSpec.fieldId];

  if (!entry || entry.value === null || entry.value === undefined || `${entry.value}`.trim() === '') {
    return {
      supported: false,
      fieldId: fieldSpec.fieldId,
      label: fieldSpec.label,
      reason: 'This field is not present in the resume-backed profile and requires manual input.'
    };
  }

  return {
    supported: true,
    fieldId: fieldSpec.fieldId,
    label: fieldSpec.label,
    type: fieldSpec.type,
    value: entry.value,
    source: entry.source
  };
}

module.exports = {
  defaultFieldSpecs,
  parseFieldSpecs,
  normalizeFieldId,
  buildAnswerCatalog,
  buildAnswerForField,
  splitPersonName
};