import { useEffect, useMemo, useRef, useState } from 'react'
import { chapters, getQuestionsByLevel } from '../data/index.js'
import { sample } from '../utils/shuffle.js'
import { getProgress, saveHighScore, saveProgress, syncWrongAfterSession, unlockAchievements } from '../utils/storage.js'
import { evaluateAchievements } from '../utils/achievements.js'
import { getTitle, studyAdvice, toScore } from '../utils/score.js'
import { getMrnaRopeLift, MRNA_LIFT_DURATION } from '../utils/mrnaMotion.js'
import DnaCanvasStage, { getEntryTransform, supportsDnaCanvas } from '../components/DnaCanvasStage.jsx'

const BASES = ['A', 'T', 'C', 'G']
const SEQ = ['A', 'C', 'T', 'G', 'A', 'T', 'C', 'G', 'T', 'A']
const DNA_COMP = { A: 'T', T: 'A', C: 'G', G: 'C' }
const MRNA_COMP = { A: 'A', T: 'U', C: 'C', G: 'G' }
const RUNG_PER_LEVEL = 6
const PITCH = 60
const AUTO_ADVANCE_MS = 900
const ENTRY_TO_SELECT_MS = 1180
const EXTRACT_TO_TRANSCRIBE_MS = 360
const STAGE_EXIT_MS = 260
const QUESTION_EXIT_MS = 210
const REWIND_MS = 1000

const BASE_COLORS = {
  A: '#ff5567',
  T: '#3ea8ff',
  C: '#2fe39a',
  G: '#ffce4a',
}

const BASE_NAME = {
  A: '腺嘌呤',
  T: '胸腺嘧啶',
  C: '胞嘧啶',
  G: '鸟嘌呤',
}

const LEVEL_EN = [
  'Life Needs Cells',
  'Cell Diversity',
  'Elements And Compounds',
  'Water And Salts',
  'Sugars And Lipids',
  'Protein Builder',
  'Nucleic Acid Code',
  'Membrane Gate',
  'Organelle Network',
  'Nucleus Control',
  'Passive Transport',
  'Active Transport',
  'Enzyme Catalyst',
  'ATP Currency',
  'Cellular Respiration',
  'Photosynthesis',
  'Cell Proliferation',
  'Cell Differentiation',
  'Cell Aging And Death',
]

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

function pad2(index) {
  return String(index + 1).padStart(2, '0')
}

