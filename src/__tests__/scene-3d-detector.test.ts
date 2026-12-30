import { describe, expect, it } from 'vitest'
import { detectScene3DCandidate, type Scene3DStyleInput } from '../scene/scene-3d-detector'
import { planTransform3D, type Transform3DStyleInput } from '../scene/transform3d'

interface PositiveCase {
  name: string
  style: Scene3DStyleInput
  reason: string
}

interface NegativeCase {
  name: string
  style: Scene3DStyleInput | null | undefined
}

interface ParityCase {
  name: string
  style: Transform3DStyleInput
}

const localBounds = { x: 0, y: 0, width: 200, height: 100 }
const originZero = { transformOrigin: '0px 0px' }

describe('detectScene3DCandidate empty and none styles', () => {
  const cases: NegativeCase[] = [
    { name: 'null style', style: null },
    { name: 'undefined style', style: undefined },
    { name: 'empty style object', style: {} },
    {
      name: 'all fields empty',
      style: {
        transform: '',
        translate: '',
        rotate: '',
        scale: '',
        transformOrigin: '',
        transformStyle: '',
      },
    },
    {
      name: 'all fields whitespace only',
      style: {
        transform: '   ',
        translate: '\t',
        rotate: '\n',
        scale: '  \t  ',
        transformOrigin: '   ',
        transformStyle: '   ',
      },
    },
    {
      name: 'all fields none',
      style: {
        transform: 'none',
        translate: 'none',
        rotate: 'none',
        scale: 'none',
        transformOrigin: '50% 50%',
        transformStyle: 'flat',
      },
    },
    { name: 'transform none uppercase', style: { transform: 'NONE' } },
    { name: 'transform none padded', style: { transform: '  none  ' } },
    { name: 'translate none', style: { translate: 'none' } },
    { name: 'rotate none', style: { rotate: 'NONE' } },
    { name: 'scale none padded', style: { scale: '  None  ' } },
    { name: 'transform-origin none alone', style: { transformOrigin: 'none' } },
    { name: 'transform-style flat', style: { transformStyle: 'flat' } },
    { name: 'transform-style FLAT padded', style: { transformStyle: '  FLAT  ' } },
  ]

  for (const testCase of cases) {
    it(`returns no candidate for ${testCase.name}`, () => {
      expect(detectScene3DCandidate(testCase.style)).toEqual({ candidate: false })
    })
  }
})

describe('detectScene3DCandidate preserve-3d', () => {
  const cases: PositiveCase[] = [
    { name: 'preserve-3d', style: { transformStyle: 'preserve-3d' }, reason: 'preserve-3d' },
    {
      name: 'preserve-3d uppercase',
      style: { transformStyle: 'PRESERVE-3D' },
      reason: 'preserve-3d',
    },
    {
      name: 'preserve-3d mixed case padded',
      style: { transformStyle: '  Preserve-3d  ' },
      reason: 'preserve-3d',
    },
  ]

  for (const testCase of cases) {
    it(`flags ${testCase.name}`, () => {
      expect(detectScene3DCandidate(testCase.style)).toEqual({
        candidate: true,
        reason: testCase.reason,
      })
    })
  }
})

