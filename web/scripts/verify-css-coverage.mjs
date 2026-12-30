// Run from web/: node scripts/verify-css-coverage.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(new URL('../../package.json', import.meta.url))
const { buildSync } = require('esbuild')
const bundle = buildSync({
  stdin: {
    contents: "export { createContainerCapture } from './src/container-capture';",
    resolveDir: fileURLToPath(new URL('../../', import.meta.url)),
    loader: 'ts',
  },
  bundle: true,
  write: false,
  format: 'iife',
  globalName: 'CssCoverageFixture',
  target: 'es2020',
}).outputFiles[0].text
const session = `liquid-css-coverage-${process.pid}`

function browser(args, input) {
  const result = spawnSync('agent-browser', ['--session', session, '--json', ...args], {
    input,
    encoding: 'utf8',
    timeout: 60_000,
    maxBuffer: 8 * 1024 * 1024,
  })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(result.stderr || result.stdout)
  const response = JSON.parse(result.stdout)
  if (!response.success) throw new Error(JSON.stringify(response.error))
  return response.data
}

async function verify(api) {
  const checks = []
  const check = (condition, message) => {
    if (!condition) throw new Error(message)
    checks.push(message)
  }
  const wait = (ms = 40) => new Promise((resolve) => setTimeout(resolve, ms))
  const near = (actual, expected, tolerance = 16) =>
    expected.every((value, index) => Math.abs((actual[index] ?? 0) - value) <= tolerance)
  const region = { x: 20, y: 20, width: 340, height: 240 }
  const makeContext = () => {
    const sample = document.createElement('canvas')
    sample.width = region.width
    sample.height = region.height
    return { sample, ctx: sample.getContext('2d') }
  }
  const pixel = (sample, x, y) =>
    Array.from(sample.getContext('2d').getImageData(x, y, 1, 1).data)
  const drawReady = async (capture, ctx) => {
    let result = capture.draw(ctx, region)
    for (let attempt = 0; result.status === 'loading' && attempt < 120; attempt += 1) {
      await wait(10)
      result = capture.draw(ctx, region)
    }
    return result
  }
  const withContainer = async (css, children, run) => {
    document.body.replaceChildren()
    const element = document.createElement('div')
    element.style.cssText = `position:absolute;left:40px;top:40px;width:160px;height:160px;${css}`
    if (children) element.innerHTML = children
    document.body.append(element)
    const capture = api.createContainerCapture(element, () => {})
    const surface = makeContext()
    try {
      return await run({ element, capture, ...surface })
    } finally {
      capture.dispose()
      document.body.replaceChildren()
    }
  }

  const checkFallback = (result, sample, label, point = [100, 100]) => {
    check(
      result.route !== 'snapshot',
      `${label} falls back instead of a partial snapshot (${JSON.stringify(result)})`
    )
    check(
      near(pixel(sample, point[0], point[1]), [255, 0, 0]),
      `${label} fallback keeps the CSS background (${pixel(sample, point[0], point[1]).join(',')})`
    )
  }

  document.body.style.cssText = 'margin:0;background:#0f172a'

  await withContainer(
    'background:conic-gradient(from 0deg, #ff0000 0deg 90deg, #00ff00 90deg 180deg, #0000ff 180deg 270deg, #ffffff 270deg 360deg)',
    '',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(result.status === 'ready' && result.route === 'snapshot', 'Conic background uses snapshot route')
      const topRight = pixel(sample, 120, 80)
      const bottomRight = pixel(sample, 120, 120)
      const bottomLeft = pixel(sample, 80, 120)
      const topLeft = pixel(sample, 80, 80)
      check(near(topRight, [255, 0, 0]), `Conic gradient top-right sector is red (${topRight.join(',')})`)
      check(near(bottomRight, [0, 255, 0]), `Conic gradient bottom-right sector is green (${bottomRight.join(',')})`)
      check(near(bottomLeft, [0, 0, 255]), `Conic gradient bottom-left sector is blue (${bottomLeft.join(',')})`)
      check(near(topLeft, [255, 255, 255]), `Conic gradient top-left sector is white (${topLeft.join(',')})`)
    }
  )

  await withContainer(
    'background:repeating-linear-gradient(90deg, #ff0000 0% 25%, #0000ff 25% 50%)',
    '',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(result.status === 'ready' && result.route === 'snapshot', 'Repeating gradient uses snapshot route')
      check(near(pixel(sample, 40, 60), [255, 0, 0]), 'Repeating gradient first tile is red')
      check(near(pixel(sample, 80, 60), [0, 0, 255]), 'Repeating gradient second tile is blue')
      check(near(pixel(sample, 120, 60), [255, 0, 0]), 'Repeating gradient repeats red')
      check(near(pixel(sample, 160, 60), [0, 0, 255]), 'Repeating gradient repeats blue')
    }
  )

  await withContainer(
    'background-color:#ff0000;background-image:linear-gradient(#0000ff,#0000ff);background-size:80px 80px;background-position:0 0;background-repeat:no-repeat',
    '',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(result.status === 'ready' && result.route === 'snapshot', 'Sized gradient layer uses snapshot route')
      check(near(pixel(sample, 40, 60), [0, 0, 255]), 'Gradient layer paints inside its sized tile')
      check(near(pixel(sample, 140, 60), [255, 0, 0]), 'Gradient layer leaves background outside tile')
    }
  )

  await withContainer(
    'background-color:#ff0000;background-image:linear-gradient(#0000ff,#0000ff);background-blend-mode:multiply',
    '',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(result.status === 'ready' && result.route === 'snapshot', 'Blend mode layer uses snapshot route')
      const blended = pixel(sample, 40, 60)
      check(near(blended, [0, 0, 0], 4), 'Multiply background blend darkens red and blue to black')
    }
  )

  await withContainer(
    'background:#ff0000;clip-path:inset(30px)',
    '',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(result.status === 'ready' && result.route === 'snapshot', 'Inset clip-path uses snapshot route')
      check(pixel(sample, 30, 30)[3] === 0, 'Inset clip path hides pixels outside the inset')
      check(near(pixel(sample, 100, 100), [255, 0, 0]), 'Inset clip path keeps center pixels')
    }
  )

  await withContainer(
    'background:#00ff00;clip-path:circle(40px at 50% 50%)',
    '',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(result.status === 'ready' && result.route === 'snapshot', 'Circle clip-path uses snapshot route')
      check(pixel(sample, 25, 25)[3] === 0, 'Circle clip path hides corner pixels')
      check(near(pixel(sample, 100, 100), [0, 255, 0]), 'Circle clip path keeps center pixels')
    }
  )

  await withContainer(
    'background:#00ff00;clip-path:ellipse(40px 30px at 50% 50%)',
    '',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(result.status === 'ready' && result.route === 'snapshot', 'Ellipse clip-path uses snapshot route')
      check(pixel(sample, 25, 25)[3] === 0, 'Ellipse clip path hides corner pixels')
      check(near(pixel(sample, 100, 100), [0, 255, 0]), 'Ellipse clip path keeps center pixels')
    }
  )

  await withContainer(
    'background:#ff0000;clip-path:polygon(50% 0%, 100% 100%, 0% 100%)',
    '',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(result.status === 'ready' && result.route === 'snapshot', 'Polygon clip-path uses snapshot route')
      check(pixel(sample, 30, 30)[3] === 0, 'Polygon clip path hides corner pixels')
      check(near(pixel(sample, 100, 140), [255, 0, 0]), 'Polygon clip path keeps inside pixels')
    }
  )

  await withContainer(
    'background:#ff0000;clip-path:path("M 0 0 L 100 0 L 100 100 Z")',
    '',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(result.status === 'ready' && result.route === 'snapshot', 'Path clip-path uses snapshot route')
      check(near(pixel(sample, 110, 70), [255, 0, 0]), 'Path clip path keeps inside pixels')
      check(pixel(sample, 70, 110)[3] === 0, 'Path clip path hides outside pixels')
    }
  )

  await withContainer(
    'background:#1e293b;display:flex;align-items:center;justify-content:center',
    `<span style="font:700 56px sans-serif;color:rgb(255,255,255);-webkit-text-stroke:2px rgb(0,255,0);text-shadow:5px 5px 0 rgb(0,0,255)">M</span>`,
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(result.status === 'ready' && result.route === 'snapshot', 'Combined text effects use snapshot route')
      const data = sample.getContext('2d').getImageData(0, 0, sample.width, sample.height).data
      let white = 0
      let green = 0
      let blue = 0
      for (let index = 0; index < data.length; index += 4) {
        const r = data[index]
        const g = data[index + 1]
        const b = data[index + 2]
        const a = data[index + 3]
        if (a < 40) continue
        if (r > 220 && g > 220 && b > 220) white += 1
        if (g > 180 && r < 90 && b < 90) green += 1
        if (b > 180 && r < 90 && g < 90) blue += 1
      }
      check(white > 80, `Combined text keeps white fill (${white})`)
      check(green > 20, `Combined text keeps stroke pixels (${green})`)
      check(blue > 20, `Combined text keeps shadow pixels (${blue})`)
    }
  )

  await withContainer(
    'background:#1e293b;display:flex;align-items:center;justify-content:center',
    `<span style="font:700 56px sans-serif;-webkit-text-fill-color:transparent;background-clip:text;-webkit-background-clip:text;background-image:linear-gradient(90deg, rgb(255,0,0), rgb(0,0,255))">M</span>`,
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(result.status === 'ready' && result.route === 'snapshot', 'Gradient clipped text uses snapshot route')
      const data = sample.getContext('2d').getImageData(0, 0, sample.width, sample.height).data
      let red = 0
      let blue = 0
      for (let index = 0; index < data.length; index += 4) {
        const r = data[index]
        const g = data[index + 1]
        const b = data[index + 2]
        if (data[index + 3] < 40) continue
        if (r > 150 && b < 110 && g < 140) red += 1
        if (b > 150 && r < 110 && g < 140) blue += 1
      }
      check(red > 20 && blue > 20, `Gradient text paints multiple colors (${red}/${blue})`)
    }
  )

  const filterSupported = (() => {
    try {
      const source = document.createElement('canvas'); source.width = source.height = 1
      const target = document.createElement('canvas'); target.width = target.height = 1
      const sc = source.getContext('2d'); const tc = target.getContext('2d')
      if (!sc || !tc) return false
      sc.fillStyle = '#ff0000'; sc.fillRect(0, 0, 1, 1)
      tc.filter = 'grayscale(1)'
      if (!tc.filter || tc.filter === 'none') return false
      tc.drawImage(source, 0, 0)
      const d = tc.getImageData(0, 0, 1, 1).data
      return Math.abs(d[0] - d[2]) < 8 && d[0] < 200
    } catch { return false }
  })()
  const imageUrl = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><rect width="160" height="160" fill="#ff0000"/></svg>')
  await withContainer(
    'background:#0f172a',
    `<img src="${imageUrl}" alt="" style="position:absolute;left:0;top:0;width:160px;height:160px;filter:grayscale(1)">`,
    async ({ capture, ctx, sample }) => {
      const image = document.querySelector('img')
      if (image) {
        try {
          await image.decode()
        } catch {
          await new Promise((resolve) => {
            image.onload = resolve
            image.onerror = resolve
            setTimeout(resolve, 500)
          })
        }
      }
      const result = await drawReady(capture, ctx)
      if (filterSupported) {
        check(result.status === 'ready' && result.route === 'snapshot', 'Image color filter uses snapshot route')
        const gray = pixel(sample, 100, 100)
        check(
          near(gray, [54, 54, 54], 24),
          `Grayscale image filter paints gray pixels (${gray.join(',')}) ${JSON.stringify({ route: result.route, status: result.status, complete: image?.complete, nw: image?.naturalWidth, rect: image?.getBoundingClientRect() })}`
        )
      } else {
        check(result.route === 'css-background' || result.route === 'unsupported', 'Unsupported image filter falls back')
      }
    }
  )

  await withContainer(
    'background:#0f172a',
    `<div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#ff0000;filter:grayscale(1)"></div>`,
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      if (filterSupported) {
        check(result.status === 'ready' && result.route === 'snapshot', 'Leaf element filter uses snapshot route')
        const gray = pixel(sample, 100, 100)
        check(
          near(gray, [54, 54, 54], 24),
          `Leaf grayscale filter paints gray pixels (${gray.join(',')})`
        )
      } else {
        check(result.route === 'css-background' || result.route === 'unsupported', 'Unsupported leaf filter falls back')
      }
    }
  )

  await withContainer(
    'background:#00ff00;mask-image:radial-gradient(black 0%, black 35%, transparent 70%)',
    '',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(
        result.status === 'ready' && result.route === 'snapshot',
        `Radial mask gradient uses snapshot route (${JSON.stringify(result)})`
      )
      check(near(pixel(sample, 100, 100), [0, 255, 0]), 'Radial mask keeps center pixels')
      check(pixel(sample, 25, 25)[3] === 0, 'Radial mask hides corner pixels')
    }
  )

  await withContainer(
    'background:#1e293b;display:flex;align-items:center;justify-content:center',
    `<span style="font:700 56px sans-serif;color:rgb(255,255,255);text-shadow:4px 4px 0 rgb(0,0,255), -4px -4px 0 rgb(255,255,0)">M</span>`,
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(result.status === 'ready' && result.route === 'snapshot', 'Multiple text shadows use snapshot route')
      const data = sample.getContext('2d').getImageData(0, 0, sample.width, sample.height).data
      let blue = 0
      let yellow = 0
      for (let index = 0; index < data.length; index += 4) {
        const r = data[index]; const g = data[index + 1]; const b = data[index + 2]
        if (data[index + 3] < 40) continue
        if (b > 180 && r < 90 && g < 90) blue += 1
        if (r > 180 && g > 180 && b < 90) yellow += 1
      }
      check(blue > 20 && yellow > 20, `Multiple text shadows paint both colors (${blue}/${yellow})`)
    }
  )

  await withContainer(
    'background:#ff0000;mask-image:linear-gradient(90deg,#000000 0%,#000000 60%,transparent 60%),linear-gradient(#000000 0%,#000000 60%,transparent 60%);mask-composite:intersect',
    '',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(result.status === 'ready' && result.route === 'snapshot', 'Multi-layer mask uses snapshot route')
      check(near(pixel(sample, 100, 100), [255, 0, 0]), 'Multi-layer mask keeps intersected pixels')
      check(pixel(sample, 150, 150)[3] === 0, 'Multi-layer mask hides non-intersected pixels')
    }
  )

  await withContainer(
    'background:#ff0000;border:16px solid #0000ff;border-image:linear-gradient(#0000ff,#0000ff) 16',
    `<span style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff"></span>`,
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(result.status === 'ready' && result.route === 'snapshot', 'Border image uses snapshot route')
      check(near(pixel(sample, 100, 26), [0, 0, 255]), 'Border image paints the top border strip')
    }
  )

  for (const style of ['dotted', 'dashed', 'wavy']) {
    await withContainer(
      'background:#1e293b;display:flex;align-items:center;justify-content:center',
      `<span style="font:700 56px sans-serif;color:rgb(255,255,255);text-decoration-line:underline;text-decoration-style:${style};text-decoration-skip-ink:none;text-decoration-thickness:4px;text-underline-offset:6px;text-decoration-color:rgb(0,255,0)">M</span>`,
      async ({ capture, ctx, sample }) => {
        const result = await drawReady(capture, ctx)
        check(
          result.status === 'ready' && result.route === 'snapshot',
          `${style} text decoration uses snapshot route`
        )
        const data = sample.getContext('2d').getImageData(0, 0, sample.width, sample.height).data
        let green = 0
        for (let index = 0; index < data.length; index += 4) {
          if (data[index + 3] < 40) continue
          if (data[index + 1] > 180 && data[index] < 120 && data[index + 2] < 120) green += 1
        }
        check(green > 12, `${style} text decoration paints colored pixels (${green})`)
      }
    )
  }

  await withContainer(
    'background:#ff0000;border:4px solid #0000ff;border-image:linear-gradient(#0000ff,#0000ff) 16 / 4px / 0 space',
    `<span style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff"></span>`,
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(result.status === 'ready' && result.route === 'snapshot', 'Border image space repeat uses snapshot route')
      check(near(pixel(sample, 40, 22), [0, 0, 255]), 'Border image space repeat paints the first tile')
      check(near(pixel(sample, 60, 22), [255, 0, 0]), 'Border image space repeat leaves a gap')
      check(near(pixel(sample, 80, 22), [0, 0, 255]), 'Border image space repeat paints the second tile')
    }
  )

  await withContainer(
    'background:#ff0000;border:4px solid #0000ff;border-image:linear-gradient(#0000ff,#0000ff) 16 / 4px / 0 round',
    `<span style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff"></span>`,
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(result.status === 'ready' && result.route === 'snapshot', 'Border image round repeat uses snapshot route')
      check(near(pixel(sample, 34, 22), [0, 0, 255]), 'Border image round repeat paints the first scaled tile')
      check(near(pixel(sample, 60, 22), [0, 0, 255]), 'Border image round repeat fills the edge without gaps')
    }
  )

  for (const [type, value, label] of [
    ['upper-roman', 4, 'Upper roman list marker'],
    ['lower-alpha', 3, 'Lower alpha list marker'],
  ]) {
    await withContainer(
      'background:#ff0000',
      `<ol style="margin:0;padding:0;list-style-type:${type}"><li value="${value}" style="list-style-type:${type};width:80px;height:80px;margin-left:40px;margin-top:40px;background:#0000ff;color:#ffffff">Item</li></ol>`,
      async ({ capture, ctx, sample }) => {
        const result = await drawReady(capture, ctx)
        check(result.status === 'ready' && result.route === 'snapshot', `${label} uses snapshot route`)
        const data = sample.getContext('2d').getImageData(0, 0, sample.width, sample.height).data
        let white = 0
        for (let index = 0; index < data.length; index += 4) {
          if (data[index + 3] < 40) continue
          if (data[index] > 220 && data[index + 1] > 220 && data[index + 2] > 220) white += 1
        }
        check(white > 4, `${label} paints white pixels (${white})`)
      }
    )
  }

  await withContainer(
    'background:#ff0000;border:12px dashed #0000ff',
    `<span style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff"></span>`,
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(result.status === 'ready' && result.route === 'snapshot', 'Dashed border uses snapshot route')
      check(near(pixel(sample, 100, 26), [0, 0, 255]), 'Dashed border paints an on-dash pixel')
      check(near(pixel(sample, 70, 26), [255, 0, 0]), 'Dashed border leaves a gap pixel')
    }
  )

  await withContainer(
    'background-color:#ff0000;background-image:linear-gradient(#0000ff,#0000ff);background-size:40px 40px;background-position:right 10px bottom 10px;background-repeat:no-repeat',
    '',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(result.status === 'ready' && result.route === 'snapshot', 'Four-value background position uses snapshot route')
      check(near(pixel(sample, 150, 150), [0, 0, 255]), 'Four-value position paints the offset tile')
      check(near(pixel(sample, 60, 60), [255, 0, 0]), 'Four-value position leaves the rest to the background')
    }
  )

  await withContainer(
    'background-color:#ff0000;background-image:linear-gradient(#0000ff,#0000ff);background-size:50px 50px;background-position:0% 0%;background-repeat:space',
    '',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(result.status === 'ready' && result.route === 'snapshot', 'Space background repeat uses snapshot route')
      check(near(pixel(sample, 52, 60), [0, 0, 255]), 'Space repeat paints the first tile')
      check(near(pixel(sample, 72, 60), [255, 0, 0]), 'Space repeat leaves the distributed gap')
      check(near(pixel(sample, 100, 60), [0, 0, 255]), 'Space repeat paints the second tile')
    }
  )

  await withContainer(
    `background-color:#0000ff;background-image:url("${imageUrl}");background-size:30px 30px;background-repeat:round`,
    '',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(result.status === 'ready' && result.route === 'snapshot', 'Round background repeat uses snapshot route')
      check(near(pixel(sample, 100, 100), [255, 0, 0]), 'Round repeat paints the scaled image tile')
    }
  )

  await withContainer(
    'background:linear-gradient(90deg, rgb(255,0,0) calc(0%), rgb(0,0,255) calc(160px / 2))',
    '',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(result.status === 'ready' && result.route === 'snapshot', 'Calc gradient stops use snapshot route')
      const early = pixel(sample, 40, 100)
      check(near(early, [191, 0, 64], 24), `Calc stop early blend paints (${early.join(',')})`)
      const late = pixel(sample, 90, 100)
      check(near(late, [32, 0, 223], 24), `Calc stop late blend paints (${late.join(',')})`)
    }
  )

  await withContainer(
    'background-color:#ff0000;background-image:linear-gradient(in oklab, rgb(0,0,255), rgb(0,0,255))',
    '',
    async ({ capture, ctx }) => {
      const result = capture.draw(ctx, region)
      check(
        result.route !== 'snapshot',
        'Gradient interpolation method falls back instead of a partial snapshot'
      )
      check(
        result.route === 'css-background' || result.route === 'unsupported',
        'Gradient interpolation method keeps a fallback route'
      )
    }
  )

  await withContainer(
    'background:#ff0000',
    `<div data-css-coverage-shadow-host style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff"></div>`,
    async ({ element, capture, ctx, sample }) => {
      const host = element.querySelector('[data-css-coverage-shadow-host]')
      const shadow = host.attachShadow({ mode: 'open' })
      const inner = document.createElement('div')
      inner.style.cssText = 'width:80px;height:80px;background:#00ff00'
      shadow.append(inner)
      const result = await drawReady(capture, ctx)
      check(result.status === 'ready' && result.route === 'snapshot', 'Open shadow DOM uses snapshot route')
      check(near(pixel(sample, 100, 100), [0, 255, 0]), 'Open shadow DOM paints green shadow content over the host')
    }
  )

  await withContainer(
    'background:#000000;isolation:isolate',
    `<div style="position:absolute;left:20px;top:40px;width:80px;height:80px;background:#ffffff;z-index:0"></div><div style="width:80px;height:80px;margin-left:40px;margin-top:40px;background:#00ff00"></div><div style="position:absolute;left:10px;top:10px;width:120px;height:120px;background:#0000ff;z-index:-1"></div><div style="position:absolute;left:80px;top:80px;width:40px;height:40px;background:#ff0000;z-index:2"></div>`,
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(result.status === 'ready' && result.route === 'snapshot', 'Proven stacking order uses snapshot route')
      check(near(pixel(sample, 40, 40), [0, 0, 255]), 'Negative stacking participant paints above the context background')
      check(near(pixel(sample, 130, 80), [0, 255, 0]), 'Flow content paints above the negative participant')
      check(near(pixel(sample, 80, 80), [255, 255, 255]), 'Zero layer paints above flow content regardless of DOM order')
      check(near(pixel(sample, 120, 120), [255, 0, 0]), 'Positive stacking participant wins the overlap')
    }
  )

  await withContainer(
    'background:#ff0000',
    `<div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff;mix-blend-mode:multiply"></div>`,
    async ({ capture, ctx, sample }) => {
      const result = capture.draw(ctx, region)
      checkFallback(result, sample, 'Mix blend mode')
    }
  )

  await withContainer(
    'background:#ff0000',
    `<div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff;transform:rotate(45deg)"></div>`,
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(result.status === 'ready' && result.route === 'snapshot', 'Leaf transform uses snapshot route')
      check(near(pixel(sample, 100, 100), [0, 0, 255]), 'Leaf transform keeps center pixels')
      check(near(pixel(sample, 140, 100), [0, 0, 255]), 'Leaf transform paints the rotated vertex area')
      check(near(pixel(sample, 70, 70), [255, 0, 0]), 'Leaf transform leaves the unrotated corner to the background')
    }
  )

  await withContainer(
    'background:#ff0000',
    `<style>.css-coverage-pseudo::before{content:"X";position:absolute;left:0;top:0;width:80px;height:80px;font:700 40px sans-serif;color:#ffffff}</style><div class="css-coverage-pseudo" style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff"></div>`,
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(result.status === 'ready' && result.route === 'snapshot', 'Generated pseudo-element content uses snapshot route')
      const data = sample.getContext('2d').getImageData(0, 0, sample.width, sample.height).data
      let white = 0
      for (let index = 0; index < data.length; index += 4) {
        if (data[index + 3] < 40) continue
        if (data[index] > 220 && data[index + 1] > 220 && data[index + 2] > 220) white += 1
      }
      check(white > 20, `Generated pseudo-element text paints glyph pixels (${white})`)
      check(near(pixel(sample, 130, 130), [0, 0, 255]), 'Pseudo-element parent background keeps its pixels')
    }
  )

  await withContainer(
    'background:#ff0000',
    `<style>.css-coverage-pseudo-strings::before{content:"A" "B\\43 ";position:absolute;left:0;top:0;width:80px;height:80px;font:700 28px sans-serif;color:#ffffff}</style><div class="css-coverage-pseudo-strings" style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff"></div>`,
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(
        result.status === 'ready' && result.route === 'snapshot',
        `Adjacent pseudo-element content strings use snapshot route (${JSON.stringify(result)})`
      )
      const data = sample.getContext('2d').getImageData(0, 0, sample.width, sample.height).data
      let white = 0
      for (let index = 0; index < data.length; index += 4) {
        if (data[index + 3] < 40) continue
        if (data[index] > 220 && data[index + 1] > 220 && data[index + 2] > 220) white += 1
      }
      check(white > 10, `Adjacent pseudo-element content strings paint glyph pixels (${white})`)
      check(
        near(pixel(sample, 130, 130), [0, 0, 255]),
        'Adjacent pseudo-element strings keep parent pixels'
      )
    }
  )

  for (const [style, minimum, label] of [
    ['solid', 12, 'Solid pseudo-element decoration'],
    ['dotted', 8, 'Dotted pseudo-element decoration'],
    ['dashed', 8, 'Dashed pseudo-element decoration'],
    ['wavy', 8, 'Wavy pseudo-element decoration'],
  ]) {
    await withContainer(
      'background:#ff0000',
      `<style>.css-coverage-pseudo-decoration::before{content:"M";position:absolute;left:0;top:0;width:80px;height:80px;font:700 32px sans-serif;color:#ffffff;text-decoration-line:underline;text-decoration-style:${style};text-decoration-skip-ink:none;text-decoration-thickness:2px;text-underline-offset:6px;text-decoration-color:#00ff00}</style><div class="css-coverage-pseudo-decoration" style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff"></div>`,
      async ({ capture, ctx, sample }) => {
        const result = await drawReady(capture, ctx)
        check(
          result.status === 'ready' && result.route === 'snapshot',
          `${label} uses snapshot route (${JSON.stringify(result)})`
        )
        const data = sample.getContext('2d').getImageData(0, 0, sample.width, sample.height).data
        let white = 0
        let green = 0
        for (let index = 0; index < data.length; index += 4) {
          if (data[index + 3] < 40) continue
          const r = data[index]
          const g = data[index + 1]
          const b = data[index + 2]
          if (r > 220 && g > 220 && b > 220) white += 1
          if (g > 180 && r < 120 && b < 120) green += 1
        }
        check(white > 10, `${label} paints glyph pixels (${white})`)
        check(green > minimum, `${label} paints colored pixels (${green})`)
      }
    )
  }

  await withContainer(
    'background:#ff0000',
    `<style>.css-coverage-pseudo-bg-norepeat::before{content:"";position:absolute;left:0;top:0;width:80px;height:80px;background-color:#0000ff;background-image:url("${imageUrl}");background-size:20px 20px;background-position:60px 60px;background-repeat:no-repeat}</style><div class="css-coverage-pseudo-bg-norepeat" style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff"></div>`,
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(
        result.status === 'ready' && result.route === 'snapshot',
        `Sized and positioned pseudo-element background uses snapshot route (${JSON.stringify(result)})`
      )
      check(near(pixel(sample, 130, 130), [255, 0, 0]), 'Pseudo-element background paints the offset image tile')
      check(
        near(pixel(sample, 70, 70), [0, 0, 255]),
        'Pseudo-element background keeps the base color outside the tile'
      )
    }
  )

  await withContainer(
    'background:#ff0000',
    `<style>.css-coverage-pseudo-bg-repeat-x::before{content:"";position:absolute;left:0;top:0;width:80px;height:80px;background-color:#0000ff;background-image:url("${imageUrl}");background-size:20px 20px;background-position:0 0;background-repeat:repeat-x}</style><div class="css-coverage-pseudo-bg-repeat-x" style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff"></div>`,
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(
        result.status === 'ready' && result.route === 'snapshot',
        `Pseudo-element repeat-x background uses snapshot route (${JSON.stringify(result)})`
      )
      check(near(pixel(sample, 80, 70), [255, 0, 0]), 'Pseudo-element repeat-x paints the horizontal tile row')
      check(near(pixel(sample, 80, 100), [0, 0, 255]), 'Pseudo-element repeat-x leaves lower rows to the base color')
    }
  )

  await withContainer(
    'background:#ff0000',
    `<style>.css-coverage-pseudo-bg-repeat-y::before{content:"";position:absolute;left:0;top:0;width:80px;height:80px;background-color:#0000ff;background-image:url("${imageUrl}");background-size:20px 20px;background-position:0 0;background-repeat:repeat-y}</style><div class="css-coverage-pseudo-bg-repeat-y" style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff"></div>`,
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(
        result.status === 'ready' && result.route === 'snapshot',
        `Pseudo-element repeat-y background uses snapshot route (${JSON.stringify(result)})`
      )
      check(near(pixel(sample, 70, 80), [255, 0, 0]), 'Pseudo-element repeat-y paints the vertical tile column')
      check(near(pixel(sample, 100, 80), [0, 0, 255]), 'Pseudo-element repeat-y leaves right columns to the base color')
    }
  )

  await withContainer(
    'background:#ff0000',
    `<style>.css-coverage-pseudo-bg-space::before{content:"";position:absolute;left:0;top:0;width:80px;height:80px;background-color:#0000ff;background-image:url("${imageUrl}");background-size:30px 80px;background-position:0 0;background-repeat:space}</style><div class="css-coverage-pseudo-bg-space" style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff"></div>`,
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(
        result.status === 'ready' && result.route === 'snapshot',
        `Pseudo-element space background repeat uses snapshot route (${JSON.stringify(result)})`
      )
      check(near(pixel(sample, 75, 80), [255, 0, 0]), 'Pseudo-element space repeat paints the first tile')
      check(near(pixel(sample, 100, 80), [0, 0, 255]), 'Pseudo-element space repeat leaves the distributed gap')
      check(near(pixel(sample, 125, 80), [255, 0, 0]), 'Pseudo-element space repeat paints the second tile')
    }
  )

  await withContainer(
    'background:#ff0000',
    `<style>.css-coverage-pseudo-bg-round::before{content:"";position:absolute;left:0;top:0;width:80px;height:80px;background-color:#0000ff;background-image:url("${imageUrl}");background-size:24px 80px;background-position:0 0;background-repeat:round}</style><div class="css-coverage-pseudo-bg-round" style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff"></div>`,
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(
        result.status === 'ready' && result.route === 'snapshot',
        `Pseudo-element round background repeat uses snapshot route (${JSON.stringify(result)})`
      )
      check(near(pixel(sample, 70, 80), [255, 0, 0]), 'Pseudo-element round repeat paints the first scaled tile')
      check(near(pixel(sample, 100, 80), [255, 0, 0]), 'Pseudo-element round repeat fills the edge without gaps')
    }
  )

  await withContainer(
    'background:#ff0000',
    `<style>.css-coverage-pseudo-bg-budget::before{content:"";position:absolute;left:0;top:0;width:160px;height:160px;background-color:#0000ff;background-image:url("${imageUrl}");background-size:1px 1px;background-repeat:repeat}</style><div class="css-coverage-pseudo-bg-budget" style="position:absolute;left:0;top:0;width:160px;height:160px;background:#0000ff"></div>`,
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      checkFallback(result, sample, 'Over-budget pseudo-element background tiling')
    }
  )

  await withContainer(
    'background:#ff0000',
    `<ul style="margin:0;padding:0"><li style="width:80px;height:80px;margin-left:40px;margin-top:40px;background:#0000ff;color:#ffffff">Item</li></ul>`,
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(result.status === 'ready' && result.route === 'snapshot', 'List marker uses snapshot route')
      check(near(pixel(sample, 46, 69), [255, 255, 255]), 'List marker paints the disc pixel')
      check(near(pixel(sample, 100, 100), [0, 0, 255]), 'List item background keeps its pixels')
    }
  )

  for (const [kind, label, minimum] of [
    ['circle', 'Circle list marker', 2],
    ['square', 'Square list marker', 10],
    ['decimal', 'Decimal list marker', 5],
  ]) {
    await withContainer(
      'background:#ff0000',
      `<ul style="margin:0;padding:0"><li style="list-style-type:${kind};width:80px;height:80px;margin-left:40px;margin-top:40px;background:#0000ff;color:#ffffff">Item</li></ul>`,
      async ({ capture, ctx, sample }) => {
        const result = await drawReady(capture, ctx)
        check(
          result.status === 'ready' && result.route === 'snapshot',
          `${label} uses snapshot route`
        )
        const data = sample.getContext('2d').getImageData(0, 0, sample.width, sample.height).data
        let white = 0
        for (let index = 0; index < data.length; index += 4) {
          if (data[index + 3] < 40) continue
          if (data[index] > 220 && data[index + 1] > 220 && data[index + 2] > 220) white += 1
        }
        check(white > minimum, `${label} paints white pixels (${white})`)
        check(near(pixel(sample, 100, 100), [0, 0, 255]), `${label} keeps list item pixels`)
      }
    )
  }

  for (const [type, value, label] of [
    ['decimal-leading-zero', 3, 'Decimal leading zero list marker'],
    ['lower-greek', 3, 'Lower greek list marker'],
    ['lower-latin', 3, 'Lower latin list marker'],
    ['upper-latin', 3, 'Upper latin list marker'],
  ]) {
    await withContainer(
      'background:#ff0000',
      `<ol style="margin:0;padding:0;list-style-type:${type}"><li value="${value}" style="list-style-type:${type};width:80px;height:80px;margin-left:40px;margin-top:40px;background:#0000ff;color:#ffffff">Item</li></ol>`,
      async ({ capture, ctx, sample }) => {
        const result = await drawReady(capture, ctx)
        check(
          result.status === 'ready' && result.route === 'snapshot',
          `${label} uses snapshot route (${JSON.stringify(result)})`
        )
        const data = sample.getContext('2d').getImageData(0, 0, sample.width, sample.height).data
        let white = 0
        for (let index = 0; index < data.length; index += 4) {
          if (data[index + 3] < 40) continue
          if (data[index] > 220 && data[index + 1] > 220 && data[index + 2] > 220) white += 1
        }
        check(white > 4, `${label} paints white pixels (${white})`)
        check(near(pixel(sample, 100, 100), [0, 0, 255]), `${label} keeps list item pixels`)
      }
    )
  }

  await withContainer(
    'background:#ff0000;mask-image:url(mask.png)',
    '',
    async ({ capture, ctx, sample }) => {
      const result = capture.draw(ctx, region)
      checkFallback(result, sample, 'URL mask')
    }
  )

  await withContainer(
    'background:#ff0000',
    `<div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:transparent;backdrop-filter:blur(4px) brightness(0.5) contrast(0.5)"></div>`,
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(
        result.status === 'ready' && result.route === 'snapshot',
        `Extended backdrop filter chain uses snapshot route (${JSON.stringify(result)})`
      )
      const filtered = pixel(sample, 100, 100)
      check(
        near(filtered, [128, 64, 64], 8),
        `Extended backdrop chain applies brightness then contrast in order (${filtered.join(',')})`
      )
    }
  )

  await withContainer(
    'background:#ff0000',
    `<div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:transparent;backdrop-filter:blur(4px) brightness(4.1)"></div>`,
    async ({ capture, ctx, sample }) => {
      const result = capture.draw(ctx, region)
      checkFallback(result, sample, 'Out-of-bounds backdrop filter chain')
    }
  )

  await withContainer(
    'background:#ff0000',
    `<div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff;filter:grayscale(1) contrast(0.5)"><div style="position:absolute;left:12px;top:12px;width:40px;height:40px;background:#00ff00"></div></div>`,
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(
        result.status === 'ready' && result.route === 'snapshot',
        `Group color filter uses snapshot route (${JSON.stringify(result)})`
      )
      const child = pixel(sample, 92, 92)
      check(near(child, [155, 155, 155], 20), `Group color filter paints gray contrast child (${child.join(',')})`)
      const parent = pixel(sample, 128, 120)
      check(near(parent, [73, 73, 73], 20), `Group color filter paints gray contrast background (${parent.join(',')})`)
      check(near(pixel(sample, 30, 30), [255, 0, 0]), 'Group color filter leaves outside pixels')
    }
  )

  await withContainer(
    'background:#ff0000',
    `<div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff;filter:blur(2px) grayscale(1)"><div style="position:absolute;left:12px;top:12px;width:40px;height:40px;background:#00ff00"></div></div>`,
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(
        result.status === 'ready' && result.route === 'snapshot',
        `Group blur plus color filter uses snapshot route (${JSON.stringify(result)})`
      )
      const child = pixel(sample, 92, 92)
      check(near(child, [182, 182, 182], 20), `Blur plus color keeps the child center (${child.join(',')})`)
      const parent = pixel(sample, 128, 120)
      check(near(parent, [18, 18, 18], 12), `Blur plus color keeps the parent center (${parent.join(',')})`)
      check(near(pixel(sample, 30, 30), [255, 0, 0]), 'Blur plus color leaves outside pixels')
    }
  )

  await withContainer(
    'background:#ff0000',
    `<div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff;filter:grayscale(1) blur(2px)"><div style="position:absolute;left:12px;top:12px;width:40px;height:40px;background:#00ff00"></div></div>`,
    async ({ capture, ctx, sample }) => {
      const result = capture.draw(ctx, region)
      checkFallback(result, sample, 'Group filter with blur after color')
    }
  )

  await withContainer(
    'background:#ff0000',
    `<div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff;filter:grayscale(1)"><div style="position:absolute;left:12px;top:12px;width:40px;height:40px;background:#00ff00;backdrop-filter:blur(4px)"></div></div>`,
    async ({ capture, ctx, sample }) => {
      const result = capture.draw(ctx, region)
      checkFallback(result, sample, 'Group filter containing a backdrop root')
    }
  )

  await withContainer(
    'background:linear-gradient(90deg, #38bdf8 0 50%, #facc15 50% 100%);isolation:isolate',
    `<div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#e11d48;mix-blend-mode:multiply"></div>`,
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(
        result.status === 'ready' && result.route === 'snapshot',
        `Isolated mix blend mode uses snapshot route (${JSON.stringify(result)})`
      )
      const left = pixel(sample, 75, 100)
      check(near(left, [49, 22, 70], 18), `Multiply blends over sky (${left.join(',')})`)
      const right = pixel(sample, 125, 100)
      check(near(right, [221, 23, 6], 18), `Multiply blends over yellow (${right.join(',')})`)
      const sky = pixel(sample, 30, 100)
      check(near(sky, [56, 189, 248], 18), `Multiply leaves the backdrop outside the group (${sky.join(',')})`)
    }
  )

  await withContainer(
    'background:#ff0000',
    `<div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#e11d48;mix-blend-mode:multiply"></div>`,
    async ({ capture, ctx, sample }) => {
      const result = capture.draw(ctx, region)
      checkFallback(result, sample, 'Unisolated mix blend mode')
    }
  )

  await withContainer(
    'background:#ff0000',
    `<div style="position:absolute;left:24px;top:24px;width:112px;height:112px;background:#0000ff;isolation:isolate"><div style="position:absolute;left:16px;top:16px;width:80px;height:80px;background:#00ff00;mix-blend-mode:screen"></div></div>`,
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(
        result.status === 'ready' && result.route === 'snapshot',
        `Blended child card uses snapshot route (${JSON.stringify(result)})`
      )
      const child = pixel(sample, 100, 100)
      check(near(child, [0, 255, 255], 18), `Screen child blends over the card (${child.join(',')})`)
      const card = pixel(sample, 50, 50)
      check(near(card, [0, 0, 255], 18), `Card keeps its own pixels outside the child (${card.join(',')})`)
      const root = pixel(sample, 30, 30)
      check(near(root, [255, 0, 0], 18), `Root keeps its own pixels outside the card (${root.join(',')})`)
    }
  )

  await withContainer(
    'background:#ff0000;isolation:isolate',
    `<div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff;mix-blend-mode:plus-lighter"></div>`,
    async ({ capture, ctx, sample }) => {
      const result = capture.draw(ctx, region)
      checkFallback(result, sample, 'Unsupported mix blend mode')
    }
  )

  await withContainer(
    'background:#ff0000',
    `<div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff;transform:rotate(-8deg)"><div style="position:absolute;left:12px;top:12px;width:40px;height:40px;background:#00ff00"></div></div>`,
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(
        result.status === 'ready' && result.route === 'snapshot',
        `Group transform uses snapshot route (${JSON.stringify(result)})`
      )
      const child = pixel(sample, 91, 93)
      check(near(child, [0, 255, 0], 20), `Rotated group keeps the child center (${child.join(',')})`)
      const parent = pixel(sample, 123, 89)
      check(near(parent, [0, 0, 255], 20), `Rotated group keeps the parent area (${parent.join(',')})`)
      const outside = pixel(sample, 35, 35)
      check(near(outside, [255, 0, 0], 20), `Rotated group leaves outside pixels (${outside.join(',')})`)
    }
  )

  await withContainer(
    'background:#ff0000',
    `<div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff;transform:scale(1.5)"><div style="position:absolute;left:12px;top:12px;width:40px;height:40px;background:#00ff00"></div></div>`,
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(
        result.status === 'ready' && result.route === 'snapshot',
        `Scaled group transform uses snapshot route (${JSON.stringify(result)})`
      )
      const child = pixel(sample, 85, 85)
      check(near(child, [0, 255, 0], 20), `Scaled group keeps the child area (${child.join(',')})`)
      const parent = pixel(sample, 135, 85)
      check(near(parent, [0, 0, 255], 20), `Scaled group paints the enlarged parent area (${parent.join(',')})`)
      const outside = pixel(sample, 30, 30)
      check(near(outside, [255, 0, 0], 20), `Scaled group leaves outside pixels (${outside.join(',')})`)
    }
  )

  await withContainer(
    'background:#ff0000',
    `<div style="position:absolute;left:20px;top:20px;width:100px;height:100px;overflow:hidden"><div style="position:absolute;left:20px;top:20px;width:80px;height:80px;background:#0000ff;transform:translate(30px, 0px)"><div style="position:absolute;left:12px;top:12px;width:40px;height:40px;background:#00ff00"></div></div></div>`,
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(
        result.status === 'ready' && result.route === 'snapshot',
        `Clipped group transform uses snapshot route (${JSON.stringify(result)})`
      )
      const child = pixel(sample, 115, 90)
      check(near(child, [0, 255, 0], 20), `Clipped transform keeps the child area (${child.join(',')})`)
      const parent = pixel(sample, 95, 90)
      check(near(parent, [0, 0, 255], 20), `Clipped transform keeps the parent area (${parent.join(',')})`)
      const clipped = pixel(sample, 150, 120)
      check(near(clipped, [255, 0, 0], 20), `Clipped transform respects the ancestor clip (${clipped.join(',')})`)
    }
  )

  await withContainer(
    'background:#ff0000',
    `<div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff;perspective:400px;transform:rotateY(14deg)"><div style="position:absolute;left:12px;top:12px;width:40px;height:40px;background:#00ff00"></div></div>`,
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      check(
        result.status === 'ready' && result.route === 'snapshot',
        `Perspective group transform uses the projected snapshot (${JSON.stringify(result)})`
      )
      const child = pixel(sample, 92, 92)
      check(near(child, [0, 255, 0], 28), `Perspective group transform keeps the child (${child.join(',')})`)
      const parent = pixel(sample, 128, 92)
      check(near(parent, [0, 0, 255], 28), `Perspective group transform keeps the parent (${parent.join(',')})`)
    }
  )

  document.body.replaceChildren()
  return { checks: checks.length, messages: checks }
}

let opened = false
try {
  browser(['open', 'about:blank'])
  opened = true
  browser(['set', 'viewport', '1280', '900'])
  const result = browser(
    ['eval', '--stdin'],
    `${bundle}\n(${verify.toString()})(CssCoverageFixture)`
  ).result
  assert.equal(result.error, undefined, result.error)
  assert.ok(result.checks >= 32)
  console.log(`PASS CSS coverage: ${JSON.stringify({ checks: result.checks })}`)
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
} finally {
  if (opened) browser(['close'])
}
