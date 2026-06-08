export function renderCounterIsland({ islandId, initialCount, label } = {}) {
  const normalisedIslandId = normaliseIslandId(islandId)
  const normalisedCount = normaliseInitialCount(initialCount)
  const escapedIslandId = escapeAttribute(normalisedIslandId)
  const escapedLabel = escapeText(label || 'Counter')
  const scriptIslandId = JSON.stringify(normalisedIslandId)

  return `<section class="vp-counter" data-vp-counter-island="${escapedIslandId}" data-counter-initial-count="${normalisedCount}">
  <div>
    <span>Hydrated island</span>
    <p>Count: <strong data-counter-value>${normalisedCount}</strong></p>
  </div>
  <button type="button" data-counter-button>${escapedLabel}</button>
</section>
<style data-vp-counter-style>
  .vp-counter { align-items: center; border: 1px solid #6366f1; border-radius: 16px; display: flex; gap: 16px; justify-content: space-between; margin: 24px 0; padding: 20px; }
  .vp-counter span { color: #4338ca; font-size: 0.75rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
  .vp-counter p { font-size: 1.25rem; margin: 4px 0 0; }
  .vp-counter button { border: 0; border-radius: 999px; background: #4f46e5; color: white; cursor: pointer; padding: 10px 16px; }
</style>
<script type="module" data-vp-counter-hydration="${escapedIslandId}">
(() => {
  const root = document.querySelector('[data-vp-counter-island=' + ${scriptIslandId} + ']')
  if (!root || root.getAttribute('data-counter-bound') === 'true') return
  root.setAttribute('data-counter-bound', 'true')
  const value = root.querySelector('[data-counter-value]')
  const button = root.querySelector('[data-counter-button]')
  let count = Number(root.getAttribute('data-counter-initial-count') ?? value?.textContent ?? '0')
  button?.addEventListener('click', () => {
    count += 1
    if (value) value.textContent = String(count)
  })
})()
</script>`
}

function normaliseIslandId(value) {
  if (value === undefined || value === null || String(value).length === 0) {
    return 'counter'
  }

  return String(value)
}

function normaliseInitialCount(value) {
  const number = Number(value)

  return Number.isFinite(number) ? number : 0
}

function escapeText(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}

function escapeAttribute(value) {
  return escapeText(value)
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}
