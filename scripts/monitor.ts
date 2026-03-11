import { runMonitor } from '../src/lib/monitor'
import { sendNotification } from '../src/lib/notifier'

const isDryRun = process.argv.includes('--dry-run')

async function main() {
  console.log(`\n=== Supermarket Monitor ${isDryRun ? '(DRY RUN)' : ''} ===\n`)

  const results = await runMonitor({
    onProgress: (product, store, completed, total) => {
      console.log(`[${completed + 1}/${total}] Checking ${product} on ${store}...`)
    },
    onResult: (results) => {
      for (const r of results) {
        const discount = r.discountPercent ? ` (-${r.discountPercent}%)` : ''
        const half = r.isHalfPrice ? ' [HALF PRICE]' : ''
        const original = r.originalPrice ? ` (was $${r.originalPrice.toFixed(2)})` : ''
        console.log(
          `  ${r.store}: ${r.itemName} - $${r.currentPrice.toFixed(2)}${original}${discount}${half}`
        )
      }
    },
    onError: (product, store, error) => {
      console.error(`  ERROR: ${product} @ ${store}: ${error}`)
    },
  })

  console.log(`\n--- Summary ---`)
  console.log(`Total items found: ${results.length}`)
  console.log(`On sale: ${results.filter((r) => r.discountPercent && r.discountPercent > 0).length}`)
  console.log(`Half price: ${results.filter((r) => r.isHalfPrice).length}`)

  if (!isDryRun) {
    console.log('\nSending notification email...')
    await sendNotification(results)
    console.log('Done!')
  } else {
    console.log('\n(Dry run - email not sent)')
  }
}

main().catch((err) => {
  console.error('Monitor failed:', err)
  process.exit(1)
})
