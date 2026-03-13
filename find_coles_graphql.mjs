import { chromium } from 'playwright';
import fs from 'fs';

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
});
const page = await context.newPage();

// Capture response body
page.on('response', async (response) => {
  const url = response.url();
  const status = response.status();
  console.log(`[${status}] ${url.substring(0, 80)}`);
  if (url.includes('coles.com.au/search')) {
    try {
      const text = await response.text();
      fs.writeFileSync('/tmp/coles_response.html', text);
      console.log('Saved response, length:', text.length);
    } catch(e) { console.log('Error:', e.message); }
  }
});

await page.goto('https://www.coles.com.au/search?q=milk', { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(3000);

// Now try to extract product data from page
const products = await page.evaluate(() => {
  // Look for JSON-LD data
  const scripts = Array.from(document.querySelectorAll('script[type="application/json"]'));
  return scripts.map(s => s.textContent?.substring(0, 200));
});
console.log('JSON scripts found:', products.length);
if (products.length > 0) console.log(products[0]);

// Check for __NEXT_DATA__
const nextData = await page.evaluate(() => {
  const el = document.getElementById('__NEXT_DATA__');
  return el ? el.textContent?.substring(0, 1000) : null;
});
if (nextData) console.log('__NEXT_DATA__:', nextData);

// Check actual page title to confirm we're on the right page
const title = await page.title();
console.log('Page title:', title);

await browser.close();
