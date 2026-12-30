import { applyPoint4Raw, isFiniteMat4, type Mat4, type Point2 } from './matrix4'
import type { SceneRect } from './types'

export type PlaneSlicingReason = 'invalid' | 'cyclic-order' | 'ambiguous-depth' | 'over-budget'

export interface PlaneSliceSource {
  matrix: Mat4
  localBounds: SceneRect
  /** Hidden backface planes do not cut or get cut by visible planes. */
  visible?: boolean
}

export interface PlaneSlicingInput {
  planes: readonly PlaneSliceSource[]
  maxPlanes?: number
  maxFragments?: number
  maxFragmentsPerPlane?: number
  maxVertices?: number
}

export interface SlicedPlaneFragment {
  planeIndex: number
  fragmentIndex: number
  polygon: readonly Point2[]
  localBounds: SceneRect
  depthKey: number
  unsliced: boolean
}

export interface PlaneSlicingReady {
  status: 'ready'
  fragments: readonly SlicedPlaneFragment[]
  /** Global fragment indices in far-to-near paint order. */
  order: readonly number[]
  slicedPlaneIndices: readonly number[]
  /** Plane indices whose texture is drawn through more than one fragment. */
  copiedPlanes: readonly number[]
}

export interface PlaneSlicingUnsupported {
  status: 'unsupported'
  reason: PlaneSlicingReason
  planeIndex?: number
  pair?: readonly [number, number]
}

export type PlaneSlicingResult = PlaneSlicingReady | PlaneSlicingUnsupported

export const DEFAULT_PLANE_SLICING_BUDGETS = {
  maxPlanes: 16,
  maxFragments: 64,
  maxFragmentsPerPlane: 16,
  maxVertices: 16,
} as const

const LENGTH_TOLERANCE = 1e-6
const PARALLEL_TOLERANCE = 1e-9
const DEGENERATE_TOLERANCE = 1e-12
const AREA_TOLERANCE = 1e-9
const POINT_TOLERANCE = 1e-7

type Vec4 = readonly [number, number, number, number]

interface PlaneFrame {
  matrix: Mat4
  bounds: SceneRect
  origin: Vec4
  u: Vec4
  v: Vec4
  normal: Vec4
  visible: boolean
}

function cleanZero(value: number): number {
  return value === 0 ? 0 : value
}

function dot4(a: Vec4, b: Vec4): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]
}

function cross4(a: Vec4, b: Vec4, c: Vec4): Vec4 | null {
  const r0 = a
  const r1 = b
  const r2 = c
  const result = new Array<number>(4)
  for (let column = 0; column < 4; column += 1) {
    const columns = [0, 1, 2, 3].filter((index) => index !== column)
    const [c0, c1, c2] = columns as [number, number, number]
    const determinant =
      (r0[c0] ?? 0) * ((r1[c1] ?? 0) * (r2[c2] ?? 0) - (r1[c2] ?? 0) * (r2[c1] ?? 0)) -
      (r0[c1] ?? 0) * ((r1[c0] ?? 0) * (r2[c2] ?? 0) - (r1[c2] ?? 0) * (r2[c0] ?? 0)) +
      (r0[c2] ?? 0) * ((r1[c0] ?? 0) * (r2[c1] ?? 0) - (r1[c1] ?? 0) * (r2[c0] ?? 0))
    result[column] = (column % 2 === 0 ? 1 : -1) * determinant
  }
  const normalized = result.map(cleanZero)
  if (!normalized.every(Number.isFinite)) return null
  return [normalized[0]!, normalized[1]!, normalized[2]!, normalized[3]!]
}

function column(matrix: Mat4, index: number): Vec4 {
  return [matrix[index] ?? 0, matrix[4 + index] ?? 0, matrix[8 + index] ?? 0, matrix[12 + index] ?? 0]
}

function validRect(rect: SceneRect | null | undefined): rect is SceneRect {
  return (
    !!rect &&
    [rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) &&
    rect.width > 0 &&
    rect.height > 0
  )
}

