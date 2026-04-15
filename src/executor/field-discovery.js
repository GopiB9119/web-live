const { normalizeFieldId } = require('../planner/answer-from-resume');

const FIELD_ALIASES = Object.freeze({
  full_name: ['full name', 'applicant name', 'legal name', 'name'],
  first_name: ['first name', 'given name', 'preferred first name', 'preferred name'],
  last_name: ['last name', 'family name', 'surname'],
  email: ['email', 'email address'],
  phone: ['phone', 'mobile', 'telephone', 'contact number'],
  location: ['location', 'current location', 'address'],
  city: ['city'],
  state: ['state', 'province', 'region'],
  country: ['country'],
  resume_file_path: ['resume', 'cv', 'curriculum vitae'],
  professional_summary: ['summary', 'about', 'bio', 'profile', 'introduction'],
  years_of_experience: ['years of experience', 'experience'],
  skills_summary: ['skills', 'skill set', 'tech stack', 'technology'],
  latest_company: [
    'current company',
    'most recent company',
    'recent employer',
    'most recently worked',
    'company',
    'employer'
  ],
  latest_role_title: ['current title', 'most recent title', 'job title', 'role title', 'designation'],
  education_institution: ['school', 'institution', 'college', 'university'],
  education_degree: ['degree', 'education degree'],
  linkedin_url: ['linkedin', 'linkedin profile'],
  github_url: ['github'],
  portfolio_url: ['portfolio', 'website', 'personal site'],
  notice_period: ['notice period', 'availability', 'available to start', 'joining availability'],
  expected_salary: ['expected salary', 'salary expectation', 'salary expectations', 'compensation expectation'],
  work_authorization: ['work authorization', 'authorized to work', 'right to work', 'employment authorization'],
  requires_sponsorship: ['requires sponsorship', 'require sponsorship', 'need sponsorship', 'visa sponsorship'],
  account_password: ['password', 'create password', 'account password'],
  account_password_confirmation: ['confirm password', 'password confirmation', 're-enter password'],
  cover_letter: ['cover letter', 'motivation letter']
});

