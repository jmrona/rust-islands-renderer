import { renderCounterIsland } from '../../shared/islands/counter.mjs'
import { renderHeroIsland } from '../../shared/islands/hero.mjs'

export interface IslandRenderRequest {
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

export interface IslandRenderResponse {
  islandId: string
  html: string
  cachePolicy: {
    ttlSeconds: number
    private: boolean
    varyBy: string[]
  }
  diagnostics: string[]
}

export async function renderIsland(renderRequest: IslandRenderRequest): Promise<IslandRenderResponse> {
  const { island, context } = renderRequest

  if (island.strategy === 'CLIENT') {
    throw new Error('CLIENT islands are mounted by the render pod, not Preact')
  }

  if (island.component === 'HeroBanner') {
    return renderSharedHero(island, context, 'Preact')
  }

  if (island.component === 'Counter') {
    return renderSharedCounter(island, 'Preact')
  }

  throw new Error(`Unknown island component: ${island.component}`)
}

function renderSharedHero(
  island: IslandDescriptor,
  context: RenderContext,
  renderer: 'Preact',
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

function renderSharedCounter(island: IslandDescriptor, renderer: 'Preact'): IslandRenderResponse {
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
