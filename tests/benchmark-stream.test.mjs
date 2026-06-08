import test from 'node:test'
import assert from 'node:assert/strict'
import { measureStream, recordMarkerOffsets, summariseStream } from '../scripts/benchmark-stream-renderers.mjs'

test('records streaming marker offsets once', () => {
  const first = recordMarkerOffsets('<section data-streaming-feed-shell>', {}, 10)
  const second = recordMarkerOffsets(
    '<section data-streaming-feed-shell><li data-streaming-feed-item="1">A</li>',
    first,
    30,
  )

  assert.deepEqual(second, { shell: 10, item1: 30 })
})

test('summarises successful completed streaming samples', () => {
  const summary = summariseStream('astro', [
    {
      ok: true,
      ttfbMs: 10,
      firstChunkMs: 12,
      completeMs: 60,
      chunkCount: 4,
      bytes: 1000,
      markers: { shell: 12, item1: 25, item2: 40, item3: 55, complete: 60 },
    },
    {
      ok: true,
      ttfbMs: 20,
      firstChunkMs: 22,
      completeMs: 80,
      chunkCount: 6,
      bytes: 1200,
      markers: { shell: 22, item1: 35, item2: 50, item3: 65, complete: 80 },
    },
    {
      ok: true,
      ttfbMs: 5,
      firstChunkMs: 6,
      completeMs: 20,
      chunkCount: 1,
      bytes: 100,
      markers: {},
    },
  ], 3, 1)

  assert.equal(summary.errors, 1)
  assert.equal(summary.ttfbMeanMs, 15)
  assert.equal(summary.firstChunkMeanMs, 17)
  assert.equal(summary.completeMeanMs, 70)
  assert.equal(summary.chunkCountMean, 5)
  assert.equal(summary.responseBytesMean, 1100)
  assert.equal(summary.markerMeansMs.item1, 30)
})

test('summarises rejected streaming samples as errors', () => {
  const summary = summariseStream('astro', [
    {
      ok: false,
      ttfbMs: 1,
      firstChunkMs: 0,
      completeMs: 1,
      chunkCount: 0,
      bytes: 0,
      markers: {},
      error: 'connect failed',
    },
  ], 1, 0)

  assert.equal(summary.errors, 1)
  assert.equal(summary.ttfbMeanMs, 0)
  assert.equal(summary.completeMeanMs, 0)
})

test('measures mid-stream read failures as error samples', async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    headers: new Map([['content-type', 'text/html; charset=utf-8']]),
    body: {
      getReader() {
        return {
          async read() {
            throw new Error('stream interrupted')
          },
        }
      },
    },
  })

  try {
    const sample = await measureStream('astro', 'http://example.test')

    assert.equal(sample.ok, false)
    assert.equal(sample.status, 200)
    assert.equal(sample.error, 'stream interrupted')
  } finally {
    globalThis.fetch = originalFetch
  }
})
