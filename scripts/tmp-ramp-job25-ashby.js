const { chromium } = require('playwright');

const jobUrl = 'https://jobs.ashbyhq.com/ramp/9320454f-f2ca-4c19-82d2-b51b8d75fd3a';

function clean(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

async function waitForApplicationFields(page) {
  await page.waitForFunction(
    () => {
      const elements = Array.from(document.querySelectorAll('input, textarea, select'));
      return elements.some((element) => {
        const type = String(element.getAttribute('type') || '').toLowerCase();
        if (type === 'hidden') {
          return false;
        }

        const style = window.getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
      });
    },
    { timeout: 20000 }
  );
}

async function collectState(page) {
  return page.evaluate(() => {
    const clean = (value) => String(value || '').replace(/\s+/g, ' ').trim();
    const isVisible = (element) => {
      const style = window.getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
    };
    const labelFor = (element) => {
      const labels = [];

      if (element.labels) {
        for (const label of element.labels) {
          const text = clean(label.textContent);
          if (text) {
            labels.push(text);
          }
        }
      }

      const parentLabel = element.closest('label');
      if (parentLabel) {
        const text = clean(parentLabel.textContent);
        if (text) {
          labels.push(text);
        }
      }

      const fieldset = element.closest('fieldset');
      if (fieldset) {
        const legend = fieldset.querySelector('legend');
        const text = clean(legend?.textContent || '');
        if (text) {
          labels.push(text);
        }
      }

      const describedBy = clean(element.getAttribute('aria-describedby') || '');
      if (describedBy) {
        for (const id of describedBy.split(/\s+/)) {
          const node = document.getElementById(id);
          const text = clean(node?.textContent || '');
          if (text) {
            labels.push(text);
          }
        }
      }

      return clean(labels.join(' '));
    };
    const selectorFor = (element) => {
      if (element.id) {
        return `#${element.id}`;
      }

      const name = clean(element.getAttribute('name') || '');
      if (name) {
        return `${element.tagName.toLowerCase()}[name="${name}"]`;
      }

      return element.tagName.toLowerCase();
    };
    const valueFor = (element) => {
      const tagName = element.tagName.toLowerCase();
      const type = clean(element.getAttribute('type') || '').toLowerCase();

      if (type === 'file') {
        return Array.from(element.files || []).map((file) => file.name).join(', ');
      }

      if (type === 'checkbox' || type === 'radio') {
        return element.checked ? clean(element.value || 'checked') : '';
      }

      if (tagName === 'select') {
        return clean(Array.from(element.selectedOptions || []).map((option) => option.textContent || '').join(', '));
      }

      return clean(element.value || '');
    };

    const fields = Array.from(document.querySelectorAll('input, textarea, select'))
      .filter((element) => clean(element.getAttribute('type') || '').toLowerCase() !== 'hidden')
      .map((element) => ({
        tagName: element.tagName.toLowerCase(),
        type: clean(element.getAttribute('type') || (element.tagName.toLowerCase() === 'textarea' ? 'textarea' : 'text')).toLowerCase(),
        id: clean(element.id || ''),
        name: clean(element.getAttribute('name') || ''),
        placeholder: clean(element.getAttribute('placeholder') || ''),
        ariaLabel: clean(element.getAttribute('aria-label') || ''),
        label: labelFor(element),
        selector: selectorFor(element),
        required: Boolean(element.required || element.getAttribute('aria-required') === 'true'),
        disabled: Boolean(element.disabled),
        visible: isVisible(element),
        value: valueFor(element)
      }))
      .filter((field) => field.visible);

    const buttons = Array.from(document.querySelectorAll('button, a, input[type="button"], input[type="submit"]'))
      .map((element) => ({
        tagName: element.tagName.toLowerCase(),
        text: clean(element.textContent || element.value || ''),
        href: element.tagName.toLowerCase() === 'a' ? clean(element.href || '') : '',
        type: clean(element.getAttribute('type') || ''),
        visible: isVisible(element),
        disabled: Boolean(element.disabled)
      }))
      .filter((button) => button.visible);

    const bodyText = clean(document.body.innerText || '');
    return {
      url: window.location.href,
      title: document.title,
      fields,
      requiredFields: fields.filter((field) => field.required),
      buttons,
      hasCaptcha: /captcha|hcaptcha|recaptcha|verify you are human|human verification/i.test(bodyText),
      hasVerificationCode: /verification code|enter code/i.test(bodyText)
    };
  });
}

async function run() {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1200 } });
  const result = {
    url: jobUrl,
    title: null,
    beforeApply: null,
    afterApply: null,
    error: null
  };

  try {
    await page.goto(jobUrl, { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => null);
    result.title = await page.title();
    result.beforeApply = await collectState(page);

    const applyButton = page.getByRole('button', { name: /apply for this job/i }).first();
    await applyButton.waitFor({ state: 'visible', timeout: 20000 });
    await applyButton.click();
    await waitForApplicationFields(page);
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => null);
    result.afterApply = await collectState(page);
  } catch (error) {
    result.error = error.message;
    result.afterApply = await collectState(page).catch(() => null);
  } finally {
    await browser.close();
  }

  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
}

run().catch((error) => {
  process.stderr.write(`${clean(error.message)}\n`);
  process.exit(1);
});