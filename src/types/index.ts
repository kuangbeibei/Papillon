export interface ProductResult {
  store: 'Coles' | 'Woolworths'
  itemName: string
  currentPrice: number
  originalPrice: number | null
  discountPercent: number | null
  isHalfPrice: boolean
  promotionLabel: string | null
  url: string
  scrapedAt: Date
}

export interface MonitorProgress {
  status: 'idle' | 'running' | 'done' | 'error'
  currentProduct?: string
  currentStore?: string
  completed: number
  total: number
  results: ProductResult[]
  error?: string
}

export type Store = 'Coles' | 'Woolworths'
