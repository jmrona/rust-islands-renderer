import { readFile } from 'node:fs/promises'
import test from 'node:test'
import assert from 'node:assert/strict'

test('documents npm commands as the primary local workflow', async () => {
  const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8')

  assert.match(readme, /npm run setup/)
  assert.match(readme, /npm run islands/)
  assert.match(readme, /npm run islands:astro/)
  assert.match(readme, /npm run islands:qwik/)
  assert.match(readme, /npm run islands:preact/)
  assert.match(readme, /npm run islands:remix/)
  assert.match(readme, /npm run render-pod/)
  assert.match(readme, /npm run bench/)
  assert.match(readme, /npm run bench:stream/)
  assert.match(readme, /npm run bench:astro:stream/)
  assert.match(readme, /npm run bench:qwik:stream/)
  assert.match(readme, /npm run bench:preact:stream/)
  assert.match(readme, /npm run bench:remix:stream/)
  assert.match(readme, /npm run bench:astro:repeat -- --runs=5/)
  assert.match(readme, /npm run bench:qwik:repeat -- --runs=5/)
  assert.match(readme, /npm run bench:preact:repeat -- --runs=5/)
  assert.match(readme, /npm run bench:remix:repeat -- --runs=5/)
  assert.match(readme, /npm test/)
  assert.match(readme, /npm run check/)
})

test('provides npm scripts for every local task used in the README', async () => {
  const packageJson = JSON.parse(
    await readFile(new URL('../package.json', import.meta.url), 'utf8'),
  )

  assert.equal(
    packageJson.scripts.setup,
    'npm --prefix islands-service install && npm --prefix qwik-islands-service install && npm --prefix preact-islands-service install && npm --prefix remix-islands-service install',
  )
  assert.equal(
    packageJson.scripts.islands,
    'npm --prefix islands-service run dev -- --host 127.0.0.1 --port 4321',
  )
  assert.equal(
    packageJson.scripts['islands:astro'],
    'npm --prefix islands-service run dev -- --host 127.0.0.1 --port 4321',
  )
  assert.equal(
    packageJson.scripts['islands:qwik'],
    'npm --prefix qwik-islands-service run dev',
  )
  assert.equal(
    packageJson.scripts['islands:preact'],
    'npm --prefix preact-islands-service run dev',
  )
  assert.equal(
    packageJson.scripts['islands:remix'],
    'npm --prefix remix-islands-service run dev',
  )
  assert.equal(packageJson.scripts['render-pod'], 'cargo run -p render-pod')
  assert.equal(
    packageJson.scripts.check,
    'cargo check --workspace && npm --prefix islands-service run check && npm --prefix qwik-islands-service run check && npm --prefix preact-islands-service run check && npm --prefix remix-islands-service run check',
  )
  assert.equal(
    packageJson.scripts.test,
    'cargo test --workspace && npm --prefix islands-service test && npm --prefix qwik-islands-service test && npm --prefix preact-islands-service test && npm --prefix remix-islands-service test && node --test tests/*.test.mjs',
  )
  assert.equal(packageJson.scripts.bench, 'node scripts/benchmark-renderers.mjs')
  assert.equal(packageJson.scripts['bench:astro'], 'node scripts/benchmark-renderers.mjs --renderer=astro')
  assert.equal(packageJson.scripts['bench:qwik'], 'node scripts/benchmark-renderers.mjs --renderer=qwik')
  assert.equal(packageJson.scripts['bench:preact'], 'node scripts/benchmark-renderers.mjs --renderer=preact')
  assert.equal(packageJson.scripts['bench:remix'], 'node scripts/benchmark-renderers.mjs --renderer=remix')
  assert.equal(packageJson.scripts['bench:stream'], 'node scripts/benchmark-stream-renderers.mjs')
  assert.equal(packageJson.scripts['bench:astro:stream'], 'node scripts/benchmark-stream-renderers.mjs --renderer=astro')
  assert.equal(packageJson.scripts['bench:qwik:stream'], 'node scripts/benchmark-stream-renderers.mjs --renderer=qwik')
  assert.equal(packageJson.scripts['bench:preact:stream'], 'node scripts/benchmark-stream-renderers.mjs --renderer=preact')
  assert.equal(packageJson.scripts['bench:remix:stream'], 'node scripts/benchmark-stream-renderers.mjs --renderer=remix')
  assert.equal(packageJson.scripts['bench:repeat'], 'node scripts/benchmark-repeat.mjs')
  assert.equal(packageJson.scripts['bench:astro:repeat'], 'node scripts/benchmark-repeat.mjs --renderer=astro')
  assert.equal(packageJson.scripts['bench:qwik:repeat'], 'node scripts/benchmark-repeat.mjs --renderer=qwik')
  assert.equal(packageJson.scripts['bench:preact:repeat'], 'node scripts/benchmark-repeat.mjs --renderer=preact')
  assert.equal(packageJson.scripts['bench:remix:repeat'], 'node scripts/benchmark-repeat.mjs --renderer=remix')
  assert.equal(
    packageJson.scripts['splicer-wasm'],
    'cargo build -p html-splicer --target wasm32-unknown-unknown --release',
  )
})
