import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import path from 'path'
import fs from 'fs'

const dbPath = process.env.DATABASE_URL || './data/monitor.db'
const resolvedPath = path.resolve(dbPath)

// Ensure data directory exists
const dir = path.dirname(resolvedPath)
if (!fs.existsSync(dir)) {
  fs.mkdirSync(dir, { recursive: true })
}

const sqlite = new Database(resolvedPath)
sqlite.pragma('journal_mode = WAL')
const db = drizzle(sqlite)

console.log('Running migrations...')
migrate(db, { migrationsFolder: './drizzle' })
console.log('Migrations complete!')

sqlite.close()
