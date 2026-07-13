import { useEffect, useRef } from 'react'
import { getMrnaRopeLift, MRNA_LIFT_DURATION } from '../utils/mrnaMotion.js'

const SEQ = ['A', 'C', 'T', 'G', 'A', 'T', 'C', 'G', 'T', 'A']
const DNA_COMP = { A: 'T', T: 'A', C: 'G', G: 'C' }
const MRNA_COMP = { A: 'A', T: 'U', C: 'C', G: 'G' }
const BASE_COLORS = {
  A: '#ff5567',
  T: '#3ea8ff',
  C: '#2fe39a',
  G: '#ffce4a',
  U: '#3ea8ff',
}
const RUNG_PER_LEVEL = 6
const PITCH = 60
const ENTRY_SPIN_PERIOD = 8000

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value))
}

function lerp(from, to, progress) {
  return from + (to - from) * progress
}

function smoothStep(value) {
  const t = clamp(value, 0, 1)
  return t * t * (3 - 2 * t)
}

function smootherStep(value) {
  const t = clamp(value, 0, 1)
  return t * t * t * (t * (t * 6 - 15) + 10)
}

function positiveModulo(value, size) {
  if (!size) return 0
  return ((value % size) + size) % size
}

function hexToRgba(hex, alpha) {
  const normalized = hex.replace('#', '')
  const value = Number.parseInt(normalized, 16)
  const red = (value >> 16) & 255
  const green = (value >> 8) & 255
  const blue = value & 255
  return `rgba(${red},${green},${blue},${clamp(alpha, 0, 1)})`
}

function rotateX(point, radians) {
  const cosine = Math.cos(radians)
  const sine = Math.sin(radians)
  return {
    x: point.x,
    y: point.y * cosine - point.z * sine,
    z: point.y * sine + point.z * cosine,
  }
}

function rotateY(point, radians) {
  const cosine = Math.cos(radians)
  const sine = Math.sin(radians)
  return {
    x: point.x * cosine + point.z * sine,
    y: point.y,
    z: -point.x * sine + point.z * cosine,
  }
}

function rotateZ(point, radians) {
  const cosine = Math.cos(radians)
  const sine = Math.sin(radians)
  return {
    x: point.x * cosine - point.y * sine,
    y: point.x * sine + point.y * cosine,
    z: point.z,
  }
}

export function getEntryTransform(viewport, mobile, entryK) {
  const aspect = viewport.w / Math.max(1, viewport.h)
  const tallDesktop = mobile ? 0 : smootherStep((1.15 - aspect) / 0.55)
  const portraitMobile = mobile ? smootherStep((0.92 - aspect) / 0.48) : 0
  const scaleBoost = 1 + 0.72 * tallDesktop + 0.14 * portraitMobile

  return {
    scaleX: (mobile ? 0.88 : 1.02) * entryK * scaleBoost,
    scaleY: (mobile ? 0.88 : 1.02) * entryK * scaleBoost,
    scaleZ: entryK * scaleBoost,
    translateX: viewport.w * (mobile ? -0.38 + 0.08 * portraitMobile : -0.25 - 0.06 * tallDesktop),
    translateY: viewport.h * (mobile ? 0.3 + 0.04 * portraitMobile : 0.26 + 0.21 * tallDesktop),
    rotateZ: 38 + (mobile ? 3.5 * portraitMobile : 8.5 * tallDesktop),
    rotateY: mobile ? -24 : -30,
    perspective: 1500 * entryK,
    originX: viewport.w * (0.2 + 0.05 * tallDesktop),
    originY: viewport.h * (0.3 + 0.07 * tallDesktop),
  }
}

function projectEntryPoint(point, scene) {
  const { entryTransform } = scene
  const rotateXRadians = 8 * Math.PI / 180
  const rotateYRadians = entryTransform.rotateY * Math.PI / 180
  const rotateZRadians = entryTransform.rotateZ * Math.PI / 180
  let transformed = rotateX(point, rotateXRadians)
  transformed = rotateY(transformed, rotateYRadians)
  transformed = rotateZ(transformed, rotateZRadians)

  const worldX = scene.viewport.w / 2 + entryTransform.translateX + transformed.x * entryTransform.scaleX
  const worldY = entryTransform.translateY + transformed.y * entryTransform.scaleY
  const worldZ = transformed.z * entryTransform.scaleZ
  const perspectiveScale = entryTransform.perspective / Math.max(120, entryTransform.perspective - worldZ)

  return {
    x: entryTransform.originX + (worldX - entryTransform.originX) * perspectiveScale,
    y: entryTransform.originY + (worldY - entryTransform.originY) * perspectiveScale,
    scale: ((entryTransform.scaleX + entryTransform.scaleY) / 2) * perspectiveScale,
  }
}

function projectSelectPoint(point, scene) {
  const scale = scene.mobile ? 1 : 1.04
  return {
    x: scene.cx + point.x * scale,
    y: scene.bandY + point.y * scale,
    scale,
  }
}

function projectPoint(point, scene) {
  if (scene.mode === 'entry') return projectEntryPoint(point, scene)
  if (scene.mode !== 'transition') return projectSelectPoint(point, scene)

  const entryPoint = projectEntryPoint(point, scene)
  const selectPoint = projectSelectPoint(point, scene)
  return {
    x: lerp(entryPoint.x, selectPoint.x, scene.transitionProgress),
    y: lerp(entryPoint.y, selectPoint.y, scene.transitionProgress),
    scale: lerp(entryPoint.scale, selectPoint.scale, scene.transitionProgress),
  }
}

