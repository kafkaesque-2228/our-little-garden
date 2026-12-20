
import { useEffect, useRef, useState, Suspense } from 'react'
import { Canvas } from '@react-three/fiber'
import * as THREE from 'three'
import World from './World'
import Overlay from './ui/Overlay'
import { REEL, CODE, SCENE_H } from './night/tod'
import { CodeEditor } from './night/CodeEditor'
import { ReelOverlay } from './night/Reel'

// ?q=low | medium | high (default high).
const quality = new URLSearchParams(window.location.search).get('q') || 'high'

export default function App() {
  const [started, setStarted] = useState(false)
  const [exploring, setExploring] = useState(!REEL)
  const [reelReady, setReelReady] = useState(!REEL)
  const audioRef = useRef(null)

  useEffect(() => {
    if (!REEL) return

    const markReady = () => {
      setReelReady(true)
    }

    const startExploration = () => {
      setExploring(true)
    }

    // Handle both cases: ReelDriver may become ready before or after this effect.
    if (window.reelReady) {
      markReady()
    }

    window.addEventListener('reel-ready', markReady)
    window.addEventListener('garden-explore', startExploration)

    return () => {
      window.removeEventListener('reel-ready', markReady)
      window.removeEventListener('garden-explore', startExploration)
    }
  }, [])

  const startGarden = () => {
    // Never start until the 3D cinematic has registered its listener.
    if (REEL && !window.reelReady) return

    const audio = audioRef.current

    if (audio) {
      audio.volume = 0.65
      audio.currentTime = 0

      audio.play().catch((error) => {
        console.error('Audio playback failed:', error)
      })
    }

    setStarted(true)
    window.dispatchEvent(new Event('garden-start'))
  }

  return (
    <>
      <audio
        ref={audioRef}
        src={`${import.meta.env.BASE_URL}audio/our-song.m4a`}
        loop
        preload="auto"
      />

      <div
        style={
          CODE
            ? {
                position: 'fixed',
                left: 0,
                top: 0,
                width: '100%',
                height: SCENE_H,
              }
            : {
                position: 'fixed',
                inset: 0,
              }
        }
      >
        <Canvas
          frameloop={REEL && !exploring ? 'never' : 'always'}
          shadows
          dpr={[1, quality === 'low' ? 1.25 : 1.75]}
          gl={{
            preserveDrawingBuffer: REEL,
            antialias: false,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.05,
          }}
          camera={{
            fov: CODE ? 48 : 55,
            near: 0.05,
            far: 2000,
            position: [26, 46, 118],
          }}
        >
          <Suspense fallback={null}>
            <World quality={quality} />
          </Suspense>
        </Canvas>
      </div>

      {CODE && (
        <>
          <style>{'html,body,#root{background:#000 !important}'}</style>
          <CodeEditor />
        </>
      )}

      {!started && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1000,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '28px',
            textAlign: 'center',
            background:
              'radial-gradient(ellipse at 50% 42%, #263c3b 0%, #142526 45%, #090f18 100%)',
            color: '#f8e9dc',
            fontFamily: 'Georgia, serif',
          }}
        >
          <div
            style={{
              fontSize: '42px',
              marginBottom: '24px',
              color: '#f3c6bb',
            }}
          >
            ✿
          </div>

          <div
            style={{
              fontSize: 'clamp(34px, 7vw, 58px)',
              fontWeight: 500,
              letterSpacing: '1px',
              marginBottom: '16px',
            }}
          >
            Our Little Garden
          </div>

          <div
            style={{
              fontSize: '16px',
              lineHeight: 1.8,
              color: '#d6c9c0',
              maxWidth: '340px',
              marginBottom: '38px',
              fontStyle: 'italic',
            }}
          >
            There's a little world I made just for you...
          </div>

          <button
            onClick={startGarden}
            disabled={REEL && !reelReady}
            style={{
              border: '1px solid rgba(255,220,210,0.65)',
              borderRadius: '50px',
              padding: '17px 28px',
              background: 'linear-gradient(135deg, #dba9a3, #bd8588)',
              color: '#24171b',
              fontSize: '15px',
              fontWeight: 600,
              letterSpacing: '0.3px',
              cursor: REEL && !reelReady ? 'wait' : 'pointer',
              opacity: REEL && !reelReady ? 0.55 : 1,
              boxShadow: '0 8px 35px rgba(219,169,163,0.2)',
            }}
          >
            {REEL && !reelReady
              ? 'Preparing our garden...'
              : "Let's go for a walk in our garden ❤️"}
          </button>

          <div
            style={{
              marginTop: '25px',
              fontSize: '12px',
              color: '#a9b5ae',
              letterSpacing: '1px',
            }}
          >
            {REEL && !reelReady
              ? 'Just a moment...'
              : 'A little adventure awaits...'}
          </div>
        </div>
      )}

      {started && (REEL && !exploring ? <ReelOverlay /> : <Overlay />)}
    </>
  )
}
