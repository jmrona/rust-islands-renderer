import test from 'node:test'
import assert from 'node:assert/strict'
import { averageBenchmarkSummaries } from '../scripts/benchmark-repeat.mjs'

test('averages benchmark summary values by renderer', () => {
  const summaries = [
    {
      renderer: 'astro',
      requests: 10,
      warmups: 2,
      errors: 1,
      observedMeanMs: 20,
      observedMedianMs: 18,
      observedP95Ms: 30,
      renderHeaderMeanMs: 15,
      spliceHeaderMeanMs: 1,
      responseBytesMean: 1000,
      islandMeansMs: { hero: 10, clientGreeting: 0, counter: 8 },
    },
    {
      renderer: 'astro',
      requests: 10,
      warmups: 2,
      errors: 3,
      observedMeanMs: 30,
      observedMedianMs: 22,
      observedP95Ms: 40,
      renderHeaderMeanMs: 25,
      spliceHeaderMeanMs: 3,
      responseBytesMean: 1200,
      islandMeansMs: { hero: 20, clientGreeting: 0, counter: 14 },
    },
  ]

  assert.deepEqual(averageBenchmarkSummaries(summaries), {
    renderer: 'astro',
    runs: 2,
    requests: 10,
    warmups: 2,
    errors: 2,
    observedMeanMs: 25,
    observedMedianMs: 20,
    observedP95Ms: 35,
    renderHeaderMeanMs: 20,
    spliceHeaderMeanMs: 2,
    responseBytesMean: 1100,
    islandMeansMs: { hero: 15, clientGreeting: 0, counter: 11 },
  })
})