function lineGradient(context, from, to, color, reverse = false) {
  const gradient = context.createLinearGradient(from.x, from.y, to.x, to.y)
  if (reverse) {
    gradient.addColorStop(0, hexToRgba(color, 0.46))
    gradient.addColorStop(1, color)
  } else {
    gradient.addColorStop(0, color)
    gradient.addColorStop(1, hexToRgba(color, 0.46))
  }
  return gradient
}

function baseShapePoints(letter, width, length) {
  const purine = letter === 'A' || letter === 'G'
  const round = letter === 'C' || letter === 'G'
  const depth = Math.min(0.46, width / 2 / Math.max(1, length))

  if (!round) {
    return purine
      ? [[-0.5, 0], [0.5, 0], [0.5, 1 - depth], [0, 1], [-0.5, 1 - depth]]
      : [[-0.5, 0], [0.5, 0], [0.5, 1], [0, 1 - depth], [-0.5, 1]]
  }

  const points = [[-0.5, 0], [0.5, 0]]
  for (let index = 0; index <= 10; index += 1) {
    const angle = Math.PI * index / 10
    const x = 0.5 * Math.cos(angle)
    const sine = Math.sin(angle)
    const y = purine ? 1 - depth + depth * sine : 1 - depth * sine
    points.push([x, y])
  }
  return points
}

function drawBasePrimitive(context, primitive, sceneAlpha) {
  const alpha = primitive.alpha * sceneAlpha
  if (alpha <= 0.004) return
  const dx = primitive.to.x - primitive.from.x
  const dy = primitive.to.y - primitive.from.y
  const length = Math.sqrt(dx * dx + dy * dy)
  if (length < 0.5) return
  const ux = dx / length
  const uy = dy / length
  const nx = -uy
  const ny = ux
  const points = baseShapePoints(primitive.letter, primitive.width, length)
  const mapPoint = ([normal, forward]) => ({
    x: primitive.from.x + ux * forward * length + nx * normal * primitive.width,
    y: primitive.from.y + uy * forward * length + ny * normal * primitive.width,
  })
  const mapped = points.map(mapPoint)
  const gradient = context.createLinearGradient(
    primitive.from.x,
    primitive.from.y,
    primitive.to.x,
    primitive.to.y
  )
  gradient.addColorStop(0, primitive.color)
  gradient.addColorStop(0.64, hexToRgba(primitive.color, 0.9))
  gradient.addColorStop(1, hexToRgba(primitive.color, 0.45))

  context.save()
  context.globalAlpha = alpha
  context.beginPath()
  context.moveTo(mapped[0].x, mapped[0].y)
  for (let index = 1; index < mapped.length; index += 1) {
    context.lineTo(mapped[index].x, mapped[index].y)
  }
  context.closePath()
  context.fillStyle = gradient
  context.shadowColor = primitive.glowColor || primitive.color
  context.shadowBlur = primitive.glow
  context.fill()
  context.shadowBlur = 0
  context.globalAlpha = alpha * 0.34
  context.lineWidth = Math.max(0.6, primitive.width * 0.08)
  context.strokeStyle = '#ffffff'
  context.stroke()
  context.restore()
}

function drawGlowingLine(context, primitive, sceneAlpha) {
  const alpha = primitive.alpha * sceneAlpha
  if (alpha <= 0.004) return

  context.save()
  context.globalAlpha = alpha
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.beginPath()
  context.moveTo(primitive.from.x, primitive.from.y)
  context.lineTo(primitive.to.x, primitive.to.y)
  context.lineWidth = primitive.width
  context.strokeStyle = primitive.gradient
    ? lineGradient(context, primitive.from, primitive.to, primitive.color, primitive.reverse)
    : primitive.color
  context.shadowColor = primitive.glowColor || primitive.color
  context.shadowBlur = primitive.glow
  context.stroke()

  if (primitive.highlight) {
    context.shadowBlur = 0
    context.globalAlpha = alpha * 0.72
    context.lineWidth = Math.max(0.75, primitive.width * 0.24)
    context.strokeStyle = '#ffffff'
    context.stroke()
  }
  context.restore()
}

function drawGlowingNode(context, primitive, sceneAlpha) {
  const alpha = primitive.alpha * sceneAlpha
  if (alpha <= 0.004) return

  context.save()
  context.globalAlpha = alpha
  context.shadowColor = primitive.glowColor
  context.shadowBlur = primitive.glow
  const gradient = context.createRadialGradient(
    primitive.point.x - primitive.radius * 0.28,
    primitive.point.y - primitive.radius * 0.3,
    primitive.radius * 0.08,
    primitive.point.x,
    primitive.point.y,
    primitive.radius
  )
  gradient.addColorStop(0, '#ffffff')
  gradient.addColorStop(0.42, primitive.color)
  gradient.addColorStop(1, hexToRgba(primitive.color, 0.58))
  context.fillStyle = gradient
  context.beginPath()
  context.arc(primitive.point.x, primitive.point.y, primitive.radius, 0, Math.PI * 2)
  context.fill()
  context.restore()
}

function drawPrimitive(context, primitive, sceneAlpha) {
  if (primitive.type === 'node') drawGlowingNode(context, primitive, sceneAlpha)
  else if (primitive.type === 'base') drawBasePrimitive(context, primitive, sceneAlpha)
  else drawGlowingLine(context, primitive, sceneAlpha)
}

