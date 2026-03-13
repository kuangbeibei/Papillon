import { chromium } from 'playwright';
import fs from 'fs';

const browser = await chromium.launch({ 
  headless: true,
  args: [
    '--disable-blink-features=AutomationControlled',
    '--disable-features=IsolateOrigins,site-per-process',
    '--no-sandbox',
  ]
});
const context = await browser.newContext({
  userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  viewport: { width: 1280, height: 800 },
  locale: 'en-AU',
  timezoneId: 'Australia/Sydney',
  javaScriptEnabled: true,
});

// Override webdriver property
await context.addInitScript(() => {
  Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
});

const page = await context.newPage();

const responses = [];
page.on('response', async (response) => {
  const url = response.url();
  const status = response.status();
  responses.push({ url: url.substring(0, 80), status });
});

console.log('Loading Coles search with Imperva bypass attempt...');
try {
  await page.goto('https://www.coles.com.au/search?q=milk', { 
    waitUntil: 'domcontentloaded',
    timeout: 30000 
  });
} catch(e) {
  console.log('Initial load:', e.message);
}

// Wait for Imperva challenge to resolve
console.log('Waiting 15s for Imperva challenge...');
await page.waitForTimeout(15000);

const title = await page.title();
console.log('Page title after wait:', title);

// Check if we passed the challenge
const url = page.url();
console.log('Current URL:', url);

// Get page content
const content = await page.content();
if (content.includes('Pardon Our Interruption')) {
  console.log('❌ Still blocked by Imperva');
} else {
  console.log('✅ Passed Imperva challenge!');
  // Try to find products
  const products = await page.evaluate(() => {
    const items = document.querySelectorAll('[class*="product"]');
    return items.length;
  });
  console.log('Product elements found:', products);
  fs.writeFileSync('/tmp/coles_passed.html', content.substring(0, 5000));
}

console.log('Total responses:', responses.length);
await browser.close();
