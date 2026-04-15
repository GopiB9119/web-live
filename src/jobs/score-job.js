function cleanString(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function lowerText(value) {
  return cleanString(value).toLowerCase();
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function splitCompositeSkill(skill) {
  const normalized = cleanString(skill);
  if (!normalized) {
    return [];
  }

  const aliases = [normalized];
  const ampersandParts = normalized.split('&').map(cleanString).filter(Boolean);
  if (ampersandParts.length > 1) {
    aliases.push(...ampersandParts);
  }

  const parentheticalMatch = normalized.match(/^(.+?)\s*\((.+)\)$/);
  if (parentheticalMatch) {
    aliases.push(cleanString(parentheticalMatch[1]));
    aliases.push(cleanString(parentheticalMatch[2]));
  }

  return aliases;
}

function flattenProfileSkills(profile) {
  return Object.values(profile.skills || {})
    .flatMap((values) => values || [])
    .flatMap((value) => splitCompositeSkill(value))
    .filter(Boolean);
}

function unique(values) {
  return [...new Set(values)];
}

function hasPhrase(text, phrase) {
  const haystack = lowerText(text);
  const needle = lowerText(phrase);
  if (!haystack || !needle) {
    return false;
  }

  const regexPattern = `\\b${escapeRegExp(needle).replace(/\\ /g, '\\s+')}\\b`;
  return new RegExp(regexPattern, 'i').test(haystack);
}

function scoreSkillOverlap(jobText, skills) {
  const matchedSkills = unique(skills.filter((skill) => hasPhrase(jobText, skill)));
  const score = Math.min(40, matchedSkills.length * 8);

  return {
    matchedSkills,
    score
  };
}

function scoreRoleAlignment(jobTitle, profile) {
  const title = lowerText(jobTitle);
  const experienceTitles = (profile.experience || []).map((entry) => lowerText(entry.title));

  let score = 0;
  const reasons = [];

  if (experienceTitles.some((entry) => entry.includes('software engineer')) && title.includes('software engineer')) {
    score = 25;
    reasons.push('Direct software engineer title alignment.');
  } else if (
    experienceTitles.some((entry) => entry.includes('software developer')) &&
    (title.includes('software developer') || title.includes('developer'))
  ) {
    score = 22;
    reasons.push('Developer title alignment.');
  } else if (
    title.includes('full stack') ||
    title.includes('backend') ||
    title.includes('frontend') ||
    title.includes('mobile')
  ) {
    score = 18;
    reasons.push('Job title aligns with technologies present in the resume.');
  } else {
    score = 8;
    reasons.push('Role alignment is weak or generic.');
  }

  return { score, reasons };
}

function scoreSeniority(jobTitle, experienceYearsClaimed) {
  const title = lowerText(jobTitle);
  const years = Number(experienceYearsClaimed || 0);

  if (/principal|staff|architect|director|head of/i.test(title)) {
    return { score: 0, reason: 'Job title implies a level beyond the resume seniority claim.' };
  }

  if (/senior|lead|manager/i.test(title)) {
    return {
      score: years >= 4 ? 10 : 4,
      reason: years >= 4 ? 'Resume may support a senior role.' : 'Seniority looks high relative to the resume claim.'
    };
  }

  if (/junior|associate|entry/i.test(title)) {
    return { score: 12, reason: 'Job title fits an early-career profile.' };
  }

  return { score: 15, reason: 'Job title looks compatible with the resume seniority claim.' };
}

function scoreDomainRelevance(jobText, profile) {
  const experienceText = (profile.experience || [])
    .flatMap((entry) => [entry.overview, ...(entry.highlights || [])])
    .filter(Boolean)
    .join(' ');
  const domainKeywords = [
    'ai',
    'mobile',
    'react',
    'angular',
    'spring boot',
    'python',
    'flutter',
    'kotlin',
    'azure',
    'firebase',
    'full-stack'
  ];
  const matchedKeywords = unique(
    domainKeywords.filter(
      (keyword) => hasPhrase(jobText, keyword) && hasPhrase(experienceText, keyword)
    )
  );

  return {
    matchedKeywords,
    score: Math.min(20, matchedKeywords.length * 4)
  };
}

function buildExplanation(parts) {
  return parts.filter(Boolean).join(' ');
}

function scoreJobAgainstProfile(job, profileRecord) {
  const profile = profileRecord.raw_profile_json || profileRecord;
  const jobText = [job.title, job.descriptionText, job.companyName, job.locationText]
    .filter(Boolean)
    .join(' ');
  const skills = flattenProfileSkills(profile);
  const skillOverlap = scoreSkillOverlap(jobText, skills);
  const roleAlignment = scoreRoleAlignment(job.title, profile);
  const seniority = scoreSeniority(job.title, profile.profile?.experience_years_claimed || profile.experience_years_claimed);
  const domainRelevance = scoreDomainRelevance(jobText, profile);
  const overallScore = Math.min(
    100,
    skillOverlap.score + roleAlignment.score + seniority.score + domainRelevance.score
  );
  const explanationText = buildExplanation([
    skillOverlap.matchedSkills.length
      ? `Matched skills: ${skillOverlap.matchedSkills.join(', ')}.`
      : 'No direct skill keywords from the resume were found in the job text.',
    roleAlignment.reasons.join(' '),
    seniority.reason,
    domainRelevance.matchedKeywords.length
      ? `Domain overlap: ${domainRelevance.matchedKeywords.join(', ')}.`
      : 'Domain overlap is limited based on current job text.'
  ]);

  return {
    candidateProfileId: profileRecord.id,
    overallScore,
    skillOverlapScore: skillOverlap.score,
    roleAlignmentScore: roleAlignment.score,
    seniorityScore: seniority.score,
    domainRelevanceScore: domainRelevance.score,
    explanationText,
    matchedSkills: skillOverlap.matchedSkills,
    matchedDomainKeywords: domainRelevance.matchedKeywords,
    computedAt: new Date().toISOString()
  };
}

module.exports = {
  scoreJobAgainstProfile
};