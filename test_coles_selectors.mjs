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
await page.waitForTimeout(15000);

// Full product extraction with all discount info
const products = await page.evaluate(() => {
  const results = [];
  const tiles = document.querySelectorAll('[data-testid="product-tile"]');
  
  tiles.forEach(tile => {
    // Get inner HTML structure for a first tile to understand it
    const name = tile.querySelector('[data-testid="product-name"]')?.textContent?.trim() || '';
    
    // Price
    const priceValue = tile.querySelector('.price__value')?.textContent?.trim() || '';
    const priceWas = tile.querySelector('.price__was')?.textContent?.trim() || '';
    const savingText = tile.querySelector('.price__saving')?.textContent?.trim() || '';
    
    // Promo badge/hat
    const promoHat = tile.querySelector('.product-hat__title')?.textContent?.trim() || '';
    
    // Link
    const link = tile.querySelector('a')?.href || '';
    
    // Was price check
    const isOnSale = !!priceWas || !!promoHat || !!savingText;
    
    if (name && priceValue) {
      results.push({ name, priceValue, priceWas, savingText, promoHat, link: link.substring(0, 80), isOnSale });
    }
  });
  
  return { count: tiles.length, products: results.slice(0, 20) };
});

console.log('Total tiles:', products.count);
console.log('\nAll extracted products:');
for (const p of products.products) {
  const onSale = p.isOnSale ? '🔴 ON SALE' : '  normal';
  console.log(`${onSale} | ${p.name} | ${p.priceValue} | was: ${p.priceWas} | saving: ${p.savingText} | promo: ${p.promoHat}`);
}

// Also check: what does a sale tile's HTML look like?
const sampleTile = await page.evaluate(() => {
  const tiles = document.querySelectorAll('[data-testid="product-tile"]');
  for (const tile of tiles) {
    if (tile.querySelector('.price__was') || tile.querySelector('.product-hat__title')) {
      return tile.innerHTML.substring(0, 2000);
    }
  }
  return 'No sale tile found';
});
console.log('\nSample sale tile HTML:\n', sampleTile.substring(0, 1500));

await browser.close();