function formatElapsed(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

function formatReviewOption(question, option) {
  if (!option) return '未作答'
  const optionIndex = question?.options?.indexOf(option) ?? -1
  const prefix = optionIndex >= 0 ? `${String.fromCharCode(65 + optionIndex)}. ` : ''
  return `${prefix}${option}`
}

function positiveModulo(value, size) {
  if (!size) return 0
  return ((value % size) + size) % size
}

function wrapLevelIndex(value, size) {
  if (!size) return 0
  return positiveModulo(value, size)
}

function nearestLoopDelta(target, center, size) {
  if (!size) return 0
  let delta = target - center
  const half = size / 2
  if (delta > half) delta -= size
  if (delta < -half) delta += size
  return delta
}

function levelDeck() {
  let globalIndex = 0
  return chapters.flatMap((chapter) =>
    chapter.levels.map((level) => {
      const item = {
        chapterId: chapter.id,
        chapterTitle: chapter.title,
        levelId: level.id,
        name: level.title,
        en: LEVEL_EN[globalIndex] || chapter.title,
        order: level.order,
        chapterOrder: chapter.order,
        base: BASES[globalIndex % BASES.length],
      }
      globalIndex += 1
      return item
    })
  )
}

function useViewport() {
  const [size, setSize] = useState(() => ({
    w: typeof window === 'undefined' ? 1280 : window.innerWidth,
    h: typeof window === 'undefined' ? 800 : window.innerHeight,
  }))

  useEffect(() => {
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight })
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  return size
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => (
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ))

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = (event) => setReduced(event.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  return reduced
}

function baseShape(letter, dir, bw, bh) {
  const round = letter === 'C' || letter === 'G'
  const purine = letter === 'A' || letter === 'G'
  const dp = Math.min(46, (bw / 2 / bh) * 100)

  if (round) {
    const arc = []
    for (let k = 0; k <= 6; k += 1) {
      const th = Math.PI * k / 6
      const cx = 50 + 50 * Math.cos(th)
      const s = Math.sin(th)
      const y = purine
        ? (dir === 'down' ? (100 - dp) + dp * s : dp - dp * s)
        : (dir === 'down' ? 100 - dp * s : dp * s)
      arc.push(`${cx.toFixed(1)}% ${y.toFixed(1)}%`)
    }
    const pts = purine
      ? (dir === 'down' ? ['0% 0%', '100% 0%', ...arc] : ['0% 100%', '100% 100%', ...arc])
      : (dir === 'down' ? ['0% 0%', '100% 0%', ...arc] : [...arc, '0% 100%', '100% 100%'])
    return { clipPath: `polygon(${pts.join(',')})`, borderRadius: '2px' }
  }

  if (purine) {
    return {
      clipPath: dir === 'down'
        ? `polygon(0 0,100% 0,100% ${100 - dp}%,50% 100%,0 ${100 - dp}%)`
        : `polygon(50% 0,100% ${dp}%,100% 100%,0 100%,0 ${dp}%)`,
      borderRadius: '2px',
    }
  }

  return {
    clipPath: dir === 'down'
      ? `polygon(0 0,100% 0,100% 100%,50% ${100 - dp}%,0 100%)`
      : `polygon(0 0,50% ${dp}%,100% 0,100% 100%,0 100%)`,
    borderRadius: '2px',
  }
}

function glassBtn(accent = '#8fb4e6', opts = {}) {
  const glassRim = [
    'inset 2px 2px 0.5px -2.5px rgba(255,255,255,.6)',
    'inset -2px -2px 0.5px -2.5px rgba(255,255,255,.85)',
    'inset 1px 1px 1px -0.5px rgba(255,255,255,.5)',
    'inset -1px -1px 1px -0.5px rgba(255,255,255,.5)',
    'inset 0 0 6px 6px rgba(255,255,255,.07)',
    'inset 0 0 2px 2px rgba(255,255,255,.05)',
  ].join(', ')

  return {
    position: 'relative',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '10px',
    padding: opts.padding || '15px 36px',
    borderRadius: '999px',
    border: `1px solid ${accent}55`,
    background: `linear-gradient(180deg, ${accent}33, ${accent}15)`,
    color: opts.color || '#eaf4ff',
    fontSize: opts.fontSize || '16px',
    fontWeight: 500,
    letterSpacing: '.1em',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
    backdropFilter: 'blur(7px)',
    WebkitBackdropFilter: 'blur(7px)',
    boxShadow: `0 0 28px ${accent}3a, 0 3px 9px rgba(0,0,0,.3), ${glassRim}`,
    transition: 'all .3s ease',
  }
}

function buildHelix({ levels, viewport, mobile, scrollI, doUnwind, spinning, extracting }) {
  const sp = mobile ? 30 : 35
  const nodeGap = sp * RUNG_PER_LEVEL
  const n = levels.length
  const loopRungs = Math.max(1, n * RUNG_PER_LEVEL)
  const baseR = doUnwind ? (mobile ? 34 : 46) : (mobile ? 58 : 78)
  const w0 = nodeGap * (mobile ? 0.35 : 0.4)
  const wBand = mobile ? 150 : 200
  const lim = viewport.w * (mobile ? 0.84 : 0.88)
  const entryTail = mobile ? 38 : 46
  const ribbonStep = doUnwind ? (mobile ? 0.42 : 0.36) : (mobile ? 0.55 : 0.42)
  const glowScale = mobile ? 0.68 : 0.78
  const entryFacing = spinning && !doUnwind
  // 入口主轴使用饱和曲线，远端不会因二次曲线而突然折走；选关仍保持直线。
  const entryArcDepth = mobile ? 104 : 220
  const entryArcSpan = mobile ? 680 : 1220
  const arcY = (xx) => {
    if (!entryFacing) return 0
    const ratio = Math.abs(xx) / entryArcSpan
    return -entryArcDepth * (1 - 1 / (1 + ratio * ratio))
  }
  let lo
  let hi

  if (doUnwind) {
    const screenR = Math.ceil(lim / sp) + 3
    lo = Math.floor(scrollI) - screenR
    hi = Math.ceil(scrollI) + screenR
  } else {
    lo = -entryTail
    hi = (n - 1) * RUNG_PER_LEVEL + 3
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
    if (!entryFacing) return { t: 0, scale: 1, opacity: 1, blur: 0, glow: 1 }
    const t = smootherStep(((-x) - entryFarStart) / entryFadeSpan)
    return {
      t,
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
    : x < -lim - padding || x > lim + padding
  const axisAtX = (x) => {
    if (!entryFacing || x <= entryTurnStart) {
      const axisX = entryAxisXAtX(x)
      return {
        x: axisX,
        y: arcY(axisX),
        z: 0,
        yaw: 0,
      }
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

  const uOf = (i) => doUnwind ? smoothStep(1 - (Math.abs((i - scrollI) * sp) - w0) / wBand) : 0
  const phaseStep = 0.125
  const phaseTable = []
  let phaseValue = 0
  for (let i = lo; i <= hi + 1; i += phaseStep) {
    phaseTable.push(phaseValue)
    const sampleI = i + phaseStep / 2
    phaseValue += PITCH * (1 - uOf(sampleI)) * phaseStep
  }

  const phaseRaw = (i) => {
    const k = (i - lo) / phaseStep
    const k0 = Math.floor(k)
    const f = k - k0
    const a = phaseTable[k0] ?? 0
    const b = phaseTable[k0 + 1] ?? a
    return a + (b - a) * f
  }
  const centerPhase = phaseRaw(scrollI)
  const phaseOf = (i) => phaseRaw(i) - centerPhase
  const nodePoint = (i, sign) => {
    const x = (i - scrollI) * sp
    const u = uOf(i)
    const visual = visualAtX(x)
    const r = baseR * (1 + 1.15 * u) * visual.radiusScale
    const a = phaseOf(i) * Math.PI / 180
    const axis = axisAtX(x)
    return {
      x: axis.x - sign * r * Math.sin(a) * Math.sin(axis.yaw),
      y: axis.y + sign * r * Math.cos(a),
      z: axis.z + sign * r * Math.sin(a) * Math.cos(axis.yaw),
    }
  }

  const ribH = mobile ? 6 : 7
  const items = []
  let key = 0

  for (let i = lo; i <= hi; i += 1) {
    const x = (i - scrollI) * sp
    if (outsideVisibleRange(x)) continue
    const u = doUnwind ? smoothStep(1 - (Math.abs(x) - w0) / wBand) : 0
    const visual = visualAtX(x)
    const r = baseR * (1 + 1.15 * u) * visual.radiusScale
    const angle = phaseOf(i)
    const sinA = Math.sin(angle * Math.PI / 180)
    const loopI = doUnwind ? positiveModulo(i, loopRungs) : i
    const rungInLevel = positiveModulo(loopI, RUNG_PER_LEVEL)
    const levelIndex = Math.floor(loopI / RUNG_PER_LEVEL)
    const lb = SEQ[positiveModulo(loopI, SEQ.length)]
    const rb = DNA_COMP[lb]
    const lc = BASE_COLORS[lb]
    const rc = BASE_COLORS[rb]
    const detailScale = 0.74 + 0.26 * visual.scale
    const bw = (mobile ? 7 : 9) * detailScale
    const cgap = -bw / 2
    const half = (baseR * (1 - 0.52 * u) - cgap / 2) * visual.radiusScale
    const isLevel = doUnwind
      ? rungInLevel === 0 && levelIndex < n
      : rungInLevel === 0 && i >= 0 && i / RUNG_PER_LEVEL < n
    const bgK = isLevel ? 1.5 : 1
    const bOp = isLevel ? Math.min(1, 0.92 - 0.12 * u + 0.15) : 0.92 - 0.12 * u
    const topY = -r + half / 2
    const botY = r - half / 2
    const axis = axisAtX(x)
    const axisYaw = axis.yaw * 180 / Math.PI
    const depthK = sinA * Math.cos(axis.yaw)
    const tf = `translate3d(${axis.x}px,${axis.y}px,${axis.z}px) rotateY(${-axisYaw}deg) rotateX(${angle}deg) `
    const topShape = baseShape(lb, 'down', bw, half)
    const botShape = baseShape(rb, 'up', bw, half)

    items.push({
      z: axis.z + topY * depthK,
      el: (
        <div
          key={`k${key++}`}
          style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            width: bw,
            height: half,
            marginLeft: -bw / 2,
            marginTop: -half / 2,
            transform: `${tf}translateY(${topY}px)`,
            background: isLevel ? `linear-gradient(180deg, ${lc}, ${lc}99)` : `linear-gradient(180deg, ${lc}, ${lc}55)`,
            boxShadow: `0 0 ${Math.max(1, Math.round(7 * bgK * glowScale * (0.55 + 0.45 * visual.glow) + visual.blur * 1.8))}px ${lc}${isLevel ? 'cc' : '88'}`,
            opacity: bOp * visual.opacity,
            ...topShape,
          }}
        />
      ),
    })
    items.push({
      z: axis.z + botY * depthK,
      el: (
        <div
          key={`k${key++}`}
          style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            width: bw,
            height: half,
            marginLeft: -bw / 2,
            marginTop: -half / 2,
            transform: `${tf}translateY(${botY}px)`,
            background: isLevel ? `linear-gradient(0deg, ${rc}, ${rc}99)` : `linear-gradient(0deg, ${rc}, ${rc}55)`,
            boxShadow: `0 0 ${Math.max(1, Math.round(7 * bgK * glowScale * (0.55 + 0.45 * visual.glow) + visual.blur * 1.8))}px ${rc}${isLevel ? 'cc' : '88'}`,
            opacity: bOp * visual.opacity,
            ...botShape,
          }}
        />
      ),
    })
    const dotSize = 10 * detailScale
    items.push({
      z: axis.z - r * depthK,
      el: (
        <div
          key={`k${key++}`}
          style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            width: dotSize,
            height: dotSize,
            marginLeft: -dotSize / 2,
            marginTop: -dotSize / 2,
            transform: `${tf}translateY(${-r}px)`,
            borderRadius: '50%',
            background: 'radial-gradient(circle at 35% 30%, #fff, #bfe0ff)',
            boxShadow: `0 0 ${Math.max(1, Math.round(9 * glowScale * (0.55 + 0.45 * visual.glow) + visual.blur * 2))}px #8fc8ff`,
            opacity: visual.opacity,
          }}
        />
      ),
    })
    items.push({
      z: axis.z + r * depthK,
      el: (
        <div
          key={`k${key++}`}
          style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            width: dotSize,
            height: dotSize,
            marginLeft: -dotSize / 2,
            marginTop: -dotSize / 2,
            transform: `${tf}translateY(${r}px)`,
            borderRadius: '50%',
            background: 'radial-gradient(circle at 35% 30%, #fff, #d9c6ff)',
            boxShadow: `0 0 ${Math.max(1, Math.round(9 * glowScale * (0.55 + 0.45 * visual.glow) + visual.blur * 2))}px #bfa0ff`,
            opacity: visual.opacity,
          }}
        />
      ),
    })
  }

  for (const sign of [-1, 1]) {
    const col = sign < 0 ? '#bfe0ff' : '#d9c6ff'
    const glow = sign < 0 ? '#8fc8ff' : '#bfa0ff'
    for (let i = lo; i < hi; i += ribbonStep) {
      const x0 = (i - scrollI) * sp
      if (outsideVisibleRange(x0, sp)) continue
      const visual = visualAtX(x0)
      const p0 = nodePoint(i, sign)
      const p1 = nodePoint(i + ribbonStep, sign)
      const dx = p1.x - p0.x
      const dy = p1.y - p0.y
      const dz = p1.z - p0.z
      const length = Math.sqrt(dx * dx + dy * dy + dz * dz)
      const yaw = Math.atan2(-dz, dx) * 180 / Math.PI
      const elev = Math.asin(dy / length) * 180 / Math.PI
      const strandH = ribH * (0.72 + 0.28 * visual.scale)
      items.push({
        z: p0.z,
        el: (
          <div
            key={`k${key++}`}
            style={{
              position: 'absolute',
              left: '50%',
              top: '50%',
              width: length + 1.2,
              height: strandH,
              marginTop: -strandH / 2,
              transformOrigin: '0 50%',
              transform: `translate3d(${p0.x}px,${p0.y}px,${p0.z}px) rotateY(${yaw}deg) rotateZ(${elev}deg)`,
              background: `linear-gradient(180deg, #ffffff, ${col} 45%, ${col}66)`,
              borderRadius: strandH,
              boxShadow: `0 0 ${Math.max(1, Math.round(9 * glowScale * (0.55 + 0.45 * visual.glow) + visual.blur * 2))}px ${glow}99, inset 0 0 3px #fff`,
              opacity: visual.opacity,
            }}
          />
        ),
      })
    }
  }

  const groupStyle = spinning
    ? {
        position: 'absolute',
        left: 0,
        top: 0,
        width: 0,
        height: 0,
        transformStyle: 'preserve-3d',
        transform: 'rotateX(8deg)',
        animation: 'dna-spinx 4.2s linear infinite',
      }
    : {
        position: 'absolute',
        left: 0,
        top: 0,
        width: 0,
        height: 0,
        transformStyle: 'preserve-3d',
        transform: 'rotateX(0deg)',
      }

  return (
    <div style={{ ...groupStyle, opacity: extracting ? 0 : 1, transition: 'opacity .3s ease' }}>
      {items.sort((a, b) => a.z - b.z).map((item) => item.el)}
    </div>
  )
}

