import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { products } from '../src/lib/db/schema'
import path from 'path'

const dbPath = process.env.DATABASE_URL || './data/monitor.db'
const sqlite = new Database(path.resolve(dbPath))
sqlite.pragma('journal_mode = WAL')
const db = drizzle(sqlite)

const initialProducts = [
  {
    id: 'dental_floss',
    name: 'Dental Floss',
    searchKeywords: JSON.stringify(['dental floss', 'floss picks']),
    brands: JSON.stringify([]),
    enabled: true,
    createdAt: new Date(),
  },
  {
    id: 'laundry_liquid',
    name: 'Laundry Liquid',
    searchKeywords: JSON.stringify(['laundry liquid', 'washing liquid']),
    brands: JSON.stringify(['omo', 'radiant', 'cold power', 'earth choice']),
    enabled: true,
    createdAt: new Date(),
  },
  {
    id: 'toothpaste',
    name: 'Toothpaste',
    searchKeywords: JSON.stringify(['toothpaste']),
    brands: JSON.stringify(['colgate', 'sensodyne', 'oral-b']),
    enabled: true,
    createdAt: new Date(),
  },
  {
    id: 'kleenex_tissue',
    name: 'Kleenex Tissue',
    searchKeywords: JSON.stringify(['kleenex tissue']),
    brands: JSON.stringify(['kleenex']),
    enabled: true,
    createdAt: new Date(),
  },
  {
    id: 'wgac_toilet_paper',
    name: 'Who Gives A Crap Toilet Paper',
    searchKeywords: JSON.stringify(['who gives a crap toilet paper']),
    brands: JSON.stringify(['who gives a crap']),
    enabled: true,
    createdAt: new Date(),
  },
]

console.log('Seeding products...')

for (const product of initialProducts) {
  db.insert(products)
    .values(product)
    .onConflictDoNothing()
    .run()
  console.log(`  + ${product.name} (${product.id})`)
}

console.log('Seed complete!')
sqlite.close()
