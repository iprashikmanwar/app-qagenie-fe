import type { CSSProperties, ReactNode } from 'react'

// Props for the Card container; all optional except children.
interface CardProps {
  title?: ReactNode
  /** rendered on the right side of the card header */
  headerRight?: ReactNode
  children: ReactNode
  style?: CSSProperties
  bodyStyle?: CSSProperties
  className?: string
  id?: string
}

// Reusable panel with an optional header bar; the standard content wrapper across screens.
export function Card({ title, headerRight, children, style, bodyStyle, className, id }: CardProps) {
  return (
    <div id={id} className={`card${className ? ' ' + className : ''}`} style={style}>
      {(title || headerRight) && (
        <div className="card-hd">
          <span className="card-title">{title}</span>
          {headerRight}
        </div>
      )}
      <div style={bodyStyle}>{children}</div>
    </div>
  )
}
