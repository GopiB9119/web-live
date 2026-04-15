const assert = require('node:assert/strict');

const { parseGreenhouseJobHtml } = require('../src/sources/adapters/greenhouse-job-adapter');

const html = `
  <html>
    <head>
      <title>Job Application for Software Engineer 1 at New Relic</title>
      <meta property="og:title" content="Job Application for Software Engineer 1 at New Relic" />
    </head>
    <body>
      <h1 class="job__title">Software Engineer 1</h1>
      <div class="job__location">Hyderabad, India</div>
      <div class="job__description body">
        <p>Build backend systems in Java and work across full-stack services.</p>
      </div>
    </body>
  </html>
`;

const parsed = parseGreenhouseJobHtml(html, {
  sourceUrl: 'https://job-boards.greenhouse.io/newrelic/jobs/5172407008',
  finalUrl: 'https://job-boards.greenhouse.io/newrelic/jobs/5172407008?gh_jid=5172407008'
});

assert.equal(parsed.companyName, 'New Relic');
assert.equal(parsed.title, 'Software Engineer 1');
assert.equal(parsed.locationText, 'Hyderabad, India');
assert.match(parsed.descriptionText, /Java/);
assert.equal(parsed.externalJobId, '5172407008');