describe('detectScene3DCandidate transform functions', () => {
  const positiveCases: PositiveCase[] = [
    {
      name: 'flat matrix3d identity',
      style: { transform: 'matrix3d(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)' },
      reason: 'transform-function',
    },
    {
      name: 'flat matrix3d 2d translation',
      style: { transform: 'matrix3d(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 6, 0, 1)' },
      reason: 'transform-function',
    },
    {
      name: 'matrix3d computed rotateY',
      style: { transform: 'matrix3d(0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1)' },
      reason: 'transform-function',
    },
    {
      name: 'matrix3d uppercase',
      style: { transform: 'MATRIX3D(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)' },
      reason: 'transform-function',
    },
    { name: 'translateZ', style: { transform: 'translateZ(10px)' }, reason: 'transform-function' },
    {
      name: 'translateZ zero',
      style: { transform: 'translateZ(0px)' },
      reason: 'transform-function',
    },
    {
      name: 'translateZ uppercase',
      style: { transform: 'TRANSLATEZ(10px)' },
      reason: 'transform-function',
    },
    {
      name: 'translate3d',
      style: { transform: 'translate3d(1px, 2px, 3px)' },
      reason: 'transform-function',
    },
    {
      name: 'translate3d all zero',
      style: { transform: 'translate3d(0, 0, 0)' },
      reason: 'transform-function',
    },
    { name: 'scaleZ', style: { transform: 'scaleZ(2)' }, reason: 'transform-function' },
    { name: 'scaleZ one', style: { transform: 'scaleZ(1)' }, reason: 'transform-function' },
    {
      name: 'scale3d',
      style: { transform: 'scale3d(2, 3, 4)' },
      reason: 'transform-function',
    },
    {
      name: 'scale3d all one',
      style: { transform: 'scale3d(1, 1, 1)' },
      reason: 'transform-function',
    },
    { name: 'rotateX', style: { transform: 'rotateX(45deg)' }, reason: 'transform-function' },
    {
      name: 'rotateX zero angle',
      style: { transform: 'rotateX(0deg)' },
      reason: 'transform-function',
    },
    { name: 'rotateY', style: { transform: 'rotateY(-45deg)' }, reason: 'transform-function' },
    {
      name: 'rotateX mixed case',
      style: { transform: 'RoTaTeX(45deg)' },
      reason: 'transform-function',
    },
    {
      name: 'rotate3d pure z axis',
      style: { transform: 'rotate3d(0, 0, 1, 45deg)' },
      reason: 'transform-function',
    },
    {
      name: 'rotate3d x axis',
      style: { transform: 'rotate3d(1, 0, 0, 45deg)' },
      reason: 'transform-function',
    },
    {
      name: 'perspective function',
      style: { transform: 'perspective(500px)' },
      reason: 'transform-function',
    },
    {
      name: '3d function after 2d functions',
      style: { transform: 'translateX(10px) rotateX(45deg) scale(2)' },
      reason: 'transform-function',
    },
    {
      name: 'perspective after 2d functions',
      style: { transform: 'rotate(45deg) perspective(500px)' },
      reason: 'transform-function',
    },
    {
      name: '3d functions separated by tabs and newlines',
      style: { transform: 'translateX(10px)\n\trotateY(20deg)' },
      reason: 'transform-function',
    },
    {
      name: '3d function padded with whitespace',
      style: { transform: '  translateZ(10px)  ' },
      reason: 'transform-function',
    },
    {
      name: 'adjacent functions without space',
      style: { transform: 'translateX(10px)rotateY(20deg)' },
      reason: 'transform-function',
    },
  ]

  for (const testCase of positiveCases) {
    it(`flags ${testCase.name}`, () => {
      expect(detectScene3DCandidate(testCase.style)).toEqual({
        candidate: true,
        reason: testCase.reason,
      })
    })
  }

  const negativeCases: NegativeCase[] = [
    {
      name: 'matrix',
      style: { transform: 'matrix(1, 0, 0, 1, 10, 20)' },
    },
    { name: 'translate', style: { transform: 'translate(10px, 20px)' } },
    { name: 'translate single value', style: { transform: 'translate(10px)' } },
    { name: 'translateX', style: { transform: 'translateX(10px)' } },
    { name: 'translateY', style: { transform: 'translateY(20px)' } },
    { name: 'scale', style: { transform: 'scale(2, 3)' } },
    { name: 'scale single value', style: { transform: 'scale(2)' } },
    { name: 'scaleX', style: { transform: 'scaleX(2)' } },
    { name: 'scaleY', style: { transform: 'scaleY(3)' } },
    { name: 'rotate', style: { transform: 'rotate(45deg)' } },
    { name: 'rotateZ', style: { transform: 'rotateZ(45deg)' } },
    { name: 'skew', style: { transform: 'skew(10deg, 20deg)' } },
    { name: 'skewX', style: { transform: 'skewX(10deg)' } },
    { name: 'skewY', style: { transform: 'skewY(10deg)' } },
    {
      name: 'combined 2d functions',
      style: {
        transform:
          'translate(10px, 20px) rotate(45deg) scale(2) skewX(10deg) matrix(1, 0, 0, 1, 0, 0)',
      },
    },
    {
      name: '2d functions uppercase',
      style: { transform: 'TRANSLATEX(10PX) ROTATE(45DEG) SCALE(2)' },
    },
  ]

  for (const testCase of negativeCases) {
    it(`does not flag ${testCase.name}`, () => {
      expect(detectScene3DCandidate(testCase.style)).toEqual({ candidate: false })
    })
  }

  const malformedCases: PositiveCase[] = [
    {
      name: 'malformed transform syntax treats bare text as candidate',
      style: { transform: 'not-a-transform' },
      reason: 'transform-function',
    },
    {
      name: 'malformed transform syntax treats unknown functions as candidate',
      style: { transform: 'unknownFunction(1)' },
      reason: 'transform-function',
    },
    {
      name: 'malformed transform syntax treats unclosed 3d functions as candidate',
      style: { transform: 'rotateX(45deg' },
      reason: 'transform-function',
    },
    {
      name: 'malformed transform syntax treats unclosed 2d functions as candidate',
      style: { transform: 'translateX(10px' },
      reason: 'transform-function',
    },
    {
      name: 'malformed transform syntax treats trailing garbage as candidate',
      style: { transform: 'rotate(45deg) garbage' },
      reason: 'transform-function',
    },
    {
      name: 'malformed transform syntax treats nested parentheses as candidate',
      style: { transform: 'translate(calc(10px))' },
      reason: 'transform-function',
    },
    {
      name: 'malformed transform syntax treats empty function arguments as candidate',
      style: { transform: 'translateX()' },
      reason: 'transform-function',
    },
  ]

  for (const testCase of malformedCases) {
    it(testCase.name, () => {
      expect(detectScene3DCandidate(testCase.style)).toEqual({
        candidate: true,
        reason: testCase.reason,
      })
    })
  }
})

