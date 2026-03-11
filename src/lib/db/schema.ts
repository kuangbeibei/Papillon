import { sqliteTable, text, integer, real } from 'drizzle-orm/sqlite-core'

export const products = sqliteTable('products', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  searchKeywords: text('search_keywords').notNull(), // JSON array
  brands: text('brands').notNull().default('[]'),    // JSON array
  enabled: integer('enabled', { mode: 'boolean' }).default(true),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
})

export const priceRecords = sqliteTable('price_records', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  productId: text('product_id').notNull().references(() => products.id),
  store: text('store').notNull(), // "Coles" | "Woolworths"
  itemName: text('item_name').notNull(),
  currentPrice: real('current_price').notNull(),
  originalPrice: real('original_price'),
  discountPercent: real('discount_percent'),
  isHalfPrice: integer('is_half_price', { mode: 'boolean' }).default(false),
  promotionLabel: text('promotion_label'),
  url: text('url').notNull(),
  scrapedAt: integer('scraped_at', { mode: 'timestamp' }).notNull(),
})

export const apiEndpoints = sqliteTable('api_endpoints', {
  store: text('store').primaryKey(), // "coles" | "woolworths"
  endpointUrl: text('endpoint_url'),
  headers: text('headers'), // JSON
  lastDiscoveredAt: integer('last_discovered_at', { mode: 'timestamp' }),
  isWorking: integer('is_working', { mode: 'boolean' }).default(false),
})