function makeFrame(source: PlaneSliceSource): PlaneFrame | null {
  if (!source || typeof source !== 'object') return null
  if (!isFiniteMat4(source.matrix) || !validRect(source.localBounds)) return null
  const origin = column(source.matrix, 3)
  const u = column(source.matrix, 0)
  const v = column(source.matrix, 1)
  const rawNormal = cross4(u, v, origin)
  if (!rawNormal) return null
  const length = Math.hypot(...rawNormal)
  if (!Number.isFinite(length) || length <= PARALLEL_TOLERANCE) return null
  const normal: Vec4 = [
    cleanZero(rawNormal[0] / length),
    cleanZero(rawNormal[1] / length),
    cleanZero(rawNormal[2] / length),
    cleanZero(rawNormal[3] / length),
  ]
  return {
    matrix: source.matrix,
    bounds: source.localBounds,
    origin,
    u,
    v,
    normal,
    visible: source.visible !== false,
  }
}

function pointOnPlane(frame: PlaneFrame, x: number, y: number): Vec4 {
  return [
    frame.origin[0] + x * frame.u[0] + y * frame.v[0],
    frame.origin[1] + x * frame.u[1] + y * frame.v[1],
    frame.origin[2] + x * frame.u[2] + y * frame.v[2],
    frame.origin[3] + x * frame.u[3] + y * frame.v[3],
  ]
}

function planeEquation(target: PlaneFrame, plane: PlaneFrame): { a: number; b: number; c: number } {
  return {
    a: dot4(plane.normal, target.u),
    b: dot4(plane.normal, target.v),
    c: dot4(plane.normal, target.origin),
  }
}

function frameScale(frame: PlaneFrame): number {
  const origin = Math.hypot(...frame.origin)
  const u = Math.hypot(...frame.u) * frame.bounds.width
  const v = Math.hypot(...frame.v) * frame.bounds.height
  return Math.max(1, origin, u, v)
}

function signedArea(polygon: readonly Point2[]): number {
  let area = 0
  for (let index = 0; index < polygon.length; index += 1) {
    const current = polygon[index]!
    const next = polygon[(index + 1) % polygon.length]!
    area += current.x * next.y - next.x * current.y
  }
  return area / 2
}

function cleanPolygon(points: readonly Point2[]): Point2[] {
  const deduped: Point2[] = []
  for (const point of points) {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return []
    const last = deduped[deduped.length - 1]
    if (last && Math.hypot(last.x - point.x, last.y - point.y) <= POINT_TOLERANCE) continue
    deduped.push({ x: cleanZero(point.x), y: cleanZero(point.y) })
  }
  if (
    deduped.length > 1 &&
    Math.hypot(
      deduped[0]!.x - deduped[deduped.length - 1]!.x,
      deduped[0]!.y - deduped[deduped.length - 1]!.y
    ) <= POINT_TOLERANCE
  )
    deduped.pop()
  let changed = true
  while (changed && deduped.length >= 3) {
    changed = false
    for (let index = 0; index < deduped.length; index += 1) {
      const previous = deduped[(index + deduped.length - 1) % deduped.length]!
      const current = deduped[index]!
      const next = deduped[(index + 1) % deduped.length]!
      const inX = current.x - previous.x
      const inY = current.y - previous.y
      const outX = next.x - current.x
      const outY = next.y - current.y
      const cross = inX * outY - inY * outX
      const scale = Math.max(1, Math.hypot(inX, inY) * Math.hypot(outX, outY))
      if (Math.abs(cross) <= POINT_TOLERANCE * scale && inX * outX + inY * outY >= 0) {
        deduped.splice(index, 1)
        changed = true
        break
      }
    }
  }
  return deduped
}

