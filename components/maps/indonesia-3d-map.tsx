'use client'

import React, { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import {
  INDONESIA_ISLANDS_POLYGONS,
  REGION_CAMERA_VIEW,
  UT_DAERAH_BY_CODE,
  type UtRegion,
} from '@/lib/ut-daerah-geo'

export type MapMetricKey =
  | 'totalCount'
  | 'aktifCount'
  | 'nonAktifCount'
  | 'belumRegCount'
  | 'belumBayarCount'

export interface UpbjjMapPoint {
  kodeUpbjj: string
  namaUpbjj: string
  lat: number
  lng: number
  region: string
  aktifCount: number
  nonAktifCount: number
  belumRegCount: number
  belumBayarCount: number
  totalCount: number
  prodiBreakdown: Array<{
    fakultasCode?: string
    prodiCode: string
    prodiName: string
    aktifCount: number
    nonAktifCount: number
    belumRegCount: number
    belumBayarCount: number
    totalCount: number
  }>
}

interface Indonesia3DMapProps {
  points: UpbjjMapPoint[]
  metric: MapMetricKey
  selectedKode: string | null
  selectedRegion: Exclude<UtRegion, 'Luar Negeri'> | null
  cardOpen?: boolean
  fullViewport?: boolean
  theme?: 'dark' | 'light'
  onSelectPoint: (point: UpbjjMapPoint) => void
  onSelectRegion: (region: Exclude<UtRegion, 'Luar Negeri'> | null) => void
}

const CENTER_LNG = 117.8
const CENTER_LAT = -2.4
const SCALE_X = 0.78
const SCALE_Z = 0.88
const ISLAND_HEIGHT = 0.44

function projectLngLat(lng: number, lat: number): [number, number] {
  return [(lng - CENTER_LNG) * SCALE_X, -(lat - CENTER_LAT) * SCALE_Z]
}

/** Warna bola berdasarkan persentase mahasiswa aktif: 0% terakota redup -> 25% emas gading -> 50%+ hijau sage */
function getActiveRateColor(pct: number): THREE.Color {
  const terracotta = new THREE.Color('#b56553')
  const ivoryGold = new THREE.Color('#d8be7d')
  const sageGreen = new THREE.Color('#6ea388')
  const clamped = Math.max(0, Math.min(50, pct))
  if (clamped <= 25) {
    return terracotta.clone().lerp(ivoryGold, clamped / 25)
  }
  return ivoryGold.clone().lerp(sageGreen, (clamped - 25) / 25)
}

function createHaloTexture(): THREE.CanvasTexture {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  grad.addColorStop(0, 'rgba(255, 248, 228, 0.95)')
  grad.addColorStop(0.28, 'rgba(255, 242, 210, 0.48)')
  grad.addColorStop(0.65, 'rgba(216, 190, 125, 0.14)')
  grad.addColorStop(1, 'rgba(216, 190, 125, 0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, size, size)
  const tex = new THREE.CanvasTexture(canvas)
  tex.needsUpdate = true
  return tex
}

export function Indonesia3DMap({
  points,
  metric,
  selectedKode,
  selectedRegion,
  cardOpen = true,
  fullViewport = false,
  theme = 'dark',
  onSelectPoint,
  onSelectRegion,
}: Indonesia3DMapProps) {
  const isLight = theme === 'light'
  const containerRef = useRef<HTMLDivElement>(null)
  const [hoveredInfo, setHoveredInfo] = useState<{
    point: UpbjjMapPoint
    x: number
    y: number
  } | null>(null)
  const labelElsRef = useRef<Map<string, HTMLDivElement>>(new Map())
  const labelCandidates = useMemo(() => {
    const base = points
      .filter((pt) => (selectedRegion ? pt.region === selectedRegion : true))
      .sort((a, b) => (b.totalCount || 0) - (a.totalCount || 0))
    const top = base.slice(0, selectedRegion ? 12 : 7)
    // Pastikan Layanan Luar Negeri selalu ikut tampil di tampilan seluruh Indonesia
    if (!selectedRegion) {
      const ln = points.find((pt) => pt.kodeUpbjj === '90')
      if (ln && !top.some((t) => t.kodeUpbjj === '90')) {
        top.push(ln)
      }
    }
    return top
  }, [points, selectedRegion])

  const onSelectPointRef = useRef(onSelectPoint)
  onSelectPointRef.current = onSelectPoint
  const onSelectRegionRef = useRef(onSelectRegion)
  onSelectRegionRef.current = onSelectRegion
  const selectedKodeRef = useRef(selectedKode)
  selectedKodeRef.current = selectedKode
  const selectedRegionRef = useRef(selectedRegion)
  selectedRegionRef.current = selectedRegion
  const cardOpenRef = useRef(cardOpen)
  cardOpenRef.current = cardOpen

  const sceneRef = useRef<THREE.Scene | null>(null)
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null)
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null)
  const pointsGroupRef = useRef<THREE.Group | null>(null)
  const arcsGroupRef = useRef<THREE.Group | null>(null)
  const islandGroupsRef = useRef<
    Map<
      Exclude<UtRegion, 'Luar Negeri'>,
      {
        group: THREE.Group
        topMat: THREE.MeshStandardMaterial
        sideMat: THREE.MeshStandardMaterial
        edgeMat: THREE.LineBasicMaterial
        targetY: number
      }
    >
  >(new Map())
  const contourLinesRef = useRef<Array<{ mat: THREE.LineBasicMaterial; baseOpacity: number }>>([])
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null)
  const keyLightRef = useRef<THREE.DirectionalLight | null>(null)
  const shadowMatRef = useRef<THREE.ShadowMaterial | null>(null)
  const stageRingsRef = useRef<Array<{ mat: THREE.MeshBasicMaterial; baseOpacity: number }>>([])
  const stageDiscMatRef = useRef<THREE.MeshBasicMaterial | null>(null)
  const dustMatRef = useRef<THREE.PointsMaterial | null>(null)

  const sphereEntriesRef = useRef<
    Array<{
      kodeUpbjj: string
      point: UpbjjMapPoint
      wrapper: THREE.Group
      glassMat: THREE.MeshPhysicalMaterial
      coreMat: THREE.MeshBasicMaterial
      haloMat: THREE.SpriteMaterial
      ringMesh: THREE.Mesh
      hitMesh: THREE.Mesh
      basePos: THREE.Vector3
      targetScale: number
      currentScale: number
      targetColor: THREE.Color
      phase: number
      appearDelay: number
    }>
  >([])

  const arcPulsesRef = useRef<
    Array<{ curve: THREE.QuadraticBezierCurve3; mesh: THREE.Mesh; speed: number; offset: number }>
  >([])

  // Kamera animasi halus (orbit, pembesaran pulau, dan geseran tetikus)
  const camStateRef = useRef({
    theta: 0.04,
    phi: 0.72,
    radius: 34,
    targetX: 2.0,
    targetZ: 0.2,
    animActive: false,
    animStart: 0,
    animDuration: 1250,
    fromTheta: 0.04,
    fromPhi: 0.72,
    fromRadius: 34,
    fromTargetX: 2.0,
    fromTargetZ: 0.2,
    toTheta: 0.04,
    toPhi: 0.72,
    toRadius: 34,
    toTargetX: 2.0,
    toTargetZ: 0.2,
    mouseX: 0,
    mouseY: 0,
  })

  const getOverviewCamera = () => {
    const el = containerRef.current
    const w = el?.clientWidth || 1280
    const h = el?.clientHeight || 720
    const aspect = w / Math.max(1, h)
    const isNarrow = w < 768
    const baseRadius = isNarrow ? 50 : aspect < 1.35 ? 43 : 35.5
    // Geser titik bidik sedikit ke kanan saat kartu terbuka di desktop agar peta utuh tidak tertutup kartu
    const offsetX = !isNarrow && cardOpenRef.current ? 3.2 : 0
    return {
      theta: 0.03,
      phi: 0.74,
      radius: baseRadius,
      targetX: offsetX,
      targetZ: isNarrow ? 1.2 : 0.3,
    }
  }

  const animateCameraTo = (
    dest: { theta: number; phi: number; radius: number; targetX: number; targetZ: number },
    duration = 1250
  ) => {
    const s = camStateRef.current
    s.fromTheta = s.theta
    s.fromPhi = s.phi
    s.fromRadius = s.radius
    s.fromTargetX = s.targetX
    s.fromTargetZ = s.targetZ
    s.toTheta = dest.theta
    s.toPhi = dest.phi
    s.toRadius = dest.radius
    s.toTargetX = dest.targetX
    s.toTargetZ = dest.targetZ
    s.animDuration = duration
    s.animStart = performance.now()
    s.animActive = true
  }

  // Trigger camera transition when selectedRegion or cardOpen changes
  useEffect(() => {
    if (selectedRegion) {
      const view = REGION_CAMERA_VIEW[selectedRegion]
      const [tx, tz] = projectLngLat(view.lng, view.lat)
      const el = containerRef.current
      const w = el?.clientWidth || 1280
      const isNarrow = w < 768
      const cardShift = !isNarrow && cardOpenRef.current ? 1.6 : 0
      animateCameraTo(
        {
          theta: 0.05,
          phi: 0.66,
          radius: isNarrow ? view.distance * 1.28 : view.distance,
          targetX: tx + cardShift,
          targetZ: tz,
        },
        1250
      )
    } else {
      animateCameraTo(getOverviewCamera(), 1200)
    }
  }, [selectedRegion, cardOpen])

  // Update island lift, highlight state, & 3D scene theme
  useEffect(() => {
    islandGroupsRef.current.forEach((entry, region) => {
      const isSel = selectedRegion === region
      const dimmed = selectedRegion !== null && !isSel
      entry.targetY = isSel ? 0.34 : 0
      if (isLight) {
        entry.topMat.color.set(isSel ? '#3e6896' : dimmed ? '#9db3c9' : '#5e84ad')
        entry.sideMat.color.set(isSel ? '#244263' : dimmed ? '#60778f' : '#365475')
        entry.edgeMat.color.set('#b48b3e')
        entry.edgeMat.opacity = isSel ? 0.8 : dimmed ? 0.2 : 0.52
      } else {
        entry.topMat.color.set(isSel ? '#496a90' : dimmed ? '#24364b' : '#3a5574')
        entry.sideMat.color.set(isSel ? '#233852' : dimmed ? '#121e2c' : '#1a2b40')
        entry.edgeMat.color.set('#d4b26a')
        entry.edgeMat.opacity = isSel ? 0.72 : dimmed ? 0.14 : 0.42
      }
    })

    if (hemiLightRef.current) {
      hemiLightRef.current.color.set(isLight ? '#ffffff' : '#c8dcf2')
      hemiLightRef.current.groundColor.set(isLight ? '#b8cde2' : '#0b1624')
      hemiLightRef.current.intensity = isLight ? 1.25 : 0.95
    }
    if (keyLightRef.current) {
      keyLightRef.current.color.set(isLight ? '#fff8eb' : '#fff2da')
      keyLightRef.current.intensity = isLight ? 1.35 : 1.45
    }
    if (shadowMatRef.current) {
      shadowMatRef.current.opacity = isLight ? 0.2 : 0.36
    }
    if (stageDiscMatRef.current) {
      stageDiscMatRef.current.color.set(isLight ? '#cadbeb' : '#09182b')
      stageDiscMatRef.current.opacity = isLight ? 0.35 : 0.45
    }
    for (const sr of stageRingsRef.current) {
      sr.mat.color.set(isLight ? '#7c9abb' : '#2a4a6e')
      sr.mat.opacity = isLight ? sr.baseOpacity * 1.2 : sr.baseOpacity
    }
    if (dustMatRef.current) {
      dustMatRef.current.color.set(isLight ? '#7a95b5' : '#e6d8b8')
      dustMatRef.current.opacity = isLight ? 0.22 : 0.28
    }
    for (const cl of contourLinesRef.current) {
      cl.mat.color.set(isLight ? '#5d81a8' : '#7da3c8')
    }
  }, [selectedRegion, isLight])

  // Setup Three.js scene
  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const width = container.clientWidth || 960
    const height = container.clientHeight || 620
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false

    const scene = new THREE.Scene()
    sceneRef.current = scene

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 220)
    cameraRef.current = camera

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
    renderer.setSize(width, height)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.05
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    container.appendChild(renderer.domElement)
    rendererRef.current = renderer

    // Set initial overview camera
    const initCam = getOverviewCamera()
    Object.assign(camStateRef.current, initCam)

    // Warm calm multi-directional lighting
    const hemiLight = new THREE.HemisphereLight('#c8dcf2', '#0b1624', 0.95)
    hemiLightRef.current = hemiLight
    scene.add(hemiLight)

    const keyLight = new THREE.DirectionalLight('#fff2da', 1.45)
    keyLightRef.current = keyLight
    keyLight.position.set(16, 26, 18)
    keyLight.castShadow = true
    keyLight.shadow.mapSize.set(1024, 1024)
    keyLight.shadow.camera.near = 2
    keyLight.shadow.camera.far = 80
    keyLight.shadow.camera.left = -28
    keyLight.shadow.camera.right = 28
    keyLight.shadow.camera.top = 20
    keyLight.shadow.camera.bottom = -20
    keyLight.shadow.bias = -0.0005
    scene.add(keyLight)

    const rimLight = new THREE.DirectionalLight('#7fa4c8', 0.55)
    rimLight.position.set(-22, 12, -16)
    scene.add(rimLight)

    // Soft shadow receiver plane beneath archipelago
    const shadowMat = new THREE.ShadowMaterial({ opacity: 0.36 })
    shadowMatRef.current = shadowMat
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(140, 80),
      shadowMat
    )
    shadowPlane.rotation.x = -Math.PI / 2
    shadowPlane.position.y = -0.04
    shadowPlane.receiveShadow = true
    scene.add(shadowPlane)

    // Smooth 3D stage disc & subtle concentric horizon rings (no boxy grid)
    const stageDiscMat = new THREE.MeshBasicMaterial({
      color: '#09182b',
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    })
    stageDiscMatRef.current = stageDiscMat
    const stageDisc = new THREE.Mesh(new THREE.CircleGeometry(36, 72), stageDiscMat)
    stageDisc.rotation.x = -Math.PI / 2
    stageDisc.position.y = -0.045
    scene.add(stageDisc)

    stageRingsRef.current = []
    ;[18, 25, 33].forEach((r, idx) => {
      const baseOpacity = 0.18 - idx * 0.045
      const ringMat = new THREE.MeshBasicMaterial({
        color: '#2a4a6e',
        transparent: true,
        opacity: baseOpacity,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
      const ring = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.06, 96), ringMat)
      ring.rotation.x = -Math.PI / 2
      ring.position.y = -0.032
      stageRingsRef.current.push({ mat: ringMat, baseOpacity })
      scene.add(ring)
    })

    // Subtle floating light dust particles
    const dustCount = reducedMotion ? 60 : 160
    const dustPositions = new Float32Array(dustCount * 3)
    for (let i = 0; i < dustCount; i++) {
      dustPositions[i * 3] = (Math.random() - 0.5) * 64
      dustPositions[i * 3 + 1] = 0.4 + Math.random() * 11
      dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 36
    }
    const dustGeo = new THREE.BufferGeometry()
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3))
    const dustMat = new THREE.PointsMaterial({
      color: '#e6d8b8',
      size: 0.09,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    })
    dustMatRef.current = dustMat
    const dustPoints = new THREE.Points(dustGeo, dustMat)
    scene.add(dustPoints)

    // Build 3D extruded islands grouped by region + topographic contours
    const mapRoot = new THREE.Group()
    scene.add(mapRoot)

    const regions: Array<Exclude<UtRegion, 'Luar Negeri'>> = [
      'Sumatera',
      'Jawa',
      'Kalimantan',
      'Sulawesi',
      'Bali & Nusa Tenggara',
      'Maluku & Papua',
    ]

    islandGroupsRef.current.clear()
    contourLinesRef.current = []

    for (const reg of regions) {
      const group = new THREE.Group()
      group.userData = { region: reg }
      const topMat = new THREE.MeshStandardMaterial({
        color: '#3a5574',
        roughness: 0.72,
        metalness: 0.12,
      })
      const sideMat = new THREE.MeshStandardMaterial({
        color: '#1a2b40',
        roughness: 0.85,
        metalness: 0.08,
      })
      const edgeMat = new THREE.LineBasicMaterial({
        color: '#d4b26a',
        transparent: true,
        opacity: 0.42,
      })
      mapRoot.add(group)
      islandGroupsRef.current.set(reg, { group, topMat, sideMat, edgeMat, targetY: 0 })
    }

    const islandMeshesForHit: THREE.Mesh[] = []

    INDONESIA_ISLANDS_POLYGONS.forEach((island) => {
      const regEntry = islandGroupsRef.current.get(island.region)
      if (!regEntry) return

      const shape = new THREE.Shape()
      const pts2d: Array<[number, number]> = []
      island.coords.forEach(([lng, lat], idx) => {
        const [px, pz] = projectLngLat(lng, lat)
        pts2d.push([px, pz])
        if (idx === 0) shape.moveTo(px, -pz)
        else shape.lineTo(px, -pz)
      })
      shape.closePath()

      const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
        depth: ISLAND_HEIGHT,
        bevelEnabled: true,
        bevelThickness: 0.05,
        bevelSize: 0.05,
        bevelSegments: 2,
      })
      extrudeGeo.rotateX(-Math.PI / 2)

      const mesh = new THREE.Mesh(extrudeGeo, [regEntry.topMat, regEntry.sideMat])
      mesh.castShadow = true
      mesh.receiveShadow = true
      mesh.userData = { region: island.region }
      regEntry.group.add(mesh)
      islandMeshesForHit.push(mesh)

      // Subtle warm golden shoreline rim
      const rimPts = pts2d.map(([px, pz]) => new THREE.Vector3(px, ISLAND_HEIGHT + 0.055, pz))
      rimPts.push(rimPts[0].clone())
      const rimLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(rimPts),
        regEntry.edgeMat
      )
      regEntry.group.add(rimLine)

      // 3 outward-fading topographic contour rings around the island
      const cx = pts2d.reduce((s, p) => s + p[0], 0) / pts2d.length
      const cz = pts2d.reduce((s, p) => s + p[1], 0) / pts2d.length
      ;[1.07, 1.15, 1.24].forEach((scaleFactor, cIdx) => {
        const contourPts = pts2d.map(([px, pz]) => {
          const dx = px - cx
          const dz = pz - cz
          return new THREE.Vector3(cx + dx * scaleFactor, 0.02 + cIdx * 0.004, cz + dz * scaleFactor)
        })
        contourPts.push(contourPts[0].clone())
        const baseOpacity = 0.19 - cIdx * 0.055
        const cMat = new THREE.LineBasicMaterial({
          color: '#7da3c8',
          transparent: true,
          opacity: baseOpacity,
          depthWrite: false,
        })
        contourLinesRef.current.push({ mat: cMat, baseOpacity })
        const cLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(contourPts), cMat)
        mapRoot.add(cLine)
      })
    })

    const pointsGroup = new THREE.Group()
    scene.add(pointsGroup)
    pointsGroupRef.current = pointsGroup

    const arcsGroup = new THREE.Group()
    scene.add(arcsGroup)
    arcsGroupRef.current = arcsGroup

    // Interaction: smooth orbit, wheel zoom, mouse viewpoint shift, tap detection
    let isDragging = false
    let downX = 0
    let downY = 0
    let prevX = 0
    let prevY = 0
    let lastPinchDist = 0
    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true
      downX = e.clientX
      downY = e.clientY
      prevX = e.clientX
      prevY = e.clientY
    }

    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect()
      camStateRef.current.mouseX = ((e.clientX - rect.left) / rect.width) * 2 - 1
      camStateRef.current.mouseY = -((e.clientY - rect.top) / rect.height) * 2 + 1

      if (isDragging) {
        camStateRef.current.animActive = false
        const dx = e.clientX - prevX
        const dy = e.clientY - prevY
        camStateRef.current.theta = Math.max(
          -0.65,
          Math.min(0.65, camStateRef.current.theta - dx * 0.0045)
        )
        camStateRef.current.phi = Math.max(
          0.35,
          Math.min(1.18, camStateRef.current.phi - dy * 0.0045)
        )
        prevX = e.clientX
        prevY = e.clientY
        setHoveredInfo(null)
        return
      }

      // Hover detection for spheres
      pointer.x = camStateRef.current.mouseX
      pointer.y = camStateRef.current.mouseY
      raycaster.setFromCamera(pointer, camera)
      const hits = raycaster.intersectObjects(
        sphereEntriesRef.current.map((s) => s.hitMesh),
        false
      )
      if (hits.length > 0) {
        const kode = hits[0].object.userData?.kodeUpbjj
        const entry = sphereEntriesRef.current.find((s) => s.kodeUpbjj === kode)
        if (entry) {
          renderer.domElement.style.cursor = 'pointer'
          setHoveredInfo({
            point: entry.point,
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
          })
          return
        }
      }

      // Hover cursor over islands
      const islandHits = raycaster.intersectObjects(islandMeshesForHit, false)
      renderer.domElement.style.cursor = islandHits.length > 0 ? 'pointer' : 'grab'
      setHoveredInfo(null)
    }

    const onPointerUp = (e: PointerEvent) => {
      if (!isDragging) return
      isDragging = false
      const moved = Math.hypot(e.clientX - downX, e.clientY - downY)
      if (moved >= 6) return // Dragging to rotate never counts as tap

      const rect = renderer.domElement.getBoundingClientRect()
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(pointer, camera)

      // 1. Check sphere tap first
      const sphereHits = raycaster.intersectObjects(
        sphereEntriesRef.current.map((s) => s.hitMesh),
        false
      )
      if (sphereHits.length > 0) {
        const kode = sphereHits[0].object.userData?.kodeUpbjj
        const entry = sphereEntriesRef.current.find((s) => s.kodeUpbjj === kode)
        if (entry) {
          onSelectPointRef.current(entry.point)
          return
        }
      }

      // 2. Check island tap
      const islandHits = raycaster.intersectObjects(islandMeshesForHit, false)
      if (islandHits.length > 0) {
        const tappedRegion = islandHits[0].object.userData?.region as Exclude<
          UtRegion,
          'Luar Negeri'
        >
        if (tappedRegion) {
          onSelectRegionRef.current(
            selectedRegionRef.current === tappedRegion ? null : tappedRegion
          )
        }
      }
      // Tap sea -> does nothing
    }

    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      camStateRef.current.animActive = false
      camStateRef.current.radius = Math.max(
        10,
        Math.min(58, camStateRef.current.radius + e.deltaY * 0.015)
      )
    }

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        lastPinchDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        )
      }
    }

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        const d = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        )
        const diff = lastPinchDist - d
        camStateRef.current.radius = Math.max(
          10,
          Math.min(58, camStateRef.current.radius + diff * 0.05)
        )
        lastPinchDist = d
      }
    }

    const dom = renderer.domElement
    dom.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    dom.addEventListener('wheel', onWheel, { passive: false })
    dom.addEventListener('touchstart', onTouchStart, { passive: true })
    dom.addEventListener('touchmove', onTouchMove, { passive: true })

    const onResize = () => {
      if (!container) return
      const w = container.clientWidth
      const h = container.clientHeight
      camera.aspect = w / Math.max(1, h)
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    }
    window.addEventListener('resize', onResize)

    let rafId = 0
    const startTime = performance.now()
    const labelWorldPos = new THREE.Vector3()

    const animate = () => {
      rafId = requestAnimationFrame(animate)
      const now = performance.now()
      const elapsed = (now - startTime) * 0.001

      // 1. Camera tweening (always animated even under reduced motion for user-triggered focus)
      const cs = camStateRef.current
      if (cs.animActive) {
        const t = Math.min(1, (now - cs.animStart) / cs.animDuration)
        // Cubic ease-in-out
        const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
        cs.theta = cs.fromTheta + (cs.toTheta - cs.fromTheta) * ease
        cs.phi = cs.fromPhi + (cs.toPhi - cs.fromPhi) * ease
        cs.radius = cs.fromRadius + (cs.toRadius - cs.fromRadius) * ease
        cs.targetX = cs.fromTargetX + (cs.toTargetX - cs.fromTargetX) * ease
        cs.targetZ = cs.fromTargetZ + (cs.toTargetZ - cs.fromTargetZ) * ease
        if (t >= 1) cs.animActive = false
      }

      const pStrength = reducedMotion ? 0 : 0.045
      const effTheta = cs.theta + cs.mouseX * pStrength
      const effPhi = cs.phi + cs.mouseY * (pStrength * 0.65)

      camera.position.set(
        cs.targetX + cs.radius * Math.sin(effPhi) * Math.sin(effTheta),
        cs.radius * Math.cos(effPhi),
        cs.targetZ + cs.radius * Math.sin(effPhi) * Math.cos(effTheta)
      )
      camera.lookAt(cs.targetX, 0.4, cs.targetZ)

      // 2. Island lift smooth interpolation
      islandGroupsRef.current.forEach((entry) => {
        entry.group.position.y += (entry.targetY - entry.group.position.y) * 0.08
      })

      // 3. Slow contour pulse
      if (!reducedMotion) {
        const pulse = 0.85 + Math.sin(elapsed * 0.55) * 0.15
        for (const cl of contourLinesRef.current) {
          cl.mat.opacity = cl.baseOpacity * pulse
        }
        dustPoints.rotation.y = elapsed * 0.012
      }

      // 4. Animate spheres (grow-in stagger, bobbing, color lerp, active ring pulse)
      for (const s of sphereEntriesRef.current) {
        const regLift =
          islandGroupsRef.current.get(
            (s.point.region as Exclude<UtRegion, 'Luar Negeri'>) || 'Jawa'
          )?.group.position.y || 0

        const appearProgress = Math.max(0, Math.min(1, (elapsed - s.appearDelay) / 0.55))
        const appearEase = 1 - Math.pow(1 - appearProgress, 3)
        s.currentScale += (s.targetScale * appearEase - s.currentScale) * 0.12

        const bob = reducedMotion ? 0 : Math.sin(elapsed * 1.15 + s.phase) * 0.055
        s.wrapper.position.set(s.basePos.x, s.basePos.y + regLift + bob, s.basePos.z)
        s.wrapper.scale.setScalar(Math.max(0.001, s.currentScale))

        // Smooth color transition
        s.glassMat.color.lerp(s.targetColor, 0.08)
        s.glassMat.emissive.lerp(s.targetColor, 0.08)
        s.coreMat.color.lerp(s.targetColor, 0.08)
        s.haloMat.color.lerp(s.targetColor, 0.08)

        const isSel = selectedKodeRef.current === s.kodeUpbjj
        s.haloMat.opacity = isSel
          ? 0.85 + Math.sin(elapsed * 3.5) * 0.15
          : 0.52 + (reducedMotion ? 0 : Math.sin(elapsed * 1.6 + s.phase) * 0.08)

        s.ringMesh.position.y = ISLAND_HEIGHT + 0.06 + regLift
        if (isSel) {
          const ringPulse = 1.35 + Math.sin(elapsed * 4) * 0.25
          s.ringMesh.scale.setScalar(ringPulse)
          ;(s.ringMesh.material as THREE.MeshBasicMaterial).color.set('#f5d78e')
          ;(s.ringMesh.material as THREE.MeshBasicMaterial).opacity = 0.95
        } else {
          s.ringMesh.scale.setScalar(1)
          ;(s.ringMesh.material as THREE.MeshBasicMaterial).color.copy(s.targetColor)
          ;(s.ringMesh.material as THREE.MeshBasicMaterial).opacity = 0.45
        }
      }

      // 5. Animate subtle light pulses along arcs to Jakarta
      if (!reducedMotion) {
        for (const ap of arcPulsesRef.current) {
          const u = (elapsed * ap.speed + ap.offset) % 1
          const pos = ap.curve.getPoint(u)
          ap.mesh.position.copy(pos)
        }
      }

      renderer.render(scene, camera)

      // 6. Project top UT Daerah labels every frame via direct DOM transform (60fps smooth, zero React re-render)
      if (container) {
        const w = container.clientWidth
        const h = container.clientHeight
        const activeReg = selectedRegionRef.current
        const baseCandidates = sphereEntriesRef.current
          .filter((s) => (activeReg ? s.point.region === activeReg : true))
          .sort((a, b) => b.point.totalCount - a.point.totalCount)
        const candidates = baseCandidates.slice(0, activeReg ? 12 : 7)
        if (!activeReg) {
          const ln = sphereEntriesRef.current.find((s) => s.kodeUpbjj === '90')
          if (ln && !candidates.some((c) => c.kodeUpbjj === '90')) {
            candidates.push(ln)
          }
        }

        const placed: Array<{ x: number; y: number }> = []
        for (const c of candidates) {
          const el = labelElsRef.current.get(c.kodeUpbjj)
          if (!el) continue

          const regLift =
            islandGroupsRef.current.get(
              (c.point.region as Exclude<UtRegion, 'Luar Negeri'>) || 'Jawa'
            )?.group.position.y || 0

          labelWorldPos.set(c.basePos.x, c.basePos.y + regLift + 0.58, c.basePos.z)
          labelWorldPos.project(camera)

          if (labelWorldPos.z > 1) {
            el.style.opacity = '0'
            continue
          }

          const sx = (labelWorldPos.x * 0.5 + 0.5) * w
          const sy = (-labelWorldPos.y * 0.5 + 0.5) * h

          if (sx < 40 || sx > w - 40 || sy < 40 || sy > h - 50) {
            el.style.opacity = '0'
            continue
          }

          const overlaps = placed.some((p) => Math.abs(p.x - sx) < 110 && Math.abs(p.y - sy) < 42)
          if (overlaps) {
            el.style.opacity = '0'
            continue
          }

          placed.push({ x: sx, y: sy })
          el.style.transform = `translate3d(${sx.toFixed(2)}px, ${sy.toFixed(2)}px, 0) translate(-50%, -100%)`
          el.style.opacity = '1'
        }
      }
    }
    animate()

    return () => {
      cancelAnimationFrame(rafId)
      dom.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      dom.removeEventListener('wheel', onWheel)
      dom.removeEventListener('touchstart', onTouchStart)
      dom.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('resize', onResize)
      if (dom.parentNode === container) container.removeChild(dom)
      renderer.dispose()
    }
  }, [])

  // Build / update spheres & arcs when points or metric change
  useEffect(() => {
    const group = pointsGroupRef.current
    const arcsGroup = arcsGroupRef.current
    if (!group || !arcsGroup) return

    // Tampilkan seluruh UT Daerah termasuk Layanan Luar Negeri ('90') di peta 3D
    const mappablePoints = points
    const maxVal = Math.max(1, ...mappablePoints.map((p) => p[metric] || 0))

    // Rebuild if set of points changed, otherwise update targetScale & targetColor smoothly
    const existingByKode = new Map(sphereEntriesRef.current.map((s) => [s.kodeUpbjj, s]))
    const needsRebuild =
      mappablePoints.length !== sphereEntriesRef.current.length ||
      mappablePoints.some((p) => !existingByKode.has(p.kodeUpbjj))

    if (needsRebuild) {
      while (group.children.length > 0) group.remove(group.children[0])
      while (arcsGroup.children.length > 0) arcsGroup.remove(arcsGroup.children[0])
      sphereEntriesRef.current = []
      arcPulsesRef.current = []

      const haloTex = createHaloTexture()
      const sorted = [...mappablePoints].sort((a, b) => (b.totalCount || 0) - (a.totalCount || 0))

      sorted.forEach((pt, idx) => {
        const geoMeta = UT_DAERAH_BY_CODE.get(pt.kodeUpbjj)
        const trueLng = geoMeta?.lng ?? pt.lng
        const trueLat = geoMeta?.lat ?? pt.lat
        const dispLng = geoMeta?.displayLng ?? trueLng
        const dispLat = geoMeta?.displayLat ?? trueLat

        const [tx, tz] = projectLngLat(trueLng, trueLat)
        const [dx, dz] = projectLngLat(dispLng, dispLat)

        const val = pt[metric] || 0
        const norm = Math.sqrt(val / maxVal)
        const radius = val > 0 ? 0.16 + norm * 0.42 : 0.11

        const activePct = pt.totalCount > 0 ? (pt.aktifCount / pt.totalCount) * 100 : 0
        const color = getActiveRateColor(activePct)

        // Surface ring at true city coordinate
        const ringGeo = new THREE.RingGeometry(0.09, 0.14, 24)
        ringGeo.rotateX(-Math.PI / 2)
        const ringMat = new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.45,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
        const ringMesh = new THREE.Mesh(ringGeo, ringMat)
        ringMesh.position.set(tx, ISLAND_HEIGHT + 0.06, tz)
        group.add(ringMesh)

        // Subtle leader line if display position was spread (Java dense cluster)
        const floatHeight = ISLAND_HEIGHT + 0.46 + norm * 0.35
        if (Math.hypot(dx - tx, dz - tz) > 0.05) {
          const leaderGeo = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(tx, ISLAND_HEIGHT + 0.06, tz),
            new THREE.Vector3(dx, floatHeight, dz),
          ])
          const leaderLine = new THREE.Line(
            leaderGeo,
            new THREE.LineBasicMaterial({
              color: '#d8be7d',
              transparent: true,
              opacity: 0.32,
              depthWrite: false,
            })
          )
          group.add(leaderLine)
        }

        // Glass sphere wrapper
        const wrapper = new THREE.Group()
        wrapper.position.set(dx, floatHeight, dz)

        const glassMat = new THREE.MeshPhysicalMaterial({
          color,
          emissive: color,
          emissiveIntensity: 0.35,
          roughness: 0.14,
          metalness: 0.05,
          transmission: 0.55,
          transparent: true,
          opacity: 0.88,
          clearcoat: 1,
          clearcoatRoughness: 0.1,
        })
        const glassSphere = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 24), glassMat)
        wrapper.add(glassSphere)

        const coreMat = new THREE.MeshBasicMaterial({ color })
        const coreSphere = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 16), coreMat)
        wrapper.add(coreSphere)

        const haloMat = new THREE.SpriteMaterial({
          map: haloTex,
          color,
          transparent: true,
          opacity: 0.55,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
        const haloSprite = new THREE.Sprite(haloMat)
        haloSprite.scale.setScalar(3.3)
        wrapper.add(haloSprite)

        // Generous invisible touch hit area for mobile & desktop
        const hitMesh = new THREE.Mesh(
          new THREE.SphereGeometry(1.75, 12, 12),
          new THREE.MeshBasicMaterial({ visible: false })
        )
        hitMesh.userData = { kodeUpbjj: pt.kodeUpbjj }
        wrapper.add(hitMesh)

        group.add(wrapper)
        sphereEntriesRef.current.push({
          kodeUpbjj: pt.kodeUpbjj,
          point: pt,
          wrapper,
          glassMat,
          coreMat,
          haloMat,
          ringMesh,
          hitMesh,
          basePos: new THREE.Vector3(dx, floatHeight, dz),
          targetScale: radius,
          currentScale: 0.001,
          targetColor: color,
          phase: idx * 0.55,
          appearDelay: idx * 0.028,
        })
      })

      // Subtle light arcs from top 6 largest hubs to Jakarta ('21')
      const jakarta = sorted.find((p) => p.kodeUpbjj === '21')
      if (jakarta) {
        const jGeo = UT_DAERAH_BY_CODE.get('21')
        const [jx, jz] = projectLngLat(jGeo?.displayLng ?? jakarta.lng, jGeo?.displayLat ?? jakarta.lat)
        const jEnd = new THREE.Vector3(jx, ISLAND_HEIGHT + 0.65, jz)

        const hubs = sorted
          .filter((p) => p.kodeUpbjj !== '21' && p.kodeUpbjj !== '25' && p.totalCount > 0)
          .slice(0, 6)

        hubs.forEach((hub, hIdx) => {
          const hGeo = UT_DAERAH_BY_CODE.get(hub.kodeUpbjj)
          const [hx, hz] = projectLngLat(hGeo?.displayLng ?? hub.lng, hGeo?.displayLat ?? hub.lat)
          const start = new THREE.Vector3(hx, ISLAND_HEIGHT + 0.55, hz)
          const mid = start.clone().lerp(jEnd, 0.5)
          mid.y += Math.min(4.2, start.distanceTo(jEnd) * 0.22)

          const curve = new THREE.QuadraticBezierCurve3(start, mid, jEnd)
          const arcLine = new THREE.Line(
            new THREE.BufferGeometry().setFromPoints(curve.getPoints(36)),
            new THREE.LineBasicMaterial({
              color: '#d8be7d',
              transparent: true,
              opacity: 0.16,
              depthWrite: false,
            })
          )
          arcsGroup.add(arcLine)

          const pulseDot = new THREE.Mesh(
            new THREE.SphereGeometry(0.08, 8, 8),
            new THREE.MeshBasicMaterial({ color: '#f4e3b8', transparent: true, opacity: 0.72 })
          )
          arcsGroup.add(pulseDot)
          arcPulsesRef.current.push({
            curve,
            mesh: pulseDot,
            speed: 0.14,
            offset: hIdx * 0.17,
          })
        })
      }
    } else {
      // Smoothly update scale & color when metric changes
      for (const s of sphereEntriesRef.current) {
        const updated = mappablePoints.find((p) => p.kodeUpbjj === s.kodeUpbjj)
        if (!updated) continue
        s.point = updated
        const val = updated[metric] || 0
        const norm = Math.sqrt(val / maxVal)
        s.targetScale = val > 0 ? 0.16 + norm * 0.42 : 0.11
        const activePct = updated.totalCount > 0 ? (updated.aktifCount / updated.totalCount) * 100 : 0
        s.targetColor = getActiveRateColor(activePct)
      }
    }
  }, [points, metric])

  return (
    <div
      className={`relative w-full overflow-hidden select-none ${
        fullViewport
          ? 'h-full min-h-[560px]'
          : 'h-[480px] sm:h-[580px] rounded-2xl border border-slate-700/40'
      }`}
      style={{
        background: isLight
          ? 'radial-gradient(ellipse at 45% 42%, #f4f8fc 0%, #e1ebf5 58%, #cedced 100%)'
          : 'radial-gradient(ellipse at 45% 42%, #132842 0%, #0a1829 56%, #050c16 100%)',
      }}
    >
      <div ref={containerRef} className="w-full h-full" />

      {/* Subtle Vignette */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: isLight
            ? 'radial-gradient(circle at center, transparent 62%, rgba(148, 163, 184, 0.22) 100%)'
            : 'radial-gradient(circle at center, transparent 58%, rgba(4, 9, 18, 0.55) 100%)',
        }}
      />

      {/* Non-overlapping UT Daerah Floating Labels (Nama + Jumlah) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {labelCandidates.map((lbl) => (
          <div
            key={lbl.kodeUpbjj}
            ref={(el) => {
              if (el) labelElsRef.current.set(lbl.kodeUpbjj, el)
              else labelElsRef.current.delete(lbl.kodeUpbjj)
            }}
            style={{
              left: 0,
              top: 0,
              opacity: 0,
              willChange: 'transform, opacity',
              textShadow: isLight
                ? '0 1px 4px rgba(255, 255, 255, 0.95)'
                : '0 1px 6px rgba(4, 10, 20, 0.95)',
            }}
            className={`absolute text-center whitespace-nowrap transition-opacity duration-150 ${
              selectedKode === lbl.kodeUpbjj
                ? isLight
                  ? 'text-[#8a6518]'
                  : 'text-[#f5e6c4]'
                : isLight
                  ? 'text-[#0f2137]'
                  : 'text-[#f1ece1]'
            }`}
          >
            <div className="text-[11px] font-semibold leading-tight">
              {lbl.kodeUpbjj === '90' ? 'Luar Negeri' : lbl.namaUpbjj}
            </div>
            <div
              className={`text-[10px] tabular-nums leading-tight ${
                isLight ? 'text-slate-600' : 'text-slate-300'
              }`}
            >
              {lbl.totalCount.toLocaleString('id-ID')}
            </div>
          </div>
        ))}
      </div>

      {/* Hover Quick Info — latar solid agar teks di belakang tidak tembus */}
      {hoveredInfo && (
        <div
          className={`pointer-events-none absolute z-30 px-3.5 py-3 rounded-xl border text-xs min-w-[205px] backdrop-blur-md ${
            isLight
              ? 'border-slate-300/90 text-[#0f2137] shadow-[0_16px_40px_rgba(15,33,55,0.18)]'
              : 'border-[#d8be7d]/45 text-[#f3efe4] shadow-[0_16px_40px_rgba(2,6,14,0.88)]'
          }`}
          style={{
            backgroundColor: isLight ? 'rgba(255, 255, 255, 0.97)' : 'rgba(8, 19, 34, 0.97)',
            left: Math.min(hoveredInfo.x + 16, (containerRef.current?.clientWidth || 800) - 230),
            top: Math.max(20, hoveredInfo.y - 36),
          }}
        >
          <div
            className={`font-semibold border-b pb-1.5 mb-2 flex items-center justify-between gap-3 ${
              isLight ? 'text-[#8a6518] border-slate-200' : 'text-[#ecd59f] border-white/10'
            }`}
          >
            <span>
              {hoveredInfo.point.kodeUpbjj === '90' ||
              hoveredInfo.point.namaUpbjj.toLowerCase().includes('luar negeri')
                ? hoveredInfo.point.namaUpbjj
                : hoveredInfo.point.namaUpbjj.toLowerCase().startsWith('ut ')
                  ? hoveredInfo.point.namaUpbjj
                  : `UT ${hoveredInfo.point.namaUpbjj}`}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px]">
            <span className={isLight ? 'text-slate-600' : 'text-slate-300'}>Total</span>
            <span className={`text-right font-semibold tabular-nums ${isLight ? 'text-[#0f2137]' : 'text-white'}`}>
              {hoveredInfo.point.totalCount.toLocaleString('id-ID')}
            </span>
            <span className={isLight ? 'text-slate-600' : 'text-slate-300'}>Aktif</span>
            <span className={`text-right font-semibold tabular-nums ${isLight ? 'text-[#15803d]' : 'text-[#89bfa1]'}`}>
              {hoveredInfo.point.aktifCount.toLocaleString('id-ID')}
            </span>
            <span className={isLight ? 'text-slate-600' : 'text-slate-300'}>Non-Aktif</span>
            <span className={`text-right font-semibold tabular-nums ${isLight ? 'text-[#a16207]' : 'text-[#e2c987]'}`}>
              {hoveredInfo.point.nonAktifCount.toLocaleString('id-ID')}
            </span>
            <span className={isLight ? 'text-slate-600' : 'text-slate-300'}>Belum Bayar</span>
            <span className={`text-right font-semibold tabular-nums ${isLight ? 'text-[#b91c1c]' : 'text-[#d98a79]'}`}>
              {hoveredInfo.point.belumBayarCount.toLocaleString('id-ID')}
            </span>
          </div>
        </div>
      )}

      {/* Calm Official Legend (Bottom-Left) */}
      <div
        className={`pointer-events-none absolute bottom-4 left-4 z-10 max-w-[260px] rounded-xl border px-3.5 py-2.5 text-[11px] space-y-1.5 backdrop-blur-md shadow-lg ${
          isLight
            ? 'border-slate-300/80 text-[#1e293b]'
            : 'border-white/15 text-[#e7e2d5]'
        }`}
        style={{ backgroundColor: isLight ? 'rgba(255, 255, 255, 0.90)' : 'rgba(8, 19, 34, 0.88)' }}
      >
        <div className={`font-medium ${isLight ? 'text-[#0f2137]' : 'text-[#f5efe2]'}`}>
          Persentase mahasiswa aktif
        </div>
        <div className="space-y-1">
          <div
            className="h-1.5 w-full rounded-full"
            style={{
              background: 'linear-gradient(90deg, #b56553 0%, #d8be7d 50%, #6ea388 100%)',
            }}
          />
          <div
            className={`flex items-center justify-between text-[10px] tabular-nums ${
              isLight ? 'text-slate-600' : 'text-slate-300'
            }`}
          >
            <span>0%</span>
            <span>25%</span>
            <span>50% atau lebih</span>
          </div>
        </div>
        <div
          className={`text-[10px] pt-0.5 border-t ${
            isLight ? 'text-slate-600 border-slate-200' : 'text-slate-300 border-white/10'
          }`}
        >
          Ukuran bola menunjukkan jumlah mahasiswa
        </div>
      </div>
    </div>
  )
}
