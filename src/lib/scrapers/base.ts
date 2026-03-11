import { db, schema } from '@/lib/db'
import { eq } from 'drizzle-orm'
import { logger } from '@/lib/logger'
import type { ProductResult, Store } from '@/types'

const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36'

export abstract class BaseScraper {
  abstract store: Store
  abstract storeKey: string // "coles" | "woolworths"

  abstract discoverApiEndpoint(keyword: string): Promise<void>
  abstract searchWithApi(keyword: string, endpoint: string, headers: Record<string, string>): Promise<ProductResult[]>
  abstract searchWithPlaywright(keyword: string): Promise<ProductResult[]>

  protected get userAgent() {
    return USER_AGENT
  }

  async delay(ms: number = 2000): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms))
  }

  protected async fetchWithTimeout(
    url: string,
    options: RequestInit = {},
    timeoutMs: number = 30000
  ): Promise<Response> {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
        headers: {
          'User-Agent': USER_AGENT,
          ...options.headers,
        },
      })
      return response
    } finally {
      clearTimeout(timer)
    }
  }

  async retryWithBackoff<T>(
    fn: () => Promise<T>,
    maxRetries: number = 3
  ): Promise<T> {
    let lastError: Error | undefined
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        return await fn()
      } catch (err) {
        lastError = err as Error
        const waitMs = Math.pow(2, attempt) * 1000
        logger.warn(
          { store: this.store, attempt: attempt + 1, waitMs, error: lastError.message },
          'Retry after error'
        )
        await this.delay(waitMs)
      }
    }
    throw lastError
  }

  async search(keyword: string): Promise<ProductResult[]> {
    // Check for cached API endpoint
    const cached = await db.query.apiEndpoints.findFirst({
      where: eq(schema.apiEndpoints.store, this.storeKey),
    })

    if (cached?.isWorking && cached.endpointUrl) {
      try {
        const headers = cached.headers ? JSON.parse(cached.headers) : {}
        const results = await this.searchWithApi(keyword, cached.endpointUrl, headers)
        if (results.length > 0) return results
      } catch (err) {
        logger.warn(
          { store: this.store, error: (err as Error).message },
          'API endpoint failed, falling back to Playwright'
        )
        // Mark as not working
        await db
          .update(schema.apiEndpoints)
          .set({ isWorking: false })
          .where(eq(schema.apiEndpoints.store, this.storeKey))
      }
    }

    // Try to discover API endpoint first
    if (!cached?.isWorking) {
      try {
        await this.discoverApiEndpoint(keyword)
        // Try API again after discovery
        const freshCached = await db.query.apiEndpoints.findFirst({
          where: eq(schema.apiEndpoints.store, this.storeKey),
        })
        if (freshCached?.isWorking && freshCached.endpointUrl) {
          const headers = freshCached.headers ? JSON.parse(freshCached.headers) : {}
          const results = await this.searchWithApi(keyword, freshCached.endpointUrl, headers)
          if (results.length > 0) return results
        }
      } catch (err) {
        logger.warn(
          { store: this.store, error: (err as Error).message },
          'API discovery failed, falling back to Playwright page parsing'
        )
      }
    }

    // Fallback: full Playwright page parsing
    return this.searchWithPlaywright(keyword)
  }
}
