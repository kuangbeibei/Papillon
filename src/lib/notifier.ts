import nodemailer from 'nodemailer'
import { logger } from '@/lib/logger'
import type { ProductResult } from '@/types'

function buildEmailHtml(results: ProductResult[], date: string): string {
  const colesResults = results.filter((r) => r.store === 'Coles')
  const woolworthsResults = results.filter((r) => r.store === 'Woolworths')
  const onSale = results.filter((r) => r.discountPercent && r.discountPercent > 0)
  const halfPrice = results.filter((r) => r.isHalfPrice)

  const renderItem = (item: ProductResult) => {
    let color = '#888'
    if (item.isHalfPrice) color = '#e53e3e'
    else if (item.discountPercent && item.discountPercent >= 30) color = '#dd6b20'
    else if (item.discountPercent && item.discountPercent > 0) color = '#38a169'

    const discountBadge = item.discountPercent
      ? `<span style="background:${color};color:white;padding:2px 8px;border-radius:12px;font-size:12px;margin-left:8px;">${item.isHalfPrice ? 'HALF PRICE' : `-${item.discountPercent}%`}</span>`
      : ''

    const originalPriceHtml = item.originalPrice
      ? `<span style="text-decoration:line-through;color:#888;margin-left:8px;">$${item.originalPrice.toFixed(2)}</span>`
      : ''

    return `
      <tr>
        <td style="padding:8px 12px;border-bottom:1px solid #eee;">
          <a href="${item.url}" style="color:#2b6cb0;text-decoration:none;">${item.itemName}</a>
        </td>
        <td style="padding:8px 12px;border-bottom:1px solid #eee;">
          <strong style="color:${color};font-size:16px;">$${item.currentPrice.toFixed(2)}</strong>
          ${originalPriceHtml}
          ${discountBadge}
        </td>
      </tr>
    `
  }

  const renderStoreSection = (storeName: string, items: ProductResult[]) => {
    if (items.length === 0) return `<p style="color:#888;">No results from ${storeName}</p>`
    return `
      <h2 style="color:#2d3748;border-bottom:2px solid #e2e8f0;padding-bottom:8px;">${storeName}</h2>
      <table style="width:100%;border-collapse:collapse;">
        <thead>
          <tr style="background:#f7fafc;">
            <th style="padding:8px 12px;text-align:left;color:#718096;">Product</th>
            <th style="padding:8px 12px;text-align:left;color:#718096;">Price</th>
          </tr>
        </thead>
        <tbody>
          ${items.map(renderItem).join('')}
        </tbody>
      </table>
    `
  }

  return `
    <!DOCTYPE html>
    <html>
    <body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:600px;margin:0 auto;padding:20px;background:#fff;">
      <h1 style="color:#1a202c;">Supermarket Deals - ${date}</h1>
      <div style="display:flex;gap:16px;margin-bottom:24px;">
        <div style="background:#f0fff4;padding:12px 20px;border-radius:8px;border:1px solid #c6f6d5;">
          <strong style="color:#38a169;font-size:24px;">${onSale.length}</strong>
          <div style="color:#276749;font-size:12px;">Items on Sale</div>
        </div>
        <div style="background:#fff5f5;padding:12px 20px;border-radius:8px;border:1px solid #fed7d7;">
          <strong style="color:#e53e3e;font-size:24px;">${halfPrice.length}</strong>
          <div style="color:#9b2c2c;font-size:12px;">Half Price</div>
        </div>
      </div>
      ${renderStoreSection('Coles', colesResults)}
      <br/>
      ${renderStoreSection('Woolworths', woolworthsResults)}
      <hr style="margin-top:24px;border:none;border-top:1px solid #e2e8f0;"/>
      <p style="color:#a0aec0;font-size:12px;">Supermarket Monitor - Auto-generated report</p>
    </body>
    </html>
  `
}

export async function sendNotification(results: ProductResult[]): Promise<void> {
  const sender = process.env.EMAIL_SENDER
  const password = process.env.EMAIL_APP_PASSWORD
  const recipients = process.env.EMAIL_RECIPIENTS

  if (!sender || !password || !recipients) {
    logger.warn('Email not configured, skipping notification')
    return
  }

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: sender,
      pass: password,
    },
  })

  const date = new Date().toLocaleDateString('en-AU', {
    timeZone: 'Australia/Sydney',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })

  const onSale = results.filter((r) => r.discountPercent && r.discountPercent > 0)

  const subject = `\u{1F6D2} Supermarket Deals - ${date} | ${onSale.length} items on sale!`

  try {
    await transporter.sendMail({
      from: sender,
      to: recipients,
      subject,
      html: buildEmailHtml(results, date),
    })
    logger.info({ recipients }, 'Notification email sent')
  } catch (err) {
    logger.error({ error: (err as Error).message }, 'Failed to send email')
  }
}
