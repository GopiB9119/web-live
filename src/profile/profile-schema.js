const CATEGORY_DEFINITIONS = [
  { label: 'Language & Frameworks', key: 'languages_frameworks' },
  { label: 'Cloud & APIs', key: 'cloud_apis' },
  { label: 'Core Concepts', key: 'core_concepts' },
  { label: 'Collaboration & Leadership', key: 'collaboration_leadership' },
  { label: 'Tools', key: 'tools' }
];

function cleanLine(value) {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeResumeText(rawText) {
  return String(rawText || '')
    .replace(/\r/g, '')
    .replace(/\u0000/g, '')
    .replace(/[•●▪◦]/g, '-')
    .replace(/[–—]/g, '-')
    .replace(/�/g, '-')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function splitLines(text) {
  return normalizeResumeText(text)
    .split('\n')
    .map(cleanLine)
    .filter(Boolean);
}

function findHeadingIndex(lines, heading) {
  const needle = cleanLine(heading).toUpperCase();
  return lines.findIndex((line) => cleanLine(line).toUpperCase() === needle);
}

function sectionLines(lines, startHeading, endHeadings) {
  const startIndex = findHeadingIndex(lines, startHeading);
  if (startIndex === -1) {
    return [];
  }

  let endIndex = lines.length;
  for (let index = startIndex + 1; index < lines.length; index += 1) {
    const upperLine = cleanLine(lines[index]).toUpperCase();
    if (endHeadings.some((heading) => upperLine === cleanLine(heading).toUpperCase())) {
      endIndex = index;
      break;
    }
  }

  return lines.slice(startIndex + 1, endIndex);
}

function extractHeader(lines) {
  const headingIndex = findHeadingIndex(lines, 'PROFESSIONAL PROFILE');
  const headerLines = headingIndex === -1 ? lines.slice(0, 5) : lines.slice(0, headingIndex);
  const fullName = headerLines[0] || null;
  const emailMatch = headerLines.join(' ').match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  const phoneLine = headerLines.find((line) => /mobile|phone/i.test(line)) || '';
  const phoneMatch = phoneLine.match(/\+?\d[\d\s-]{7,}\d/);
  const location =
    headerLines.find((line) => line !== fullName && !/mobile|phone|@/i.test(line)) || null;

  return {
    full_name: fullName,
    location,
    email: emailMatch ? emailMatch[0] : null,
    phone: phoneMatch ? cleanLine(phoneMatch[0]) : null,
    provenance: {
      full_name: fullName,
      location,
      email: emailMatch ? emailMatch[0] : null,
      phone: phoneMatch ? cleanLine(phoneMatch[0]) : null
    }
  };
}

function extractSummary(lines) {
  const summaryLines = sectionLines(lines, 'PROFESSIONAL PROFILE', ['TECHNICAL SKILLS']);
  const summaryText = cleanLine(summaryLines.join(' ')) || null;
  const yearsMatch = summaryText ? summaryText.match(/(\d+)\s+years? of experience/i) : null;

  return {
    summary: summaryText,
    experience_years_claimed: yearsMatch ? Number(yearsMatch[1]) : null,
    provenance: summaryText
  };
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseList(value) {
  return String(value || '')
    .split(',')
    .map(cleanLine)
    .filter(Boolean);
}

function extractSkills(lines) {
  const text = sectionLines(lines, 'TECHNICAL SKILLS', ['EDUCATION']).join('\n');
  const skills = {};
  const provenance = {};

  for (let index = 0; index < CATEGORY_DEFINITIONS.length; index += 1) {
    const current = CATEGORY_DEFINITIONS[index];
    const next = CATEGORY_DEFINITIONS[index + 1];
    const pattern = next
      ? new RegExp(
          `${escapeRegExp(current.label)}:\\s*([\\s\\S]*?)(?=${escapeRegExp(next.label)}:)`,
          'i'
        )
      : new RegExp(`${escapeRegExp(current.label)}:\\s*([\\s\\S]*)$`, 'i');
    const match = text.match(pattern);
    const rawValue = match ? cleanLine(match[1].replace(/\n/g, ' ')) : '';
    skills[current.key] = parseList(rawValue);
    provenance[current.key] = rawValue || null;
  }

  return { skills, provenance };
}

function extractEducation(lines) {
  const educationLines = sectionLines(lines, 'EDUCATION', []);
  const firstExperienceIndex = educationLines.findIndex(isExperienceHeader);
  const scopedLines =
    firstExperienceIndex === -1 ? educationLines : educationLines.slice(0, firstExperienceIndex);
  const degree = scopedLines.find((line) => /b\.tech/i.test(line)) || null;
  const institutionLine =
    scopedLines.find((line) => /institute|university|college/i.test(line)) || null;
  const yearMatch = scopedLines.join(' ').match(/\b(20\d{2})\b/);
  const location = institutionLine
    ? cleanLine(institutionLine.split('-')[0].split(',').slice(-2).join(', '))
    : null;

  return {
    education: degree
      ? [
          {
            degree,
            institution: institutionLine
              ? cleanLine(institutionLine.split(',')[0])
              : null,
            location,
            year: yearMatch ? yearMatch[1] : null
          }
        ]
      : [],
    provenance: scopedLines
  };
}

function isExperienceHeader(line) {
  return /\[[^\]]+\]/.test(line) && /\s-\s/.test(line);
}

function isPageMarker(line) {
  return /^-+\s*\d+\s+of\s+\d+\s*-+$/i.test(cleanLine(line));
}

function mergeWrappedText(base, fragment) {
  const left = cleanLine(base);
  const right = cleanLine(fragment);

  if (!left) return right;
  if (!right) return left;

  if (left.endsWith('-') && /^[a-z]/.test(right)) {
    return `${left.slice(0, -1)}-${right}`;
  }

  return `${left} ${right}`.replace(/\s+/g, ' ').trim();
}

function parseExperienceHeader(line) {
  const match = line.match(/^(.*?)\s-\s(.*?)\s\[([^\]]+)\](.*)$/);
  if (!match) {
    return null;
  }

  return {
    title: cleanLine(match[1]),
    company: cleanLine(match[2]),
    date_range: cleanLine(match[3]),
    trailing_label: cleanLine(match[4].replace(/:+$/, '')) || null
  };
}

function extractExperience(lines) {
  const educationIndex = findHeadingIndex(lines, 'EDUCATION');
  const scopedLines = educationIndex === -1 ? lines : lines.slice(educationIndex + 1);
  const experience = [];
  let current = null;

  for (const line of scopedLines) {
    if (isExperienceHeader(line)) {
      if (current) {
        experience.push(current);
      }

      const header = parseExperienceHeader(line);
      if (!header) {
        current = null;
        continue;
      }

      current = {
        title: header.title,
        company: header.company,
        date_range: header.date_range,
        overview: null,
        highlights: [],
        provenance: {
          header: line,
          lines: [line]
        }
      };

      continue;
    }

    if (!current) {
      continue;
    }

    if (isPageMarker(line)) {
      continue;
    }

    if (/responsibilities|achievements/i.test(line) && /:$/i.test(line)) {
      continue;
    }

    if (line.startsWith('-')) {
      const bullet = cleanLine(line.replace(/^-+\s*/, ''));
      current.highlights.push(bullet);
      current.provenance.lines.push(`- ${bullet}`);
      continue;
    }

    if (current.highlights.length > 0) {
      const lastHighlightIndex = current.highlights.length - 1;
      current.highlights[lastHighlightIndex] = mergeWrappedText(current.highlights[lastHighlightIndex], line);
      const lastProvenanceIndex = current.provenance.lines.length - 1;
      current.provenance.lines[lastProvenanceIndex] = mergeWrappedText(
        current.provenance.lines[lastProvenanceIndex],
        line
      );
      continue;
    }

    if (!current.overview) {
      current.overview = line;
      current.provenance.lines.push(line);
      continue;
    }

    current.overview = mergeWrappedText(current.overview, line);
    current.provenance.lines[current.provenance.lines.length - 1] = mergeWrappedText(
      current.provenance.lines[current.provenance.lines.length - 1],
      line
    );
  }

  if (current) {
    experience.push(current);
  }

  return experience;
}

function buildProfile(rawText, resumeFilePath) {
  const normalizedText = normalizeResumeText(rawText);
  const lines = splitLines(normalizedText);
  const header = extractHeader(lines);
  const summary = extractSummary(lines);
  const skills = extractSkills(lines);
  const education = extractEducation(lines);
  const experience = extractExperience(lines);

  return {
    parser_version: '1.0.0',
    resume_file_path: resumeFilePath,
    profile: {
      full_name: header.full_name,
      location: header.location,
      email: header.email,
      phone: header.phone,
      summary: summary.summary,
      experience_years_claimed: summary.experience_years_claimed
    },
    skills: skills.skills,
    education: education.education,
    experience,
    source_provenance: {
      profile: {
        full_name: header.provenance.full_name,
        location: header.provenance.location,
        email: header.provenance.email,
        phone: header.provenance.phone,
        summary: summary.provenance
      },
      skills: skills.provenance,
      education: education.provenance,
      experience: experience.map((entry) => entry.provenance)
    }
  };
}

module.exports = {
  buildProfile,
  normalizeResumeText,
  splitLines,
  extractHeader,
  extractSummary,
  extractSkills,
  extractEducation,
  extractExperience,
  isExperienceHeader
};