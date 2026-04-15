const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const {
  buildFieldMatchDiagnostics,
  discoverApplicationSurface,
  findBestFieldForAction,
  listMissingRequiredFields
} = require('./field-discovery');

const SAFE_REPLAY_ACTION_TYPES = new Set(['verify_target_form', 'upload_resume', 'fill_field']);
const CONSENT_CONTAINER_SELECTOR = [
  '[role="dialog"]',
  '[role="alertdialog"]',
  '[aria-modal="true"]',
  '[id*="cookie" i]',
  '[class*="cookie" i]',
  '[id*="consent" i]',
  '[class*="consent" i]',
  '[id*="privacy" i]',
  '[class*="privacy" i]'
].join(', ');
const CONSENT_TEXT_PATTERN = /cookie|privacy notice|consent|web experience/i;
const CONSENT_ACTION_PATTERN = /^(accept|accept all|agree|allow|close|dismiss|got it|ok|okay)$/i;
const PRE_APPLY_ACTION_PATTERN = /^(apply|apply now|apply for this job|start application|start your application|begin application)$/i;
const SUBMISSION_SUCCESS_TEXT_PATTERN =
  /thank(s| you)|application submitted|received your application|we['’]ve received|successfully submitted|successfully applied/i;
const HUMAN_VERIFICATION_TEXT_PATTERN =
  /click all items|please try again|captcha|hcaptcha|recaptcha|verify you are human|verify to continue/i;
const HUMAN_VERIFICATION_SELECTOR =
  'iframe[title*="captcha" i], iframe[title*="challenge" i], iframe[src*="hcaptcha" i], iframe[src*="recaptcha" i], .h-captcha, .g-recaptcha';
const SUBMISSION_ERROR_TEXT_PATTERN =
  /there was an error verifying your application\.? please try again\.?|error verifying your application|submission failed|unable to submit|something went wrong/i;

function cleanString(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function lowerText(value) {
  return cleanString(value).toLowerCase();
}

function toBool(value, fallback) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  const normalized = String(value).trim().toLowerCase();
  return normalized === '1' || normalized === 'true' || normalized === 'yes' || normalized === 'on';
}

function toNumber(value, fallback) {
  const numericValue = Number(value);
  return Number.isFinite(numericValue) ? numericValue : fallback;
}

function nowStamp() {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

function sanitizeFileName(value) {
  return cleanString(value || 'artifact').replace(/[^a-zA-Z0-9-_]+/g, '-').replace(/-+/g, '-');
}

function artifactDirectory(jobId) {
  return path.join(process.cwd(), 'data', 'artifacts', `job-${jobId}`);
}

function escapeAttributeValue(value) {
  return String(value || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function createExecutionError(message, diagnostics) {
  const error = new Error(message);
  if (diagnostics) {
    error.diagnostics = diagnostics;
  }

  return error;
}

function summarizeResolvedField(field) {
  if (!field) {
    return null;
  }

  return {
    normalizedFieldId: field.normalizedFieldId,
    labelText: field.labelText || field.legendText || field.ariaLabel || field.placeholder || field.name || field.id,
    selector: field.selector,
    tagName: field.tagName,
    type: field.type,
    visible: field.visible,
    required: field.required
  };
}

async function readActionableText(locator) {
  try {
    return cleanString(
      await locator.evaluate((element) => {
        return (
          element.innerText ||
          element.textContent ||
          element.value ||
          element.getAttribute('aria-label') ||
          element.getAttribute('title') ||
          ''
        );
      })
    );
  } catch (_) {
    return '';
  }
}

async function dismissCookieBanner(page) {
  const containers = page.locator(CONSENT_CONTAINER_SELECTOR);
  const containerCount = Math.min(await containers.count(), 8);

  for (let index = 0; index < containerCount; index += 1) {
    const container = containers.nth(index);
    const visible = await container.isVisible().catch(() => false);
    if (!visible) {
      continue;
    }

    const containerText = lowerText(await readActionableText(container));
    const containerHints = await container
      .evaluate((element) => {
        return [
          element.id,
          typeof element.className === 'string' ? element.className : '',
          element.getAttribute('aria-label') || '',
          element.getAttribute('role') || ''
        ]
          .filter(Boolean)
          .join(' ');
      })
      .catch(() => '');
    if (!CONSENT_TEXT_PATTERN.test(containerText) && !CONSENT_TEXT_PATTERN.test(lowerText(containerHints))) {
      continue;
    }

    const actions = container.locator('button, [role="button"], input[type="button"], input[type="submit"]');
    const actionCount = Math.min(await actions.count(), 8);
    for (let actionIndex = 0; actionIndex < actionCount; actionIndex += 1) {
      const action = actions.nth(actionIndex);
      const actionVisible = await action.isVisible().catch(() => false);
      if (!actionVisible) {
        continue;
      }

      const actionText = await readActionableText(action);
      if (!CONSENT_ACTION_PATTERN.test(actionText)) {
        continue;
      }

      await action.click().catch(() => null);
      await container.waitFor({ state: 'hidden', timeout: 1500 }).catch(() => null);
      return true;
    }
  }

  return false;
}

async function createBrowserExecutionSession(options = {}) {
  const browser = await chromium.launch({
    channel: options.channel || 'msedge',
    headless: toBool(options.headless, false),
    slowMo: toNumber(options.slowMo, 0)
  });
  const context = await browser.newContext({
    viewport: {
      width: 1440,
      height: 1200
    }
  });
  const page = await context.newPage();
  page.setDefaultTimeout(toNumber(options.actionTimeoutMs, 15000));
  page.setDefaultNavigationTimeout(toNumber(options.navigationTimeoutMs, 60000));

  return {
    browser,
    context,
    page
  };
}

async function closeBrowserExecutionSession(session) {
  if (!session) {
    return;
  }

  try {
    await session.context.close();
  } finally {
    await session.browser.close();
  }
}

async function navigateToApplicationPage(page, urlValue) {
  await page.goto(urlValue, { waitUntil: 'domcontentloaded' });
  try {
    await page.waitForLoadState('networkidle', { timeout: 5000 });
  } catch (_) {
    // Best effort; many application pages keep analytics requests open.
  }

  await dismissCookieBanner(page);

  return {
    url: page.url(),
    title: await page.title()
  };
}

async function waitForVisibleApplicationFields(page, timeoutMs = 15000) {
  return page.waitForFunction(
    () => {
      const controls = Array.from(document.querySelectorAll('input, textarea, select'));
      return controls.some((element) => {
        const type = String(element.getAttribute('type') || '').toLowerCase();
        if (type === 'hidden') {
          return false;
        }

        const style = window.getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return (
          style.display !== 'none' &&
          style.visibility !== 'hidden' &&
          style.opacity !== '0' &&
          rect.width > 0 &&
          rect.height > 0
        );
      });
    },
    { timeout: timeoutMs }
  );
}

async function clickPreApplyAction(page) {
  const actions = page.locator('button, a, [role="button"], input[type="button"], input[type="submit"]');
  const actionCount = Math.min(await actions.count().catch(() => 0), 40);

  for (let index = 0; index < actionCount; index += 1) {
    const action = actions.nth(index);
    const visible = await action.isVisible().catch(() => false);
    if (!visible) {
      continue;
    }

    const actionText = cleanString(await readActionableText(action));
    if (!PRE_APPLY_ACTION_PATTERN.test(actionText)) {
      continue;
    }

    await action.scrollIntoViewIfNeeded().catch(() => null);
    await action.click({ force: true });
    return {
      text: actionText
    };
  }

  return null;
}

async function openApplicationSurface(page, urlValue, options = {}) {
  const navigation = await navigateToApplicationPage(page, urlValue);
  let discovery = await discoverApplicationSurface(page);
  if ((discovery.fields || []).length > 0) {
    return {
      ...navigation,
      discovery,
      preApplyAction: null
    };
  }

  const preApplyAction = await clickPreApplyAction(page);
  if (!preApplyAction) {
    return {
      ...navigation,
      discovery,
      preApplyAction: null
    };
  }

  try {
    await page.waitForLoadState('domcontentloaded', { timeout: 5000 });
  } catch (_) {
    // Some hosts update the form in place instead of navigating.
  }

  try {
    await page.waitForLoadState('networkidle', { timeout: 5000 });
  } catch (_) {
    // Best effort after the apply entry click.
  }

  await waitForVisibleApplicationFields(page, toNumber(options.applyEntryTimeoutMs, 15000)).catch(() => null);
  await dismissCookieBanner(page);
  discovery = await discoverApplicationSurface(page);

  return {
    url: page.url(),
    title: await page.title(),
    discovery,
    preApplyAction
  };
}

async function capturePageScreenshot(page, jobId, label) {
  await dismissCookieBanner(page);
  const outputDir = artifactDirectory(jobId);
  fs.mkdirSync(outputDir, { recursive: true });
  const filePath = path.join(outputDir, `${nowStamp()}-${sanitizeFileName(label)}.png`);
  await page.screenshot({
    path: filePath,
    fullPage: true
  });
  return filePath;
}

async function resolveFieldLocator(page, field) {
  const candidates = [];
  const tagName = field.tagName || 'input';

  if (field.id) {
    candidates.push({
      targetSelector: `${tagName}[id="${field.id}"]`,
      locator: page.locator(`${tagName}[id="${escapeAttributeValue(field.id)}"]`).first()
    });
  }

  if (field.dataTestId) {
    candidates.push({
      targetSelector: `${tagName}[data-testid="${field.dataTestId}"]`,
      locator: page.locator(`${tagName}[data-testid="${escapeAttributeValue(field.dataTestId)}"]`).first()
    });
  }

  if (field.name) {
    candidates.push({
      targetSelector: `${tagName}[name="${field.name}"]`,
      locator: page.locator(`${tagName}[name="${escapeAttributeValue(field.name)}"]`).first()
    });
  }

  if (field.ariaLabel) {
    candidates.push({
      targetSelector: `${tagName}[aria-label="${field.ariaLabel}"]`,
      locator: page.locator(`${tagName}[aria-label="${escapeAttributeValue(field.ariaLabel)}"]`).first()
    });
  }

  if (field.labelText) {
    candidates.push({
      targetSelector: `label:${field.labelText}`,
      locator: page.getByLabel(field.labelText, { exact: false }).first()
    });
  }

  if (field.placeholder) {
    candidates.push({
      targetSelector: `placeholder:${field.placeholder}`,
      locator: page.getByPlaceholder(field.placeholder, { exact: false }).first()
    });
  }

  if (field.selector) {
    candidates.push({
      targetSelector: field.selector,
      locator: page.locator(field.selector).first()
    });
  }

  for (const candidate of candidates) {
    if ((await candidate.locator.count()) > 0) {
      return candidate;
    }
  }

  throw new Error(`Unable to resolve a DOM locator for field '${field.labelText || field.normalizedFieldId}'.`);
}

async function isAutocompleteCombobox(locator) {
  return locator
    .evaluate((element) => {
      return (
        String(element.getAttribute('role') || '').toLowerCase() === 'combobox' &&
        String(element.getAttribute('aria-autocomplete') || '').toLowerCase() === 'list'
      );
    })
    .catch(() => false);
}

function pushUniqueComboboxQuery(queries, value) {
  const query = cleanString(value);
  if (!query) {
    return;
  }

  if (!queries.some((entry) => lowerText(entry) === lowerText(query))) {
    queries.push(query);
  }
}

function buildComboboxSearchQueries(field, value) {
  const queries = [];
  const normalizedValue = cleanString(value);
  pushUniqueComboboxQuery(queries, normalizedValue);
  pushUniqueComboboxQuery(queries, normalizedValue.replace(/\([^)]*\)/g, ' '));
  pushUniqueComboboxQuery(queries, normalizedValue.replace(/\s+in\s+.*$/i, ''));

  if (field?.normalizedFieldId === 'education_degree') {
    const degreeValue = lowerText(value);

    if (/\bb\.?\s*tech\b|\bbachelor\b|\bb\.?e\b|\bb\.?sc\b|\bb\.?s\b|\bb\.?a\b/.test(degreeValue)) {
      pushUniqueComboboxQuery(queries, 'Bachelor');
    }

    if (/\bm\.?\s*tech\b|\bmaster\b|\bm\.?e\b|\bm\.?s\b|\bmba\b/.test(degreeValue)) {
      pushUniqueComboboxQuery(queries, 'Master');
    }

    if (/\bassociate\b/.test(degreeValue)) {
      pushUniqueComboboxQuery(queries, 'Associate');
    }

    if (/\bph\.?d\b|doctor of philosophy|doctorate/.test(degreeValue)) {
      pushUniqueComboboxQuery(queries, 'Doctor of Philosophy');
    }

    if (/doctor of medicine|\bm\.?d\b/.test(degreeValue)) {
      pushUniqueComboboxQuery(queries, 'Doctor of Medicine');
    }

    if (/\bjuris\b|\bj\.?d\b/.test(degreeValue)) {
      pushUniqueComboboxQuery(queries, 'Juris Doctor');
    }

    if (/engineer'?s degree/.test(degreeValue)) {
      pushUniqueComboboxQuery(queries, 'Engineer');
    }

    if (/high school/.test(degreeValue)) {
      pushUniqueComboboxQuery(queries, 'High School');
    }
  }

  return queries;
}

async function getComboboxOptionsLocator(page, locator) {
  const listboxId = cleanString(await locator.getAttribute('aria-controls').catch(() => ''));
  if (listboxId) {
    return page.locator(`[id="${escapeAttributeValue(listboxId)}"] [role="option"]`);
  }

  return page.locator('[role="option"]');
}

function buildComboboxOptionPattern(value) {
  const normalizedValue = cleanString(value);
  if (!normalizedValue) {
    return null;
  }

  const escapedValue = normalizedValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`\\b${escapedValue}\\b`, 'i');
}

async function collectVisibleComboboxOptions(page, locator) {
  const options = await getComboboxOptionsLocator(page, locator);
  await options.first().waitFor({ state: 'attached', timeout: 5000 }).catch(() => null);

  const optionCount = Math.min(await options.count().catch(() => 0), 50);
  const visibleOptions = [];

  for (let index = 0; index < optionCount; index += 1) {
    const option = options.nth(index);
    const visible = await option.isVisible().catch(() => false);
    if (!visible) {
      continue;
    }

    const optionText = cleanString(await readActionableText(option));
    if (!optionText || lowerText(optionText) === 'no options') {
      continue;
    }

    visibleOptions.push({
      option,
      optionText
    });
  }

  return visibleOptions;
}

async function selectComboboxOption(page, locator, field, value) {
  const expectedValue = cleanString(value);
  const expectedPattern = buildComboboxOptionPattern(expectedValue);
  const searchQueries = buildComboboxSearchQueries(field, expectedValue);
  let selectedOptionText = null;

  for (const searchQuery of searchQueries) {
    const queryPattern = buildComboboxOptionPattern(searchQuery);
    await locator.click();
    await locator.fill('');
    await locator.fill(searchQuery);

    const visibleOptions = await collectVisibleComboboxOptions(page, locator);
    const matchingOption = visibleOptions.find(({ optionText }) => {
      return (
        lowerText(optionText) === lowerText(expectedValue) ||
        lowerText(optionText) === lowerText(searchQuery) ||
        Boolean(expectedPattern && expectedPattern.test(optionText)) ||
        Boolean(queryPattern && queryPattern.test(optionText)) ||
        valuesMatch(expectedValue, optionText) ||
        valuesMatch(searchQuery, optionText)
      );
    });
    const fallbackOption = !matchingOption && visibleOptions.length === 1 ? visibleOptions[0] : null;
    const selectedOption = matchingOption || fallbackOption;

    if (!selectedOption) {
      continue;
    }

    await selectedOption.option.click();
    selectedOptionText = selectedOption.optionText;
    break;
  }

  await page.waitForTimeout(250).catch(() => null);

  return {
    ...(await readLocatorValue(locator)),
    selectedOptionText
  };
}

async function readLocatorValue(locator) {
  return locator.evaluate((element) => {
    const clean = (value) => String(value || '').replace(/\s+/g, ' ').trim();
    const tagName = element.tagName.toLowerCase();
    const type = clean(element.getAttribute('type') || '').toLowerCase();
    const role = clean(element.getAttribute('role') || '').toLowerCase();

    if (role === 'combobox' && clean(element.getAttribute('aria-autocomplete') || '').toLowerCase() === 'list') {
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
      valuePreview: type === 'password' && value ? '[redacted]' : value
    };
  });
}

async function readFileUploadVerification(page, locator, field, expectedFilePath) {
  const expectedFileName = cleanString(path.basename(expectedFilePath || ''));
  const readFallbackVerification = () =>
    page.evaluate(({ selector, labelText, inputId, expectedFileName }) => {
      const clean = (value) => String(value || '').replace(/\s+/g, ' ').trim();
      const normalize = (value) => clean(value).toLowerCase();
      const input = selector ? document.querySelector(selector) : null;
      let group = input
        ? input.closest('.file-upload, .application-file-row, .field, .application-field, [role="group"]')
        : null;

      if (!group && inputId) {
        const uploadLabel = document.getElementById(`upload-label-${inputId}`);
        group =
          uploadLabel?.closest('.file-upload, .application-file-row, .field, .application-field, [role="group"]') ||
          document.querySelector(`[aria-labelledby="upload-label-${inputId}"]`);
      }

      if (!group && labelText) {
        const groups = Array.from(
          document.querySelectorAll('.file-upload, .application-file-row, .field, .application-field, [role="group"]')
        );
        const targetLabel = normalize(labelText);
        group = groups.find((candidate) => normalize(candidate.textContent).includes(targetLabel)) || null;
      }

      const progressbar = group ? group.querySelector('[role="progressbar"], .file-upload__progressbar') : null;
      const progressValue = clean(progressbar?.getAttribute('aria-valuenow'));
      const groupText = clean(group?.textContent || '');
      const bodyText = clean(document.body?.textContent || '');
      const expectedNameVisible =
        Boolean(expectedFileName) &&
        (normalize(groupText).includes(normalize(expectedFileName)) ||
          normalize(bodyText).includes(normalize(expectedFileName)));
      const uploaded =
        progressValue === '100' ||
        Boolean(group?.querySelector('[aria-valuenow="100"], .file-upload__progressbar[aria-valuenow="100"]')) ||
        Boolean(input?.files?.length) ||
        expectedNameVisible;

      return {
        hasValue: uploaded,
        hasSelectedFile: uploaded,
        valuePreview: uploaded ? clean(expectedFileName || groupText || `upload-progress:${progressValue}`) : '',
        progressValue: progressValue || null,
        inputMissingAfterUpload: !input,
        expectedNameVisible
      };
    }, {
      selector: field.selector || '',
      labelText: field.labelText || '',
      inputId: field.id || '',
      expectedFileName
    });

  try {
    const verification = await readLocatorValue(locator);
    if (verification.hasSelectedFile) {
      return verification;
    }

    const fallbackVerification = await readFallbackVerification();
    return fallbackVerification.hasSelectedFile ? fallbackVerification : verification;
  } catch (_) {
    return readFallbackVerification();
  }
}

async function waitForFileUploadVerification(page, locator, field, options = {}) {
  const timeoutMs = toNumber(options.fileUploadVerificationTimeoutMs, 10000);
  const deadline = Date.now() + timeoutMs;
  let lastVerification = null;

  while (Date.now() < deadline) {
    lastVerification = await readFileUploadVerification(page, locator, field, options.expectedFilePath);
    if (lastVerification.hasSelectedFile) {
      return lastVerification;
    }

    await page.waitForTimeout(500).catch(() => null);
  }

  return lastVerification || {
    hasValue: false,
    hasSelectedFile: false,
    valuePreview: ''
  };
}

function valuesMatch(expectedValue, actualValue) {
  const expected = lowerText(expectedValue);
  const actual = lowerText(actualValue);

  if (!expected) {
    return actual === '';
  }

  return actual === expected || actual.includes(expected) || expected.includes(actual);
}

function normalizeEducationDegreeLevel(value) {
  const normalizedValue = lowerText(value).replace(/[^a-z0-9]+/g, ' ');

  if (/\bb\s*tech\b|\bbachelor\b|\bb\s*e\b|\bb\s*sc\b|\bb\s*a\b|\bb\s*s\b/.test(normalizedValue)) {
    return 'bachelor';
  }

  if (/\bm\s*tech\b|\bmaster\b|\bm\s*e\b|\bm\s*s\b|\bmba\b/.test(normalizedValue)) {
    return 'master';
  }

  if (/\bassociate\b/.test(normalizedValue)) {
    return 'associate';
  }

  if (/doctor of philosophy|\bph\s*d\b|doctorate/.test(normalizedValue)) {
    return 'doctor of philosophy';
  }

  if (/doctor of medicine|\bm\s*d\b/.test(normalizedValue)) {
    return 'doctor of medicine';
  }

  if (/juris|\bj\s*d\b/.test(normalizedValue)) {
    return 'juris doctor';
  }

  if (/engineer/.test(normalizedValue)) {
    return 'engineer';
  }

  if (/high school/.test(normalizedValue)) {
    return 'high school';
  }

  return null;
}

function comboboxValuesMatch(field, expectedValue, actualValue, selectedOptionText) {
  if (field?.normalizedFieldId === 'education_degree') {
    const expectedDegreeLevel = normalizeEducationDegreeLevel(expectedValue);
    const actualDegreeLevel = normalizeEducationDegreeLevel(actualValue) || normalizeEducationDegreeLevel(selectedOptionText);

    if (expectedDegreeLevel && actualDegreeLevel) {
      return expectedDegreeLevel === actualDegreeLevel;
    }
  }

  return valuesMatch(expectedValue, actualValue) || valuesMatch(expectedValue, selectedOptionText);
}

function normalizeLocationText(value) {
  return cleanString(value)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\bind\b/g, 'india')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function tokenizeLocation(value) {
  return normalizeLocationText(value)
    .split(/\s+/)
    .filter(Boolean);
}

function locationValuesMatch(expectedValue, actualValue) {
  const expectedTokens = tokenizeLocation(expectedValue);
  const actualTokens = new Set(tokenizeLocation(actualValue));
  if (expectedTokens.length === 0) {
    return cleanString(actualValue) === '';
  }

  const firstExpected = expectedTokens[0];
  if (!actualTokens.has(firstExpected)) {
    return false;
  }

  const overlapCount = expectedTokens.filter((token) => actualTokens.has(token)).length;
  return overlapCount >= Math.min(2, expectedTokens.length);
}

function buildLocationSearchQueries(value) {
  const segments = cleanString(value)
    .split(',')
    .map(cleanString)
    .filter(Boolean);

  const candidates = [cleanString(value)];
  if (segments.length >= 2) {
    candidates.push(segments.slice(0, 2).join(', '));
  }
  if (segments.length >= 1) {
    candidates.push(segments[0]);
  }

  return [...new Set(candidates.filter(Boolean))];
}

function selectBestLeverLocationResult(results, expectedValue) {
  const expectedTokens = tokenizeLocation(expectedValue);
  let bestResult = null;
  let bestScore = Number.NEGATIVE_INFINITY;

  for (const result of results || []) {
    const name = cleanString(result?.name || '');
    if (!name) {
      continue;
    }

    const resultTokens = new Set(tokenizeLocation(name));
    let score = 0;
    const overlapCount = expectedTokens.filter((token) => resultTokens.has(token)).length;
    score += overlapCount * 10;

    if (expectedTokens[0] && resultTokens.has(expectedTokens[0])) {
      score += 25;
    }

    if (locationValuesMatch(expectedValue, name)) {
      score += 40;
    }

    if (score > bestScore) {
      bestScore = score;
      bestResult = result;
    }
  }

  return bestResult;
}

async function hasLeverLocationCompanion(page, field) {
  if (!field.selector) {
    return false;
  }

  return page.evaluate(({ selector }) => {
    const input = document.querySelector(selector);
    if (!input) {
      return false;
    }

    return Boolean(
      input.parentElement?.querySelector('input[type="hidden"][name="selectedLocation"]') ||
        document.getElementById('selected-location')
    );
  }, { selector: field.selector });
}

async function fetchLeverLocationResults(page, queryText) {
  return page.evaluate(async ({ queryText }) => {
    const hcaptchaResponse = document.getElementById('hcaptchaResponseInput')?.value || '';
    const response = await fetch(
      `/searchLocations?text=${encodeURIComponent(queryText)}&hcaptchaResponse=${encodeURIComponent(hcaptchaResponse)}`,
      {
        credentials: 'include'
      }
    );

    let results = [];
    try {
      results = await response.json();
    } catch (_) {
      results = [];
    }

    return {
      status: response.status,
      results
    };
  }, { queryText });
}

async function commitLeverLocationSelection(page, field, selectedLocation) {
  if (!field.selector) {
    return false;
  }

  return page.evaluate(({ selector, selectedLocation }) => {
    const input = document.querySelector(selector);
    if (!input) {
      return false;
    }

    const hiddenInput =
      input.parentElement?.querySelector('input[type="hidden"][name="selectedLocation"]') ||
      document.getElementById('selected-location');
    if (!hiddenInput) {
      return false;
    }

    input.value = selectedLocation.name;
    input.setAttribute('value', selectedLocation.name);
    hiddenInput.value = JSON.stringify(selectedLocation);

    const dropdownContainer = input.parentElement?.querySelector('.dropdown-container');
    const dropdownResults = input.parentElement?.querySelector('.dropdown-results');
    if (dropdownContainer) {
      dropdownContainer.style.display = 'none';
    }
    if (dropdownResults) {
      dropdownResults.innerHTML = '';
    }

    return true;
  }, { selector: field.selector, selectedLocation });
}

async function readLeverLocationState(page, locator, field) {
  const baseState = await readLocatorValue(locator, field);
  const selectedLocationValue = field.selector
    ? await page.evaluate(({ selector }) => {
        const input = document.querySelector(selector);
        const hiddenInput =
          input?.parentElement?.querySelector('input[type="hidden"][name="selectedLocation"]') ||
          document.getElementById('selected-location');
        return hiddenInput?.value || '';
      }, { selector: field.selector })
    : '';

  return {
    ...baseState,
    hasSelectedLocation: Boolean(cleanString(selectedLocationValue)),
    selectedLocationValue
  };
}

async function fillLeverLocationField(page, locator, field, value) {
  const searchQueries = buildLocationSearchQueries(value);
  const attempts = [];

  for (const queryText of searchQueries) {
    const response = await fetchLeverLocationResults(page, queryText);
    attempts.push({
      queryText,
      status: response.status,
      resultCount: Array.isArray(response.results) ? response.results.length : 0,
      sampleNames: (response.results || []).slice(0, 5).map((entry) => entry.name)
    });

    if (!Array.isArray(response.results) || response.results.length === 0) {
      continue;
    }

    const selectedLocation = selectBestLeverLocationResult(response.results, value);
    if (!selectedLocation) {
      continue;
    }

    const committed = await commitLeverLocationSelection(page, field, selectedLocation);
    if (!committed) {
      continue;
    }

    return {
      mode: 'lever-location-selection',
      attempts,
      selectedLocation
    };
  }

  return {
    mode: 'lever-location-selection',
    attempts,
    selectedLocation: null
  };
}

async function fillSelect(locator, field, value) {
  const selectedOption = await locator.evaluate((element, expectedValue) => {
    const normalize = (input) => String(input || '').replace(/\s+/g, ' ').trim().toLowerCase();
    const target = normalize(expectedValue);
    const options = Array.from(element.options || []);
    const exactMatch = options.find(
      (option) => normalize(option.value) === target || normalize(option.textContent) === target
    );
    if (exactMatch) {
      return {
        value: exactMatch.value,
        label: exactMatch.textContent
      };
    }

    const looseMatch = options.find(
      (option) => normalize(option.textContent).includes(target) || target.includes(normalize(option.textContent))
    );
    if (!looseMatch) {
      return null;
    }

    return {
      value: looseMatch.value,
      label: looseMatch.textContent
    };
  }, value);

  if (!selectedOption) {
    throw new Error(`No matching select option was found for '${value}' on '${field.labelText || field.normalizedFieldId}'.`);
  }

  await locator.selectOption(selectedOption.value);
}

async function fillFieldValue(locator, field, value) {
  if (field.type === 'checkbox') {
    if (toBool(value, false)) {
      await locator.check();
    } else {
      await locator.uncheck();
    }
    return;
  }

  if (field.type === 'radio') {
    await locator.check();
    return;
  }

  if (field.tagName === 'select') {
    await fillSelect(locator, field, value);
    return;
  }

  await locator.fill(String(value));
}

async function executeVerifyTargetForm(page, job, action, options = {}) {
  const targetUrl = options.startUrl || job.final_url || job.source_url;
  const surface = await openApplicationSurface(page, targetUrl, options);
  const discovery = surface.discovery;
  if ((discovery.fields || []).length === 0) {
    throw createExecutionError(`No visible application fields were discovered on ${page.url()}.`, {
      currentUrl: page.url(),
      pageTitle: discovery.title,
      formCount: (discovery.forms || []).length,
      submitButtonCount: (discovery.submitButtons || []).length,
      primaryFormSelector: discovery.primaryForm?.selector || null,
      preApplyAction: surface.preApplyAction
    });
  }

  const screenshotPath = await capturePageScreenshot(page, options.jobId, `action-${action.id}-verify-target-form`);
  return {
    currentUrl: page.url(),
    targetSelector: discovery.primaryForm?.selector || null,
    discovery,
    screenshotPath,
    verification: {
      fieldCount: discovery.fields.length,
      submitButtonCount: discovery.submitButtons.length,
      primaryFormSelector: discovery.primaryForm?.selector || null,
      preApplyAction: surface.preApplyAction
    }
  };
}

async function executeUploadResume(page, action, discovery, options = {}) {
  const activeDiscovery = discovery || (await discoverApplicationSurface(page));
  const field = findBestFieldForAction(activeDiscovery, action);
  if (!field || field.type !== 'file') {
    throw createExecutionError(
      'No resume upload field could be matched on the page.',
      buildFieldMatchDiagnostics(activeDiscovery, action, {
        expectedFieldType: 'file'
      })
    );
  }

  const { locator, targetSelector } = await resolveFieldLocator(page, field);
  if (field.visible) {
    await locator.scrollIntoViewIfNeeded();
  }
  try {
    await locator.setInputFiles(path.resolve(action.payload.value));
  } catch (error) {
    throw createExecutionError(`Resume upload failed for '${action.payload?.label || action.payload?.fieldId}'.`, {
      ...buildFieldMatchDiagnostics(activeDiscovery, action, {
        expectedFieldType: 'file'
      }),
      resolvedField: summarizeResolvedField(field),
      cause: error.message
    });
  }

  const verification = await waitForFileUploadVerification(page, locator, field, {
    ...options,
    expectedFilePath: action.payload.value
  });
  if (!verification.hasSelectedFile) {
    throw createExecutionError('Resume upload did not verify after setting the file input.', {
      ...buildFieldMatchDiagnostics(activeDiscovery, action, {
        expectedFieldType: 'file'
      }),
      resolvedField: summarizeResolvedField(field),
      actualValue: verification.valuePreview || ''
    });
  }

  const refreshedDiscovery = await discoverApplicationSurface(page);
  const screenshotPath = await capturePageScreenshot(page, options.jobId, `action-${action.id}-upload-resume`);
  return {
    currentUrl: page.url(),
    targetSelector,
    discovery: refreshedDiscovery,
    resolvedField: field,
    screenshotPath,
    verification
  };
}

async function executeFillField(page, action, discovery, options = {}) {
  const activeDiscovery = discovery || (await discoverApplicationSurface(page));
  const field = findBestFieldForAction(activeDiscovery, action);
  if (!field) {
    throw createExecutionError(
      `No page field matched planner field '${action.payload?.fieldId || action.payload?.label}'.`,
      buildFieldMatchDiagnostics(activeDiscovery, action)
    );
  }

  const { locator, targetSelector } = await resolveFieldLocator(page, field);
  await locator.scrollIntoViewIfNeeded();
  let locationSelection = null;
  let comboboxSelection = null;
  try {
    if (field.normalizedFieldId === 'location' && (await hasLeverLocationCompanion(page, field))) {
      locationSelection = await fillLeverLocationField(page, locator, field, action.payload.value);
      if (!locationSelection.selectedLocation) {
        throw createExecutionError(`Location selection failed for '${action.payload?.label || action.payload?.fieldId}'.`, {
          ...buildFieldMatchDiagnostics(activeDiscovery, action),
          resolvedField: summarizeResolvedField(field),
          expectedValue: action.payload.value,
          locationSelection
        });
      }
    } else if (await isAutocompleteCombobox(locator)) {
      comboboxSelection = await selectComboboxOption(page, locator, field, action.payload.value);
    } else {
      await fillFieldValue(locator, field, action.payload.value);
    }
  } catch (error) {
    throw createExecutionError(`Field fill failed for '${action.payload?.label || action.payload?.fieldId}'.`, {
      ...buildFieldMatchDiagnostics(activeDiscovery, action),
      resolvedField: summarizeResolvedField(field),
      expectedValue: action.payload.value,
      cause: error.message,
      locationSelection: locationSelection || null,
      comboboxSelection: comboboxSelection || null
    });
  }

  const verification =
    field.normalizedFieldId === 'location' && (await hasLeverLocationCompanion(page, field))
      ? await readLeverLocationState(page, locator, field)
      : await readLocatorValue(locator);
  const valueMatches =
    field.type === 'password'
      ? verification.hasValue
      : field.normalizedFieldId === 'location'
      ? locationValuesMatch(action.payload.value, verification.valuePreview)
      : comboboxSelection
        ? comboboxValuesMatch(field, action.payload.value, verification.valuePreview, comboboxSelection.selectedOptionText)
        : valuesMatch(action.payload.value, verification.valuePreview);
  const locationCommitted = field.normalizedFieldId !== 'location' || verification.hasSelectedLocation !== false;

  if (!verification.hasValue || !valueMatches || !locationCommitted) {
    throw createExecutionError(`Field verification failed for '${action.payload?.label || action.payload?.fieldId}'.`, {
      ...buildFieldMatchDiagnostics(activeDiscovery, action),
      resolvedField: summarizeResolvedField(field),
      expectedValue: action.payload.value,
      actualValue: verification.valuePreview || '',
      locationSelection: locationSelection || null,
      comboboxSelection: comboboxSelection || null,
      selectedLocationValue: verification.selectedLocationValue || ''
    });
  }

  const refreshedDiscovery = await discoverApplicationSurface(page);
  const screenshotPath = await capturePageScreenshot(page, options.jobId, `action-${action.id}-fill-field`);
  return {
    currentUrl: page.url(),
    targetSelector,
    discovery: refreshedDiscovery,
    resolvedField: field,
    screenshotPath,
    verification
  };
}

async function executeReviewBeforeSubmit(page, action, discovery, options = {}) {
  const activeDiscovery = discovery || (await discoverApplicationSurface(page));
  const missingRequiredFields = listMissingRequiredFields(activeDiscovery);
  const screenshotPath = await capturePageScreenshot(page, options.jobId, `action-${action.id}-review-before-submit`);
  return {
    currentUrl: page.url(),
    targetSelector: activeDiscovery.primaryForm?.selector || null,
    discovery: activeDiscovery,
    screenshotPath,
    blocked: missingRequiredFields.length > 0,
    verification: {
      missingRequiredFields,
      submitButtons: activeDiscovery.submitButtons,
      fieldCount: activeDiscovery.fields.length
    }
  };
}

function isActionableSubmitButton(button) {
  return /submit/i.test(cleanString(button?.text)) && Boolean(button?.visible) && !button?.disabled;
}

async function resolveSubmitButtonLocator(page, submitButtons) {
  for (const button of submitButtons || []) {
    if (!isActionableSubmitButton(button) || !button.selector) {
      continue;
    }

    const locator = page.locator(button.selector).first();
    const count = await locator.count().catch(() => 0);
    if (count === 0) {
      continue;
    }

    const visible = await locator.isVisible().catch(() => false);
    const enabled = await locator.isEnabled().catch(() => false);
    if (!visible || !enabled) {
      continue;
    }

    return {
      locator,
      button
    };
  }

  const fallbackLocator = page.getByRole('button', { name: /submit/i }).first();
  if ((await fallbackLocator.count().catch(() => 0)) > 0) {
    return {
      locator: fallbackLocator,
      button: {
        text: 'Submit',
        selector: null
      }
    };
  }

  throw new Error('No actionable submit button is available on the current page.');
}

async function clickSubmitAndAwaitState(page, locator, options = {}) {
  const beforeUrl = page.url();
  const navigationPromise = page
    .waitForURL((url) => url.toString() !== beforeUrl, {
      timeout: toNumber(options.navigationTimeoutMs, 60000)
    })
    .then(() => true)
    .catch(() => false);

  await locator.click();
  const navigationObserved = await navigationPromise;

  try {
    await page.waitForLoadState('domcontentloaded', { timeout: 5000 });
  } catch (_) {
    // Best effort after form submission.
  }

  try {
    await page.waitForLoadState('networkidle', { timeout: 5000 });
  } catch (_) {
    // Best effort after form submission.
  }

  await dismissCookieBanner(page);
  return navigationObserved;
}

async function readPageText(page) {
  return cleanString(
    await page
      .locator('body')
      .innerText()
      .catch(() => '')
  );
}

function hasHumanVerificationPrompt(pageText) {
  return HUMAN_VERIFICATION_TEXT_PATTERN.test(cleanString(pageText));
}

async function inspectSubmissionPageState(page) {
  const pageText = await readPageText(page);
  let postSubmitDiscovery = null;
  try {
    postSubmitDiscovery = await discoverApplicationSurface(page);
  } catch (_) {
    postSubmitDiscovery = null;
  }

  const challengeSelectorVisible = await page
    .locator(HUMAN_VERIFICATION_SELECTOR)
    .first()
    .isVisible()
    .catch(() => false);
  const stillHasActionableSubmit = (postSubmitDiscovery?.submitButtons || []).some(isActionableSubmitButton);
  const successTextMatched = SUBMISSION_SUCCESS_TEXT_PATTERN.test(pageText);
  const challengeVisible = hasHumanVerificationPrompt(pageText) || challengeSelectorVisible;

  return {
    pageText,
    discovery: postSubmitDiscovery,
    challengeVisible,
    stillHasActionableSubmit,
    successTextMatched
  };
}

function extractSubmissionError(pageText) {
  const normalized = cleanString(pageText);
  const match = normalized.match(SUBMISSION_ERROR_TEXT_PATTERN);
  return match ? cleanString(match[0]) : '';
}

async function waitForHumanVerificationToClear(page, options = {}) {
  const timeoutMs = toNumber(options.challengeTimeoutMs, 300000);
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    await page.waitForTimeout(1000);
    await dismissCookieBanner(page).catch(() => false);

    const state = await inspectSubmissionPageState(page);
    if (!state.challengeVisible) {
      return {
        cleared: true,
        ...state
      };
    }
  }

  return {
    cleared: false,
    ...(await inspectSubmissionPageState(page))
  };
}

async function waitForSubmissionOutcome(page, options = {}) {
  const timeoutMs = toNumber(options.pendingSubmitTimeoutMs, toNumber(options.challengeTimeoutMs, 300000));
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    await page.waitForTimeout(1000).catch(() => null);
    if (page.isClosed()) {
      return {
        pageText: '',
        discovery: null,
        challengeVisible: false,
        stillHasActionableSubmit: false,
        successTextMatched: false,
        verificationError: 'Browser window was closed before a submission outcome was detected.',
        pageClosed: true,
        timedOut: false
      };
    }

    const state = await inspectSubmissionPageState(page);
    const verificationError = extractSubmissionError(state.pageText);

    if (state.successTextMatched || (!state.stillHasActionableSubmit && !state.challengeVisible && !verificationError)) {
      return {
        ...state,
        verificationError: '',
        pageClosed: false,
        timedOut: false
      };
    }

    if (verificationError) {
      return {
        ...state,
        verificationError,
        pageClosed: false,
        timedOut: false
      };
    }
  }

  const finalState = page.isClosed()
    ? {
        pageText: '',
        discovery: null,
        challengeVisible: false,
        stillHasActionableSubmit: false,
        successTextMatched: false
      }
    : await inspectSubmissionPageState(page);

  return {
    ...finalState,
    verificationError: extractSubmissionError(finalState.pageText),
    pageClosed: page.isClosed(),
    timedOut: true
  };
}

