// node scripts/verify-responsive-pages.mjs http://127.0.0.1:3102
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { writeFileSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const base = new URL(process.argv[2] ?? 'http://127.0.0.1:3102')
const session = `liquid-responsive-${process.pid}`
const init = join(tmpdir(), `${session}.js`)
writeFileSync(
  init,
  `window.__pageErrors=[];window.__sceneStatuses=[];const originalError=console.error;console.error=(...args)=>{window.__pageErrors.push(args.map(String).join(' '));originalError.apply(console,args)};addEventListener('error',e=>window.__pageErrors.push(e.message));addEventListener('unhandledrejection',e=>window.__pageErrors.push(String(e.reason)));document.addEventListener('liquid-glass:scene-status',e=>window.__sceneStatuses.push(e.detail),true);`
)
function browser(args, input) {
  const result = spawnSync('agent-browser', ['--session', session, '--json', ...args], {
    encoding: 'utf8',
    input,
    timeout: 45_000,
    maxBuffer: 2 * 1024 * 1024,
  })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(result.stderr || result.stdout)
  const response = JSON.parse(result.stdout)
  if (!response.success) throw new Error(JSON.stringify(response.error))
  return response.data
}
const evaluate = (script) => browser(['eval', '--stdin'], script).result
const settle = () =>
  evaluate(
    `(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));const allReady=()=>{const scenes=[...document.querySelectorAll('[data-liquid-glass-scene]')];return scenes.length>0&&scenes.every(s=>s.dataset.liquidGlassSceneReady==='true')};for(let i=0;i<240&&(!allReady()||[...document.querySelectorAll('video')].some(v=>v.readyState<2));i++)await new Promise(r=>setTimeout(r,50));return allReady()?'true':'false'})()`
  )
const open = (path) => {
  browser(['open', new URL(path, base).href])
  assert.equal(settle(), 'true', `Scene not ready: ${path}`)
}
const metrics = () =>
  evaluate(`(()=>{
 const rect=e=>{const r=e.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height}};
 const scenes=[...document.querySelectorAll('[data-liquid-glass-scene]')];const scene=scenes[0];const nav=document.querySelector('.navbar[role="navigation"]');
 const bottomRow=document.querySelector('.bottom-tab__bar .liquid-glass-tab-bar__row');
 const controls=document.querySelector('.glass-controls__header')?.parentElement;
 const style=nav?getComputedStyle(nav):null;
 return {route:location.pathname,width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth,
 scenes:scenes.length,canvases:document.querySelectorAll('canvas').length,
 sceneCanvases:document.querySelectorAll('.liquid-glass-scene__canvas').length,
 decorativeCanvases:document.querySelectorAll('.animated-background__snake, .canvas-showcase__backdrop').length,
 panes:document.querySelectorAll('.liquid-glass').length,managed:document.querySelectorAll('.liquid-glass--managed').length,
 standalone:document.querySelectorAll('.liquid-glass__webgl').length,ready:scenes.length>0&&scenes.every(el=>el.dataset.liquidGlassSceneReady==='true')?'true':'false',
 inputsInScene:scenes.reduce((total,el)=>total+el.querySelectorAll('input,select,textarea').length,0),
 nav:rect(nav),navVisible:Boolean(style&&style.display!=='none'&&nav.getClientRects().length>0),
 navOverflow:nav.scrollWidth-nav.clientWidth,active:[...nav.querySelectorAll('[aria-current="page"]')].map(a=>a.getAttribute('href')),
 bottomBar:bottomRow?.getClientRects().length?rect(bottomRow):null,
 bottomBarVisible:Boolean(bottomRow&&bottomRow.getClientRects().length>0&&bottomRow.getBoundingClientRect().width>0),
 selectedBottomTab:document.querySelector('.bottom-tab__bar [role="tab"][aria-selected="true"]')?.getAttribute('data-segment-value')??null,
 controls:controls?.getClientRects().length?rect(controls):null,
 videos:[...document.querySelectorAll('video')].map(v=>({ready:v.readyState,paused:v.paused})),
 nativeViewports:document.querySelectorAll('[data-native-scroll-viewport]').length,
 nativeInsideScene:scenes.reduce((total,el)=>total+el.querySelectorAll('.scroll-edge__blur-layer').length,0),
 errors:window.__pageErrors};})()`)
function checkLayout(data, route) {
  assert.equal(data.ready, 'true', JSON.stringify(data))
  assert.equal(data.scenes, 1, 'One scene per page')
  assert.equal(data.sceneCanvases, 1, 'One managed scene canvas')
  assert.equal(
    data.canvases,
    1 + data.decorativeCanvases,
    'No video mirror or per-pane canvases'
  )
  assert.equal(data.standalone, 0, 'No legacy per-pane renderer')
  assert.ok(data.panes > 0 && data.panes === data.managed, 'Every glass pane is managed')
  assert.equal(data.inputsInScene, 0, 'Native controls remain outside the scene')
  assert.ok(data.scrollWidth <= data.width + 1, `Horizontal overflow: ${JSON.stringify(data)}`)
  const expectedTab = route === '/components' ? 'components' : 'showcase'
  if (data.width <= 700) {
    assert.equal(data.navVisible, false, 'Top navbar hides on compact viewports')
    assert.equal(data.bottomBarVisible, true, 'Bottom tab bar is visible on compact viewports')
    assert.ok(
      data.bottomBar.left >= 0 &&
        data.bottomBar.right <= data.width + 1 &&
        data.bottomBar.top >= 0 &&
        data.bottomBar.bottom <= data.height,
      `Bottom tab bar fits the viewport: ${JSON.stringify(data.bottomBar)}`
    )
    assert.equal(
      data.selectedBottomTab,
      expectedTab,
      'Bottom tab selection matches the current route'
    )
  } else {
    assert.equal(data.navVisible, true, 'Top navbar is visible on wide viewports')
    assert.ok(
      data.nav.left >= 15 && data.nav.right <= data.width - 15 && data.nav.top >= 15,
      'Navbar retains its outer gap'
    )
    assert.ok(data.navOverflow <= 1, `Navbar content overflow: ${JSON.stringify(data)}`)
    if (route === '/') assert.ok(data.active.includes('/'), 'Showcase link is current on /')
    else assert.ok(data.active.every((href) => href === '/'), 'No unrelated active link')
  }
  if (data.controls) {
    assert.ok(
      data.controls.left >= -1 && data.controls.right <= data.width + 1,
      'Controls fit horizontally'
    )
    const navBottom = data.navVisible ? data.nav.bottom : 0
    assert.ok(
      data.controls.top >= navBottom + 15 && data.controls.bottom <= data.height + 1,
      'Controls remain below navigation and inside viewport'
    )
    if (data.bottomBarVisible) {
      assert.ok(
        data.controls.bottom <= data.bottomBar.top + 1,
        'Controls clear the bottom tab bar'
      )
    }
  }
  assert.equal(
    data.videos.length,
    route === '/' ? 0 : 1,
    'Exactly one video source on video routes'
  )
  assert.ok(
    data.videos.every((v) => v.ready >= 2),
    'Video has a decodable frame'
  )
  assert.equal(data.nativeViewports, 0, 'No native scroll viewport portals remain')
  assert.equal(data.nativeInsideScene, 0, 'ScrollEdge masks never enter the scene compiler')
  assert.deepEqual(data.errors, [], 'No page errors')
}

let opened = false
try {
  browser(['--init-script', init, 'open', 'about:blank'])
  opened = true
  const rows = []
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [420, 844],
    [421, 844],
    [430, 932],
    [768, 1024],
    [1024, 768],
    [1440, 900],
    [844, 390],
    [568, 320],
    [1024, 320],
  ]) {
    browser(['set', 'viewport', String(width), String(height)])
    for (const route of ['/']) {
      open(route)
      const data = metrics()
      checkLayout(data, route)
      rows.push({ route, width, height, panes: data.panes, ready: true, overflow: false })
    }
  }
  console.log(`PASS responsive layout: ${rows.length} route/viewport combinations`)

  browser(['set', 'viewport', '390', '844'])
  open('/')
  const waitForPath = async (path) => {
    for (let i = 0; i < 100 && evaluate(`location.pathname`) !== path; i++) {
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
  }
  evaluate(
    `(()=>{window.__persistentBar=document.querySelector('.bottom-tab__bar');window.__persistentNavbar=document.querySelector('.navbar:not(.navbar--preview)');window.__persistentScene=document.querySelector('[data-liquid-glass-scene]')})()`
  )
  evaluate(
    `(()=>{window.__readyDrops=0;window.__sceneFrames=0;const scene=document.querySelector('[data-liquid-glass-scene]');new MutationObserver(()=>{if(scene.getAttribute('data-liquid-glass-scene-ready')!=='true')window.__readyDrops++}).observe(scene,{attributes:true,attributeFilter:['data-liquid-glass-scene-ready','data-liquid-glass-scene-pending']});document.addEventListener('liquid-glass:scene-frame',()=>window.__sceneFrames++,true)})()`
  )
  evaluate(
    `document.querySelector('.bottom-tab__bar [role="tab"][data-segment-value="components"]').click()`
  )
  await waitForPath('/components')
  settle()
  assert.equal(
    evaluate(
      `document.querySelector('.bottom-tab__bar [role="tab"][aria-selected="true"]')?.getAttribute('data-segment-value')`
    ),
    'components',
    'Bottom tab selection responds to click'
  )
  assert.equal(
    evaluate(`window.__readyDrops`),
    0,
    'Shared scene never drops ready during route change'
  )
  assert.ok(
    evaluate(`window.__sceneFrames`) > 0,
    'Shared scene renders a new frame for the new route'
  )
  assert.equal(
    evaluate(`window.__persistentBar === document.querySelector('.bottom-tab__bar')`),
    true,
    'Bottom tab bar persists across route changes'
  )
  assert.equal(
    evaluate(
      `window.__persistentNavbar === document.querySelector('.navbar:not(.navbar--preview)')`
    ),
    true,
    'Navbar persists across route changes'
  )
  assert.equal(
    evaluate(`window.__persistentScene === document.querySelector('[data-liquid-glass-scene]')`),
    true,
    'Shared scene persists across route changes'
  )
  evaluate(
    `document.querySelector('.bottom-tab__bar [role="tab"][data-segment-value="showcase"]').click()`
  )
  await waitForPath('/')
  settle()
  assert.equal(
    evaluate(
      `document.querySelector('.bottom-tab__bar [role="tab"][aria-selected="true"]')?.getAttribute('data-segment-value')`
    ),
    'showcase'
  )
  assert.equal(
    evaluate(`window.__persistentBar === document.querySelector('.bottom-tab__bar')`),
    true,
    'Bottom tab bar survives returning to Showcase'
  )
  assert.equal(
    evaluate(`window.__readyDrops`),
    0,
    'Shared scene stays ready while returning to Showcase'
  )

  console.log('PASS interactions: bottom tabs and shared scene persistence')
  console.log(JSON.stringify(rows))
} catch (error) {
  try {
    console.error(
      JSON.stringify({
        url: browser(['get', 'url']),
        state: evaluate(`({statuses:window.__sceneStatuses,errors:window.__pageErrors})`),
      })
    )
  } catch {}
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
} finally {
  if (opened)
    try {
      browser(['close'])
    } catch {}
  unlinkSync(init)
}
