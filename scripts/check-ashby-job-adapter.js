const assert = require('node:assert/strict');

const { parseAshbyJobHtml } = require('../src/sources/adapters/ashby-job-adapter');

const html = `
  <html>
    <head>
      <title>AI Deployment Engineer- ChatGPT Ecosystem @ OpenAI</title>
      <meta name="title" content="AI Deployment Engineer- ChatGPT Ecosystem @ OpenAI" />
      <meta name="description" content="Deploy AI systems for the ChatGPT ecosystem." />
      <script type="application/ld+json">
        {
          "@context": "https://schema.org",
          "@type": "JobPosting",
          "title": "AI Deployment Engineer- ChatGPT Ecosystem",
          "description": "<p>Deploy AI systems for the ChatGPT ecosystem.</p>",
          "datePosted": "2026-04-10",
          "employmentType": "FULL_TIME",
          "hiringOrganization": {
            "@type": "Organization",
            "name": "OpenAI"
          },
          "jobLocation": {
            "@type": "Place",
            "address": {
              "addressLocality": "San Francisco",
              "addressRegion": "CA",
              "addressCountry": "US"
            }
          },
          "applicantLocationRequirements": {
            "@type": "Country",
            "name": "United States"
          },
          "jobLocationType": "TELECOMMUTE"
        }
      </script>
    </head>
    <body></body>
  </html>
`;

const parsed = parseAshbyJobHtml(html, {
  sourceUrl: 'https://jobs.ashbyhq.com/openai/387e28ec-a4db-42da-9448-b6dbb7b13901',
  finalUrl: 'https://jobs.ashbyhq.com/openai/387e28ec-a4db-42da-9448-b6dbb7b13901'
});

assert.equal(parsed.companyName, 'OpenAI');
assert.equal(parsed.title, 'AI Deployment Engineer- ChatGPT Ecosystem');
assert.equal(parsed.employmentType, 'FULL_TIME');
assert.equal(parsed.postedAtText, '2026-04-10');
assert.match(parsed.locationText, /TELECOMMUTE/);
assert.match(parsed.descriptionText, /ChatGPT ecosystem/);
assert.equal(parsed.externalJobId, '387e28ec-a4db-42da-9448-b6dbb7b13901');