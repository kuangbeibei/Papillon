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

// Step 1: Visit homepage to establish session (bypass Imperva)
console.log('Step 1: Visiting homepage...');
await page.goto('https://www.coles.com.au', { waitUntil: 'domcontentloaded', timeout: 30000 });
await page.waitForTimeout(20000);
console.log('Homepage title:', await page.title());

// Step 2: Search for products
console.log('\nStep 2: Searching for milk...');
await page.goto('https://www.coles.com.au/search/products?q=milk', { waitUntil: 'domcontentloaded', timeout: 30000 });
await page.waitForTimeout(5000);
console.log('Search title:', await page.title());

// Get all product info including the first sale item's HTML
const data = await page.evaluate(() => {
  const tiles = document.querySelectorAll('[data-testid="product-tile"]');
  
  // First, find an "on sale" tile for HTML inspection
  let saleTileHtml = '';
  for (const tile of tiles) {
    const tileText = tile.textContent || '';
    if (tileText.includes('was') || tileText.includes('Was') || tileText.includes('HALF') || tileText.includes('Save')) {
      saleTileHtml = tile.innerHTML.substring(0, 3000);
      break;
    }
  }
  
  // Extract all products
  const products = [];
  tiles.forEach(tile => {
    const name = tile.querySelector('[data-testid="product-name"]')?.textContent?.trim() || '';
    if (!name) return;
    
    // Try to find price
    let priceText = '';
    const priceEl = tile.querySelector('.price__value') || 
                    tile.querySelector('[class*="price__value"]') ||
                    tile.querySelector('[class*="price"][class*="value"]');
    if (priceEl) priceText = priceEl.textContent?.trim() || '';
    
    // All the text content of all elements with 'price' in class
    const allPriceEls = tile.querySelectorAll('[class*="price"]');
    const priceClassInfo = Array.from(allPriceEls).slice(0, 5).map(el => ({
      cls: el.className,
      text: el.textContent?.trim().substring(0, 50)
    }));
    
    products.push({ name, priceText, priceClassInfo });
  });
  
  return { count: tiles.length, saleTileHtml, products: products.slice(0, 10) };
});

console.log(`\nFound ${data.count} product tiles`);
console.log('\nFirst 10 products:');
for (const p of data.products) {
  console.log(`  Name: ${p.name}`);
  console.log(`  Price el: ${p.priceText}`);
  console.log(`  Price classes:`, JSON.stringify(p.priceClassInfo));
  console.log('');
}

if (data.saleTileHtml) {
  console.log('\n=== SALE TILE HTML ===');
  console.log(data.saleTileHtml.substring(0, 2000));
}

await browser.close();
