'use client'

import React, { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { INDONESIA_ISLANDS_POLYGONS } from '@/lib/ut-daerah-geo'
import { RotateCcw, ZoomIn, ZoomOut, MapPin, Layers } from 'lucide-react'

export type MapMetricKey = 'totalCount' | 'aktifCount' | 'nonAktifCount' | 'belumBayarCount'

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
  onSelectPoint: (point: UpbjjMapPoint | null) => void
}

const METRIC_COLORS: Record<MapMetricKey, { hex: number; label: string; badge: string }> = {
  totalCount: { hex: 0x38bdf8, label: 'Total Mahasiswa', badge: 'text-sky-300' },
  aktifCount: { hex: 0x10b981, label: 'Mahasiswa Aktif', badge: 'text-emerald-300' },
  nonAktifCount: { hex: 0xf59e0b, label: 'Non-Aktif', badge: 'text-amber-300' },
  belumBayarCount: { hex: 0xf43f5e, label: 'Belum Bayar Registrasi', badge: 'text-rose-300' },
}

// Konversi koordinat geografis Indonesia (lng, lat) ke ruang 3D (x, z)
function projectGeo(lng: number, lat: number): [number, number] {
  const centerLng = 118.0
  const centerLat = -2.5
  const scaleX = 0.86
  const scaleZ = 0.92
  const x = (lng - centerLng) * scaleX
  const z = -(lat - centerLat) * scaleZ
  return [x, z]
}

