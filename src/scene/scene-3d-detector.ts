export interface Scene3DStyleInput {
  transform?: string | undefined
  translate?: string | undefined
  rotate?: string | undefined
  scale?: string | undefined
  transformOrigin?: string | undefined
  transformStyle?: string | undefined
}

export interface Scene3DDetectionResult {
  candidate: boolean
  reason?: string
}

const transform3dFunctions: ReadonlySet<string> = new Set([
  'matrix3d',
  'perspective',
  'rotate3d',
  'rotatex',
  'rotatey',
  'scale3d',
  'scalez',
  'translate3d',
  'translatez',
])

const transform2dFunctions: ReadonlySet<string> = new Set([
  'matrix',
  'rotate',
  'rotatez',
  'scale',
  'scalex',
  'scaley',
  'skew',
  'skewx',
  'skewy',
  'translate',
  'translatex',
  'translatey',
])

const numberToken = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i
const scaleToken = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)(%?)$/i
const numericPrefixToken = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/
const transformFunctionToken = /^([a-zA-Z][a-zA-Z0-9]*)\(([^()]*)\)/

function isEmptyOrNone(value: string | undefined): boolean {
  return !value || value.trim().toLowerCase() === 'none'
}

function whitespaceTokens(value: string): string[] {
  const trimmed = value.trim()
  return trimmed ? trimmed.split(/\s+/).filter(Boolean) : []
}

function parseNumberToken(token: string): number | null {
  const trimmed = token.trim()
  if (!numberToken.test(trimmed)) return null
  const value = Number(trimmed)
  return Number.isFinite(value) ? value : null
}

function hasTransformFunction3d(value: string | undefined): boolean {
  if (isEmptyOrNone(value)) return false
  let rest = (value ?? '').trim()
  while (rest) {
    const match = transformFunctionToken.exec(rest)
    const name = match?.[1]
    const args = match?.[2]
    const matched = match?.[0]
    if (!name || args === undefined || !matched || !args.trim()) return true
    const normalized = name.toLowerCase()
    if (transform3dFunctions.has(normalized)) return true
    if (!transform2dFunctions.has(normalized)) return true
    rest = rest.slice(matched.length).trimStart()
  }
  return false
}

function hasIndividualTranslate3d(value: string | undefined): boolean {
  if (isEmptyOrNone(value)) return false
  return whitespaceTokens(value ?? '').length === 3
}

function hasIndividualRotate3d(value: string | undefined): boolean {
  if (isEmptyOrNone(value)) return false
  const tokens = whitespaceTokens(value ?? '')
  if (tokens.length === 2) {
    const axis = (tokens[0] ?? '').toLowerCase()
    return axis === 'x' || axis === 'y'
  }
  if (tokens.length === 4) {
    const axisX = parseNumberToken(tokens[0] ?? '')
    const axisY = parseNumberToken(tokens[1] ?? '')
    if (axisX === null || axisY === null) return true
    return axisX !== 0 || axisY !== 0
  }
  return false
}

function hasIndividualScale3d(value: string | undefined): boolean {
  if (isEmptyOrNone(value)) return false
  const tokens = whitespaceTokens(value ?? '')
  if (tokens.length === 3) return true
  if (tokens.length !== 1) return false
  const match = scaleToken.exec((tokens[0] ?? '').trim())
  const amount = match?.[1] ? Number(match[1]) : Number.NaN
  if (!Number.isFinite(amount)) return true
  const scale = match?.[2] ? amount / 100 : amount
  return scale !== 1
}

function hasTransformOriginZ(value: string | undefined): boolean {
  if (!value || !value.trim()) return false
  const tokens = whitespaceTokens(value)
  if (tokens.length < 3) return false
  const match = numericPrefixToken.exec(tokens[2] ?? '')
  if (!match?.[0]) return true
  const amount = Number(match[0])
  return !Number.isFinite(amount) || amount !== 0
}

export function detectScene3DCandidate(
  style: Scene3DStyleInput | null | undefined
): Scene3DDetectionResult {
  if (!style) return { candidate: false }
  if (style.transformStyle?.trim().toLowerCase() === 'preserve-3d') {
    return { candidate: true, reason: 'preserve-3d' }
  }
  if (hasTransformFunction3d(style.transform)) {
    return { candidate: true, reason: 'transform-function' }
  }
  if (hasIndividualTranslate3d(style.translate)) {
    return { candidate: true, reason: 'individual-translate' }
  }
  if (hasIndividualRotate3d(style.rotate)) {
    return { candidate: true, reason: 'individual-rotate' }
  }
  if (hasIndividualScale3d(style.scale)) {
    return { candidate: true, reason: 'individual-scale' }
  }
  if (hasTransformOriginZ(style.transformOrigin)) {
    return { candidate: true, reason: 'transform-origin-z' }
  }
  return { candidate: false }
}
