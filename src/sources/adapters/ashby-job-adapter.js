const cheerio = require('cheerio');

function cleanString(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function htmlToText(value) {
  if (!value) {
    return '';
  }

  const $ = cheerio.load(`<div id="root">${value}</div>`);
  return cleanString($('#root').text());
}

function normalizeObject(input) {
  if (Array.isArray(input)) {
    return input.flatMap(normalizeObject);
  }

  if (!input || typeof input !== 'object') {
    return [];
  }

  const items = [input];
  if (Array.isArray(input['@graph'])) {
    items.push(...input['@graph']);
  }

  return items;
}

function parseJsonLdJobs($) {
  const scripts = $('script[type="application/ld+json"]')
    .map((_, element) => $(element).html())
    .get();

  const jobPostings = [];
  for (const scriptContent of scripts) {
    try {
      const parsed = JSON.parse(scriptContent);
      const candidates = normalizeObject(parsed);
      for (const candidate of candidates) {
        if (!candidate || typeof candidate !== 'object') {
          continue;
        }

        const typeValue = candidate['@type'];
        const types = Array.isArray(typeValue) ? typeValue : [typeValue];
        if (types.includes('JobPosting')) {
          jobPostings.push(candidate);
        }
      }
    } catch (_) {
      // Ignore malformed JSON-LD blocks.
    }
  }

  return jobPostings;
}

function extractLocationParts(location) {
  const locations = Array.isArray(location) ? location : location ? [location] : [];
  const values = [];

  for (const entry of locations) {
    const address = entry?.address || {};
    const parts = [address.addressLocality, address.addressRegion, address.addressCountry]
      .map(cleanString)
      .filter(Boolean);
    const locationText = cleanString(parts.join(', '));
    if (locationText) {
      values.push(locationText);
    }
  }

  return values;
}

function extractLocation(jobPosting) {
  const locationParts = [
    ...extractLocationParts(jobPosting?.jobLocation),
    ...extractLocationParts(jobPosting?.applicantLocationRequirements)
  ];
  const remoteType = cleanString(jobPosting?.jobLocationType);
  if (remoteType) {
    locationParts.unshift(remoteType);
  }

  return [...new Set(locationParts.filter(Boolean))].join(' | ');
}

function extractEmploymentType(jobPosting) {
  const value = jobPosting?.employmentType;
  if (Array.isArray(value)) {
    return cleanString(value.join(', '));
  }

  return cleanString(value);
}

function extractCompanyName(jobPosting, pageTitle) {
  const explicitCompany = cleanString(jobPosting?.hiringOrganization?.name);
  if (explicitCompany) {
    return explicitCompany;
  }

  const titleMatch = cleanString(pageTitle).match(/@\s+(.+)$/);
  return titleMatch ? cleanString(titleMatch[1]) : '';
}

function extractExternalJobId(jobPosting, metadata) {
  const explicitValue = cleanString(jobPosting?.identifier?.value || jobPosting?.identifier);
  if (explicitValue) {
    return explicitValue;
  }

  const urlValue = metadata.finalUrl || metadata.sourceUrl || '';
  const match = String(urlValue).match(/jobs\.ashbyhq\.com\/[^/]+\/([^/?#]+)/i);
  return match ? cleanString(match[1]) : '';
}

function parseAshbyJobHtml(html, metadata = {}) {
  const $ = cheerio.load(html);
  const pageTitle = cleanString($('title').text() || $('meta[name="title"]').attr('content'));
  const pageJobPosting = parseJsonLdJobs($)[0] || null;

  const title = cleanString(
    pageJobPosting?.title ||
      pageJobPosting?.name ||
      $('meta[name="title"]').attr('content') ||
      pageTitle.replace(/\s+@\s+.+$/, '')
  );
  const companyName = extractCompanyName(pageJobPosting, pageTitle);
  const descriptionText = cleanString(
    htmlToText(pageJobPosting?.description || '') || $('meta[name="description"]').attr('content')
  );
  const locationText = extractLocation(pageJobPosting) || null;
  const employmentType = extractEmploymentType(pageJobPosting) || null;
  const postedAtText = cleanString(pageJobPosting?.datePosted) || null;
  const externalJobId = extractExternalJobId(pageJobPosting, metadata) || null;

  if (!title || !companyName || !descriptionText) {
    throw new Error('Could not extract required job fields from Ashby page.');
  }

  return {
    externalJobId,
    sourceUrl: metadata.sourceUrl || metadata.finalUrl || null,
    finalUrl: metadata.finalUrl || metadata.sourceUrl || null,
    title,
    companyName,
    locationText,
    employmentType,
    descriptionText,
    postedAtText,
    recruiterEmail: null,
    contactChannels: [],
    attachmentNames: [],
    notes: null,
    employerVerified: Boolean(metadata.employerVerified),
    rawInput: {
      sourceUrl: metadata.sourceUrl || null,
      finalUrl: metadata.finalUrl || null,
      contentUrl: metadata.finalUrl || metadata.sourceUrl || null,
      fetchedFrom: 'ashby',
      pageTitle,
      jsonLdFound: Boolean(pageJobPosting)
    }
  };
}

module.exports = {
  parseAshbyJobHtml
};