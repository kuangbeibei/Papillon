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

// Find sale tiles and get their complete testid structure
const saleData = await page.evaluate(() => {
  const tiles = document.querySelectorAll('[data-testid="product-tile"]');
  const result = [];
  
  for (const tile of tiles) {
    // Check if it's a sale item (has special badge or hat text)
    const hasBadge = tile.querySelector('[data-testid="simple-fixed-price-specials"]') ||
                     tile.querySelector('[data-testid="half-price"]') ||
                     (tile.querySelector('[data-testid="product-hat"]')?.textContent?.trim() || '').length > 0;
    
    if (hasBadge && result.length < 3) {
      // Get all testids
      const testids = Array.from(tile.querySelectorAll('[data-testid]')).map(el => ({
        testid: el.getAttribute('data-testid'),
        text: el.textContent?.trim().substring(0, 80),
        tag: el.tagName
      }));
      
      const name = tile.querySelector('h2.product__title')?.textContent?.trim() || 
                   tile.querySelector('a.product__link')?.getAttribute('aria-label') || '';
      
      result.push({ name, testids, html: tile.outerHTML.substring(0, 3000) });
    }
  }
  
  return result;
});

console.log('\nSale tiles found:', saleData.length);
for (const item of saleData) {
  console.log(`\n=== ${item.name} ===`);
  console.log('Test IDs:');
  for (const t of item.testids) {
    console.log(`  [${t.testid}] <${t.tag}> "${t.text}"`);
  }
}

if (saleData.length > 0) {
  console.log('\n=== FIRST SALE TILE HTML ===');
  console.log(saleData[0].html);
}

await browser.close();
