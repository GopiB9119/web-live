const fs = require('fs');
const path = require('path');

const DEFAULT_APPLICATION_PREFERENCES_PATH = path.join(
  process.cwd(),
  'data',
  'profile',
  'application-preferences.json'
);
const DEFAULT_ACCOUNT_PASSWORD_ENV_VAR = 'JOB_AGENT_ACCOUNT_PASSWORD';

const LOCATION_HINT_ALIASES = Object.freeze({
  India: ['india', 'hyderabad', 'bangalore', 'bengaluru', 'mumbai', 'pune', 'chennai'],
  'United States': [
    'united states',
    'usa',
    'new york',
    'california',
    'palo alto',
    'san francisco',
    'seattle'
  ],
  'United Kingdom': ['united kingdom', 'uk', 'england', 'london', 'manchester'],
  Canada: ['canada', 'toronto', 'ontario', 'vancouver', 'montreal'],
  Singapore: ['singapore']
});

function cleanString(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function normalizeLookup(value) {
  return cleanString(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function formatPreferenceValue(value) {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }

  if (typeof value === 'number') {
    return `${value}`;
  }

  const cleaned = cleanString(value);
  return cleaned || null;
}

function loadApplicationPreferences(options = {}) {
  const filePath = path.resolve(
    options.filePath || process.env.JOB_APPLICATION_PREFERENCES_FILE || DEFAULT_APPLICATION_PREFERENCES_PATH
  );

  if (!fs.existsSync(filePath)) {
    return {
      filePath,
      exists: false,
      preferences: {}
    };
  }

  const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  return {
    filePath,
    exists: true,
    preferences: parsed && typeof parsed === 'object' ? parsed : {}
  };
}

function locationVariants(locationName) {
  const aliases = LOCATION_HINT_ALIASES[locationName] || [];
  return new Set([normalizeLookup(locationName), ...aliases.map((alias) => normalizeLookup(alias))]);
}

function collectLocationHints(jobRecord) {
  const haystack = normalizeLookup(
    [jobRecord?.location_text, jobRecord?.title, jobRecord?.final_url, jobRecord?.source_url]
      .filter(Boolean)
      .join(' ')
  );

  return Object.keys(LOCATION_HINT_ALIASES).filter((locationName) => {
    const variants = locationVariants(locationName);
    return [...variants].some((variant) => variant && haystack.includes(variant));
  });
}

function buildFileSource(loadedPreferences, keyPath) {
  return loadedPreferences.exists ? `${loadedPreferences.filePath}:${keyPath}` : null;
}

function resolveMappedPreference(preferenceValue, loadedPreferences, keyPath, jobRecord) {
  if (!preferenceValue || typeof preferenceValue !== 'object' || Array.isArray(preferenceValue)) {
    return {
      value: formatPreferenceValue(preferenceValue),
      source: buildFileSource(loadedPreferences, keyPath)
    };
  }

  const locationHints = collectLocationHints(jobRecord);
  for (const locationName of locationHints) {
    const variants = locationVariants(locationName);
    for (const [entryKey, entryValue] of Object.entries(preferenceValue)) {
      if (variants.has(normalizeLookup(entryKey))) {
        return {
          value: formatPreferenceValue(entryValue),
          source: buildFileSource(loadedPreferences, `${keyPath}.${entryKey}`)
        };
      }
    }
  }

  if (Object.prototype.hasOwnProperty.call(preferenceValue, 'default')) {
    return {
      value: formatPreferenceValue(preferenceValue.default),
      source: buildFileSource(loadedPreferences, `${keyPath}.default`)
    };
  }

  return {
    value: null,
    source: null
  };
}

function resolveApplicationPreference(fieldId, jobRecord, profileRecord, options = {}) {
  const loadedPreferences = loadApplicationPreferences(options);
  const preferences = loadedPreferences.preferences || {};

  switch (fieldId) {
    case 'linkedin_url':
      return {
        value: formatPreferenceValue(preferences.linkedin_url),
        source: buildFileSource(loadedPreferences, 'linkedin_url')
      };
    case 'notice_period':
      return {
        value: formatPreferenceValue(preferences.notice_period),
        source: buildFileSource(loadedPreferences, 'notice_period')
      };
    case 'latest_company':
      return {
        value: formatPreferenceValue(preferences.latest_company),
        source: buildFileSource(loadedPreferences, 'latest_company')
      };
    case 'latest_role_title':
      return {
        value: formatPreferenceValue(preferences.latest_role_title),
        source: buildFileSource(loadedPreferences, 'latest_role_title')
      };
    case 'expected_salary':
      return resolveMappedPreference(
        preferences.expected_salary_by_country ?? preferences.expected_salary,
        loadedPreferences,
        preferences.expected_salary_by_country ? 'expected_salary_by_country' : 'expected_salary',
        jobRecord
      );
    case 'work_authorization':
      return resolveMappedPreference(
        preferences.work_authorization_by_country ?? preferences.work_authorization,
        loadedPreferences,
        preferences.work_authorization_by_country ? 'work_authorization_by_country' : 'work_authorization',
        jobRecord
      );
    case 'requires_sponsorship':
      return resolveMappedPreference(
        preferences.requires_sponsorship_by_country ??
          preferences.requires_sponsorship ??
          preferences.visa_sponsorship_required_by_country ??
          preferences.visa_sponsorship_required,
        loadedPreferences,
        preferences.requires_sponsorship_by_country
          ? 'requires_sponsorship_by_country'
          : preferences.requires_sponsorship
            ? 'requires_sponsorship'
            : preferences.visa_sponsorship_required_by_country
              ? 'visa_sponsorship_required_by_country'
              : 'visa_sponsorship_required',
        jobRecord
      );
    case 'visa_status':
      return resolveMappedPreference(
        preferences.visa_status_by_country ?? preferences.visa_status,
        loadedPreferences,
        preferences.visa_status_by_country ? 'visa_status_by_country' : 'visa_status',
        jobRecord
      );
    case 'account_password':
    case 'account_password_confirmation': {
      const envVarName = cleanString(preferences.account_password_env_var) || DEFAULT_ACCOUNT_PASSWORD_ENV_VAR;
      const passwordValue = formatPreferenceValue(process.env[envVarName]);
      return {
        value: passwordValue,
        source: passwordValue ? `env:${envVarName}` : null
      };
    }
    default:
      return {
        value: formatPreferenceValue(preferences[fieldId]),
        source: buildFileSource(loadedPreferences, fieldId)
      };
  }
}

module.exports = {
  DEFAULT_APPLICATION_PREFERENCES_PATH,
  DEFAULT_ACCOUNT_PASSWORD_ENV_VAR,
  loadApplicationPreferences,
  collectLocationHints,
  resolveApplicationPreference
};