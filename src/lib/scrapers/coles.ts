import { chromium } from 'playwright'
import { BaseScraper } from './base'
import { db, schema } from '@/lib/db'
import { logger } from '@/lib/logger'
import type { ProductResult, Store } from '@/types'

export class ColesScraper extends BaseScraper {
  store: Store = 'Coles'
  storeKey = 'coles'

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
          url.includes('/api/') &&
          url.includes('search') &&
          response.status() === 200
        ) {
          try {
            const json = await response.json()
            // Coles API typically returns results in a _result or results field
            if (json?.results || json?._result?.resultList || json?.searchProducts) {
              discoveredUrl = url
              const request = response.request()
              const reqHeaders = request.headers()
              discoveredHeaders = {
                'accept': reqHeaders['accept'] || 'application/json',
                'user-agent': reqHeaders['user-agent'] || this.userAgent,
              }
              // Copy relevant headers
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

      const searchUrl = `https://www.coles.com.au/search/products?q=${encodeURIComponent(keyword)}`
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
    // Replace keyword in endpoint URL
    const url = endpoint.replace(/q=[^&]+/, `q=${encodeURIComponent(keyword)}`)
    const response = await this.fetchWithTimeout(url, { headers })

    if (response.status === 403 || response.status === 429) {
      throw new Error(`API returned ${response.status}`)
    }

    const json = await response.json()
    return this.parseApiResults(json)
  }

  private parseApiResults(json: Record<string, unknown>): ProductResult[] {
    const results: ProductResult[] = []
    // Try various Coles API response formats
    const items =
      (json?.results as Array<Record<string, unknown>>) ||
      ((json?._result as Record<string, unknown>)?.resultList as Array<Record<string, unknown>>) ||
      (json?.searchProducts as Array<Record<string, unknown>>) ||
      []

    for (const item of items) {
      try {
        const pricing = (item.pricing || item) as Record<string, unknown>
        const currentPrice = parseFloat(String(pricing.now || pricing.price || pricing.salePrice || 0))
        if (!currentPrice) continue

        const originalPrice = parseFloat(String(pricing.was || pricing.wasPrice || pricing.originalPrice || 0)) || null
        const name = String(item.name || item.productName || item.title || '')
        const productUrl = item.url || item.productUrl || item.link || ''
        const promoLabel = String(item.promotionLabel || item.offerDescription || pricing.promotionType || '')

        const isHalfPrice = promoLabel.toUpperCase().includes('HALF PRICE')
        let discountPercent: number | null = null
        if (originalPrice && originalPrice > currentPrice) {
          discountPercent = Math.round(((originalPrice - currentPrice) / originalPrice) * 100)
        }

        results.push({
          store: 'Coles',
          itemName: name,
          currentPrice,
          originalPrice,
          discountPercent,
          isHalfPrice,
          promotionLabel: promoLabel || null,
          url: typeof productUrl === 'string' && productUrl.startsWith('http')
            ? productUrl
            : `https://www.coles.com.au${productUrl}`,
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

      const searchUrl = `https://www.coles.com.au/search/products?q=${encodeURIComponent(keyword)}`
      await page.goto(searchUrl, { waitUntil: 'load', timeout: 45000 })
      await this.delay(8000) // Wait for JS rendering

      const results = await page.evaluate(() => {
        const items: Array<{
          name: string
          currentPrice: number
          originalPrice: number | null
          promoLabel: string
          url: string
        }> = []

        // Find all price elements and walk up to find product card
        const priceEls = document.querySelectorAll('.price__value')
        const seen = new Set<string>()

        priceEls.forEach((priceEl) => {
          try {
            // Walk up to find the card that also has a product title
            let card = priceEl.parentElement
            for (let j = 0; j < 10 && card; j++) {
              if (card.querySelector('.product__title')) break
              card = card.parentElement
            }
            if (!card) return

            const titleEl = card.querySelector('.product__title')
            const linkEl = card.querySelector('a[href*="/product/"]')
            const hatEl = card.querySelector('.product-hat, [class*="hat"]')

            if (!titleEl) return
            const name = titleEl.textContent?.trim() || ''
            if (!name || seen.has(name)) return
            seen.add(name)

            const priceText = priceEl.textContent?.replace(/[^0-9.]/g, '') || '0'
            const currentPrice = parseFloat(priceText)
            if (!currentPrice) return

            // Check for was price (sibling or nearby .price__was)
            const wasEl = card.querySelector('.price__was .price__value')
            const wasText = wasEl?.textContent?.replace(/[^0-9.]/g, '') || ''
            const originalPrice = wasText ? parseFloat(wasText) : null

            items.push({
              name,
              currentPrice,
              originalPrice,
              promoLabel: hatEl?.textContent?.trim() || '',
              url: linkEl?.getAttribute('href') || '',
            })
          } catch {
            // skip
          }
        })

        return items
      })

      return results.map((item) => {
        const isHalfPrice =
          item.promoLabel.toUpperCase().includes('HALF PRICE') ||
          (item.originalPrice !== null && item.currentPrice <= item.originalPrice * 0.51)
        let discountPercent: number | null = null
        if (item.originalPrice && item.originalPrice > item.currentPrice) {
          discountPercent = Math.round(
            ((item.originalPrice - item.currentPrice) / item.originalPrice) * 100
          )
        }

        return {
          store: 'Coles' as const,
          itemName: item.name,
          currentPrice: item.currentPrice,
          originalPrice: item.originalPrice,
          discountPercent,
          isHalfPrice,
          promotionLabel: item.promoLabel || null,
          url: item.url.startsWith('http')
            ? item.url
            : `https://www.coles.com.au${item.url}`,
          scrapedAt: new Date(),
        }
      })
    } finally {
      await browser.close()
    }
  }
}
