const path = require('path');
const { chromium } = require('playwright');

const jobUrl = 'https://job-boards.greenhouse.io/opentable/jobs/8387657002';
const resumePath = path.resolve(process.cwd(), 'Vamsi_banoth_resume.pdf');
const coverLetterPath = path.resolve(process.cwd(), 'data/cover-letters/job-11-opentable-engineer-ii-backend.txt');
const shouldSubmit = process.argv.includes('--submit');

const candidate = {
  firstName: 'Vamsi',
  lastName: 'Banoth',
  email: 'vamsib298@gmail.com',
  phone: '9390693988',
  country: 'India',
  cityLocation: 'Hyderabad, Telangana, India',
  cityLocationFallbacks: ['Hyderabad, Telangana', 'Hyderabad'],
  currentResidence: 'India',
  linkedin: 'https://www.linkedin.com/in/vamsib298/',
  sponsorship: 'No',
  deloitteEmployee: 'No',
  deloitteFamily: 'No',
  minSalary: '10 LPA',
  noticeDays: '15'
};

function clean(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function normalize(value) {
  return clean(value).toLowerCase();
}

async function readCompositeFieldValue(page, selector) {
  const locator = page.locator(selector).first();
  return locator.evaluate((element) => {
    const clean = (value) => String(value || '').replace(/\s+/g, ' ').trim();
    const wrapper = element.closest('fieldset, .select, .select-shell, .application-question, .question, .input-wrapper');
    const singleValue = clean(wrapper?.querySelector('.select__single-value')?.textContent || '');
    const hiddenValue = clean(wrapper?.querySelector('input[aria-hidden="true"]')?.value || '');
    return {
      inputValue: clean(element.value || ''),
      singleValue,
      hiddenValue,
      wrapperText: clean(wrapper?.textContent || '')
    };
  });
}

async function fillText(page, selector, value, options = {}) {
  const locator = page.locator(selector).first();
  await locator.waitFor({ state: 'attached', timeout: 20000 });
  await locator.scrollIntoViewIfNeeded();
  await locator.click({ force: true });
  await locator.fill('');
  await locator.type(String(value), { delay: 15 });
  await page.waitForTimeout(250);
  const currentValue = clean(await locator.inputValue().catch(() => locator.evaluate((element) => element.value || '')));

  if (!currentValue) {
    throw new Error(`No value present after filling ${selector}.`);
  }

  if (options.expectExact !== false) {
    const expected = normalize(value);
    const actual = normalize(currentValue);
    if (!(actual === expected || actual.includes(expected) || expected.includes(actual))) {
      throw new Error(`Value mismatch for ${selector}. Expected '${value}', got '${currentValue}'.`);
    }
  }

  return currentValue;
}

async function selectCombo(page, selector, value, fallbacks = []) {
  const locator = page.locator(selector).first();
  await locator.waitFor({ state: 'attached', timeout: 20000 });
  const attempts = [value, ...fallbacks].filter(Boolean);

  for (const attempt of attempts) {
    await locator.scrollIntoViewIfNeeded();
    await locator.click({ force: true });
    await locator.fill('');
    await locator.type(String(attempt), { delay: 20 });
    await page.waitForTimeout(700);
    await locator.press('ArrowDown').catch(() => null);
    await page.waitForTimeout(200);
    await locator.press('Enter').catch(() => null);

    await page.waitForTimeout(600);
    const state = await readCompositeFieldValue(page, selector);
    const currentValue = clean(state.inputValue || state.singleValue || state.hiddenValue || '');
    const expected = normalize(attempt);
    const actual = normalize(currentValue);
    if (currentValue && (actual === expected || actual.includes(expected) || expected.includes(actual) || actual.includes(normalize(value).split(',')[0]))) {
      return currentValue;
    }
  }

  throw new Error(`Selection did not stick for ${selector} using '${value}'.`);
}

async function selectPhoneCountry(page, countryName) {
  const input = page.locator('#country').first();
  await input.waitFor({ state: 'attached', timeout: 20000 });
  await input.scrollIntoViewIfNeeded();
  await input.click({ force: true });
  await input.type(countryName, { delay: 20 });
  await page.waitForTimeout(500);
  await input.press('ArrowDown').catch(() => null);
  await page.waitForTimeout(200);
  await input.press('Enter').catch(() => null);
  await page.waitForTimeout(300);
  await page.locator('#phone').click({ force: true }).catch(() => null);

  await page.waitForTimeout(500);
  const state = await readCompositeFieldValue(page, '#country');
  if (!/india/i.test(state.inputValue) && !/india/i.test(state.singleValue) && !/\+91/.test(state.singleValue) && !/\+91/.test(state.wrapperText)) {
    throw new Error(`Phone country did not verify as India. Current state: ${JSON.stringify(state)}`);
  }

  return state;
}

async function selectCandidateLocation(page, locationQuery, exactLocationText) {
  const input = page.locator('#candidate-location').first();
  await input.waitFor({ state: 'attached', timeout: 20000 });
  await input.scrollIntoViewIfNeeded();
  await input.click({ force: true });
  await input.fill('');
  await input.type(locationQuery, { delay: 20 });
  await page.waitForTimeout(1500);

  const exactOption = page.locator('[role="option"]').filter({ hasText: exactLocationText }).first();
  if ((await exactOption.count().catch(() => 0)) === 0 || !(await exactOption.isVisible().catch(() => false))) {
    throw new Error(`Location option '${exactLocationText}' was not visible after querying '${locationQuery}'.`);
  }

  await exactOption.click({ force: true });
  await page.waitForTimeout(500);

  const state = await readCompositeFieldValue(page, '#candidate-location');
  if (!/hyderabad, telangana, india/i.test(state.singleValue || state.inputValue || '')) {
    throw new Error(`Candidate location did not verify correctly. Current state: ${JSON.stringify(state)}`);
  }

  return state;
}

async function checkBox(page, selector) {
  const locator = page.locator(selector).first();
  await locator.waitFor({ state: 'attached', timeout: 20000 });
  await locator.scrollIntoViewIfNeeded();
  if (!(await locator.isChecked().catch(() => false))) {
    await locator.check({ force: true });
  }

  if (!(await locator.isChecked().catch(() => false))) {
    throw new Error(`Checkbox did not stay checked for ${selector}.`);
  }
}

async function verifySelectedFile(page, selector, expectedFileName) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const state = await page.evaluate((currentSelector) => {
      const element = document.querySelector(currentSelector);
      return {
        present: Boolean(element),
        filesLength: element && element.files ? element.files.length : 0,
        value: element ? element.value || '' : ''
      };
    }, selector);

    if (state.present && state.filesLength > 0 && normalize(state.value).includes(normalize(expectedFileName))) {
      return state;
    }

    await page.waitForTimeout(400);
  }

  throw new Error(`File input did not verify selection for '${expectedFileName}'.`);
}

