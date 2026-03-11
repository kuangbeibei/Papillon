'use client'

import { useEffect, useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ReferenceDot,
} from 'recharts'

interface Product {
  id: string
  name: string
}

interface PriceRecord {
  id: number
  productId: string
  store: string
  itemName: string
  currentPrice: number
  originalPrice: number | null
  discountPercent: number | null
  isHalfPrice: boolean
  scrapedAt: string
}

interface ChartPoint {
  date: string
  coles: number | null
  woolworths: number | null
  colesHalfPrice: boolean
  woolworthsHalfPrice: boolean
}

export default function HistoryPage() {
  const [products, setProducts] = useState<Product[]>([])
  const [selectedProduct, setSelectedProduct] = useState<string>('')
  const [records, setRecords] = useState<PriceRecord[]>([])
  const [chartData, setChartData] = useState<ChartPoint[]>([])

  useEffect(() => {
    fetch('/api/products')
      .then((res) => res.json())
      .then((data) => {
        setProducts(data)
        if (data.length > 0) setSelectedProduct(data[0].id)
      })
  }, [])

  useEffect(() => {
    if (!selectedProduct) return
    fetch(`/api/history?productId=${selectedProduct}`)
      .then((res) => res.json())
      .then((data: PriceRecord[]) => {
        setRecords(data)

        // Group by date (day), pick lowest price per store per day
        const dateMap = new Map<string, { coles: PriceRecord[]; woolworths: PriceRecord[] }>()

        for (const record of data) {
          const date = new Date(record.scrapedAt).toLocaleDateString('en-AU', {
            month: 'short',
            day: 'numeric',
          })
          if (!dateMap.has(date)) {
            dateMap.set(date, { coles: [], woolworths: [] })
          }
          const group = dateMap.get(date)!
          if (record.store === 'Coles') group.coles.push(record)
          else group.woolworths.push(record)
        }

        const points: ChartPoint[] = []
        const entries = Array.from(dateMap.entries())
        for (const [date, group] of entries) {
          const colesMin = group.coles.length > 0
            ? group.coles.reduce((min, r) => r.currentPrice < min.currentPrice ? r : min)
            : null
          const woolMin = group.woolworths.length > 0
            ? group.woolworths.reduce((min, r) => r.currentPrice < min.currentPrice ? r : min)
            : null

          points.push({
            date,
            coles: colesMin?.currentPrice ?? null,
            woolworths: woolMin?.currentPrice ?? null,
            colesHalfPrice: colesMin?.isHalfPrice ?? false,
            woolworthsHalfPrice: woolMin?.isHalfPrice ?? false,
          })
        }

        setChartData(points.reverse())
      })
  }, [selectedProduct])

  const halfPricePoints = chartData.filter((p) => p.colesHalfPrice || p.woolworthsHalfPrice)

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Price History</h1>

      <div className="flex items-center gap-4">
        <label className="text-sm text-muted-foreground">Select product:</label>
        <Select value={selectedProduct} onValueChange={setSelectedProduct}>
          <SelectTrigger className="w-[300px]">
            <SelectValue placeholder="Select a product" />
          </SelectTrigger>
          <SelectContent>
            {products.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Card>
        <CardContent className="pt-6">
          {chartData.length === 0 ? (
            <div className="flex items-center justify-center h-[400px] text-muted-foreground">
              No price history for this product yet.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={400}>
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                <XAxis
                  dataKey="date"
                  stroke="rgba(255,255,255,0.5)"
                  tick={{ fill: 'rgba(255,255,255,0.5)', fontSize: 12 }}
                />
                <YAxis
                  stroke="rgba(255,255,255,0.5)"
                  tick={{ fill: 'rgba(255,255,255,0.5)', fontSize: 12 }}
                  tickFormatter={(v) => `$${v}`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'rgba(30, 30, 30, 0.95)',
                    border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: '8px',
                    color: 'white',
                  }}
                  formatter={(value) => [`$${Number(value).toFixed(2)}`]}
                />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="coles"
                  name="Coles"
                  stroke="#3b82f6"
                  strokeWidth={2}
                  dot={{ fill: '#3b82f6', r: 4 }}
                  connectNulls
                />
                <Line
                  type="monotone"
                  dataKey="woolworths"
                  name="Woolworths"
                  stroke="#22c55e"
                  strokeWidth={2}
                  dot={{ fill: '#22c55e', r: 4 }}
                  connectNulls
                />
                {/* Half price markers */}
                {halfPricePoints.map((point, i) => (
                  <>
                    {point.colesHalfPrice && point.coles && (
                      <ReferenceDot
                        key={`c-${i}`}
                        x={point.date}
                        y={point.coles}
                        r={8}
                        fill="#ef4444"
                        stroke="#ef4444"
                      />
                    )}
                    {point.woolworthsHalfPrice && point.woolworths && (
                      <ReferenceDot
                        key={`w-${i}`}
                        x={point.date}
                        y={point.woolworths}
                        r={8}
                        fill="#ef4444"
                        stroke="#ef4444"
                      />
                    )}
                  </>
                ))}
              </LineChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* Recent records table */}
      {records.length > 0 && (
        <Card>
          <CardContent className="pt-6">
            <h3 className="text-sm font-medium text-muted-foreground mb-3">
              Recent Price Records
            </h3>
            <div className="space-y-2 max-h-[400px] overflow-y-auto">
              {records.slice(0, 50).map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between text-sm py-1.5 border-b border-border/50"
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        r.store === 'Coles' ? 'bg-blue-500' : 'bg-green-500'
                      }`}
                    />
                    <span className="truncate">{r.itemName}</span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-medium text-primary">
                      ${r.currentPrice.toFixed(2)}
                    </span>
                    {r.originalPrice && (
                      <span className="text-muted-foreground line-through text-xs">
                        ${r.originalPrice.toFixed(2)}
                      </span>
                    )}
                    {r.isHalfPrice && (
                      <span className="text-xs text-red-400 font-medium">HALF</span>
                    )}
                    <span className="text-xs text-muted-foreground">
                      {new Date(r.scrapedAt).toLocaleDateString('en-AU')}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