function buildHelixPrimitives({
  levels,
  viewport,
  mobile,
  scrollI,
  mode,
  entryK,
  entryTransform,
  cx,
  bandY,
  transitionProgress = 0,
  entryScrollI = scrollI,
  selectScrollI = scrollI,
  axialRotation = 0,
}) {
  const morph = mode === 'transition' ? clamp(transitionProgress, 0, 1) : mode === 'select' ? 1 : 0
  const unwindAmount = morph
  const entryFacing = mode !== 'select'
  if (mode === 'transition') scrollI = lerp(entryScrollI, selectScrollI, morph)
  const sp = mobile ? 30 : 35
  const nodeGap = sp * RUNG_PER_LEVEL
  const levelCount = levels.length
  const loopRungs = Math.max(1, levelCount * RUNG_PER_LEVEL)
  const baseR = lerp(mobile ? 58 : 78, mobile ? 34 : 46, unwindAmount)
  const w0 = nodeGap * (mobile ? 0.35 : 0.4)
  const wBand = mobile ? 150 : 200
  const visibleLimit = viewport.w * (mobile ? 0.84 : 0.88)
  const entryTail = mobile ? 38 : 46
  const ribbonStep = lerp(mobile ? 0.55 : 0.42, mobile ? 0.42 : 0.36, unwindAmount)
  const glowScale = mobile ? 0.68 : 0.78
  const entryArcDepth = mobile ? 104 : 220
  const entryArcSpan = mobile ? 680 : 1220
  const scene = { viewport, mobile, mode, entryK, entryTransform, cx, bandY, transitionProgress: morph }

  const arcY = (xx) => {
    if (!entryFacing) return 0
    const ratio = Math.abs(xx) / entryArcSpan
    return -entryArcDepth * (1 - 1 / (1 + ratio * ratio))
  }

  const entryLo = -entryTail
  const entryHi = (levelCount - 1) * RUNG_PER_LEVEL + 3
  const screenR = Math.ceil(visibleLimit / sp) + 3
  const selectLo = Math.floor(selectScrollI) - screenR
  const selectHi = Math.ceil(selectScrollI) + screenR
  let lo
  let hi
  if (mode === 'select') {
    lo = Math.floor(scrollI) - screenR
    hi = Math.ceil(scrollI) + screenR
  } else if (mode === 'transition') {
    lo = Math.min(entryLo, selectLo)
    hi = Math.max(entryHi, selectHi)
  } else {
    lo = entryLo
    hi = entryHi
  }

  // The entry curve must be based on the exact same endpoint during the first
  // transition frame. Using the union range here makes the large near end jump.
  const entryEndX = (entryHi - entryScrollI) * sp
  const entryTurnStart = entryEndX * 0.36
  const entryTurnSpan = Math.max(1, entryEndX - entryTurnStart)
  const entryTurnMax = (mobile ? 56 : 50) * Math.PI / 180
  const entryTurnY = arcY(entryTurnStart)
  const entryTurnSampleCount = 64
  const entryTurnStep = entryTurnSpan / entryTurnSampleCount
  const entryTurnPoints = [{ x: entryTurnStart, z: 0, yaw: 0 }]
  let entryTurnX = entryTurnStart
  let entryTurnZ = 0
  for (let sampleIndex = 1; sampleIndex <= entryTurnSampleCount; sampleIndex += 1) {
    const midT = (sampleIndex - 0.5) / entryTurnSampleCount
    const midYaw = entryTurnMax * smootherStep(midT)
    entryTurnX += Math.cos(midYaw) * entryTurnStep
    entryTurnZ += Math.sin(midYaw) * entryTurnStep
    entryTurnPoints.push({
      x: entryTurnX,
      z: entryTurnZ,
      yaw: entryTurnMax * smootherStep(sampleIndex / entryTurnSampleCount),
    })
  }

  const entryTurnEnd = entryTurnPoints[entryTurnPoints.length - 1]
  const entryFarLimit = mobile ? 700 : 1150
  const entryFadeEnd = mobile ? 560 : 960
  const entryFarStart = mobile ? 18 : 80
  const entryFarShrink = mobile ? 0.42 : 0.48
  const entryFadeSpan = Math.max(1, entryFadeEnd - entryFarStart)

  const farProfileAtX = (x) => {
    if (!entryFacing) return { scale: 1, opacity: 1, blur: 0, glow: 1 }
    const t = smootherStep(((-x) - entryFarStart) / entryFadeSpan)
    const entryScale = 1 - entryFarShrink * t
    const entryOpacity = 0.26 + 0.74 * Math.pow(1 - t, 1.35)
    return {
      scale: lerp(entryScale, 1, morph),
      opacity: lerp(entryOpacity, 1, morph),
      blur: (mobile ? 0.8 : 1.25) * t * (1 - morph),
      glow: lerp(1 - 0.68 * t, 1, morph),
    }
  }

  const entryAxisXAtX = (x) => {
    if (!entryFacing || x >= -entryFarStart) return x
    const distance = -x - entryFarStart
    const within = Math.min(distance, entryFadeSpan)
    const p = within / entryFadeSpan
    const smoothIntegral = p ** 6 - 3 * p ** 5 + 2.5 * p ** 4
    const compressedWithin = within - entryFarShrink * entryFadeSpan * smoothIntegral
    const beyond = Math.max(0, distance - entryFadeSpan) * (1 - entryFarShrink)
    return -entryFarStart - compressedWithin - beyond
  }

  const visualAtX = (x) => {
    const far = farProfileAtX(x)
    const nearT = entryFacing ? smootherStep((x - entryTurnStart) / entryTurnSpan) : 0
    const nearScale = 1 + (mobile ? 0.44 : 0.36) * nearT * (1 - morph)
    return { ...far, radiusScale: far.scale * nearScale }
  }

  const outsideVisibleRange = (x, padding = 0) => mode === 'transition'
    ? false
    : entryFacing
    ? x < -entryFarLimit - padding || x > entryEndX + padding
    : x < -visibleLimit - padding || x > visibleLimit + padding

  const transitionPresenceAt = (index) => {
    if (mode !== 'transition') return 1
    const inEntry = index >= entryLo && index <= entryHi ? 1 : 0
    const inSelect = index >= selectLo && index <= selectHi ? 1 : 0
    return lerp(inEntry, inSelect, morph)
  }

  const entryAxisAtX = (x) => {
    if (!entryFacing || x <= entryTurnStart) {
      const axisX = entryAxisXAtX(x)
      return { x: axisX, y: arcY(axisX), z: 0, yaw: 0 }
    }

    const q = x - entryTurnStart
    const onCurve = Math.min(q, entryTurnSpan)
    const samplePosition = (onCurve / entryTurnSpan) * entryTurnSampleCount
    const sampleIndex = Math.min(entryTurnSampleCount - 1, Math.floor(samplePosition))
    const sampleMix = samplePosition - sampleIndex
    const pointA = entryTurnPoints[sampleIndex]
    const pointB = entryTurnPoints[sampleIndex + 1]
    const yaw = pointA.yaw + (pointB.yaw - pointA.yaw) * sampleMix
    const t = smootherStep(onCurve / entryTurnSpan)
    const curvedY = arcY(x) + (entryTurnY - arcY(x)) * t

    if (q <= entryTurnSpan) {
      return {
        x: pointA.x + (pointB.x - pointA.x) * sampleMix,
        y: curvedY,
        z: pointA.z + (pointB.z - pointA.z) * sampleMix,
        yaw,
      }
    }

    const extra = q - entryTurnSpan
    return {
      x: entryTurnEnd.x + Math.cos(entryTurnMax) * extra,
      y: entryTurnY,
      z: entryTurnEnd.z + Math.sin(entryTurnMax) * extra,
      yaw: entryTurnMax,
    }
  }

  const axisAtX = (x) => {
    const entryAxis = entryAxisAtX(x)
    return {
      x: lerp(entryAxis.x, x, morph),
      y: lerp(entryAxis.y, 0, morph),
      z: lerp(entryAxis.z, 0, morph),
      yaw: lerp(entryAxis.yaw, 0, morph),
    }
  }

  const uOf = (index) => unwindAmount * smoothStep(1 - (Math.abs((index - scrollI) * sp) - w0) / wBand)
  const phaseStep = 0.125
  const phaseTable = []
  let phaseValue = 0
  for (let index = lo; index <= hi + 1; index += phaseStep) {
    phaseTable.push(phaseValue)
    const sampleIndex = index + phaseStep / 2
    phaseValue += PITCH * (1 - uOf(sampleIndex)) * phaseStep
  }

  const phaseRaw = (index) => {
    const tablePosition = (index - lo) / phaseStep
    const tableIndex = Math.floor(tablePosition)
    const mix = tablePosition - tableIndex
    const start = phaseTable[tableIndex] ?? 0
    const end = phaseTable[tableIndex + 1] ?? start
    return start + (end - start) * mix
  }
  const centerPhase = phaseRaw(scrollI)
  const phaseOf = (index) => phaseRaw(index) - centerPhase + axialRotation

  const nodePoint = (index, sign) => {
    const x = (index - scrollI) * sp
    const unwind = uOf(index)
    const visual = visualAtX(x)
    const radius = baseR * (1 + 1.15 * unwind) * visual.radiusScale
    const angle = phaseOf(index) * Math.PI / 180
    const axis = axisAtX(x)
    return {
      x: axis.x - sign * radius * Math.sin(angle) * Math.sin(axis.yaw),
      y: axis.y + sign * radius * Math.cos(angle),
      z: axis.z + sign * radius * Math.sin(angle) * Math.cos(axis.yaw),
    }
  }

  const primitives = []
  for (let index = lo; index <= hi; index += 1) {
    const x = (index - scrollI) * sp
    if (outsideVisibleRange(x)) continue
    const unwind = uOf(index)
    const presence = transitionPresenceAt(index)
    if (presence <= 0.004) continue
    const visual = visualAtX(x)
    const axis = axisAtX(x)
    const radius = baseR * (1 + 1.15 * unwind) * visual.radiusScale
    const angle = phaseOf(index)
    const sinAngle = Math.sin(angle * Math.PI / 180)
    const depth = sinAngle * Math.cos(axis.yaw)
    const loopIndex = positiveModulo(index, loopRungs)
    const rungInLevel = positiveModulo(loopIndex, RUNG_PER_LEVEL)
    const levelIndex = Math.floor(loopIndex / RUNG_PER_LEVEL)
    const leftBase = SEQ[positiveModulo(loopIndex, SEQ.length)]
    const rightBase = DNA_COMP[leftBase]
    const detailScale = 0.74 + 0.26 * visual.scale
    const baseWidth = (mobile ? 7 : 9) * detailScale
    const centerGap = -baseWidth / 2
    const halfLength = (baseR * (1 - 0.52 * unwind) - centerGap / 2) * visual.radiusScale
    const entryLevel = positiveModulo(index, RUNG_PER_LEVEL) === 0
      && index >= 0
      && index / RUNG_PER_LEVEL < levelCount
    const selectLevel = rungInLevel === 0 && levelIndex < levelCount
    const levelStrength = lerp(entryLevel ? 1 : 0, selectLevel ? 1 : 0, morph)
    const baseOpacity = (0.92 - 0.12 * unwind + 0.08 * levelStrength) * visual.opacity * presence
    const topPoint3d = nodePoint(index, -1)
    const bottomPoint3d = nodePoint(index, 1)
    const topMix = clamp(halfLength / Math.max(1, radius), 0, 1.08)
    const topInner3d = {
      x: topPoint3d.x + (axis.x - topPoint3d.x) * topMix,
      y: topPoint3d.y + (axis.y - topPoint3d.y) * topMix,
      z: topPoint3d.z + (axis.z - topPoint3d.z) * topMix,
    }
    const bottomInner3d = {
      x: bottomPoint3d.x + (axis.x - bottomPoint3d.x) * topMix,
      y: bottomPoint3d.y + (axis.y - bottomPoint3d.y) * topMix,
      z: bottomPoint3d.z + (axis.z - bottomPoint3d.z) * topMix,
    }
    const topPoint = projectPoint(topPoint3d, scene)
    const bottomPoint = projectPoint(bottomPoint3d, scene)
    const topInner = projectPoint(topInner3d, scene)
    const bottomInner = projectPoint(bottomInner3d, scene)
    const nodeRadius = 5 * detailScale
    const glow = Math.max(2, 7 * (1 + 0.5 * levelStrength) * glowScale * (0.55 + 0.45 * visual.glow) + visual.blur * 1.8)

    primitives.push({
      type: 'base',
      z: axis.z - radius * depth,
      from: topPoint,
      to: topInner,
      width: baseWidth * topPoint.scale,
      letter: leftBase,
      color: BASE_COLORS[leftBase],
      glow,
      alpha: baseOpacity,
      gradient: true,
      reverse: false,
    })
    primitives.push({
      type: 'base',
      z: axis.z + radius * depth,
      from: bottomPoint,
      to: bottomInner,
      width: baseWidth * bottomPoint.scale,
      letter: rightBase,
      color: BASE_COLORS[rightBase],
      glow,
      alpha: baseOpacity,
      gradient: true,
      reverse: false,
    })
    primitives.push({
      type: 'node',
      z: axis.z - radius * depth,
      point: topPoint,
      radius: nodeRadius * topPoint.scale,
      color: '#bfe0ff',
      glowColor: '#8fc8ff',
      glow: Math.max(2, 9 * glowScale * (0.55 + 0.45 * visual.glow) + visual.blur * 2),
      alpha: visual.opacity * presence,
    })
    primitives.push({
      type: 'node',
      z: axis.z + radius * depth,
      point: bottomPoint,
      radius: nodeRadius * bottomPoint.scale,
      color: '#d9c6ff',
      glowColor: '#bfa0ff',
      glow: Math.max(2, 9 * glowScale * (0.55 + 0.45 * visual.glow) + visual.blur * 2),
      alpha: visual.opacity * presence,
    })
  }

  const strandHeight = mobile ? 6 : 7
  for (const sign of [-1, 1]) {
    const color = sign < 0 ? '#bfe0ff' : '#d9c6ff'
    const glowColor = sign < 0 ? '#8fc8ff' : '#bfa0ff'
    for (let index = lo; index < hi; index += ribbonStep) {
      const x = (index - scrollI) * sp
      if (outsideVisibleRange(x, sp)) continue
      const visual = visualAtX(x)
      const presence = Math.min(
        transitionPresenceAt(index),
        transitionPresenceAt(index + ribbonStep)
      )
      if (presence <= 0.004) continue
      const start3d = nodePoint(index, sign)
      const end3d = nodePoint(index + ribbonStep, sign)
      const start = projectPoint(start3d, scene)
      const end = projectPoint(end3d, scene)
      const scale = (start.scale + end.scale) / 2
      primitives.push({
        type: 'strand',
        z: start3d.z,
        from: start,
        to: end,
        width: strandHeight * (0.72 + 0.28 * visual.scale) * scale,
        color,
        glowColor,
        glow: Math.max(2, 9 * glowScale * (0.55 + 0.45 * visual.glow) + visual.blur * 2),
        alpha: visual.opacity * presence,
        gradient: false,
        highlight: true,
      })
    }
  }

  return primitives.sort((left, right) => left.z - right.z)
}