function cleanString(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function lowerText(value) {
  return cleanString(value).toLowerCase();
}

function normalizeMatchText(value) {
  return lowerText(value).replace(/[_-]+/g, ' ');
}

function escapeRegExp(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsSemanticPhrase(text, phrase) {
  const normalizedText = normalizeMatchText(text);
  const normalizedPhrase = normalizeMatchText(phrase);

  if (!normalizedText || !normalizedPhrase) {
    return false;
  }

  return new RegExp(`(^|[^a-z0-9])${escapeRegExp(normalizedPhrase)}(?=$|[^a-z0-9])`).test(normalizedText);
}

function buildChoiceText(field) {
  return normalizeMatchText(
    [
      field.labelText,
      field.legendText,
      field.describedByText,
      field.ariaLabel,
      field.inputValue,
      field.valuePreview,
      field.placeholder,
      field.name,
      field.id
    ]
      .filter(Boolean)
      .join(' ')
  );
}

function enrichField(field) {
  const candidateText = [
    field.labelText,
    field.legendText,
    field.describedByText,
    field.ariaLabel,
    field.name,
    field.id,
    field.placeholder,
    field.autocomplete,
    field.title,
    field.type
  ]
    .filter(Boolean)
    .join(' ');

  return {
    ...field,
    candidateText,
    normalizedFieldId: inferNormalizedFieldId({
      ...field,
      candidateText
    })
  };
}

function inferNormalizedFieldId(field) {
  const candidateText = normalizeMatchText(field.candidateText);
  const directIdentifiers = [field.id, field.name]
    .map((value) => normalizeFieldId(value || ''))
    .filter(Boolean);

  for (const identifier of directIdentifiers) {
    if (FIELD_ALIASES[identifier]) {
      return identifier;
    }
  }

  if (field.type === 'file') {
    if (candidateText.includes('cover letter') || candidateText.includes('motivation letter')) {
      return 'cover_letter';
    }

    return 'resume_file_path';
  }

  if (field.type === 'email') {
    return 'email';
  }

  if (field.type === 'password') {
    if (candidateText.includes('confirm') || candidateText.includes('re enter') || candidateText.includes('repeat')) {
      return 'account_password_confirmation';
    }

    return 'account_password';
  }

  if (field.type === 'tel') {
    return 'phone';
  }

  if (field.type === 'url') {
    if (candidateText.includes('linkedin')) {
      return 'linkedin_url';
    }

    if (candidateText.includes('github')) {
      return 'github_url';
    }

    if (candidateText.includes('portfolio') || candidateText.includes('website')) {
      return 'portfolio_url';
    }
  }

  for (const [fieldId, aliases] of Object.entries(FIELD_ALIASES)) {
    if (aliases.some((alias) => containsSemanticPhrase(candidateText, alias))) {
      return fieldId;
    }
  }

  return normalizeFieldId(field.labelText || field.name || field.id || field.placeholder || '');
}

function scoreFieldMatch(field, targetFieldId, actionLabel, actionType, primaryFormIndex, expectedValue) {
  const candidateText = normalizeMatchText(field.candidateText);
  const normalizedActionLabel = normalizeMatchText(actionLabel);
  const normalizedExpectedValue = normalizeMatchText(expectedValue || '');
  let score = 0;
  let semanticScore = 0;
  const matchedAliases = [];
  const hasNormalizedFieldIdMatch = field.normalizedFieldId === targetFieldId;
  const hasActionLabelMatch = containsSemanticPhrase(candidateText, normalizedActionLabel);
  const hasExpectedValueMatch =
    Boolean(normalizedExpectedValue) &&
    ['radio', 'checkbox'].includes(field.type) &&
    buildChoiceText(field).includes(normalizedExpectedValue);

  if (hasNormalizedFieldIdMatch) {
    score += 100;
    semanticScore += 100;
  }

  for (const alias of FIELD_ALIASES[targetFieldId] || []) {
    if (containsSemanticPhrase(candidateText, alias)) {
      score += 25;
      semanticScore += 25;
      matchedAliases.push(alias);
    }
  }

  if (hasActionLabelMatch) {
    score += 20;
    semanticScore += 20;
  }

  if (hasExpectedValueMatch) {
    score += 45;
    semanticScore += 45;
  }

  if (targetFieldId === 'resume_file_path' && field.type === 'file') {
    score += 80;
    semanticScore += 80;
  }

  if (targetFieldId === 'email' && field.type === 'email') {
    score += 20;
    semanticScore += 20;
  }

  if (targetFieldId === 'phone' && field.type === 'tel') {
    score += 20;
    semanticScore += 20;
  }

  if (targetFieldId === 'professional_summary' && field.tagName === 'textarea') {
    score += 15;
    semanticScore += 15;
  }

  if (targetFieldId === 'cover_letter' && field.tagName === 'textarea') {
    score += 15;
    semanticScore += 15;
  }

  if (targetFieldId === 'cover_letter' && field.type === 'file') {
    score += 15;
    semanticScore += 15;
  }

  if (targetFieldId === 'years_of_experience' && ['number', 'text'].includes(field.type)) {
    score += 10;
    semanticScore += 10;
  }

  if (actionType === 'upload_resume' && field.type === 'file') {
    score += 30;
    semanticScore += 30;
  }

  if (field.visible) {
    score += 5;
  }

  if (!field.disabled) {
    score += 5;
  }

  if (primaryFormIndex !== null && field.formIndex === primaryFormIndex) {
    score += 5;
  }

  return {
    score,
    semanticScore,
    matchedAliases: [...new Set(matchedAliases)],
    hasNormalizedFieldIdMatch,
    hasActionLabelMatch,
    hasExpectedValueMatch
  };
}

function getPreferredFieldHints(targetFieldId, actionType) {
  const preferredTypes = [];
  const preferredTagNames = [];

  if (actionType === 'upload_resume' || targetFieldId === 'resume_file_path') {
    preferredTypes.push('file');
  }

  if (targetFieldId === 'email') {
    preferredTypes.push('email');
  }

  if (targetFieldId === 'phone') {
    preferredTypes.push('tel');
  }

  if (['linkedin_url', 'github_url', 'portfolio_url'].includes(targetFieldId)) {
    preferredTypes.push('url');
  }

  if (targetFieldId === 'professional_summary') {
    preferredTagNames.push('textarea');
  }

  if (targetFieldId === 'cover_letter') {
    preferredTypes.push('file');
    preferredTagNames.push('textarea');
  }

  if (targetFieldId === 'years_of_experience') {
    preferredTypes.push('number');
  }

  return {
    preferredTypes,
    preferredTagNames
  };
}

function buildFieldMatchExplanation(field, matchAnalysis, context) {
  const normalizedActionLabel = normalizeMatchText(context.actionLabel);
  const normalizedExpectedValue = normalizeMatchText(context.expectedValue);
  const aliases = FIELD_ALIASES[context.targetFieldId] || [];
  const { preferredTypes, preferredTagNames } = getPreferredFieldHints(context.targetFieldId, context.actionType);
  const matchedSignals = [];
  const whyNotMatched = [];

  if (matchAnalysis.hasNormalizedFieldIdMatch) {
    matchedSignals.push(`normalized as '${context.targetFieldId}'`);
  } else if (field.normalizedFieldId) {
    whyNotMatched.push(`normalized as '${field.normalizedFieldId}', not '${context.targetFieldId}'`);
  }

  if (matchAnalysis.matchedAliases.length > 0) {
    matchedSignals.push(`alias match: ${matchAnalysis.matchedAliases.join(', ')}`);
  } else if (aliases.length > 0) {
    whyNotMatched.push(`no ${context.targetFieldId.replace(/_/g, ' ')} keywords matched`);
  }

  if (matchAnalysis.hasActionLabelMatch) {
    matchedSignals.push(`label includes '${cleanString(context.actionLabel)}'`);
  } else if (normalizedActionLabel) {
    whyNotMatched.push(`field text does not include '${cleanString(context.actionLabel)}'`);
  }

  if (matchAnalysis.hasExpectedValueMatch) {
    matchedSignals.push(`choice matches '${cleanString(context.expectedValue)}'`);
  } else if (normalizedExpectedValue && ['radio', 'checkbox'].includes(field.type)) {
    whyNotMatched.push(`field choice does not match '${cleanString(context.expectedValue)}'`);
  }

  if (preferredTypes.length > 0) {
    if (preferredTypes.includes(field.type)) {
      matchedSignals.push(`preferred input type '${field.type}'`);
    } else {
      whyNotMatched.push(`input type is '${field.type}', not ${preferredTypes.join(' or ')}`);
    }
  }

  if (preferredTagNames.length > 0) {
    if (preferredTagNames.includes(field.tagName)) {
      matchedSignals.push(`preferred element '${field.tagName}'`);
    } else {
      whyNotMatched.push(`element is '${field.tagName}', not ${preferredTagNames.join(' or ')}`);
    }
  }

  if (!field.visible && field.type !== 'file') {
    whyNotMatched.push('field is not visible');
  }

  if (context.primaryFormIndex !== null && field.formIndex !== context.primaryFormIndex) {
    whyNotMatched.push('field is outside the primary form');
  }

  if (matchAnalysis.semanticScore === 0 && whyNotMatched.length === 0) {
    whyNotMatched.push('no semantic signals matched the requested field');
  }

  return {
    matchedSignals: matchedSignals.slice(0, 3),
    whyNotMatched: whyNotMatched.slice(0, 4)
  };
}

function summarizeFieldForDiagnostics(field, matchAnalysis, context) {
  const explanation = buildFieldMatchExplanation(field, matchAnalysis, context);

  return {
    score: matchAnalysis.score,
    semanticScore: matchAnalysis.semanticScore,
    normalizedFieldId: field.normalizedFieldId,
    labelText: field.labelText || field.legendText || field.ariaLabel || field.placeholder || field.name || field.id,
    tagName: field.tagName,
    type: field.type,
    selector: field.selector,
    name: field.name,
    id: field.id,
    visible: field.visible,
    required: field.required,
    disabled: field.disabled,
    valuePreview: field.valuePreview || '',
    matchedSignals: explanation.matchedSignals,
    whyNotMatched: explanation.whyNotMatched
  };
}

function buildFieldMatchSummary(topCandidate, diagnostics) {
  if (!topCandidate) {
    return `No executable page fields were available for '${diagnostics.targetFieldId}'.`;
  }

  const label = cleanString(topCandidate.labelText || topCandidate.selector || topCandidate.normalizedFieldId || 'candidate field');
  const primaryReason = topCandidate.whyNotMatched?.[0] || 'no semantic signals matched the requested field';
  return `Top candidate '${label}' was not selected because ${primaryReason}.`;
}

function listExecutableFields(discovery) {
  return (discovery?.fields || []).filter(
    (field) => !field.disabled && (field.visible || field.type === 'file')
  );
}

function rankFieldMatches(discovery, action, options = {}) {
  const targetFieldId = normalizeFieldId(action.payload?.fieldId || action.payload?.label || '');
  const actionLabel = action.payload?.label || '';
  const expectedValue = action.payload?.value || '';
  const actionType = action.actionType;
  const candidates = listExecutableFields(discovery)
    .map((field) => ({
      field,
      ...scoreFieldMatch(
        field,
        targetFieldId,
        actionLabel,
        actionType,
        discovery?.primaryForm?.index ?? null,
        expectedValue
      )
    }))
    .sort((left, right) => right.score - left.score);

  return {
    targetFieldId,
    actionLabel,
    actionType,
    candidateCount: candidates.length,
    topCandidates: candidates
      .slice(0, Math.max(1, Number(options.limit) || 5))
      .map((candidate) =>
        summarizeFieldForDiagnostics(candidate.field, candidate, {
          targetFieldId,
          actionLabel,
          actionType,
            expectedValue,
          primaryFormIndex: discovery?.primaryForm?.index ?? null
        })
      )
  };
}

function buildFieldMatchDiagnostics(discovery, action, options = {}) {
  const ranked = rankFieldMatches(discovery, action, { limit: options.limit || 5 });
  const diagnostics = {
    targetFieldId: ranked.targetFieldId,
    actionLabel: ranked.actionLabel,
    actionType: ranked.actionType,
    currentUrl: discovery?.url || null,
    pageTitle: discovery?.title || null,
    primaryFormSelector: discovery?.primaryForm?.selector || null,
    fieldCount: (discovery?.fields || []).length,
    candidateCount: ranked.candidateCount,
    executableFieldCount: listExecutableFields(discovery).length,
    fileFieldCount: (discovery?.fields || []).filter((field) => field.type === 'file').length,
    topCandidates: ranked.topCandidates,
    ...options
  };

  return {
    ...diagnostics,
    summary: buildFieldMatchSummary(ranked.topCandidates[0] || null, diagnostics)
  };
}

async function discoverApplicationSurface(page) {
  const surface = await page.evaluate(() => {
    const CONTROL_SELECTOR = 'input, textarea, select';
    const escapeCss = (value) => {
      if (typeof CSS !== 'undefined' && CSS.escape) {
        return CSS.escape(value);
      }

      return String(value).replace(/[^a-zA-Z0-9_-]/g, (character) => `\\${character}`);
    };
    const clean = (value) => String(value || '').replace(/\s+/g, ' ').trim();
    const isVisible = (element) => {
      const style = window.getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return (
        style.display !== 'none' &&
        style.visibility !== 'hidden' &&
        style.opacity !== '0' &&
        rect.width > 0 &&
        rect.height > 0
      );
    };
    const isUniqueSelector = (selector) => {
      try {
        return document.querySelectorAll(selector).length === 1;
      } catch (_) {
        return false;
      }
    };
    const buildCssPath = (element) => {
      const segments = [];
      let current = element;

      while (current && current.nodeType === Node.ELEMENT_NODE && current.tagName.toLowerCase() !== 'html') {
        const tagName = current.tagName.toLowerCase();
        if (current.id) {
          segments.unshift(`${tagName}#${escapeCss(current.id)}`);
          break;
        }

        let segment = tagName;
        let index = 1;
        let sibling = current;
        while ((sibling = sibling.previousElementSibling)) {
          if (sibling.tagName === current.tagName) {
            index += 1;
          }
        }

        segment = `${segment}:nth-of-type(${index})`;
        segments.unshift(segment);
        current = current.parentElement;

        if (segments.length >= 7) {
          break;
        }
      }

      return segments.join(' > ');
    };
    const buildSelector = (element) => {
      const tagName = element.tagName.toLowerCase();
      const dataTestId = element.getAttribute('data-testid') || element.getAttribute('data-test');
      if (element.id) {
        const selector = `#${escapeCss(element.id)}`;
        if (isUniqueSelector(selector)) {
          return selector;
        }
      }

      if (dataTestId) {
        const selector = `${tagName}[data-testid="${dataTestId}"]`;
        if (isUniqueSelector(selector)) {
          return selector;
        }
      }

      if (element.name) {
        const selector = `${tagName}[name="${element.name}"]`;
        if (isUniqueSelector(selector)) {
          return selector;
        }
      }

      return buildCssPath(element);
    };
    const collectTextFromIds = (value) => {
      const ids = clean(value);
      if (!ids) {
        return [];
      }

      return ids
        .split(/\s+/)
        .map((id) => document.getElementById(id))
        .filter(Boolean)
        .map((node) => clean(node.textContent))
        .filter(Boolean);
    };
    const getLegendText = (element) => {
      const fieldset = element.closest('fieldset');
      if (!fieldset) {
        return '';
      }

      const legend = fieldset.querySelector('legend');
      return clean(legend?.textContent || '');
    };
    const getLabelText = (element) => {
      const labels = [];

      if (element.labels) {
        for (const label of element.labels) {
          const text = clean(label.textContent);
          if (text) {
            labels.push(text);
          }
        }
      }

      labels.push(...collectTextFromIds(element.getAttribute('aria-labelledby')));

      const parentLabel = element.closest('label');
      if (parentLabel) {
        const text = clean(parentLabel.textContent);
        if (text) {
          labels.push(text);
        }
      }

      const legendText = getLegendText(element);
      if (legendText) {
        labels.push(legendText);
      }

      return clean(labels.join(' '));
    };
    const getDescribedByText = (element) => clean(collectTextFromIds(element.getAttribute('aria-describedby')).join(' '));
    const getValueState = (element) => {
      const tagName = element.tagName.toLowerCase();
      const type = clean(element.getAttribute('type') || '').toLowerCase();
      const role = clean(element.getAttribute('role')).toLowerCase();

      if (role === 'combobox' && clean(element.getAttribute('aria-autocomplete')).toLowerCase() === 'list') {
        const valueContainer =
          element.closest('.select__value-container, [class*="value-container"], .select__control, [class*="control"], .select') ||
          element.parentElement ||
          document;
        const selectedValue = clean(
          Array.from(
            valueContainer.querySelectorAll(
              '.select__single-value, [class*="single-value"], .select__multi-value__label, [class*="multi-value__label"]'
            )
          )
            .map((node) => node.textContent || '')
            .join(', ')
        );

        if (selectedValue) {
          return {
            hasValue: true,
            hasSelectedFile: false,
            valuePreview: selectedValue
          };
        }
      }

      if (type === 'file') {
        const fileNames = Array.from(element.files || []).map((file) => file.name);
        return {
          hasValue: fileNames.length > 0,
          hasSelectedFile: fileNames.length > 0,
          valuePreview: clean(fileNames.join(', '))
        };
      }

      if (type === 'checkbox' || type === 'radio') {
        return {
          hasValue: Boolean(element.checked),
          hasSelectedFile: false,
          valuePreview: element.checked ? clean(element.value || 'checked') : ''
        };
      }

      if (tagName === 'select') {
        const selectedOptions = Array.from(element.selectedOptions || []).map((option) => clean(option.textContent));
        const meaningfulOptions = selectedOptions.filter((optionText) => {
          const normalized = clean(optionText).toLowerCase();
          return normalized && !/^(select(\.\.\.)?|choose(\.\.\.)?|please select|click here)/i.test(normalized);
        });
        return {
          hasValue: meaningfulOptions.length > 0,
          hasSelectedFile: false,
          valuePreview: clean(selectedOptions.join(', '))
        };
      }

      const value = clean(element.value || '');
      return {
        hasValue: Boolean(value),
        hasSelectedFile: false,
        valuePreview: value
      };
    };
    const serializeField = (element, formIndex) => {
      const tagName = element.tagName.toLowerCase();
      const type = clean(element.getAttribute('type') || (tagName === 'textarea' ? 'textarea' : 'text')).toLowerCase();
      const labelText = getLabelText(element);
      const valueState = getValueState(element);

      return {
        formIndex,
        selector: buildSelector(element),
        tagName,
        type,
        name: clean(element.getAttribute('name')),
        id: clean(element.getAttribute('id')),
        dataTestId: clean(element.getAttribute('data-testid') || element.getAttribute('data-test')),
        labelText,
        legendText: getLegendText(element),
        describedByText: getDescribedByText(element),
        placeholder: clean(element.getAttribute('placeholder')),
        ariaLabel: clean(element.getAttribute('aria-label')),
        autocomplete: clean(element.getAttribute('autocomplete')),
        title: clean(element.getAttribute('title')),
        accept: clean(element.getAttribute('accept')),
        inputValue: type === 'password' ? '' : clean(element.value || ''),
        required: Boolean(element.required || element.getAttribute('aria-required') === 'true'),
        disabled: Boolean(element.disabled),
        visible: isVisible(element),
        hasValue: valueState.hasValue,
        hasSelectedFile: valueState.hasSelectedFile,
        valuePreview: valueState.valuePreview
      };
    };
    const serializeButton = (element, formIndex) => ({
      formIndex,
      selector: buildSelector(element),
      text: clean(element.textContent || element.value || ''),
      type: clean(element.getAttribute('type') || ''),
      visible: isVisible(element),
      disabled: Boolean(element.disabled)
    });
    const serializeForm = (form, index) => {
      const fields = Array.from(form.querySelectorAll(CONTROL_SELECTOR))
        .filter((element) => clean(element.getAttribute('type')).toLowerCase() !== 'hidden')
        .map((element) => serializeField(element, index));
      const submitButtons = Array.from(form.querySelectorAll('button, input[type="submit"], input[type="button"]'))
        .map((element) => serializeButton(element, index))
        .filter((button) => button.visible);

      return {
        index,
        selector: buildSelector(form),
        fieldCount: fields.length,
        visibleFieldCount: fields.filter((field) => field.visible).length,
        requiredFieldCount: fields.filter((field) => field.required).length,
        submitButtonCount: submitButtons.length,
        fields,
        submitButtons
      };
    };

    const forms = Array.from(document.querySelectorAll('form')).map((form, index) => serializeForm(form, index));
    const primaryForm = forms
      .slice()
      .sort((left, right) => {
        const leftScore = left.visibleFieldCount * 10 + left.requiredFieldCount * 2 + left.submitButtonCount;
        const rightScore = right.visibleFieldCount * 10 + right.requiredFieldCount * 2 + right.submitButtonCount;
        return rightScore - leftScore;
      })[0] || null;
    const standaloneFields = primaryForm
      ? primaryForm.fields
      : Array.from(document.querySelectorAll(CONTROL_SELECTOR))
          .filter((element) => !element.closest('form'))
          .filter((element) => clean(element.getAttribute('type')).toLowerCase() !== 'hidden')
          .map((element) => serializeField(element, null));
    const standaloneButtons = primaryForm
      ? primaryForm.submitButtons
      : Array.from(document.querySelectorAll('button, input[type="submit"], input[type="button"]'))
          .filter((element) => !element.closest('form'))
          .map((element) => serializeButton(element, null))
          .filter((button) => button.visible);

    return {
      url: window.location.href,
      title: document.title,
      primaryFormIndex: primaryForm ? primaryForm.index : null,
      primaryFormSelector: primaryForm ? primaryForm.selector : null,
      forms,
      fields: standaloneFields,
      submitButtons: standaloneButtons
    };
  });

  const forms = (surface.forms || []).map((form) => ({
    ...form,
    fields: (form.fields || []).map(enrichField)
  }));
  const primaryForm = forms.find((form) => form.index === surface.primaryFormIndex) || null;

  return {
    url: surface.url,
    title: surface.title,
    primaryForm,
    fields: primaryForm ? primaryForm.fields : (surface.fields || []).map(enrichField),
    submitButtons: primaryForm ? primaryForm.submitButtons : surface.submitButtons || [],
    forms
  };
}

function findBestFieldForAction(discovery, action) {
  const targetFieldId = normalizeFieldId(action.payload?.fieldId || action.payload?.label || '');
  const actionLabel = action.payload?.label || '';
  const expectedValue = action.payload?.value || '';
  const actionType = action.actionType;
  const candidates = listExecutableFields(discovery);

  let bestField = null;
  let bestScore = Number.NEGATIVE_INFINITY;
  let bestSemanticScore = Number.NEGATIVE_INFINITY;
  for (const field of candidates) {
    const { score, semanticScore } = scoreFieldMatch(
      field,
      targetFieldId,
      actionLabel,
      actionType,
      discovery?.primaryForm?.index ?? null,
      expectedValue
    );

    if (score > bestScore) {
      bestScore = score;
      bestSemanticScore = semanticScore;
      bestField = field;
    }
  }

  if (bestField && bestScore > 0 && bestSemanticScore > 0) {
    return bestField;
  }

  if (targetFieldId === 'resume_file_path') {
    return candidates.find((field) => field.type === 'file') || null;
  }

  return null;
}

function listMissingRequiredFields(discovery) {
  return (discovery?.fields || [])
    .filter((field) => !field.disabled && field.required && (field.visible || field.type === 'file'))
    .filter((field) => !field.hasValue && !field.hasSelectedFile)
    .map((field) => ({
      normalizedFieldId: field.normalizedFieldId,
      labelText: field.labelText || field.ariaLabel || field.placeholder || field.name || field.id,
      selector: field.selector,
      type: field.type
    }));
}

module.exports = {
  buildFieldMatchDiagnostics,
  discoverApplicationSurface,
  findBestFieldForAction,
  inferNormalizedFieldId,
  listMissingRequiredFields,
  rankFieldMatches
};