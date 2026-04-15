function toJson(value) {
  return JSON.stringify(value ?? null);
}

function nowIso() {
  return new Date().toISOString();
}

function saveExtractedProfile(db, extractedProfile) {
  const timestamp = nowIso();
  const profile = extractedProfile.profile || {};
  const insertProfile = db.prepare(`
    INSERT INTO candidate_profile (
      resume_file_path,
      full_name,
      location,
      email,
      phone,
      summary,
      experience_years_claimed,
      raw_profile_json,
      created_at,
      updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const result = insertProfile.run(
    extractedProfile.resume_file_path,
    profile.full_name || null,
    profile.location || null,
    profile.email || null,
    profile.phone || null,
    profile.summary || null,
    profile.experience_years_claimed || null,
    toJson(extractedProfile),
    timestamp,
    timestamp
  );

  const profileId = Number(result.lastInsertRowid);
  const insertSkill = db.prepare(`
    INSERT INTO candidate_skill (candidate_profile_id, category, skill_name, source_text)
    VALUES (?, ?, ?, ?)
  `);
  const insertEducation = db.prepare(`
    INSERT INTO candidate_education (
      candidate_profile_id,
      degree,
      institution,
      location,
      graduation_year,
      source_json
    ) VALUES (?, ?, ?, ?, ?, ?)
  `);
  const insertExperience = db.prepare(`
    INSERT INTO candidate_experience (
      candidate_profile_id,
      title,
      company,
      date_range,
      overview,
      highlights_json,
      source_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const skillEntries = Object.entries(extractedProfile.skills || {});
  for (const [category, values] of skillEntries) {
    for (const skillName of values || []) {
      insertSkill.run(
        profileId,
        category,
        skillName,
        extractedProfile.source_provenance?.skills?.[category] || null
      );
    }
  }

  for (const educationEntry of extractedProfile.education || []) {
    insertEducation.run(
      profileId,
      educationEntry.degree || null,
      educationEntry.institution || null,
      educationEntry.location || null,
      educationEntry.year || null,
      toJson(educationEntry)
    );
  }

  for (const experienceEntry of extractedProfile.experience || []) {
    insertExperience.run(
      profileId,
      experienceEntry.title || null,
      experienceEntry.company || null,
      experienceEntry.date_range || null,
      experienceEntry.overview || null,
      toJson(experienceEntry.highlights || []),
      toJson(experienceEntry.provenance || null)
    );
  }

  return getProfileById(db, profileId);
}

function mapProfileRow(row) {
  if (!row) {
    return null;
  }

  return {
    id: row.id,
    resume_file_path: row.resume_file_path,
    profile: {
      full_name: row.full_name,
      location: row.location,
      email: row.email,
      phone: row.phone,
      summary: row.summary,
      experience_years_claimed: row.experience_years_claimed
    },
    created_at: row.created_at,
    updated_at: row.updated_at,
    raw_profile_json: JSON.parse(row.raw_profile_json)
  };
}

function getProfileById(db, profileId) {
  const profileRow = db.prepare('SELECT * FROM candidate_profile WHERE id = ?').get(profileId);
  const profile = mapProfileRow(profileRow);

  if (!profile) {
    return null;
  }

  const skillRows = db
    .prepare('SELECT category, skill_name, source_text FROM candidate_skill WHERE candidate_profile_id = ? ORDER BY id')
    .all(profileId);
  const educationRows = db
    .prepare('SELECT degree, institution, location, graduation_year, source_json FROM candidate_education WHERE candidate_profile_id = ? ORDER BY id')
    .all(profileId);
  const experienceRows = db
    .prepare('SELECT title, company, date_range, overview, highlights_json, source_json FROM candidate_experience WHERE candidate_profile_id = ? ORDER BY id')
    .all(profileId);

  profile.skills = skillRows.reduce((accumulator, row) => {
    if (!accumulator[row.category]) {
      accumulator[row.category] = [];
    }

    accumulator[row.category].push(row.skill_name);
    return accumulator;
  }, {});
  profile.education = educationRows.map((row) => ({
    degree: row.degree,
    institution: row.institution,
    location: row.location,
    year: row.graduation_year,
    source_json: row.source_json ? JSON.parse(row.source_json) : null
  }));
  profile.experience = experienceRows.map((row) => ({
    title: row.title,
    company: row.company,
    date_range: row.date_range,
    overview: row.overview,
    highlights: row.highlights_json ? JSON.parse(row.highlights_json) : [],
    source_json: row.source_json ? JSON.parse(row.source_json) : null
  }));

  return profile;
}

function getLatestProfile(db) {
  const row = db.prepare('SELECT id FROM candidate_profile ORDER BY id DESC LIMIT 1').get();
  return row ? getProfileById(db, row.id) : null;
}

module.exports = {
  saveExtractedProfile,
  getProfileById,
  getLatestProfile
};