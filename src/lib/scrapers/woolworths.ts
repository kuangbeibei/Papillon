import { chromium } from 'playwright'
import { BaseScraper } from './base'
import { db, schema } from '@/lib/db'
import { logger } from '@/lib/logger'
import type { ProductResult, Store } from '@/types'

export class WoolworthsScraper extends BaseScraper {
  store: Store = 'Woolworths'
  storeKey = 'woolworths'

  async discoverApiEndpoint(keyword: string): Promise<void> {
    logger.info({ store: this.store, keyword }, 'Discovering API endpoint via Playwright')
    const browser = await chromium.launch({ headless: true })
    try {
      const context = await browser.newContext({ userAgent: this.userAgent })
      const page = await context.newPage()

      let discoveredUrl = ''
      let discoveredHeaders: Record<string, string> = {}

      page.on('response', async (response) => {
        const url = response.url()
        if (
          (url.includes('/apis/') || url.includes('/api/')) &&
          url.includes('search') &&
          response.status() === 200
        ) {
          try {
            const json = await response.json()
            // Woolworths API typically returns Products array
            if (json?.Products || json?.SearchResults || json?.Bundles) {
              discoveredUrl = url
              const request = response.request()
              const reqHeaders = request.headers()
              discoveredHeaders = {
                'accept': reqHeaders['accept'] || 'application/json',
                'user-agent': reqHeaders['user-agent'] || this.userAgent,
              }
              for (const key of Object.keys(reqHeaders)) {
                if (key.startsWith('x-') || key === 'cookie' || key === 'authorization') {
                  discoveredHeaders[key] = reqHeaders[key]
                }
              }
              logger.info({ store: this.store, url: discoveredUrl }, 'API endpoint discovered')
            }
          } catch {
            // Not JSON, skip
          }
        }
      })

      const searchUrl = `https://www.woolworths.com.au/shop/search/products?searchTerm=${encodeURIComponent(keyword)}`
      await page.goto(searchUrl, { waitUntil: 'domcontentloaded', timeout: 30000 })
      await this.delay(5000) // Wait for XHR requests to fire

      if (discoveredUrl) {
        await db
          .insert(schema.apiEndpoints)
          .values({
            store: this.storeKey,
            endpointUrl: discoveredUrl,
            headers: JSON.stringify(discoveredHeaders),
            lastDiscoveredAt: new Date(),
            isWorking: true,
          })
          .onConflictDoUpdate({
            target: schema.apiEndpoints.store,
            set: {
              endpointUrl: discoveredUrl,
              headers: JSON.stringify(discoveredHeaders),
              lastDiscoveredAt: new Date(),
              isWorking: true,
            },
          })
      }
    } finally {
      await browser.close()
    }
  }

  async searchWithApi(
    keyword: string,
    endpoint: string,
    headers: Record<string, string>
  ): Promise<ProductResult[]> {
    logger.info({ store: this.store, keyword }, 'Searching via API')
    const url = endpoint.replace(/searchTerm=[^&]+/, `searchTerm=${encodeURIComponent(keyword)}`)
    const response = await this.fetchWithTimeout(url, { headers })

    if (response.status === 403 || response.status === 429) {
      throw new Error(`API returned ${response.status}`)
    }

    const json = await response.json()
    return this.parseApiResults(json)
  }

