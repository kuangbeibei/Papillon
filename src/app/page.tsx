'use client'

import { useEffect, useState, useCallback } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'

interface PriceRecord {
  id: number
  productId: string
  store: string
  itemName: string
  currentPrice: number
  originalPrice: number | null
  discountPercent: number | null
  isHalfPrice: boolean
  promotionLabel: string | null
  url: string
  scrapedAt: string
}

interface MonitorStatus {
  status: 'idle' | 'running' | 'done' | 'error'
  currentProduct?: string
  currentStore?: string
  completed: number
  total: number
  error?: string
}

export default function Dashboard() {
  const [records, setRecords] = useState<PriceRecord[]>([])
  const [products, setProducts] = useState<Array<{ id: string; name: string }>>([])
  const [monitorStatus, setMonitorStatus] = useState<MonitorStatus>({
    status: 'idle',
    completed: 0,
    total: 0,
  })
  const [loading, setLoading] = useState(true)

  const loadData = useCallback(async () => {
    try {
      const productsRes = await fetch('/api/products')
      const prods = await productsRes.json()
      setProducts(prods)

      const allRecords: PriceRecord[] = []
      for (const prod of prods) {
        const res = await fetch(`/api/history?productId=${prod.id}`)
        const data = await res.json()
        allRecords.push(...data)
      }
      setRecords(allRecords)
    } catch (err) {
      console.error('Failed to load data:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  useEffect(() => {
    if (monitorStatus.status !== 'running') return
    const interval = setInterval(async () => {
      const res = await fetch('/api/monitor/trigger')
      const data = await res.json()
      setMonitorStatus(data)
      if (data.status === 'done' || data.status === 'error') {
        loadData()
      }
    }, 2000)
    return () => clearInterval(interval)
  }, [monitorStatus.status, loadData])

  const triggerMonitor = async () => {
    const res = await fetch('/api/monitor/trigger', { method: 'POST' })
    if (res.ok) {
      setMonitorStatus({ status: 'running', completed: 0, total: 0 })
    }
  }

  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
  const recentRecords = records.filter((r) => new Date(r.scrapedAt) >= weekAgo)
  const onSale = recentRecords.filter((r) => r.discountPercent && r.discountPercent > 0)
  const halfPrice = recentRecords.filter((r) => r.isHalfPrice)
  const colesDeals = recentRecords.filter((r) => r.store === 'Coles' && r.discountPercent && r.discountPercent > 0)
  const woolworthsDeals = recentRecords.filter((r) => r.store === 'Woolworths' && r.discountPercent && r.discountPercent > 0)

  const productIdsWithDeals = new Set(onSale.map((r) => r.productId))
  const noDeals = products.filter((p) => !productIdsWithDeals.has(p.id))

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">This Week&apos;s Deals</h1>
        <Button
          onClick={triggerMonitor}
          disabled={monitorStatus.status === 'running'}
        >
          {monitorStatus.status === 'running'
            ? `Checking... (${monitorStatus.completed}/${monitorStatus.total})`
            : 'Check Now'}
        </Button>
      </div>

      {monitorStatus.status === 'running' && monitorStatus.currentProduct && (
        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="py-3">
            <p className="text-sm text-muted-foreground">
              Checking <span className="text-foreground font-medium">{monitorStatus.currentProduct}</span> on{' '}
              <span className="text-foreground font-medium">{monitorStatus.currentStore}</span>...
            </p>
            <div className="mt-2 h-1.5 bg-secondary rounded-full overflow-hidden">
              <div
                className="h-full bg-primary transition-all duration-500"
                style={{
                  width: monitorStatus.total
                    ? `${(monitorStatus.completed / monitorStatus.total) * 100}%`
                    : '0%',
                }}
              />
            </div>
          </CardContent>
        </Card>
      )}

      {monitorStatus.status === 'error' && (
        <Card className="border-destructive/30 bg-destructive/5">
          <CardContent className="py-3">
            <p className="text-sm text-destructive">Error: {monitorStatus.error}</p>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="text-3xl font-bold text-primary">{onSale.length}</div>
            <p className="text-sm text-muted-foreground mt-1">Items on Sale</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-3xl font-bold text-red-500">{halfPrice.length}</div>
            <p className="text-sm text-muted-foreground mt-1">Half Price</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-3xl font-bold text-muted-foreground">{products.length}</div>
            <p className="text-sm text-muted-foreground mt-1">Monitored Products</p>
          </CardContent>
        </Card>
      </div>

      {loading ? (
        <p className="text-muted-foreground text-center py-8">Loading...</p>
      ) : recentRecords.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">
            No price data yet. Click &quot;Check Now&quot; to start monitoring.
          </CardContent>
        </Card>
      ) : (
        <div className="grid md:grid-cols-2 gap-6">
          <div className="space-y-3">
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-blue-500" />
              Coles
              <Badge variant="secondary" className="ml-auto">{colesDeals.length} deals</Badge>
            </h2>
            {colesDeals.length === 0 ? (
              <p className="text-sm text-muted-foreground">No deals found</p>
            ) : (
              colesDeals.slice(0, 20).map((r) => <ProductCard key={r.id} record={r} />)
            )}
          </div>
          <div className="space-y-3">
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-green-500" />
              Woolworths
              <Badge variant="secondary" className="ml-auto">{woolworthsDeals.length} deals</Badge>
            </h2>
            {woolworthsDeals.length === 0 ? (
              <p className="text-sm text-muted-foreground">No deals found</p>
            ) : (
              woolworthsDeals.slice(0, 20).map((r) => <ProductCard key={r.id} record={r} />)
            )}
          </div>
        </div>
      )}

      {noDeals.length > 0 && (
        <>
          <Separator />
          <div>
            <h3 className="text-sm font-medium text-muted-foreground mb-3">No Discounts Found</h3>
            <div className="flex flex-wrap gap-2">
              {noDeals.map((p) => (
                <Badge key={p.id} variant="outline" className="text-muted-foreground">{p.name}</Badge>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

function ProductCard({ record }: { record: PriceRecord }) {
  const badgeColor = record.isHalfPrice
    ? 'bg-red-500/20 text-red-400 border-red-500/30'
    : record.discountPercent && record.discountPercent >= 30
      ? 'bg-orange-500/20 text-orange-400 border-orange-500/30'
      : 'bg-primary/20 text-primary border-primary/30'

  return (
    <Card className="transition-colors hover:border-primary/30">
      <CardContent className="py-3 px-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <a
              href={record.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-medium hover:text-primary transition-colors line-clamp-2"
            >
              {record.itemName}
            </a>
          </div>
          <div className="text-right shrink-0">
            <div className="text-lg font-bold text-primary">${record.currentPrice.toFixed(2)}</div>
            {record.originalPrice && (
              <div className="text-xs text-muted-foreground line-through">${record.originalPrice.toFixed(2)}</div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 mt-2">
          {record.discountPercent && (
            <Badge variant="outline" className={badgeColor}>
              {record.isHalfPrice ? 'HALF PRICE' : `-${record.discountPercent}%`}
            </Badge>
          )}
          {record.promotionLabel && !record.isHalfPrice && (
            <span className="text-xs text-muted-foreground">{record.promotionLabel}</span>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