function drawHelix(context, options, alpha) {
  if (alpha <= 0.004) return
  const primitives = buildHelixPrimitives(options)
  for (const primitive of primitives) drawPrimitive(context, primitive, alpha)
}

function drawMrna({
  context,
  viewport,
  mobile,
  cx,
  bandY,
  selectedIndex,
  qIndex,
  answered,
  translationProgress,
  txSpan,
  txScroll,
  txScrollEnd,
  transcribing,
  liftProgress,
  alpha,
  now,
}) {
  if (alpha <= 0.004) return
  const sp = mobile ? 30 : 35
  const scaleFactor = mobile ? 1 : 1.04
  const gap = sp * scaleFactor
  const span = txSpan || Math.ceil((viewport.w + 6 * gap) / gap) + 4
  const firstRung = selectedIndex * RUNG_PER_LEVEL
  const baseY = bandY + (mobile ? 26 : 38)
  const headerY = mobile ? 98 : 122
  const barHeight = mobile ? 20 : 26
  const offLeft = -(2.5 * gap)
  // Transcription progress is local to the selected chapter. Include the
  // chapter offset in both phases so the final transcription frame and the
  // first question frame share the same coordinate system.
  const localScroll = transcribing ? txScroll : (txScrollEnd || span)
  const scroll = firstRung + localScroll
  const firstX = cx + (firstRung - scroll) * gap
  const shiftX = offLeft - firstX
  const liftY = headerY - baseY
  const visible = []
  const backbonePoints = []
  let minDockedX = Infinity
  let maxDockedX = -Infinity
  const fullPairWindow = mobile ? 2.6 : 3.2
  const pairWindow = fullPairWindow * Math.min(1, (txScroll || 0) / (fullPairWindow + 0.8))

  for (let rung = firstRung; rung <= firstRung + span; rung += 1) {
    const distance = scroll - rung + pairWindow
    if (transcribing && distance < 0) continue
    const baseX = cx + (rung - scroll) * gap
    const ropeLift = transcribing
      ? { progress: 0, xProgress: 0, waveY: 0 }
      : getMrnaRopeLift(rung, firstRung, span, liftProgress, mobile)
    const x = baseX + shiftX * ropeLift.xProgress
    const reveal = transcribing ? clamp(distance / 0.55, 0, 1) : 1
    const yOffset = transcribing ? (1 - reveal) * (mobile ? 72 : 88) : 0
    const opacity = (transcribing ? Math.min(1, 0.1 + reveal * 1.6) : 1) * alpha
    const y = baseY + liftY * ropeLift.progress + ropeLift.waveY + yOffset
    if (!transcribing || reveal >= 1) {
      minDockedX = Math.min(minDockedX, x)
      maxDockedX = Math.max(maxDockedX, x)
      backbonePoints.push({ x, y, opacity })
    }
    if (x < -90 || x > viewport.w + 170) continue
    const dnaBase = SEQ[positiveModulo(rung, SEQ.length)]
    const base = MRNA_COMP[dnaBase]
    visible.push({ x, y, opacity, color: BASE_COLORS[base], letter: base })
  }

  if (transcribing && maxDockedX > minDockedX) {
    drawGlowingLine(context, {
      from: { x: minDockedX, y: baseY },
      to: { x: maxDockedX, y: baseY },
      width: mobile ? 6 : 7,
      color: '#d9c6ff',
      glowColor: '#bfa0ff',
      glow: 9,
      alpha,
      highlight: true,
    }, 1)
  } else if (!transcribing) {
    for (let index = 0; index + 1 < backbonePoints.length; index += 1) {
      const from = backbonePoints[index]
      const to = backbonePoints[index + 1]
      if ((from.x < -180 && to.x < -180) || (from.x > viewport.w + 220 && to.x > viewport.w + 220)) continue
      drawGlowingLine(context, {
        from,
        to,
        width: mobile ? 6 : 7,
        color: '#d9c6ff',
        glowColor: '#bfa0ff',
        glow: 9,
        alpha: alpha * Math.min(from.opacity, to.opacity),
        highlight: true,
      }, 1)
    }
  }

  for (const base of visible) {
    drawGlowingNode(context, {
      point: { x: base.x, y: base.y },
      radius: 5,
      color: '#d9c6ff',
      glowColor: '#bfa0ff',
      glow: 8,
      alpha: base.opacity,
    }, 1)
    drawBasePrimitive(context, {
      type: 'base',
      from: { x: base.x, y: base.y + 1 },
      to: { x: base.x, y: base.y + barHeight },
      width: mobile ? 7 : 9,
      letter: base.letter,
      color: base.color,
      glowColor: base.color,
      glow: 9,
      alpha: base.opacity,
    }, 1)
  }

  if (transcribing) return

  const targetProgress = qIndex + (answered ? 1 : 0)
  const progress = translationProgress ?? targetProgress
  const ribosomeRung = firstRung + 4 + progress * 3
  const ribosomeLift = getMrnaRopeLift(ribosomeRung, firstRung, span, liftProgress, mobile)
  const ribosomeX = cx + (ribosomeRung - scroll) * gap + shiftX * ribosomeLift.xProgress
  const ribosomeY = baseY + liftY * ribosomeLift.progress + ribosomeLift.waveY
  const width = mobile ? 80 : 104
  const height = mobile ? 70 : 90

  context.save()
  context.globalAlpha = alpha
  context.shadowColor = 'rgba(90,150,240,.32)'
  context.shadowBlur = 26
  context.fillStyle = 'rgba(92,132,198,.2)'
  context.strokeStyle = 'rgba(160,205,255,.34)'
  context.lineWidth = 1
  context.beginPath()
  context.ellipse(ribosomeX, ribosomeY - height * 0.04, width / 2, height / 2, 0, 0, Math.PI * 2)
  context.fill()
  context.stroke()
  context.beginPath()
  context.ellipse(ribosomeX, ribosomeY + height * 0.67, width * 0.31, height * 0.25, 0, 0, Math.PI * 2)
  context.fill()
  context.stroke()
  context.restore()

  const palette = ['#ffb24a', '#ff8d5a', '#ffd24a', '#ff7a9c', '#c79bff', '#7fd4ff', '#6fe0a0']
  const swayAngle = Math.sin(now / 670) * 2.4 * Math.PI / 180
  const chainAnchor = { x: ribosomeX - 6, y: ribosomeY + 6 }
  const points = []
  const peptideCount = Math.ceil(Math.max(0, targetProgress, progress))
  for (let index = 0; index < peptideCount; index += 1) {
    const back = progress - index
    if (back <= 0) continue
    const seed = index * 127.1 + 311.7
    const jitterX = Math.sin(seed) * (mobile ? 7 : 9)
    const jitterY = Math.cos(seed * 1.7) * (mobile ? 7 : 9)
    const stepX = mobile ? 30 : 40
    const rise = (mobile ? 50 : 66) * (1 - Math.exp(-back / 2.4))
    const sag = (mobile ? 14 : 20) * Math.max(0, 1 - Math.exp(-(back - 1) / 3))
    const rawX = ribosomeX - 8 - back * stepX + jitterX
    const rawY = ribosomeY + 10 + rise - sag - jitterY
    const offsetX = rawX - chainAnchor.x
    const offsetY = rawY - chainAnchor.y
    points.push({
      x: chainAnchor.x + offsetX * Math.cos(swayAngle) - offsetY * Math.sin(swayAngle),
      y: chainAnchor.y + offsetX * Math.sin(swayAngle) + offsetY * Math.cos(swayAngle),
      color: palette[index % palette.length],
      appearance: clamp(back / 0.75, 0, 1),
    })
  }

  for (let index = 0; index + 1 < points.length; index += 1) {
    drawGlowingLine(context, {
      from: points[index],
      to: points[index + 1],
      width: 3,
      color: points[index].color,
      glowColor: '#b4d2ff',
      glow: 6,
      alpha: alpha * Math.min(points[index].appearance, points[index + 1].appearance),
    }, 1)
  }
  for (let index = 0; index < points.length; index += 1) {
    drawGlowingNode(context, {
      point: points[index],
      radius: ((mobile ? 9 : 11) + (index === points.length - 1 ? 2 : 0)) * (0.72 + 0.28 * points[index].appearance),
      color: points[index].color,
      glowColor: points[index].color,
      glow: 12,
      alpha: alpha * points[index].appearance,
    }, 1)
  }
}

