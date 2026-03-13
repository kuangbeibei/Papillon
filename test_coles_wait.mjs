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

await page.goto('https://www.coles.com.au/search?q=milk', { waitUntil: 'domcontentloaded', timeout: 30000 });
console.log('Page loaded, waiting for Imperva to resolve...');

// Wait for either products to appear OR timeout
let passed = false;
for (let i = 0; i < 6; i++) {
  await page.waitForTimeout(5000);
  const title = await page.title();
  const url = page.url();
  console.log(`[${(i+1)*5}s] Title: "${title}", URL: ${url.substring(0, 60)}`);
  
  if (!title.includes('Pardon') && !url.includes('Pardon')) {
    const count = await page.evaluate(() => {
      return document.querySelectorAll('[class*="product"]').length;
    });
    console.log(`  Product elements: ${count}`);
    if (count > 10) {
      passed = true;
      break;
    }
  }
}

if (passed) {
  // Get actual structure
  const info = await page.evaluate(() => {
    const all = document.querySelectorAll('[class*="product"]');
    const classes = new Set();
    all.forEach(el => el.className.split(' ').forEach(c => c && classes.add(c)));
    
    // Check data-testids
    const testids = new Set();
    document.querySelectorAll('[data-testid]').forEach(el => {
      testids.add(el.getAttribute('data-testid'));
    });
    
    return {
      productClasses: Array.from(classes).slice(0, 20),
      testIds: Array.from(testids).slice(0, 20),
    };
  });
  console.log('\nProduct classes:', info.productClasses);
  console.log('Test IDs:', info.testIds);
} else {
  console.log('❌ Could not bypass Imperva after 30s');
}

await browser.close();
