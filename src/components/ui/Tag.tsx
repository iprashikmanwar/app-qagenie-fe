import type { ReactNode } from 'react'

type Tone = 'g' | 'p' | 'r' | 'o' | 'default'

// Maps a tone to its CSS class (colour variant).
const toneClass: Record<Tone, string> = {
  g: 'tag tag-g',
  p: 'tag tag-p',
  r: 'tag tag-r',
  o: 'tag tag-o',
  default: 'tag',
}

// Small coloured pill/label for statuses and categories.
export function Tag({ tone = 'default', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={toneClass[tone]}>{children}</span>
}

/** Map a risk level to its tag tone. */
export function riskTone(risk: string): Tone {
  if (risk === 'High') return 'r'
  if (risk === 'Medium') return 'o'
  return 'g'
}
