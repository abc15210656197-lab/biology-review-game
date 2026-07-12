import { useEffect, useRef } from 'react'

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

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value))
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

function projectPoint(point, scene) {
  const { viewport, mobile, mode, entryK, cx, bandY } = scene

  if (mode !== 'entry') {
    const scale = mobile ? 1 : 1.04
    return {
      x: cx + point.x * scale,
      y: bandY + point.y * scale,
      scale,
    }
  }

  const rotateXRadians = 8 * Math.PI / 180
  const rotateYRadians = (mobile ? -24 : -30) * Math.PI / 180
  const rotateZRadians = 38 * Math.PI / 180
  let transformed = rotateX(point, rotateXRadians)
  transformed = rotateY(transformed, rotateYRadians)
  transformed = rotateZ(transformed, rotateZRadians)

  const scaleX = (mobile ? 0.88 : 1.02) * entryK
  const scaleY = scaleX
  const scaleZ = entryK
  const translateX = viewport.w * (mobile ? -0.38 : -0.25)
  const translateY = viewport.h * (mobile ? 0.3 : 0.26)
  const worldX = viewport.w / 2 + translateX + transformed.x * scaleX
  const worldY = translateY + transformed.y * scaleY
  const worldZ = transformed.z * scaleZ
  const perspective = 1500 * entryK
  const originX = viewport.w * 0.2
  const originY = viewport.h * 0.3
  const perspectiveScale = perspective / Math.max(120, perspective - worldZ)

  return {
    x: originX + (worldX - originX) * perspectiveScale,
    y: originY + (worldY - originY) * perspectiveScale,
    scale: ((scaleX + scaleY) / 2) * perspectiveScale,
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
  else drawGlowingLine(context, primitive, sceneAlpha)
}

function buildHelixPrimitives({ levels, viewport, mobile, scrollI, mode, entryK, cx, bandY }) {
  const doUnwind = mode !== 'entry'
  const entryFacing = mode === 'entry'
  const sp = mobile ? 30 : 35
  const nodeGap = sp * RUNG_PER_LEVEL
  const levelCount = levels.length
  const loopRungs = Math.max(1, levelCount * RUNG_PER_LEVEL)
  const baseR = doUnwind ? (mobile ? 34 : 46) : (mobile ? 58 : 78)
  const w0 = nodeGap * (mobile ? 0.35 : 0.4)
  const wBand = mobile ? 150 : 200
  const visibleLimit = viewport.w * (mobile ? 0.84 : 0.88)
  const entryTail = mobile ? 38 : 46
  const ribbonStep = doUnwind ? (mobile ? 0.42 : 0.36) : (mobile ? 0.55 : 0.42)
  const glowScale = mobile ? 0.68 : 0.78
  const entryArcDepth = mobile ? 104 : 220
  const entryArcSpan = mobile ? 680 : 1220
  const scene = { viewport, mobile, mode, entryK, cx, bandY }

  const arcY = (xx) => {
    if (!entryFacing) return 0
    const ratio = Math.abs(xx) / entryArcSpan
    return -entryArcDepth * (1 - 1 / (1 + ratio * ratio))
  }

  let lo
  let hi
  if (doUnwind) {
    const screenR = Math.ceil(visibleLimit / sp) + 3
    lo = Math.floor(scrollI) - screenR
    hi = Math.ceil(scrollI) + screenR
  } else {
    lo = -entryTail
    hi = (levelCount - 1) * RUNG_PER_LEVEL + 3
  }

  const entryEndX = (hi - scrollI) * sp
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
    return {
      scale: 1 - entryFarShrink * t,
      opacity: 0.26 + 0.74 * Math.pow(1 - t, 1.35),
      blur: (mobile ? 0.8 : 1.25) * t,
      glow: 1 - 0.68 * t,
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
    const nearScale = 1 + (mobile ? 0.44 : 0.36) * nearT
    return { ...far, radiusScale: far.scale * nearScale }
  }

  const outsideVisibleRange = (x, padding = 0) => entryFacing
    ? x < -entryFarLimit - padding || x > entryEndX + padding
    : x < -visibleLimit - padding || x > visibleLimit + padding

  const axisAtX = (x) => {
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

  const uOf = (index) => doUnwind
    ? smoothStep(1 - (Math.abs((index - scrollI) * sp) - w0) / wBand)
    : 0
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
  const phaseOf = (index) => phaseRaw(index) - centerPhase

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
    const unwind = doUnwind ? smoothStep(1 - (Math.abs(x) - w0) / wBand) : 0
    const visual = visualAtX(x)
    const axis = axisAtX(x)
    const radius = baseR * (1 + 1.15 * unwind) * visual.radiusScale
    const angle = phaseOf(index)
    const sinAngle = Math.sin(angle * Math.PI / 180)
    const depth = sinAngle * Math.cos(axis.yaw)
    const loopIndex = doUnwind ? positiveModulo(index, loopRungs) : index
    const rungInLevel = positiveModulo(loopIndex, RUNG_PER_LEVEL)
    const levelIndex = Math.floor(loopIndex / RUNG_PER_LEVEL)
    const leftBase = SEQ[positiveModulo(loopIndex, SEQ.length)]
    const rightBase = DNA_COMP[leftBase]
    const detailScale = 0.74 + 0.26 * visual.scale
    const baseWidth = (mobile ? 7 : 9) * detailScale
    const centerGap = -baseWidth / 2
    const halfLength = (baseR * (1 - 0.52 * unwind) - centerGap / 2) * visual.radiusScale
    const isLevel = doUnwind
      ? rungInLevel === 0 && levelIndex < levelCount
      : rungInLevel === 0 && index >= 0 && index / RUNG_PER_LEVEL < levelCount
    const baseOpacity = (isLevel ? 1 : 0.92 - 0.12 * unwind) * visual.opacity
    const topPoint3d = nodePoint(index, -1)
    const bottomPoint3d = nodePoint(index, 1)
    const topMix = clamp(halfLength / Math.max(1, radius), 0, 0.9)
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
    const glow = Math.max(2, 7 * (isLevel ? 1.5 : 1) * glowScale * (0.55 + 0.45 * visual.glow) + visual.blur * 1.8)

    primitives.push({
      type: 'base',
      z: axis.z - radius * depth,
      from: topPoint,
      to: topInner,
      width: baseWidth * topPoint.scale,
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
      alpha: visual.opacity,
    })
    primitives.push({
      type: 'node',
      z: axis.z + radius * depth,
      point: bottomPoint,
      radius: nodeRadius * bottomPoint.scale,
      color: '#d9c6ff',
      glowColor: '#bfa0ff',
      glow: Math.max(2, 9 * glowScale * (0.55 + 0.45 * visual.glow) + visual.blur * 2),
      alpha: visual.opacity,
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
        alpha: visual.opacity,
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
  const scroll = transcribing ? txScroll : firstRung + (txScrollEnd || span)
  const firstX = cx + (firstRung - scroll) * gap
  const shiftX = offLeft - firstX
  const translateX = shiftX * liftProgress
  const translateY = (headerY - baseY) * liftProgress
  const visible = []
  const fullPairWindow = mobile ? 2.6 : 3.2
  const pairWindow = fullPairWindow * Math.min(1, (txScroll || 0) / (fullPairWindow + 0.8))

  for (let rung = firstRung; rung <= firstRung + span; rung += 1) {
    const distance = scroll - rung + pairWindow
    if (transcribing && distance < 0) continue
    const x = cx + (rung - scroll) * gap + translateX
    const reveal = transcribing ? clamp(distance / 0.55, 0, 1) : 1
    const yOffset = transcribing ? (1 - reveal) * (mobile ? 72 : 88) : 0
    const opacity = (transcribing ? Math.min(1, 0.1 + reveal * 1.6) : 1) * alpha
    if (x < -90 || x > viewport.w + 170) continue
    const dnaBase = SEQ[positiveModulo(rung, SEQ.length)]
    const base = MRNA_COMP[dnaBase]
    visible.push({ x, y: baseY + translateY + yOffset, opacity, color: BASE_COLORS[base] })
  }

  if (visible.length > 1) {
    const left = visible[0].x - (transcribing ? 0 : 60)
    const right = visible[visible.length - 1].x + (transcribing ? 0 : 60)
    drawGlowingLine(context, {
      from: { x: left, y: baseY + translateY },
      to: { x: right, y: baseY + translateY },
      width: mobile ? 6 : 7,
      color: '#d9c6ff',
      glowColor: '#bfa0ff',
      glow: 9,
      alpha,
      highlight: true,
    }, 1)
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
    drawGlowingLine(context, {
      from: { x: base.x, y: base.y + 1 },
      to: { x: base.x, y: base.y + barHeight },
      width: mobile ? 7 : 9,
      color: base.color,
      glowColor: base.color,
      glow: 9,
      alpha: base.opacity,
      gradient: true,
    }, 1)
  }

  if (transcribing) return

  const progress = qIndex + (answered ? 1 : 0)
  const ribosomeRung = firstRung + 4 + progress * 3
  const ribosomeX = cx + (ribosomeRung - scroll) * gap + translateX
  const ribosomeY = baseY + translateY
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
  context.ellipse(ribosomeX, ribosomeY + height * 0.28, width / 2, height / 2, 0, 0, Math.PI * 2)
  context.fill()
  context.stroke()
  context.beginPath()
  context.ellipse(ribosomeX, ribosomeY - height * 0.12, width * 0.31, height * 0.25, 0, 0, Math.PI * 2)
  context.fill()
  context.stroke()
  context.restore()

  const palette = ['#ffb24a', '#ff8d5a', '#ffd24a', '#ff7a9c', '#c79bff', '#7fd4ff', '#6fe0a0']
  const sway = Math.sin(now / 680) * (mobile ? 2 : 3)
  const points = []
  for (let index = 0; index < progress; index += 1) {
    const back = progress - index
    const seed = index * 127.1 + 311.7
    const jitterX = Math.sin(seed) * (mobile ? 7 : 9)
    const jitterY = Math.cos(seed * 1.7) * (mobile ? 7 : 9)
    const stepX = mobile ? 30 : 40
    const rise = (mobile ? 50 : 66) * (1 - Math.exp(-back / 2.4))
    const sag = (mobile ? 14 : 20) * Math.max(0, 1 - Math.exp(-(back - 1) / 3))
    points.push({
      x: ribosomeX - 8 - back * stepX + jitterX,
      y: ribosomeY + 18 + rise - sag + jitterY + sway,
      color: palette[index % palette.length],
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
      alpha,
    }, 1)
  }
  for (let index = 0; index < points.length; index += 1) {
    drawGlowingNode(context, {
      point: points[index],
      radius: (mobile ? 9 : 11) + (index === points.length - 1 ? 2 : 0),
      color: points[index].color,
      glowColor: points[index].color,
      glow: 12,
      alpha,
    }, 1)
  }
}

function drawScene(context, props, elapsed, now) {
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
    entryK,
    cx,
    bandY,
    entryDuration,
    rewindDuration,
  } = props
  const sp = mobile ? 30 : 35
  const entryScroll = Math.max(0, (levels.length - 1) * RUNG_PER_LEVEL - 24)
  const baseSelectScroll = selectedIndex * RUNG_PER_LEVEL
  const helixOptions = { levels, viewport, mobile, entryK, cx, bandY }
  let txScroll = phase === 'transcribe'
    ? smootherStep(elapsed / Math.max(1, txDuration)) * txScrollEnd
    : txScrollEnd

  if (phase === 'entry') {
    drawHelix(context, { ...helixOptions, scrollI: entryScroll, mode: 'entry' }, 1)
    return
  }

  if (phase === 'entryToSelect') {
    const progress = smootherStep(elapsed / entryDuration)
    drawHelix(context, { ...helixOptions, scrollI: entryScroll, mode: 'entry' }, 1 - progress)
    drawHelix(context, { ...helixOptions, scrollI: baseSelectScroll, mode: 'select' }, smoothStep((progress - 0.14) / 0.86))
    return
  }

  if (phase === 'select' || phase === 'extract') {
    const scroll = baseSelectScroll - (phase === 'select' ? dragDelta / sp : 0)
    drawHelix(context, { ...helixOptions, scrollI: scroll, mode: 'select' }, 1)
    return
  }

  if (phase === 'transcribe') {
    const fade = smootherStep((elapsed - Math.max(0, txDuration - 480)) / 480)
    drawHelix(context, { ...helixOptions, scrollI: baseSelectScroll + txScroll, mode: 'select' }, 1 - fade)
    drawMrna({
      context,
      viewport,
      mobile,
      cx,
      bandY,
      selectedIndex,
      qIndex,
      answered,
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
    const liftProgress = phase === 'result' ? 1 : smootherStep((elapsed - 45) / 1050)
    drawMrna({
      context,
      viewport,
      mobile,
      cx,
      bandY,
      selectedIndex,
      qIndex,
      answered,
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
  if (props.phase === 'entryToSelect') return elapsed < props.entryDuration + 40
  if (props.phase === 'transcribe') return elapsed < props.txDuration + 80
  if (props.phase === 'rewind') return elapsed < props.rewindDuration + 40
  if (props.phase === 'question') {
    return elapsed < 1160 || props.qIndex + (props.answered ? 1 : 0) > 0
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

  useEffect(() => {
    if (previousPhaseRef.current !== props.phase) {
      previousPhaseRef.current = props.phase
      phaseStartedAtRef.current = performance.now()
    }
  }, [props.phase])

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
    const paint = (now) => {
      if (cancelled) return
      const elapsed = Math.max(0, now - phaseStartedAtRef.current)
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
      context.clearRect(0, 0, props.viewport.w, props.viewport.h)
      drawScene(context, props, elapsed, now)
      if (shouldAnimate(props, elapsed)) animationFrame = requestAnimationFrame(paint)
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
    props.entryK,
    props.levels,
    props.mobile,
    props.phase,
    props.qIndex,
    props.rewindDuration,
    props.selectedIndex,
    props.txDuration,
    props.txScrollEnd,
    props.txSpan,
    props.viewport,
  ])

  return <canvas ref={canvasRef} className="dna-canvas-stage" data-dna-renderer="canvas" aria-hidden="true" />
}
