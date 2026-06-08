import { performance } from 'node:perf_hooks'

const args = new Map(
  process.argv.slice(2).map((arg) => {
    const [key, value = 'true'] = arg.replace(/^--/, '').split('=')
    return [key, value]
  }),
)

const DEFAULT_RENDERERS = ['astro', 'qwik', 'preact', 'remix']

const renderers = args.has('renderer') ? [args.get('renderer')] : DEFAULT_RENDERERS
const requests = Number(args.get('requests') ?? process.env.BENCH_REQUESTS ?? '20')
const warmups = Number(args.get('warmups') ?? process.env.BENCH_WARMUPS ?? '3')
const renderPodUrl = process.env.RENDER_POD_URL ?? 'http://localhost:3000'

for (const renderer of renderers) {
  if (!DEFAULT_RENDERERS.includes(renderer)) {
    throw new Error(`Unsupported renderer: ${renderer}`)
  }
}

for (const renderer of renderers) {
  for (let index = 0; index < warmups; index += 1) {
    await measure(renderer)
  }

  const samples = []

  for (let index = 0; index < requests; index += 1) {
    samples.push(await measure(renderer))
  }

  printSummary(renderer, samples)
}

async function measure(renderer) {
  const started = performance.now()
  const response = await fetch(`${renderPodUrl}/render?renderer=${renderer}`)
  const html = await response.text()
  const observedMs = performance.now() - started

  return {
    ok: response.ok,
    status: response.status,
    observedMs,
    renderMs: numberHeader(response, 'x-render-duration-ms'),
    spliceMs: numberHeader(response, 'x-splice-duration-ms'),
    islandTimings: parseIslandTimings(response.headers.get('x-island-timings') ?? ''),
    bytes: Buffer.byteLength(html),
  }
}

function printSummary(renderer, samples) {
  const successful = samples.filter((sample) => sample.ok)
  const errors = samples.length - successful.length

  console.log(`\n${renderer.toUpperCase()}`)
  console.log(`requests: ${samples.length}`)
  console.log(`warmups: ${warmups}`)
  console.log(`errors: ${errors}`)
  console.log(`observed mean: ${mean(successful.map((sample) => sample.observedMs)).toFixed(2)}ms`)
  console.log(`observed median: ${percentile(successful.map((sample) => sample.observedMs), 50).toFixed(2)}ms`)
  console.log(`observed p95: ${percentile(successful.map((sample) => sample.observedMs), 95).toFixed(2)}ms`)
  console.log(`render header mean: ${mean(successful.map((sample) => sample.renderMs)).toFixed(2)}ms`)
  console.log(`splice header mean: ${mean(successful.map((sample) => sample.spliceMs)).toFixed(2)}ms`)
  console.log(`response bytes mean: ${mean(successful.map((sample) => sample.bytes)).toFixed(0)}`)

  for (const islandId of ['hero', 'clientGreeting', 'counter']) {
    const values = successful
      .map((sample) => sample.islandTimings[islandId])
      .filter((value) => typeof value === 'number')

    console.log(`${islandId} mean: ${mean(values).toFixed(2)}ms`)
  }
}

function numberHeader(response, name) {
  return Number(response.headers.get(name) ?? '0')
}

function parseIslandTimings(value) {
  return Object.fromEntries(
    value
      .split(';')
      .filter(Boolean)
      .map((entry) => {
        const [id, rawTiming] = entry.split('=')
        return [id, Number(rawTiming.replace('ms', ''))]
      }),
  )
}

function mean(values) {
  if (values.length === 0) {
    return 0
  }

  return values.reduce((sum, value) => sum + value, 0) / values.length
}

function percentile(values, p) {
  if (values.length === 0) {
    return 0
  }

  const sorted = [...values].sort((left, right) => left - right)
  const index = Math.ceil((p / 100) * sorted.length) - 1

  return sorted[Math.max(0, index)]
}
