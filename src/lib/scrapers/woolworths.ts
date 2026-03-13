import { BaseScraper } from './base'
import { logger } from '@/lib/logger'
import type { ProductResult } from '@/types'

const SEARCH_API = 'https://www.woolworths.com.au/apis/ui/Search/products'
const PAGE_SIZE = 36

export class WoolworthsScraper extends BaseScraper {
  store = 'Woolworths' as const
  storeKey = 'woolworths'

  // Override search() to use direct API — no Playwright, no DB caching needed
  async search(keyword: string): Promise<ProductResult[]> {
    return this.retryWithBackoff(() => this.fetchProducts(keyword))
  }

  private async fetchProducts(keyword: string): Promise<ProductResult[]> {
    logger.info({ store: this.store, keyword }, 'Fetching via Woolworths API')

    const url = `${SEARCH_API}?searchTerm=${encodeURIComponent(keyword)}&pageNumber=1&pageSize=${PAGE_SIZE}&sortType=TraderRelevance`

    const response = await this.fetchWithTimeout(url, {
      headers: {
        Accept: 'application/json',
        'Accept-Language': 'en-AU,en;q=0.9',
      },
    })

    if (!response.ok) {
      throw new Error(`Woolworths API returned ${response.status}`)
    }

    const json = (await response.json()) as Record<string, unknown>
    const results = this.parseApiResults(json)
    logger.info({ store: this.store, keyword, count: results.length }, 'API fetch complete')
    return results
  }

  private parseApiResults(json: Record<string, unknown>): ProductResult[] {
    const results: ProductResult[] = []

    // Woolworths API: { Products: [ { Products: [ {...}, ... ] }, ... ] }
    const bundles =
      (json?.Products as Array<Record<string, unknown>>) ||
      ((json?.SearchResults as Record<string, unknown>)?.Products as Array<Record<string, unknown>>) ||
      []

    for (const bundle of bundles) {
      const items =
        (bundle.Products as Array<Record<string, unknown>>) ||
        [bundle]

      for (const item of items) {
        try {
          const currentPrice = parseFloat(String(item.Price ?? 0))
          if (!currentPrice) continue

          const wasPrice = parseFloat(String(item.WasPrice ?? 0)) || null
          const savingsAmount = parseFloat(String(item.SavingsAmount ?? 0)) || 0
          const isOnSpecial = Boolean(item.IsOnSpecial)
          const isHalfPriceFlag = Boolean(item.IsHalfPrice)
          const name = String(item.Name || item.DisplayName || '')
          const stockcode = item.Stockcode || ''
          const slug = name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '')
          const urlPath = `/shop/productdetails/${stockcode}/${slug}`

          const isHalfPrice =
            isHalfPriceFlag ||
            (wasPrice !== null && currentPrice <= wasPrice * 0.51)

          let discountPercent: number | null = null
          if (wasPrice && wasPrice > currentPrice) {
            discountPercent = Math.round(((wasPrice - currentPrice) / wasPrice) * 100)
          }

          let promoLabel: string | null = null
          if (isHalfPrice) {
            promoLabel = 'HALF PRICE'
          } else if (savingsAmount > 0) {
            promoLabel = `SAVE $${savingsAmount.toFixed(2)}`
          } else if (isOnSpecial) {
            promoLabel = 'SPECIAL'
          }

          // Also check CentreTag for member price or special tags
          const centreTag = item.CentreTag as Record<string, unknown> | null
          if (!promoLabel && centreTag?.TagContentText) {
            promoLabel = String(centreTag.TagContentText)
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
    }

    return results
  }

  // Stubs required by BaseScraper (not used — search() is overridden)
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async discoverApiEndpoint(keyword: string): Promise<void> {}
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async searchWithApi(keyword: string, endpoint: string, headers: Record<string, string>): Promise<ProductResult[]> {
    return []
  }
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async searchWithPlaywright(keyword: string): Promise<ProductResult[]> {
    return []
  }
}
