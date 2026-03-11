import cron from 'node-cron'
import { runMonitor } from '@/lib/monitor'
import { sendNotification } from '@/lib/notifier'
import { logger } from '@/lib/logger'

let isInitialized = false

export function initScheduler() {
  if (isInitialized) return
  isInitialized = true

  // Every Wednesday at 8:00 AM Sydney time
  cron.schedule(
    '0 8 * * 3',
    async () => {
      logger.info('Scheduled monitor run started (Wed 8am Sydney)')
      try {
        const results = await runMonitor()
        await sendNotification(results)
        logger.info({ count: results.length }, 'Scheduled run complete')
      } catch (err) {
        logger.error({ error: (err as Error).message }, 'Scheduled run failed')
      }
    },
    {
      timezone: 'Australia/Sydney',
    }
  )

  logger.info('Scheduler initialized: Wed 8:00 AM Australia/Sydney')
}