async function uploadResume(page) {
  const locator = page.locator('#resume');
  await locator.waitFor({ state: 'attached', timeout: 20000 });
  await locator.setInputFiles(resumePath);
  await verifySelectedFile(page, '#resume', path.basename(resumePath));
}

async function uploadOptionalCoverLetter(page) {
  const locator = page.locator('#cover_letter');
  if ((await locator.count().catch(() => 0)) === 0) {
    return false;
  }

  await locator.waitFor({ state: 'attached', timeout: 20000 });
  await locator.setInputFiles(coverLetterPath);
  await verifySelectedFile(page, '#cover_letter', path.basename(coverLetterPath));
  return true;
}

async function scanRequiredFields(page) {
  return page.evaluate(() => {
    const clean = (value) => String(value || '').replace(/\s+/g, ' ').trim();
    const form = document.querySelector('#application-form') || document.querySelector('form');
    if (!form) {
      return [];
    }

    return Array.from(form.querySelectorAll('input, textarea, select'))
      .map((element) => {
        const type = clean(element.getAttribute('type') || element.tagName).toLowerCase();
        const isAriaHidden = element.getAttribute('aria-hidden') === 'true';
        const isHelperInput = element.tabIndex === -1 && !element.id && !element.getAttribute('name');
        const visible = Boolean(element.offsetParent || element.getClientRects().length) && !isAriaHidden && !isHelperInput;
        const required = element.required || element.getAttribute('aria-required') === 'true';
        const id = element.id || '';
        const name = element.getAttribute('name') || '';
        let value =
          type === 'file'
            ? Array.from(element.files || []).map((file) => file.name).join(', ')
            : type === 'checkbox' || type === 'radio'
              ? (element.checked ? clean(element.value || 'checked') : '')
              : clean(element.value || '');

        if (!value && element.getAttribute('role') === 'combobox') {
          const wrapper = element.closest('fieldset, .select, .select-shell, .application-question, .question, .input-wrapper');
          value = clean(wrapper?.querySelector('.select__single-value')?.textContent || '');
        }

        const label = (() => {
          if (id) {
            const escaped = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(id) : id;
            const direct = form.querySelector(`label[for="${escaped}"]`);
            if (direct) {
              return clean(direct.textContent);
            }
            const upload = document.getElementById(`upload-label-${id}`);
            if (upload) {
              return clean(upload.textContent);
            }
          }

          const wrapper = element.closest('label, fieldset, .application-question, .question, .file-upload');
          if (!wrapper) {
            return '';
          }

          const labelNode = wrapper.querySelector('label, legend, .upload-label');
          return clean(labelNode ? labelNode.textContent : wrapper.textContent).slice(0, 300);
        })();

        return {
          id,
          name,
          type,
          label,
          visible,
          required,
          value,
          checked: Boolean(element.checked)
        };
      })
      .filter((field) => field.required && field.visible);
  });
}

