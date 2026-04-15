const fs = require('fs');
const path = require('path');

const COVER_LETTER_DIRECTORY = path.join(process.cwd(), 'data', 'cover-letters');
const HONORIFICS = new Set(['mr', 'mr.', 'mrs', 'mrs.', 'ms', 'ms.', 'dr', 'dr.']);
const STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'at',
  'be',
  'build',
  'for',
  'from',
  'in',
  'of',
  'on',
  'or',
  'role',
  'team',
  'the',
  'to',
  'with'
]);

function cleanString(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function normalizeText(value) {
  return cleanString(value).toLowerCase();
}

function tokenize(value) {
  return normalizeText(value)
    .split(/[^a-z0-9+#.]+/)
    .map(cleanString)
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token));
}

function uniqueValues(values) {
  return [...new Set((values || []).map(cleanString).filter(Boolean))];
}

function formatList(values) {
  const filteredValues = uniqueValues(values);

  if (filteredValues.length === 0) {
    return '';
  }

  if (filteredValues.length === 1) {
    return filteredValues[0];
  }

  if (filteredValues.length === 2) {
    return `${filteredValues[0]} and ${filteredValues[1]}`;
  }

  return `${filteredValues.slice(0, -1).join(', ')}, and ${filteredValues[filteredValues.length - 1]}`;
}

function toDisplayName(fullName) {
  const parts = cleanString(fullName)
    .split(/\s+/)
    .map((part) => cleanString(part))
    .filter(Boolean)
    .filter((part) => !HONORIFICS.has(part.toLowerCase()));

  const selectedParts = parts.length > 1 ? [parts[0], parts[parts.length - 1]] : parts;
  return selectedParts
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ')
    .trim();
}

function flattenSkills(profileRecord) {
  return ['languages_frameworks', 'cloud_apis']
    .flatMap((category) => profileRecord.skills?.[category] || [])
    .flatMap((values) => values || [])
    .map(cleanString)
    .filter(Boolean);
}

function scoreTokensAgainstText(tokens, haystack) {
  return uniqueValues(tokens).reduce((score, token) => {
    if (!haystack.includes(token)) {
      return score;
    }

    return score + (token.length >= 5 ? 3 : 2);
  }, 0);
}

function scoreSkill(skill, haystack) {
  const normalizedSkill = normalizeText(skill).replace(/[()]/g, ' ');
  const directMatchScore = haystack.includes(normalizedSkill) ? 8 : 0;
  return directMatchScore + scoreTokensAgainstText(tokenize(skill), haystack);
}

function isTechnicalTitle(title) {
  return /engineer|developer|software|backend|frontend|platform|full[- ]stack|mobile|android|flutter|architect/i.test(
    cleanString(title)
  );
}

function scoreExperience(entry, haystack) {
  const tokens = uniqueValues([
    ...tokenize(entry?.title),
    ...tokenize(entry?.overview),
    ...((entry?.highlights || []).flatMap((highlight) => tokenize(highlight)))
  ]);

  let score = scoreTokensAgainstText(tokens, haystack);
  if (isTechnicalTitle(entry?.title)) {
    score += 6;
  }

  if (/founding engineer|software engineer|developer/i.test(cleanString(entry?.title))) {
    score += 4;
  }

  if (/ceo|chief|co-founder|founder/i.test(cleanString(entry?.title)) && !/engineer|developer/i.test(cleanString(entry?.title))) {
    score -= 10;
  }

  return score;
}

function getExperiencePriority(entry) {
  const title = cleanString(entry?.title);

  if (/founding engineer|software engineer|developer/i.test(title)) {
    return 3;
  }

  if (isTechnicalTitle(title)) {
    return 2;
  }

  if (/ceo|chief|co-founder|founder/i.test(title)) {
    return 0;
  }

  return 1;
}

function buildJobHaystack(jobRecord) {
  return normalizeText(
    [jobRecord?.title, jobRecord?.company_name, jobRecord?.companyName, jobRecord?.description_text, jobRecord?.location_text]
      .filter(Boolean)
      .join(' ')
  );
}

function pickRelevantSkills(profileRecord, jobRecord, maxItems = 4) {
  const haystack = buildJobHaystack(jobRecord);
  const rankedSkills = flattenSkills(profileRecord)
    .map((skill) => ({
      skill,
      score: scoreSkill(skill, haystack)
    }))
    .sort((left, right) => right.score - left.score || left.skill.localeCompare(right.skill));

  const positiveMatches = rankedSkills.filter((entry) => entry.score > 0).slice(0, maxItems);
  if (positiveMatches.length > 0) {
    return positiveMatches.map((entry) => entry.skill);
  }

  return rankedSkills.slice(0, maxItems).map((entry) => entry.skill);
}

function pickRelevantExperiences(profileRecord, jobRecord, maxItems = 2) {
  const haystack = buildJobHaystack(jobRecord);
  const rankedExperiences = (profileRecord.experience || [])
    .filter((entry) => entry && (entry.title || entry.company))
    .map((entry) => ({
      entry,
      score: scoreExperience(entry, haystack)
    }))
    .sort(
      (left, right) =>
        getExperiencePriority(right.entry) - getExperiencePriority(left.entry) ||
        right.score - left.score ||
        cleanString(left.entry.title).localeCompare(cleanString(right.entry.title))
    );

  const positiveMatches = rankedExperiences.filter((item) => item.score > 0).slice(0, maxItems);
  if (positiveMatches.length > 0) {
    return positiveMatches.map((item) => item.entry);
  }

  const technicalFallback = rankedExperiences.filter((item) => isTechnicalTitle(item.entry.title)).slice(0, maxItems);
  if (technicalFallback.length > 0) {
    return technicalFallback.map((item) => item.entry);
  }

  return rankedExperiences.slice(0, maxItems).map((item) => item.entry);
}

function buildRoleFocus(jobRecord) {
  const text = buildJobHaystack(jobRecord);

  if (/backend|api|java|spring|distributed|streaming|platform|infrastructure|iam|security|cryptography/.test(text)) {
    return 'backend and platform systems';
  }

  if (/full[- ]stack|frontend|react|angular|client|product|ui/.test(text)) {
    return 'full-stack product features';
  }

  if (/mobile|android|flutter|ios/.test(text)) {
    return 'mobile and cross-platform applications';
  }

  return 'scalable software products';
}

function lowercaseFirstCharacter(value) {
  const text = cleanString(value);
  if (!text) {
    return '';
  }

  return text.charAt(0).toLowerCase() + text.slice(1);
}

function buildExperienceSentence(entry) {
  const company = cleanString(entry?.company);
  const firstHighlight = cleanString((entry?.highlights || [])[0]);

  if (!company || !firstHighlight) {
    return '';
  }

  const normalizedHighlight = firstHighlight.replace(/[.\s]+$/, '');
  const loweredHighlight = lowercaseFirstCharacter(normalizedHighlight);
  const firstWord = loweredHighlight.split(/\s+/)[0] || '';
  const body = /ing$/.test(firstWord)
    ? `I have been ${loweredHighlight}`
    : `I ${loweredHighlight}`;

  return `At ${company}, ${body}.`;
}

function sanitizeFileSegment(value) {
  return normalizeText(value).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'cover-letter';
}

function buildCoverLetterText(jobRecord, profileRecord) {
  const companyName = cleanString(jobRecord?.company_name || jobRecord?.companyName || 'the company');
  const roleTitle = cleanString(jobRecord?.title || 'the role');
  const location = cleanString(profileRecord?.profile?.location || 'Hyderabad, India');
  const applicantName = toDisplayName(profileRecord?.profile?.full_name || '') || 'Vamsi Banoth';
  const experienceYears = Number(profileRecord?.profile?.experience_years_claimed);
  const experienceText = Number.isFinite(experienceYears) && experienceYears > 0
    ? ` with ${experienceYears}+ years of hands-on experience`
    : '';
  const relevantSkills = pickRelevantSkills(profileRecord, jobRecord, 4);
  const roleFocus = buildRoleFocus(jobRecord);
  const relevantExperiences = pickRelevantExperiences(profileRecord, jobRecord, 2);
  const experienceParagraph = relevantExperiences
    .map((entry) => buildExperienceSentence(entry))
    .filter(Boolean)
    .join(' ');
  const skillsText = formatList(relevantSkills);

  return [
    'Dear Hiring Team,',
    '',
    `I am applying for the ${roleTitle} role at ${companyName}. I am a software engineer based in ${location}${experienceText}, with experience building ${roleFocus}.`,
    '',
    `${experienceParagraph} My core stack includes ${skillsText}.`,
    '',
    `The ${roleTitle} opportunity at ${companyName} is a strong match for my background in shipping practical product work, building reliable APIs, and collaborating closely with engineering teams to deliver maintainable software.`,
    '',
    'Thank you for your consideration.',
    '',
    applicantName
  ]
    .map((line) => cleanString(line) || '')
    .join('\n');
}

function buildCoverLetterFilePath(jobRecord) {
  const fileName = [
    jobRecord?.id ? `job-${jobRecord.id}` : null,
    sanitizeFileSegment(jobRecord?.company_name || jobRecord?.companyName || ''),
    sanitizeFileSegment(jobRecord?.title || '')
  ]
    .filter(Boolean)
    .join('-')
    .slice(0, 120);

  return path.join(COVER_LETTER_DIRECTORY, `${fileName || 'cover-letter'}.txt`);
}

function ensureCoverLetterFile(jobRecord, coverLetterText) {
  const filePath = buildCoverLetterFilePath(jobRecord);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${coverLetterText}\n`, 'utf8');
  return filePath;
}

function buildCoverLetterAnswer(fieldSpec, profileRecord, jobRecord) {
  if (!jobRecord) {
    return null;
  }

  const coverLetterText = buildCoverLetterText(jobRecord, profileRecord);
  const normalizedType = cleanString(fieldSpec?.type || 'text').toLowerCase();
  const value = normalizedType === 'file'
    ? ensureCoverLetterFile(jobRecord, coverLetterText)
    : coverLetterText;

  return {
    supported: true,
    fieldId: fieldSpec.fieldId,
    label: fieldSpec.label,
    type: fieldSpec.type,
    value,
    source: normalizedType === 'file' ? 'generated_cover_letter_file' : 'generated_cover_letter'
  };
}

module.exports = {
  buildCoverLetterAnswer,
  buildCoverLetterFilePath,
  buildCoverLetterText
};