async function submitReadyApplication(page, discovery, options = {}) {
  const activeDiscovery = discovery || (await discoverApplicationSurface(page));
  const actionableSubmitButtons = (activeDiscovery.submitButtons || []).filter(isActionableSubmitButton);
  const { locator, button } = await resolveSubmitButtonLocator(page, actionableSubmitButtons);
  const beforeUrl = page.url();
  const beforeTitle = await page.title().catch(() => '');
  let navigationObserved = await clickSubmitAndAwaitState(page, locator, options);

  let afterUrl = page.url();
  let afterTitle = await page.title().catch(() => '');
  let submissionState = await inspectSubmissionPageState(page);
  let pageText = submissionState.pageText;
  let postSubmitDiscovery = submissionState.discovery;
  let humanVerificationRequired = submissionState.challengeVisible;
  let humanVerificationCleared = false;

  if (humanVerificationRequired && toBool(options.pauseOnChallenge, false)) {
    const challengeResolution = await waitForHumanVerificationToClear(page, options);
    humanVerificationCleared = challengeResolution.cleared;

    if (humanVerificationCleared) {
      try {
        await page.waitForLoadState('domcontentloaded', { timeout: 5000 });
      } catch (_) {
        // Best effort after manual verification.
      }

      try {
        await page.waitForLoadState('networkidle', { timeout: 5000 });
      } catch (_) {
        // Best effort after manual verification.
      }

      await dismissCookieBanner(page);
      afterUrl = page.url();
      afterTitle = await page.title().catch(() => '');
      submissionState = challengeResolution;
      pageText = challengeResolution.pageText;
      postSubmitDiscovery = challengeResolution.discovery;

      if (challengeResolution.stillHasActionableSubmit && !challengeResolution.successTextMatched) {
        const submitAfterChallenge = await resolveSubmitButtonLocator(
          page,
          (challengeResolution.discovery?.submitButtons || []).filter(isActionableSubmitButton)
        );
        const secondNavigationObserved = await clickSubmitAndAwaitState(page, submitAfterChallenge.locator, options);
        navigationObserved = navigationObserved || secondNavigationObserved;
        afterUrl = page.url();
        afterTitle = await page.title().catch(() => '');
        submissionState = await inspectSubmissionPageState(page);
        pageText = submissionState.pageText;
        postSubmitDiscovery = submissionState.discovery;
      }
    } else {
      submissionState = challengeResolution;
      pageText = challengeResolution.pageText;
      postSubmitDiscovery = challengeResolution.discovery;
    }
  }

  const stillHasActionableSubmit = submissionState.stillHasActionableSubmit;
  const successTextMatched = submissionState.successTextMatched;
  humanVerificationRequired = submissionState.challengeVisible || humanVerificationRequired;
  let submitted =
    successTextMatched ||
    (navigationObserved && !stillHasActionableSubmit) ||
    (humanVerificationRequired && humanVerificationCleared && !stillHasActionableSubmit);

  let verificationError = extractSubmissionError(pageText);
  let timedOutWaitingForOutcome = false;
  let pageClosed = false;

  if (!submitted && toBool(options.pauseOnChallenge, false)) {
    const awaitedOutcome = await waitForSubmissionOutcome(page, options);
    submissionState = awaitedOutcome;
    pageText = awaitedOutcome.pageText;
    postSubmitDiscovery = awaitedOutcome.discovery;
    verificationError = awaitedOutcome.verificationError || verificationError;
    timedOutWaitingForOutcome = awaitedOutcome.timedOut;
    pageClosed = awaitedOutcome.pageClosed;
    submitted =
      awaitedOutcome.successTextMatched ||
      (!awaitedOutcome.stillHasActionableSubmit && !awaitedOutcome.challengeVisible && !verificationError);
    humanVerificationRequired = awaitedOutcome.challengeVisible || humanVerificationRequired;
  }

  const screenshotPath = await capturePageScreenshot(
    page,
    options.jobId,
    submitted ? 'application-submitted' : 'application-submit-pending'
  );

  return {
    currentUrl: afterUrl,
    beforeUrl,
    beforeTitle,
    afterTitle,
    submitButton: {
      text: cleanString(button?.text),
      selector: button?.selector || null
    },
    navigationObserved,
    humanVerificationRequired,
    humanVerificationCleared,
    successTextMatched,
    stillHasActionableSubmit: submissionState.stillHasActionableSubmit,
    verificationError: verificationError || null,
    timedOutWaitingForOutcome,
    pageClosed,
    confirmationText: pageText.slice(0, 2000),
    screenshotPath,
    discovery: postSubmitDiscovery,
    submitted
  };
}

