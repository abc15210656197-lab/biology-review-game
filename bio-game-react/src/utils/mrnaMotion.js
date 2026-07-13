export const MRNA_LIFT_DURATION = 1200

const WAVE_TRAVEL = 0.42

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value))
}

function smootherStep(value) {
  const t = clamp(value, 0, 1)
  return t * t * t * (t * (t * 6 - 15) + 10)
}

export function getMrnaRopeLift(index, startIndex, span, timeline, mobile) {
  const order = clamp((index - startIndex) / Math.max(1, span), 0, 1)
  const localTimeline = (timeline - order * WAVE_TRAVEL) / (1 - WAVE_TRAVEL)
  const progress = smootherStep(localTimeline)
  const groupProgress = smootherStep(timeline)
  const waveHeight = mobile ? 18 : 28

  return {
    progress,
    xProgress: groupProgress * 0.86 + progress * 0.14,
    waveY: -Math.sin(Math.PI * progress) * waveHeight,
  }
}
