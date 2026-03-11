import pino from 'pino'
import path from 'path'
import fs from 'fs'

const logsDir = path.resolve('./logs')
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true })
}

const logFile = path.join(logsDir, 'monitor.log')

const streams = [
  { stream: process.stdout },
  { stream: fs.createWriteStream(logFile, { flags: 'a' }) },
]

export const logger = pino(
  { level: 'info' },
  pino.multistream(streams)
)