function drawScene(context, props, elapsed, now, translationProgress, entryRotation) {
  const {
    levels,
    viewport,
    mobile,
    phase,
    selectedIndex,
    dragDelta,
    txSpan,
    txScrollEnd,
    txDuration,
    qIndex,
    answered,
    keepMrnaDocked,
    entryK,
    entryTransform,
    cx,
    bandY,
    entryDuration,
    extractDuration,
    extractStartDelta,
    rewindDuration,
  } = props
  const sp = mobile ? 30 : 35
  const entryScroll = Math.max(0, (levels.length - 1) * RUNG_PER_LEVEL - 24)
  const baseSelectScroll = selectedIndex * RUNG_PER_LEVEL
  const transitionSelectScroll = baseSelectScroll + levels.length * RUNG_PER_LEVEL
  const helixOptions = { levels, viewport, mobile, entryK, entryTransform, cx, bandY }
  let txScroll = phase === 'transcribe'
    ? smootherStep(elapsed / Math.max(1, txDuration)) * txScrollEnd
    : txScrollEnd

  if (phase === 'entry') {
    drawHelix(context, {
      ...helixOptions,
      scrollI: entryScroll,
      mode: 'entry',
      axialRotation: entryRotation,
    }, 1)
    return
  }

  if (phase === 'entryToSelect') {
    const progress = smootherStep(elapsed / entryDuration)
    const settledRotation = Math.round(entryRotation / 360) * 360
    drawHelix(context, {
      ...helixOptions,
      scrollI: entryScroll,
      mode: 'transition',
      transitionProgress: progress,
      entryScrollI: entryScroll,
      selectScrollI: transitionSelectScroll,
      axialRotation: lerp(entryRotation, settledRotation, progress),
    }, 1)
    return
  }

  if (phase === 'select' || phase === 'extract') {
    const settlingDelta = phase === 'extract'
      ? lerp(extractStartDelta, 0, smootherStep(elapsed / Math.max(1, extractDuration)))
      : dragDelta
    const scroll = baseSelectScroll - settlingDelta / sp
    drawHelix(context, { ...helixOptions, scrollI: scroll, mode: 'select' }, 1)
    return
  }

  if (phase === 'transcribe') {
    const fadeDuration = 480
    const fadeStartedAt = Math.max(0, txDuration - fadeDuration)
    const fade = smootherStep((elapsed - fadeStartedAt) / fadeDuration)
    const fadeStartScroll = smootherStep(fadeStartedAt / Math.max(1, txDuration)) * txScrollEnd
    const dnaScroll = elapsed > fadeStartedAt ? fadeStartScroll : txScroll
    drawHelix(context, { ...helixOptions, scrollI: baseSelectScroll + dnaScroll, mode: 'select' }, 1 - fade)
    drawMrna({
      context,
      viewport,
      mobile,
      cx,
      bandY,
      selectedIndex,
      qIndex,
      answered,
      translationProgress,
      txSpan,
      txScroll,
      txScrollEnd,
      transcribing: true,
      liftProgress: 0,
      alpha: 1,
      now,
    })
    return
  }

  if (phase === 'rewind') {
    const progress = smootherStep(elapsed / rewindDuration)
    drawHelix(context, { ...helixOptions, scrollI: baseSelectScroll, mode: 'select' }, progress)
    drawMrna({
      context,
      viewport,
      mobile,
      cx,
      bandY,
      selectedIndex,
      qIndex,
      answered,
      translationProgress,
      txSpan,
      txScroll: txScrollEnd,
      txScrollEnd,
      transcribing: false,
      liftProgress: 1,
      alpha: 1 - progress,
      now,
    })
    return
  }

  if (phase === 'question' || phase === 'result') {
    const liftProgress = phase === 'result' || keepMrnaDocked || props.reducedMotion
      ? 1
      : clamp((elapsed - 45) / MRNA_LIFT_DURATION, 0, 1)
    drawMrna({
      context,
      viewport,
      mobile,
      cx,
      bandY,
      selectedIndex,
      qIndex,
      answered,
      translationProgress,
      txSpan,
      txScroll: txScrollEnd,
      txScrollEnd,
      transcribing: false,
      liftProgress,
      alpha: 1,
      now,
    })
  }
}

