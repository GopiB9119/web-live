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

function extractLocationFromJsonLd(jobPosting) {
  const location = jobPosting?.jobLocation;
  const locations = Array.isArray(location) ? location : location ? [location] : [];
  const firstLocation = locations[0] || null;
  if (!firstLocation) {
    return '';
  }

  const address = firstLocation.address || {};
  return cleanString(
    [address.addressLocality, address.addressRegion, address.addressCountry]
      .filter(Boolean)
      .join(', ')
  );
}

function extractEmploymentType(jobPosting) {
  const value = jobPosting?.employmentType;
  if (Array.isArray(value)) {
    return cleanString(value.join(', '));
  }

  return cleanString(value);
}

function splitPageTitle(pageTitle) {
  return cleanString(pageTitle)
    .split(/\s+(?:\||-|–|—|:)\s+/)
    .map(cleanString)
    .filter(Boolean);
}

function extractCompanyNameFromLinks($) {
  const linkTexts = $('a')
    .map((_, element) => cleanString($(element).text()))
    .get();

  for (const linkText of linkTexts) {
    if (!/(logo|home page)/i.test(linkText)) {
      continue;
    }

    const candidate = cleanString(linkText.replace(/\b(?:logo|home page)\b/gi, ''));
    if (candidate && !/^(jobs powered by lever|lever)$/i.test(candidate)) {
      return candidate;
    }
  }

  return '';
}

function fallbackCompanyName($, pageTitle, title) {
  const metaSiteName = $('meta[property="og:site_name"]').attr('content');
  if (metaSiteName && !/^(jobs powered by lever|lever)$/i.test(metaSiteName)) {
    return cleanString(metaSiteName);
  }

  const linkedCompanyName = extractCompanyNameFromLinks($);
  if (linkedCompanyName) {
    return linkedCompanyName;
  }

  const titleParts = splitPageTitle(pageTitle);
  const normalizedTitle = cleanString(title).toLowerCase();
  if (titleParts.length > 1) {
    const nonTitlePart = titleParts.find((part) => part.toLowerCase() !== normalizedTitle);
    if (nonTitlePart) {
      return nonTitlePart;
    }

    return titleParts[0];
  }

  return '';
}

function fallbackTitle(pageTitle, companyName) {
  const titleParts = splitPageTitle(pageTitle);
  if (titleParts.length === 0) {
    return '';
  }

  const normalizedCompanyName = cleanString(companyName).toLowerCase();
  if (normalizedCompanyName) {
    const nonCompanyPart = titleParts.find((part) => part.toLowerCase() !== normalizedCompanyName);
    if (nonCompanyPart) {
      return nonCompanyPart;
    }
  }

  return titleParts[titleParts.length - 1];
}

function fallbackDescription($) {
  const selectors = ['.content', '.posting', '.posting-page', '.main', 'body'];

  for (const selector of selectors) {
    const text = cleanString($(selector).first().text());
    if (text && text.length > 120) {
      return text;
    }
  }

  return '';
}

function parseLeverJobHtml(html, metadata = {}) {
  const $ = cheerio.load(html);
  const pageTitle = cleanString($('title').text());
  const pageJobPosting = parseJsonLdJobs($)[0] || null;

  const extractedTitle = cleanString(
    pageJobPosting?.title ||
      pageJobPosting?.name ||
      $('h2').first().text() ||
      $('h1').first().text()
  );
  const companyName = cleanString(
    pageJobPosting?.hiringOrganization?.name || fallbackCompanyName($, pageTitle, extractedTitle)
  );
  const title = cleanString(
    extractedTitle || fallbackTitle(pageTitle, companyName)
  );
  const descriptionText = cleanString(
    htmlToText(pageJobPosting?.description || '') || fallbackDescription($)
  );
  const employmentType = cleanString(
    extractEmploymentType(pageJobPosting) || $('.posting-categories span').last().text()
  );
  const locationText = cleanString(
    extractLocationFromJsonLd(pageJobPosting) || $('.posting-categories span').first().text()
  );
  const postedAtText = cleanString(
    pageJobPosting?.datePosted || $('meta[property="article:published_time"]').attr('content')
  );
  const externalJobId = cleanString(pageJobPosting?.identifier?.value || pageJobPosting?.identifier);

  if (!title || !companyName || !descriptionText) {
    throw new Error('Could not extract required job fields from Lever page.');
  }

  return {
    externalJobId: externalJobId || null,
    sourceUrl: metadata.sourceUrl || metadata.finalUrl || null,
    finalUrl: metadata.finalUrl || metadata.sourceUrl || null,
    title,
    companyName,
    locationText: locationText || null,
    employmentType: employmentType || null,
    descriptionText,
    postedAtText: postedAtText || null,
    recruiterEmail: null,
    contactChannels: [],
    attachmentNames: [],
    notes: null,
    employerVerified: Boolean(metadata.employerVerified),
    rawInput: {
      sourceUrl: metadata.sourceUrl || null,
      finalUrl: metadata.finalUrl || null,
      contentUrl: metadata.contentUrl || metadata.finalUrl || null,
      fetchedFrom: 'lever',
      pageTitle,
      jsonLdFound: Boolean(pageJobPosting)
    }
  };
}

module.exports = {
  parseLeverJobHtml
};