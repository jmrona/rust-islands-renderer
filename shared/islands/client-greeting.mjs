import { escapeAttribute, escapeText, normaliseText } from './escaping.mjs'

export function renderClientGreetingIsland({ islandId, name } = {}) {
  const id = normaliseText(islandId, 'clientGreeting')
  const safeName = escapeText(normaliseText(name, 'Ada'))
  const scriptId = JSON.stringify(id)
  const scriptGreeting = JSON.stringify(`Hello, ${normaliseText(name, 'Ada')}`)

  return `<section class="vp-client-greeting" data-vp-client-greeting="${escapeAttribute(id)}" data-client-greeting-name="${escapeAttribute(normaliseText(name, 'Ada'))}">
  <span>Client island</span>
  <p data-client-greeting-output>Hello, ${safeName}</p>
</section>
<style data-vp-client-greeting-style>
  .vp-client-greeting { border: 1px solid #f59e0b; border-radius: 16px; margin: 24px 0; padding: 20px; }
  .vp-client-greeting span { color: #b45309; font-size: 0.75rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
  .vp-client-greeting p { font-size: 1.25rem; margin: 4px 0 0; }
</style>
<script type="module" data-vp-client-greeting-script="${escapeAttribute(id)}">
(() => {
  const root = document.querySelector('[data-vp-client-greeting=' + ${scriptId} + ']')
  if (!root || root.getAttribute('data-client-greeting-bound') === 'true') return
  root.setAttribute('data-client-greeting-bound', 'true')
  const output = root.querySelector('[data-client-greeting-output]')
  const greeting = ${scriptGreeting}
  if (output) output.textContent = greeting
})()
</script>`
}
