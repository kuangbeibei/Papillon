import { chromium } from 'playwright';

const browser = await chromium.launch({ 
  headless: true,
  args: ['--disable-blink-features=AutomationControlled', '--no-sandbox']
});
const context = await browser.newContext({
  userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  viewport: { width: 1280, height: 800 },
  locale: 'en-AU',
});
await context.addInitScript(() => {
  Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
});

const page = await context.newPage();

// Try homepage first to get a session/cookie
console.log('Step 1: Visit homepage to get session...');
await page.goto('https://www.coles.com.au', { waitUntil: 'domcontentloaded', timeout: 30000 });
await page.waitForTimeout(20000);

const homeTitle = await page.title();
console.log('Homepage title:', homeTitle);

if (!homeTitle.includes('Pardon')) {
  // Try search after getting session
  console.log('\nStep 2: Navigate to search...');
  await page.goto('https://www.coles.com.au/search?q=milk', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(10000);
  
  const searchTitle = await page.title();
  console.log('Search title:', searchTitle);
  
  const count = await page.evaluate(() => document.querySelectorAll('[class*="product"]').length);
  console.log('Product elements:', count);
} else {
  console.log('❌ Homepage blocked too');
}

await browser.close();
