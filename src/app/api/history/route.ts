import { NextRequest, NextResponse } from 'next/server'
import { db, schema } from '@/lib/db'
import { eq, desc } from 'drizzle-orm'

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const productId = searchParams.get('productId')

  if (!productId) {
    return NextResponse.json({ error: 'productId is required' }, { status: 400 })
  }

  const records = await db.query.priceRecords.findMany({
    where: eq(schema.priceRecords.productId, productId),
    orderBy: [desc(schema.priceRecords.scrapedAt)],
    limit: 500,
  })

  return NextResponse.json(records)
}
