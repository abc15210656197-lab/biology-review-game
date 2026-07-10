import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import * as THREE from 'three'
import { useDnaStage } from '../context/DnaStageContext.jsx'
import { getLevelCards } from '../utils/levelCards.js'

const DNA_LENGTH = 11.2
const STRAND_RADIUS = 1.26
const BASE_RADIUS = 0.82
const PAIR_TWIST = 0.74

const tmpStart = new THREE.Vector3()
const tmpEnd = new THREE.Vector3()
const tmpMid = new THREE.Vector3()
const tmpDir = new THREE.Vector3()

function supportsWebGL() {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
  } catch {
    return false
  }
}

function stripMaterial(color, opacity, glow = false) {
  const material = new THREE.MeshStandardMaterial({
    color,
    transparent: opacity < 1,
    opacity,
    side: THREE.DoubleSide,
    depthWrite: !glow,
    blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
    emissive: color,
    emissiveIntensity: glow ? 0.42 : 0.16,
    roughness: glow ? 0.62 : 0.42,
    metalness: glow ? 0.02 : 0.16,
  })
  material.userData.baseOpacity = opacity
  return material
}

function haloMaterials(color, opacities) {
  return opacities.map((opacity) => stripMaterial(color, opacity, true))
}

function makeRod(start, end, radius, material) {
  const direction = new THREE.Vector3().subVectors(end, start)
  const length = direction.length()
  const geometry = new THREE.CylinderGeometry(radius, radius, length, 24)
  const mesh = new THREE.Mesh(geometry, material)
  mesh.userData.baseLength = length
  const midpoint = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5)
  mesh.position.copy(midpoint)
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize())
  return mesh
}

function pairData(index, total) {
  const t = index / Math.max(total - 1, 1)
  const angle = index * PAIR_TWIST
  const y = (t - 0.5) * DNA_LENGTH
  const left = new THREE.Vector3(Math.cos(angle) * STRAND_RADIUS, y, Math.sin(angle) * STRAND_RADIUS)
  const right = new THREE.Vector3(Math.cos(angle + Math.PI) * STRAND_RADIUS, y, Math.sin(angle + Math.PI) * STRAND_RADIUS)
  const innerLeft = new THREE.Vector3(Math.cos(angle) * BASE_RADIUS, y, Math.sin(angle) * BASE_RADIUS)
  const innerRight = new THREE.Vector3(Math.cos(angle + Math.PI) * BASE_RADIUS, y, Math.sin(angle + Math.PI) * BASE_RADIUS)
  return { t, angle, y, left, right, innerLeft, innerRight }
}

function makeBackbone(total, phase, material, tubeRadius = 0.045) {
  const points = []
  const samples = Math.max(total * 10, 160)
  for (let i = 0; i <= samples; i += 1) {
    const t = i / samples
    const angle = t * (total - 1) * PAIR_TWIST + phase
    const y = (t - 0.5) * DNA_LENGTH
    points.push(new THREE.Vector3(Math.cos(angle) * STRAND_RADIUS, y, Math.sin(angle) * STRAND_RADIUS))
  }
  const curve = new THREE.CatmullRomCurve3(points)
  const geometry = new THREE.TubeGeometry(curve, samples, tubeRadius, 12, false)
  return new THREE.Mesh(geometry, material)
}

function makeSingleBackbone(total, material, tubeRadius = 0.04) {
  const points = []
  const samples = Math.max(total * 8, 120)
  for (let i = 0; i <= samples; i += 1) {
    const t = i / samples
    const index = t * (total - 1)
    const { innerLeft } = selectPosition(index, total)
    points.push(innerLeft)
  }
  const curve = new THREE.CatmullRomCurve3(points)
  const geometry = new THREE.TubeGeometry(curve, samples, tubeRadius, 12, false)
  return new THREE.Mesh(geometry, material)
}

function capsuleBetween(start, end, radius, material) {
  return makeRod(start, end, radius, material)
}