function clipHalfPlane(
  polygon: readonly Point2[],
  a: number,
  b: number,
  c: number,
  keepPositive: boolean,
  epsilon: number
): Point2[] {
  const output: Point2[] = []
  const value = (point: Point2) => a * point.x + b * point.y + c
  for (let index = 0; index < polygon.length; index += 1) {
    const current = polygon[index]!
    const previous = polygon[(index + polygon.length - 1) % polygon.length]!
    const currentValue = value(current)
    const previousValue = value(previous)
    const currentInside = keepPositive ? currentValue >= -epsilon : currentValue <= epsilon
    const previousInside = keepPositive ? previousValue >= -epsilon : previousValue <= epsilon
    if (currentInside) {
      if (!previousInside) {
        const denominator = previousValue - currentValue
        if (Math.abs(denominator) > DEGENERATE_TOLERANCE) {
          const t = previousValue / denominator
          if (Number.isFinite(t)) {
            output.push({
              x: cleanZero(previous.x + (current.x - previous.x) * t),
              y: cleanZero(previous.y + (current.y - previous.y) * t),
            })
          }
        }
      }
      output.push(current)
    } else if (previousInside) {
      const denominator = previousValue - currentValue
      if (Math.abs(denominator) > DEGENERATE_TOLERANCE) {
        const t = previousValue / denominator
        if (Number.isFinite(t)) {
          output.push({
            x: cleanZero(previous.x + (current.x - previous.x) * t),
            y: cleanZero(previous.y + (current.y - previous.y) * t),
          })
        }
      }
    }
  }
  return cleanPolygon(output)
}

function rectPolygon(bounds: SceneRect): Point2[] {
  return [
    { x: bounds.x, y: bounds.y },
    { x: bounds.x + bounds.width, y: bounds.y },
    { x: bounds.x + bounds.width, y: bounds.y + bounds.height },
    { x: bounds.x, y: bounds.y + bounds.height },
  ]
}

function rectsOverlap(a: SceneRect, b: SceneRect): boolean {
  const tolerance = POINT_TOLERANCE
  return (
    a.x < b.x + b.width - tolerance &&
    b.x < a.x + a.width - tolerance &&
    a.y < b.y + b.height - tolerance &&
    b.y < a.y + a.height - tolerance
  )
}

function depthAndBounds(
  frame: PlaneFrame,
  polygon: readonly Point2[]
): { depthKey: number; bounds: SceneRect } | null {
  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY
  for (const vertex of polygon) {
    const point = applyPoint4Raw(frame.matrix, vertex.x, vertex.y, 0)
    if (!point || !Number.isFinite(point.w) || point.w <= DEGENERATE_TOLERANCE) return null
    const x = point.x / point.w
    const y = point.y / point.w
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    maxX = Math.max(maxX, x)
    maxY = Math.max(maxY, y)
  }
  if (![minX, minY, maxX, maxY].every(Number.isFinite)) return null
  const cx = polygon.reduce((sum, point) => sum + point.x, 0) / polygon.length
  const cy = polygon.reduce((sum, point) => sum + point.y, 0) / polygon.length
  const center = applyPoint4Raw(frame.matrix, cx, cy, 0)
  if (!center || !Number.isFinite(center.w) || center.w <= DEGENERATE_TOLERANCE) return null
  const depthKey = center.z / center.w
  if (!Number.isFinite(depthKey)) return null
  return {
    depthKey,
    bounds: { x: minX, y: minY, width: maxX - minX, height: maxY - minY },
  }
}

function validBudget(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : fallback
}