describe('detectScene3DCandidate individual translate', () => {
  const positiveCases: PositiveCase[] = [
    {
      name: 'three lengths',
      style: { translate: '10px 20px 30px' },
      reason: 'individual-translate',
    },
    {
      name: 'three lengths with zero z',
      style: { translate: '10px 20px 0px' },
      reason: 'individual-translate',
    },
    {
      name: 'three unitless zeros',
      style: { translate: '0 0 0' },
      reason: 'individual-translate',
    },
    {
      name: 'percentages with px z',
      style: { translate: '50% 10% 5px' },
      reason: 'individual-translate',
    },
    {
      name: 'separated by tabs and newlines',
      style: { translate: '10px\t20px\n30px' },
      reason: 'individual-translate',
    },
    {
      name: 'padded with extra whitespace',
      style: { translate: '  10px   20px   30px  ' },
      reason: 'individual-translate',
    },
  ]

  for (const testCase of positiveCases) {
    it(`flags ${testCase.name}`, () => {
      expect(detectScene3DCandidate(testCase.style)).toEqual({
        candidate: true,
        reason: testCase.reason,
      })
    })
  }

  const negativeCases: NegativeCase[] = [
    { name: 'single length', style: { translate: '10px' } },
    { name: 'two lengths', style: { translate: '10px 20px' } },
    { name: 'two percentages', style: { translate: '50% 10%' } },
    { name: 'four lengths', style: { translate: '1px 2px 3px 4px' } },
    { name: 'none', style: { translate: 'none' } },
    { name: 'empty', style: { translate: '' } },
  ]

  for (const testCase of negativeCases) {
    it(`does not flag ${testCase.name}`, () => {
      expect(detectScene3DCandidate(testCase.style)).toEqual({ candidate: false })
    })
  }
})

