import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'

const DnaStageContext = createContext(null)

export function DnaStageProvider({ children }) {
  const [mode, setMode] = useState('home')
  const [focusLevel, setFocusLevel] = useState(null)
  const [extraction, setExtraction] = useState(null)
  const [unwind, setUnwind] = useState(0)
  const timerRef = useRef(null)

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
  }, [])

  const value = useMemo(() => ({
    mode,
    focusLevel,
    extraction,
    unwind,
    setStageMode,
    playExtraction,
    setUnwind,
  }), [mode, focusLevel, extraction, unwind, setStageMode, playExtraction])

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
