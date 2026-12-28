export type StandaloneEngine = 'svg-filter' | 'media-optics'

export interface StandaloneEngineEnvironment {
  userAgent: string
  supportsSvgBackdropUrl: boolean
  webkitTouchCallout: boolean
  webkitPointHook: boolean
}

/**
 * Firefox parses `backdrop-filter: url(#id)` but does not apply the referenced
 * SVG filter to the backdrop in current releases. Treat Gecko as media-optics
 * even when the CSSOM probe reports support.
 */
export function isFirefoxUserAgent(userAgent: string): boolean {
  return /(?:Firefox|FxiOS)\//i.test(userAgent)
}

export function isWebKitUserAgent(userAgent: string): boolean {
  return (
    /AppleWebKit/i.test(userAgent) && !/(Chrome|Chromium|Edg|OPR|jsdom)\//i.test(userAgent)
  )
}

export function detectStandaloneEngine(env: StandaloneEngineEnvironment): StandaloneEngine {
  if (isFirefoxUserAgent(env.userAgent)) return 'media-optics'
  if (env.webkitTouchCallout || env.webkitPointHook || isWebKitUserAgent(env.userAgent)) {
    return 'media-optics'
  }
  return env.supportsSvgBackdropUrl ? 'svg-filter' : 'media-optics'
}
