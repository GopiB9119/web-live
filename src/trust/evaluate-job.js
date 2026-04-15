const { loadPolicyFiles, normalizeHost, resolveJobSource } = require('../sources/source-registry');

const FREE_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'yahoo.com',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'proton.me',
  'protonmail.com'
]);

function toArray(value) {
  if (!value) {
    return [];
  }

  return Array.isArray(value) ? value.filter(Boolean) : [value];
}

function cleanText(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function lowerText(value) {
  return cleanText(value).toLowerCase();
}

function buildContactSignalText(normalizedJob, sourceAssessment) {
  const fragments = [
    normalizedJob.notes,
    normalizedJob.contactChannels.join(' '),
    normalizedJob.recruiterEmail
  ];

  // Official ATS pages often include anti-scam notices that mention channels like
  // WhatsApp or Telegram as warnings. Those references should not be treated as
  // recruiter contact instructions.
  if (sourceAssessment.sourceCategory !== 'approved_ats') {
    fragments.push(normalizedJob.descriptionText);
  }

  return fragments
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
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

function getEmailDomain(email) {
  const match = String(email || '').match(/@([^@\s]+)$/);
  return match ? normalizeHost(match[1]) : '';
}

function hasBlockedAttachment(attachmentNames, blockedExtensions) {
  for (const attachmentName of attachmentNames) {
    const lowerName = lowerText(attachmentName);
    for (const extension of blockedExtensions || []) {
      if (lowerName.endsWith(String(extension).toLowerCase())) {
        return extension;
      }
    }
  }

  return null;
}

function evaluateJobTrust(job, options = {}) {
  const policies = loadPolicyFiles(options);
  const sourceAssessment = resolveJobSource(job, options);
  const triggeredRules = [...sourceAssessment.triggeredRules];
  const normalizedJob = {
    sourceUrl: cleanText(job.sourceUrl),
    finalUrl: cleanText(job.finalUrl || job.sourceUrl),
    companyName: cleanText(job.companyName),
    title: cleanText(job.title),
    descriptionText: cleanText(job.descriptionText),
    recruiterEmail: cleanText(job.recruiterEmail),
    contactChannels: toArray(job.contactChannels).map(cleanText).filter(Boolean),
    attachmentNames: toArray(job.attachmentNames).map(cleanText).filter(Boolean),
    notes: cleanText(job.notes)
  };
  const combinedText = [
    normalizedJob.title,
    normalizedJob.companyName,
    normalizedJob.descriptionText,
    normalizedJob.notes,
    normalizedJob.contactChannels.join(' '),
    normalizedJob.recruiterEmail
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  const contactSignalText = buildContactSignalText(normalizedJob, sourceAssessment);

  const sourceProtocol = sourceAssessment.source?.protocol || '';
  const finalProtocol = sourceAssessment.final?.protocol || '';

  if (sourceProtocol && sourceProtocol !== 'https:') {
    triggeredRules.push(
      buildRule(
        'non_https_source_url',
        'critical',
        'block',
        40,
        `Source URL '${normalizedJob.sourceUrl}' is not using HTTPS.`,
        { sourceUrl: normalizedJob.sourceUrl }
      )
    );
  }

  if (finalProtocol && finalProtocol !== 'https:') {
    triggeredRules.push(
      buildRule(
        'non_https_final_url',
        'critical',
        'block',
        40,
        `Final URL '${normalizedJob.finalUrl}' is not using HTTPS.`,
        { finalUrl: normalizedJob.finalUrl }
      )
    );
  }

  for (const term of policies.blockedPatterns.criticalTerms || []) {
    if (combinedText.includes(String(term).toLowerCase())) {
      triggeredRules.push(
        buildRule(
          'critical_term_detected',
          'critical',
          'block',
          40,
          `Critical scam term detected: '${term}'.`,
          { term }
        )
      );
    }
  }

  for (const channel of policies.blockedPatterns.blockedContactChannels || []) {
    if (contactSignalText.includes(String(channel).toLowerCase())) {
      triggeredRules.push(
        buildRule(
          'blocked_contact_channel_detected',
          'critical',
          'block',
          40,
          `Blocked contact channel detected: '${channel}'.`,
          { channel }
        )
      );
    }
  }

  for (const channel of policies.blockedPatterns.reviewContactChannels || []) {
    if (contactSignalText.includes(String(channel).toLowerCase())) {
      triggeredRules.push(
        buildRule(
          'review_contact_channel_detected',
          'medium',
          'review',
          20,
          `Review-only contact channel detected: '${channel}'.`,
          { channel }
        )
      );
    }
  }

  const blockedAttachmentExtension = hasBlockedAttachment(
    normalizedJob.attachmentNames,
    policies.blockedPatterns.blockedAttachmentExtensions || []
  );
  if (blockedAttachmentExtension) {
    triggeredRules.push(
      buildRule(
        'blocked_attachment_extension',
        'critical',
        'block',
        40,
        `Blocked attachment extension detected: '${blockedAttachmentExtension}'.`,
        { extension: blockedAttachmentExtension }
      )
    );
  }

  if (!normalizedJob.companyName) {
    triggeredRules.push(
      buildRule(
        'missing_company_name',
        'medium',
        'review',
        20,
        'Company name is missing from the job record.',
        null
      )
    );
  }

  if (!normalizedJob.title) {
    triggeredRules.push(
      buildRule(
        'missing_job_title',
        'medium',
        'review',
        20,
        'Job title is missing from the job record.',
        null
      )
    );
  }

  if (!normalizedJob.descriptionText || normalizedJob.descriptionText.length < 120) {
    triggeredRules.push(
      buildRule(
        'job_description_too_short',
        'low',
        'review',
        10,
        'Job description is too short for confident evaluation.',
        { length: normalizedJob.descriptionText.length }
      )
    );
  }

  const recruiterEmailDomain = getEmailDomain(normalizedJob.recruiterEmail);
  if (recruiterEmailDomain && FREE_EMAIL_DOMAINS.has(recruiterEmailDomain)) {
    triggeredRules.push(
      buildRule(
        'free_email_recruiter_contact',
        'medium',
        'review',
        20,
        `Recruiter email uses a free email domain '${recruiterEmailDomain}'.`,
        { recruiterEmailDomain }
      )
    );
  }

  let riskScore = 0;
  let forcedDecision = null;
  let reviewRequired = false;

  for (const rule of triggeredRules) {
    riskScore += rule.points;
    if (rule.effect === 'block') {
      forcedDecision = 'block';
    }
    if (rule.effect === 'review') {
      reviewRequired = true;
    }
  }

  let decision = 'allow';
  if (forcedDecision === 'block' || riskScore >= 40) {
    decision = 'block';
  } else if (reviewRequired || riskScore > 0) {
    decision = 'review';
  }

  return {
    evaluatedAt: new Date().toISOString(),
    decision,
    riskScore,
    sourceAssessment,
    triggeredRules,
    job: normalizedJob
  };
}

module.exports = {
  evaluateJobTrust
};