function updateCapsule(mesh, start, end) {
  tmpDir.subVectors(end, start)
  const length = Math.max(tmpDir.length(), 0.001)
  tmpMid.addVectors(start, end).multiplyScalar(0.5)
  mesh.position.copy(tmpMid)
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tmpDir.normalize())
  mesh.scale.set(1, length / mesh.userData.baseLength, 1)
}

function selectPosition(index, total) {
  const t = index / Math.max(total - 1, 1)
  const y = (0.5 - t) * 8.6
  const x = Math.sin(t * Math.PI * 2.2) * 0.18
  return {
    left: new THREE.Vector3(x - 0.22, y, 0),
    right: new THREE.Vector3(x + 1.72, y, 0),
    innerLeft: new THREE.Vector3(x + 0.18, y, 0),
    innerRight: new THREE.Vector3(x + 1.22, y, 0),
    y,
    angle: 0,
  }
}

function interpolatePair(index, total, amount) {
  const helix = pairData(index, total)
  const single = selectPosition(index, total)
  return {
    left: helix.left.clone().lerp(single.left, amount),
    right: helix.right.clone().lerp(single.right, amount),
    innerLeft: helix.innerLeft.clone().lerp(single.innerLeft, amount),
    innerRight: helix.innerRight.clone().lerp(single.innerRight, amount),
    y: THREE.MathUtils.lerp(helix.y, single.y, amount),
    angle: THREE.MathUtils.lerp(helix.angle, single.angle, amount),
  }
}

function makeRibbon(start, end, width, material) {
  const length = start.distanceTo(end)
  const geometry = new THREE.PlaneGeometry(length, width)
  const mesh = new THREE.Mesh(geometry, material)
  const midpoint = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5)
  const direction = new THREE.Vector3().subVectors(end, start).normalize()
  mesh.position.copy(midpoint)
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), direction)
  return mesh
}

function makeTextSprite(text) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 160
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.font = '800 34px Microsoft YaHei, PingFang SC, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.shadowColor = 'rgba(69, 224, 189, .9)'
  ctx.shadowBlur = 18
  ctx.fillStyle = 'rgba(255, 255, 255, .96)'
  ctx.fillText(text, 256, 70)
  ctx.shadowBlur = 0
  ctx.font = '700 18px Microsoft YaHei, PingFang SC, sans-serif'
  ctx.fillStyle = 'rgba(183, 255, 241, .72)'
  ctx.fillText('点击抽取', 256, 112)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    opacity: 0,
  })
  const sprite = new THREE.Sprite(material)
  sprite.scale.set(1.05, 0.34, 1)
  return sprite
}

function makeBasePair(index, total, materials, options = {}) {
  const { large = false, level = null } = options
  const group = new THREE.Group()
  const { left, right, innerLeft, innerRight, y, angle } = pairData(index, total)
  const leftMaterial = materials.left[index % materials.left.length]
  const rightMaterial = materials.right[index % materials.right.length]

  const coreWidth = large ? 0.034 : 0.02
  const glowWidths = large ? [0.07, 0.14, 0.24] : [0.044, 0.082, 0.14]
  const center = new THREE.Vector3(0, y, 0)

  const glowSegments = []
  glowWidths.forEach((width, layer) => {
    glowSegments.push(
      { mesh: capsuleBetween(left, center, width, leftMaterial.glow[layer]), from: 'left', to: 'innerLeft' },
      { mesh: capsuleBetween(center, right, width, rightMaterial.glow[layer]), from: 'innerRight', to: 'right' },
    )
  })
  const leftCore = capsuleBetween(left, center, coreWidth, leftMaterial.core)
  const rightCore = capsuleBetween(center, right, coreWidth, rightMaterial.core)
  glowSegments.forEach(({ mesh }) => group.add(mesh))
  group.add(leftCore, rightCore)
  const segments = [
    ...glowSegments,
    { mesh: leftCore, from: 'left', to: 'innerLeft' },
    { mesh: rightCore, from: 'innerRight', to: 'right' },
  ]
  let label = null

  if (large && level) {
    label = makeTextSprite(`${level.basePair} · ${level.mission.code}`)
    label.position.set(0, y + 0.22, 0)
    group.add(label)
  }

  group.userData = {
    index,
    left,
    right,
    y,
    angle,
    level,
    selectable: Boolean(level),
    targetScale: 1,
    segments,
    label,
  }
  return group
}

