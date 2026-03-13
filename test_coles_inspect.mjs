import { chromium } from 'playwright';
import fs from 'fs';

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
await page.waitForTimeout(15000);

// Check what's actually in the DOM
const domInfo = await page.evaluate(() => {
  // First, let's see how many products are on page
  const allByName = document.querySelectorAll('[data-testid]');
  const testids = new Set();
  allByName.forEach(el => {
    const testid = el.getAttribute('data-testid');
    if (testid) testids.add(testid);
  });
  
  // Get unique test IDs
  const uniqueIds = Array.from(testids).slice(0, 30);
  
  // Also get some class names  
  const divs = document.querySelectorAll('div[class]');
  const classes = new Set();
  divs.forEach(div => {
    div.className.split(' ').forEach(cls => {
      if (cls.includes('product') || cls.includes('tile')) classes.add(cls);
    });
  });
  
  return {
    testIds: uniqueIds,
    productClasses: Array.from(classes).slice(0, 20),
    bodyText: document.body.textContent.substring(0, 500)
  };
});

console.log('data-testid values:', domInfo.testIds);
console.log('\nProduct-related classes:', domInfo.productClasses);
console.log('\nBody text preview:', domInfo.bodyText.substring(0, 300));

// Save full page content
const content = await page.content();
fs.writeFileSync('/tmp/coles_full.html', content);
console.log('\nFull page saved, length:', content.length);

await browser.close();
