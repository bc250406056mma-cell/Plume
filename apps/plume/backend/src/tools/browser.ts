import { chromium } from 'playwright';

export interface BrowserInspection {
  url: string;
  viewport: 'desktop' | 'mobile';
  result: string;
  image: string;
}

export async function inspectBrowser(rawUrl: string, rawViewport = 'desktop'): Promise<BrowserInspection> {
  const input = String(rawUrl || '').trim();
  if (!input) throw new Error('browser_inspect requires url="http://localhost:5173"');

  let target: URL;
  try {
    target = new URL(input);
  } catch {
    throw new Error(`browser_inspect received an invalid URL: ${input}`);
  }
  if (target.protocol !== 'http:' && target.protocol !== 'https:') {
    throw new Error('browser_inspect only supports http and https URLs');
  }

  const viewport = rawViewport.trim().toLowerCase() === 'mobile' ? 'mobile' : 'desktop';
  const size = viewport === 'mobile'
    ? { width: 390, height: 844 }
    : { width: 1440, height: 960 };
  const browser = await chromium.launch({ channel: 'msedge', headless: true })
    .catch(() => chromium.launch({ headless: true }));

  try {
    const page = await browser.newPage({
      viewport: size,
      deviceScaleFactor: 1,
      ...(viewport === 'mobile' ? { isMobile: true, hasTouch: true } : {}),
    });
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(`page error: ${error.message}`));
    page.on('console', message => {
      if (message.type() === 'error') errors.push(`console error: ${message.text()}`);
    });

    const response = await page.goto(target.href, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await page.locator('body').waitFor({ state: 'visible', timeout: 15_000 });
    await page.waitForTimeout(700);

    const title = await page.title();
    const bodyText = (await page.locator('body').innerText({ timeout: 5_000 })).trim().slice(0, 4_000);
    const screenshot = await page.screenshot({ type: 'jpeg', quality: 72, fullPage: false });
    const status = response ? `HTTP ${response.status()}` : 'navigation completed without a response';
    const diagnostics = errors.length ? `\nBrowser errors:\n- ${errors.slice(0, 12).join('\n- ')}` : '\nBrowser errors: none';
    return {
      url: page.url(),
      viewport,
      result: `Inspected ${page.url()} at ${size.width}x${size.height} (${status}).\nTitle: ${title || '(no title)'}\nVisible page text:\n${bodyText || '(empty)'}${diagnostics}`,
      image: `data:image/jpeg;base64,${screenshot.toString('base64')}`,
    };
  } finally {
    await browser.close();
  }
}
