import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('package exposes check and dev scripts for the Preact service', async () => {
  const packageJson = JSON.parse(
    await readFile(new URL('../package.json', import.meta.url), 'utf8'),
  )

  assert.equal(packageJson.scripts.dev, 'tsx src/server.ts')
  assert.equal(packageJson.scripts.check, 'tsc --noEmit')
})

test('renderer preserves server, hydrated, and client-only island roles', async () => {
  const renderer = await readFile(
    new URL('../src/island-renderer.ts', import.meta.url),
    'utf8',
  )

  assert.match(renderer, /island\.strategy === 'CLIENT'/)
  assert.match(renderer, /CLIENT islands are mounted by the render pod, not Preact/)
  assert.match(renderer, /island\.component === 'HeroBanner'/)
  assert.match(renderer, /renderHeroIsland/)
  assert.match(renderer, /island\.component === 'Counter'/)
  assert.match(renderer, /renderCounterIsland/)
  assert.match(renderer, /'Preact'/)
})

test('server exposes the streaming island endpoint', async () => {
  const server = await readFile(new URL('../src/server.ts', import.meta.url), 'utf8')

  assert.match(server, /render-island-stream/)
  assert.match(server, /streamStreamingFeed/)
  assert.match(server, /text\/html; charset=utf-8/)
  assert.match(server, /StreamingFeed must be SERVER/)
})
