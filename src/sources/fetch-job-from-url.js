const { hostMatchesPattern, normalizeHost, resolveJobSource } = require('./source-registry');
const { parseAshbyJobHtml } = require('./adapters/ashby-job-adapter');
const { parseGreenhouseJobHtml } = require('./adapters/greenhouse-job-adapter');
const { parseLeverJobHtml } = require('./adapters/lever-job-adapter');

const REQUEST_HEADERS = {
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36'
};

function toNumber(value, fallback) {
  const numericValue = Number(value);
  return Number.isFinite(numericValue) ? numericValue : fallback;
}

function chooseAdapter(urlValue) {
  const parsed = new URL(urlValue);
  const host = normalizeHost(parsed.hostname);
  const greenhouseJobId = cleanString(parsed.searchParams.get('gh_jid'));

  if (greenhouseJobId) {
    return {
      name: 'greenhouse',
      parse: parseGreenhouseJobHtml
    };
  }

  if (hostMatchesPattern(host, 'jobs.ashbyhq.com') || hostMatchesPattern(host, '*.ashbyhq.com')) {
    return {
      name: 'ashby',
      parse: parseAshbyJobHtml
    };
  }

  if (
    hostMatchesPattern(host, 'job-boards.greenhouse.io') ||
    hostMatchesPattern(host, 'boards.greenhouse.io') ||
    hostMatchesPattern(host, '*.greenhouse.io')
  ) {
    return {
      name: 'greenhouse',
      parse: parseGreenhouseJobHtml
    };
  }

  if (hostMatchesPattern(host, 'jobs.lever.co') || hostMatchesPattern(host, '*.lever.co')) {
    return {
      name: 'lever',
      parse: parseLeverJobHtml
    };
  }

  return null;
}

function cleanString(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function deriveLeverPostingUrl(urlValue) {
  const parsed = new URL(urlValue);
  if (!/lever\.co$/i.test(parsed.hostname) || !/\/apply\/?$/i.test(parsed.pathname)) {
    return parsed.toString();
  }

  parsed.pathname = parsed.pathname.replace(/\/apply\/?$/i, '');
  parsed.search = '';
  parsed.hash = '';
  return parsed.toString();
}

async function fetchHtml(urlValue) {
  const timeoutMs = toNumber(process.env.JOB_FETCH_TIMEOUT_MS, 10000);
  let response;

  try {
    response = await fetch(urlValue, {
      redirect: 'follow',
      headers: REQUEST_HEADERS,
      signal: AbortSignal.timeout(timeoutMs)
    });
  } catch (error) {
    if (error?.name === 'TimeoutError') {
      throw new Error(`Timed out fetching job URL ${urlValue} after ${timeoutMs}ms`);
    }

    throw error;
  }

  if (!response.ok) {
    throw new Error(`Failed to fetch job URL ${urlValue}: HTTP ${response.status}`);
  }

  return {
    html: await response.text(),
    finalUrl: response.url || urlValue
  };
}

async function fetchJobFromUrl(urlValue, options = {}) {
  const adapter = chooseAdapter(urlValue);
  if (!adapter) {
    throw new Error(`No source adapter is available yet for URL: ${urlValue}`);
  }

  const sourceAssessment = resolveJobSource(
    {
      sourceUrl: urlValue,
      finalUrl: urlValue,
      title: '',
      companyName: '',
      descriptionText: ''
    },
    { employerVerified: Boolean(options.employerVerified) }
  );

  if (sourceAssessment.decision === 'block') {
    throw new Error(`Blocked source URL by trust policy: ${urlValue}`);
  }

  const response = await fetchHtml(urlValue);
  const html = response.html;
  const finalUrl = response.finalUrl;
  const finalAdapter = chooseAdapter(finalUrl);
  if (!finalAdapter || finalAdapter.name !== adapter.name) {
    throw new Error(`Job URL resolved to an unsupported final host: ${finalUrl}`);
  }

  const finalAssessment = resolveJobSource(
    {
      sourceUrl: urlValue,
      finalUrl,
      title: '',
      companyName: '',
      descriptionText: ''
    },
    { employerVerified: Boolean(options.employerVerified) }
  );

  if (finalAssessment.decision === 'block') {
    throw new Error(`Blocked final job URL by trust policy: ${finalUrl}`);
  }

  let parseHtml = html;
  let contentUrl = finalUrl;
  if (adapter.name === 'lever') {
    const postingUrl = deriveLeverPostingUrl(finalUrl);
    if (postingUrl !== finalUrl) {
      try {
        const contentResponse = await fetchHtml(postingUrl);
        parseHtml = contentResponse.html;
        contentUrl = contentResponse.finalUrl;
      } catch (_) {
        // Fall back to the original apply page if the canonical posting page cannot be fetched.
      }
    }
  }

  const job = adapter.parse(parseHtml, {
    sourceUrl: urlValue,
    finalUrl,
    contentUrl,
    employerVerified: Boolean(options.employerVerified)
  });

  return {
    adapter: adapter.name,
    fetchedUrl: urlValue,
    finalUrl,
    job
  };
}

module.exports = {
  chooseAdapter,
  deriveLeverPostingUrl,
  fetchJobFromUrl
};