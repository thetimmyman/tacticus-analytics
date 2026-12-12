import { useId } from 'react'
import { colors, isHex, type IdentityDraft } from '../identity'

export function ClusterCrest({
  draft,
  code
}: {
  draft: IdentityDraft
  code: string
}) {
  const id = useId()
  const [base, shade, edge] = colors.map(({ key, sample }) =>
    isHex(draft[key].trim()) ? draft[key].trim() : sample
  )
  const mark = Array.from(draft.short_name.trim() || code)
    .slice(0, 3)
    .join('')
    .toUpperCase()
  return (
    <svg
      viewBox="0 0 224 128"
      aria-hidden="true"
      className="mx-auto h-auto w-32 shrink-0 sm:w-44 lg:w-52"
    >
      <defs>
        <linearGradient id={id + '-field'} x1="0" x2="1" y1="0" y2="1">
          <stop stopColor={base} />
          <stop offset="1" stopColor={shade} />
        </linearGradient>
        <linearGradient id={id + '-edge'} x2="0" y2="1">
          <stop stopColor="#fff" stopOpacity=".6" />
          <stop offset=".21" stopColor="#fff" stopOpacity=".16" />
          <stop offset=".52" stopColor="#000" stopOpacity=".18" />
          <stop offset="1" stopColor="#fff" stopOpacity=".12" />
        </linearGradient>
        <g
          id={id + '-wing'}
          stroke="#0c1728"
          strokeWidth="1.75"
          strokeLinejoin="round"
        >
          <path
            d="M93 49 4 28l9 16 71 19zM84 64 18 48l9 15 58 15zM82 79 33 67l11 15 41 11z"
            fill={edge}
          />
          <path
            d="M93 49 4 28l9 16 71 19zM84 64 18 48l9 15 58 15zM82 79 33 67l11 15 41 11z"
            fill={'url(#' + id + '-edge)'}
          />
          <path
            d="M14 36 74 51M30 56 77 68M45 75 74 82"
            fill="none"
            stroke="white"
            opacity=".5"
          />
        </g>
      </defs>
      <g fill="none" stroke="currentColor" strokeWidth=".8" opacity=".28">
        <circle cx="112" cy="61" r="59" strokeDasharray="1 6" />
        <circle cx="112" cy="61" r="53" />
        <path d="M112 0v124M46 61h132M68 17l88 88M156 17l-88 88" />
      </g>
      <use href={'#' + id + '-wing'} />
      <use href={'#' + id + '-wing'} transform="translate(224 0) scale(-1 1)" />
      <path
        d="M69 35 112 14l43 21-6 53-37 32-37-32Z"
        fill={edge}
        stroke="#0c1728"
        strokeWidth="3"
      />
      <path
        d="M75 39 112 21l37 18-5 46-32 28-32-28Z"
        fill={'url(#' + id + '-field)'}
        stroke="#0c1728"
        strokeWidth="1.5"
      />
      <path d="M112 21v91l-32-27-5-46Z" fill="white" opacity=".15" />
      <path d="m87 84 25 22 25-22-25 15z" fill={edge} />
      <circle
        cx="112"
        cy="61"
        r="26"
        fill="#0c1728"
        stroke={edge}
        strokeWidth="2"
      />
      <circle
        cx="112"
        cy="61"
        r="21"
        stroke="white"
        strokeOpacity=".4"
        fill="none"
        strokeDasharray="2 4"
      />
      <text
        x="112"
        y="67"
        fill="white"
        fontSize={mark.length >= 3 ? 14 : 18}
        fontWeight="800"
        textAnchor="middle"
      >
        {mark}
      </text>
      <path
        d="m112 6 4 12 11 4-11 4-4 12-4-12-11-4 11-4Z"
        fill={edge}
        stroke="#0c1728"
        strokeWidth="1.75"
      />
    </svg>
  )
}
