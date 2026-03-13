import { db, schema } from '@/lib/db'
import { eq } from 'drizzle-orm'
import { ColesScraper } from '@/lib/scrapers/coles'
import { WoolworthsScraper } from '@/lib/scrapers/woolworths'
import { logger } from '@/lib/logger'
import type { ProductResult } from '@/types'

const colesScraper = new ColesScraper()
const woolworthsScraper = new WoolworthsScraper()

export interface MonitorCallbacks {
  onProgress?: (product: string, store: string, completed: number, total: number) => void
  onResult?: (results: ProductResult[]) => void
  onError?: (product: string, store: string, error: string) => void
}

export async function runMonitor(callbacks?: MonitorCallbacks): Promise<ProductResult[]> {
  const enabledProducts = await db.query.products.findMany({
    where: eq(schema.products.enabled, true),
  })

  logger.info({ count: enabledProducts.length }, 'Starting monitor run')

  const allResults: ProductResult[] = []
  const total = enabledProducts.length * 2 // 2 stores per product
  let completed = 0

  for (const product of enabledProducts) {
    const keywords: string[] = JSON.parse(product.searchKeywords)
    const brands: string[] = JSON.parse(product.brands)

    for (const scraper of [colesScraper, woolworthsScraper]) {
      callbacks?.onProgress?.(product.name, scraper.store, completed, total)

      try {
        let productResults: ProductResult[] = []

        for (const keyword of keywords) {
          const results = await scraper.retryWithBackoff(() => scraper.search(keyword))
          productResults.push(...results)
          await scraper.delay(2000) // 2s between requests
        }

        // Filter by brand if specified
        if (brands.length > 0) {
          productResults = productResults.filter((r) =>
            brands.some((brand) =>
              r.itemName.toLowerCase().includes(brand.toLowerCase())
            )
          )
        }

        // Deduplicate by item name
        const seen = new Set<string>()
        productResults = productResults.filter((r) => {
          const key = `${r.store}:${r.itemName}`
          if (seen.has(key)) return false
          seen.add(key)
          return true
        })

        // Save to database
        for (const result of productResults) {
          await db.insert(schema.priceRecords).values({
            productId: product.id,
            store: result.store,
            itemName: result.itemName,
            currentPrice: result.currentPrice,
            originalPrice: result.originalPrice,
            discountPercent: result.discountPercent,
            isHalfPrice: result.isHalfPrice,
            promotionLabel: result.promotionLabel,
            url: result.url,
            scrapedAt: result.scrapedAt,
          })
        }

        allResults.push(...productResults)
        callbacks?.onResult?.(productResults)

        logger.info(
          { product: product.name, store: scraper.store, count: productResults.length },
          'Scrape complete'
        )
      } catch (err) {
        const errorMsg = (err as Error).message
        logger.error(
          { product: product.name, store: scraper.store, error: errorMsg },
          'Scrape failed'
        )
        callbacks?.onError?.(product.name, scraper.store, errorMsg)
      }

      completed++
    }
  }

  // Close Coles browser session after all searches
  await colesScraper.cleanup()

  logger.info({ totalResults: allResults.length }, 'Monitor run complete')
  return allResults
}
