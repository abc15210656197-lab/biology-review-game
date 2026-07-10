import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'

const DnaStageContext = createContext(null)

function getReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function DnaStageProvider({ children }) {
  const [mode, setMode] = useState('home')
  const [focusLevel, setFocusLevel] = useState(null)
  const [extraction, setExtraction] = useState(null)
  const [unwind, setUnwind] = useState(0)
  const [reducedMotion, setReducedMotion] = useState(getReducedMotion)
  const timerRef = useRef(null)

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setReducedMotion(media.matches)
    media.addEventListener?.('change', onChange)
    return () => media.removeEventListener?.('change', onChange)
  }, [])

  useEffect(() => () => clearTimeout(timerRef.current), [])

  const setStageMode = useCallback((nextMode, level = null) => {
    clearTimeout(timerRef.current)
    setMode(nextMode)
    setFocusLevel(level)
    if (nextMode === 'selecting') setUnwind(0)
    if (nextMode === 'home') setUnwind(0)
    if (nextMode !== 'extracting') setExtraction(null)
  }, [])

  const playExtraction = useCallback((level) => {
    clearTimeout(timerRef.current)
    setFocusLevel(level)

    if (reducedMotion) {
      setMode('quiz')
      setExtraction(null)
      return Promise.resolve()
    }

    setMode('extracting')
    setUnwind(1)
    setExtraction({ level, startedAt: Date.now() })
    return new Promise((resolve) => {
      timerRef.current = setTimeout(() => {
        setMode('quiz')
        setExtraction(null)
        resolve()
      }, 1350)
    })
  }, [reducedMotion])

  const value = useMemo(() => ({
    mode,
    focusLevel,
    extraction,
    unwind,
    reducedMotion,
    setStageMode,
    playExtraction,
    setUnwind,
  }), [mode, focusLevel, extraction, unwind, reducedMotion, setStageMode, playExtraction])

  return (
    <DnaStageContext.Provider value={value}>
      {children}
    </DnaStageContext.Provider>
  )
}

export function useDnaStage() {
  const context = useContext(DnaStageContext)
  if (!context) throw new Error('useDnaStage must be used inside DnaStageProvider')
  return context
}
