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

console.log('Step 1: Homepage...');
await page.goto('https://www.coles.com.au', { waitUntil: 'domcontentloaded', timeout: 30000 });
await page.waitForTimeout(20000);

console.log('Step 2: Search...');
await page.goto('https://www.coles.com.au/search/products?q=milk', { waitUntil: 'domcontentloaded', timeout: 30000 });
await page.waitForTimeout(5000);

// Get full HTML of first tile
const tileInfo = await page.evaluate(() => {
  const tiles = document.querySelectorAll('[data-testid="product-tile"]');
  if (tiles.length === 0) return { count: 0, html: 'No tiles found' };
  
  // Get full HTML of first tile
  const firstTile = tiles[0];
  
  // Find all testids within a tile
  const testids = firstTile.querySelectorAll('[data-testid]');
  const testidList = Array.from(testids).map(el => ({
    testid: el.getAttribute('data-testid'),
    text: el.textContent?.trim().substring(0, 60),
    tag: el.tagName
  }));
  
  // Full HTML
  const html = firstTile.outerHTML.substring(0, 5000);
  
  return { count: tiles.length, testidList, html };
});

console.log('Tiles found:', tileInfo.count);
console.log('\nAll data-testids in first tile:');
for (const t of tileInfo.testidList) {
  console.log(`  [${t.testid}] <${t.tag}> "${t.text}"`);
}
console.log('\n=== FIRST TILE HTML (first 4000 chars) ===');
console.log(tileInfo.html);

await browser.close();
