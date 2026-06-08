import { escapeAttribute, escapeText, normaliseText } from './escaping.mjs'

export const STREAMING_FEED_DEFAULT_ITEMS = ['Shell ready', 'First streamed item', 'Second streamed item']
export const STREAMING_FEED_DEFAULT_DELAY_MS = 25

export async function* streamStreamingFeed({
  islandId = 'streamingFeed',
  title = 'Streaming SSR feed',
  items = STREAMING_FEED_DEFAULT_ITEMS,
  delayMs = STREAMING_FEED_DEFAULT_DELAY_MS,
} = {}) {
  const safeIslandId = escapeAttribute(normaliseText(islandId, 'streamingFeed'))
  const safeTitle = escapeText(normaliseText(title, 'Streaming SSR feed'))
  const normalisedItems = Array.isArray(items) && items.length > 0 ? items : STREAMING_FEED_DEFAULT_ITEMS
  const normalisedDelayMs = normaliseDelay(delayMs)

  yield `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${safeTitle}</title>
    <style>
      body { font-family: Inter, ui-sans-serif, system-ui, sans-serif; margin: 0; padding: 32px; color: #0f172a; }
      main { margin: 0 auto; max-width: 760px; }
      .vp-streaming-feed { border: 1px solid #14b8a6; border-radius: 16px; margin: 24px 0; overflow: hidden; }
      .vp-streaming-feed header { background: #0f766e; color: white; padding: 20px; }
      .vp-streaming-feed ol { margin: 0; padding: 20px 20px 20px 44px; }
      .vp-streaming-feed li { margin: 8px 0; }
      .vp-streaming-feed footer { background: #ccfbf1; color: #115e59; padding: 12px 20px; }
    </style>
  </head>
  <body>
    <main>
      <section class="vp-streaming-feed" data-streaming-feed="${safeIslandId}" data-streaming-feed-shell>
        <header><span>Streaming SSR island</span><h1>${safeTitle}</h1></header>
        <ol>
`

  for (const [index, item] of normalisedItems.entries()) {
    await delay(normalisedDelayMs)
    yield `          <li data-streaming-feed-item="${index + 1}">${escapeText(normaliseText(item, `Item ${index + 1}`))}</li>
`
  }

  yield `        </ol>
        <footer data-streaming-feed-complete>Streaming feed complete</footer>
      </section>
    </main>
  </body>
</html>`
}

export async function renderStreamingFeedHtml(options) {
  let html = ''

  for await (const chunk of streamStreamingFeed(options)) {
    html += chunk
  }

  return html
}

function normaliseDelay(value) {
  const number = Number(value)

  return Number.isFinite(number) && number >= 0 ? number : STREAMING_FEED_DEFAULT_DELAY_MS
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