async function executePlanAction(page, job, action, context = {}) {
  switch (action.actionType) {
    case 'verify_target_form':
      return executeVerifyTargetForm(page, job, action, context);
    case 'upload_resume':
      return executeUploadResume(page, action, context.discovery, context);
    case 'fill_field':
      return executeFillField(page, action, context.discovery, context);
    case 'review_before_submit':
      return executeReviewBeforeSubmit(page, action, context.discovery, context);
    default:
      throw new Error(`Unsupported executor action type: ${action.actionType}`);
  }
}

function buildActionQueue(plan) {
  const orderedActions = [...(plan.actions || [])].sort((left, right) => left.stepOrder - right.stepOrder);
  const nextActionIndex = orderedActions.findIndex((action) => ['pending', 'in_progress', 'blocked'].includes(action.status));
  if (nextActionIndex === -1) {
    return [];
  }

  const replayPrefix = orderedActions
    .slice(0, nextActionIndex)
    .filter((action) => action.status === 'completed' && SAFE_REPLAY_ACTION_TYPES.has(action.actionType))
    .map((action) => ({ ...action, replay: true }));
  const remainingActions = orderedActions.slice(nextActionIndex).map((action) => ({ ...action, replay: false }));

  return [...replayPrefix, ...remainingActions];
}

