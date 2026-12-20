
// Time of day, shared by the sky, lights, colour grade, fireflies and night flowers.
// uDusk: 0 golden hour -> 1 deep sunset. uNight: 0 day -> 1 moonlit night.

import * as THREE from 'three'

export const tod = {
  uDusk: { value: 0 },
  uNight: { value: 0 },
  uBloomT: { value: 0 },
}

export const MOON = new THREE.Vector3(0.42, 0.3, -0.86).normalize()

// The cinematic plays first, then the same scene becomes explorable.
export const REEL = true

export const reel = {
  t: 0,
  exploring: false,
}

export const sm = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export const NIGHT_TINT = new THREE.Vector3(0.16, 0.2, 0.32)

// Original scene timeline and cinematic playback duration.
export const SCENE_DURATION = 20
export const DUR = 30

export function todAt(t) {
  return {
    dusk: sm(5.5, 9.5, t) * (1 - sm(10.5, 13.5, t)),
    night: sm(10, 14, t),
    bloom: Math.max(0, t - 12.8),
  }
}

// ?code: reel layout with scene on top and code editor underneath.
export const CODE = new URLSearchParams(window.location.search).has('code')

export const SCENE_H = 860