async function collectFormErrors(page) {
  const errorTexts = new Set();
  const selectors = ['[aria-invalid="true"]', '.field-error', '.error', '[data-testid*="error"]'];
  for (const selector of selectors) {
    const locator = page.locator(selector);
    const count = await locator.count().catch(() => 0);
    for (let index = 0; index < count; index += 1) {
      const text = clean(await locator.nth(index).innerText().catch(() => ''));
      if (text) {
        errorTexts.add(text);
      }
    }
  }

  return Array.from(errorTexts);
}

async function detectVerification(page) {
  const bodyText = normalize(await page.locator('body').innerText().catch(() => ''));
  const captchaCount = await page
    .locator('iframe[src*="captcha"], iframe[src*="hcaptcha"], .h-captcha, .g-recaptcha, [id*="captcha"], [class*="captcha"]')
    .count()
    .catch(() => 0);

  if (captchaCount > 0 || bodyText.includes('captcha') || bodyText.includes('human verification')) {
    return {
      type: 'captcha',
      text: 'CAPTCHA or human verification is present.'
    };
  }

  if (bodyText.includes('verification code') || bodyText.includes('enter code')) {
    if (bodyText.includes('email')) {
      return { type: 'email_code', text: 'Email verification code required.' };
    }
    if (bodyText.includes('sms') || bodyText.includes('text message') || bodyText.includes('phone')) {
      return { type: 'sms_code', text: 'SMS verification code required.' };
    }
    return { type: 'verification', text: 'Verification code required.' };
  }

  return null;
}

