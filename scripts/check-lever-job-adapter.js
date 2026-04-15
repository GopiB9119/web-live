const assert = require('node:assert/strict');

const { parseLeverJobHtml } = require('../src/sources/adapters/lever-job-adapter');

const descriptionText = 'This is a representative job description used to verify Lever apply-page parsing. '.repeat(4);

const htmlWithVisibleTitle = `
  <html>
    <head>
      <title>3Pillar - Senior Software Engineer-Java</title>
    </head>
    <body>
      <a href="https://jobs.lever.co/3pillarglobal">3Pillar logo</a>
      <h2>Senior Software Engineer-Java</h2>
      <div class="content">${descriptionText}</div>
      <a href="https://www.3pillarglobal.com/">3Pillar Home Page</a>
    </body>
  </html>
`;

const parsedVisibleTitle = parseLeverJobHtml(htmlWithVisibleTitle);
assert.equal(parsedVisibleTitle.companyName, '3Pillar');
assert.equal(parsedVisibleTitle.title, 'Senior Software Engineer-Java');

const htmlWithTitleFallback = `
  <html>
    <head>
      <title>Senior Software Engineer-Java - 3Pillar</title>
    </head>
    <body>
      <div class="content">${descriptionText}</div>
      <a href="https://www.3pillarglobal.com/">3Pillar Home Page</a>
    </body>
  </html>
`;

const parsedTitleFallback = parseLeverJobHtml(htmlWithTitleFallback);
assert.equal(parsedTitleFallback.companyName, '3Pillar');
assert.equal(parsedTitleFallback.title, 'Senior Software Engineer-Java');