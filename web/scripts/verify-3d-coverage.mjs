// Run from web/: node scripts/verify-3d-coverage.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(new URL('../../package.json', import.meta.url))
const { buildSync } = require('esbuild')
const bundle = buildSync({
  stdin: {
    contents:
      "export { createContainerCapture } from './src/container-capture'; export { createSceneCompiler } from './src/scene/dom-scene'; export { createSceneRenderer } from './src/scene/renderer'; export { scene3DRuntime } from './src/scene/scene-3d-runtime';",
    resolveDir: fileURLToPath(new URL('../../', import.meta.url)),
    loader: 'ts',
  },
  bundle: true,
  write: false,
  format: 'iife',
  globalName: 'ThreeDCoverageFixture',
  target: 'es2020',
}).outputFiles[0].text
const session = `liquid-3d-coverage-${process.pid}`

function browser(args, input) {
  const result = spawnSync('agent-browser', ['--session', session, '--json', ...args], {
    input,
    encoding: 'utf8',
    timeout: 60_000,
    maxBuffer: 16 * 1024 * 1024,
  })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(result.stderr || result.stdout)
  const response = JSON.parse(result.stdout)
  if (!response.success) throw new Error(JSON.stringify(response.error))
  return response.data
}

async function verify(api) {
  const checks = []
  const host3D = { current: api.scene3DRuntime, failureReason: null, request: () => {} }
  const check = (condition, message) => {
    if (!condition) throw new Error(message)
    checks.push(message)
  }
  const wait = (ms = 40) => new Promise((resolve) => setTimeout(resolve, ms))
  const near = (actual, expected, tolerance = 24) =>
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
  const expectSnapshot = (result, label) =>
    check(
      result.status === 'ready' && result.route === 'snapshot',
      `${label} uses the projected snapshot (${JSON.stringify(result)})`
    )
  const expectFallback = (result, sample, label, point = [100, 100], expected = [255, 0, 0]) => {
    check(
      result.route !== 'snapshot',
      `${label} falls back for an unsupported 3D case (${JSON.stringify(result)})`
    )
    check(
      near(pixel(sample, point[0], point[1]), expected),
      `${label} fallback keeps native pixels (${pixel(sample, point[0], point[1]).join(',')})`
    )
  }
  const isRed = (p) => p[0] > 170 && p[1] < 90 && p[2] < 90 && p[3] > 150
  const isBlue = (p) => p[0] < 90 && p[1] < 90 && p[2] > 170 && p[3] > 150
  const isGreen = (p) => p[0] < 110 && p[1] > 150 && p[2] < 110 && p[3] > 150
  const isDark = (p) => p[0] < 70 && p[1] < 70 && p[2] < 70 && p[3] > 150
  const isOutside = (p) => p[3] < 60 || (p[0] < 70 && p[1] < 70 && p[2] < 70)
  const expectPixel = (sample, x, y, predicate, label) => {
    const value = pixel(sample, x, y)
    check(predicate(value), `${label} (${value.join(',')})`)
  }
  document.body.style.cssText = 'margin:0;background:#0f172a'
  const style3d = document.createElement('style')
  style3d.textContent = '.p3d::before{content:"";position:absolute;left:0;top:0;width:80px;height:80px;background:#0000ff;transform:rotateY(30deg)}'
  document.head.append(style3d)

  await withContainer(
    'background:#ff0000;transform:perspective(600px) rotateY(24deg)',
    '',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectSnapshot(result, 'Leaf rotateY')
      expectPixel(sample, 100, 100, isRed, 'Leaf rotateY keeps the center red')
      expectPixel(sample, 20, 100, isOutside, 'Leaf rotateY leaves pre-transform edge pixels clear')
    }
  )

  await withContainer(
    'background:#ff0000;transform:perspective(600px) matrix3d(1,0,0,0,0,0.94,0.342,0,0,-0.342,0.94,0,0,0,20,1)',
    '',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectSnapshot(result, 'Leaf matrix3d')
      expectPixel(sample, 100, 100, isRed, 'Leaf matrix3d keeps the center red')
      expectPixel(sample, 50, 22, isOutside, 'Leaf matrix3d leaves pre-transform edge pixels clear')
    }
  )

  await withContainer(
    'background:#ff0000;perspective:600px',
    '<div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff;transform:rotateY(24deg)"></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectSnapshot(result, 'Perspective ancestor leaf')
      expectPixel(sample, 100, 100, isBlue, 'Perspective ancestor leaf projects the child center')
      expectPixel(sample, 60, 100, isRed, 'Perspective ancestor leaf leaves shrunk edge red')
    }
  )

  await withContainer(
    'background:#ff0000;transform:perspective(600px) rotateY(20deg)',
    '<div style="position:absolute;left:12px;top:12px;width:60px;height:60px;background:#00ff00"></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectSnapshot(result, 'Bounded group 3D')
      expectPixel(sample, 60, 60, isGreen, 'Bounded group 3D keeps the child pixels')
      expectPixel(sample, 100, 100, isRed, 'Bounded group 3D keeps the parent pixels')
    }
  )

  await withContainer(
    'background:#ff0000;transform:perspective(600px) rotateY(20deg);filter:blur(2px)',
    '<div style="position:absolute;left:12px;top:12px;width:60px;height:60px;background:#00ff00"></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectSnapshot(result, 'Group blur plus 3D')
      const child = pixel(sample, 60, 60)
      check(child[1] > 140 && child[0] < 140, `Group blur plus 3D keeps green child (${child.join(',')})`)
      const parent = pixel(sample, 100, 100)
      check(parent[0] > 140 && parent[1] < 130, `Group blur plus 3D keeps red parent (${parent.join(',')})`)
    }
  )

  await withContainer(
    'background:#ff0000;isolation:isolate',
    '<div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff;mix-blend-mode:multiply;transform:perspective(600px) rotateY(20deg)"></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectSnapshot(result, 'Group blend plus 3D')
      expectPixel(sample, 100, 100, isDark, 'Group blend plus 3D multiplies to black at center')
    }
  )

  await withContainer(
    'background:#ff0000;perspective:600px',
    '<div style="position:absolute;left:30px;top:30px;width:100px;height:100px;overflow:hidden;border-radius:14px"><div style="position:absolute;left:26px;top:16px;width:70px;height:70px;background:#0000ff;transform:rotateY(24deg);-webkit-mask-image:linear-gradient(90deg,#000 0 55%,transparent 55%);mask-image:linear-gradient(90deg,#000 0 55%,transparent 55%)"></div></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectSnapshot(result, 'Clipped masked 3D group')
      expectPixel(sample, 111, 101, isBlue, 'Clipped masked 3D group keeps the opaque center')
      expectPixel(sample, 40, 40, isRed, 'Clipped masked 3D group respects the ancestor clip')
    }
  )

  await withContainer(
    'background:#ff0000;perspective:600px',
    '<div style="position:absolute;inset:0;transform-style:preserve-3d"><div style="position:absolute;left:36px;top:36px;width:88px;height:88px;background:#0000ff;transform:translateZ(30px) rotateY(16deg)"></div><div style="position:absolute;left:36px;top:36px;width:88px;height:88px;background:#00ff00;transform:translateZ(-30px) rotateY(-16deg)"></div></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectSnapshot(result, 'Preserve-3d two planes')
      expectPixel(sample, 100, 100, isBlue, 'Preserve-3d paints the nearer plane over the far plane')
    }
  )

  await withContainer(
    'background:#ff0000;perspective:600px',
    '<div style="position:absolute;inset:0;transform-style:preserve-3d;transform:rotateY(20deg) translateZ(-10px)"><div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff;transform:translateZ(30px) rotateY(-10deg)"></div></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectSnapshot(result, 'Nested preserve-3d transform')
      expectPixel(sample, 100, 100, isBlue, 'Nested preserve-3d keeps the projected child')
    }
  )

  await withContainer(
    'background:#ff0000;perspective:600px',
    '<div style="position:absolute;left:36px;top:36px;width:88px;height:88px;background:#0000ff;transform:rotateY(180deg);backface-visibility:hidden"></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectSnapshot(result, 'Backface hidden')
      expectPixel(sample, 100, 100, isRed, 'Backface hidden skips the reversed face')
    }
  )

  await withContainer(
    'background:#ff0000;perspective:400px;perspective-origin:0px 0px',
    '<div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff;transform:translateZ(60px) rotateY(18deg)"></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectSnapshot(result, 'Perspective origin')
      expectPixel(sample, 65, 65, isRed, 'Perspective origin shifts the projected corner')
      expectPixel(sample, 114, 114, isBlue, 'Perspective origin keeps the shifted center blue')
    }
  )

  await withContainer(
    'background:#ff0000;perspective:600px',
    '<img alt="" src="data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2280%22%20height%3D%2280%22%3E%3Crect%20width%3D%2280%22%20height%3D%2280%22%20fill%3D%22%2300ff00%22%2F%3E%3C%2Fsvg%3E" style="position:absolute;left:40px;top:40px;width:80px;height:80px;transform:rotateY(24deg)">',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectSnapshot(result, 'Leaf image 3D')
      expectPixel(sample, 100, 100, isGreen, 'Leaf image 3D projects the image center')
    }
  )

  await withContainer(
    'background:#ff0000;perspective:600px',
    '<span style="position:absolute;left:40px;top:40px;width:80px;height:80px;display:flex;align-items:center;justify-content:center;color:#00ff00;transform:rotateY(24deg)"><svg class="lucide" aria-hidden="true" width="64" height="64" viewBox="0 0 24 24" fill="#00ff00" stroke="none"><circle cx="12" cy="12" r="10" fill="#00ff00"></circle></svg></span>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectSnapshot(result, 'Leaf icon 3D')
      expectPixel(sample, 100, 100, isGreen, 'Leaf icon 3D projects the icon center')
    }
  )

  await withContainer(
    'background:#ff0000;perspective:600px',
    '<div class="p3d" style="position:absolute;left:40px;top:40px;width:80px;height:80px"></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectSnapshot(result, 'Pseudo box 3D')
      expectPixel(sample, 100, 100, isBlue, 'Pseudo box 3D projects the pseudo center')
      expectPixel(sample, 40, 40, isRed, 'Pseudo box 3D leaves the parent background')
    }
  )

  await withContainer(
    'background:#ff0000',
    '<div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff;transform:perspective(20px) rotateY(60deg)"></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectSnapshot(result, 'Near-plane crossing')
      expectPixel(sample, 100, 100, isBlue, 'Near-plane crossing keeps the visible center')
    }
  )

  await withContainer(
    'background:#ff0000;perspective:600px',
    '<div style="position:absolute;inset:0;transform-style:preserve-3d"><div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff;transform:rotateY(45deg)"></div><div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#00ff00;transform:rotateY(-45deg)"></div></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectSnapshot(result, 'Intersecting preserve-3d planes')
      expectPixel(sample, 80, 100, isBlue, 'Intersecting preserve-3d planes paint the left sliced side')
      expectPixel(sample, 120, 100, isGreen, 'Intersecting preserve-3d planes paint the right sliced side')
    }
  )

  await withContainer(
    'background:#ff0000;perspective:600px',
    '<div style="position:absolute;inset:0;transform-style:preserve-3d"><div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff;transform:rotateY(45deg)"></div><div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#00ff00;transform:rotateX(45deg)"></div></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectSnapshot(result, 'Perpendicular crossing preserve-3d planes')
      expectPixel(sample, 80, 80, isBlue, 'Perpendicular crossing paints the blue sliced quadrant')
      expectPixel(sample, 120, 120, isGreen, 'Perpendicular crossing paints the green sliced quadrant')
    }
  )

  await withContainer(
    'background:#ff0000;perspective:600px',
    '<div style="position:absolute;inset:0;transform-style:preserve-3d"><div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff;transform:rotateY(20deg)"></div><div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#00ff00;transform:rotateY(20deg)"></div></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectSnapshot(result, 'Coplanar preserve-3d overlap')
      expectPixel(sample, 100, 100, isGreen, 'Coplanar overlap keeps DOM paint order')
    }
  )

  await withContainer(
    'background:#ff0000;perspective:600px',
    '<div style="position:absolute;inset:0;transform-style:preserve-3d"><div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff;transform:rotateY(45deg)"></div><div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#00ff00;transform:rotateY(-45deg)"></div><div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#ffff00;transform:rotateY(12deg)"></div></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectSnapshot(result, 'Three-plane preserve-3d fan')
      expectPixel(sample, 80, 100, isBlue, 'Three-plane fan keeps the left nearest plane')
      expectPixel(sample, 120, 100, isGreen, 'Three-plane fan keeps the right nearest plane')
    }
  )

  await withContainer(
    'background:#ff0000;perspective:600px',
    '<div style="position:absolute;inset:0;transform-style:preserve-3d;transform:rotateY(10deg)"><div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff;transform:rotateY(45deg)"></div><div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#00ff00;transform:rotateY(-45deg)"></div></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectSnapshot(result, 'Nested preserve-3d crossing child')
      expectPixel(sample, 90, 100, isBlue, 'Nested preserve-3d crossing keeps the left sliced side')
      expectPixel(sample, 110, 100, isGreen, 'Nested preserve-3d crossing keeps the right sliced side')
    }
  )

  await withContainer(
    'background:#ff0000;perspective:600px',
    '<div style="position:absolute;inset:0;transform-style:preserve-3d"><div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff;transform:rotateY(45deg);-webkit-mask-image:linear-gradient(90deg,#000 0 50%,transparent 50%);mask-image:linear-gradient(90deg,#000 0 50%,transparent 50%)"></div><div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#00ff00;transform:rotateY(-45deg)"></div></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectSnapshot(result, 'Masked crossing preserve-3d plane')
      expectPixel(sample, 80, 100, isBlue, 'Masked crossing keeps the opaque sliced side')
      expectPixel(sample, 120, 100, isGreen, 'Masked crossing keeps the other sliced plane')
    }
  )

  await withContainer(
    'background:#ff0000;perspective:20px',
    '<div style="position:absolute;inset:0;transform-style:preserve-3d"><div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff;transform:rotateY(45deg)"></div><div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#00ff00;transform:rotateY(-45deg)"></div></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectFallback(result, sample, 'Intersecting near-plane slicing')
    }
  )

  await withContainer(
    'background:#ff0000;perspective:600px',
    '<div style="position:absolute;inset:0;transform-style:preserve-3d">' +
      Array.from({ length: 17 }, (_, index) => {
        const angle = -70 + index * 9
        const color = index % 2 === 0 ? '#0000ff' : '#00ff00'
        return `<div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:${color};transform:rotateY(${angle}deg)"></div>`
      }).join('') +
      '</div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectFallback(result, sample, 'Over-budget intersecting planes')
    }
  )

  await withContainer(
    'background:#ff0000;perspective:600px',
    '<div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff;transform:scale3d(0,0,1)"></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectFallback(result, sample, 'Singular 3D matrix')
    }
  )

  await withContainer(
    'background:#ff0000;perspective:600px',
    '<div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff;transform:translateZ(-100px) scale(80, 80)"></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectFallback(result, sample, 'Over-budget 3D projection')
    }
  )

  await withContainer(
    'background:#ff0000',
    '<div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff;transform:rotateY(20deg)"><div style="position:fixed;left:20px;top:20px;width:40px;height:40px;background:#00ff00"></div></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectSnapshot(result, 'Fixed descendant in 3D group')
      expectPixel(sample, 100, 100, isGreen, 'Fixed descendant anchors to the 3D group containing block')
      expectPixel(sample, 50, 50, isRed, 'Fixed descendant stays inside the projected group')
    }
  )

  await withContainer(
    'background:#ff0000;perspective:600px',
    '<div style="position:fixed;left:40px;top:40px;width:80px;height:80px;background:#0000ff;transform:rotateY(20deg)"></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectSnapshot(result, 'Fixed leaf under perspective root')
      expectPixel(sample, 100, 100, isBlue, 'Fixed leaf uses the perspective containing block')
    }
  )

  await withContainer(
    'background:#ff0000;perspective:600px',
    '<div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff;transform:rotateY(20deg)"><div style="position:absolute;left:0;top:0;width:80px;height:80px;transform:translateZ(10px)"><div style="position:fixed;left:20px;top:20px;width:40px;height:40px;background:#00ff00"></div></div></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectFallback(result, sample, 'Fixed descendant anchored to an inner 3D block')
    }
  )

  await withContainer(
    'background:#ff0000',
    '<div style="position:fixed;left:40px;top:40px;width:80px;height:80px;background:#0000ff;transform:rotateY(20deg)"></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectFallback(result, sample, 'Fixed 3D element without an anchored containing block')
    }
  )

  await withContainer(
    'background:#ff0000;perspective:600px',
    '<div style="position:absolute;inset:0;transform-style:preserve-3d;background:#0000ff"><div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#00ff00;transform:translateZ(30px)"></div></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectSnapshot(result, 'Painted preserve-3d container')
      expectPixel(sample, 100, 100, isGreen, 'Painted preserve-3d container paints the front child plane')
      expectPixel(sample, 30, 30, isBlue, 'Painted preserve-3d container paints its own box plane')
    }
  )

  await withContainer(
    'background:#ff0000;perspective:600px',
    '<div style="position:absolute;inset:0;transform-style:preserve-3d;background:#0000ff"><div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#00ff00;transform:translateZ(-30px)"></div></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectSnapshot(result, 'Painted preserve-3d behind plane')
      expectPixel(sample, 100, 100, isBlue, 'Painted preserve-3d box occludes the behind child plane')
    }
  )

  await withContainer(
    'background:#ff0000;perspective:600px',
    '<div style="position:absolute;inset:0;transform-style:preserve-3d;background:#0000ff;transform:rotateY(18deg)"><div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#00ff00;transform:translateZ(30px)"></div></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectSnapshot(result, 'Painted preserve-3d transformed container')
      expectPixel(sample, 100, 100, isGreen, 'Painted preserve-3d transformed container projects its child plane')
    }
  )

  await withContainer(
    'background:#ff0000;perspective:600px',
    '<div style="position:absolute;inset:0;transform-style:preserve-3d;background:#0000ff;transform:rotateY(18deg)"><div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#00ff00;transform:translateZ(-30px)"></div></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectSnapshot(result, 'Painted preserve-3d transformed behind plane')
      expectPixel(sample, 100, 100, isBlue, 'Painted preserve-3d transformed box occludes the behind child plane')
    }
  )

  await withContainer(
    'background:#ff0000;perspective:600px',
    '<div style="position:absolute;inset:0;transform-style:preserve-3d;background:linear-gradient(90deg,#0000ff,#ff00ff);border:6px solid #00ff00;border-radius:18px;transform:rotateY(12deg)"><div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#ffff00;transform:translateZ(30px)"></div></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectSnapshot(result, 'Painted preserve-3d gradient border container')
      expectPixel(sample, 100, 100, (p) => p[0] > 170 && p[1] > 170 && p[2] < 90 && p[3] > 150, 'Painted preserve-3d gradient border container paints the child plane')
    }
  )

  await withContainer(
    'background:#ff0000;perspective:600px',
    '<div style="position:absolute;inset:0;transform-style:preserve-3d;background:#0000ff;border:12px solid transparent;border-image:linear-gradient(#00ff00,#00ff00) 12"><div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#ffff00;transform:translateZ(30px)"></div></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectSnapshot(result, 'Painted preserve-3d border-image container')
      expectPixel(sample, 100, 26, isGreen, 'Painted preserve-3d border-image container paints the top border strip')
      expectPixel(sample, 100, 100, (p) => p[0] > 170 && p[1] > 170 && p[2] < 90 && p[3] > 150, 'Painted preserve-3d border-image container paints the child plane')
      expectPixel(sample, 50, 50, isBlue, 'Painted preserve-3d border-image container keeps the container background')
    }
  )

  await withContainer(
    'background:#ff0000;perspective:600px',
    '<div style="position:absolute;inset:0;transform-style:preserve-3d;background:#0000ff;border:12px solid transparent;border-image:url("/missing-preserve3d-border.png") 12"><div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#ffff00;transform:translateZ(30px)"></div></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectFallback(result, sample, 'Painted preserve-3d unavailable border-image container')
    }
  )

  await withContainer(
    'background:#ff0000;perspective:600px',
    '<div style="position:absolute;inset:0;transform-style:preserve-3d;background:#0000ff;transform:rotateY(18deg);-webkit-mask-image:linear-gradient(90deg,#000 0 55%,transparent 55%);mask-image:linear-gradient(90deg,#000 0 55%,transparent 55%)"><div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#00ff00;transform:translateZ(30px)"></div></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectFallback(result, sample, 'Painted preserve-3d masked container')
    }
  )

  await withContainer(
    'background:#ff0000;perspective:600px',
    '<div style="position:absolute;inset:0;transform-style:preserve-3d;background:#0000ff;filter:blur(2px);transform:rotateY(18deg)"><div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#00ff00;transform:translateZ(30px)"></div></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectFallback(result, sample, 'Painted preserve-3d filtered container')
    }
  )

  await withContainer(
    'background:#ff0000;perspective:600px',
    '<div style="position:absolute;inset:0;transform-style:preserve-3d;background:#0000ff;transform:rotateY(18deg)">label<div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#00ff00;transform:translateZ(30px)"></div></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectFallback(result, sample, 'Painted preserve-3d text container')
    }
  )

  await withContainer(
    'background:#ff0000;perspective:600px',
    '<div style="position:absolute;left:30px;top:30px;width:100px;height:100px;background:#0000ff;transform:rotateY(20deg)"><div style="position:absolute;inset:0;perspective:400px"><div style="position:fixed;left:15px;top:15px;width:70px;height:70px;background:#00ff00"></div></div></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectSnapshot(result, 'Inner fixed anchor in 3D group')
      expectPixel(sample, 100, 100, isGreen, 'Inner fixed anchor paints the fixed child at the inner anchor')
      expectPixel(sample, 25, 25, isRed, 'Inner fixed anchor leaves outside pixels red')
    }
  )

  await withContainer(
    'background:#ff0000;perspective:600px',
    '<div style="position:absolute;left:30px;top:30px;width:100px;height:100px;background:#0000ff;transform:rotateY(20deg)"><div style="position:absolute;inset:0;transform:translateZ(10px)"><div style="position:fixed;left:15px;top:15px;width:70px;height:70px;background:#00ff00"></div></div></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectFallback(result, sample, 'Inner transformed fixed anchor')
    }
  )

  await withContainer(
    'background:#ff0000;perspective:600px',
    '<div style="position:absolute;left:30px;top:30px;width:100px;height:100px;background:#0000ff;transform:rotateY(20deg)"><div style="position:absolute;inset:0;perspective:400px;transform:matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)"><div style="position:fixed;left:15px;top:15px;width:70px;height:70px;background:#00ff00"></div></div></div>',
    async ({ capture, ctx, sample }) => {
      const result = await drawReady(capture, ctx)
      expectFallback(result, sample, 'Inner 3D fixed anchor')
    }
  )

  {
    document.body.replaceChildren()
    const spacer = document.createElement('div')
    spacer.style.cssText = 'height:1600px'
    const host = document.createElement('main')
    host.style.cssText =
      'position:fixed;left:0;top:0;width:100vw;height:100vh;background:#ff0000'
    host.innerHTML =
      '<div style="position:fixed;left:40px;top:40px;width:80px;height:80px;background:#0000ff;transform:rotateY(20deg)"></div>'
    document.body.append(spacer, host)
    const fixedChild = host.firstElementChild
    const compileFixedHost = (scrollY) => {
      const compiler = api.createSceneCompiler(
        () => {},
        undefined,
        false,
        false,
        undefined,
        undefined,
        undefined,
        host3D
      )
      const frame = {
        scrollX: 0,
        scrollY,
        width: window.innerWidth,
        height: window.innerHeight,
        pixelRatio: 1,
      }
      const compiled = compiler.compile(host, new Map(), frame, '#0f172a')
      const projected = compiled.scene.items.filter(
        (item) => (item.kind === 'filtered-group' && item.transform3d) || (item.kind === 'sprite' && item.projected)
      )
      const result = {
        issues: compiled.issues,
        projected: projected.map((item) => ({ rect: item.rect, space: item.space })),
      }
      compiler.dispose()
      return result
    }
    try {
      const before = fixedChild.getBoundingClientRect()
      const atTop = compileFixedHost(0)
      check(
        atTop.issues.length === 0,
        `Fixed 3D root on a viewport host compiles without issues (${atTop.issues.join('; ')})`
      )
      check(
        atTop.projected.length > 0 && atTop.projected.every((item) => item.space === 'viewport'),
        'Fixed 3D root on a viewport host keeps viewport-space geometry'
      )
      window.scrollTo(0, 400)
      await wait(60)
      const after = fixedChild.getBoundingClientRect()
      const scrolled = compileFixedHost(window.scrollY)
      check(
        Math.abs(after.left - before.left) <= 0.5 && Math.abs(after.top - before.top) <= 0.5,
        'Fixed 3D root keeps native viewport coordinates while the page scrolls'
      )
      check(
        scrolled.issues.length === 0 &&
          JSON.stringify(scrolled.projected) === JSON.stringify(atTop.projected),
        'Fixed 3D root projected geometry stays viewport-stable across scroll'
      )
      window.scrollTo(0, 0)
    } finally {
      window.scrollTo(0, 0)
      document.body.replaceChildren()
    }
    {
      const root = document.createElement('main')
      root.style.cssText = 'position:relative;width:360px;height:240px;background:#ff0000'
      root.innerHTML =
        '<div style="position:fixed;left:40px;top:40px;width:80px;height:80px;background:#0000ff;transform:rotateY(20deg)"></div>'
      document.body.append(root)
      const compiler = api.createSceneCompiler(
        () => {},
        undefined,
        false,
        false,
        undefined,
        undefined,
        undefined,
        host3D
      )
      const frame = { scrollX: 0, scrollY: 0, width: 360, height: 240, pixelRatio: 1 }
      const compiled = compiler.compile(root, new Map(), frame, '#0f172a')
      check(
        compiled.issues.includes(
          'Unproven 3D containing block placement requires native HTML rendering'
        ),
        `Unanchored fixed 3D root keeps the exact fallback issue (${compiled.issues.join('; ')})`
      )
      check(
        !compiled.scene.items.some(
          (item) => (item.kind === 'filtered-group' && item.transform3d) || (item.kind === 'sprite' && item.projected)
        ),
        'Unanchored fixed 3D root emits no projected item'
      )
      compiler.dispose()
      document.body.replaceChildren()
    }
  }

  const compileManaged = (css, children = '') => {
    document.body.replaceChildren()
    const root = document.createElement('main')
    root.style.cssText = `position:relative;width:360px;height:240px;background:#ff0000;${css}`
    root.innerHTML = children
    document.body.append(root)
    const compiler = api.createSceneCompiler(
      () => {},
      undefined,
      false,
      false,
      undefined,
      undefined,
      undefined,
      host3D
    )
    const frame = { scrollX: 0, scrollY: 0, width: 360, height: 240, pixelRatio: 1 }
    const compiled = compiler.compile(root, new Map(), frame, '#0f172a')
    return { root, compiler, frame, compiled }
  }
  const managedCases = [
    ['Managed leaf rotateY', 'perspective:600px', '<div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff;transform:rotateY(24deg)"></div>'],
    ['Managed group 3D', 'perspective:600px', '<div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff;transform:rotateY(24deg)"><div style="position:absolute;left:20px;top:20px;width:40px;height:40px;background:#00ff00"></div></div>'],
    ['Managed fixed descendant 3D', 'perspective:600px', '<div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff;transform:rotateY(24deg)"><div style="position:fixed;left:20px;top:20px;width:40px;height:40px;background:#00ff00"></div></div>'],
    ['Managed preserve-3d', 'perspective:600px', '<div style="position:absolute;inset:0;transform-style:preserve-3d"><div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff;transform:translateZ(30px)"></div><div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#00ff00;transform:translateZ(-30px)"></div></div>'],
    ['Managed painted preserve-3d', 'perspective:600px', '<div style="position:absolute;inset:0;transform-style:preserve-3d;background:#0000ff;transform:rotateY(18deg)"><div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#00ff00;transform:translateZ(30px)"></div></div>'],
    ['Managed sliced preserve-3d', 'perspective:600px', '<div style="position:absolute;inset:0;transform-style:preserve-3d"><div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#0000ff;transform:rotateY(45deg)"></div><div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:#00ff00;transform:rotateY(-45deg)"></div></div>'],
  ]
  for (const [label, css, children] of managedCases) {
    const { compiler, compiled } = compileManaged(css, children)
    check(
      compiled.issues.length === 0,
      `${label} compiles without transform fallback (${compiled.issues.join('; ')})`
    )
    check(
      compiled.scene.items.some((item) => item.transform3d !== undefined || item.projected !== undefined),
      `${label} emits projected 3D items`
    )
    if (label === 'Managed leaf rotateY') {
      check(
        compiled.liveGeometry === false &&
          compiled.scene.items.every((item) => item.space === 'document'),
        'Managed leaf rotateY keeps scroll-stable document geometry'
      )
    }
    if (label === 'Managed sliced preserve-3d') {
      const fragments = compiled.scene.items.filter(
        (item) =>
          (item.kind === 'filtered-group' && item.transform3d) ||
          (item.kind === 'sprite' && item.projected)
      )
      check(
        fragments.length > 2,
        `Managed sliced preserve-3d emits sliced fragment items (${fragments.length})`
      )
    }
  {
    const overBudgetPlanes = Array.from({ length: 17 }, (_, index) => {
      const angle = -70 + index * 9
      const color = index % 2 === 0 ? '#0000ff' : '#00ff00'
      return `<div style="position:absolute;left:40px;top:40px;width:80px;height:80px;background:${color};transform:rotateY(${angle}deg)"></div>`
    }).join('')
    const { compiler, compiled } = compileManaged(
      'perspective:600px',
      '<div style="position:absolute;inset:0;transform-style:preserve-3d">' +
        overBudgetPlanes +
        '</div>'
    )
    check(
      compiled.issues.includes('Intersecting 3D planes require native HTML rendering'),
      `Over-budget intersecting planes keep the explicit fallback issue (${compiled.issues.join('; ')})`
    )
    compiler.dispose()
  }
    compiler.dispose()
  }
  {
    document.body.replaceChildren()
    const root = document.createElement('main')
    root.style.cssText = 'position:relative;width:360px;height:240px;background:#001021'
    root.innerHTML =
      '<div style="position:absolute;left:40px;top:40px;width:120px;height:80px;background:#0000ff;transform:rotateY(24deg)"><div style="position:absolute;left:20px;top:20px;width:40px;height:40px;background:#00ff00"></div></div>'
    document.body.append(root)
    let lastCounters
    const compiler = api.createSceneCompiler(
      () => {},
      null,
      false,
      false,
      undefined,
      undefined,
      (counters) => {
        lastCounters = counters
      },
      host3D
    )
    const frame = { scrollX: 0, scrollY: 0, width: 360, height: 240, pixelRatio: 1 }
    const first = compiler.compile(root, new Map(), frame, '#001021')
    const firstCounters = lastCounters
    const second = compiler.compile(root, new Map(), frame, '#001021')
    const secondCounters = lastCounters
    check(
      first.issues.length === 0 && second.issues.length === 0,
      `Projected plan cache fixture compiles without issues (${first.issues.join('; ')})`
    )
    check(
      first.scene.items.some((item) => item.transform3d !== undefined),
      'Projected plan cache fixture emits a projected 3D item'
    )
    check(
      (firstCounters?.projectedPlanMisses ?? 0) > 0,
      `First compile populates the projected plan cache (${JSON.stringify(firstCounters)})`
    )
    check(
      (secondCounters?.projectedPlanHits ?? 0) > 0,
      `Second compile reuses projected plans (${JSON.stringify(secondCounters)})`
    )
    check(
      (secondCounters?.projectedCaptureReuses ?? 0) > 0,
      `Second compile reuses the isolated 3D capture (${JSON.stringify(secondCounters)})`
    )
    const sceneHasColor = (compiled, match) => {
      const bitmaps = []
      const visit = (item) => {
        if (item.bitmap) bitmaps.push(item.bitmap)
        if (item.items) item.items.forEach(visit)
      }
      compiled.scene.items.forEach(visit)
      for (const bitmap of bitmaps) {
        const canvas = document.createElement('canvas')
        canvas.width = bitmap.width
        canvas.height = bitmap.height
        const paint = canvas.getContext('2d')
        if (!paint) continue
        paint.drawImage(bitmap, 0, 0)
        const data = paint.getImageData(0, 0, canvas.width, canvas.height).data
        for (let index = 0; index < data.length; index += 4) {
          if (
            data[index + 3] > 200 &&
            match([data[index], data[index + 1], data[index + 2]])
          )
            return true
        }
      }
      return false
    }
    const child = root.querySelector('div > div')
    child.style.background = '#ff00ff'
    const third = compiler.compile(root, new Map(), frame, '#001021')
    check(
      third.issues.length === 0,
      `Projected capture refresh compiles after a DOM mutation (${third.issues.join('; ')})`
    )
    check(
      sceneHasColor(third, (pixel) => pixel[0] > 170 && pixel[1] < 80 && pixel[2] > 170),
      'Projected capture refresh paints the mutated color'
    )
    check(
      !sceneHasColor(third, (pixel) => pixel[0] < 80 && pixel[1] > 140 && pixel[2] < 80),
      'Projected capture refresh drops the stale color'
    )
    check(
      (lastCounters?.projectedCaptureReuses ?? 0) > 0,
      `Projected capture refresh still reuses the isolated compiler (${JSON.stringify(lastCounters)})`
    )
    compiler.dispose()
  }
  document.body.replaceChildren()
  {
    const root = document.createElement('main')
    root.style.cssText =
      'position:relative;width:360px;height:240px;background:#001021'
    root.innerHTML =
      '<div style="position:absolute;left:40px;top:40px;width:120px;height:60px;border-radius:12px;transform:perspective(500px) rotateY(14deg)">3D glass</div>'
    document.body.append(root)
    const pane = root.firstElementChild
    const compiler = api.createSceneCompiler(
      () => {},
      undefined,
      false,
      false,
      undefined,
      undefined,
      undefined,
      host3D
    )
    const frame = { scrollX: 0, scrollY: 0, width: 360, height: 240, pixelRatio: 1 }
    const compiled = compiler.compile(
      root,
      new Map([
        [
          pane,
          {
            radius: 12,
            displacement: [-180, -180, -180],
            blur: 0,
            saturation: 1,
            color: '#000',
            opacity: 0,
          },
        ],
      ]),
      frame,
      '#001021'
    )
    check(
      compiled.issues.some((issue) => /transform|perspective/i.test(issue)),
      `3D glass pane keeps documented native fallback (${compiled.issues.join('; ')})`
    )
    compiler.dispose()
  }
  document.body.replaceChildren()
  {
    const root = document.createElement('main')
    root.style.cssText = 'position:relative;width:360px;height:240px;background:#001021'
    root.innerHTML =
      '<div style="position:absolute;inset:0;transform-style:preserve-3d;perspective:600px"><div style="position:absolute;left:40px;top:40px;width:120px;height:60px;border-radius:12px;background:linear-gradient(90deg,#ff0000,#0000ff);transform:rotateY(24deg) translateZ(20px);opacity:0.85;clip-path:inset(0 round 12px)">3D glass</div></div>'
    document.body.append(root)
    const pane = root.querySelector('div > div')
    const compiler = api.createSceneCompiler(
      () => {},
      undefined,
      false,
      false,
      undefined,
      undefined,
      undefined,
      host3D
    )
    const frame = { scrollX: 0, scrollY: 0, width: 360, height: 240, pixelRatio: 1 }
    const compiled = compiler.compile(
      root,
      new Map([
        [
          pane,
          {
            radius: 12,
            displacement: [-180, -180, -180],
            blur: 0,
            saturation: 1,
            color: '#000',
            opacity: 0,
          },
        ],
      ]),
      frame,
      '#001021'
    )
    check(
      compiled.issues.some((issue) => /transform|perspective/i.test(issue)),
      `Nested 3D glass pane keeps documented native fallback (${compiled.issues.join('; ')})`
    )
    check(
      !compiled.scene.items.some(
        (item) =>
          (item.kind === 'filtered-group' && item.transform3d) ||
          (item.kind === 'sprite' && item.projected)
      ),
      'Nested 3D glass pane emits no projected item'
    )
    compiler.dispose()
  }
  document.body.replaceChildren()

  const output = document.createElement('canvas')
  document.body.append(output)
  const renderer = api.createSceneRenderer(output)
  check(renderer !== null, 'Managed scene renderer initializes')
  renderer?.dispose()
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
    `${bundle}\n(${verify.toString()})(ThreeDCoverageFixture)`
  ).result
  assert.equal(result.error, undefined, result.error)
  assert.ok(result.checks >= 40, `expected at least 15 checks, got ${result.checks}`)
  console.log(`PASS 3D coverage: ${JSON.stringify({ checks: result.checks })}`)
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
} finally {
  if (opened) browser(['close'])
}
