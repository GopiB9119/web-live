const path = require('path');
const { chromium } = require('playwright');

const jobUrl = 'https://job-boards.greenhouse.io/newrelic/jobs/5172407008';
const resumePath = path.resolve(process.cwd(), 'Vamsi_banoth_resume.pdf');
const shouldSubmit = process.argv.includes('--submit');
const inspectOnly = process.argv.includes('--inspect');
const debugPhone = process.argv.includes('--debug-phone');
const debugResidenceState = process.argv.includes('--debug-residence-state');

const candidate = {
  firstName: 'Vamsi',
  lastName: 'Banoth',
  preferredName: 'Vamsi',
  email: 'vamsib298@gmail.com',
  phone: '9390693988',
  country: 'India',
  state: 'Telangana',
  linkedin: 'https://www.linkedin.com/in/vamsib298/',
  employedByNewRelic: 'No',
  currentlyAtNewRelic: 'No',
  authorizedIndia: 'Yes',
  sponsorshipIndia: 'No',
  privacyConsent: 'Yes'
};

function clean(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function normalize(value) {
  return clean(value).toLowerCase();
}

function normalizeOptionText(value) {
  return normalize(value).replace(/\s+/g, ' ').trim();
}

function resultTemplate() {
  return {
    outcome: 'failed',
    currentUrl: jobUrl,
    confirmationText: null,
    blocker: null,
    unresolvedFields: [],
    notes: []
  };
}

async function collectPageState(page) {
  return page.evaluate(() => {
    const clean = (value) => String(value || '').replace(/\s+/g, ' ').trim();
    const form = document.querySelector('#application-form') || document.querySelector('form');
    const fields = form
      ? Array.from(form.querySelectorAll('input, textarea, select')).map((element) => {
          const type = clean(element.getAttribute('type') || element.tagName).toLowerCase();
          const isAriaHidden = element.getAttribute('aria-hidden') === 'true';
          const isHelperInput = element.tabIndex === -1 && !element.id && !element.getAttribute('name');
          const visible = Boolean(element.offsetParent || element.getClientRects().length) && !isAriaHidden && !isHelperInput;
          const required = element.required || element.getAttribute('aria-required') === 'true';
          const id = element.id || '';
          const name = element.getAttribute('name') || '';
          const label = (() => {
            if (id) {
              const direct = form.querySelector(`label[for="${id}"]`);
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

          const selector = id ? `#${id}` : name ? `[name="${name}"]` : element.tagName.toLowerCase();
          return {
            id,
            name,
            type,
            selector,
            label,
            visible,
            required,
            value: type === 'file' ? Array.from(element.files || []).map((file) => file.name).join(', ') : clean(element.value || '')
          };
        })
      : [];

    const bodyText = clean(document.body.innerText || '');
    return {
      title: document.title,
      url: location.href,
      formFound: Boolean(form),
      hasCaptcha: /captcha|human verification/i.test(bodyText),
      hasVerificationText: /verification code|enter code/i.test(bodyText),
      visibleFields: fields.filter((field) => field.visible),
      requiredFields: fields.filter((field) => field.visible && field.required)
    };
  });
}

async function readCompositeFieldValue(page, selector) {
  const locator = page.locator(selector).first();
  return locator.evaluate((element) => {
    const clean = (value) => String(value || '').replace(/\s+/g, ' ').trim();
    const wrapper = element.closest('fieldset, .select, .select-shell, .application-question, .question, .input-wrapper, label, .file-upload');
    const singleValue = clean(wrapper?.querySelector('.select__single-value')?.textContent || '');
    const hiddenValue = clean(wrapper?.querySelector('input[aria-hidden="true"]')?.value || '');
    return {
      inputValue: clean(element.value || ''),
      singleValue,
      hiddenValue,
      wrapperText: clean(wrapper?.textContent || ''),
      role: clean(element.getAttribute('role') || ''),
      ariaAutocomplete: clean(element.getAttribute('aria-autocomplete') || ''),
      ariaHaspopup: clean(element.getAttribute('aria-haspopup') || ''),
      tagName: clean(element.tagName || '').toLowerCase(),
      type: clean(element.getAttribute('type') || '').toLowerCase()
    };
  });
}

async function fillText(page, selector, value, options = {}) {
  const locator = page.locator(selector).first();
  await locator.waitFor({ state: 'attached', timeout: 20000 });
  await locator.scrollIntoViewIfNeeded();
  await locator.click({ force: true });
  await locator.fill('');
  await locator.type(String(value), { delay: 20 });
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

async function clickMatchingOption(page, targets) {
  const normalizedTargets = targets.map(normalizeOptionText).filter(Boolean);
  if (normalizedTargets.length === 0) {
    return false;
  }

  const options = page.locator('[role="option"]');
  const optionCount = await options.count().catch(() => 0);
  let partialIndex = -1;

  for (let index = 0; index < optionCount; index += 1) {
    const option = options.nth(index);
    if (!(await option.isVisible().catch(() => false))) {
      continue;
    }

    const text = normalizeOptionText(await option.innerText().catch(() => ''));
    if (!text) {
      continue;
    }

    if (normalizedTargets.includes(text)) {
      await option.click({ force: true });
      return true;
    }

    if (partialIndex === -1 && normalizedTargets.some((target) => text.includes(target) || target.includes(text))) {
      partialIndex = index;
    }
  }

  if (partialIndex >= 0) {
    await options.nth(partialIndex).click({ force: true });
    return true;
  }

  return false;
}

async function listVisibleOptions(page) {
  const options = page.locator('[role="option"]');
  const optionCount = await options.count().catch(() => 0);
  const visibleOptions = [];

  for (let index = 0; index < optionCount; index += 1) {
    const option = options.nth(index);
    if (!(await option.isVisible().catch(() => false))) {
      continue;
    }

    const text = clean(await option.innerText().catch(() => ''));
    if (text) {
      visibleOptions.push(text);
    }
  }

  return visibleOptions;
}

async function fillTextLike(page, selector, value, fallbacks = []) {
  const locator = page.locator(selector).first();
  await locator.waitFor({ state: 'attached', timeout: 20000 });
  const attempts = [value, ...fallbacks].filter(Boolean);

  for (const attempt of attempts) {
    await locator.scrollIntoViewIfNeeded();
    await locator.click({ force: true });
    await locator.fill('');
    await locator.type(String(attempt), { delay: 20 });
    await page.waitForTimeout(700);

    const clicked = await clickMatchingOption(page, [attempt, value]);
    await page.waitForTimeout(400);
    if (!clicked) {
      await locator.press('Tab').catch(() => null);
      await page.waitForTimeout(200);
    }

    const state = await readCompositeFieldValue(page, selector);
    const currentValue = clean(state.singleValue || state.inputValue || state.hiddenValue || '');
    const expected = normalize(attempt);
    const canonical = normalize(value);

    if (
      currentValue &&
      (normalize(currentValue) === expected ||
        normalize(currentValue).includes(expected) ||
        expected.includes(normalize(currentValue)) ||
        normalize(currentValue) === canonical ||
        normalize(currentValue).includes(canonical))
    ) {
      return currentValue;
    }
  }

  const finalState = await readCompositeFieldValue(page, selector).catch(() => ({}));
  const options = await listVisibleOptions(page).catch(() => []);
  throw new Error(
    `Selection did not stick for ${selector} using '${value}'. Final state: ${JSON.stringify(finalState)}. Visible options: ${JSON.stringify(options.slice(0, 20))}`
  );
}

async function selectPhoneCountry(page, countryName) {
  const input = page.locator('#country').first();
  await input.waitFor({ state: 'attached', timeout: 20000 });
  const queries = [countryName, '+91', '91'];

  for (const query of queries) {
    await input.scrollIntoViewIfNeeded();
    await input.click({ force: true });
    await input.fill('');
    await input.type(query, { delay: 20 });
    await page.waitForTimeout(1000);

    const clicked = await clickMatchingOption(page, ['India', 'India (+91)', '+91', countryName, query]);
    if (!clicked) {
      continue;
    }

    await page.waitForTimeout(500);
    await page.locator('#phone').click({ force: true }).catch(() => null);

    const state = await readCompositeFieldValue(page, '#country');
    if (!/india/i.test(state.inputValue) && !/india/i.test(state.singleValue) && !/\+91/.test(state.singleValue) && !/\+91/.test(state.wrapperText)) {
      continue;
    }

    return state;
  }

  const options = await listVisibleOptions(page).catch(() => []);
  const state = await readCompositeFieldValue(page, '#country');
  throw new Error(`Phone country did not verify as India. Current state: ${JSON.stringify(state)}. Visible options: ${JSON.stringify(options.slice(0, 20))}`);
}

async function uploadResume(page) {
  const locator = page.locator('#resume').first();
  const fileName = path.basename(resumePath);
  await locator.waitFor({ state: 'attached', timeout: 20000 });
  await locator.setInputFiles(resumePath);
  await page.waitForTimeout(3000);

  const verification = await page.evaluate((expectedName) => {
    const clean = (value) => String(value || '').replace(/\s+/g, ' ').trim();
    const input = document.querySelector('#resume');
    const wrapper = input?.closest('fieldset, .file-upload, .application-question, .question, .input-wrapper, label, div');
    const wrapperText = clean(wrapper?.textContent || '');
    const bodyText = clean(document.body.innerText || '');
    return {
      inputHasFiles: Boolean(input && input.files && input.files.length > 0),
      inputValue: clean(input?.value || ''),
      wrapperText,
      bodyText,
      bodyHasFileName: bodyText.includes(expectedName),
      wrapperHasFileName: wrapperText.includes(expectedName)
    };
  }, fileName);

  if (
    !verification.inputHasFiles &&
    !verification.bodyHasFileName &&
    !verification.wrapperHasFileName &&
    !/replace|remove|uploaded|attached/i.test(verification.wrapperText)
  ) {
    throw new Error(`Resume upload did not verify after setting the file input. State: ${JSON.stringify(verification)}`);
  }

  return verification;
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

        const wrapper = element.closest('fieldset, .select, .select-shell, .application-question, .question, .input-wrapper, label, .file-upload');
        const wrapperText = clean(wrapper?.textContent || '');

        if (!value && element.getAttribute('role') === 'combobox') {
          value = clean(wrapper?.querySelector('.select__single-value')?.textContent || '');
        }

        if (!value && type === 'file' && /replace|remove|uploaded|attached/i.test(wrapperText)) {
          value = wrapperText;
        }

        const label = (() => {
          if (id) {
            const direct = form.querySelector(`label[for="${id}"]`);
            if (direct) {
              return clean(direct.textContent);
            }
            const upload = document.getElementById(`upload-label-${id}`);
            if (upload) {
              return clean(upload.textContent);
            }
          }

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

async function fillSupportedFields(page, result) {
  try {
    const uploadState = await uploadResume(page);
    result.notes.push(`Resume upload verified: ${uploadState.inputHasFiles || uploadState.bodyHasFileName || uploadState.wrapperHasFileName}`);
  } catch (error) {
    result.notes.push(`Resume upload skipped after verification failure: ${clean(error.message)}`);
  }

  await fillText(page, '#first_name', candidate.firstName);
  await fillText(page, '#last_name', candidate.lastName);
  await fillText(page, '#preferred_name', candidate.preferredName);
  await fillText(page, '#email', candidate.email);
  await selectPhoneCountry(page, candidate.country);
  await fillText(page, '#phone', candidate.phone, { expectExact: false });
  await fillTextLike(page, '#question_15531234008', candidate.country);
  await fillTextLike(page, '#question_15531235008', candidate.state);
  await fillText(page, '#question_15531236008', candidate.linkedin, { expectExact: false });
  await fillTextLike(page, '#question_15531237008', candidate.employedByNewRelic);
  await fillTextLike(page, '#question_15531238008', candidate.currentlyAtNewRelic);
  await fillTextLike(page, '#question_15531239008', candidate.authorizedIndia, ['Yes']);
  await fillTextLike(page, '#question_15531240008', candidate.sponsorshipIndia, ['No']);
  await fillTextLike(page, '#question_15531241008', candidate.privacyConsent, ['Yes']);
}

async function run() {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const page = await browser.newPage();
  const result = resultTemplate();

  try {
    await page.goto(jobUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
    result.currentUrl = page.url();
    await page.locator('#application-form').waitFor({ state: 'visible', timeout: 30000 });

    const initialPageState = await collectPageState(page);
    if (inspectOnly) {
      console.log(
        JSON.stringify(
          {
            mode: 'inspect',
            jobUrl,
            resumePath,
            candidate,
            pageState: initialPageState
          },
          null,
          2
        )
      );
      return;
    }

    if (debugPhone) {
      const phoneInput = page.locator('#country').first();
      await phoneInput.waitFor({ state: 'attached', timeout: 20000 });
      await phoneInput.click({ force: true });
      await phoneInput.fill('India');
      await page.waitForTimeout(1500);
      console.log(
        JSON.stringify(
          {
            mode: 'debug-phone',
            currentUrl: page.url(),
            fieldState: await readCompositeFieldValue(page, '#country'),
            visibleOptions: await listVisibleOptions(page)
          },
          null,
          2
        )
      );
      return;
    }

    if (debugResidenceState) {
      const residence = page.locator('#question_15531234008').first();
      const state = page.locator('#question_15531235008').first();
      await residence.waitFor({ state: 'attached', timeout: 20000 });
      await residence.click({ force: true });
      await residence.fill('India');
      await page.waitForTimeout(1200);
      const residenceOptionsBefore = await listVisibleOptions(page);
      await clickMatchingOption(page, ['India']);
      await page.waitForTimeout(500);
      await state.click({ force: true });
      await page.waitForTimeout(500);
      const stateOptionsAfterClick = await listVisibleOptions(page);
      await state.press('ArrowDown').catch(() => null);
      await page.waitForTimeout(500);
      const stateOptionsAfterArrow = await listVisibleOptions(page);
      await state.fill('Telangana').catch(() => null);
      await page.waitForTimeout(800);
      const stateOptionsAfterType = await listVisibleOptions(page);
      console.log(
        JSON.stringify(
          {
            mode: 'debug-residence-state',
            currentUrl: page.url(),
            residenceState: await readCompositeFieldValue(page, '#question_15531234008'),
            stateState: await readCompositeFieldValue(page, '#question_15531235008'),
            residenceOptionsBefore,
            stateOptionsAfterClick,
            stateOptionsAfterArrow,
            stateOptionsAfterType
          },
          null,
          2
        )
      );
      return;
    }

    const verificationBeforeFill = await detectVerification(page);
    if (verificationBeforeFill) {
      result.outcome = 'verification_needed';
      result.blocker = verificationBeforeFill.text;
      return result;
    }

    if (initialPageState.hasCaptcha) {
      result.outcome = 'blocked';
      result.blocker = 'CAPTCHA or human verification is present.';
      return result;
    }

    await fillSupportedFields(page, result);

    const requiredFields = await scanRequiredFields(page);
    const supportedRequiredIds = new Set([
      'first_name',
      'last_name',
      'email',
      'country',
      'phone',
      'question_15531234008',
      'question_15531235008',
      'question_15531237008',
      'question_15531238008',
      'question_15531239008',
      'question_15531240008',
      'question_15531241008'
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
      result.blocker = unsupportedFields.map((field) => clean(field.label || field.id || field.name)).join('; ');
      result.unresolvedFields = unsupportedFields.map((field) => clean(field.label || field.id || field.name));
      return result;
    }

    if (unresolvedFields.length > 0) {
      result.outcome = 'failed';
      result.blocker = `Required fields remained unresolved after fill: ${unresolvedFields.map((field) => clean(field.label || field.id || field.name)).join('; ')}`;
      result.unresolvedFields = unresolvedFields.map((field) => clean(field.label || field.id || field.name));
      return result;
    }

    result.notes.push('All visible required fields were filled and verified.');

    if (!shouldSubmit) {
      result.outcome = 'failed';
      result.blocker = 'dry_run_ready';
      return result;
    }

    const verificationBeforeSubmit = await detectVerification(page);
    if (verificationBeforeSubmit) {
      result.outcome = 'verification_needed';
      result.blocker = verificationBeforeSubmit.text;
      return result;
    }

    const submitButton = page.getByRole('button', { name: /submit application/i }).first();
    await submitButton.waitFor({ state: 'visible', timeout: 20000 });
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
    const confirmationMatch = bodyText.match(/(application submitted|thank you for applying|your application has been received|we have received your application|your application was submitted)/i);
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
      result.blocker = `Submit attempt returned unresolved required fields: ${stillUnresolved.map((field) => clean(field.label || field.id || field.name)).join('; ')}`;
      result.unresolvedFields = stillUnresolved.map((field) => clean(field.label || field.id || field.name));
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
    result.blocker = clean(error.message);
    return result;
  } finally {
    await browser.close().catch(() => null);
  }
}

run()
  .then((result) => {
    if (result) {
      console.log(JSON.stringify(result, null, 2));
    }
  })
  .catch((error) => {
    console.error(
      JSON.stringify(
        {
          outcome: 'failed',
          currentUrl: jobUrl,
          confirmationText: null,
          blocker: clean(error.message),
          unresolvedFields: [],
          notes: []
        },
        null,
        2
      )
    );
    process.exit(1);
  });