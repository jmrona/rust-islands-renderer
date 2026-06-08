import { pathToFileURL } from 'node:url'
import { performance } from 'node:perf_hooks'

const DEFAULT_RENDERERS = ['astro', 'qwik', 'preact', 'remix']
const ISLAND_IDS = ['hero', 'clientGreeting', 'counter']

export function averageBenchmarkSummaries(summaries) {
  if (summaries.length === 0) {
    throw new Error('Cannot average zero benchmark summaries')
  }

  const [first] = summaries

  return {
    renderer: first.renderer,
    runs: summaries.length,
    requests: first.requests,
    warmups: first.warmups,
    errors: mean(summaries.map((summary) => summary.errors)),
    observedMeanMs: mean(summaries.map((summary) => summary.observedMeanMs)),
    observedMedianMs: mean(summaries.map((summary) => summary.observedMedianMs)),
    observedP95Ms: mean(summaries.map((summary) => summary.observedP95Ms)),
    renderHeaderMeanMs: mean(summaries.map((summary) => summary.renderHeaderMeanMs)),
    spliceHeaderMeanMs: mean(summaries.map((summary) => summary.spliceHeaderMeanMs)),
    responseBytesMean: mean(summaries.map((summary) => summary.responseBytesMean)),
    islandMeansMs: Object.fromEntries(
      ISLAND_IDS.map((islandId) => [
        islandId,
        mean(summaries.map((summary) => summary.islandMeansMs[islandId])),
      ]),
    ),
  }
}

export async function runBenchmarkSummary({ renderer, requests, warmups, renderPodUrl }) {
  for (let index = 0; index < warmups; index += 1) {
    await measure(renderer, renderPodUrl)
  }

  const samples = []

  for (let index = 0; index < requests; index += 1) {
    samples.push(await measure(renderer, renderPodUrl))
  }

  return summarise(renderer, samples, requests, warmups)
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const renderers = args.renderer ? [args.renderer] : DEFAULT_RENDERERS
  const runs = Number(args.runs ?? process.env.BENCH_RUNS ?? '3')
  const requests = Number(args.requests ?? process.env.BENCH_REQUESTS ?? '20')
  const warmups = Number(args.warmups ?? process.env.BENCH_WARMUPS ?? '3')
  const renderPodUrl = process.env.RENDER_POD_URL ?? 'http://localhost:3000'

  validatePositiveInteger('runs', runs)
  validatePositiveInteger('requests', requests)
  validateNonNegativeInteger('warmups', warmups)

  for (const renderer of renderers) {
    if (!DEFAULT_RENDERERS.includes(renderer)) {
      throw new Error(`Unsupported renderer: ${renderer}`)
    }

    const summaries = []

    for (let index = 0; index < runs; index += 1) {
      summaries.push(await runBenchmarkSummary({ renderer, requests, warmups, renderPodUrl }))
    }

    printAverageSummary(averageBenchmarkSummaries(summaries))
  }
}

async function measure(renderer, renderPodUrl) {
  const started = performance.now()
  const response = await fetch(`${renderPodUrl}/render?renderer=${renderer}`)
  const html = await response.text()
  const observedMs = performance.now() - started

  return {
    ok: response.ok,
    observedMs,
    renderMs: numberHeader(response, 'x-render-duration-ms'),
    spliceMs: numberHeader(response, 'x-splice-duration-ms'),
    islandTimings: parseIslandTimings(response.headers.get('x-island-timings') ?? ''),
    bytes: Buffer.byteLength(html),
  }
}

function summarise(renderer, samples, requests, warmups) {
  const successful = samples.filter((sample) => sample.ok)

  return {
    renderer,
    requests,
    warmups,
    errors: samples.length - successful.length,
    observedMeanMs: mean(successful.map((sample) => sample.observedMs)),
    observedMedianMs: percentile(successful.map((sample) => sample.observedMs), 50),
    observedP95Ms: percentile(successful.map((sample) => sample.observedMs), 95),
    renderHeaderMeanMs: mean(successful.map((sample) => sample.renderMs)),
    spliceHeaderMeanMs: mean(successful.map((sample) => sample.spliceMs)),
    responseBytesMean: mean(successful.map((sample) => sample.bytes)),
    islandMeansMs: Object.fromEntries(
      ISLAND_IDS.map((islandId) => {
        const values = successful
          .map((sample) => sample.islandTimings[islandId])
          .filter((value) => typeof value === 'number')

        return [islandId, mean(values)]
      }),
    ),
  }
}

function printAverageSummary(summary) {
  console.log(`\n${summary.renderer.toUpperCase()} REPEATED AVERAGE`)
  console.log(`runs: ${summary.runs}`)
  console.log(`requests per run: ${summary.requests}`)
  console.log(`warmups per run: ${summary.warmups}`)
  console.log(`average errors: ${summary.errors.toFixed(2)}`)
  console.log(`average observed mean: ${summary.observedMeanMs.toFixed(2)}ms`)
  console.log(`average observed median: ${summary.observedMedianMs.toFixed(2)}ms`)
  console.log(`average observed p95: ${summary.observedP95Ms.toFixed(2)}ms`)
  console.log(`average render header mean: ${summary.renderHeaderMeanMs.toFixed(2)}ms`)
  console.log(`average splice header mean: ${summary.spliceHeaderMeanMs.toFixed(2)}ms`)
  console.log(`average response bytes mean: ${summary.responseBytesMean.toFixed(0)}`)

  for (const islandId of ISLAND_IDS) {
    console.log(`average ${islandId} mean: ${summary.islandMeansMs[islandId].toFixed(2)}ms`)
  }
}

function parseArgs(rawArgs) {
  return Object.fromEntries(
    rawArgs.map((arg) => {
      const [key, value = 'true'] = arg.replace(/^--/, '').split('=')
      return [key, value]
    }),
  )
}

function validatePositiveInteger(name, value) {
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${name} must be a positive integer`)
  }
}

function validateNonNegativeInteger(name, value) {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${name} must be a non-negative integer`)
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

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main()
}
