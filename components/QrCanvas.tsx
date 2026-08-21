'use client'
import { useEffect, useRef } from 'react'

/**
 * Draws a QR for the given value. Always dark-on-white regardless of theme —
 * scanners want contrast, not aesthetics. uqr (~6KB) is imported lazily so it
 * costs nothing until someone actually opens a payment panel.
 */
export default function QrCanvas({ value, size = 176 }: { value: string; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    let alive = true
    void import('uqr').then(({ encode }) => {
      if (!alive || !ref.current) return
      const { data, size: modules } = encode(value, { ecc: 'M' })
      const canvas = ref.current
      const scale = 2 // crisp on retina
      const quiet = 4
      const px = Math.floor((size * scale) / (modules + quiet * 2))
      const dim = px * (modules + quiet * 2)
      canvas.width = dim
      canvas.height = dim
      const g = canvas.getContext('2d')
      if (!g) return
      g.fillStyle = '#ffffff'
      g.fillRect(0, 0, dim, dim)
      g.fillStyle = '#1c1917'
      for (let y = 0; y < modules; y++) {
        for (let x = 0; x < modules; x++) {
          if (data[y][x]) g.fillRect((x + quiet) * px, (y + quiet) * px, px, px)
        }
      }
    })
    return () => {
      alive = false
    }
  }, [value, size])

  return (
    <canvas
      ref={ref}
      style={{ width: size, height: size }}
      className="rounded-lg"
      aria-label="Payment QR code"
    />
  )
}
