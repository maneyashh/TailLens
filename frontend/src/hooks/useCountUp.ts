import { useEffect, useRef, useState } from 'react'

/** Smooth cubic-out number morph for calming, tactile money transitions. */
export function useCountUp(target: number, durationMs = 340): number {
  const [val, setVal] = useState(target)
  const fromRef = useRef(target)

  useEffect(() => {
    const startVal = fromRef.current
    if (Math.abs(target - startVal) < 0.01) {
      setVal(target)
      fromRef.current = target
      return
    }
    const start = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs)
      const eased = 1 - Math.pow(1 - t, 3)
      const cur = startVal + (target - startVal) * eased
      setVal(cur)
      if (t < 1) {
        raf = requestAnimationFrame(tick)
      } else {
        fromRef.current = target
      }
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, durationMs])

  return val
}
