import { chromium, type Browser, type Page } from 'playwright'
import { BaseScraper } from './base'
import { logger } from '@/lib/logger'
import type { ProductResult } from '@/types'

const HOMEPAGE = 'https://www.coles.com.au'
const SEARCH_URL = (keyword: string) =>
  `https://www.coles.com.au/search/products?q=${encodeURIComponent(keyword)}`
const IMPERVA_WAIT_MS = 20_000  // Time needed for Imperva JS challenge to complete
const SEARCH_WAIT_MS = 5_000    // Time for search results to render

export class ColesScraper extends BaseScraper {
  store = 'Coles' as const
  storeKey = 'coles'

  private _browser: Browser | null = null
  private _page: Page | null = null

  /** Launch browser and visit homepage to establish Imperva session */
  private async ensureSession(): Promise<Page> {
    if (this._page) return this._page

    logger.info({ store: this.store }, 'Launching browser and establishing Coles session')

    this._browser = await chromium.launch({
      headless: true,
      args: ['--disable-blink-features=AutomationControlled', '--no-sandbox'],
    })

    const context = await this._browser.newContext({
      userAgent: this.userAgent,
      viewport: { width: 1280, height: 800 },
      locale: 'en-AU',
      timezoneId: 'Australia/Sydney',
    })

    // Mask webdriver property to bypass basic bot detection
    await context.addInitScript(() => {
      Object.defineProperty(navigator, 'webdriver', { get: () => undefined })
    })

    this._page = await context.newPage()

    // Visit homepage — Imperva sets session cookie here
    await this._page.goto(HOMEPAGE, { waitUntil: 'domcontentloaded', timeout: 30_000 })
    await this.delay(IMPERVA_WAIT_MS)

    const title = await this._page.title()
    logger.info({ store: this.store, title }, 'Session established')

    return this._page
  }

  /** Close browser and clear session (call after all searches are done) */
  async cleanup(): Promise<void> {
    if (this._browser) {
      logger.info({ store: this.store }, 'Closing Coles browser session')
      await this._browser.close()
      this._browser = null
      this._page = null
    }
  }

  /** Override search() to use shared browser session */
  async search(keyword: string): Promise<ProductResult[]> {
    try {
      return await this.retryWithBackoff(() => this.fetchProducts(keyword))
    } catch (err) {
      // If session is broken, try resetting it
      logger.warn({ store: this.store, keyword, error: (err as Error).message }, 'Search failed, resetting session')
      await this.cleanup()
      const results = await this.fetchProducts(keyword)
      return results
    }
  }

  private async fetchProducts(keyword: string): Promise<ProductResult[]> {
    logger.info({ store: this.store, keyword }, 'Fetching via Playwright')

    const page = await this.ensureSession()

    await page.goto(SEARCH_URL(keyword), { waitUntil: 'domcontentloaded', timeout: 30_000 })
    await this.delay(SEARCH_WAIT_MS)

    const title = await page.title()
    if (title.includes('Pardon') || title === '') {
      // Session broken — reset and retry once
      logger.warn({ store: this.store }, 'Imperva block detected after search, resetting session')
      await this.cleanup()
      throw new Error('Imperva session expired — retry will re-establish')
    }

    const results = await page.evaluate(() => {
      const items: Array<{
        name: string
        currentPrice: number
        wasPrice: number | null
        saveAmount: number | null
        promoType: string
        promoHat: string
        href: string
      }> = []

      const tiles = document.querySelectorAll('[data-testid="product-tile"]')

      tiles.forEach((tile) => {
        try {
          // Product name
          const name = (tile.querySelector('h2.product__title') as HTMLElement)?.textContent?.trim()
            || (tile.querySelector('a.product__link.product__image') as HTMLAnchorElement)?.getAttribute('aria-label')
            || ''
          if (!name) return

          // Current price: data-testid="product-pricing" → "$3.95"
          const priceEl = tile.querySelector('[data-testid="product-pricing"]')
          const priceText = priceEl?.textContent?.replace(/[^0-9.]/g, '') || ''
          const currentPrice = parseFloat(priceText)
          if (!currentPrice) return

          // Was price: .price__was → " | Was $4.50"
          const wasEl = tile.querySelector('.price__was')
          let wasPrice: number | null = null
          if (wasEl) {
            const wasMatch = wasEl.textContent?.match(/\$(\d+\.?\d*)/)
            if (wasMatch) wasPrice = parseFloat(wasMatch[1])
          }

          // Save amount: data-testid="badge-wrapper" → "Save $0.55"
          const badgeEl = tile.querySelector('[data-testid="badge-wrapper"] .badge-label')
          let saveAmount: number | null = null
          if (badgeEl) {
            const saveMatch = badgeEl.textContent?.match(/\$(\d+\.?\d*)/)
            if (saveMatch) saveAmount = parseFloat(saveMatch[1])
          }

          // Promotion type badges
          const halfPriceEl = tile.querySelector('[data-testid="half-price"]')
          const specialEl = tile.querySelector('[data-testid="simple-fixed-price-specials"]')
          const everydayEl = tile.querySelector('[data-testid="every-day"]')
          let promoType = ''
          if (halfPriceEl) promoType = 'HALF PRICE'
          else if (specialEl) promoType = specialEl.textContent?.trim() || 'SPECIAL'
          else if (everydayEl) promoType = 'EVERYDAY LOW PRICE'

          // Product hat (sometimes has promo label)
          const promoHat = (tile.querySelector('[data-testid="product-hat"]') as HTMLElement)?.textContent?.trim() || ''

          // Product link
          const linkEl = tile.querySelector('a.product__link.product__image') as HTMLAnchorElement
          const href = linkEl?.getAttribute('href') || ''

          items.push({ name, currentPrice, wasPrice, saveAmount, promoType, promoHat, href })
        } catch {
          // skip malformed tiles
        }
      })

      return items
    })

    logger.info({ store: this.store, keyword, count: results.length }, 'Page scrape complete')

    return results.map((item) => {
      const isHalfPrice =
        item.promoType.toUpperCase().includes('HALF') ||
        (item.wasPrice !== null && item.currentPrice <= item.wasPrice * 0.51)

      let discountPercent: number | null = null
      if (item.wasPrice && item.wasPrice > item.currentPrice) {
        discountPercent = Math.round(((item.wasPrice - item.currentPrice) / item.wasPrice) * 100)
      }

      let promoLabel: string | null = item.promoType || item.promoHat || null
      if (!promoLabel && item.saveAmount) {
        promoLabel = `SAVE $${item.saveAmount.toFixed(2)}`
      }

      return {
        store: 'Coles' as const,
        itemName: item.name,
        currentPrice: item.currentPrice,
        originalPrice: item.wasPrice,
        discountPercent,
        isHalfPrice,
        promotionLabel: promoLabel,
        url: item.href.startsWith('http') ? item.href : `https://www.coles.com.au${item.href}`,
        scrapedAt: new Date(),
      }
    })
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
