import { describe, expect, it } from 'vitest'
import {
  detectStandaloneEngine,
  isFirefoxUserAgent,
  isWebKitUserAgent,
} from '../standalone-engine'

const base = {
  supportsSvgBackdropUrl: true,
  webkitTouchCallout: false,
  webkitPointHook: false,
}

describe('standalone engine detection', () => {
  it('uses the SVG URL filter on Chromium when the CSSOM probe accepts it', () => {
    expect(
      detectStandaloneEngine({
        ...base,
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36',
      })
    ).toBe('svg-filter')
  })

  it('falls back when Chromium rejects the URL backdrop syntax', () => {
    expect(
      detectStandaloneEngine({
        ...base,
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36',
        supportsSvgBackdropUrl: false,
      })
    ).toBe('media-optics')
  })

  it('uses media optics on Firefox even when CSSOM accepts the URL syntax', () => {
    const userAgent =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:147.0) Gecko/20100101 Firefox/147.0'
    expect(isFirefoxUserAgent(userAgent)).toBe(true)
    expect(
      detectStandaloneEngine({
        ...base,
        userAgent,
        supportsSvgBackdropUrl: true,
      })
    ).toBe('media-optics')
  })

  it('uses media optics on Android Firefox', () => {
    expect(
      detectStandaloneEngine({
        ...base,
        userAgent:
          'Mozilla/5.0 (Android 15; Mobile; rv:147.0) Gecko/147.0 Firefox/147.0',
      })
    ).toBe('media-optics')
  })

  it('uses media optics on Safari, iOS browsers and WebKit hooks', () => {
    const safari =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Safari/605.1.15'
    const iosChrome =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0.0.0 Mobile/15E148 Safari/604.1'
    const firefoxIos =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/147.0 Mobile/15E148 Safari/605.1.15'
    expect(isWebKitUserAgent(safari)).toBe(true)
    expect(detectStandaloneEngine({ ...base, userAgent: safari })).toBe('media-optics')
    expect(detectStandaloneEngine({ ...base, userAgent: iosChrome })).toBe('media-optics')
    expect(detectStandaloneEngine({ ...base, userAgent: firefoxIos })).toBe('media-optics')
    expect(
      detectStandaloneEngine({
        ...base,
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36',
        webkitTouchCallout: true,
      })
    ).toBe('media-optics')
    expect(
      detectStandaloneEngine({
        ...base,
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36',
        webkitPointHook: true,
      })
    ).toBe('media-optics')
  })
})