function shouldAnimate(props, elapsed) {
  if (props.phase === 'entry') return !props.reducedMotion
  if (props.phase === 'entryToSelect') return elapsed < props.entryDuration + 40
  if (props.phase === 'extract') return elapsed < props.extractDuration + 40
  if (props.phase === 'transcribe') return elapsed < props.txDuration + 80
  if (props.phase === 'rewind') return elapsed < props.rewindDuration + 40
  if (props.phase === 'question') {
    return elapsed < MRNA_LIFT_DURATION + 100 || props.qIndex + (props.answered ? 1 : 0) > 0
  }
  if (props.phase === 'result') return props.qIndex + (props.answered ? 1 : 0) > 0
  return false
}

export function supportsDnaCanvas() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false
  if (new URLSearchParams(window.location.search).get('renderer') === 'dom') return false
  try {
    return Boolean(document.createElement('canvas').getContext('2d'))
  } catch {
    return false
  }
}

export default function DnaCanvasStage(props) {
  const canvasRef = useRef(null)
  const phaseStartedAtRef = useRef(0)
  const previousPhaseRef = useRef(null)
  const translationRef = useRef({ from: 0, to: 0, startedAt: 0 })
  const sceneStartedAtRef = useRef(null)
  const entryRotationRef = useRef(0)

  useEffect(() => {
    if (previousPhaseRef.current !== props.phase) {
      previousPhaseRef.current = props.phase
      phaseStartedAtRef.current = performance.now()
    }
  }, [props.phase])

  useEffect(() => {
    const now = performance.now()
    const previous = translationRef.current
    const previousProgress = smootherStep((now - previous.startedAt) / 600)
    const current = lerp(previous.from, previous.to, previousProgress)
    translationRef.current = {
      from: current,
      to: props.qIndex + (props.answered ? 1 : 0),
      startedAt: now,
    }
  }, [props.answered, props.qIndex])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return undefined
    const context = canvas.getContext('2d', { alpha: true, desynchronized: true })
    if (!context) return undefined
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2)
    const pixelWidth = Math.max(1, Math.round(props.viewport.w * pixelRatio))
    const pixelHeight = Math.max(1, Math.round(props.viewport.h * pixelRatio))
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth
      canvas.height = pixelHeight
      canvas.style.width = `${props.viewport.w}px`
      canvas.style.height = `${props.viewport.h}px`
    }

    let animationFrame = null
    let cancelled = false
    let lastPaintAt = 0
    const targetFps = props.phase === 'entry' ? (props.mobile ? 24 : 30) : (props.mobile ? 36 : 50)
    const frameInterval = 1000 / targetFps
    const paint = (now) => {
      if (cancelled) return
      if (lastPaintAt && now - lastPaintAt < frameInterval) {
        animationFrame = requestAnimationFrame(paint)
        return
      }
      lastPaintAt = now
      const elapsed = Math.max(0, now - phaseStartedAtRef.current)
      const translation = translationRef.current
      const translationElapsed = Math.max(0, now - translation.startedAt)
      const translationProgress = lerp(
        translation.from,
        translation.to,
        smootherStep(translationElapsed / 600)
      )
      if (sceneStartedAtRef.current == null) sceneStartedAtRef.current = now
      if (props.phase === 'entry' && !props.reducedMotion) {
        const spinElapsed = now - sceneStartedAtRef.current
        entryRotationRef.current = -(spinElapsed / ENTRY_SPIN_PERIOD * 360)
      }
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
      context.clearRect(0, 0, props.viewport.w, props.viewport.h)
      drawScene(context, props, elapsed, now, translationProgress, entryRotationRef.current)
      const translationAnimating = translationElapsed < 640 && Math.abs(translation.to - translation.from) > 0.001
      if (shouldAnimate(props, elapsed) || translationAnimating) animationFrame = requestAnimationFrame(paint)
    }
    paint(performance.now())

    return () => {
      cancelled = true
      if (animationFrame != null) cancelAnimationFrame(animationFrame)
    }
  }, [
    props.answered,
    props.bandY,
    props.cx,
    props.dragDelta,
    props.entryDuration,
    props.extractDuration,
    props.extractStartDelta,
    props.entryK,
    props.entryTransform,
    props.keepMrnaDocked,
    props.levels,
    props.mobile,
    props.phase,
    props.qIndex,
    props.reducedMotion,
    props.rewindDuration,
    props.selectedIndex,
    props.txDuration,
    props.txScrollEnd,
    props.txSpan,
    props.viewport,
  ])

  return <canvas ref={canvasRef} className="dna-canvas-stage" data-dna-renderer="canvas" aria-hidden="true" />
}
