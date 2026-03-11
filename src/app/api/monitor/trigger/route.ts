import { NextResponse } from 'next/server'
import { runMonitor } from '@/lib/monitor'
import type { ProductResult } from '@/types'

// Store monitor state globally for SSE progress
let monitorState: {
  status: 'idle' | 'running' | 'done' | 'error'
  results: ProductResult[]
  completed: number
  total: number
  currentProduct?: string
  currentStore?: string
  error?: string
} = {
  status: 'idle',
  results: [],
  completed: 0,
  total: 0,
}

export async function GET() {
  return NextResponse.json(monitorState)
}

export async function POST() {
  if (monitorState.status === 'running') {
    return NextResponse.json({ error: 'Monitor is already running' }, { status: 409 })
  }

  monitorState = { status: 'running', results: [], completed: 0, total: 0 }

  // Run in background (don't await)
  runMonitor({
    onProgress: (product, store, completed, total) => {
      monitorState.currentProduct = product
      monitorState.currentStore = store
      monitorState.completed = completed
      monitorState.total = total
    },
    onResult: (results) => {
      monitorState.results.push(...results)
    },
    onError: (product, store, error) => {
      monitorState.error = `${product} @ ${store}: ${error}`
    },
  })
    .then((results) => {
      monitorState.status = 'done'
      monitorState.results = results
      monitorState.completed = monitorState.total
    })
    .catch((err) => {
      monitorState.status = 'error'
      monitorState.error = (err as Error).message
    })

  return NextResponse.json({ status: 'started' })
}
