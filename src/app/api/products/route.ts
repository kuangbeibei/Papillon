import { NextRequest, NextResponse } from 'next/server'
import { db, schema } from '@/lib/db'
import { eq } from 'drizzle-orm'
import { nanoid } from 'nanoid'

export async function GET() {
  const allProducts = await db.query.products.findMany({
    orderBy: (products, { desc }) => [desc(products.createdAt)],
  })
  return NextResponse.json(allProducts)
}

export async function POST(request: NextRequest) {
  const body = await request.json()
  const { name, searchKeywords, brands } = body

  if (!name || !searchKeywords || !Array.isArray(searchKeywords)) {
    return NextResponse.json({ error: 'name and searchKeywords are required' }, { status: 400 })
  }

  const product = {
    id: nanoid(10),
    name,
    searchKeywords: JSON.stringify(searchKeywords),
    brands: JSON.stringify(brands || []),
    enabled: true,
    createdAt: new Date(),
  }

  await db.insert(schema.products).values(product)
  return NextResponse.json(product, { status: 201 })
}

export async function PUT(request: NextRequest) {
  const body = await request.json()
  const { id, name, searchKeywords, brands, enabled } = body

  if (!id) {
    return NextResponse.json({ error: 'id is required' }, { status: 400 })
  }

  const updates: Record<string, unknown> = {}
  if (name !== undefined) updates.name = name
  if (searchKeywords !== undefined) updates.searchKeywords = JSON.stringify(searchKeywords)
  if (brands !== undefined) updates.brands = JSON.stringify(brands)
  if (enabled !== undefined) updates.enabled = enabled

  await db.update(schema.products).set(updates).where(eq(schema.products.id, id))
  return NextResponse.json({ success: true })
}

export async function DELETE(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const id = searchParams.get('id')

  if (!id) {
    return NextResponse.json({ error: 'id is required' }, { status: 400 })
  }

  // Delete related price records first
  await db.delete(schema.priceRecords).where(eq(schema.priceRecords.productId, id))
  await db.delete(schema.products).where(eq(schema.products.id, id))
  return NextResponse.json({ success: true })
}
