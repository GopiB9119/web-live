function cleanString(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function firstDefined(values) {
  return values.find((value) => value !== undefined && value !== null && `${value}`.trim() !== '');
}

function toArray(value) {
  if (!value) {
    return [];
  }

  if (Array.isArray(value)) {
    return value.map(cleanString).filter(Boolean);
  }

  return String(value)
    .split(',')
    .map(cleanString)
    .filter(Boolean);
}

function adaptManualJobInput(rawInput) {
  const sourceUrl = cleanString(
    firstDefined([rawInput.sourceUrl, rawInput.source_url, rawInput.url, rawInput.jobUrl])
  );
  const finalUrl = cleanString(firstDefined([rawInput.finalUrl, rawInput.final_url, rawInput.applyUrl]));

  return {
    externalJobId: cleanString(firstDefined([rawInput.externalJobId, rawInput.external_job_id, rawInput.id])) || null,
    sourceUrl,
    finalUrl: finalUrl || sourceUrl,
    title: cleanString(firstDefined([rawInput.title, rawInput.jobTitle, rawInput.job_title])),
    companyName: cleanString(firstDefined([rawInput.companyName, rawInput.company, rawInput.company_name])),
    locationText: cleanString(firstDefined([rawInput.locationText, rawInput.location, rawInput.location_text])) || null,
    employmentType: cleanString(firstDefined([rawInput.employmentType, rawInput.employment_type, rawInput.type])) || null,
    descriptionText: cleanString(
      firstDefined([rawInput.descriptionText, rawInput.description, rawInput.jobDescription, rawInput.job_description])
    ),
    postedAtText: cleanString(firstDefined([rawInput.postedAtText, rawInput.posted_at_text, rawInput.postedAt])) || null,
    recruiterEmail: cleanString(firstDefined([rawInput.recruiterEmail, rawInput.recruiter_email])) || null,
    contactChannels: toArray(rawInput.contactChannels || rawInput.contact_channels),
    attachmentNames: toArray(rawInput.attachmentNames || rawInput.attachment_names),
    notes: cleanString(rawInput.notes) || null,
    employerVerified: Boolean(rawInput.employerVerified || rawInput.employer_verified),
    rawInput
  };
}

module.exports = {
  adaptManualJobInput
};