function buildMrna({
  phase,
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
  mrnaLiftProgress,
  dnaBack,
}) {
  const show = phase === 'transcribe' || phase === 'question' || phase === 'result' || phase === 'rewind'
  if (!show) return null

  const sp = mobile ? 30 : 35
  const scaleF = mobile ? 1 : 1.04
  const gap = sp * scaleF
  const span = txSpan || Math.ceil((viewport.w + 6 * gap) / gap) + 4
  const j0 = selectedIndex * RUNG_PER_LEVEL
  const tyM = bandY + (mobile ? 26 : 38)
  const headerY = mobile ? 98 : 122
  const barH = mobile ? 20 : 26
  const isTrans = phase === 'transcribe'
  const offLeft = -(2.5 * gap)
  const localScroll = isTrans ? txScroll : (txScrollEnd || span)
  const mScroll = j0 + localScroll
  const sx0 = cx + (j0 - mScroll) * gap
  const shiftX = offLeft - sx0
  const liftY = headerY - tyM
  const liftTimeline = isTrans ? 0 : mrnaLiftProgress
  const wpFull = mobile ? 2.6 : 3.2
  const wpRungs = wpFull * Math.min(1, (txScroll || 0) / (wpFull + 0.8))
  const kids = []
  const backbonePoints = []
  const b2c = { A: BASE_COLORS.A, U: BASE_COLORS.T, C: BASE_COLORS.C, G: BASE_COLORS.G }
  let minX = Infinity
  let maxX = -Infinity

  for (let j = j0; j <= j0 + span; j += 1) {
    const d = mScroll - j + wpRungs
    if (isTrans && d < 0) continue
    const baseX = cx + (j - mScroll) * gap
    const ropeLift = isTrans
      ? { progress: 0, xProgress: 0, waveY: 0 }
      : getMrnaRopeLift(j, j0, span, liftTimeline, mobile)
    const sx = baseX + shiftX * ropeLift.xProgress
    const t = isTrans ? clamp(d / 0.55, 0, 1) : 1
    const yOff = isTrans ? (1 - t) * (mobile ? 72 : 88) : 0
    const op = isTrans ? Math.min(1, 0.1 + t * 1.6) : 1
    const docked = isTrans ? t >= 1 : true
    const sy = tyM + liftY * ropeLift.progress + ropeLift.waveY + yOff

    if (sx >= -90 && sx <= viewport.w + 170) {
      const dnab = SEQ[((j % SEQ.length) + SEQ.length) % SEQ.length]
      const blet = MRNA_COMP[dnab]
      const col = b2c[blet]
      const mbw = mobile ? 7 : 9
      const sh = baseShape(blet, 'down', mbw, barH)
      kids.push(
        <div
          key={`n${j}`}
          style={{
            position: 'absolute',
            left: sx,
            top: sy,
            marginLeft: -mbw / 2,
            width: mbw,
            height: barH,
            opacity: op,
            background: `linear-gradient(0deg, ${col}, ${col}55)`,
            boxShadow: `0 0 10px ${col}cc`,
            ...sh,
          }}
        />
      )
      kids.push(
        <div
          key={`b${j}`}
          style={{
            position: 'absolute',
            left: sx,
            top: sy,
            marginLeft: -5,
            marginTop: -5,
            width: 10,
            height: 10,
            borderRadius: '50%',
            opacity: op,
            background: 'radial-gradient(circle at 35% 30%, #fff, #d9c6ff)',
            boxShadow: '0 0 9px #bfa0ff',
          }}
        />
      )
    }

    if (docked) {
      minX = Math.min(minX, sx)
      maxX = Math.max(maxX, sx)
      backbonePoints.push({ x: sx, y: sy, opacity: op })
    }
  }

  if (isTrans && maxX > minX) {
    const rh2 = mobile ? 6 : 7
    kids.unshift(
      <div
        key="bb"
        style={{
          position: 'absolute',
          left: minX,
          top: tyM,
          width: maxX - minX,
          height: rh2,
          marginTop: -rh2 / 2,
          borderRadius: rh2,
          background: 'linear-gradient(180deg, #ffffff, #d9c6ff 45%, #d9c6ff66)',
          boxShadow: '0 0 9px #bfa0ffaa, inset 0 0 4px #fff',
        }}
      />
    )
  } else if (!isTrans) {
    const backboneKids = []
    const rh2 = mobile ? 6 : 7
    for (let index = 0; index + 1 < backbonePoints.length; index += 1) {
      const from = backbonePoints[index]
      const to = backbonePoints[index + 1]
      if ((from.x < -180 && to.x < -180) || (from.x > viewport.w + 220 && to.x > viewport.w + 220)) continue
      const dx = to.x - from.x
      const dy = to.y - from.y
      const length = Math.sqrt(dx * dx + dy * dy)
      const angle = Math.atan2(dy, dx) * 180 / Math.PI
      backboneKids.push(
        <div
          key={`bb${index}`}
          style={{
            position: 'absolute',
            left: from.x,
            top: from.y,
            width: length,
            height: rh2,
            marginTop: -rh2 / 2,
            borderRadius: rh2,
            transformOrigin: '0 50%',
            transform: `rotate(${angle}deg)`,
            opacity: Math.min(from.opacity, to.opacity),
            background: 'linear-gradient(180deg, #ffffff, #d9c6ff 45%, #d9c6ff66)',
            boxShadow: '0 0 9px #bfa0ffaa, inset 0 0 4px #fff',
          }}
        />
      )
    }
    kids.unshift(...backboneKids)
  }

  if (!isTrans) {
    const prog = qIndex + (answered ? 1 : 0)
    const startCodonBase = 4
    const jR = j0 + startCodonBase + prog * 3
    const rx = cx + (jR - mScroll) * gap
    const ribosomeLift = getMrnaRopeLift(jR, j0, span, liftTimeline, mobile)
    const ribosomeShiftX = shiftX * ribosomeLift.xProgress
    const ribosomeShiftY = liftY * ribosomeLift.progress + ribosomeLift.waveY
    const aaPal = ['#ffb24a', '#ff8d5a', '#ffd24a', '#ff7a9c', '#c79bff', '#7fd4ff', '#6fe0a0']
    const pep = []

    for (let k = 0; k < prog; k += 1) {
      const back = prog - k
      const seed = k * 127.1 + 311.7
      const jx = Math.sin(seed) * (mobile ? 7 : 9)
      const jy = Math.cos(seed * 1.7) * (mobile ? 7 : 9)
      const stepX = mobile ? 30 : 40
      const rise = (mobile ? 50 : 66) * (1 - Math.exp(-back / 2.4))
      const sag = (mobile ? 14 : 20) * Math.max(0, 1 - Math.exp(-(back - 1) / 3))
      pep.push({
        ax: rx - 8 - back * stepX + jx,
        ay: tyM - 10 - rise + sag + jy,
        col: aaPal[k % aaPal.length],
        newest: k === prog - 1,
      })
    }

    const pepKids = []
    for (let k = 0; k + 1 < pep.length; k += 1) {
      const p = pep[k]
      const q = pep[k + 1]
      const dx = q.ax - p.ax
      const dy = q.ay - p.ay
      const len = Math.sqrt(dx * dx + dy * dy)
      const ang = Math.atan2(dy, dx) * 180 / Math.PI
      pepKids.push(
        <div
          key={`lk${k}`}
          style={{
            position: 'absolute',
            left: p.ax,
            top: p.ay,
            width: len,
            height: 3,
            marginTop: -1.5,
            transformOrigin: '0 50%',
            transform: `rotate(${ang}deg)`,
            transition: 'left .55s cubic-bezier(.34,.04,.2,1), top .55s cubic-bezier(.34,.04,.2,1), width .55s, transform .55s',
          }}
        >
          <div
            style={{
              width: '100%',
              height: '100%',
              borderRadius: 2,
              transformOrigin: '0 50%',
              background: `linear-gradient(90deg, ${p.col}cc, rgba(200,220,255,.5))`,
              boxShadow: '0 0 6px rgba(180,210,255,.5)',
              animation: 'dna-bond-grow .5s cubic-bezier(.34,.04,.2,1) .18s both',
            }}
          />
        </div>
      )
    }
    for (let k = 0; k < pep.length; k += 1) {
      const p = pep[k]
      const ar = (mobile ? 9 : 11) + (p.newest ? 2 : 0)
      pepKids.push(
        <div
          key={`aa${k}`}
          style={{
            position: 'absolute',
            left: p.ax,
            top: p.ay,
            width: ar * 2,
            height: ar * 2,
            marginLeft: -ar,
            marginTop: -ar,
            borderRadius: '50%',
            background: `radial-gradient(circle at 34% 28%, #fff, ${p.col} 60%, ${p.col}aa)`,
            border: `1px solid ${p.col}`,
            boxShadow: `0 0 14px ${p.col}cc`,
            transition: 'left .55s cubic-bezier(.34,.04,.2,1), top .55s cubic-bezier(.34,.04,.2,1)',
          }}
        />
      )
    }

    const chainAnchorX = rx - 6
    const chainAnchorY = tyM - 6
    const transKids = [
      <div
        key="pep"
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          transformOrigin: `${chainAnchorX}px ${chainAnchorY}px`,
          animation: 'dna-aa-sway 4.2s ease-in-out infinite',
        }}
      >
        {pepKids}
      </div>,
    ]
    const rw = mobile ? 80 : 104
    const rh = mobile ? 70 : 90
    const riboBase = { position: 'absolute', left: rx, transition: 'left .6s cubic-bezier(.34,.04,.2,1)' }
    transKids.push(
      <div
        key="riboL"
        style={{
          ...riboBase,
          top: tyM - rh * 0.46,
          width: rw,
          height: rh,
          marginLeft: -rw / 2,
          borderRadius: '48% 48% 46% 46%',
          background: 'radial-gradient(60% 60% at 42% 36%, rgba(150,200,255,.32), rgba(90,130,200,.2) 70%, rgba(60,90,150,.14))',
          border: '1px solid rgba(150,190,255,.3)',
          boxShadow: '0 0 30px rgba(90,150,240,.28), inset 0 6px 22px rgba(190,220,255,.18)',
          backdropFilter: 'blur(2px)',
        }}
      />,
      <div
        key="riboS"
        style={{
          ...riboBase,
          top: tyM - rh * 0.92,
          width: rw * 0.62,
          height: rh * 0.5,
          marginLeft: -rw * 0.31,
          borderRadius: '50%',
          background: 'radial-gradient(60% 60% at 42% 36%, rgba(160,205,255,.34), rgba(95,135,205,.2) 72%)',
          border: '1px solid rgba(150,190,255,.3)',
          boxShadow: '0 0 22px rgba(90,150,240,.24)',
        }}
      />
    )
    kids.push(
      <div
        key="trans"
        style={{
          position: 'absolute',
          left: ribosomeShiftX,
          top: ribosomeShiftY,
          transformOrigin: `0px ${tyM}px`,
          transform: 'scaleY(-1)',
        }}
      >
        {transKids}
      </div>
    )
  }

  const mrnaOpacity = phase === 'rewind' && dnaBack ? 0 : 1
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 2,
        pointerEvents: 'none',
        opacity: mrnaOpacity,
        transform: 'translateZ(0)',
        transition: 'opacity .8s ease',
      }}
    >
      {kids}
    </div>
  )
}