describe('detectScene3DCandidate individual rotate', () => {
  const positiveCases: PositiveCase[] = [
    {
      name: 'x axis',
      style: { rotate: 'x 45deg' },
      reason: 'individual-rotate',
    },
    {
      name: 'y axis',
      style: { rotate: 'y 45deg' },
      reason: 'individual-rotate',
    },
    {
      name: 'x axis uppercase',
      style: { rotate: 'X 45deg' },
      reason: 'individual-rotate',
    },
    {
      name: 'y axis negative angle',
      style: { rotate: 'Y -90deg' },
      reason: 'individual-rotate',
    },
    {
      name: 'x axis zero angle',
      style: { rotate: 'x 0deg' },
      reason: 'individual-rotate',
    },
    {
      name: 'axis-angle x',
      style: { rotate: '1 0 0 45deg' },
      reason: 'individual-rotate',
    },
    {
      name: 'axis-angle y',
      style: { rotate: '0 1 0 45deg' },
      reason: 'individual-rotate',
    },
    {
      name: 'axis-angle x and y',
      style: { rotate: '1 1 0 45deg' },
      reason: 'individual-rotate',
    },
    {
      name: 'axis-angle negative x',
      style: { rotate: '-1 0 0 45deg' },
      reason: 'individual-rotate',
    },
    {
      name: 'axis-angle fractional x',
      style: { rotate: '0.5 0 0 45deg' },
      reason: 'individual-rotate',
    },
    {
      name: 'axis-angle negative y with z',
      style: { rotate: '0 -2 3 45deg' },
      reason: 'individual-rotate',
    },
    {
      name: 'axis-angle exponent x',
      style: { rotate: '1e2 0 0 45deg' },
      reason: 'individual-rotate',
    },
    {
      name: 'axis keyword separated by tabs',
      style: { rotate: 'x\t45deg' },
      reason: 'individual-rotate',
    },
  ]

  for (const testCase of positiveCases) {
    it(`flags ${testCase.name}`, () => {
      expect(detectScene3DCandidate(testCase.style)).toEqual({
        candidate: true,
        reason: testCase.reason,
      })
    })
  }

  const negativeCases: NegativeCase[] = [
    { name: 'single angle', style: { rotate: '45deg' } },
    { name: 'single zero angle', style: { rotate: '0deg' } },
    { name: 'single negative angle', style: { rotate: '-45deg' } },
    { name: 'z axis', style: { rotate: 'z 45deg' } },
    { name: 'z axis uppercase', style: { rotate: 'Z 45deg' } },
    { name: 'z axis zero angle', style: { rotate: 'z 0deg' } },
    { name: 'axis-angle pure z', style: { rotate: '0 0 1 45deg' } },
    { name: 'axis-angle negative pure z', style: { rotate: '0 0 -1 45deg' } },
    { name: 'axis-angle zero x and y formats', style: { rotate: '0.0 -0 1 45deg' } },
    { name: 'axis-angle all zero', style: { rotate: '0 0 0 45deg' } },
    { name: 'unknown axis keyword', style: { rotate: 'w 45deg' } },
    { name: 'single axis keyword', style: { rotate: 'x' } },
    { name: 'three tokens', style: { rotate: '1 0 45deg' } },
    { name: 'none', style: { rotate: 'none' } },
    { name: 'empty', style: { rotate: '' } },
  ]

  for (const testCase of negativeCases) {
    it(`does not flag ${testCase.name}`, () => {
      expect(detectScene3DCandidate(testCase.style)).toEqual({ candidate: false })
    })
  }
})

describe('detectScene3DCandidate individual scale', () => {
  const positiveCases: PositiveCase[] = [
    {
      name: 'three numbers',
      style: { scale: '1 2 3' },
      reason: 'individual-scale',
    },
    {
      name: 'three numbers including z scale',
      style: { scale: '2 3 4' },
      reason: 'individual-scale',
    },
    {
      name: 'three ones',
      style: { scale: '1 1 1' },
      reason: 'individual-scale',
    },
    {
      name: 'three percentages',
      style: { scale: '50% 60% 70%' },
      reason: 'individual-scale',
    },
    {
      name: 'separated by tabs and newlines',
      style: { scale: '1\t2\n3' },
      reason: 'individual-scale',
    },
    {
      name: 'single number other than one scales z in the parser',
      style: { scale: '2' },
      reason: 'individual-scale',
    },
    {
      name: 'single percentage other than 100 scales z in the parser',
      style: { scale: '50%' },
      reason: 'individual-scale',
    },
    {
      name: 'single fractional number',
      style: { scale: '0.5' },
      reason: 'individual-scale',
    },
    {
      name: 'single malformed value is conservative',
      style: { scale: 'big' },
      reason: 'individual-scale',
    },
  ]

  for (const testCase of positiveCases) {
    it(`flags ${testCase.name}`, () => {
      expect(detectScene3DCandidate(testCase.style)).toEqual({
        candidate: true,
        reason: testCase.reason,
      })
    })
  }

  const negativeCases: NegativeCase[] = [
    { name: 'single one', style: { scale: '1' } },
    { name: 'single decimal one', style: { scale: '1.0' } },
    { name: 'single exponent one', style: { scale: '1e0' } },
    { name: 'single 100 percent', style: { scale: '100%' } },
    { name: 'two numbers', style: { scale: '2 3' } },
    { name: 'two percentages', style: { scale: '50% 60%' } },
    { name: 'four numbers', style: { scale: '1 2 3 4' } },
    { name: 'none', style: { scale: 'none' } },
    { name: 'empty', style: { scale: '' } },
  ]

  for (const testCase of negativeCases) {
    it(`does not flag ${testCase.name}`, () => {
      expect(detectScene3DCandidate(testCase.style)).toEqual({ candidate: false })
    })
  }
})

