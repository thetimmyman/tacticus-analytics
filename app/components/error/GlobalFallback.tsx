import type { CSSProperties } from 'react'

const action: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  boxSizing: 'border-box',
  borderRadius: 10,
  padding: '10px 18px',
  minHeight: 44,
  cursor: 'pointer',
  font: 'inherit',
  fontSize: 15,
  fontWeight: 650,
  textDecoration: 'none'
}

// This boundary replaces the entire document. Keep it usable without theme
// styles, providers, the router, or a web font.
export function GlobalFallback({
  retry,
  reference
}: {
  retry: () => void
  reference?: string
}) {
  return (
    <main
      id="main-content"
      style={{
        background: '#0d1524',
        color: '#f5f8ff',
        fontFamily: 'system-ui,sans-serif',
        padding: 'clamp(16px, 8vh, 96px) 12px',
        minHeight: '100vh',
        boxSizing: 'border-box',
        lineHeight: 1.5
      }}
    >
      <div style={{ maxWidth: 500, margin: '0 auto' }}>
        <p style={{ margin: '0 0 16px', fontWeight: 700, fontSize: 17 }}>
          Tacticus Analytics
        </p>
        <div
          style={{
            border: '1px solid #374762',
            background: '#182437',
            borderRadius: 18,
            padding: 'clamp(16px,5vw,32px)'
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              marginBottom: 14
            }}
          >
            <svg
              style={{ flexShrink: 0 }}
              aria-hidden="true"
              width="40"
              height="44"
              viewBox="0 0 52 56"
              fill="none"
              stroke="#98caff"
              strokeWidth="2.5"
              strokeLinecap="round"
            >
              <path d="m26 2 23 13v26L26 54 3 41V15Z" fill="#233b55" />
              <path d="M26 15v16M26 39v1" strokeWidth="4" />
            </svg>
            <h1
              style={{
                color: '#f5f8ff',
                fontWeight: 700,
                fontSize: 'clamp(1.4rem, 5vw, 1.9rem)',
                lineHeight: 1.2,
                margin: 0,
                letterSpacing: '-0.025em'
              }}
            >
              The app could not start
            </h1>
          </div>
          <p style={{ margin: '0 0 20px', color: '#cfdbed' }}>
            Try loading the app again. If the problem continues, check service
            status.
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={retry}
              style={{
                ...action,
                background: '#8cc3ff',
                color: '#071527',
                border: 0
              }}
            >
              Try again
            </button>
            <form method="get" action="/" style={{ margin: 0 }}>
              <button
                type="submit"
                style={{
                  ...action,
                  background: 'transparent',
                  color: '#f5f8ff',
                  border: '1px solid #7085a3'
                }}
              >
                Go home
              </button>
            </form>
          </div>
          {reference && (
            <p
              style={{
                fontSize: 14,
                color: '#cfdbed',
                margin: '16px 0 0',
                overflowWrap: 'anywhere'
              }}
            >
              Error ID <code>{reference}</code>
            </p>
          )}
        </div>
        <a
          href="/status"
          style={{ ...action, color: '#9ccfff', padding: '12px 0' }}
        >
          Service status
        </a>
      </div>
    </main>
  )
}
