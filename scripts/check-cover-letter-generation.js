const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const { rankFieldMatches } = require('../src/executor/field-discovery');
const { buildApplicationPlan } = require('../src/planner/build-application-plan');
const { buildCoverLetterFilePath } = require('../src/planner/cover-letter');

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
  skills: {
    languages_frameworks: ['Java & Spring Boot', 'Python', 'React (TypeScript)', 'Angular']
  },
  experience: [
    {
      title: 'Software Engineer (Founding Engineer)',
      company: 'TheAdsutra',
      highlights: [
        'Designing and developing full-stack applications with Java Spring Boot (backend) and React + TypeScript (frontend)'
      ]
    },
    {
      title: 'Software Engineer',
      company: 'Aignit',
      highlights: ['Developed and maintained full-stack applications using Python (backend) and Angular (frontend)']
    }
  ]
};

const jobRecord = {
  id: 999991,
  company_name: 'OpenTable',
  title: 'Engineer II, Backend',
  description_text: 'Build backend systems, Java services, and APIs for a large-scale product.',
  source_url: 'https://job-boards.greenhouse.io/opentable/jobs/example',
  final_url: 'https://job-boards.greenhouse.io/opentable/jobs/example'
};

const textPlan = buildApplicationPlan(jobRecord, profileRecord, [
  { fieldId: 'cover_letter', label: 'Cover Letter', type: 'textarea', required: false }
]);
const textAnswer = textPlan.supportedAnswers[0];

assert.equal(textPlan.manualQuestions.length, 0);
assert.equal(textAnswer.fieldId, 'cover_letter');
assert.equal(textAnswer.type, 'textarea');
assert.match(textAnswer.value, /Engineer II, Backend/);
assert.match(textAnswer.value, /OpenTable/);
assert.match(textAnswer.value, /Java/);

const filePlan = buildApplicationPlan(jobRecord, profileRecord, [
  { fieldId: 'cover_letter', label: 'Cover Letter', type: 'file', required: false }
]);
const fileAnswer = filePlan.supportedAnswers[0];
const generatedFilePath = buildCoverLetterFilePath(jobRecord);

assert.equal(fileAnswer.fieldId, 'cover_letter');
assert.equal(fileAnswer.type, 'file');
assert.equal(fileAnswer.value, generatedFilePath);
assert.ok(fs.existsSync(generatedFilePath));
assert.match(fs.readFileSync(generatedFilePath, 'utf8'), /OpenTable/);
assert.match(fs.readFileSync(generatedFilePath, 'utf8'), /Engineer II, Backend/);

const ranking = rankFieldMatches(
  {
    primaryForm: { index: 0 },
    fields: [
      {
        formIndex: 0,
        selector: '#cover_letter',
        tagName: 'input',
        type: 'file',
        name: '',
        id: 'cover_letter',
        labelText: 'Attach',
        legendText: '',
        describedByText: '',
        placeholder: '',
        ariaLabel: '',
        autocomplete: '',
        title: '',
        disabled: false,
        visible: true,
        required: false,
        normalizedFieldId: 'cover_letter',
        candidateText: 'Attach cover_letter file',
        valuePreview: ''
      }
    ]
  },
  {
    actionType: 'upload_resume',
    payload: {
      fieldId: 'cover_letter',
      label: 'Cover Letter'
    }
  },
  { limit: 1 }
);

assert.equal(ranking.topCandidates.length, 1);
assert.equal(ranking.topCandidates[0].normalizedFieldId, 'cover_letter');

fs.rmSync(generatedFilePath, { force: true });
const coverLetterDirectory = path.dirname(generatedFilePath);
if (fs.existsSync(coverLetterDirectory) && fs.readdirSync(coverLetterDirectory).length === 0) {
  fs.rmdirSync(coverLetterDirectory);
}