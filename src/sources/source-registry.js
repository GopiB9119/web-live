const fs = require('fs');
const path = require('path');

const DEFAULT_POLICY_DIR = path.join(process.cwd(), 'policy');

let cachedPolicies = null;
let cachedPolicyDir = '';

function normalizeHost(host) {
  return String(host || '')
    .trim()
    .toLowerCase()
    .replace(/^www\./, '')
    .replace(/\.$/, '');
}

function hostMatchesPattern(host, pattern) {
  const normalizedHost = normalizeHost(host);
  const normalizedPattern = normalizeHost(pattern);

  if (!normalizedHost || !normalizedPattern) {
    return false;
  }

  if (normalizedPattern.startsWith('*.')) {
    const suffix = normalizedPattern.slice(2);
    return normalizedHost === suffix || normalizedHost.endsWith(`.${suffix}`);
  }

  return normalizedHost === normalizedPattern;
}

function parseUrl(urlValue) {
  if (!urlValue) {
    return null;
  }

  try {
    const parsedUrl = new URL(urlValue);
    return {
      href: parsedUrl.toString(),
      protocol: parsedUrl.protocol.toLowerCase(),
      host: normalizeHost(parsedUrl.hostname),
      pathname: parsedUrl.pathname,
      search: parsedUrl.search
    };
  } catch (_) {
    return null;
  }
}

function resolvePolicyFiles(policyDir) {
  const baseDir = path.resolve(policyDir || DEFAULT_POLICY_DIR);
  return {
    policyDir: baseDir,
    trustedSourcesPath: path.join(baseDir, 'trusted-sources.json'),
    blockedPatternsPath: path.join(baseDir, 'blocked-patterns.json')
  };
}

function loadJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function loadPolicyFiles(options = {}) {
  const paths = resolvePolicyFiles(options.policyDir);

  if (!options.refresh && cachedPolicies && cachedPolicyDir === paths.policyDir) {
    return cachedPolicies;
  }

  const policyFiles = {
    policyDir: paths.policyDir,
    trustedSources: loadJson(paths.trustedSourcesPath),
    blockedPatterns: loadJson(paths.blockedPatternsPath)
  };

  if (!options.refresh) {
    cachedPolicies = policyFiles;
    cachedPolicyDir = paths.policyDir;
  }

  return policyFiles;
}

function findPatternMatch(host, patterns) {
  return (patterns || []).find((pattern) => hostMatchesPattern(host, pattern)) || null;
}

function buildRule(code, severity, effect, points, message, details) {
  return {
    code,
    severity,
    effect,
    points,
    message,
    details: details || null
  };
}

function classifyKnownHost(host, policies, options = {}) {
  const blockedPattern = findPatternMatch(host, [
    ...(policies.trustedSources.blockedAtIntake?.hostPatterns || []),
    ...(policies.blockedPatterns.blockedHostPatterns || [])
  ]);

  if (blockedPattern) {
    return {
      decision: 'block',
      category: 'blocked_host',
      matchedPattern: blockedPattern,
      matchedEntry: null,
      triggeredRules: [
        buildRule(
          'blocked_host_pattern',
          'critical',
          'block',
          40,
          `Host '${host}' matches blocked pattern '${blockedPattern}'.`,
          { host, matchedPattern: blockedPattern }
        )
      ]
    };
  }

  const companyCareerMatch = findPatternMatch(
    host,
    policies.trustedSources.companyCareerSites?.hosts || []
  );
  if (companyCareerMatch) {
    return {
      decision: 'allow',
      category: 'company_career_site',
      matchedPattern: companyCareerMatch,
      matchedEntry: { name: 'Allowlisted company career site' },
      triggeredRules: [
        buildRule(
          'allowlisted_company_career_site',
          'info',
          'trust',
          -20,
          `Host '${host}' is explicitly allowlisted as a company career site.`,
          { host, matchedPattern: companyCareerMatch }
        )
      ]
    };
  }

  const atsMatch = (policies.trustedSources.approvedAtsProviders || []).find((entry) =>
    (entry.hostPatterns || []).some((pattern) => hostMatchesPattern(host, pattern))
  );
  if (atsMatch) {
    const employerVerified = Boolean(options.employerVerified);
    const requiresEmployerVerification = Boolean(atsMatch.requiresEmployerVerification);
    const atsDecision = !requiresEmployerVerification || employerVerified ? 'allow' : 'review';
    return {
      decision: atsDecision,
      category: 'approved_ats',
      matchedPattern: findPatternMatch(host, atsMatch.hostPatterns),
      matchedEntry: atsMatch,
      triggeredRules: [
        atsDecision === 'allow'
          ? buildRule(
              'approved_ats_verified',
              'info',
              'trust',
              -10,
              `Host '${host}' matches approved ATS provider '${atsMatch.name}' with verified employer context.`,
              { host, provider: atsMatch.name }
            )
          : buildRule(
              'approved_ats_requires_employer_verification',
              'medium',
              'review',
              10,
              `Host '${host}' matches approved ATS provider '${atsMatch.name}', but employer verification is still required.`,
              { host, provider: atsMatch.name }
            )
      ]
    };
  }

  const reviewBoardMatch = (policies.trustedSources.reviewOnlyBoards || []).find((entry) =>
    (entry.hostPatterns || []).some((pattern) => hostMatchesPattern(host, pattern))
  );
  if (reviewBoardMatch) {
    return {
      decision: 'review',
      category: 'review_board',
      matchedPattern: findPatternMatch(host, reviewBoardMatch.hostPatterns),
      matchedEntry: reviewBoardMatch,
      triggeredRules: [
        buildRule(
          'review_only_board',
          'low',
          'review',
          10,
          `Host '${host}' is a review-only discovery board and does not override final trust checks.`,
          { host, board: reviewBoardMatch.name }
        )
      ]
    };
  }

  return {
    decision: policies.trustedSources.defaultDecision || 'review',
    category: 'unknown',
    matchedPattern: null,
    matchedEntry: null,
    triggeredRules: [
      buildRule(
        'unknown_source_host',
        'low',
        'review',
        10,
        `Host '${host}' is not yet classified by source policy.`,
        { host }
      )
    ]
  };
}

