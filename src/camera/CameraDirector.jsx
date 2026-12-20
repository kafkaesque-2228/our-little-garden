import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import gsap from 'gsap'
import { PATH, heightAt } from '../world/terrain'
import { useValley, live } from '../store'
import { windUniforms } from '../shaders/wind'
import { SPECIES } from '../flowers/geometry'

const damp = THREE.MathUtils.damp

const P0 = 0.19
const P1 = 0.282

/**
 * Cinematic camera:
 * - waits for the cinematic to finish when cinematic=true
 * - takes over from the final cinematic camera position
 * - scroll / arrow keys: wander through the garden
 * - drag / swipe: look around
 * - pinch: zoom in and out
 * - click a flower: fly in to explore it
 * - idle: a very slow drift
 */
export default function CameraDirector({ cinematic = false }) {
  const { camera, gl } = useThree()
  const focus = useValley((s) => s.focus)

  const s = useMemo(() => ({
    p: P1,
    pT: P1,
    intro: cinematic ? 0 : 1,
    exploring: !cinematic,
    yaw: 0,
    pitch: 0,
    yawT: 0.18,
    pitchT: 0.115,
    f: 0,
    lastInput: 0,
    drag: null,
    moved: 0,
    pointerT: 0,
    cx: 0,
    cy: 0,
    cxS: 0,
    cyS: 0,
    pos: new THREE.Vector3(),
    look: new THREE.Vector3(),
    focusPos: new THREE.Vector3(),
    focusLook: new THREE.Vector3(),
  }), [cinematic])

  const tmp = useMemo(() => ({
    a: new THREE.Vector3(),
    b: new THREE.Vector3(),
    ray: new THREE.Raycaster(),
    ndc: new THREE.Vector2(),
    q: new THREE.Vector3(),
  }), [])

  const fTween = useRef()

  // Wait for the cinematic to finish before activating this camera.
  useEffect(() => {
    if (!cinematic) {
      s.intro = 1
      s.exploring = true
      s.p = s.pT = P0

      const tw = gsap.to(s, {
        intro: 1,
        duration: 8,
        ease: 'power2.inOut',
        delay: 0.5,
        onComplete: () => useValley.getState().set({ started: true }),
      })

      return () => tw.kill()
    }

    const beginExploration = () => {
      if (s.exploring) return

      // The cinematic finishes at the end of its walking path.
      // Start exploration at that same location and direction.
      s.p = s.pT = P1
      s.yaw = s.yawT = 0.18
      s.pitch = s.pitchT = 0.115
      s.intro = 1
      s.exploring = true
      s.lastInput = live.time

      useValley.getState().set({
        started: true,
        focus: null,
      })
    }

    window.addEventListener('garden-explore', beginExploration)

    return () => {
      window.removeEventListener('garden-explore', beginExploration)
    }
  }, [cinematic, s])

  // Focus in / out on a flower.
  useEffect(() => {
    fTween.current?.kill()

    if (focus) {
      const h = focus.position
      const dir = tmp.a.set(
        camera.position.x - h.x,
        0,
        camera.position.z - h.z
      ).normalize()

      s.focusLook.set(h.x, h.y + 0.02, h.z)
      s.focusPos.set(
        h.x + dir.x * 0.75,
        h.y + 0.3,
        h.z + dir.z * 0.75
      )

      fTween.current = gsap.to(s, {
        f: 1,
        duration: 1.8,
        ease: 'power3.inOut',
      })
    } else {
      fTween.current = gsap.to(s, {
        f: 0,
        duration: 1.6,
        ease: 'power3.inOut',
      })
    }
  }, [focus])

  // Mouse, keyboard, touch and mobile zoom controls.
  useEffect(() => {
    const el = gl.domElement

    let touchDistance = null
    let pinching = false

    const leaveFocus = () => {
      if (useValley.getState().focus) {
        useValley.getState().set({ focus: null })
      }
    }

    const onWheel = (e) => {
      e.preventDefault()

      if (!s.exploring) return

      leaveFocus()

      s.pT = THREE.MathUtils.clamp(
        s.pT + e.deltaY * 0.00014,
        0,
        1
      )

      s.lastInput = live.time
    }

    const pointerToRay = (e) => {
      const r = el.getBoundingClientRect()

      tmp.ndc.set(
        ((e.clientX - r.left) / r.width) * 2 - 1,
        -((e.clientY - r.top) / r.height) * 2 + 1
      )

      tmp.ray.setFromCamera(tmp.ndc, camera)
      return tmp.ray.ray
    }

    const groundHit = (ray) => {
      let prev = 0

      for (let t = 0.5; t < 90; t += t < 10 ? 0.15 : 0.6) {
        ray.at(t, tmp.q)

        if (tmp.q.y < heightAt(tmp.q.x, tmp.q.z) + 0.35) {
          ray.at((t + prev) / 2, tmp.q)
          return tmp.q
        }

        prev = t
      }

      return null
    }

    const nearestFlower = (ray) => {
      let best = null
      let bd = 1e9

      for (const h of live.flowerHeads) {
        tmp.b.set(
          h.x - camera.position.x,
          h.y - camera.position.y,
          h.z - camera.position.z
        )

        const along = tmp.b.dot(ray.direction)
        if (along < 0.3 || along > 22) continue

        const perp = Math.sqrt(
          Math.max(0, tmp.b.lengthSq() - along * along)
        )

        const tol = 0.06 + 0.1 * h.s + along * 0.004

        if (perp < tol && along < bd) {
          bd = along
          best = h
        }
      }

      return best
    }

    const onDown = (e) => {
      if (!s.exploring) return

      s.drag = {
        x: e.clientX,
        y: e.clientY,
        yaw: s.yawT,
        pitch: s.pitchT,
      }

      s.moved = 0
      el.setPointerCapture?.(e.pointerId)
    }

    const onMove = (e) => {
      if (!s.exploring) return

      if (s.drag && !pinching) {
        const dx = e.clientX - s.drag.x
        const dy = e.clientY - s.drag.y

        s.moved = Math.max(s.moved, Math.hypot(dx, dy))

        s.yawT = s.drag.yaw - dx * 0.004
        s.pitchT = THREE.MathUtils.clamp(
          s.drag.pitch - dy * 0.003,
          -0.5,
          0.45
        )

        s.lastInput = live.time
        el.style.cursor = 'grabbing'
        return
      }

      if (pinching) return

      const rr = el.getBoundingClientRect()

      s.cx = ((e.clientX - rr.left) / rr.width) * 2 - 1
      s.cy = -(((e.clientY - rr.top) / rr.height) * 2 - 1)

      const hit = groundHit(pointerToRay(e))

      if (hit) {
        windUniforms.uPointer.value.copy(hit)
        s.pointerT = live.time
      }

      el.style.cursor = nearestFlower(pointerToRay(e))
        ? 'pointer'
        : 'grab'
    }

    const onUp = (e) => {
      if (!s.exploring) return

      const wasClick = s.drag && s.moved < 6
      s.drag = null

      el.style.cursor = 'grab'

      if (!wasClick || !s.exploring) return

      const h = nearestFlower(pointerToRay(e))

      if (h) {
        const sp = SPECIES[h.type]

        useValley.getState().set({
          focus: {
            name: sp.name,
            latin: sp.latin,
            position: { x: h.x, y: h.y, z: h.z },
            id: Math.random(),
          },
        })
      } else {
        leaveFocus()
      }
    }

    const onKey = (e) => {
      if (!s.exploring) return

      if (e.key === 'Escape') leaveFocus()

      if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === 'PageDown') {
        s.pT = Math.min(1, s.pT + 0.04)
        leaveFocus()
      }

      if (e.key === 'ArrowUp' || e.key === 'ArrowLeft' || e.key === 'PageUp') {
        s.pT = Math.max(0, s.pT - 0.04)
        leaveFocus()
      }

      s.lastInput = live.time
    }

    // One-finger swipe is handled by pointer controls.
    // Two-finger pinch changes camera zoom.
    const onTouchStart = (e) => {
      if (e.touches.length === 2) {
        pinching = true

        const dx = e.touches[0].clientX - e.touches[1].clientX
        const dy = e.touches[0].clientY - e.touches[1].clientY

        touchDistance = Math.hypot(dx, dy)
      }
    }

    const onTouchMove = (e) => {
      if (!s.exploring || e.touches.length !== 2) return

      e.preventDefault()

      const dx = e.touches[0].clientX - e.touches[1].clientX
      const dy = e.touches[0].clientY - e.touches[1].clientY
      const nextDistance = Math.hypot(dx, dy)

      if (touchDistance !== null) {
        const change = nextDistance - touchDistance

        camera.zoom = THREE.MathUtils.clamp(
          camera.zoom + change * 0.003,
          0.8,
          2.5
        )

        camera.updateProjectionMatrix()
        s.lastInput = live.time
      }

      touchDistance = nextDistance
    }

    const onTouchEnd = (e) => {
      if (e.touches.length < 2) {
        touchDistance = null
        pinching = false
      }
    }

    el.style.cursor = 'grab'
    el.style.touchAction = 'none'

    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerup', onUp)
    el.addEventListener('touchstart', onTouchStart, { passive: true })
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    el.addEventListener('touchend', onTouchEnd)
    el.addEventListener('touchcancel', onTouchEnd)

    window.addEventListener('keydown', onKey)

    return () => {
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerup', onUp)
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('touchmove', onTouchMove)
      el.removeEventListener('touchend', onTouchEnd)
      el.removeEventListener('touchcancel', onTouchEnd)

      window.removeEventListener('keydown', onKey)

      el.style.touchAction = ''
    }
  }, [camera, gl, s])

  useFrame((_, dtRaw) => {
    // Do not control the camera while the cinematic is playing.
    if (!s.exploring) return

    const dt = Math.min(dtRaw, 0.05)
    const t = live.time

    // Idle: gently relax the view and drift forward.
    const idle = t - s.lastInput

    if (!s.drag && idle > 5) {
      s.yawT = damp(s.yawT, Math.sin(t * 0.05) * 0.35, 0.4, dt)
      s.pitchT = damp(
        s.pitchT,
        -0.04 + Math.sin(t * 0.07) * 0.03,
        0.4,
        dt
      )

      if (!useValley.getState().focus) {
        s.pT = Math.min(1, s.pT + dt * 0.0016)
      }
    }

    s.p = damp(s.p, s.pT, 1.6, dt)

    // The view follows the cursor slightly.
    s.cxS = damp(s.cxS, s.cx, 2, dt)
    s.cyS = damp(s.cyS, s.cy, 2, dt)

    s.yaw = damp(s.yaw, s.yawT - s.cxS * 0.22, 5, dt)
    s.pitch = damp(s.pitch, s.pitchT + s.cyS * 0.1, 5, dt)

    windUniforms.uPointerOn.value = damp(
      windUniforms.uPointerOn.value,
      t - s.pointerT < 1.5 ? 1 : 0,
      3,
      dt
    )

    // Path pose.
    const p = Math.min(s.p, 0.995)
    const a = PATH.getPointAt(p, tmp.a)

    a.y = heightAt(a.x, a.z) + 0.88 + Math.sin(t * 0.6) * 0.025

    const ahead = PATH.getPointAt(Math.min(p + 0.035, 1), tmp.b)
    const dir = ahead.sub(a).setY(0).normalize()

    // Drag-look: turn the forward direction.
    const cy = Math.cos(s.yaw)
    const sy = Math.sin(s.yaw)

    const fx = dir.x * cy - dir.z * sy
    const fz = dir.x * sy + dir.z * cy

    const lookPath = tmp.q.set(
      a.x + fx * 6,
      a.y - 0.24 + Math.tan(s.pitch) * 6,
      a.z + fz * 6
    )

    // Exploration camera.
    const e = s.intro

    s.pos.set(
      THREE.MathUtils.lerp(a.x + 3, a.x, e),
      THREE.MathUtils.lerp(a.y + 4.2, a.y, e),
      THREE.MathUtils.lerp(a.z + 16, a.z, e)
    )

    s.look.set(
      THREE.MathUtils.lerp(a.x - 1, lookPath.x, e),
      THREE.MathUtils.lerp(a.y - 1.2, lookPath.y, e),
      THREE.MathUtils.lerp(a.z - 14, lookPath.z, e)
    )

    // Exploring a flower.
    if (s.f > 0) {
      s.pos.lerp(s.focusPos, s.f)
      s.look.lerp(s.focusLook, s.f)
    }

    camera.position.copy(s.pos)
    camera.lookAt(s.look)

    if (Math.abs(useValley.getState().scrolled - s.p) > 0.01) {
      useValley.getState().set({ scrolled: s.p })
    }
  })

  return null
}
