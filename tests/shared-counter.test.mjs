import test from 'node:test'
import assert from 'node:assert/strict'
import { renderCounterIsland } from '../shared/islands/counter.mjs'

test('renders the canonical counter fragment', () => {
  const html = renderCounterIsland({ islandId: 'counter', initialCount: 0, label: 'Counter' })

  assert.match(html, /data-vp-counter-island="counter"/)
  assert.match(html, /data-counter-initial-count="0"/)
  assert.match(html, /Count: <strong data-counter-value>0<\/strong>/)
  assert.match(html, /<button type="button" data-counter-button>Counter<\/button>/)
  assert.match(html, /<style data-vp-counter-style>/)
  assert.match(html, /data-vp-counter-hydration="counter"/)
  assert.match(html, /data-counter-bound/)
})

test('escapes dynamic counter values', () => {
  const html = renderCounterIsland({
    islandId: 'counter"><script>',
    initialCount: Number.NaN,
    label: '<Increment & win>',
  })

  assert.match(html, /data-vp-counter-island="counter&quot;&gt;&lt;script&gt;"/)
  assert.match(html, /data-counter-initial-count="0"/)
  assert.match(html, />&lt;Increment &amp; win&gt;<\/button>/)
  assert.doesNotMatch(html, /<Increment & win>/)
})