function resolveJobSource(job, options = {}) {
  const policies = loadPolicyFiles(options);
  const source = parseUrl(job.sourceUrl);
  const final = parseUrl(job.finalUrl || job.sourceUrl);
  const triggeredRules = [];

  if (!source) {
    return {
      decision: 'block',
      source: null,
      final: null,
      sourceClassification: null,
      finalClassification: null,
      sourceCategory: 'invalid_source_url',
      requiresEmployerVerification: false,
      requiresFinalApplyVerification: true,
      triggeredRules: [
        buildRule(
          'invalid_source_url',
          'critical',
          'block',
          40,
          'The job source URL is missing or invalid.',
          { sourceUrl: job.sourceUrl || null }
        )
      ]
    };
  }

  if (job.finalUrl && !final) {
    return {
      decision: 'block',
      source,
      final: null,
      sourceClassification: classifyKnownHost(source.host, policies, options),
      finalClassification: null,
      sourceCategory: 'invalid_final_url',
      requiresEmployerVerification: false,
      requiresFinalApplyVerification: true,
      triggeredRules: [
        buildRule(
          'invalid_final_url',
          'critical',
          'block',
          40,
          'The final job URL is invalid.',
          { finalUrl: job.finalUrl }
        )
      ]
    };
  }

  const sourceClassification = classifyKnownHost(source.host, policies, options);
  const finalClassification = classifyKnownHost(final.host, policies, options);
  triggeredRules.push(...sourceClassification.triggeredRules);

  if (final.host !== source.host) {
    triggeredRules.push(...finalClassification.triggeredRules);
  }

  if (
    sourceClassification.category === 'review_board' &&
    final.host !== source.host &&
    finalClassification.category === 'unknown'
  ) {
    triggeredRules.push(
      buildRule(
        'review_board_unknown_final_destination',
        'medium',
        'review',
        20,
        `The job originates from a review-only board and resolves to an unclassified final host '${final.host}'.`,
        { sourceHost: source.host, finalHost: final.host }
      )
    );
  }

  let decision = 'allow';
  if (triggeredRules.some((rule) => rule.effect === 'block')) {
    decision = 'block';
  } else if (triggeredRules.some((rule) => rule.effect === 'review')) {
    decision = 'review';
  }

  const chosenClassification =
    finalClassification.category !== 'unknown' ? finalClassification : sourceClassification;

  return {
    decision,
    source,
    final,
    sourceClassification,
    finalClassification,
    sourceCategory: chosenClassification.category,
    requiresEmployerVerification:
      chosenClassification.category === 'approved_ats' &&
      Boolean(chosenClassification.matchedEntry?.requiresEmployerVerification) &&
      !Boolean(options.employerVerified),
    requiresFinalApplyVerification:
      sourceClassification.category === 'review_board' ||
      Boolean(sourceClassification.matchedEntry?.requiresFinalApplyVerification),
    triggeredRules
  };
}

module.exports = {
  DEFAULT_POLICY_DIR,
  normalizeHost,
  hostMatchesPattern,
  parseUrl,
  loadPolicyFiles,
  resolveJobSource
};