import { chromium } from 'playwright';

const browser = await chromium.launch({ 
  headless: true,
  args: ['--disable-blink-features=AutomationControlled', '--no-sandbox']
});
const context = await browser.newContext({
  userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  viewport: { width: 1280, height: 800 },
  locale: 'en-AU',
  timezoneId: 'Australia/Sydney',
});
await context.addInitScript(() => {
  Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
});

const page = await context.newPage();

// Capture API responses after page load
const apiData = [];
page.on('response', async (response) => {
  const url = response.url();
  const ct = response.headers()['content-type'] || '';
  if (ct.includes('json') && (url.includes('api') || url.includes('graphql'))) {
    try {
      const text = await response.text();
      if (text.length > 500 && (text.includes('product') || text.includes('Product'))) {
        apiData.push({ url: url.substring(0, 120), preview: text.substring(0, 600) });
      }
    } catch(e) {}
  }
});

await page.goto('https://www.coles.com.au/search?q=milk', { waitUntil: 'domcontentloaded', timeout: 30000 });
await page.waitForTimeout(15000);

console.log('API calls captured:', apiData.length);
for (const d of apiData.slice(0, 3)) {
  console.log('\nURL:', d.url);
  console.log('Preview:', d.preview.substring(0, 400));
  console.log('---');
}

// Extract products from page
const products = await page.evaluate(() => {
  const results = [];
  
  // Try finding product tiles  
  const tiles = document.querySelectorAll('[data-testid="product-tile"]');
  tiles.forEach(tile => {
    const nameEl = tile.querySelector('[data-testid="product-name"]') || tile.querySelector('h2') || tile.querySelector('[class*="name"]');
    const priceEl = tile.querySelector('[class*="price"] [class*="value"]') || tile.querySelector('[class*="price"]');
    const wasEl = tile.querySelector('[class*="was"]') || tile.querySelector('[class*="savePrice"]');
    
    if (nameEl) {
      results.push({
        name: nameEl.textContent?.trim(),
        price: priceEl?.textContent?.trim(),
        was: wasEl?.textContent?.trim(),
      });
    }
  });
  return results.slice(0, 5);
});

console.log('\nProducts found:', products.length);
for (const p of products) {
  console.log(JSON.stringify(p));
}

await browser.close();
