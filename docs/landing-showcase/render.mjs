// Renders showcase.html to public/landing/mina-product-showcase(-en).jpg.
// Usage: node docs/landing-showcase/render.mjs
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const here = path.dirname(fileURLToPath(import.meta.url))
const out = path.resolve(here, '../../public/landing')
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' })
const page = await browser.newPage({ viewport: { width: 1536, height: 1024 }, deviceScaleFactor: 2 })
for (const [lang, name] of [['ro', 'mina-product-showcase'], ['en', 'mina-product-showcase-en']]) {
  await page.goto(`file://${path.join(here, 'showcase.html')}?lang=${lang}`)
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(400)
  const big = path.join(here, `${name}@2x.png`)
  await page.screenshot({ path: big })
  // Down to 1536×1024 JPEG (the size the landing expects); sharper than a 1× render.
  execFileSync('sips', ['-z', '1024', '1536', '-s', 'format', 'jpeg', '-s', 'formatOptions', '86', big, '--out', path.join(out, `${name}.jpg`)])
  execFileSync('rm', [big])
}
await browser.close()
