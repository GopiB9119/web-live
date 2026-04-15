const assert = require('node:assert/strict');

const { evaluateJobTrust } = require('../src/trust/evaluate-job');

const officialAtsJob = {
  sourceUrl: 'https://boards.greenhouse.io/applovin/jobs/4375888006?gh_jid=4375888006',
  finalUrl: 'https://job-boards.greenhouse.io/applovin/jobs/4375888006?gh_jid=4375888006',
  companyName: 'AppLovin',
  title: 'Backend Engineer II',
  descriptionText: [
    'AppLovin has become aware of a scam targeting jobseekers.',
    'If you are contacted through unofficial channels such as WhatsApp or Telegram, those contacts are not legitimate.'
  ].join(' '),
  recruiterEmail: '',
  contactChannels: [],
  attachmentNames: [],
  notes: ''
};

const officialEvaluation = evaluateJobTrust(officialAtsJob, { employerVerified: true });
assert.equal(officialEvaluation.decision, 'allow');
assert.equal(
  officialEvaluation.triggeredRules.some((rule) => rule.code === 'blocked_contact_channel_detected'),
  false
);

const suspiciousNotesEvaluation = evaluateJobTrust(
  {
    sourceUrl: 'https://jobs.example.com/role',
    finalUrl: 'https://jobs.example.com/role',
    companyName: 'Example',
    title: 'Software Engineer',
    descriptionText: 'Legitimate looking description.',
    recruiterEmail: '',
    contactChannels: [],
    attachmentNames: [],
    notes: 'Recruiter asked to continue on Telegram.'
  },
  {}
);

assert.equal(suspiciousNotesEvaluation.decision, 'block');
assert.equal(
  suspiciousNotesEvaluation.triggeredRules.some((rule) => rule.code === 'blocked_contact_channel_detected'),
  true
);