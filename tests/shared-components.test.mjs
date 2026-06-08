import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { renderClientGreetingIsland } from '../shared/islands/client-greeting.mjs'
import { renderHeroIsland } from '../shared/islands/hero.mjs'

test('renders the shared hero with Qwik visual style', () => {
  const html = renderHeroIsland({
    islandId: 'hero',
    eyebrow: 'Rust shell + shared island',
    title: 'Server-rendered content from shared Hero',
    brand: 'vanilla',
    locale: 'en',
  })

  assert.match(html, /data-vp-hero-island="hero"/)
  assert.match(html, /Server-rendered content from shared Hero/)
  assert.match(html, /border: 1px solid #c084fc/)
  assert.match(html, /linear-gradient\(135deg, #3b0764, #0f172a\)/)
  assert.match(html, /<style data-vp-hero-style>/)
})

test('renders the shared client greeting with inline client behaviour', () => {
  const html = renderClientGreetingIsland({ islandId: 'clientGreeting', name: 'Ada' })

  assert.match(html, /data-vp-client-greeting="clientGreeting"/)
  assert.match(html, /data-client-greeting-output/)
  assert.match(html, /Hello, Ada/)
  assert.match(html, /<style data-vp-client-greeting-style>/)
  assert.match(html, /data-vp-client-greeting-script="clientGreeting"/)
  assert.match(html, /textContent = greeting/)
})

test('shared components escape dynamic values', () => {
  const hero = renderHeroIsland({ islandId: 'hero"><x>', eyebrow: '<eyebrow>', title: '<title>' })
  const greeting = renderClientGreetingIsland({ islandId: 'client"><x>', name: '<Ada & Grace>' })

  assert.match(hero, /data-vp-hero-island="hero&quot;&gt;&lt;x&gt;"/)
  assert.match(hero, /&lt;title&gt;/)
  assert.match(greeting, /data-vp-client-greeting="client&quot;&gt;&lt;x&gt;"/)
  assert.match(greeting, /Hello, &lt;Ada &amp; Grace&gt;/)
})

test('demo no longer references ProfileCard or CartSummary', async () => {
  const rust = await readFile(new URL('../render-pod/src/main.rs', import.meta.url), 'utf8')
  const benchmark = await readFile(new URL('../scripts/benchmark-renderers.mjs', import.meta.url), 'utf8')
  const repeat = await readFile(new URL('../scripts/benchmark-repeat.mjs', import.meta.url), 'utf8')

  for (const content of [rust, benchmark, repeat]) {
    assert.doesNotMatch(content, /ProfileCard/)
    assert.doesNotMatch(content, /CartSummary/)
    assert.doesNotMatch(content, /profile/)
    assert.doesNotMatch(content, /cart/)
  }
})