  private parseApiResults(json: Record<string, unknown>): ProductResult[] {
    const results: ProductResult[] = []
    const items =
      (json?.Products as Array<Record<string, unknown>>) ||
      ((json?.SearchResults as Record<string, unknown>)?.Products as Array<Record<string, unknown>>) ||
      (json?.Bundles as Array<Record<string, unknown>>) ||
      []

    for (const wrapper of items) {
      try {
        // Woolworths wraps each product in { Products: [{ ... }] }
        const item = (
          (wrapper.Products as Array<Record<string, unknown>>)?.[0] || wrapper
        ) as Record<string, unknown>

        const currentPrice = parseFloat(String(item.Price || item.price || 0))
        if (!currentPrice) continue

        const wasPrice = parseFloat(String(item.WasPrice || item.wasPrice || 0)) || null
        const isOnSpecial = Boolean(item.IsOnSpecial || item.isOnSpecial)
        const name = String(item.Name || item.DisplayName || item.name || '')
        const stockcode = item.Stockcode || item.stockcode || ''
        const urlPath = `/shop/productdetails/${stockcode}/${encodeURIComponent(name.toLowerCase().replace(/\s+/g, '-'))}`

        const isHalfPrice =
          wasPrice !== null && currentPrice <= wasPrice * 0.51
        let discountPercent: number | null = null
        if (wasPrice && wasPrice > currentPrice) {
          discountPercent = Math.round(((wasPrice - currentPrice) / wasPrice) * 100)
        }

        let promoLabel: string | null = null
        if (isHalfPrice) promoLabel = 'HALF PRICE'
        else if (isOnSpecial) promoLabel = 'SPECIAL'
        else if (item.CentreTag) {
          promoLabel = String((item.CentreTag as Record<string, unknown>)?.TagContent || '')
        }

        results.push({
          store: 'Woolworths',
          itemName: name,
          currentPrice,
          originalPrice: wasPrice,
          discountPercent,
          isHalfPrice,
          promotionLabel: promoLabel,
          url: `https://www.woolworths.com.au${urlPath}`,
          scrapedAt: new Date(),
        })
      } catch {
        continue
      }
    }
    return results
  }

  async searchWithPlaywright(keyword: string): Promise<ProductResult[]> {
    logger.info({ store: this.store, keyword }, 'Searching via Playwright page parsing')
    const browser = await chromium.launch({ headless: true })
    try {
      const context = await browser.newContext({ userAgent: this.userAgent })
      const page = await context.newPage()

      const searchUrl = `https://www.woolworths.com.au/shop/search/products?searchTerm=${encodeURIComponent(keyword)}`
      await page.goto(searchUrl, { waitUntil: 'load', timeout: 45000 })
      await this.delay(8000) // Wait for JS + shadow DOM render

      // Use Playwright locators which pierce Shadow DOM automatically
      const tiles = page.locator('wc-product-tile')
      const count = await tiles.count()
      const results: ProductResult[] = []

      for (let i = 0; i < Math.min(count, 30); i++) {
        try {
          const tile = tiles.nth(i)
          const titleEl = tile.locator('.title')
          const priceEl = tile.locator('.product-tile-price .primary')
          const secondaryEl = tile.locator('.product-tile-price .secondary')
          const labelEl = tile.locator('.product-tile-label')
          const linkEl = tile.locator('a[href*="/shop/productdetails/"]').first()

          const name = (await titleEl.textContent())?.trim() || ''
          if (!name) continue

          const priceText = (await priceEl.textContent())?.replace(/[^0-9.]/g, '') || '0'
          const currentPrice = parseFloat(priceText)
          if (!currentPrice) continue

          // Parse was price from secondary (contains was price + per unit price)
          let originalPrice: number | null = null
          try {
            const secondaryText = (await secondaryEl.textContent()) || ''
            const wasMatch = secondaryText.match(/\$(\d+\.?\d*)\s/)
            if (wasMatch) originalPrice = parseFloat(wasMatch[1])
          } catch { /* no secondary */ }

          let promoLabel: string | null = null
          try {
            promoLabel = (await labelEl.first().textContent())?.trim()?.replace(/\s+/g, ' ') || null
          } catch { /* no label */ }

          const href = await linkEl.getAttribute('href').catch(() => '')
          const url = href ? `https://www.woolworths.com.au${href}` : ''

          const isHalfPrice =
            (promoLabel?.toUpperCase().includes('HALF PRICE') ?? false) ||
            (originalPrice !== null && currentPrice <= originalPrice * 0.51)
          let discountPercent: number | null = null
          if (originalPrice && originalPrice > currentPrice) {
            discountPercent = Math.round(((originalPrice - currentPrice) / originalPrice) * 100)
          }
          if (!promoLabel && isHalfPrice) promoLabel = 'HALF PRICE'

          results.push({
            store: 'Woolworths',
            itemName: name,
            currentPrice,
            originalPrice,
            discountPercent,
            isHalfPrice,
            promotionLabel: promoLabel,
            url,
            scrapedAt: new Date(),
          })
        } catch {
          continue
        }
      }

      return results
    } finally {
      await browser.close()
    }
  }
}
