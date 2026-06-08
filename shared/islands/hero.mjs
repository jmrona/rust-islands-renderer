import { escapeAttribute, escapeText, normaliseText } from './escaping.mjs'

export function renderHeroIsland({ islandId, eyebrow, title, brand, locale } = {}) {
  const id = normaliseText(islandId, 'hero')
  const safeEyebrow = escapeText(normaliseText(eyebrow, 'Rust shell + shared island'))
  const safeTitle = escapeText(normaliseText(title, 'Server-rendered content from shared Hero'))
  const safeBrand = escapeText(normaliseText(brand, 'vanilla'))
  const safeLocale = escapeText(normaliseText(locale, 'en'))

  return `<section class="vp-hero" data-vp-hero-island="${escapeAttribute(id)}" data-brand="${escapeAttribute(safeBrand)}">
  <p>${safeEyebrow} (Server rendered)</p>
  <h1>${safeTitle}</h1>
  <small>Rendered by shared Hero for ${safeBrand} / ${safeLocale}</small>
</section>
<style data-vp-hero-style>
  .vp-hero { border: 1px solid #c084fc; border-radius: 16px; margin: 24px 0; padding: 24px; background: linear-gradient(135deg, #3b0764, #0f172a); color: white; }
  .vp-hero p { color: #d8b4fe; font-weight: 700; letter-spacing: 0.08em; margin: 0 0 8px; text-transform: uppercase; }
  .vp-hero h1 { font-size: clamp(2rem, 6vw, 4rem); line-height: 0.95; margin: 0 0 16px; }
</style>`
}