async function run() {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const page = await browser.newPage();
  const result = {
    outcome: 'failed',
    currentUrl: jobUrl,
    blocker: null,
    confirmationText: null,
    unresolvedFields: [],
    notes: []
  };

  try {
    await page.goto(jobUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
    result.currentUrl = page.url();
    await page.locator('#application-form').waitFor({ state: 'visible', timeout: 20000 });

    await uploadResume(page);
    if (await uploadOptionalCoverLetter(page)) {
      result.notes.push('Optional cover letter uploaded.');
    }
    await page.waitForTimeout(2500);

    await fillText(page, '#first_name', candidate.firstName);
    await fillText(page, '#last_name', candidate.lastName);
    await fillText(page, '#email', candidate.email);
    await selectPhoneCountry(page, candidate.country);
    await fillText(page, '#phone', candidate.phone, { expectExact: false });
    await selectCandidateLocation(page, 'Hyderabad', 'Hyderabad, Telangana, India');
    await checkBox(page, '[id="question_35009452002[]_220214339002"]');
    await selectCombo(page, '#question_35009453002', candidate.currentResidence);
    await fillText(page, '#question_35009454002', candidate.linkedin, { expectExact: false });
    await selectCombo(page, '#question_35009461002', candidate.deloitteEmployee);
    await selectCombo(page, '#question_35009462002', candidate.deloitteFamily);
    await fillText(page, '#question_35009463002', candidate.sponsorship, { expectExact: false });
    await fillText(page, '#question_35065209002', candidate.minSalary, { expectExact: false });
    await fillText(page, '#question_35065210002', candidate.noticeDays, { expectExact: false });

    const requiredFields = await scanRequiredFields(page);
    const supportedRequiredIds = new Set([
      'first_name',
      'last_name',
      'email',
      'country',
      'phone',
      'candidate-location',
      'resume',
      'question_35009452002[]_220214339002',
      'question_35009453002',
      'question_35009461002',
      'question_35009462002',
      'question_35009463002',
      'question_35065209002',
      'question_35065210002'
    ]);

    const unresolvedFields = requiredFields.filter((field) => {
      if (field.type === 'checkbox' || field.type === 'radio') {
        return !field.checked;
      }
      return !field.value;
    });

    const unsupportedFields = unresolvedFields.filter((field) => !supportedRequiredIds.has(field.id));
    if (unsupportedFields.length > 0) {
      result.outcome = 'unsupported_question';
      result.blocker = unsupportedFields.map((field) => JSON.stringify(field)).join('; ');
      result.unresolvedFields = unsupportedFields.map((field) => field.label || field.id || field.name);
      return result;
    }

    if (unresolvedFields.length > 0) {
      result.outcome = 'failed';
      result.blocker = `Required fields remained unresolved after fill: ${unresolvedFields.map((field) => field.label || field.id || field.name).join('; ')}`;
      result.unresolvedFields = unresolvedFields.map((field) => field.label || field.id || field.name);
      result.notes.push(...unresolvedFields.map((field) => JSON.stringify(field)));
      return result;
    }

    result.notes.push('All visible required fields were filled and verified.');

    if (!shouldSubmit) {
      result.outcome = 'failed';
      result.blocker = 'dry_run_ready';
      result.notes.push('Dry run completed without submitting.');
      return result;
    }

    const verificationBeforeSubmit = await detectVerification(page);
    if (verificationBeforeSubmit) {
      result.outcome = 'verification_needed';
      result.blocker = verificationBeforeSubmit.text;
      return result;
    }

    const submitButton = page.getByRole('button', { name: /submit application/i }).first();
    await submitButton.scrollIntoViewIfNeeded();
    await submitButton.click({ force: true });
    await page.waitForTimeout(6000);
    result.currentUrl = page.url();

    const verificationAfterSubmit = await detectVerification(page);
    if (verificationAfterSubmit) {
      result.outcome = 'verification_needed';
      result.blocker = verificationAfterSubmit.text;
      return result;
    }

    const bodyText = clean(await page.locator('body').innerText().catch(() => ''));
    const confirmationMatch = bodyText.match(/(application submitted|thank you for applying|your application has been received|we have received your application)/i);
    if (confirmationMatch) {
      result.outcome = 'submitted';
      result.confirmationText = confirmationMatch[0];
      result.notes.push('Submission confirmation detected on the page.');
      return result;
    }

    const errors = await collectFormErrors(page);
    const remainingRequired = await scanRequiredFields(page);
    const stillUnresolved = remainingRequired.filter((field) => {
      if (field.type === 'checkbox' || field.type === 'radio') {
        return !field.checked;
      }
      return !field.value;
    });

    if (stillUnresolved.length > 0) {
      result.outcome = 'failed';
      result.blocker = `Submit attempt returned unresolved required fields: ${stillUnresolved.map((field) => field.label || field.id || field.name).join('; ')}`;
      result.unresolvedFields = stillUnresolved.map((field) => field.label || field.id || field.name);
      result.notes.push(...errors.slice(0, 5));
      return result;
    }

    if (errors.length > 0) {
      result.outcome = 'failed';
      result.blocker = errors.slice(0, 5).join(' | ');
      return result;
    }

    result.outcome = 'failed';
    result.blocker = 'No confirmation text or explicit validation error was detected after submit.';
    return result;
  } catch (error) {
    result.currentUrl = page.url();
    result.blocker = error.message;
    return result;
  } finally {
    await browser.close().catch(() => null);
  }
}

run()
  .then((result) => {
    console.log(JSON.stringify(result, null, 2));
  })
  .catch((error) => {
    console.error(
      JSON.stringify(
        {
          outcome: 'failed',
          currentUrl: jobUrl,
          blocker: error.message,
          unresolvedFields: [],
          notes: []
        },
        null,
        2
      )
    );
    process.exit(1);
  });