async function runAutomaticPlan(page, job, plan, options = {}) {
  const actionQueue = buildActionQueue(plan);
  let discovery = null;
  let freshActionCount = 0;
  const results = [];

  for (const action of actionQueue) {
    if (!action.replay && action.status === 'blocked') {
      return {
        status: 'blocked',
        results,
        blocker: {
          actionId: action.id,
          actionType: action.actionType,
          message: `Action ${action.id} is blocked and requires manual intervention.`
        }
      };
    }

    const meta = { replay: Boolean(action.replay) };
    if (!meta.replay && Number.isFinite(options.maxActions) && options.maxActions > 0 && freshActionCount >= options.maxActions) {
      return {
        status: 'paused',
        results,
        blocker: {
          actionId: action.id,
          actionType: action.actionType,
          message: `Execution paused after reaching the max action limit of ${options.maxActions}.`
        }
      };
    }

    if (options.onActionStart) {
      await options.onActionStart(action, meta);
    }

    try {
      const result = await executePlanAction(page, job, action, {
        ...options,
        discovery
      });
      discovery = result.discovery || discovery;
      results.push({
        actionId: action.id,
        actionType: action.actionType,
        replay: meta.replay,
        ...result
      });

      if (!meta.replay) {
        freshActionCount += 1;
      }

      if (options.onActionSuccess) {
        await options.onActionSuccess(action, result, meta);
      }

      if (result.blocked) {
        return {
          status: 'blocked',
          results,
          blocker: {
            actionId: action.id,
            actionType: action.actionType,
            message: 'Required fields are still missing before the submit gate.',
            details: result.verification
          }
        };
      }

      if (!meta.replay && action.actionType === 'review_before_submit') {
        return {
          status: 'ready_to_submit',
          results,
          discovery
        };
      }
    } catch (error) {
      const screenshotPath = await capturePageScreenshot(page, options.jobId, `action-${action.id}-failure`);
      if (options.onActionFailure) {
        await options.onActionFailure(
          action,
          error,
          {
            currentUrl: page.url(),
            screenshotPath,
            discovery
          },
          meta
        );
      }

      return {
        status: 'blocked',
        results,
        blocker: {
          actionId: action.id,
          actionType: action.actionType,
          message: error.message,
          summary: error.diagnostics?.summary || null,
          screenshotPath,
          details: error.diagnostics || null
        }
      };
    }
  }

  return {
    status: 'done',
    results,
    discovery
  };
}

module.exports = {
  createBrowserExecutionSession,
  closeBrowserExecutionSession,
  navigateToApplicationPage,
  openApplicationSurface,
  capturePageScreenshot,
  discoverApplicationSurface,
  runAutomaticPlan,
  submitReadyApplication
};