// Renders scripts/icon.svg to the PNG icons the PWA needs. Run: node scripts/make-icons.mjs
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright') // pre-installed globally
import { readFileSync, writeFileSync } from 'node:fs'
const svg = readFileSync(new URL('./icon.svg', import.meta.url), 'utf8')
const out = new URL('../public/', import.meta.url)
const browser = await chromium.launch()
const page = await browser.newPage()
async function render(name, size, { pad = 0, radius = 0 } = {}) {
  await page.setViewportSize({ width: size, height: size })
  const inner = size - pad * 2
  await page.setContent(`<html><body style="margin:0;background:#4450c4">
    <div style="width:${size}px;height:${size}px;display:grid;place-items:center;background:#4450c4">
      <div style="width:${inner}px;height:${inner}px;border-radius:${radius}px;overflow:hidden">${svg.replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</div>
    </div></body></html>`)
  writeFileSync(new URL(name, out), await page.screenshot({ omitBackground: false }))
}
await render('icon-192.png', 192)
await render('icon-512.png', 512)
// Maskable: full-bleed background, cow shrunk into the safe zone so any mask shape (circle, squircle) fits.
{
  const bgRect = '<rect width="512" height="512" fill="url(#bg)"/>'
  const [head, rest] = svg.split(bgRect)
  // The shine stays full size; only the cow shrinks.
  const gloss = rest.slice(rest.indexOf('<g id="gloss"'), rest.indexOf('</svg>'))
  const cow = rest.replace(gloss, '').replace('</svg>', '')
  const shrunk = head + bgRect + '<g transform="translate(256 256) scale(0.8) translate(-256 -256)">' + cow + '</g>' + gloss + '</svg>'
  await page.setViewportSize({ width: 512, height: 512 })
  await page.setContent(`<html><body style="margin:0">${shrunk.replace('<svg ', '<svg width="512" height="512" ')}</body></html>`)
  writeFileSync(new URL('icon-maskable-512.png', out), await page.screenshot())
}
await render('apple-touch-icon.png', 180)
await browser.close()
const rounded = svg.replace('<rect width="512" height="512" fill="url(#bg)"/>', '<rect width="512" height="512" rx="112" fill="url(#bg)"/>')
writeFileSync(new URL('favicon.svg', out), rounded)
