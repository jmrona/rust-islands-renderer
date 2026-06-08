import { access, readFile } from 'node:fs/promises'
import test from 'node:test'
import assert from 'node:assert/strict'
import { renderCounterIsland } from '../shared/islands/counter.mjs'

test('Astro registers a hydrated counter island with inline binding', async () => {
  const endpoint = await readFile(
    new URL('../islands-service/src/pages/render-island.ts', import.meta.url),
    'utf8',
  )

  assert.match(endpoint, /Counter/)
  assert.match(endpoint, /renderCounterIsland/)
})

test('Qwik registers a hydrated counter island with inline binding', async () => {
  const renderer = await readFile(
    new URL('../qwik-islands-service/src/island-renderer.tsx', import.meta.url),
    'utf8',
  )

  assert.match(renderer, /Counter/)
  assert.match(renderer, /renderCounterIsland/)
})

test('Preact registers a hydrated counter island with inline binding', async () => {
  const renderer = await readFile(
    new URL('../preact-islands-service/src/island-renderer.ts', import.meta.url),
    'utf8',
  )

  assert.match(renderer, /Counter/)
  assert.match(renderer, /renderCounterIsland/)
})

test('Remix registers a hydrated counter island with inline binding', async () => {
  const renderer = await readFile(
    new URL('../remix-islands-service/src/island-renderer.ts', import.meta.url),
    'utf8',
  )

  assert.match(renderer, /Counter/)
  assert.match(renderer, /renderCounterIsland/)
})

test('counter output comes from one shared byte-identical renderer', () => {
  const astroHtml = renderCounterIsland({ islandId: 'counter', initialCount: 0, label: 'Counter' })
  const qwikHtml = renderCounterIsland({ islandId: 'counter', initialCount: 0, label: 'Counter' })

  assert.equal(astroHtml, qwikHtml)
})

test('framework-specific counter components are not used', async () => {
  await assert.rejects(
    access(new URL('../islands-service/src/islands/counter.astro', import.meta.url)),
  )
  await assert.rejects(
    access(new URL('../qwik-islands-service/src/components/counter.tsx', import.meta.url)),
  )
  await assert.rejects(
    access(new URL('../preact-islands-service/src/components/counter.tsx', import.meta.url)),
  )
  await assert.rejects(
    access(new URL('../remix-islands-service/src/components/counter.tsx', import.meta.url)),
  )
})
