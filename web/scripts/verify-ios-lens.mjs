// Run from web/: node scripts/verify-ios-lens.mjs
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(new URL('../../package.json', import.meta.url))
const { buildSync } = require('esbuild')
const bundle = buildSync({
  stdin: {
    contents: `export { createSceneRenderer } from './src/scene/renderer'; export { GLASS_STUDIO_DEFAULTS } from './src/studio-props';`,
    resolveDir: fileURLToPath(new URL('../../', import.meta.url)),
    loader: 'ts',
  },
  bundle: true,
  write: false,
  format: 'iife',
  globalName: 'IosLensFixture',
  target: 'es2020',
}).outputFiles[0].text
const session = `liquid-ios-lens-${process.pid}`

function browser(args, input) {
  const result = spawnSync('agent-browser', ['--session', session, '--json', ...args], {
    encoding: 'utf8',
    input,
    timeout: 60_000,
    maxBuffer: 8 * 1024 * 1024,
  })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(result.stderr || result.stdout)
  const response = JSON.parse(result.stdout)
  if (!response.success) throw new Error(JSON.stringify(response.error))
  return response.data
}

async function verifyIosLens(api) {
  const checks = []
  const check = (condition, message) => {
    if (!condition) throw new Error(message)
    checks.push(message)
  }
  const width = 320
  const height = 320
  const luma = (pixel) => pixel[0] * 0.2126 + pixel[1] * 0.7152 + pixel[2] * 0.0722
  const makeLineBackground = (lineX) => {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const paint = canvas.getContext('2d')
    paint.fillStyle = '#000'
    paint.fillRect(0, 0, width, height)
    paint.fillStyle = '#fff'
    paint.fillRect(lineX - 0.75, 0, 1.5, height)
    return canvas
  }
  const makeSolidBackground = (color) => {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const paint = canvas.getContext('2d')
    paint.fillStyle = color
    paint.fillRect(0, 0, width, height)
    return canvas
  }
  const studio = (overrides = {}) => ({
    ...api.GLASS_STUDIO_DEFAULTS,
    shadowFactor: 0,
    shapeRadius: 100,
    shapeRoundness: 2,
    ...overrides,
  })
  const pane = (rect, extra = {}) => ({
    kind: 'glass',
    rect,
    space: 'viewport',
    opacity: 1,
    radius: Math.min(rect.width, rect.height) / 2,
    displacement: [0, 0, 0],
    blur: 0,
    saturation: 1,
    tint: [0, 0, 0, 0],
    magnification: 1,
    lensProfile: 'ios',
    studio: studio(),
    ...extra,
  })
  const makeRenderer = (ratio) => {
    const canvas = document.createElement('canvas')
    document.body.appendChild(canvas)
    const renderer = api.createSceneRenderer(canvas)
    if (!renderer) throw new Error('WebGL unavailable')
    const gl = canvas.getContext('webgl')
    const frame = { width, height, scrollX: 0, scrollY: 0, pixelRatio: ratio }
    const render = (bitmap, items) => {
      renderer.setScene({
        background: [0, 0, 0, 1],
        items: [
          {
            kind: 'sprite',
            bitmap,
            rect: { x: 0, y: 0, width, height },
            space: 'viewport',
            opacity: 1,
          },
          ...items,
        ],
      })
      if (!renderer.render(frame)) throw new Error('Frame failed')
      const data = new Uint8Array(canvas.width * canvas.height * 4)
      gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, data)
      if (gl.getError() !== gl.NO_ERROR) throw new Error('WebGL error')
      return data
    }
    const pixel = (data, x, y) => {
      const px = Math.min(canvas.width - 1, Math.max(0, Math.floor(x * ratio)))
      const py = Math.min(canvas.height - 1, Math.max(0, Math.floor(y * ratio)))
      const index = ((canvas.height - 1 - py) * canvas.width + px) * 4
      return [data[index], data[index + 1], data[index + 2], data[index + 3]]
    }
    return {
      canvas,
      pixel,
      render,
      dispose() {
        renderer.dispose()
        canvas.remove()
      },
    }
  }
  // A vertical source line at x0 appears where outputX + lensOffset(outputX) = x0.
  // Sweeping the line across the rim measures the peak inward sample displacement.
  const measureMaxOffset = (ratio, studioOverrides = {}) => {
    const scene = makeRenderer(ratio)
    try {
      let best = 0
      for (let lineX = 62; lineX <= 90; lineX += 1) {
        const data = scene.render(makeLineBackground(lineX), [
          pane(
            { x: 60, y: 60, width: 200, height: 200 },
            {
              lensMaterial: 'clear',
              studio: studio({
                refFresnelFactor: 0,
                ...studioOverrides,
              }),
            }
          ),
        ])
        let peakX = 60
        let peakLuma = -1
        for (let x = 60, step = 1 / ratio; x < 110; x += step) {
          const value = luma(scene.pixel(data, x, 160))
          if (value > peakLuma) {
            peakLuma = value
            peakX = x
          }
        }
        if (peakLuma < 20) continue
        best = Math.max(best, lineX - peakX)
      }
      return best
    } finally {
      scene.dispose()
    }
  }

  const offset1x = measureMaxOffset(1)
  const offset2x = measureMaxOffset(2)
  check(offset1x > 4, `iOS lens visibly refracts near the rim: ${offset1x.toFixed(2)}px`)
  check(
    Math.abs(offset1x - offset2x) < 1.5,
    `Lens displacement is CSS-pixel stable across DPR: 1x=${offset1x.toFixed(2)}px 2x=${offset2x.toFixed(2)}px`
  )
  const capped = measureMaxOffset(1, { refDistance: 0.2, refFactor: 4 })
  check(
    capped <= 11 && capped > offset1x + 0.5,
    `Lens displacement stays within the fold-free bezel limit: default=${offset1x.toFixed(2)}px max=${capped.toFixed(2)}px`
  )

  const specular = (angle) => {
    const scene = makeRenderer(1)
    try {
      const rect = { x: 60, y: 60, width: 200, height: 120 }
      const data = scene.render(makeSolidBackground('#111111'), [
        pane(rect, {
          radius: 60,
          studio: studio({ glareAngle: angle }),
        }),
      ])
      const brightest = (x, y) => {
        let best = 0
        for (let dy = -2; dy <= 2; dy += 1)
          for (let dx = -2; dx <= 2; dx += 1)
            best = Math.max(best, luma(scene.pixel(data, x + dx, y + dy)))
        return best
      }
      return {
        topLeft: brightest(78.1, 78.1),
        bottomRight: brightest(241.9, 161.9),
        center: brightest(160, 120),
      }
    } finally {
      scene.dispose()
    }
  }
  const lit = specular(-45)
  check(
    lit.topLeft > lit.bottomRight + 25 && lit.center < 80,
    `Directional specular highlights top-left: TL=${lit.topLeft.toFixed(1)} BR=${lit.bottomRight.toFixed(1)} center=${lit.center.toFixed(1)}`
  )
  const flipped = specular(135)
  check(
    flipped.bottomRight > flipped.topLeft + 25,
    `Interactive glare angle rotates the light around the glass: TL=${flipped.topLeft.toFixed(1)} BR=${flipped.bottomRight.toFixed(1)}`
  )

  const rimScene = makeRenderer(1)
  try {
    const rect = { x: 60, y: 60, width: 200, height: 120 }
    const data = rimScene.render(makeSolidBackground('#111111'), [
      pane(rect, {
        radius: 60,
        studio: studio({ refThickness: 0 }),
      }),
    ])
    const topRim = Math.max(
      ...[-2, -1, 0, 1, 2].map((dy) =>
        Math.max(...[-2, -1, 0, 1, 2].map((dx) => luma(rimScene.pixel(data, 78.1 + dx, 78.1 + dy))))
      )
    )
    const center = luma(rimScene.pixel(data, 160, 120))
    check(
      topRim > 100 && center < 70,
      `Specular rim remains with zero refraction thickness: rim=${topRim.toFixed(1)} center=${center.toFixed(1)}`
    )
  } finally {
    rimScene.dispose()
  }

  const shadowScene = makeRenderer(1)
  try {
    const rect = { x: 60, y: 60, width: 200, height: 120 }
    const data = shadowScene.render(makeSolidBackground('#ffffff'), [
      pane(rect, {
        radius: 60,
        studio: studio({ shadowFactor: api.GLASS_STUDIO_DEFAULTS.shadowFactor }),
      }),
    ])
    const below = luma(shadowScene.pixel(data, 160, 185))
    const far = luma(shadowScene.pixel(data, 160, 300))
    check(
      below < 252 && below > 200 && far > 253,
      `iOS shadow is soft and bounded: below=${below.toFixed(1)} far=${far.toFixed(1)}`
    )
  } finally {
    shadowScene.dispose()
  }

  const materialScene = makeRenderer(1)
  try {
    const rect = { x: 60, y: 60, width: 200, height: 120 }
    const renderCenter = (material, bitmap) => {
      const data = materialScene.render(bitmap, [
        pane(rect, { radius: 60, lensMaterial: material }),
      ])
      return luma(materialScene.pixel(data, 160, 120))
    }
    const white = makeSolidBackground('#ffffff')
    const clearBright = renderCenter('clear', white)
    const regularBright = renderCenter('regular', white)
    check(
      clearBright < regularBright - 20 && clearBright > 140,
      `Clear material dims bright content while Regular stays adaptive: clear=${clearBright.toFixed(1)} regular=${regularBright.toFixed(1)}`
    )
    const lineScene = makeLineBackground(160)
    const contrast = (material) => {
      const data = materialScene.render(lineScene, [
        pane(rect, { radius: 60, lensMaterial: material }),
      ])
      return luma(materialScene.pixel(data, 160, 120))
    }
    const clearLine = contrast('clear')
    const regularLine = contrast('regular')
    check(
      regularLine < clearLine - 20,
      `Regular material adds baseline frost: regular=${regularLine.toFixed(1)} clear=${clearLine.toFixed(1)}`
    )
  } finally {
    materialScene.dispose()
  }

  return checks
}

let opened = false
try {
  browser(['open', 'about:blank'])
  opened = true
  const checks = browser(
    ['eval', '--stdin'],
    `${bundle}\n(${verifyIosLens.toString()})(IosLensFixture)`
  ).result
  for (const message of checks) console.log(`  ok - ${message}`)
  console.log(`PASS iOS lens optics (${checks.length} checks)`)
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
} finally {
  if (opened) {
    try {
      browser(['close'])
    } catch (error) {
      console.error(error)
      process.exitCode = 1
    }
  }
}
