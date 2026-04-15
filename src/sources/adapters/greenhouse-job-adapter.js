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

function extractExternalJobId(metadata) {
  const urlValue = metadata.finalUrl || metadata.sourceUrl || '';
  const urlMatch = String(urlValue).match(/\/jobs\/(\d+)/i);
  if (urlMatch) {
    return cleanString(urlMatch[1]);
  }

  const queryMatch = String(urlValue).match(/[?&]gh_jid=(\d+)/i);
  return queryMatch ? cleanString(queryMatch[1]) : '';
}

function extractTitleAndCompany(rawTitle) {
  const normalizedTitle = cleanString(rawTitle);
  const match = normalizedTitle.match(/^Job Application for\s+(.+?)\s+at\s+(.+)$/i);
  if (!match) {
    return {
      title: normalizedTitle,
      companyName: ''
    };
  }

  return {
    title: cleanString(match[1]),
    companyName: cleanString(match[2])
  };
}

function parseGreenhouseJobHtml(html, metadata = {}) {
  const $ = cheerio.load(html);
  const ogTitle = cleanString($('meta[property="og:title"]').attr('content'));
  const pageTitle = cleanString($('title').text());
  const titleSource = ogTitle || pageTitle || cleanString($('h1').first().text());
  const parsedTitle = extractTitleAndCompany(titleSource);
  const parsedPageTitle = extractTitleAndCompany(pageTitle);
  const title = cleanString(parsedTitle.title || $('h1').first().text() || $('.job__title').first().text());
  const companyName = cleanString(parsedTitle.companyName || parsedPageTitle.companyName);
  const locationText = cleanString($('.job__location').first().text() || $('meta[property="og:description"]').attr('content')) || null;
  const descriptionHtml = $('.job__description.body').first().html() || $('.job__description').first().html() || '';
  const descriptionText = cleanString(htmlToText(descriptionHtml));
  const employmentType = null;
  const postedAtText = null;
  const externalJobId = extractExternalJobId(metadata) || null;

  if (!title || !companyName || !descriptionText) {
    throw new Error('Could not extract required job fields from Greenhouse page.');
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
      fetchedFrom: 'greenhouse',
      pageTitle,
      ogTitle: ogTitle || null
    }
  };
}

module.exports = {
  parseGreenhouseJobHtml
};