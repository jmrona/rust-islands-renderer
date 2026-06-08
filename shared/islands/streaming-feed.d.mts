export const STREAMING_FEED_DEFAULT_ITEMS: string[]
export const STREAMING_FEED_DEFAULT_DELAY_MS: number

export function streamStreamingFeed(options?: {
  islandId?: unknown
  title?: unknown
  items?: unknown
  delayMs?: unknown
}): AsyncGenerator<string>

export function renderStreamingFeedHtml(options?: {
  islandId?: unknown
  title?: unknown
  items?: unknown
  delayMs?: unknown
}): Promise<string>
