# Supermarket Monitor

Australian supermarket price monitoring system for **Coles** and **Woolworths**. Tracks promotions, detects price drops, and sends email notifications.

## Features

- Monitor prices for specified products across Coles & Woolworths
- Automatic API endpoint discovery via Playwright with fetch fallback
- Dark-themed dashboard with deal summaries
- Product management (add/edit/delete/toggle monitoring)
- Price history charts (Recharts)
- Weekly email notifications (Wednesday 8am Sydney time)
- Manual trigger with real-time progress

## Tech Stack

Next.js 14, TypeScript, SQLite (better-sqlite3), Drizzle ORM, Playwright, node-cron, nodemailer, shadcn/ui, Tailwind CSS, Recharts

## Quick Start

```bash
# Install dependencies
npm install

# Install Playwright browser
npx playwright install chromium

# Initialize database & seed products
npm run db:generate
npm run db:migrate
npm run db:seed

# Start dev server
npm run dev
```

Visit http://localhost:3000

## Commands

| Command | Description |
|---|---|
| `npm run dev` | Start development server |
| `npm run build` | Production build |
| `npm run db:generate` | Generate Drizzle migrations |
| `npm run db:migrate` | Run database migrations |
| `npm run db:seed` | Seed initial products |
| `npm run monitor:run` | Run monitor + send email |
| `npm run monitor:dry-run` | Run monitor (no email) |

## Environment Variables

Copy `.env.example` to `.env.local` and configure:

```
EMAIL_SENDER=your_gmail@gmail.com
EMAIL_APP_PASSWORD=xxxx xxxx xxxx xxxx
EMAIL_RECIPIENTS=recipient@gmail.com
DATABASE_URL=./data/monitor.db
```

Gmail App Password: Settings > Security > 2-Step Verification > App passwords

## Railway Deployment

1. Push to GitHub
2. New Project > Deploy from GitHub repo
3. Add environment variables (set `DATABASE_URL=/app/data/monitor.db`)
4. Mount persistent volume at `/app/data`

### Playwright on Railway

Create `nixpacks.toml`:

```toml
[phases.setup]
aptPkgs = [
  "libnss3", "libatk1.0-0", "libatk-bridge2.0-0",
  "libcups2", "libdrm2", "libxkbcommon0", "libxcomposite1",
  "libxdamage1", "libxrandr2", "libgbm1", "libpango-1.0-0",
  "libcairo2", "libasound2", "libatspi2.0-0"
]

[phases.install]
cmds = ["npm install", "npx playwright install chromium"]
```

## Project Structure

```
src/
  app/              # Next.js pages & API routes
  lib/
    db/             # Drizzle schema & connection
    scrapers/       # Coles & Woolworths scrapers
    monitor.ts      # Main monitoring logic
    notifier.ts     # Email notifications
    scheduler.ts    # Cron job (Wed 8am Sydney)
  types/            # TypeScript interfaces
data/               # SQLite database
scripts/            # CLI scripts (migrate, seed, monitor)
```