function ChapterCrossfade({ index, children, style }) {
  const [displayIndex, setDisplayIndex] = useState(index)
  const [visible, setVisible] = useState(true)
  const latestIndex = useRef(index)

  useEffect(() => {
    latestIndex.current = index
    if (index === displayIndex) return undefined
    setVisible(false)
    const timer = window.setTimeout(() => {
      setDisplayIndex(latestIndex.current)
      setVisible(true)
    }, 140)
    return () => window.clearTimeout(timer)
  }, [displayIndex, index])

  return (
    <div
      style={{
        ...style,
        opacity: visible ? 1 : 0,
        transition: 'opacity .16s ease',
        pointerEvents: visible ? 'auto' : 'none',
      }}
    >
      {children(displayIndex)}
    </div>
  )
}

function QuizOptions({ question, chosen, answered, onChoose, mobile }) {
  const letters = ['A', 'B', 'C', 'D', 'E', 'F']
  return (
    <div style={{ display: 'grid', gridTemplateColumns: mobile ? '1fr' : '1fr 1fr', gap: mobile ? 9 : 12 }}>
      {question.options.map((option, index) => {
        const isCorrect = option === question.answer
        const isChosen = option === chosen
        let state = 'idle'
        if (answered) state = isCorrect ? 'correct' : isChosen ? 'wrong' : 'dim'

        const style = {
          display: 'flex',
          alignItems: 'center',
          gap: 14,
          width: '100%',
          padding: mobile ? '13px 14px' : '17px 20px',
          borderRadius: 15,
          cursor: answered ? 'default' : 'pointer',
          transition: 'all .3s ease',
          background: 'rgba(255,255,255,.035)',
          border: '1px solid rgba(120,150,200,.16)',
          fontSize: mobile ? 15 : 16,
          color: '#dfe9fb',
          fontFamily: '"Noto Sans SC", "Microsoft YaHei", sans-serif',
          textAlign: 'left',
          lineHeight: 1.5,
          opacity: state === 'dim' ? 0.45 : 1,
        }
        let badgeBg = 'rgba(120,150,200,.16)'
        let badgeColor = '#aab9d4'
        let mark = ''
        let markColor = 'transparent'

        if (state === 'correct') {
          style.border = '1.5px solid #2fe39a'
          style.background = 'rgba(47,227,154,.12)'
          style.boxShadow = '0 0 26px rgba(47,227,154,.22)'
          badgeBg = '#2fe39a'
          badgeColor = '#04130c'
          mark = '✓'
          markColor = '#2fe39a'
        } else if (state === 'wrong') {
          style.border = '1.5px solid #ff5567'
          style.background = 'rgba(255,85,103,.1)'
          badgeBg = '#ff5567'
          badgeColor = '#1a0507'
          mark = '✕'
          markColor = '#ff5567'
        }

        return (
          <button
            key={`${question.id}-${option}`}
            type="button"
            className="dna-option-btn"
            style={style}
            disabled={answered}
            onClick={() => onChoose(option)}
          >
            <span
              style={{
                width: 30,
                height: 30,
                borderRadius: 9,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontFamily: '"Space Grotesk", "Segoe UI", sans-serif',
                fontWeight: 600,
                fontSize: 15,
                background: badgeBg,
                color: badgeColor,
                flex: 'none',
                transition: 'all .3s',
              }}
            >
              {letters[index] || index + 1}
            </span>
            <span style={{ flex: 1, textAlign: 'left', overflowWrap: 'anywhere' }}>{option}</span>
            <span style={{ color: markColor, fontWeight: 700, fontSize: 17, flex: 'none' }}>{mark}</span>
          </button>
        )
      })}
    </div>
  )
}

