import { performance } from 'node:perf_hooks'
import { pathToFileURL } from 'node:url'

const DEFAULT_RENDERERS = ['astro', 'qwik', 'preact', 'remix']
const STREAM_MARKERS = {
  shell: 'data-streaming-feed-shell',
  item1: 'data-streaming-feed-item="1"',
  item2: 'data-streaming-feed-item="2"',
  item3: 'data-streaming-feed-item="3"',
  complete: 'data-streaming-feed-complete',
}

export async function runStreamBenchmarkSummary({ renderer, requests, warmups, renderPodUrl }) {
  for (let index = 0; index < warmups; index += 1) {
    await measureStream(renderer, renderPodUrl)
  }

  const samples = []

  for (let index = 0; index < requests; index += 1) {
    samples.push(await measureStream(renderer, renderPodUrl))
  }

  return summariseStream(renderer, samples, requests, warmups)
}

export function summariseStream(renderer, samples, requests, warmups) {
  const successful = samples.filter((sample) => sample.ok && sample.markers.complete !== undefined)

  return {
    renderer,
    requests,
    warmups,
    errors: samples.length - successful.length,
    ttfbMeanMs: mean(successful.map((sample) => sample.ttfbMs)),
    ttfbMedianMs: percentile(successful.map((sample) => sample.ttfbMs), 50),
    ttfbP95Ms: percentile(successful.map((sample) => sample.ttfbMs), 95),
    firstChunkMeanMs: mean(successful.map((sample) => sample.firstChunkMs)),
    firstChunkMedianMs: percentile(successful.map((sample) => sample.firstChunkMs), 50),
    firstChunkP95Ms: percentile(successful.map((sample) => sample.firstChunkMs), 95),
    completeMeanMs: mean(successful.map((sample) => sample.completeMs)),
    completeMedianMs: percentile(successful.map((sample) => sample.completeMs), 50),
    completeP95Ms: percentile(successful.map((sample) => sample.completeMs), 95),
    chunkCountMean: mean(successful.map((sample) => sample.chunkCount)),
    responseBytesMean: mean(successful.map((sample) => sample.bytes)),
    markerMeansMs: Object.fromEntries(
      Object.keys(STREAM_MARKERS).map((markerName) => [
        markerName,
        mean(successful.map((sample) => sample.markers[markerName]).filter((value) => typeof value === 'number')),
      ]),
    ),
  }
}

export function recordMarkerOffsets(buffer, markers, elapsedMs) {
  const nextMarkers = { ...markers }

  for (const [name, marker] of Object.entries(STREAM_MARKERS)) {
    if (nextMarkers[name] === undefined && buffer.includes(marker)) {
      nextMarkers[name] = elapsedMs
    }
  }

  return nextMarkers
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const renderers = args.renderer ? [args.renderer] : DEFAULT_RENDERERS
  const requests = Number(args.requests ?? process.env.BENCH_REQUESTS ?? '20')
  const warmups = Number(args.warmups ?? process.env.BENCH_WARMUPS ?? '3')
  const renderPodUrl = process.env.RENDER_POD_URL ?? 'http://localhost:3000'

  for (const renderer of renderers) {
    if (!DEFAULT_RENDERERS.includes(renderer)) {
      throw new Error(`Unsupported renderer: ${renderer}`)
    }
  }

  for (const renderer of renderers) {
    printStreamSummary(await runStreamBenchmarkSummary({ renderer, requests, warmups, renderPodUrl }))
  }
}

export async function measureStream(renderer, renderPodUrl) {
  const started = performance.now()
  let response

  try {
    response = await fetch(`${renderPodUrl}/render-stream?renderer=${renderer}`)
  } catch (error) {
    const elapsedMs = performance.now() - started

    return {
      ok: false,
      status: 0,
      contentType: '',
      ttfbMs: elapsedMs,
      firstChunkMs: 0,
      completeMs: elapsedMs,
      chunkCount: 0,
      bytes: 0,
      markers: {},
      error: error instanceof Error ? error.message : String(error),
    }
  }

  const ttfbMs = performance.now() - started
  const reader = response.body?.getReader()
  const decoder = new TextDecoder()
  let firstChunkMs = 0
  let completeMs = ttfbMs
  let chunkCount = 0
  let bytes = 0
  let buffer = ''
  let markers = {}

  if (!reader) {
    return {
      ok: false,
      status: response.status,
      contentType: response.headers.get('content-type') ?? '',
      ttfbMs,
      firstChunkMs,
      completeMs,
      chunkCount,
      bytes,
      markers,
    }
  }

  try {
    while (true) {
      const { done, value } = await reader.read()
      const elapsedMs = performance.now() - started

      if (done) {
        completeMs = elapsedMs
        break
      }

      if (chunkCount === 0) {
        firstChunkMs = elapsedMs
      }

      chunkCount += 1
      bytes += value.byteLength
      buffer += decoder.decode(value, { stream: true })
      markers = recordMarkerOffsets(buffer, markers, elapsedMs)
    }
  } catch (error) {
    const elapsedMs = performance.now() - started

    return {
      ok: false,
      status: response.status,
      contentType: response.headers.get('content-type') ?? '',
      ttfbMs,
      firstChunkMs,
      completeMs: elapsedMs,
      chunkCount,
      bytes,
      markers,
      error: error instanceof Error ? error.message : String(error),
    }
  }

  buffer += decoder.decode()

  return {
    ok: response.ok,
    status: response.status,
    contentType: response.headers.get('content-type') ?? '',
    ttfbMs,
    firstChunkMs,
    completeMs,
    chunkCount,
    bytes,
    markers,
  }
}

function printStreamSummary(summary) {
  console.log(`\n${summary.renderer.toUpperCase()} STREAM`)
  console.log(`requests: ${summary.requests}`)
  console.log(`warmups: ${summary.warmups}`)
  console.log(`errors: ${summary.errors}`)
  console.log(`ttfb mean: ${summary.ttfbMeanMs.toFixed(2)}ms`)
  console.log(`ttfb median: ${summary.ttfbMedianMs.toFixed(2)}ms`)
  console.log(`ttfb p95: ${summary.ttfbP95Ms.toFixed(2)}ms`)
  console.log(`first chunk mean: ${summary.firstChunkMeanMs.toFixed(2)}ms`)
  console.log(`first chunk median: ${summary.firstChunkMedianMs.toFixed(2)}ms`)
  console.log(`first chunk p95: ${summary.firstChunkP95Ms.toFixed(2)}ms`)
  console.log(`complete mean: ${summary.completeMeanMs.toFixed(2)}ms`)
  console.log(`complete median: ${summary.completeMedianMs.toFixed(2)}ms`)
  console.log(`complete p95: ${summary.completeP95Ms.toFixed(2)}ms`)
  console.log(`chunk count mean: ${summary.chunkCountMean.toFixed(2)}`)
  console.log(`response bytes mean: ${summary.responseBytesMean.toFixed(0)}`)

  for (const markerName of Object.keys(STREAM_MARKERS)) {
    console.log(`${markerName} marker mean: ${summary.markerMeansMs[markerName].toFixed(2)}ms`)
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