describe('detectScene3DCandidate transform-origin', () => {
  const positiveCases: PositiveCase[] = [
    {
      name: 'third token px',
      style: { transformOrigin: '50% 50% 10px' },
      reason: 'transform-origin-z',
    },
    {
      name: 'third token negative px',
      style: { transformOrigin: '0px 0px -2px' },
      reason: 'transform-origin-z',
    },
    {
      name: 'third token after lengths',
      style: { transformOrigin: '10px 20px 30px' },
      reason: 'transform-origin-z',
    },
    {
      name: 'third token after keywords',
      style: { transformOrigin: 'center center 1px' },
      reason: 'transform-origin-z',
    },
    {
      name: 'third token fractional px',
      style: { transformOrigin: '50% 50% .5px' },
      reason: 'transform-origin-z',
    },
    {
      name: 'third token signed px',
      style: { transformOrigin: '50% 50% +3px' },
      reason: 'transform-origin-z',
    },
    {
      name: 'third token exponent px',
      style: { transformOrigin: '50% 50% 1e2px' },
      reason: 'transform-origin-z',
    },
    {
      name: 'third token nonzero percentage is conservative',
      style: { transformOrigin: '50% 50% 50%' },
      reason: 'transform-origin-z',
    },
    {
      name: 'third token separated by tabs',
      style: { transformOrigin: '50% 50%\t10px' },
      reason: 'transform-origin-z',
    },
    {
      name: 'malformed third token is conservative',
      style: { transformOrigin: '50% 50% abc' },
      reason: 'transform-origin-z',
    },
  ]

  for (const testCase of positiveCases) {
    it(`flags ${testCase.name}`, () => {
      expect(detectScene3DCandidate(testCase.style)).toEqual({
        candidate: true,
        reason: testCase.reason,
      })
    })
  }

  const negativeCases: NegativeCase[] = [
    { name: 'default two-token percentage origin', style: { transformOrigin: '50% 50%' } },
    { name: 'two-token length origin', style: { transformOrigin: '10px 20px' } },
    { name: 'single percentage origin', style: { transformOrigin: '50%' } },
    { name: 'single keyword origin', style: { transformOrigin: 'center' } },
    { name: 'keyword pair origin', style: { transformOrigin: 'left top' } },
    { name: 'third token unitless zero', style: { transformOrigin: '50% 50% 0' } },
    { name: 'third token zero px', style: { transformOrigin: '50% 50% 0px' } },
    { name: 'third token negative zero px', style: { transformOrigin: '50% 50% -0px' } },
    { name: 'third token decimal zero px', style: { transformOrigin: '50% 50% 0.0px' } },
    { name: 'third token negative decimal zero px', style: { transformOrigin: '50% 50% -0.0px' } },
    { name: 'third token zero percentage', style: { transformOrigin: '50% 50% 0%' } },
    { name: 'third token fractional zero px', style: { transformOrigin: '50% 50% .0px' } },
    { name: 'empty origin', style: { transformOrigin: '' } },
  ]

  for (const testCase of negativeCases) {
    it(`does not flag ${testCase.name}`, () => {
      expect(detectScene3DCandidate(testCase.style)).toEqual({ candidate: false })
    })
  }
})