export default function DnaScene() {
  const navigate = useNavigate()
  const mountRef = useRef(null)
  const sceneRef = useRef(null)
  const stageRef = useRef({ mode: 'home', focusLevel: null })
  const actionsRef = useRef({ navigate: null, playExtraction: null, setStageMode: null, setUnwind: null })
  const extractionRef = useRef(null)
  const pairRefs = useRef([])
  const selectableRefs = useRef([])
  const selectingRef = useRef(false)
  const unwindCurrentRef = useRef(0)
  const unwindTargetRef = useRef(0)
  const previousModeRef = useRef('home')
  const lastPointerYRef = useRef(null)
  const levelCards = useMemo(() => getLevelCards(), [])
  const { mode, focusLevel, extraction, unwind, reducedMotion, setStageMode, playExtraction, setUnwind } = useDnaStage()
  const [fallback, setFallback] = useState(false)

  useEffect(() => {
    stageRef.current = { mode, focusLevel, unwind }
  }, [mode, focusLevel, unwind])

  useEffect(() => {
    actionsRef.current = { navigate, playExtraction, setStageMode, setUnwind }
  }, [navigate, playExtraction, setStageMode, setUnwind])

  useEffect(() => {
    if (typeof window === 'undefined' || !mountRef.current || reducedMotion || !supportsWebGL()) {
      setFallback(true)
      return undefined
    }

    setFallback(false)
    const mount = mountRef.current
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100)
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setClearColor(0x000000, 0)
    mount.appendChild(renderer.domElement)

    const root = new THREE.Group()
    const dna = new THREE.Group()
    root.add(dna)
    scene.add(root)
    const startMobile = window.innerWidth < 700
    root.rotation.set(startMobile ? 0.52 : 0.78, 0, startMobile ? 0.42 : 0.98)
    root.position.set(startMobile ? 0.2 : 1.45, startMobile ? -0.5 : -0.62, 0)
    root.scale.setScalar(startMobile ? 1.16 : 1.34)

    const palette = [0x4df2d0, 0x8d8cff, 0xffd166, 0xff6f91]
    const materials = {
      left: palette.map((color) => ({
        core: stripMaterial(color, 0.92),
        glow: haloMaterials(color, [0.14, 0.055, 0.018]),
      })),
      right: [...palette].reverse().map((color) => ({
        core: stripMaterial(color, 0.92),
        glow: haloMaterials(color, [0.14, 0.055, 0.018]),
      })),
      backboneA: stripMaterial(0x54ffd9, 0.88, true),
      backboneAHalo: haloMaterials(0x54ffd9, [0.12, 0.045, 0.014]),
      backboneB: stripMaterial(0x9a9cff, 0.84, true),
      backboneBHalo: haloMaterials(0x9a9cff, [0.105, 0.04, 0.012]),
      singleCore: stripMaterial(0xf8fffd, 0, true),
      singleGlow: stripMaterial(0x54ffd9, 0, true),
      extract: {
        core: stripMaterial(0xffffff, 0.96, true),
        glow: haloMaterials(0x7fffe6, [0.22, 0.08, 0.025]),
      },
    }

    const totalPairs = 32
    pairRefs.current = []
    selectableRefs.current = []
    const helixBackbones = [
      makeBackbone(totalPairs, 0, materials.backboneAHalo[0], 0.058),
      makeBackbone(totalPairs, 0, materials.backboneAHalo[1], 0.12),
      makeBackbone(totalPairs, 0, materials.backboneAHalo[2], 0.22),
      makeBackbone(totalPairs, Math.PI, materials.backboneBHalo[0], 0.058),
      makeBackbone(totalPairs, Math.PI, materials.backboneBHalo[1], 0.12),
      makeBackbone(totalPairs, Math.PI, materials.backboneBHalo[2], 0.22),
      makeBackbone(totalPairs, 0, materials.backboneA, 0.026),
      makeBackbone(totalPairs, Math.PI, materials.backboneB, 0.026),
    ]
    const singleStrands = [
      makeSingleBackbone(totalPairs, materials.singleGlow, 0.12),
      makeSingleBackbone(totalPairs, materials.singleCore, 0.04),
    ]
    helixBackbones.forEach((mesh) => dna.add(mesh))
    singleStrands.forEach((mesh) => dna.add(mesh))

    const levelByPairIndex = new Map()
    const usableSpan = totalPairs - 8
    levelCards.forEach((level, levelIndex) => {
      const pairIndex = 4 + Math.round((usableSpan * levelIndex) / Math.max(levelCards.length - 1, 1))
      levelByPairIndex.set(pairIndex, level)
    })

    for (let i = 0; i < totalPairs; i += 1) {
      const level = levelByPairIndex.get(i)
      if (!level && i % 7 !== 0) continue
      const pair = makeBasePair(i, totalPairs, materials, { large: Boolean(level), level })
      pairRefs.current.push(pair)
      if (level) selectableRefs.current.push(pair)
      dna.add(pair)
    }

    const ambient = new THREE.AmbientLight(0x5dc9c3, 1.05)
    const key = new THREE.DirectionalLight(0xffffff, 2.2)
    key.position.set(3.6, 5.4, 6.2)
    const rim = new THREE.PointLight(0x4ee0c1, 10, 15)
    rim.position.set(-3.8, -2.4, 4.8)
    const soft = new THREE.PointLight(0x8b8cff, 6, 16)
    soft.position.set(4.2, 2.2, 2.8)
    scene.add(ambient, key, rim, soft)

    sceneRef.current = { scene, camera, renderer, root, dna, materials, totalPairs, helixBackbones, singleStrands, startedAt: performance.now() }

    function resize() {
      const rect = mount.getBoundingClientRect()
      const width = Math.max(rect.width, 1)
      const height = Math.max(rect.height, 1)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      renderer.setSize(width, height, false)
    }

    resize()
    window.addEventListener('resize', resize)

    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()
    let hoveredId = null

    function findSelectable(object) {
      let node = object
      while (node) {
        if (node.userData?.selectable) return node
        node = node.parent
      }
      return null
    }

    function pickLevel(clientX, clientY) {
      const rect = renderer.domElement.getBoundingClientRect()
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(pointer, camera)
      const hit = raycaster
        .intersectObjects(selectableRefs.current, true)
        .map((item) => findSelectable(item.object))
        .find(Boolean)
      return hit?.userData?.level ? hit : null
    }

    function isUiTarget(target) {
      return Boolean(target?.closest?.('a, button, input, textarea, select, label'))
    }

    function handlePointerMove(event) {
      if (stageRef.current.mode !== 'selecting' || isUiTarget(event.target)) {
        document.body.style.cursor = ''
        return
      }
      if (lastPointerYRef.current == null) {
        lastPointerYRef.current = event.clientY
      } else {
        const delta = event.clientY - lastPointerYRef.current
        lastPointerYRef.current = event.clientY
        unwindTargetRef.current = THREE.MathUtils.clamp(unwindTargetRef.current + delta / 420, 0, 1)
        actionsRef.current.setUnwind?.(unwindTargetRef.current)
      }
      const hit = pickLevel(event.clientX, event.clientY)
      document.body.style.cursor = hit ? 'pointer' : ''
      const nextId = hit?.userData?.level?.id || null
      if (nextId !== hoveredId) {
        hoveredId = nextId
        actionsRef.current.setStageMode?.('home', hit?.userData?.level || null)
      }
    }

    async function handlePointerDown(event) {
      if (stageRef.current.mode !== 'selecting' || selectingRef.current || isUiTarget(event.target)) return
      const hit = pickLevel(event.clientX, event.clientY)
      const level = hit?.userData?.level
      if (!level?.playable) return
      selectingRef.current = true
      try {
        await actionsRef.current.playExtraction?.(level)
        actionsRef.current.navigate?.(`/quiz/${level.chapterId}/${level.levelId}`)
      } finally {
        selectingRef.current = false
        document.body.style.cursor = ''
      }
    }

    window.addEventListener('pointermove', handlePointerMove)
    window.addEventListener('pointerdown', handlePointerDown)

    let raf = 0
    const scaleTarget = new THREE.Vector3()
    const positionTarget = new THREE.Vector3()
    function tick(now) {
      const state = sceneRef.current
      if (!state) return
      const currentMode = stageRef.current.mode
      if (currentMode !== previousModeRef.current) {
        previousModeRef.current = currentMode
        lastPointerYRef.current = null
        if (currentMode === 'selecting' || currentMode === 'home') {
          unwindTargetRef.current = 0
          unwindCurrentRef.current = 0
        }
        if (currentMode === 'extracting') {
          unwindTargetRef.current = 1
        }
      }
      const isMobile = window.innerWidth < 700
      const isHome = currentMode === 'home'
      const isChoosing = currentMode === 'selecting'
      const isExtracting = currentMode === 'extracting'
      const choiceLayout = isChoosing || isExtracting
      if (!choiceLayout) unwindTargetRef.current = 0
      if (isExtracting) unwindTargetRef.current = 1
      unwindCurrentRef.current += (unwindTargetRef.current - unwindCurrentRef.current) * 0.075
      const unwindAmount = unwindCurrentRef.current
      const routeTilt = choiceLayout ? 0 : isHome ? (isMobile ? 0.52 : 0.78) : 0.5
      const routeZ = choiceLayout ? 0 : isHome ? (isMobile ? 0.42 : 0.98) : (isMobile ? -0.1 : -0.45)
      const routeScale = choiceLayout ? (isMobile ? 0.82 : 0.84) : isHome ? (isMobile ? 1.16 : 1.34) : 0.82
      positionTarget.set(
        choiceLayout ? (isMobile ? 0.42 : 2.15) : isHome ? (isMobile ? 0.2 : 1.45) : 0,
        choiceLayout ? (isMobile ? -0.18 : -0.02) : isHome ? (isMobile ? -0.5 : -0.62) : 0,
        0,
      )
      camera.position.set(isMobile ? 0 : 0.55, isMobile ? 0.22 : 0.04, isMobile ? 9.2 : 7.35)
      const poseEase = choiceLayout ? 0.085 : 0.025
      state.root.rotation.x += (routeTilt - state.root.rotation.x) * poseEase
      state.root.rotation.z += (routeZ - state.root.rotation.z) * poseEase
      state.root.position.lerp(positionTarget, choiceLayout ? 0.075 : 0.035)
      scaleTarget.set(routeScale, routeScale, routeScale)
      state.root.scale.lerp(scaleTarget, choiceLayout ? 0.06 : 0.035)
      if (choiceLayout) {
        state.dna.rotation.y += (-0.18 - state.dna.rotation.y) * 0.055
      } else {
        state.dna.rotation.y += isExtracting ? 0.009 : isHome ? 0.0042 : 0.0022
      }
      state.dna.rotation.x = Math.sin(now * 0.00035) * (choiceLayout ? 0.015 : 0.06)

      state.helixBackbones.forEach((mesh, index) => {
        const baseOpacity = mesh.material.userData.baseOpacity ?? mesh.material.opacity
        mesh.material.opacity = baseOpacity * (choiceLayout ? 1 - unwindAmount * 0.68 : 1)
      })
      state.singleStrands.forEach((mesh, index) => {
        const baseOpacity = index === 0 ? 0.18 : 0.76
        mesh.material.opacity = choiceLayout ? baseOpacity * unwindAmount : 0
      })

      pairRefs.current.forEach((pair) => {
        const pose = interpolatePair(pair.userData.index, state.totalPairs, unwindAmount)
        pair.userData.segments?.forEach(({ mesh, from, to }) => {
          updateCapsule(mesh, pose[from], pose[to])
        })
        if (pair.userData.label) {
          pair.userData.label.position.set(pose.right.x + 0.54, pose.y + 0.1, pose.right.z)
          pair.userData.label.material.opacity = choiceLayout ? Math.max(0, (unwindAmount - 0.12) / 0.88) * 0.95 : 0
        }
      })

      selectableRefs.current.forEach((pair) => {
        const targetScale = pair.userData.targetScale || 1
        const next = pair.scale.x + (targetScale - pair.scale.x) * 0.1
        pair.scale.setScalar(next)
      })

      renderer.render(scene, camera)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerdown', handlePointerDown)
      document.body.style.cursor = ''
      mount.removeChild(renderer.domElement)
      scene.traverse((object) => {
        object.geometry?.dispose?.()
        if (Array.isArray(object.material)) object.material.forEach((m) => m.dispose?.())
        else object.material?.dispose?.()
      })
      renderer.dispose()
      sceneRef.current = null
      extractionRef.current = null
    }
  }, [reducedMotion])

  useEffect(() => {
    const state = sceneRef.current
    if (!state) return
    pairRefs.current.forEach((pair, index) => {
      const active = Boolean(focusLevel && pair.userData.level?.id === focusLevel.id)
      pair.userData.targetScale = active ? 1.18 : 1
    })
  }, [focusLevel])

  useEffect(() => {
    const state = sceneRef.current
    if (!state || !extraction?.level) return undefined

    const pairStep = Math.max(1, Math.floor((state.totalPairs - 8) / 6))
    const index = Math.min(state.totalPairs - 3, 4 + (extraction.level.order - 1) * pairStep)
    const extracted = makeBasePair(index, state.totalPairs, {
      left: [state.materials.extract],
      right: [state.materials.extract],
    }, { large: true, level: extraction.level })
    const pose = interpolatePair(index, state.totalPairs, 1)
    extracted.userData.segments?.forEach(({ mesh, from, to }) => {
      updateCapsule(mesh, pose[from], pose[to])
    })
    if (extracted.userData.label) {
      extracted.userData.label.position.set(pose.right.x + 0.54, pose.y + 0.1, pose.right.z)
      extracted.userData.label.material.opacity = 1
    }
    extracted.rotation.copy(state.dna.rotation)
    state.root.add(extracted)
    extractionRef.current = extracted

    const start = performance.now()
    let raf = 0
    function animate(now) {
      const elapsed = Math.min((now - start) / 1280, 1)
      const eased = 1 - (1 - elapsed) ** 3
      extracted.position.set(eased * (window.innerWidth < 700 ? 0.18 : 1.15), eased * -0.28, eased * 4.7)
      extracted.scale.setScalar(1 + eased * 2.8)
      extracted.rotation.y += 0.038
      extracted.rotation.z += 0.006
      if (elapsed < 1) raf = requestAnimationFrame(animate)
    }
    raf = requestAnimationFrame(animate)

    return () => {
      cancelAnimationFrame(raf)
      state.root.remove(extracted)
      extracted.traverse((object) => {
        object.geometry?.dispose?.()
      })
      extractionRef.current = null
    }
  }, [extraction])

  return (
    <div className={`dna-stage dna-stage-${mode}`} aria-hidden="true" ref={mountRef}>
      {fallback && (
        <div className="dna-fallback">
          <span />
          <span />
        </div>
      )}
    </div>
  )
}
