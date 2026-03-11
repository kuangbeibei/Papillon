'use client'

import { useEffect, useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'

interface Product {
  id: string
  name: string
  searchKeywords: string
  brands: string
  enabled: boolean
  createdAt: string
}

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([])
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingProduct, setEditingProduct] = useState<Product | null>(null)

  // Form state
  const [name, setName] = useState('')
  const [keywords, setKeywords] = useState('')
  const [brands, setBrands] = useState('')

  const loadProducts = async () => {
    const res = await fetch('/api/products')
    setProducts(await res.json())
  }

  useEffect(() => {
    loadProducts()
  }, [])

  const resetForm = () => {
    setName('')
    setKeywords('')
    setBrands('')
    setEditingProduct(null)
  }

  const openAdd = () => {
    resetForm()
    setDialogOpen(true)
  }

  const openEdit = (product: Product) => {
    setEditingProduct(product)
    setName(product.name)
    setKeywords(JSON.parse(product.searchKeywords).join(', '))
    setBrands(JSON.parse(product.brands).join(', '))
    setDialogOpen(true)
  }

  const handleSave = async () => {
    const keywordList = keywords.split(',').map((k) => k.trim()).filter(Boolean)
    const brandList = brands.split(',').map((b) => b.trim()).filter(Boolean)

    if (!name || keywordList.length === 0) return

    if (editingProduct) {
      await fetch('/api/products', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingProduct.id,
          name,
          searchKeywords: keywordList,
          brands: brandList,
        }),
      })
    } else {
      await fetch('/api/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          searchKeywords: keywordList,
          brands: brandList,
        }),
      })
    }

    setDialogOpen(false)
    resetForm()
    loadProducts()
  }

  const handleToggle = async (product: Product) => {
    await fetch('/api/products', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: product.id, enabled: !product.enabled }),
    })
    loadProducts()
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this product and all its price history?')) return
    await fetch(`/api/products?id=${id}`, { method: 'DELETE' })
    loadProducts()
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Product Management</h1>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={openAdd}>Add Product</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editingProduct ? 'Edit Product' : 'Add Product'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label htmlFor="name">Product Name</Label>
                <Input
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Toothpaste"
                />
              </div>
              <div>
                <Label htmlFor="keywords">Search Keywords (comma-separated)</Label>
                <Input
                  id="keywords"
                  value={keywords}
                  onChange={(e) => setKeywords(e.target.value)}
                  placeholder="e.g. toothpaste, tooth paste"
                />
              </div>
              <div>
                <Label htmlFor="brands">Brand Filter (comma-separated, optional)</Label>
                <Input
                  id="brands"
                  value={brands}
                  onChange={(e) => setBrands(e.target.value)}
                  placeholder="e.g. colgate, sensodyne"
                />
              </div>
              <Button onClick={handleSave} className="w-full">
                {editingProduct ? 'Save Changes' : 'Add Product'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Search Keywords</TableHead>
                <TableHead>Brands</TableHead>
                <TableHead className="w-[80px]">Enabled</TableHead>
                <TableHead className="w-[120px]">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {products.map((product) => {
                const kwList: string[] = JSON.parse(product.searchKeywords)
                const brList: string[] = JSON.parse(product.brands)
                return (
                  <TableRow key={product.id}>
                    <TableCell className="font-medium">{product.name}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {kwList.map((kw) => (
                          <Badge key={kw} variant="secondary" className="text-xs">
                            {kw}
                          </Badge>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {brList.length > 0 ? (
                          brList.map((br) => (
                            <Badge key={br} variant="outline" className="text-xs">
                              {br}
                            </Badge>
                          ))
                        ) : (
                          <span className="text-muted-foreground text-xs">Any</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Switch
                        checked={product.enabled}
                        onCheckedChange={() => handleToggle(product)}
                      />
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openEdit(product)}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-destructive hover:text-destructive"
                          onClick={() => handleDelete(product.id)}
                        >
                          Delete
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
              {products.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                    No products yet. Add one to start monitoring.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
