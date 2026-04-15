const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { buildOfficialFieldSpecs } = require('../src/planner/official-ats-fields');
const { findBestFieldForAction } = require('../src/executor/field-discovery');
const { buildApplicationPlan } = require('../src/planner/build-application-plan');
const { resolveApplicationPreference } = require('../src/planner/application-preferences');
const { normalizeFieldId } = require('../src/planner/answer-from-resume');

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'job-agent-prefs-'));
const preferencesPath = path.join(tempDir, 'application-preferences.json');

const previousPreferencesPath = process.env.JOB_APPLICATION_PREFERENCES_FILE;
const previousPassword = process.env.JOB_AGENT_ACCOUNT_PASSWORD;

process.env.JOB_APPLICATION_PREFERENCES_FILE = preferencesPath;
process.env.JOB_AGENT_ACCOUNT_PASSWORD = 'test-password';

fs.writeFileSync(
  preferencesPath,
  `${JSON.stringify(
    {
      linkedin_url: 'https://www.linkedin.com/in/vamsib298/',
      notice_period: '15 days',
      latest_company: 'Adsutra',
      latest_role_title: 'Software Engineer (Founding Engineer)',
      expected_salary_by_country: {
        India: '10 LPA'
      },
      work_authorization_by_country: {
        India: 'Yes',
        'United States': 'Yes'
      },
      requires_sponsorship_by_country: {
        India: 'No',
        'United States': 'No'
      },
      account_password_env_var: 'JOB_AGENT_ACCOUNT_PASSWORD'
    },
    null,
    2
  )}\n`,
  'utf8'
);

const profileRecord = {
  resume_file_path: 'C:\\Users\\91961\\web\\resume\\web-live\\Vamsi_banoth_resume.pdf',
  profile: {
    full_name: 'MR. VAMSI BANOTH',
    location: 'Hyderabad, Telangana, India',
    email: 'vamsib298@gmail.com',
    phone: '+91-9390693988',
    summary: 'Software Engineer with 2 years of experience in full-stack development.',
    experience_years_claimed: 2
  },
  experience: [
    {
      title: 'Software Engineer (Founding Engineer)',
      company: 'TheAdsutra'
    }
  ]
};

const indiaJob = {
  id: 990001,
  company_name: 'Example India',
  title: 'Software Engineer',
  location_text: 'Bangalore, Karnataka, India',
  description_text: 'Backend engineering role in India.',
  source_url: 'https://jobs.ashbyhq.com/example/india-role',
  final_url: 'https://jobs.ashbyhq.com/example/india-role'
};

const canadaJob = {
  id: 990002,
  company_name: 'Example Canada',
  title: 'Software Engineer',
  location_text: 'Toronto, Ontario, Canada',
  description_text: 'Backend engineering role in Canada.',
  source_url: 'https://jobs.ashbyhq.com/example/canada-role',
  final_url: 'https://jobs.ashbyhq.com/example/canada-role'
};

assert.equal(resolveApplicationPreference('work_authorization', indiaJob, profileRecord).value, 'Yes');
assert.equal(resolveApplicationPreference('requires_sponsorship', indiaJob, profileRecord).value, 'No');
assert.equal(resolveApplicationPreference('expected_salary', indiaJob, profileRecord).value, '10 LPA');
assert.equal(resolveApplicationPreference('work_authorization', canadaJob, profileRecord).value, null);

const indiaPlan = buildApplicationPlan(indiaJob, profileRecord, [
  { fieldId: 'linkedin_url', label: 'LinkedIn', type: 'url', required: false },
  { fieldId: 'notice_period', label: 'Notice period', type: 'text', required: false },
  { fieldId: 'expected_salary', label: 'Expected salary', type: 'text', required: false },
  { fieldId: 'latest_company', label: 'Current company', type: 'text', required: false },
  { fieldId: 'latest_role_title', label: 'Current title', type: 'text', required: false },
  { fieldId: 'work_authorization', label: 'Work authorization', type: 'text', required: false },
  { fieldId: 'requires_sponsorship', label: 'Requires sponsorship', type: 'text', required: false },
  { fieldId: 'account_password', label: 'Password', type: 'password', required: false },
  {
    fieldId: 'account_password_confirmation',
    label: 'Confirm password',
    type: 'password',
    required: false
  }
]);

