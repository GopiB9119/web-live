const assert = require('node:assert/strict');

const { deriveLeverPostingUrl } = require('../src/sources/fetch-job-from-url');
const { chooseAdapter } = require('../src/sources/fetch-job-from-url');

assert.equal(
  deriveLeverPostingUrl('https://jobs.lever.co/3pillarglobal/a57d0334-7457-4a5f-8287-470f187bddd5/apply'),
  'https://jobs.lever.co/3pillarglobal/a57d0334-7457-4a5f-8287-470f187bddd5'
);

assert.equal(
  deriveLeverPostingUrl('https://jobs.lever.co/3pillarglobal/a57d0334-7457-4a5f-8287-470f187bddd5'),
  'https://jobs.lever.co/3pillarglobal/a57d0334-7457-4a5f-8287-470f187bddd5'
);

assert.equal(
  deriveLeverPostingUrl('https://jobs.lever.co/3pillarglobal/a57d0334-7457-4a5f-8287-470f187bddd5/apply?lever-via=test#hash'),
  'https://jobs.lever.co/3pillarglobal/a57d0334-7457-4a5f-8287-470f187bddd5'
);

assert.equal(
  chooseAdapter('https://careers.airbnb.com/positions/7812843?gh_jid=7812843').name,
  'greenhouse'
);