describe('detectScene3DCandidate reason priority', () => {
  it('reports preserve-3d before other signals', () => {
    expect(
      detectScene3DCandidate({
        transformStyle: 'preserve-3d',
        transform: 'rotateX(45deg)',
        translate: '1px 2px 3px',
      })
    ).toEqual({ candidate: true, reason: 'preserve-3d' })
  })

  it('reports transform-function before individual signals', () => {
    expect(
      detectScene3DCandidate({
        transform: 'translateZ(10px)',
        translate: '1px 2px 3px',
        rotate: 'x 45deg',
        scale: '1 2 3',
        transformOrigin: '50% 50% 10px',
      })
    ).toEqual({ candidate: true, reason: 'transform-function' })
  })

  it('reports individual-translate before later individual signals', () => {
    expect(
      detectScene3DCandidate({
        translate: '1px 2px 3px',
        rotate: 'x 45deg',
        scale: '1 2 3',
        transformOrigin: '50% 50% 10px',
      })
    ).toEqual({ candidate: true, reason: 'individual-translate' })
  })

  it('reports individual-rotate before scale and origin signals', () => {
    expect(
      detectScene3DCandidate({
        rotate: 'x 45deg',
        scale: '1 2 3',
        transformOrigin: '50% 50% 10px',
      })
    ).toEqual({ candidate: true, reason: 'individual-rotate' })
  })

  it('reports individual-scale before origin signal', () => {
    expect(detectScene3DCandidate({ scale: '1 2 3', transformOrigin: '50% 50% 10px' })).toEqual({
      candidate: true,
      reason: 'individual-scale',
    })
  })
})

