import test from 'node:test'
import assert from 'node:assert/strict'

test('package exposes check and dev scripts for the Qwik service', async () => {
  const packageJson = await import('../package.json', { with: { type: 'json' } })

  assert.equal(packageJson.default.scripts.dev, 'tsx src/server.tsx')
  assert.equal(packageJson.default.scripts.check, 'tsc --noEmit')
})

test('server exposes the streaming island endpoint', async () => {
  const server = await import('node:fs/promises').then(({ readFile }) =>
    readFile(new URL('../src/server.tsx', import.meta.url), 'utf8'),
  )

  assert.match(server, /render-island-stream/)
  assert.match(server, /streamStreamingFeed/)
  assert.match(server, /text\/html; charset=utf-8/)
  assert.match(server, /StreamingFeed must be SERVER/)
})
