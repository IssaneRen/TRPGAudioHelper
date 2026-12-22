import type { ReactNode } from 'react'

type IconProps = { size?: number; className?: string }

// Retrace a few edges with a lighter nib, leaving the silhouettes legible at 15–24 px.
function sketch(outline: string, pencil: string, details?: ReactNode) {
  return function Sketch({size = 24, className}: IconProps) {
    return <svg viewBox="0 0 24 24" width={size} height={size} className={className}
      fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round"
      strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={outline}/>
      <path d={pencil} strokeWidth={.85} opacity={.78}/>
      {details}
    </svg>
  }
}

export const Palette = sketch(
  'M14.1 2.5C6.3 1 1.4 7 2.3 13.6c.7 5 5.8 8.7 10.3 7.7 2.2-.5 2.1-2.1 1.4-3.7-1.2-3.3 2.2-3 4.5-3.5 5.8-1.1 3.2-9.8-4.4-11.6Z',
  'M3.7 14q1 4.2 5.8 5.8m-4.1-3.1 1-.6m.4 1.9 1.3-.8',
  <g fill="currentColor" stroke="none">
    <circle cx="6.5" cy="11.5" r="1.4"/><circle cx="9.1" cy="7" r="1.35"/>
    <circle cx="14.1" cy="6.6" r="1.45"/><circle cx="17.8" cy="10" r="1.2"/>
  </g>,
)

export const Hand = sketch(
  'M7.8 13.8 6.1 6.3c-.5-2.8 2.4-3.3 3.1-.6l1.4 5.1-.5-7.2c-.1-2.5 3.1-2.6 3.3.1l.5 6.7.7-5.6c.3-2.2 3.1-1.8 3 .4l-.4 6.5 1.4-3.5c.8-1.9 3.1-1 2.7 1l-1.5 7.3c-1.3 6.7-9.1 7.4-12.8 2.9l-4.1-5.6c-1.6-2.3.6-4 2.5-2.3Z',
  'M9.5 16.8q.6-3.4 4.1-3.8m.2 7.4q3.3-.5 4.3-3.7',
)

export const Shuffle = sketch(
  'M2.5 6.2c4.3-.9 6.4 1.5 7.9 3.5m3.2 4.8q2.6 4.3 7.4 3.7m-3.3-3.4 3.6 3.4-3.8 3.1M2.4 18c8.6.9 8.3-13 18.7-12.1m-4-3.2 4.2 3.2-3.5 3.6',
  'M3.3 19.3q3.8-.1 6.2-3.8m5.9-9q1.7-1.9 4.5-2',
)

export const TreePine = sketch(
  'M12 2Q9.9 6.2 6.9 9.1l2.4-.2q-2.2 3-4.7 5.1l3.1-.3-4.9 5.4q8.7.4 18.2-.5-3.1-2.4-5.5-5.4l3.4.2q-3.3-2.9-4.7-5.1l2.3.3Q13.9 5.8 12 2ZM12 19.4l.2 2.9',
  'M8.9 16.9q4.1.1 7-2.3M9 12q2.8-.2 4.7-2m-6.7 8 1.1-1.7m7.1 1.4 1-1.4',
)

export const Sparkles = sketch(
  'M9.6 4.4c.4 5.7 1.6 7.1 7.5 8.5-5.7.8-6.7 2.6-7.9 8.5-.4-5.3-1.6-7.6-7.3-8.8 5.3-1 6.8-2.4 7.7-8.2ZM18.3 2l-.1 6M15.2 5.2l6.2-.4m-2.1 12.1.2 4.1m-2.2-1.9 4.2-.3',
  'M7 12.7q1.8-.7 2.5-2.4m2 2.9-1.8 1.7M3.7 5.4l1.4 1.8',
)

export const Gift = sketch(
  'M2.4 8.2q9.4-.7 19.1-.5l.1 4-19 .6ZM4 12.6l.6 8.8q7.4.2 15.1-.6l.2-8.9M11.8 8l.5 13M11.9 7.8C10.6 2.5 5.7 1.3 5.6 4.4q-.1 2.4 6.3 3.4 6.4-1.2 6-4c-.6-3.6-5.4 1.1-6 4Z',
  'M13.6 13.1l.2 7m-8.1-.5 1.9-2.3m.3 2.5 1.3-1.5M3.6 9.5l6.2-.3',
)

export const LockKeyhole = sketch(
  'M5 10.3q6.6-.7 14.5-.4l.2 10.5q-7.2 1.2-15.2.6ZM7.5 10c-.6-5.2 1.6-7.9 4.8-7.7 3.5.3 4.5 3.1 4.4 7.4M12 15.4l.1 2.3',
  'M6.1 19.5l1.8-2.2m.1 2.3 1.2-1.5m.1-11.9q.7-2 2.6-2.3',
  <circle fill="currentColor" stroke="none" cx="12" cy="14.5" r="1.6"/>,
)

export const PartyPopper = sketch(
  'M2.4 21.5 6.8 8.3q5.4 2.9 8.7 8.9Zm2.8-8.6q2.7 4.3 5.5 5.8M11 8.4q2.1-3 0-5.9m3 8q3.6-1.1 2.9-3.9-.6-2.7 3.7-3.5m-4.5 10.5q3.2-2.4 5.7.1',
  'M4.1 16q1.3 2.2 3.1 3.6m.1-9.1 3.7 3.6m9-6.6 1.5.2m-16-4.2L6.8 5m12.4 12.4 1.6.9',
)

export const Music2 = sketch(
  'M7.5 17.8 7.2 5.5Q14.6 3.3 20 2.4l.3 13M7.6 9.2l12.3-3',
  'M6.2 7.1l.1 7.6m3.1-8 8.7-2.2',
  <path fill="currentColor" stroke="none" d="M7.9 15.7c-2.1-1.2-6 .9-6 3.4.1 3.8 6.6 2.4 6.4-1.7ZM21 12.8c-2.1-1.3-6.5.8-6.4 3.5.2 3.8 6.9 2.3 6.5-1.8Z"/>,
)

export const VolumeX = sketch(
  'M2.3 9.5 6.8 9l5-4.9q.8 8.3.3 16l-5.6-5.3-4 .1Zm13.9-.7 5.4 6.1m-.3-6.5-5.1 6.7',
  'M6.3 10.8l.1 2.9m2-1.5 2.1-2.6m-1.1 5 1-1.5',
)

export const UserRoundPlus = sketch(
  'M9.1 3.1c-5.1.3-5 8.3.4 8.1 4.9-.3 4.7-8.6-.4-8.1ZM2.5 20.5c.1-8.9 13.5-9.4 13.8-.4q-6.8.8-13.8.4ZM19.2 6.6l.2 6.8m-3.5-3.3 6.4-.4',
  'M5 18.8q1.2-2.6 3.9-3.1m-2-8.6Q7 9.3 9.2 9.5',
)

export const ArrowRight = sketch(
  'M2.4 12.5q9.5-.5 19-.4M14.7 5.9q3.1 3.5 6.9 6.2-3.6 2.4-7.3 6.1',
  'M6.6 13.5l12.6-1.1m-4.5 4.4 4.2-3.8',
)

export const ArrowLeft = sketch(
  'M21.6 11.7q-8.8-.4-19 .5m6.8-6.4Q5.6 9.8 2.3 12.2l7 6.1',
  'M17.4 10.6 4.8 11.9m4.1 4.6-4.4-3.9',
)