describe('detectScene3DCandidate parity with planTransform3D', () => {
  const uses3dStyles: ParityCase[] = [
    {
      name: 'matrix3d computed rotateY',
      style: {
        transform: 'matrix3d(0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1)',
        ...originZero,
      },
    },
    {
      name: 'matrix3d z translation',
      style: {
        transform: 'matrix3d(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 10, 1)',
        ...originZero,
      },
    },
    { name: 'translateZ', style: { transform: 'translateZ(30px)', ...originZero } },
    { name: 'translateZ zero', style: { transform: 'translateZ(0px)', ...originZero } },
    {
      name: 'translate3d',
      style: { transform: 'translate3d(1px, 2px, 3px)', ...originZero },
    },
    {
      name: 'translate3d zero',
      style: { transform: 'translate3d(0, 0, 0)', ...originZero },
    },
    { name: 'scaleZ', style: { transform: 'scaleZ(4)', ...originZero } },
    { name: 'scale3d', style: { transform: 'scale3d(2, 3, 4)', ...originZero } },
    { name: 'scale3d identity scale', style: { transform: 'scale3d(1, 1, 1)', ...originZero } },
    { name: 'rotateX', style: { transform: 'rotateX(90deg)', ...originZero } },
    { name: 'rotateX zero', style: { transform: 'rotateX(0deg)', ...originZero } },
    { name: 'rotateY', style: { transform: 'rotateY(90deg)', ...originZero } },
    {
      name: 'rotate3d pure z',
      style: { transform: 'rotate3d(0, 0, 1, 90deg)', ...originZero },
    },
    {
      name: 'rotate3d x axis',
      style: { transform: 'rotate3d(1, 0, 0, 90deg)', ...originZero },
    },
    { name: 'perspective function', style: { transform: 'perspective(200px)', ...originZero } },
    {
      name: 'mixed 2d and 3d functions',
      style: { transform: 'translateX(10px) rotateY(45deg)', ...originZero },
    },
    { name: 'individual translate with z', style: { translate: '10px 20px 30px', ...originZero } },
    {
      name: 'individual translate zero z form',
      style: { translate: '0px 0px 0px', ...originZero },
    },
    { name: 'individual rotate x', style: { rotate: 'x 45deg', ...originZero } },
    { name: 'individual rotate y', style: { rotate: 'y 45deg', ...originZero } },
    { name: 'individual rotate x zero angle', style: { rotate: 'x 0deg', ...originZero } },
    { name: 'individual rotate axis-angle x', style: { rotate: '1 0 0 45deg', ...originZero } },
    { name: 'individual rotate axis-angle y', style: { rotate: '0 1 0 45deg', ...originZero } },
    {
      name: 'individual rotate axis-angle negative y',
      style: { rotate: '0 -1 0 45deg', ...originZero },
    },
    { name: 'individual scale with z', style: { scale: '2 3 4', ...originZero } },
    { name: 'individual scale identity z form', style: { scale: '1 1 1', ...originZero } },
    { name: 'individual scale single value', style: { scale: '2', ...originZero } },
    { name: 'individual scale single percentage', style: { scale: '50%', ...originZero } },
    { name: 'transform-origin z alone', style: { transformOrigin: '10px 20px 30px' } },
    {
      name: 'transform-origin z with 2d rotate',
      style: { transform: 'rotate(90deg)', transformOrigin: '50% 50% 20px' },
    },
    {
      name: 'combined individual scale z form',
      style: {
        translate: '10px 20px',
        scale: '1 1 2',
        transform: 'translateX(5px)',
        ...originZero,
      },
    },
  ]

  const nonUses3dStyles: ParityCase[] = [
    { name: 'empty style', style: {} },
    { name: 'transform none', style: { transform: 'none' } },
    {
      name: 'matrix 2d',
      style: { transform: 'matrix(0, 1, -1, 0, 10, 20)', ...originZero },
    },
    {
      name: 'combined 2d functions',
      style: {
        transform: 'translate(10px, 20px) rotate(90deg) scale(2, 3) skewX(10deg)',
        ...originZero,
      },
    },
    {
      name: 'all named 2d functions',
      style: {
        transform:
          'translateX(10px) translateY(20px) scaleX(2) scaleY(3) rotateZ(45deg) skewY(5deg)',
        ...originZero,
      },
    },
    { name: 'individual translate one value', style: { translate: '10px', ...originZero } },
    { name: 'individual translate two values', style: { translate: '10px 20px', ...originZero } },
    { name: 'individual rotate angle', style: { rotate: '90deg', ...originZero } },
    { name: 'individual rotate z axis', style: { rotate: 'z 90deg', ...originZero } },
    {
      name: 'individual rotate pure z axis-angle',
      style: { rotate: '0 0 1 90deg', ...originZero },
    },
    { name: 'individual scale one', style: { scale: '1', ...originZero } },
    { name: 'individual scale 100 percent', style: { scale: '100%', ...originZero } },
    { name: 'individual scale two values', style: { scale: '2 3', ...originZero } },
    { name: 'two-token origin', style: { transformOrigin: '50% 50%' } },
    { name: 'zero z origin', style: { transformOrigin: '50% 50% 0px' } },
    { name: 'keyword origin', style: { transformOrigin: 'left top' } },
    { name: 'flat transform-style', style: { transformStyle: 'flat' } },
    {
      name: 'individual none values',
      style: { translate: 'none', rotate: 'none', scale: 'none', transform: 'none' },
    },
  ]

  const falsePositiveStyles: ParityCase[] = [
    {
      name: 'flat matrix3d identity',
      style: {
        transform: 'matrix3d(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)',
        ...originZero,
      },
    },
    {
      name: 'flat matrix3d 2d translation',
      style: {
        transform: 'matrix3d(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 6, 0, 1)',
        ...originZero,
      },
    },
    { name: 'preserve-3d alone', style: { transformStyle: 'preserve-3d' } },
  ]

  const unsupportedStyles: ParityCase[] = [
    { name: 'unitless nonzero rotate angle', style: { transform: 'rotate(45)' } },
    { name: 'unknown transform function', style: { transform: 'unknownFunction(1)' } },
    { name: 'percentage translateZ', style: { transform: 'translateZ(50%)' } },
    { name: 'zero perspective function', style: { transform: 'perspective(0px)' } },
    { name: 'percentage individual translate z', style: { translate: '10px 20px 50%' } },
    { name: 'unknown individual rotate axis', style: { rotate: 'w 45deg' } },
    { name: 'zero individual rotate axis', style: { rotate: '0 0 0 45deg' } },
    { name: 'invalid individual scale', style: { scale: 'big' } },
    { name: 'percentage transform-origin z', style: { transformOrigin: '10px 20px 50%' } },
    { name: 'unsupported transform-style', style: { transformStyle: 'bogus' } },
  ]

  it('flags every ready uses3d fixture in the detector and the plan', () => {
    for (const testCase of uses3dStyles) {
      const plan = planTransform3D({ style: testCase.style, localBounds })
      expect(plan.status).toBe('ready')
      if (plan.status !== 'ready') throw new Error(`Expected ready plan for ${testCase.name}`)
      expect(plan.uses3d).toBe(true)
      expect(detectScene3DCandidate(testCase.style).candidate).toBe(true)
    }
  })

  it('keeps every ready non-3d fixture off both paths', () => {
    for (const testCase of nonUses3dStyles) {
      const plan = planTransform3D({ style: testCase.style, localBounds })
      expect(plan.status).toBe('ready')
      if (plan.status !== 'ready') throw new Error(`Expected ready plan for ${testCase.name}`)
      expect(plan.uses3d, testCase.name).toBe(false)
      expect(detectScene3DCandidate(testCase.style)).toEqual({ candidate: false })
    }
  })

  it('allows detector-only candidates for flat matrix3d and preserve-3d', () => {
    for (const testCase of falsePositiveStyles) {
      const plan = planTransform3D({ style: testCase.style, localBounds })
      expect(plan.status).toBe('ready')
      if (plan.status !== 'ready') throw new Error(`Expected ready plan for ${testCase.name}`)
      expect(plan.uses3d).toBe(false)
      expect(detectScene3DCandidate(testCase.style).candidate).toBe(true)
    }
  })

  it('never misses a ready uses3d style across all parity fixtures', () => {
    const allStyles = [
      ...uses3dStyles,
      ...nonUses3dStyles,
      ...falsePositiveStyles,
      ...unsupportedStyles,
    ]
    let readyUses3dCount = 0
    for (const testCase of allStyles) {
      const plan = planTransform3D({ style: testCase.style, localBounds })
      if (plan.status === 'ready' && plan.uses3d) {
        readyUses3dCount += 1
        expect(detectScene3DCandidate(testCase.style).candidate, testCase.name).toBe(true)
      }
    }
    expect(readyUses3dCount).toBe(uses3dStyles.length)
  })

  it('never misses a ready uses3d style in a cross-field sweep', () => {
    const transforms = [
      '',
      'none',
      'translateX(10px) rotate(45deg)',
      'matrix(1, 0, 0, 1, 5, 6)',
      'matrix3d(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 6, 0, 1)',
      'translateZ(0px)',
      'scale(2)',
      'rotateX(0deg)',
      'skewX(10deg)',
      'perspective(500px)',
    ]
    const translates = ['', '10px', '10px 20px', '1px 2px 3px']
    const rotates = ['', '45deg', 'z 45deg', 'x 45deg', '0 0 1 45deg', '1 0 0 45deg']
    const scales = ['', '1', '2', '100%', '2 3', '1 2 3']
    const origins = ['', '50% 50%', '50% 50% 0px', '50% 50% 5px']
    const transformStyles = ['', 'flat', 'preserve-3d']
    let combinations = 0
    let readyUses3dCount = 0
    for (const transform of transforms) {
      for (const translate of translates) {
        for (const rotate of rotates) {
          for (const scale of scales) {
            for (const transformOrigin of origins) {
              for (const transformStyle of transformStyles) {
                combinations += 1
                const style: Transform3DStyleInput = {
                  transform,
                  translate,
                  rotate,
                  scale,
                  transformOrigin,
                  transformStyle,
                }
                const plan = planTransform3D({ style, localBounds })
                if (plan.status === 'ready' && plan.uses3d) {
                  readyUses3dCount += 1
                  expect(detectScene3DCandidate(style).candidate, JSON.stringify(style)).toBe(true)
                }
              }
            }
          }
        }
      }
    }
    const expectedCombinations =
      transforms.length *
      translates.length *
      rotates.length *
      scales.length *
      origins.length *
      transformStyles.length
    expect(combinations).toBe(expectedCombinations)
    expect(readyUses3dCount).toBeGreaterThan(0)
  })

  it('keeps unsupported parity fixtures unsupported in the plan', () => {
    for (const testCase of unsupportedStyles) {
      const plan = planTransform3D({ style: testCase.style, localBounds })
      expect(plan.status).toBe('unsupported')
    }
  })
})