export default function DnaReviewGame() {
  const viewport = useViewport()
  const reducedMotion = useReducedMotion()
  const levels = useMemo(() => levelDeck(), [])
  const canvasRenderer = useMemo(() => supportsDnaCanvas(), [])
  const timers = useRef([])
  const rafs = useRef([])
  const dragFrame = useRef(null)
  const autoAdvanceRef = useRef(null)
  const questionExitRef = useRef(null)
  const quizStartedAtRef = useRef(null)
  const pendingDragDelta = useRef(0)
  const lastTxPaint = useRef(0)
  const lastMrnaLiftPaint = useRef(0)
  const mrnaLiftFrame = useRef(null)
  const mrnaLiftProgressRef = useRef(0)
  const drag = useRef({ startX: 0, startY: 0, moved: false })
  const dragDeltaRef = useRef(0)
  const selectedIndexRef = useRef(0)
  const [phase, setPhase] = useState('entry')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [dragDelta, setDragDelta] = useState(0)
  const [dragging, setDragging] = useState(false)
  const [extracting, setExtracting] = useState(false)
  const [extractStartDelta, setExtractStartDelta] = useState(0)
  const [txScroll, setTxScroll] = useState(0)
  const [txFade, setTxFade] = useState(false)
  const [txSpan, setTxSpan] = useState(0)
  const [txScrollEnd, setTxScrollEnd] = useState(0)
  const [txDuration, setTxDuration] = useState(0)
  const [mrnaLiftProgress, setMrnaLiftProgress] = useState(0)
  const [keepMrnaDocked, setKeepMrnaDocked] = useState(false)
  const [dnaBack, setDnaBack] = useState(false)
  const [quizQuestions, setQuizQuestions] = useState([])
  const [qIndex, setQIndex] = useState(0)
  const [answer, setAnswer] = useState(null)
  const [answered, setAnswered] = useState(false)
  const [score, setScore] = useState(0)
  const [streak, setStreak] = useState(0)
  const [maxCombo, setMaxCombo] = useState(0)
  const [wrongAnswers, setWrongAnswers] = useState([])
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [elapsedMs, setElapsedMs] = useState(0)
  const [questionLeaving, setQuestionLeaving] = useState(false)
  const [questionStageLeaving, setQuestionStageLeaving] = useState(false)
  const [resultLeaving, setResultLeaving] = useState(false)
  const [showWrongReview, setShowWrongReview] = useState(false)

  const mobile = viewport.w < 860
  const sp = mobile ? 30 : 35
  const nodeGap = sp * RUNG_PER_LEVEL
  const cx = mobile ? viewport.w / 2 : viewport.w * 0.3
  const bandY = mobile ? viewport.h * 0.4 : viewport.h * 0.5
  // 主页 DNA 随屏幕宽度等比缩放(以 1440 为基准),让透视和大小在任何分辨率下比例一致,不再"偏"。
  const entryK = Math.min(1.7, Math.max(0.62, viewport.w / 1440))
  const entryTransform = useMemo(
    () => getEntryTransform(viewport, mobile, entryK),
    [entryK, mobile, viewport]
  )
  const selectedLevel = levels[selectedIndex] || levels[0]
  const visualIndex = phase === 'select'
    ? wrapLevelIndex(Math.round((selectedIndex * RUNG_PER_LEVEL - dragDelta / sp) / RUNG_PER_LEVEL), levels.length)
    : selectedIndex
  const visualLevel = levels[visualIndex] || selectedLevel
  const currentQuestion = quizQuestions[qIndex]
  const wrongReviewItems = useMemo(() => {
    const questionById = new Map(quizQuestions.map((question) => [question.id, question]))
    return wrongAnswers
      .map((record) => ({ record, question: questionById.get(record.questionId) }))
      .filter((item) => item.question)
  }, [quizQuestions, wrongAnswers])
  const totalQuestions = quizQuestions.length || 5
  const progress = ((qIndex + (answered ? 1 : 0)) / totalQuestions) * 100
  const isTranscribe = phase === 'transcribe'

  useEffect(() => {
    return () => {
      timers.current.forEach((timer) => clearTimeout(timer))
      rafs.current.forEach((raf) => cancelAnimationFrame(raf))
      if (dragFrame.current) cancelAnimationFrame(dragFrame.current)
      if (autoAdvanceRef.current) clearTimeout(autoAdvanceRef.current)
      if (questionExitRef.current) clearTimeout(questionExitRef.current)
      timers.current = []
      rafs.current = []
      dragFrame.current = null
      autoAdvanceRef.current = null
      questionExitRef.current = null
    }
  }, [])

  useEffect(() => {
    if (phase !== 'question' || !quizQuestions.length) return undefined
    if (quizStartedAtRef.current == null) quizStartedAtRef.current = performance.now()

    const tick = () => {
      const nextMs = performance.now() - quizStartedAtRef.current
      setElapsedMs(nextMs)
      setElapsedSeconds(Math.floor(nextMs / 1000))
    }
    tick()
    const interval = window.setInterval(tick, 250)
    return () => window.clearInterval(interval)
  }, [phase, quizQuestions.length])

  useEffect(() => {
    const onMove = (event) => {
      if (!dragging) return
      const delta = event.clientX - drag.current.startX
      if (Math.abs(delta) > 4) drag.current.moved = true
      pendingDragDelta.current = delta
      if (dragFrame.current == null) {
        dragFrame.current = requestAnimationFrame(() => {
          applyDragDelta(pendingDragDelta.current)
          dragFrame.current = null
        })
      }
    }
    const onUp = () => endDrag()

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
  }, [dragging, selectedIndex, nodeGap, levels.length])

  function setTimer(callback, ms) {
    const timer = setTimeout(() => {
      timers.current = timers.current.filter((item) => item !== timer)
      callback()
    }, ms)
    timers.current.push(timer)
    return timer
  }

  function queueRaf(callback) {
    const raf = requestAnimationFrame((time) => {
      rafs.current = rafs.current.filter((item) => item !== raf)
      callback(time)
    })
    rafs.current.push(raf)
    return raf
  }

  function applyMrnaLiftProgress(value) {
    const next = clamp(value, 0, 1)
    mrnaLiftProgressRef.current = next
    setMrnaLiftProgress(next)
  }

  function animateMrnaLift(to, duration = MRNA_LIFT_DURATION) {
    if (mrnaLiftFrame.current != null) {
      cancelAnimationFrame(mrnaLiftFrame.current)
      rafs.current = rafs.current.filter((item) => item !== mrnaLiftFrame.current)
      mrnaLiftFrame.current = null
    }

    const from = mrnaLiftProgressRef.current
    if (canvasRenderer || reducedMotion || duration <= 0 || Math.abs(to - from) < 0.001) {
      applyMrnaLiftProgress(to)
      return
    }

    const startedAt = performance.now()
    lastMrnaLiftPaint.current = 0
    const step = (now) => {
      mrnaLiftFrame.current = null
      const progress = clamp((now - startedAt) / duration, 0, 1)
      if (now - lastMrnaLiftPaint.current >= (mobile ? 32 : 24) || progress >= 1) {
        applyMrnaLiftProgress(lerp(from, to, progress))
        lastMrnaLiftPaint.current = now
      }
      if (progress < 1) mrnaLiftFrame.current = queueRaf(step)
    }
    mrnaLiftFrame.current = queueRaf(step)
  }

  function applyDragDelta(value) {
    dragDeltaRef.current = value
    setDragDelta(value)
  }

  function applySelectedIndex(value) {
    selectedIndexRef.current = value
    setSelectedIndex(value)
  }

  function enterSelect() {
    if (phase !== 'entry') return
    if (reducedMotion) {
      setPhase('select')
      return
    }
    setPhase('entryToSelect')
    setTimer(() => setPhase('select'), ENTRY_TO_SELECT_MS)
  }

  function startDrag(event) {
    if (phase !== 'select') return
    rafs.current.forEach((raf) => cancelAnimationFrame(raf))
    rafs.current = []
    if (dragFrame.current) cancelAnimationFrame(dragFrame.current)
    dragFrame.current = null
    pendingDragDelta.current = 0
    drag.current = { startX: event.clientX, startY: event.clientY, moved: false }
    setDragging(true)
    applyDragDelta(0)
  }

  function tapSelect(px) {
    let best = selectedIndex
    let bestDistance = Infinity
    for (let ci = 0; ci < levels.length; ci += 1) {
      const loopDelta = nearestLoopDelta(ci, selectedIndex, levels.length)
      const x = loopDelta * nodeGap + cx
      const distance = Math.abs(x - px)
      if (distance < bestDistance) {
        bestDistance = distance
        best = ci
      }
    }

    if (bestDistance < nodeGap * 0.62) {
      if (best === selectedIndex) startChapter(best)
      else {
        applySelectedIndex(best)
        setTimer(() => startChapter(best), 70)
      }
    } else {
      applySelectedIndex(best)
    }
  }

  function endDrag() {
    if (!dragging) return
    if (dragFrame.current) cancelAnimationFrame(dragFrame.current)
    dragFrame.current = null
    if (drag.current.moved) {
      const oldSelected = selectedIndex
      const currentDragDelta = dragDeltaRef.current
      const stepDelta = Math.round(-currentDragDelta / nodeGap)
      const nextSelected = wrapLevelIndex(oldSelected + stepDelta, levels.length)
      const resid0 = currentDragDelta + stepDelta * nodeGap
      applyDragDelta(resid0)
      applySelectedIndex(nextSelected)
      setDragging(false)
      if (Math.abs(resid0) < 0.5) {
        applyDragDelta(0)
        return
      }
      const t0 = performance.now()
      const duration = 260
      const step = (now) => {
        const p = clamp((now - t0) / duration, 0, 1)
        const ease = 1 - Math.pow(1 - p, 4)
        applyDragDelta(resid0 * (1 - ease))
        if (p < 1) queueRaf(step)
      }
      queueRaf(step)
    } else {
      setDragging(false)
      applyDragDelta(0)
      tapSelect(drag.current.startX)
    }
  }

  function prepareLevel(index) {
    const level = levels[index]
    if (!level) return []
    if (autoAdvanceRef.current) clearTimeout(autoAdvanceRef.current)
    if (questionExitRef.current) clearTimeout(questionExitRef.current)
    autoAdvanceRef.current = null
    questionExitRef.current = null
    quizStartedAtRef.current = null
    const pool = getQuestionsByLevel(level.chapterId, level.levelId)
    const chosen = sample(pool, Math.min(5, pool.length))
    setQuizQuestions(chosen)
    setQIndex(0)
    setAnswer(null)
    setAnswered(false)
    setScore(0)
    setStreak(0)
    setMaxCombo(0)
    setWrongAnswers([])
    setElapsedSeconds(0)
    setElapsedMs(0)
    setQuestionLeaving(false)
    setQuestionStageLeaving(false)
    setResultLeaving(false)
    setShowWrongReview(false)
    return chosen
  }

  function beginTranscription(sel) {
    const scaleF = mobile ? 1 : 1.04
    const gap = sp * scaleF
    const axPx = -(mobile ? 64 : 96)
    const axRungs = axPx / gap
    const span = Math.ceil((window.innerWidth + 6 * gap) / gap) + 4
    const tEnd = span + Math.abs(axRungs) + 2
    const duration = Math.min(4400, 1900 + span * 48)

    applySelectedIndex(sel)
    setTxSpan(span)
    setTxScrollEnd(tEnd)
    setTxDuration(duration)
    setTxScroll(0)
    setTxFade(false)
    applyMrnaLiftProgress(0)
    setKeepMrnaDocked(false)
    setPhase('transcribe')

    if (reducedMotion) {
      setExtracting(false)
      setTxScroll(tEnd)
      setPhase('question')
      applyMrnaLiftProgress(1)
      return
    }

    setTimer(() => setExtracting(false), 50)

    if (!canvasRenderer) {
      const t0 = performance.now()
      lastTxPaint.current = 0
      const tick = (now) => {
        const p = clamp((now - t0) / duration, 0, 1)
        const ev = smootherStep(p)
        if (now - lastTxPaint.current >= (mobile ? 32 : 24) || p >= 1) {
          setTxScroll(ev * tEnd)
          lastTxPaint.current = now
        }
        if (p < 1) queueRaf(tick)
      }
      queueRaf(tick)
    }
    setTimer(() => setTxFade(true), Math.max(0, duration - 480))
    setTimer(() => {
      setPhase('question')
      setTxFade(false)
      applyMrnaLiftProgress(0)
      setTimer(() => animateMrnaLift(1), 45)
    }, duration + 40)
  }

  function startChapter(index = visualIndex) {
    if (phase !== 'select' && phase !== 'result') return
    const sel = wrapLevelIndex(index, levels.length)

    if (phase === 'result') {
      if (resultLeaving) return
      setResultLeaving(true)
      setTimer(() => {
        const prepared = prepareLevel(sel)
        if (!prepared.length) return
        setExtracting(false)
        beginTranscription(sel)
      }, reducedMotion ? 0 : STAGE_EXIT_MS)
      return
    }

    const prepared = prepareLevel(sel)
    if (!prepared.length) return
    const currentScroll = selectedIndexRef.current * RUNG_PER_LEVEL - dragDeltaRef.current / sp
    const frozenDelta = (sel * RUNG_PER_LEVEL - currentScroll) * sp
    rafs.current.forEach((raf) => cancelAnimationFrame(raf))
    rafs.current = []
    if (dragFrame.current) cancelAnimationFrame(dragFrame.current)
    dragFrame.current = null
    pendingDragDelta.current = 0
    setDragging(false)
    setExtractStartDelta(frozenDelta)
    applyDragDelta(0)
    applySelectedIndex(sel)
    setExtracting(true)
    setPhase('extract')
    setTimer(() => beginTranscription(sel), reducedMotion ? 0 : EXTRACT_TO_TRANSCRIBE_MS)
  }

  function chooseOption(option) {
    if (!currentQuestion || answered) return
    const correct = option === currentQuestion.answer
    const nextScore = score + (correct ? 1 : 0)
    const nextStreak = correct ? streak + 1 : 0
    const nextMaxCombo = Math.max(maxCombo, nextStreak)
    const nextWrongAnswers = correct
      ? wrongAnswers
      : [
          ...wrongAnswers,
          {
            questionId: currentQuestion.id,
            chapterId: currentQuestion.chapterId,
            levelId: currentQuestion.levelId,
            userAnswer: option,
            correctAnswer: currentQuestion.answer,
          },
        ]
    setAnswer(option)
    setAnswered(true)
    setScore(nextScore)
    setStreak(nextStreak)
    setMaxCombo(nextMaxCombo)
    setWrongAnswers(nextWrongAnswers)

    if (autoAdvanceRef.current) clearTimeout(autoAdvanceRef.current)
    if (questionExitRef.current) clearTimeout(questionExitRef.current)
    const finishing = qIndex + 1 >= quizQuestions.length
    questionExitRef.current = window.setTimeout(() => {
      questionExitRef.current = null
      setQuestionLeaving(true)
      if (finishing) setQuestionStageLeaving(true)
    }, reducedMotion ? 0 : Math.max(0, AUTO_ADVANCE_MS - QUESTION_EXIT_MS))
    autoAdvanceRef.current = window.setTimeout(() => {
      autoAdvanceRef.current = null
      if (finishing) {
        finishQuiz({ scoreValue: nextScore, wrongAnswersValue: nextWrongAnswers, maxComboValue: nextMaxCombo })
      } else {
        setQIndex((value) => value + 1)
        setAnswer(null)
        setAnswered(false)
        setQuestionLeaving(false)
      }
    }, reducedMotion ? 0 : AUTO_ADVANCE_MS)
  }

  function finishQuiz({ scoreValue = score, wrongAnswersValue = wrongAnswers, maxComboValue = maxCombo } = {}) {
    const total = quizQuestions.length
    const finishedElapsedMs = quizStartedAtRef.current == null
      ? elapsedMs
      : performance.now() - quizStartedAtRef.current
    setElapsedMs(finishedElapsedMs)
    setElapsedSeconds(Math.floor(finishedElapsedMs / 1000))
    if (!selectedLevel || !total) {
      setPhase('result')
      return
    }

    const finalScore = toScore(scoreValue, total)
    saveHighScore(selectedLevel.levelId, selectedLevel.chapterId, {
      score: finalScore,
      correct: scoreValue,
      total,
    })
    syncWrongAfterSession(quizQuestions, wrongAnswersValue)

    const oldProgress = getProgress()
    const completed = new Set(oldProgress.completedChapters || [])
    completed.add(selectedLevel.chapterId)
    saveProgress({
      ...oldProgress,
      completedChapters: [...completed],
      lastPlayedLevel: selectedLevel.levelId,
      totalAnswered: (oldProgress.totalAnswered || 0) + total,
      totalCorrect: (oldProgress.totalCorrect || 0) + scoreValue,
    })
    unlockAchievements(evaluateAchievements({ justFinishedQuiz: true, maxCombo: maxComboValue }))
    setResultLeaving(false)
    setPhase('result')
  }

  function beginRewind() {
    if (autoAdvanceRef.current) clearTimeout(autoAdvanceRef.current)
    if (questionExitRef.current) clearTimeout(questionExitRef.current)
    autoAdvanceRef.current = null
    questionExitRef.current = null
    quizStartedAtRef.current = null
    setPhase('rewind')
    animateMrnaLift(0, REWIND_MS)
    setKeepMrnaDocked(false)
    setDnaBack(false)
    setAnswer(null)
    setAnswered(false)
    setQuestionLeaving(false)
    setQuestionStageLeaving(false)
    setResultLeaving(false)
    setShowWrongReview(false)
    setTimer(() => setDnaBack(true), reducedMotion ? 0 : 60)
    setTimer(() => {
      setPhase('select')
      setDnaBack(false)
    }, reducedMotion ? 0 : REWIND_MS)
  }

  function backToSelect() {
    if (phase !== 'question' && phase !== 'result') return
    if (phase === 'question' && questionStageLeaving) return
    if (phase === 'result' && resultLeaving) return
    if (autoAdvanceRef.current) clearTimeout(autoAdvanceRef.current)
    if (questionExitRef.current) clearTimeout(questionExitRef.current)
    autoAdvanceRef.current = null
    questionExitRef.current = null

    if (reducedMotion) {
      beginRewind()
      return
    }

    if (phase === 'question') {
      setQuestionLeaving(true)
      setQuestionStageLeaving(true)
    } else {
      setResultLeaving(true)
    }
    setTimer(beginRewind, STAGE_EXIT_MS)
  }

  function retry() {
    if (phase !== 'result' || resultLeaving) return
    setShowWrongReview(false)
    setResultLeaving(true)
    setTimer(() => {
      const prepared = prepareLevel(selectedIndex)
      if (!prepared.length) return
      setKeepMrnaDocked(true)
      applyMrnaLiftProgress(1)
      setPhase('question')
    }, reducedMotion ? 0 : STAGE_EXIT_MS)
  }

  function nextLevel() {
    startChapter(selectedIndex + 1)
  }

  const entryScrollI = Math.max(0, (levels.length - 1) * RUNG_PER_LEVEL - 24)
  const entryWrapTransform = `translate(${entryTransform.translateX}px,${entryTransform.translateY}px) scale3d(${entryTransform.scaleX},${entryTransform.scaleY},${entryTransform.scaleZ}) rotateZ(${entryTransform.rotateZ}deg) rotateY(${entryTransform.rotateY}deg)`
  const selectScrollI = selectedIndex * RUNG_PER_LEVEL
    - (phase === 'select' ? dragDelta / sp : 0)
    + (phase === 'transcribe' ? txScroll : 0)
  const selectOffX = mobile ? 0 : cx - viewport.w / 2
  const selectWrapTransform = `translate(${selectOffX}px,${bandY}px) scale(${mobile ? 1 : 1.04}) rotateZ(0deg) rotateY(0deg)`
  const questionTopY = mobile ? viewport.h * 0.13 : viewport.h * 0.14
  const questionWrapTransform = `translate(${selectOffX}px,${questionTopY}px) scale(${mobile ? 0.72 : 0.58}) rotateZ(0deg) rotateY(0deg)`

  let scrollI
  let doUnwind
  let spinning
  let wrapTransform
  if (phase === 'entry' || phase === 'entryToSelect') {
    scrollI = entryScrollI
    doUnwind = false
    spinning = true
    wrapTransform = entryWrapTransform
  } else if (phase === 'select' || phase === 'extract' || phase === 'transcribe' || phase === 'rewind') {
    scrollI = selectScrollI
    doUnwind = true
    spinning = false
    wrapTransform = selectWrapTransform
  } else {
    scrollI = selectedIndex * RUNG_PER_LEVEL
    doUnwind = true
    spinning = false
    wrapTransform = questionWrapTransform
  }

  const helixHidden = phase === 'question' || phase === 'result' || phase === 'entryToSelect'
  const helixFaded = helixHidden || (phase === 'transcribe' && txFade) || (phase === 'rewind' && !dnaBack)
  const helix = useMemo(
    () => (canvasRenderer || helixHidden ? null : buildHelix({ levels, viewport, mobile, scrollI, doUnwind, spinning, extracting: false })),
    [canvasRenderer, doUnwind, helixHidden, levels, mobile, scrollI, spinning, viewport]
  )
  const entryBridgeHelix = useMemo(
    () => (!canvasRenderer && phase === 'entryToSelect'
      ? buildHelix({ levels, viewport, mobile, scrollI: entryScrollI, doUnwind: false, spinning: true, extracting: false })
      : null),
    [canvasRenderer, entryScrollI, levels, mobile, phase, viewport]
  )
  const selectBridgeHelix = useMemo(
    () => (!canvasRenderer && phase === 'entryToSelect'
      ? buildHelix({ levels, viewport, mobile, scrollI: selectedIndex * RUNG_PER_LEVEL, doUnwind: true, spinning: false, extracting: false })
      : null),
    [canvasRenderer, levels, mobile, phase, selectedIndex, viewport]
  )
  const mrnaEl = useMemo(
    () => (canvasRenderer ? null : buildMrna({
      phase,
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
      mrnaLiftProgress,
      dnaBack,
    })),
    [answered, bandY, canvasRenderer, cx, dnaBack, mobile, mrnaLiftProgress, phase, qIndex, selectedIndex, txScroll, txScrollEnd, txSpan, viewport]
  )

  const appBg = 'radial-gradient(125% 95% at 50% 6%, #0c1428 0%, #060a14 46%, #03050b 100%)'
  const helixWrapStyle = {
    position: 'absolute',
    left: '50%',
    top: 0,
    transformStyle: 'preserve-3d',
    transform: wrapTransform,
    opacity: helixFaded ? 0 : 1,
    transition: 'transform 1.25s cubic-bezier(.6,0,.2,1), opacity .9s ease',
  }
  const bridgeWrapBase = {
    position: 'absolute',
    left: '50%',
    top: 0,
    transformStyle: 'preserve-3d',
  }
  const selHeaderStyle = mobile
    ? { position: 'absolute', left: 0, right: 0, top: bandY - 150, textAlign: 'center', pointerEvents: 'none', zIndex: 31, transform: 'translateZ(0)' }
    : { position: 'absolute', left: 0, right: 0, top: '8vh', textAlign: 'center', pointerEvents: 'none', zIndex: 31, transform: 'translateZ(0)' }
  const selCardWrapStyle = mobile
    ? { position: 'absolute', left: 0, right: 0, top: bandY + 122, display: 'flex', justifyContent: 'center', pointerEvents: 'none', zIndex: 31, transform: 'translateZ(0)' }
    : { position: 'absolute', left: '52%', right: '4%', top: 0, bottom: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none', zIndex: 31, transform: 'translateZ(0)' }
  const selCardStyle = mobile
    ? { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, padding: '0 24px', pointerEvents: 'auto', opacity: extracting ? 0 : 1, transition: 'opacity .4s ease' }
    : { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 20, width: 'min(460px, 42vw)', height: 290, padding: '34px 38px', borderRadius: 26, background: 'linear-gradient(160deg, rgba(14,22,38,.62), rgba(8,12,22,.42))', border: '1px solid rgba(120,150,200,.18)', boxShadow: '0 30px 70px -30px rgba(0,0,0,.7), inset 0 0 30px rgba(80,120,200,.06)', backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)', pointerEvents: 'auto', opacity: extracting ? 0 : 1, transition: 'opacity .4s ease' }
  const chipStyle = { width: mobile ? 13 : 15, height: mobile ? 50 : 58, borderRadius: 7, background: 'linear-gradient(180deg, #8fb4e6, #8fb4e677)', border: '1px solid #8fb4e6', boxShadow: '0 0 24px #8fb4e6aa, inset 0 0 8px #8fb4e666', flex: 'none' }
  const qOuterStyle = { position: 'absolute', inset: 0, zIndex: 30, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-start', overflowY: 'auto', WebkitOverflowScrolling: 'touch', padding: mobile ? '148px 16px 40px' : '230px 24px 48px', transform: 'translateZ(0)' }
  const qInnerStyle = { width: '100%', maxWidth: mobile ? 560 : 720 }
  const resultOuterStyle = { position: 'absolute', inset: 0, zIndex: 30, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: showWrongReview ? 'flex-start' : 'center', overflowY: 'auto', WebkitOverflowScrolling: 'touch', padding: showWrongReview ? (mobile ? '180px 16px 40px' : '220px 24px 56px') : (mobile ? '128px 20px 40px' : '210px 24px 48px'), transform: 'translateZ(0)' }
  const feedbackCorrect = answer === currentQuestion?.answer
  const accuracy = quizQuestions.length ? score / quizQuestions.length : 0
  const selectUiClass = phase === 'entryToSelect'
    ? 'dna-select-stage-bridge'
    : phase === 'extract'
      ? 'dna-stage-exit'
      : ''

  return (
    <main className="dna-review-app" style={{ background: appBg }}>
      <div style={{ position: 'absolute', width: '62vmax', height: '62vmax', left: '-12vmax', top: '-22vmax', borderRadius: '50%', background: 'radial-gradient(circle, rgba(62,168,255,.13), transparent 64%)', pointerEvents: 'none' }} />
      <div style={{ position: 'absolute', width: '56vmax', height: '56vmax', right: '-16vmax', bottom: '-20vmax', borderRadius: '50%', background: 'radial-gradient(circle, rgba(47,227,154,.09), transparent 64%)', pointerEvents: 'none' }} />

      {canvasRenderer ? (
        <DnaCanvasStage
          levels={levels}
          viewport={viewport}
          mobile={mobile}
          phase={phase}
          selectedIndex={selectedIndex}
          dragDelta={dragDelta}
          extractStartDelta={extractStartDelta}
          txSpan={txSpan}
          txScrollEnd={txScrollEnd}
          txDuration={txDuration}
          qIndex={qIndex}
          answered={answered}
          keepMrnaDocked={keepMrnaDocked}
          entryK={entryK}
          entryTransform={entryTransform}
          cx={cx}
          bandY={bandY}
          entryDuration={ENTRY_TO_SELECT_MS}
          extractDuration={EXTRACT_TO_TRANSCRIBE_MS}
          rewindDuration={REWIND_MS}
          reducedMotion={reducedMotion}
        />
      ) : (
        <>
          {phase === 'entryToSelect' ? (
            <>
              <div className="dna-helix-layer dna-helix-entry-out" data-dna-renderer="dom" style={{ perspective: entryTransform.perspective, perspectiveOrigin: `${entryTransform.originX}px ${entryTransform.originY}px` }}>
                <div style={{ ...bridgeWrapBase, transform: entryWrapTransform }}>{entryBridgeHelix}</div>
              </div>
              <div className="dna-helix-layer dna-helix-select-in" data-dna-renderer="dom" style={{ perspective: 'none', perspectiveOrigin: `${cx}px ${bandY}px` }}>
                <div style={{ ...bridgeWrapBase, transform: selectWrapTransform }}>{selectBridgeHelix}</div>
              </div>
            </>
          ) : (
            <div className="dna-helix-layer" data-dna-renderer="dom" style={{ perspective: phase === 'entry' ? entryTransform.perspective : 'none', perspectiveOrigin: phase === 'entry' ? `${entryTransform.originX}px ${entryTransform.originY}px` : `${cx}px ${bandY}px` }}>
              <div style={helixWrapStyle}>{helix}</div>
            </div>
          )}

          <div style={{ position: 'absolute', inset: 0 }}>{mrnaEl}</div>
        </>
      )}

      {phase === 'entry' || phase === 'entryToSelect' ? (
        <section className={phase === 'entryToSelect' ? 'dna-stage dna-entry-stage-out' : 'dna-stage fade-in'} style={{ position: 'absolute', inset: 0, zIndex: 100, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', padding: '0 24px 9vh', textAlign: 'center', background: 'linear-gradient(to top, rgba(3,5,11,.92) 0%, rgba(3,5,11,.52) 34%, transparent 60%)', pointerEvents: 'none', transform: 'translateZ(0)', isolation: 'isolate' }}>
          <div style={{ pointerEvents: 'auto', maxWidth: 560, position: 'relative', zIndex: 101 }}>
            <div style={{ fontFamily: '"Space Grotesk", "Segoe UI", sans-serif', letterSpacing: '.42em', fontSize: 12, color: '#5f9bdd', textTransform: 'uppercase', marginBottom: 20 }}>Biology · One-Shot Review</div>
            <h1 style={{ fontWeight: 700, fontSize: 'clamp(36px,6.4vw,72px)', margin: '0 0 12px', letterSpacing: '.05em', lineHeight: 1.04 }}>生命闯关</h1>
            <div style={{ fontSize: 'clamp(13px,1.6vw,16px)', color: '#8aa0c4', marginBottom: 34, letterSpacing: '.2em' }}>必修一 · DNA 碱基复习</div>
            <button type="button" className="dna-glass-btn" onClick={enterSelect} disabled={phase !== 'entry'} style={glassBtn('#3ea8ff', { fontSize: '17px' })}>
              进入解旋 <span style={{ fontFamily: '"Space Grotesk", "Segoe UI", sans-serif', opacity: 0.8 }}>↘</span>
            </button>
          </div>
        </section>
      ) : null}

      {phase === 'entryToSelect' || phase === 'select' || phase === 'extract' ? (
        <section style={{ position: 'absolute', inset: 0, zIndex: 30, transform: 'translateZ(0)' }}>
          <div className={`${selectUiClass} ${extracting ? 'fade-out' : ''}`.trim()} style={selHeaderStyle}>
            <div style={{ fontFamily: '"Space Grotesk", "Segoe UI", sans-serif', letterSpacing: '.34em', fontSize: 12, color: '#5f9bdd', textTransform: 'uppercase', marginBottom: 6 }}>Unwinding</div>
            <div style={{ fontSize: 'clamp(15px,2vw,19px)', color: '#cfe0f7', letterSpacing: '.14em' }}>拖动 DNA 解旋 · 确认章节后进入转录</div>
          </div>

          {phase === 'select' ? <div onPointerDown={startDrag} style={{ position: 'absolute', inset: 0, touchAction: 'none', cursor: dragging ? 'grabbing' : 'grab', zIndex: 20 }} /> : null}
          <div
            style={{
              position: 'absolute',
              left: cx,
              top: bandY - 10,
              transform: 'translate(-50%,-50%)',
              textAlign: 'center',
              pointerEvents: 'none',
              zIndex: 32,
              opacity: extracting ? 0 : 1,
              transition: 'opacity .4s ease',
            }}
          >
            <div className={phase === 'entryToSelect' ? 'dna-select-stage-bridge' : ''}>
              <ChapterCrossfade index={visualIndex}>
                {(displayIndex) => {
                  const displayLevel = levels[displayIndex] || visualLevel
                  return (
                    <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
                      <div style={{ fontFamily: '"Space Grotesk", "Segoe UI", sans-serif', fontSize: mobile ? 11 : 12, letterSpacing: '.28em', color: '#8fb4e6', opacity: 0.85, textTransform: 'uppercase' }}>CHAPTER {pad2(displayIndex)}</div>
                      <div style={{ fontSize: mobile ? 18 : 22, fontWeight: 600, color: '#eaf4ff', letterSpacing: '.04em', textShadow: '0 0 18px #8fb4e6aa', whiteSpace: mobile ? 'normal' : 'nowrap', maxWidth: mobile ? '78vw' : '620px' }}>{displayLevel.name}</div>
                    </div>
                  )
                }}
              </ChapterCrossfade>
            </div>
          </div>
          <div className={selectUiClass} style={selCardWrapStyle}>
            <div className={extracting ? '' : mobile ? 'cardpop-u' : 'cardpop-l'} style={selCardStyle}>
              <ChapterCrossfade
                index={visualIndex}
                style={{ display: 'flex', flexDirection: 'column', alignItems: mobile ? 'center' : 'flex-start', justifyContent: mobile ? 'flex-start' : 'space-between', gap: 20, width: '100%', height: mobile ? 'auto' : '100%' }}
              >
                {(displayIndex) => {
                  const displayLevel = levels[displayIndex] || visualLevel
                  return (
                    <>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                        <div style={chipStyle} />
                        <div style={{ textAlign: 'left', flex: 1 }}>
                          <div style={{ fontSize: 11, letterSpacing: '.24em', color: '#6f86a8', textTransform: 'uppercase', fontFamily: '"Space Grotesk", "Segoe UI", sans-serif' }}>Chapter {pad2(displayIndex)}</div>
                          <div style={{ fontSize: 'clamp(19px,2.6vw,26px)', fontWeight: 500, letterSpacing: '.03em' }}>{displayLevel.name}</div>
                          <div style={{ fontSize: 12, color: '#6f86a8', fontFamily: '"Space Grotesk", "Segoe UI", sans-serif', letterSpacing: '.08em' }}>{displayLevel.en}</div>
                        </div>
                      </div>
                      <button type="button" className="dna-glass-btn" disabled={phase !== 'select'} onClick={() => startChapter(displayIndex)} style={glassBtn('#8fb4e6', { color: '#eaf4ff' })}>进入此章 →</button>
                      <div style={{ fontSize: 12, color: '#5a6f90', letterSpacing: '.16em' }}>← 拖动 DNA 链 →</div>
                    </>
                  )
                }}
              </ChapterCrossfade>
            </div>
          </div>
        </section>
      ) : null}

      {isTranscribe ? (
        <section className={`dna-stage ${txFade ? 'dna-stage-exit' : 'dna-stage-enter'}`} style={{ position: 'absolute', inset: 0, zIndex: 30, pointerEvents: 'none', transform: 'translateZ(0)' }}>
          <div
            style={{
              position: 'absolute',
              left: '50%',
              top: mobile ? 'calc(env(safe-area-inset-top) + 22px)' : 'clamp(28px, 6vh, 64px)',
              width: 'min(92vw, 760px)',
              transform: 'translateX(-50%)',
              textAlign: 'center',
              zIndex: 35,
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}>
              <div style={{ fontFamily: '"Space Grotesk", "Segoe UI", sans-serif', fontSize: mobile ? 11 : 12, letterSpacing: '.34em', color: '#8fb4e6', textTransform: 'uppercase' }}>Transcribing</div>
              <div style={{ maxWidth: '100%', fontSize: mobile ? 16 : 20, lineHeight: 1.4, fontWeight: 600, color: '#f2f7ff', letterSpacing: mobile ? '.035em' : '.06em', overflowWrap: 'anywhere', textShadow: '0 2px 12px #02040a, 0 0 16px #8fb4e6aa' }}>正在转录 · {visualLevel.name}</div>
            </div>
          </div>
        </section>
      ) : null}

      {phase === 'question' && currentQuestion ? (
        <section className={`dna-stage ${questionStageLeaving ? 'dna-stage-exit' : 'dna-stage-enter'} ${qIndex === 0 && !keepMrnaDocked ? 'dna-question-stage-arrival' : ''}`} style={qOuterStyle}>
          <div style={qInnerStyle}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18, gap: 18 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                <div style={{ width: 9, height: 36, borderRadius: 5, background: 'linear-gradient(180deg, #8fb4e6, #8fb4e677)', border: '1px solid #8fb4e6', boxShadow: '0 0 14px #8fb4e688', flex: 'none' }} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 'clamp(15px,2vw,18px)', fontWeight: 500, letterSpacing: '.03em', overflowWrap: 'anywhere' }}>{selectedLevel.name}</div>
                  <div style={{ marginTop: 4, color: '#6f86a8', fontSize: 12, letterSpacing: '.12em' }}>{BASE_NAME[selectedLevel.base]} · {selectedLevel.chapterTitle}</div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 'none' }}>
                <div style={{ color: '#8fb4e6', fontFamily: '"Space Grotesk", "Segoe UI", sans-serif', fontSize: 12, letterSpacing: '.08em', whiteSpace: 'nowrap' }}>
                  用时 {formatElapsed(elapsedSeconds * 1000)}
                </div>
                <button type="button" className="dna-exit-btn" onClick={backToSelect}>退出</button>
              </div>
            </div>
            <div style={{ height: 5, borderRadius: 99, background: 'rgba(120,150,200,.14)', overflow: 'hidden', marginBottom: 8 }}>
              <div style={{ height: '100%', width: `${progress}%`, background: 'linear-gradient(90deg, #8fb4e688, #8fb4e6)', boxShadow: '0 0 12px #8fb4e699', borderRadius: 99, transition: 'width .5s ease' }} />
            </div>
            <div style={{ fontFamily: '"Space Grotesk", "Segoe UI", sans-serif', fontSize: 12, color: '#6f86a8', letterSpacing: '.1em', marginBottom: 16 }}>第 {qIndex + 1} / {quizQuestions.length} 题</div>
            <article key={currentQuestion.id} className={questionLeaving ? 'dna-question-card-exit' : 'dna-question-card-enter'} style={{ background: 'rgba(255,255,255,.028)', border: '1px solid rgba(120,150,200,.14)', borderRadius: 22, padding: 'clamp(18px,3vw,32px)', backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)', boxShadow: '0 22px 70px rgba(0,0,0,.25)' }}>
              <h2 style={{ fontSize: 'clamp(17px,2.3vw,21px)', lineHeight: 1.55, color: '#eef4ff', margin: '0 0 20px', fontWeight: 600, overflowWrap: 'anywhere' }}>{currentQuestion.question}</h2>
              <QuizOptions question={currentQuestion} chosen={answer} answered={answered} onChoose={chooseOption} mobile={mobile} />
              {answered ? (
                <div className="fade-in" style={{ display: 'grid', gap: 14, marginTop: 26 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
                    <div style={{ fontSize: 15, fontWeight: 600, letterSpacing: '.06em', color: feedbackCorrect ? '#2fe39a' : '#ff5567' }}>{feedbackCorrect ? '✓ 回答正确' : '✕ 回答错误'}</div>
                    <div style={{ color: '#6f86a8', fontSize: 12, letterSpacing: '.08em' }}>{qIndex + 1 >= quizQuestions.length ? '答题完成 · 正在生成结果' : '自动进入下一题'}</div>
                  </div>
                  <div style={{ color: '#aebfda', lineHeight: 1.75, fontSize: mobile ? 13 : 14, whiteSpace: 'pre-line' }}>{currentQuestion.explanation}</div>
                </div>
              ) : null}
            </article>
          </div>
        </section>
      ) : null}

      {phase === 'result' ? (
        <section className={`dna-stage ${resultLeaving ? 'dna-stage-exit' : 'dna-stage-enter'}`} style={resultOuterStyle}>
          {showWrongReview ? (
            <div style={{ width: 'min(820px, 100%)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, marginBottom: 28, flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontFamily: '"Space Grotesk", "Segoe UI", sans-serif', letterSpacing: '.28em', fontSize: 11, color: '#5f9bdd', textTransform: 'uppercase', marginBottom: 8 }}>Mistake Review</div>
                  <h2 style={{ margin: 0, color: '#eef5ff', fontSize: 'clamp(22px,4vw,32px)', fontWeight: 600 }}>本轮错题解析</h2>
                </div>
                <button type="button" className="dna-glass-btn" onClick={() => setShowWrongReview(false)} style={glassBtn('#6f86a8', { color: '#f2f7ff', padding: mobile ? '11px 20px' : '13px 26px', fontSize: mobile ? '14px' : '15px' })}>返回结果</button>
              </div>
              <div style={{ display: 'grid', gap: 18 }}>
                {wrongReviewItems.map(({ question, record }, index) => (
                  <article key={question.id} style={{ padding: mobile ? '20px 18px' : '26px 28px', borderRadius: 18, border: '1px solid rgba(143,180,230,.18)', background: 'rgba(8,14,26,.72)', boxShadow: '0 18px 52px rgba(0,0,0,.24)' }}>
                    <div style={{ color: '#6f86a8', fontFamily: '"Space Grotesk", "Segoe UI", sans-serif', fontSize: 11, letterSpacing: '.16em', marginBottom: 10 }}>错题 {String(index + 1).padStart(2, '0')}</div>
                    <h3 style={{ margin: '0 0 18px', color: '#eef5ff', fontSize: mobile ? 16 : 18, lineHeight: 1.6, fontWeight: 600 }}>{question.question}</h3>
                    <div style={{ display: 'grid', gap: 10, marginBottom: 18, fontSize: mobile ? 13 : 14, lineHeight: 1.65 }}>
                      <div style={{ color: '#ffc0c8' }}><span style={{ color: '#8aa0c4' }}>你的选择：</span>{formatReviewOption(question, record.userAnswer)}</div>
                      <div style={{ color: '#91e7c4' }}><span style={{ color: '#8aa0c4' }}>正确答案：</span>{formatReviewOption(question, record.correctAnswer)}</div>
                    </div>
                    <div style={{ color: '#aebfda', fontSize: mobile ? 13 : 14, lineHeight: 1.8, whiteSpace: 'pre-line' }}>{question.explanation}</div>
                  </article>
                ))}
              </div>
            </div>
          ) : (
            <div style={{ textAlign: 'center', width: 'min(720px, 100%)' }}>
              <div style={{ fontFamily: '"Space Grotesk", "Segoe UI", sans-serif', letterSpacing: '.34em', fontSize: 12, color: '#5f9bdd', textTransform: 'uppercase', marginBottom: 14 }}>Chapter Complete</div>
              <div style={{ fontSize: 'clamp(20px,2.6vw,26px)', fontWeight: 500, marginBottom: 30 }}>{selectedLevel.name}</div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, justifyContent: 'center', marginBottom: 8 }}>
                <span style={{ fontFamily: '"Space Grotesk", "Segoe UI", sans-serif', fontSize: 'clamp(64px,12vw,108px)', fontWeight: 700, lineHeight: 1, color: '#cfe0f7', textShadow: '0 0 40px #8fb4e666' }}>{score}</span>
                <span style={{ fontSize: 'clamp(22px,3vw,30px)', color: '#6f86a8', fontFamily: '"Space Grotesk", "Segoe UI", sans-serif' }}>/ {quizQuestions.length}</span>
              </div>
              <div style={{ fontSize: 14, color: '#8aa0c4', letterSpacing: '.1em', marginBottom: 18 }}>{accuracy >= 0.8 ? '碱基配对精准，掌握扎实！' : accuracy >= 0.5 ? '基础稳固，再巩固薄弱点。' : '回到解旋链，多复习几遍吧。'}</div>
              <div style={{ fontFamily: '"Space Grotesk", "Segoe UI", sans-serif', fontSize: 13, color: '#8fb4e6', letterSpacing: '.1em', marginBottom: 18 }}>本关用时 {formatElapsed(elapsedMs)}</div>
              <div style={{ color: '#8aa0c4', marginBottom: 42, lineHeight: 1.8 }}>{getTitle(accuracy)} · {studyAdvice(accuracy)} · 最高连击 {maxCombo}</div>
              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', justifyContent: 'center' }}>
                <button type="button" className="dna-glass-btn" onClick={retry} style={glassBtn('#8fb4e6', { color: '#eaf4ff' })}>再做一次</button>
                {selectedIndex < levels.length - 1 ? <button type="button" className="dna-glass-btn" onClick={nextLevel} style={glassBtn('#8fb4e6', { color: '#eaf4ff' })}>下一关 →</button> : null}
                <button type="button" className="dna-glass-btn" onClick={() => setShowWrongReview(true)} disabled={!wrongReviewItems.length} style={glassBtn('#5f9bdd', { color: '#f2f7ff' })}>{wrongReviewItems.length ? `查看错题（${wrongReviewItems.length}）` : '本轮无错题'}</button>
                <button type="button" className="dna-glass-btn" onClick={backToSelect} style={glassBtn('#6f86a8', { color: '#f2f7ff' })}>返回章节</button>
              </div>
            </div>
          )}
        </section>
      ) : null}
    </main>
  )
}
