import type { HTMLAttributes, MouseEvent, ReactNode } from 'react'

/** Apple Liquid Glass surface with subtle 60fps cursor-reactive specular sheen. */
export function LiquidCard({
  className = '',
  children,
  onMouseMove,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { children: ReactNode }) {
  const handleMove = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`)
    e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`)
    onMouseMove?.(e)
  }

  return (
    <div {...rest} onMouseMove={handleMove} className={`card liquid-card ${className}`}>
      {children}
    </div>
  )
}
