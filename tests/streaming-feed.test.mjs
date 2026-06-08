import test from 'node:test'
import assert from 'node:assert/strict'
import { renderStreamingFeedHtml, STREAMING_FEED_DEFAULT_ITEMS } from '../shared/islands/streaming-feed.mjs'

test('renders streaming feed markers in order', async () => {
  const html = await renderStreamingFeedHtml({ islandId: 'streamingFeed', delayMs: 0 })
  const shell = html.indexOf('data-streaming-feed-shell')
  const first = html.indexOf('data-streaming-feed-item="1"')
  const second = html.indexOf('data-streaming-feed-item="2"')
  const third = html.indexOf('data-streaming-feed-item="3"')
  const complete = html.indexOf('data-streaming-feed-complete')

  assert.equal(STREAMING_FEED_DEFAULT_ITEMS.length, 3)
  assert.ok(shell > -1)
  assert.ok(first > shell)
  assert.ok(second > first)
  assert.ok(third > second)
  assert.ok(complete > third)
})

test('escapes streaming feed dynamic values', async () => {
  const html = await renderStreamingFeedHtml({
    islandId: 'feed"><script>',
    title: '<Streaming & feed>',
    items: ['<one>', 'two & three'],
    delayMs: 0,
  })

  assert.match(html, /data-streaming-feed="feed&quot;&gt;&lt;script&gt;"/)
  assert.match(html, /&lt;Streaming &amp; feed&gt;/)
  assert.match(html, /&lt;one&gt;/)
  assert.match(html, /two &amp; three/)
})
