import { createServer } from 'node:http'
import { createServer as createViteServer, type ViteDevServer } from 'vite'
import { streamStreamingFeed } from '../../shared/islands/streaming-feed.mjs'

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

interface IslandRenderResponse {
  islandId: string
  html: string
  cachePolicy: {
    ttlSeconds: number
    private: boolean
    varyBy: string[]
  }
  diagnostics: string[]
}

const port = Number(process.env.PREACT_ISLANDS_PORT ?? '4323')
const vite = await createViteServer({
  appType: 'custom',
  server: { middlewareMode: true },
})

const server = createServer(async (request, response) => {
  if (request.method === 'POST' && request.url === '/render-island-stream') {
    await sendStreamingIsland(request, response, 'Preact')
    return
  }

  if (request.method !== 'POST' || request.url !== '/render-island') {
    sendJson(response, 404, { message: 'Not found' })
    return
  }

  try {
    const renderRequest = JSON.parse(await readBody(request)) as IslandRenderRequest
    const islandResponse = await renderWithVite(vite, renderRequest)

    sendJson(response, 200, islandResponse)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    const status = message.startsWith('Unknown') || message.startsWith('CLIENT') ? 400 : 500

    sendJson(response, status, { message })
  }
})

server.listen(port, '127.0.0.1', () => {
  console.log(`Preact islands service listening on http://127.0.0.1:${port}/render-island`)
})

export async function renderIsland(renderRequest: IslandRenderRequest): Promise<IslandRenderResponse> {
  return renderWithVite(vite, renderRequest)
}

async function renderWithVite(
  viteServer: ViteDevServer,
  renderRequest: IslandRenderRequest,
): Promise<IslandRenderResponse> {
  const renderer = await viteServer.ssrLoadModule('/src/island-renderer.ts')

  return renderer.renderIsland(renderRequest) as Promise<IslandRenderResponse>
}

function readBody(request: NodeJS.ReadableStream): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []

    request.on('data', (chunk: Buffer) => chunks.push(chunk))
    request.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    request.on('error', reject)
  })
}

function sendJson(response: { writeHead: (status: number, headers: Record<string, string>) => void; end: (body: string) => void }, status: number, body: unknown): void {
  response.writeHead(status, { 'content-type': 'application/json' })
  response.end(JSON.stringify(body))
}

async function sendStreamingIsland(request: NodeJS.ReadableStream, response: { writeHead: (status: number, headers: Record<string, string>) => void; write: (chunk: string) => void; end: (body?: string) => void }, renderer: 'Preact'): Promise<void> {
  try {
    const renderRequest = JSON.parse(await readBody(request)) as IslandRenderRequest
    validateStreamingFeedRequest(renderRequest, renderer)

    response.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'x-stream-renderer': renderer.toLowerCase(),
    })

    for await (const chunk of streamStreamingFeed(renderRequest.island.props)) {
      response.write(chunk)
    }

    response.end()
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    response.writeHead(400, { 'content-type': 'application/json' })
    response.end(JSON.stringify({ message }))
  }
}

function validateStreamingFeedRequest(renderRequest: IslandRenderRequest, renderer: string): void {
  const { island } = renderRequest

  if (island.component !== 'StreamingFeed') {
    throw new Error(`Unknown streaming island component: ${island.component}`)
  }

  if (island.strategy !== 'SERVER') {
    throw new Error(`StreamingFeed must be SERVER, not ${island.strategy}, for ${renderer}`)
  }
}