assert.equal(indiaPlan.manualQuestions.length, 0);
assert.equal(indiaPlan.supportedAnswers.find((answer) => answer.fieldId === 'latest_company').value, 'Adsutra');
assert.equal(indiaPlan.supportedAnswers.find((answer) => answer.fieldId === 'account_password').value, 'test-password');
assert.equal(normalizeFieldId('Where have you most recently worked?'), 'latest_company');

const canadaPlan = buildApplicationPlan(canadaJob, profileRecord, [
  { fieldId: 'expected_salary', label: 'Expected salary', type: 'text', required: false },
  { fieldId: 'work_authorization', label: 'Work authorization', type: 'text', required: false }
]);

assert.equal(canadaPlan.supportedAnswers.length, 0);
assert.equal(canadaPlan.manualQuestions.length, 2);

const sponsorshipDiscovery = {
  primaryForm: { index: 0 },
  fields: [
    {
      formIndex: 0,
      selector: '#sponsorship_yes',
      tagName: 'input',
      type: 'radio',
      name: 'sponsorship',
      id: 'sponsorship_yes',
      labelText: 'Will you require sponsorship? Yes',
      legendText: 'Will you require sponsorship?',
      describedByText: '',
      placeholder: '',
      ariaLabel: 'Yes',
      autocomplete: '',
      title: '',
      inputValue: 'Yes',
      disabled: false,
      visible: true,
      required: true,
      normalizedFieldId: 'requires_sponsorship',
      candidateText: 'Will you require sponsorship? Yes',
      valuePreview: ''
    },
    {
      formIndex: 0,
      selector: '#sponsorship_no',
      tagName: 'input',
      type: 'radio',
      name: 'sponsorship',
      id: 'sponsorship_no',
      labelText: 'Will you require sponsorship? No',
      legendText: 'Will you require sponsorship?',
      describedByText: '',
      placeholder: '',
      ariaLabel: 'No',
      autocomplete: '',
      title: '',
      inputValue: 'No',
      disabled: false,
      visible: true,
      required: true,
      normalizedFieldId: 'requires_sponsorship',
      candidateText: 'Will you require sponsorship? No',
      valuePreview: ''
    }
  ]
};

const selectedRadio = findBestFieldForAction(sponsorshipDiscovery, {
  actionType: 'fill_field',
  payload: {
    fieldId: 'requires_sponsorship',
    label: 'Requires sponsorship',
    value: 'No'
  }
});

assert.equal(selectedRadio.selector, '#sponsorship_no');

const recentEmployerDiscovery = {
  primaryForm: { index: 0 },
  fields: [
    {
      formIndex: 0,
      selector: '#recent_employer',
      tagName: 'input',
      type: 'text',
      name: 'where-have-you-most-recently-worked',
      id: 'recent_employer',
      labelText: 'Where have you most recently worked?',
      legendText: '',
      describedByText: '',
      placeholder: '',
      ariaLabel: '',
      autocomplete: '',
      title: '',
      inputValue: '',
      disabled: false,
      visible: true,
      required: true,
      normalizedFieldId: normalizeFieldId('Where have you most recently worked?'),
      candidateText: 'Where have you most recently worked? where-have-you-most-recently-worked recent_employer',
      valuePreview: ''
    }
  ]
};

const selectedFields = buildOfficialFieldSpecs(recentEmployerDiscovery, { minimumScore: 40 });
assert.ok(selectedFields.selectedFieldIds.includes('latest_company'));

fs.rmSync(tempDir, { recursive: true, force: true });

if (previousPreferencesPath === undefined) {
  delete process.env.JOB_APPLICATION_PREFERENCES_FILE;
} else {
  process.env.JOB_APPLICATION_PREFERENCES_FILE = previousPreferencesPath;
}

if (previousPassword === undefined) {
  delete process.env.JOB_AGENT_ACCOUNT_PASSWORD;
} else {
  process.env.JOB_AGENT_ACCOUNT_PASSWORD = previousPassword;
}