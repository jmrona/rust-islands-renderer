import type { APIRoute } from 'astro'
import { streamStreamingFeed } from '../../../shared/islands/streaming-feed.mjs'

interface IslandRenderRequest {
  island: IslandDescriptor
  context: RenderContext
}

interface IslandDescriptor {
  islandId: string
  component: string
  strategy: 'SERVER' | 'CLIENT' | 'HYDRATED'
  hydration: 'NONE' | 'LOAD' | 'IDLE' | 'VISIBLE'
  props: Record<string, unknown>
}

interface RenderContext {
  route: string
  locale: string
  brand: string
  segments: string[]
  traceparent: string
}

export const POST: APIRoute = async ({ request }) => {
  const renderRequest = (await request.json()) as IslandRenderRequest
  const validationError = validateStreamingFeedRequest(renderRequest)

  if (validationError) {
    return Response.json({ message: validationError }, { status: 400 })
  }

  return new Response(toReadableStream(streamStreamingFeed(renderRequest.island.props)), {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'x-stream-renderer': 'astro',
    },
  })
}

function validateStreamingFeedRequest(renderRequest: IslandRenderRequest): string | null {
  const { island } = renderRequest

  if (island.component !== 'StreamingFeed') {
    return `Unknown streaming island component: ${island.component}`
  }

  if (island.strategy !== 'SERVER') {
    return `StreamingFeed must be SERVER, not ${island.strategy}, for Astro`
  }

  return null
}

function toReadableStream(chunks: AsyncGenerator<string>): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()

  return new ReadableStream({
    async start(controller) {
      try {
        for await (const chunk of chunks) {
          controller.enqueue(encoder.encode(chunk))
        }

        controller.close()
      } catch (error) {
        controller.error(error)
      }
    },
  })
}
