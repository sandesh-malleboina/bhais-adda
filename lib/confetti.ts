/**
 * A half-second confetti burst at (x, y) in viewport coordinates. Fixed canvas,
 * ~44 particles, removes itself. Skipped entirely under reduced motion.
 */
export function burstAt(x: number, y: number) {
  if (typeof window === 'undefined') return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

  const canvas = document.createElement('canvas')
  canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100dvh;pointer-events:none;z-index:9999'
  canvas.width = window.innerWidth
  canvas.height = window.innerHeight
  document.body.appendChild(canvas)
  const g = canvas.getContext('2d')
  if (!g) {
    canvas.remove()
    return
  }

  const colors = ['#d9600c', '#f2a35c', '#15803d', '#e8b931', '#7c5cd9']
  const parts = Array.from({ length: 44 }, () => ({
    x, y,
    vx: (Math.random() - 0.5) * 8,
    vy: -Math.random() * 7 - 2,
    s: Math.random() * 5 + 3,
    r: Math.random() * Math.PI,
    c: colors[Math.floor(Math.random() * colors.length)],
    life: 1,
  }))

  let frame = 0
  ;(function tick() {
    g.clearRect(0, 0, canvas.width, canvas.height)
    for (const p of parts) {
      p.x += p.vx
      p.y += p.vy
      p.vy += 0.28
      p.r += 0.12
      p.life -= 0.015
      g.save()
      g.globalAlpha = Math.max(p.life, 0)
      g.translate(p.x, p.y)
      g.rotate(p.r)
      g.fillStyle = p.c
      g.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.6)
      g.restore()
    }
    frame += 1
    if (frame < 75) requestAnimationFrame(tick)
    else canvas.remove()
  })()
}
