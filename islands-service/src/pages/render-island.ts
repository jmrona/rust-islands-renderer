import type { APIRoute } from 'astro'
import { renderCounterIsland } from '../../../shared/islands/counter.mjs'
import { renderHeroIsland } from '../../../shared/islands/hero.mjs'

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

export const POST: APIRoute = async ({ request }) => {
  const renderRequest = (await request.json()) as IslandRenderRequest
  const { island, context } = renderRequest

  if (island.strategy === 'CLIENT') {
    return Response.json(
      { message: 'CLIENT islands are mounted by the render pod, not Astro' },
      { status: 400 },
    )
  }

  if (island.component === 'HeroBanner') {
    return Response.json(renderSharedHero(island, context, 'Astro'))
  }

  if (island.component === 'Counter') {
    return Response.json(renderSharedCounter(island, 'Astro'))
  }

  return Response.json(
    { message: `Unknown island component: ${island.component}` },
    { status: 400 },
  )
}

function renderSharedHero(
  island: IslandDescriptor,
  context: RenderContext,
  renderer: 'Astro',
): IslandRenderResponse {
  return {
    islandId: island.islandId,
    html: renderHeroIsland({
      islandId: island.islandId,
      eyebrow: island.props.eyebrow,
      title: island.props.title,
      brand: context.brand,
      locale: context.locale,
    }),
    cachePolicy: {
      ttlSeconds: 120,
      private: false,
      varyBy: ['brand', 'locale', 'segments'],
    },
    diagnostics: [`${renderer} rendered ${island.component} as ${island.strategy}`],
  }
}

function renderSharedCounter(island: IslandDescriptor, renderer: 'Astro'): IslandRenderResponse {
  return {
    islandId: island.islandId,
    html: renderCounterIsland({
      islandId: island.islandId,
      initialCount: island.props.initialCount,
      label: island.props.label,
    }),
    cachePolicy: {
      ttlSeconds: 30,
      private: false,
      varyBy: ['brand', 'locale', 'segments'],
    },
    diagnostics: [`${renderer} rendered ${island.component} as ${island.strategy}`],
  }
}
