import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
});
const page = await context.newPage();

const apiUrls = [];
page.on('response', async (response) => {
  const url = response.url();
  const ct = response.headers()['content-type'] || '';
  if (ct.includes('json') && (url.includes('coles') || url.includes('search'))) {
    try {
      const text = await response.text();
      if (text.length > 100 && (text.includes('product') || text.includes('Product'))) {
        apiUrls.push({ url, status: response.status() });
        if (apiUrls.length <= 5) {
          console.log('API URL:', url);
          console.log('Preview:', text.substring(0, 300));
          console.log('---');
        }
      }
    } catch(e) {}
  }
});

await page.goto('https://www.coles.com.au/search?q=milk', { waitUntil: 'domcontentloaded', timeout: 30000 });
await page.waitForTimeout(6000);
await browser.close();
console.log('Total API URLs found:', apiUrls.length);