export function Indonesia3DMap({
  points,
  metric,
  selectedKode,
  onSelectPoint,
}: Indonesia3DMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [hoveredPoint, setHoveredPoint] = useState<{
    point: UpbjjMapPoint
    x: number
    y: number
  } | null>(null)
  const [zoomFactor, setZoomFactor] = useState(1)

  const pointsRef = useRef(points)
  const metricRef = useRef(metric)
  const selectedKodeRef = useRef(selectedKode)
  const zoomRef = useRef(zoomFactor)
  const onSelectRef = useRef(onSelectPoint)

  pointsRef.current = points
  metricRef.current = metric
  selectedKodeRef.current = selectedKode
  zoomRef.current = zoomFactor
  onSelectRef.current = onSelectPoint

  const pillarMeshesRef = useRef<
    Array<{
      kodeUpbjj: string
      mesh: THREE.Mesh
      ring: THREE.Mesh
      point: UpbjjMapPoint
    }>
  >([])
  const pillarGroupRef = useRef<THREE.Group | null>(null)
  const orbitStateRef = useRef({
    isDragging: false,
    lastX: 0,
    lastY: 0,
    rotY: 0,
    rotX: 0,
    targetRotY: 0,
    targetRotX: 0,
    parallaxX: 0,
    parallaxY: 0,
  })

  // Rebuild 3D data pillars whenever points, metric, or selectedKode changes
  const rebuildPillars = () => {
    const group = pillarGroupRef.current
    if (!group) return

    while (group.children.length > 0) {
      const child = group.children[0] as THREE.Mesh
      if (child.geometry) child.geometry.dispose()
      if (Array.isArray(child.material)) {
        child.material.forEach((m) => m.dispose())
      } else if (child.material) {
        child.material.dispose()
      }
      group.remove(child)
    }
    pillarMeshesRef.current = []

    const activeMetric = metricRef.current
    const currentPoints = pointsRef.current
    const maxVal = Math.max(
      1,
      ...currentPoints.map((p) => Number(p[activeMetric] || 0))
    )
    const metricColor = METRIC_COLORS[activeMetric].hex

    for (const pt of currentPoints) {
      if (pt.region === 'Luar Negeri') continue
      const [x, z] = projectGeo(pt.lng, pt.lat)
      const val = Number(pt[activeMetric] || 0)
      const normalized = val > 0 ? Math.max(0.12, Math.sqrt(val / maxVal)) : 0.06
      const height = val > 0 ? 0.6 + normalized * 4.8 : 0.28
      const isSelected = selectedKodeRef.current === pt.kodeUpbjj

      const pillarGeom = new THREE.CylinderGeometry(
        isSelected ? 0.28 : 0.2,
        isSelected ? 0.34 : 0.24,
        height,
        16
      )
      const pillarMat = new THREE.MeshStandardMaterial({
        color: isSelected ? 0xffc700 : metricColor,
        emissive: isSelected ? 0xffa800 : metricColor,
        emissiveIntensity: isSelected ? 0.7 : val > 0 ? 0.42 : 0.15,
        roughness: 0.25,
        metalness: 0.4,
        transparent: true,
        opacity: val > 0 ? 0.94 : 0.45,
      })
      const mesh = new THREE.Mesh(pillarGeom, pillarMat)
      mesh.position.set(x, 0.55 + height / 2, z)
      mesh.userData = { kodeUpbjj: pt.kodeUpbjj }
      group.add(mesh)

      const ringGeom = new THREE.RingGeometry(0.28, isSelected ? 0.58 : 0.44, 24)
      const ringMat = new THREE.MeshBasicMaterial({
        color: isSelected ? 0xffc700 : metricColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: isSelected ? 0.9 : val > 0 ? 0.5 : 0.2,
      })
      const ring = new THREE.Mesh(ringGeom, ringMat)
      ring.rotation.x = -Math.PI / 2
      ring.position.set(x, 0.56, z)
      group.add(ring)

      pillarMeshesRef.current.push({
        kodeUpbjj: pt.kodeUpbjj,
        mesh,
        ring,
        point: pt,
      })
    }
  }

  useEffect(() => {
    rebuildPillars()
  }, [points, metric, selectedKode])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const width = container.clientWidth || 900
    const height = container.clientHeight || 460

    const scene = new THREE.Scene()
    scene.fog = new THREE.FogExp2(0x021222, 0.016)

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 200)
    const baseCamPos = new THREE.Vector3(0, 21, 23)
    camera.position.copy(baseCamPos)
    camera.lookAt(0, 0.5, 0)

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setSize(width, height)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    container.appendChild(renderer.domElement)

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xbbe1fa, 0.9)
    scene.add(ambientLight)

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.35)
    dirLight.position.set(14, 28, 18)
    scene.add(dirLight)

    const rimLight = new THREE.PointLight(0xffc700, 1.4, 65)
    rimLight.position.set(-16, 12, -10)
    scene.add(rimLight)

    // Root parallax world group
    const worldGroup = new THREE.Group()
    scene.add(worldGroup)

    // Layer 1: Deep Tactical Grid (Parallax background layer)
    const gridGroup = new THREE.Group()
    const gridHelper = new THREE.GridHelper(64, 32, 0x0ea5e9, 0x092947)
    gridHelper.position.y = -0.15
    ;(gridHelper.material as THREE.Material).transparent = true
    ;(gridHelper.material as THREE.Material).opacity = 0.28
    gridGroup.add(gridHelper)

    // Ambient floating particles for 3D depth parallax
    const starCount = 160
    const starPos = new Float32Array(starCount * 3)
    for (let i = 0; i < starCount; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 65
      starPos[i * 3 + 1] = Math.random() * 14 - 1
      starPos[i * 3 + 2] = (Math.random() - 0.5) * 40
    }
    const starGeom = new THREE.BufferGeometry()
    starGeom.setAttribute('position', new THREE.BufferAttribute(starPos, 3))
    const starMat = new THREE.PointsMaterial({
      color: 0x7dd3fc,
      size: 0.14,
      transparent: true,
      opacity: 0.45,
    })
    const stars = new THREE.Points(starGeom, starMat)
    gridGroup.add(stars)
    worldGroup.add(gridGroup)

    // Layer 2: Extruded 3D Archipelago Landmasses
    const landGroup = new THREE.Group()
    const islandMat = new THREE.MeshStandardMaterial({
      color: 0x0b3b60,
      emissive: 0x052038,
      emissiveIntensity: 0.6,
      roughness: 0.45,
      metalness: 0.35,
    })
    const edgeMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.55,
    })

    for (const island of INDONESIA_ISLANDS_POLYGONS) {
      const shape = new THREE.Shape()
      island.coords.forEach(([lng, lat], idx) => {
        const [px, pz] = projectGeo(lng, lat)
        // Shape uses (x, y) where rotation.x = -PI/2 maps y -> -z
        if (idx === 0) shape.moveTo(px, -pz)
        else shape.lineTo(px, -pz)
      })
      shape.closePath()

      const extrudeGeom = new THREE.ExtrudeGeometry(shape, {
        depth: 0.52,
        bevelEnabled: true,
        bevelThickness: 0.08,
        bevelSize: 0.08,
        bevelSegments: 2,
      })
      extrudeGeom.rotateX(-Math.PI / 2)

      const mesh = new THREE.Mesh(extrudeGeom, islandMat)
      landGroup.add(mesh)

      const edges = new THREE.EdgesGeometry(extrudeGeom, 25)
      const line = new THREE.LineSegments(edges, edgeMat)
      landGroup.add(line)
    }
    worldGroup.add(landGroup)

    // Layer 3: Interactive 3D UT Daerah Pillars
    const pillarGroup = new THREE.Group()
    pillarGroupRef.current = pillarGroup
    worldGroup.add(pillarGroup)
    rebuildPillars()

    // Raycaster for hover/click
    const raycaster = new THREE.Raycaster()
    const mouseNdc = new THREE.Vector2(-99, -99)
    let pointerScreen = { x: 0, y: 0 }
    let didDrag = false

    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect()
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1
      const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1
      mouseNdc.set(nx, ny)
      pointerScreen = { x: e.clientX - rect.left, y: e.clientY - rect.top }

      const orb = orbitStateRef.current
      orb.parallaxX = nx
      orb.parallaxY = ny

      if (orb.isDragging) {
        const dx = e.clientX - orb.lastX
        const dy = e.clientY - orb.lastY
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2) didDrag = true
        orb.targetRotY = Math.max(-0.55, Math.min(0.55, orb.targetRotY + dx * 0.005))
        orb.targetRotX = Math.max(-0.28, Math.min(0.32, orb.targetRotX + dy * 0.004))
        orb.lastX = e.clientX
        orb.lastY = e.clientY
      }
    }

    const onPointerDown = (e: PointerEvent) => {
      didDrag = false
      orbitStateRef.current.isDragging = true
      orbitStateRef.current.lastX = e.clientX
      orbitStateRef.current.lastY = e.clientY
    }

    const onPointerUp = () => {
      orbitStateRef.current.isDragging = false
      if (didDrag) return

      raycaster.setFromCamera(mouseNdc, camera)
      const hits = raycaster.intersectObjects(
        pillarMeshesRef.current.map((p) => p.mesh),
        false
      )
      if (hits.length > 0) {
        const kode = hits[0].object.userData?.kodeUpbjj
        const found = pillarMeshesRef.current.find((p) => p.kodeUpbjj === kode)
        if (found) {
          onSelectRef.current(found.point)
        }
      }
    }

    const onPointerLeave = () => {
      orbitStateRef.current.isDragging = false
      orbitStateRef.current.parallaxX = 0
      orbitStateRef.current.parallaxY = 0
      setHoveredPoint(null)
    }

    const dom = renderer.domElement
    dom.addEventListener('pointermove', onPointerMove)
    dom.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('pointerup', onPointerUp)
    dom.addEventListener('pointerleave', onPointerLeave)

    const onResize = () => {
      if (!container) return
      const w = container.clientWidth || 900
      const h = container.clientHeight || 460
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    }
    window.addEventListener('resize', onResize)

    let animId = 0
    const clock = new THREE.Clock()

    const animate = () => {
      animId = requestAnimationFrame(animate)
      const t = clock.getElapsedTime()
      const orb = orbitStateRef.current

      // Smoothly interpolate orbit + 3D parallax tilt
      orb.rotY += (orb.targetRotY + orb.parallaxX * 0.14 - orb.rotY) * 0.07
      orb.rotX += (orb.targetRotX + orb.parallaxY * 0.09 - orb.rotX) * 0.07

      worldGroup.rotation.y = orb.rotY
      worldGroup.rotation.x = orb.rotX

      // Depth parallax shift between grid, landmass, and pillars
      gridGroup.position.x = -orb.parallaxX * 0.45
      gridGroup.position.z = orb.parallaxY * 0.35
      stars.rotation.y = t * 0.015

      // Smooth zoom
      const targetCamY = baseCamPos.y / zoomRef.current
      const targetCamZ = baseCamPos.z / zoomRef.current
      camera.position.y += (targetCamY - camera.position.y) * 0.08
      camera.position.z += (targetCamZ - camera.position.z) * 0.08
      camera.position.x += (orb.parallaxX * 1.4 - camera.position.x) * 0.06
      camera.lookAt(0, 0.5, 0)

      // Pulse beacon rings
      for (let i = 0; i < pillarMeshesRef.current.length; i++) {
        const p = pillarMeshesRef.current[i]
        const isSel = selectedKodeRef.current === p.kodeUpbjj
        const pulse = isSel ? 1.15 + Math.sin(t * 4) * 0.15 : 1 + Math.sin(t * 2 + i * 0.3) * 0.06
        p.ring.scale.set(pulse, pulse, 1)
      }

      // Raycast hover
      if (!orb.isDragging && mouseNdc.x > -1.5 && mouseNdc.x < 1.5) {
        raycaster.setFromCamera(mouseNdc, camera)
        const hits = raycaster.intersectObjects(
          pillarMeshesRef.current.map((p) => p.mesh),
          false
        )
        if (hits.length > 0) {
          const kode = hits[0].object.userData?.kodeUpbjj
          const found = pillarMeshesRef.current.find((p) => p.kodeUpbjj === kode)
          if (found) {
            dom.style.cursor = 'pointer'
            setHoveredPoint({
              point: found.point,
              x: pointerScreen.x,
              y: pointerScreen.y,
            })
          }
        } else {
          dom.style.cursor = 'grab'
          setHoveredPoint(null)
        }
      }

      renderer.render(scene, camera)
    }

    animate()

    return () => {
      cancelAnimationFrame(animId)
      dom.removeEventListener('pointermove', onPointerMove)
      dom.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointerup', onPointerUp)
      dom.removeEventListener('pointerleave', onPointerLeave)
      window.removeEventListener('resize', onResize)
      renderer.dispose()
      if (dom.parentNode === container) {
        container.removeChild(dom)
      }
    }
  }, [])

  const handleResetView = () => {
    orbitStateRef.current.targetRotX = 0
    orbitStateRef.current.targetRotY = 0
    setZoomFactor(1)
  }

  return (
    <div className="relative w-full h-[420px] sm:h-[480px] rounded-3xl overflow-hidden bg-gradient-to-br from-[#02101E] via-[#041C32] to-[#062947] border border-slate-800 shadow-2xl select-none">
      <div ref={containerRef} className="w-full h-full" />

      {/* Top Left Legend */}
      <div className="pointer-events-none absolute top-4 left-4 bg-slate-950/70 backdrop-blur-md border border-white/10 rounded-2xl px-4 py-2.5 text-white space-y-1">
        <div className="flex items-center gap-2 text-xs font-bold">
          <Layers className="w-3.5 h-3.5 text-amber-400" />
          <span>Peta Geografi 3D Indonesia — {METRIC_COLORS[metric].label}</span>
        </div>
        <p className="text-[11px] text-slate-300">
          Gerakkan kursor untuk efek parallax 3D, seret untuk memutar, klik pilar untuk rincian UT Daerah.
        </p>
      </div>

      {/* Top Right Camera Controls */}
      <div className="absolute top-4 right-4 flex items-center gap-1.5 bg-slate-950/75 backdrop-blur-md border border-white/10 rounded-xl p-1">
        <button
          type="button"
          onClick={() => setZoomFactor((z) => Math.min(1.9, +(z + 0.2).toFixed(2)))}
          className="p-2 rounded-lg text-slate-200 hover:bg-white/10 transition"
          title="Perbesar"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setZoomFactor((z) => Math.max(0.7, +(z - 0.2).toFixed(2)))}
          className="p-2 rounded-lg text-slate-200 hover:bg-white/10 transition"
          title="Perkecil"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={handleResetView}
          className="p-2 rounded-lg text-slate-200 hover:bg-white/10 transition"
          title="Reset Sudut Pandang"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      {/* Hover Tooltip HUD */}
      {hoveredPoint && (
        <div
          className="pointer-events-none absolute z-20 w-64 bg-slate-950/90 backdrop-blur-xl border border-white/15 rounded-2xl p-3.5 text-white shadow-2xl text-xs space-y-2"
          style={{
            left: Math.min(hoveredPoint.x + 14, 620),
            top: Math.max(16, hoveredPoint.y - 40),
          }}
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
            <div className="flex items-center gap-1.5 font-bold text-amber-300">
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              <span>UT {hoveredPoint.point.namaUpbjj}</span>
            </div>
            <span className="text-[10px] font-mono text-slate-400">
              Kode {hoveredPoint.point.kodeUpbjj}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5 text-[11px]">
            <div className="text-slate-300">Aktif:</div>
            <div className="text-right font-bold text-emerald-400">
              {hoveredPoint.point.aktifCount.toLocaleString('id-ID')}
            </div>
            <div className="text-slate-300">Non-Aktif:</div>
            <div className="text-right font-bold text-amber-400">
              {hoveredPoint.point.nonAktifCount.toLocaleString('id-ID')}
            </div>
            <div className="text-slate-300">Belum Bayar:</div>
            <div className="text-right font-bold text-rose-400">
              {hoveredPoint.point.belumBayarCount.toLocaleString('id-ID')}
            </div>
            <div className="text-slate-200 font-semibold border-t border-white/10 pt-1">Total:</div>
            <div className="text-right font-extrabold text-sky-300 border-t border-white/10 pt-1">
              {hoveredPoint.point.totalCount.toLocaleString('id-ID')}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