export function slicePlanes(input: PlaneSlicingInput): PlaneSlicingResult {
  const invalid = (planeIndex?: number): PlaneSlicingUnsupported => ({
    status: 'unsupported',
    reason: 'invalid',
    ...(planeIndex === undefined ? {} : { planeIndex }),
  })
  try {
    if (!input || typeof input !== 'object' || !Array.isArray(input.planes)) return invalid()
    const maxPlanes = validBudget(input.maxPlanes, DEFAULT_PLANE_SLICING_BUDGETS.maxPlanes)
    const maxFragments = validBudget(input.maxFragments, DEFAULT_PLANE_SLICING_BUDGETS.maxFragments)
    const maxFragmentsPerPlane = validBudget(
      input.maxFragmentsPerPlane,
      DEFAULT_PLANE_SLICING_BUDGETS.maxFragmentsPerPlane
    )
    const maxVertices = validBudget(input.maxVertices, DEFAULT_PLANE_SLICING_BUDGETS.maxVertices)
    if (input.planes.length === 0) return invalid()
    if (input.planes.length > maxPlanes) return { status: 'unsupported', reason: 'over-budget' }

    const frames: PlaneFrame[] = []
    for (let index = 0; index < input.planes.length; index += 1) {
      const frame = makeFrame(input.planes[index] as PlaneSliceSource)
      if (!frame) return invalid(index)
      frames.push(frame)
    }

    const coplanarPairs = new Set<string>()
    for (let i = 0; i < frames.length; i += 1) {
      for (let j = i + 1; j < frames.length; j += 1) {
        const left = frames[i]!
        const right = frames[j]!
        if (!left.visible || !right.visible) continue
        const equationOnRight = planeEquation(right, left)
        const tolerance = LENGTH_TOLERANCE * frameScale(right)
        const values = rectPolygon(right.bounds).map(
          (point) => equationOnRight.a * point.x + equationOnRight.b * point.y + equationOnRight.c
        )
        if (values.every((value) => Math.abs(value) <= tolerance)) {
          coplanarPairs.add(`${i}:${j}`)
        }
      }
    }

    interface FragmentState {
      planeIndex: number
      fragmentIndex: number
      polygon: Point2[]
      depthKey: number
      bounds: SceneRect
      unsliced: boolean
    }
    const fragmentsByPlane: FragmentState[][] = []

    for (let planeIndex = 0; planeIndex < frames.length; planeIndex += 1) {
      const frame = frames[planeIndex]!
      let polygons: Point2[][] = [rectPolygon(frame.bounds)]
      if (frame.visible) {
        for (let otherIndex = 0; otherIndex < frames.length; otherIndex += 1) {
          if (otherIndex === planeIndex) continue
          if (coplanarPairs.has(`${Math.min(planeIndex, otherIndex)}:${Math.max(planeIndex, otherIndex)}`))
            continue
          const other = frames[otherIndex]!
          if (!other.visible) continue
          const equation = planeEquation(frame, other)
          const tolerance = LENGTH_TOLERANCE * frameScale(frame)
          const cornerValues = rectPolygon(frame.bounds).map(
            (point) => equation.a * point.x + equation.b * point.y + equation.c
          )
          const span = Math.max(...cornerValues) - Math.min(...cornerValues)
          if (span <= tolerance) continue
          const next: Point2[][] = []
          let split = false
          for (const polygon of polygons) {
            const values = polygon.map(
              (point) => equation.a * point.x + equation.b * point.y + equation.c
            )
            const maxAbs = Math.max(...values.map((value) => Math.abs(value)))
            if (maxAbs <= tolerance) {
              next.push(polygon)
              continue
            }
            const positive = clipHalfPlane(polygon, equation.a, equation.b, equation.c, true, POINT_TOLERANCE)
            const negative = clipHalfPlane(polygon, equation.a, equation.b, equation.c, false, POINT_TOLERANCE)
            const validPositive =
              positive.length >= 3 && Math.abs(signedArea(positive)) > AREA_TOLERANCE
                ? positive
                : null
            const validNegative =
              negative.length >= 3 && Math.abs(signedArea(negative)) > AREA_TOLERANCE
                ? negative
                : null
            if (validPositive && validNegative) {
              split = true
              const limit = Math.max(maxVertices, 1)
              if (validPositive.length > limit || validNegative.length > limit)
                return { status: 'unsupported', reason: 'over-budget', planeIndex }
              next.push(validPositive, validNegative)
            } else {
              next.push(polygon)
            }
          }
          if (split) polygons = next
          if (polygons.length > maxFragmentsPerPlane)
            return { status: 'unsupported', reason: 'over-budget', planeIndex }
        }
      }

      const states: FragmentState[] = []
      for (let fragmentIndex = 0; fragmentIndex < polygons.length; fragmentIndex += 1) {
        const polygon = polygons[fragmentIndex]!
        if (polygon.length > maxVertices)
          return { status: 'unsupported', reason: 'over-budget', planeIndex }
        const measured = depthAndBounds(frame, polygon)
        if (!measured) return invalid(planeIndex)
        states.push({
          planeIndex,
          fragmentIndex,
          polygon,
          depthKey: measured.depthKey,
          bounds: measured.bounds,
          unsliced: polygons.length === 1,
        })
      }
      fragmentsByPlane.push(states)
    }

    const allFragments: FragmentState[] = fragmentsByPlane.flat()
    if (allFragments.length > maxFragments) return { status: 'unsupported', reason: 'over-budget' }
    const totals = new Map<number, number>()
    for (const fragment of allFragments) {
      const count = (totals.get(fragment.planeIndex) ?? 0) + 1
      if (count > maxFragmentsPerPlane)
        return { status: 'unsupported', reason: 'over-budget', planeIndex: fragment.planeIndex }
      totals.set(fragment.planeIndex, count)
    }

    const edges: number[][] = allFragments.map(() => [])
    const indegree = new Array<number>(allFragments.length).fill(0)
    const addEdge = (from: number, to: number) => {
      if (from === to) return
      if (!edges[from]!.includes(to)) {
        edges[from]!.push(to)
        indegree[to] = (indegree[to] ?? 0) + 1
      }
    }
    const camera: Vec4 = [0, 0, 1, 0]
    for (let i = 0; i < allFragments.length; i += 1) {
      const a = allFragments[i]!
      const frameA = frames[a.planeIndex]!
      for (let j = i + 1; j < allFragments.length; j += 1) {
        const b = allFragments[j]!
        if (a.planeIndex === b.planeIndex) continue
        if (!rectsOverlap(a.bounds, b.bounds)) continue
        const low = Math.min(a.planeIndex, b.planeIndex)
        const high = Math.max(a.planeIndex, b.planeIndex)
        if (coplanarPairs.has(`${low}:${high}`)) continue
        const frameB = frames[b.planeIndex]!
        if (!frameA.visible || !frameB.visible) continue
        const cx = b.polygon.reduce((sum, point) => sum + point.x, 0) / b.polygon.length
        const cy = b.polygon.reduce((sum, point) => sum + point.y, 0) / b.polygon.length
        const point = pointOnPlane(frameB, cx, cy)
        const value = dot4(frameA.normal, point)
        const scale = LENGTH_TOLERANCE * frameScale(frameB)
        if (Math.abs(value) <= scale) {
          return {
            status: 'unsupported',
            reason: 'ambiguous-depth',
            pair: [Math.min(a.planeIndex, b.planeIndex), Math.max(a.planeIndex, b.planeIndex)],
          }
        }
        const cameraSide = dot4(frameA.normal, camera)
        if (Math.abs(cameraSide) <= PARALLEL_TOLERANCE) {
          return {
            status: 'unsupported',
            reason: 'ambiguous-depth',
            pair: [Math.min(a.planeIndex, b.planeIndex), Math.max(a.planeIndex, b.planeIndex)],
          }
        }
        const bInFrontOfA = value > 0 === cameraSide > 0
        if (bInFrontOfA) addEdge(i, j)
        else addEdge(j, i)
      }
    }

    const compare = (left: number, right: number): number => {
      const a = allFragments[left]!
      const b = allFragments[right]!
      if (a.depthKey !== b.depthKey) return a.depthKey - b.depthKey
      if (a.planeIndex !== b.planeIndex) return a.planeIndex - b.planeIndex
      return a.fragmentIndex - b.fragmentIndex
    }
    const remaining = new Set<number>(allFragments.map((_, index) => index))
    const order: number[] = []
    while (remaining.size > 0) {
      let candidate = -1
      for (const index of remaining) {
        if ((indegree[index] ?? 0) === 0 && (candidate === -1 || compare(index, candidate) < 0)) {
          candidate = index
        }
      }
      if (candidate === -1) return { status: 'unsupported', reason: 'cyclic-order' }
      remaining.delete(candidate)
      order.push(candidate)
      for (const next of edges[candidate] ?? []) {
        indegree[next] = (indegree[next] ?? 0) - 1
      }
    }

    const fragments: SlicedPlaneFragment[] = allFragments.map((fragment) => ({
      planeIndex: fragment.planeIndex,
      fragmentIndex: fragment.fragmentIndex,
      polygon: fragment.polygon.map((point) => ({ x: point.x, y: point.y })),
      localBounds: { ...frames[fragment.planeIndex]!.bounds },
      depthKey: fragment.depthKey,
      unsliced: fragment.unsliced,
    }))
    const slicedPlaneIndices = frames
      .map((_, planeIndex) => planeIndex)
      .filter((planeIndex) => (fragmentsByPlane[planeIndex]?.length ?? 0) > 1)
    return {
      status: 'ready',
      fragments,
      order,
      slicedPlaneIndices,
      copiedPlanes: slicedPlaneIndices,
    }
  } catch {
    return { status: 'unsupported', reason: 'invalid' }
  }
}
