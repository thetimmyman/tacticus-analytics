import { useEffect, useRef, useState } from 'react'
import { Button } from '@tacticus/ui-kit'
import {
  Copy,
  Download,
  Image as ImageIcon,
  LoaderCircle,
  ZoomIn,
  ZoomOut
} from 'lucide-react'
import type { GuildStyle } from './identity'
import { discordText, type RecapPage } from './pages'

const brand = 'tacticusanalytics.com'

type ImageState =
  | { style: GuildStyle; page: RecapPage; file: Blob; url: string }
  | { style: GuildStyle; page: RecapPage; error: true }

function usePoster(page: RecapPage, style: GuildStyle) {
  const [image, setImage] = useState<ImageState>()
  useEffect(() => {
    let active = true
    let url: string | undefined
    import('./render')
      .then(({ renderPoster }) => renderPoster(page, brand, style))
      .then((file) => {
        if (!active) return
        url = URL.createObjectURL(file)
        setImage({ style, page, file, url })
      })
      .catch(() => {
        if (active) setImage({ style, page, error: true })
      })
    return () => {
      active = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [page, style])
  // Do not expose pixels from a previous scope during a render.
  return image?.page === page && image.style === style ? image : undefined
}

export function ExportPage({
  page,
  part,
  style
}: {
  style: GuildStyle
  page: RecapPage
  part: number
}) {
  const image = usePoster(page, style)
  const ready = image && 'file' in image ? image : undefined
  const text = discordText(page, style.emblem)
  const [showText, setShowText] = useState(false)
  const [zoom, setZoom] = useState(false)
  // Preserve the scroll area while replacing a crest, without keeping old pixels.
  const [aspectRatio, setAspectRatio] = useState<string>()
  const previewSize = { width: zoom ? '1200px' : '100%', aspectRatio }
  const [status, setStatus] = useState('')
  const manual = useRef<HTMLTextAreaElement>(null)
  const failure = 'Clipboard blocked. Select the text and copy it manually.'
  useEffect(() => {
    if (showText && status === failure) {
      manual.current?.focus()
      manual.current?.select()
    }
  }, [showText, status])
  async function copyText() {
    try {
      await navigator.clipboard.writeText(text)
      setStatus('Text copied. Paste it into Discord.')
    } catch {
      setShowText(true)
      setStatus(failure)
    }
  }
  async function copyImage() {
    if (!ready) return
    try {
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': ready.file })
      ])
      setStatus('Image copied. Paste it into Discord.')
    } catch {
      setStatus(
        'Image copy unavailable. Save the PNG and attach it in Discord.'
      )
    }
  }
  function save() {
    if (!ready) return
    const a = document.createElement('a')
    a.href = ready.url
    const b = page.board
    a.download =
      [b.guild, b.mode, b.title, b.period, part]
        .join('-')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-') + '.png'
    a.click()
    setStatus('Attach the saved PNG in Discord.')
  }

  return (
    <>
      <div className="flex min-h-48 min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="min-h-11"
            onClick={() => {
              setStatus('')
              setShowText((prev) => !prev)
            }}
          >
            {showText ? 'Show image' : 'Preview text'}
          </Button>
          {!showText && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={!ready}
              aria-pressed={zoom}
              onClick={() => setZoom((prev) => !prev)}
              className="min-h-11 gap-1"
            >
              {zoom ? <ZoomOut size={16} /> : <ZoomIn size={16} />}{' '}
              {zoom ? 'Fit width' : 'Zoom in'}
            </Button>
          )}
        </div>
        {showText ? (
          <textarea
            ref={manual}
            aria-label="Discord text"
            readOnly
            value={text}
            className="min-h-28 h-[45dvh] min-w-0 flex-auto resize-none rounded-md border border-(--card-border) bg-(--dropdown-bg-solid) p-3 font-mono text-sm text-primary-wh40k"
          />
        ) : (
          <div className="relative grid min-h-32 min-w-0 overflow-hidden">
            <div
              className="min-w-0 overflow-auto focus-visible:-outline-offset-2 rounded-md border border-(--card-border) bg-(--bg-primary)"
              tabIndex={0}
              role="region"
              aria-label="Image preview"
              aria-busy={!image}
            >
              {ready ? (
                // This local URL is also the exact PNG used for copy and download.
                <img
                  alt={
                    page.board.title +
                    ' · ' +
                    page.board.guild +
                    ' · ' +
                    page.board.period
                  }
                  src={ready.url}
                  className="block h-auto max-w-none"
                  style={previewSize}
                  onLoad={({ currentTarget: img }) => {
                    setAspectRatio(`${img.naturalWidth} / ${img.naturalHeight}`)
                  }}
                />
              ) : (
                !image && <div aria-hidden style={previewSize} />
              )}
            </div>
            {!ready && (
              <p
                role="status"
                className="pointer-events-none absolute inset-0 grid place-items-center p-4 text-center text-sm"
              >
                {image ? (
                  'Image unavailable. You can still copy the text.'
                ) : (
                  <span className="inline-flex items-center gap-2">
                    <LoaderCircle
                      aria-hidden
                      className="motion-safe:animate-spin"
                      size={18}
                    />
                    Preparing image…
                  </span>
                )}
              </p>
            )}
          </div>
        )}
      </div>
      <div className="flex shrink-0 flex-col gap-2">
        <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
          <Button
            type="button"
            disabled={!ready}
            onClick={copyImage}
            className="col-span-2 min-h-11 gap-2 sm:col-span-1"
          >
            <ImageIcon size={17} />
            Copy image
          </Button>
          <Button
            type="button"
            disabled={!ready}
            variant="outline"
            onClick={save}
            className="min-h-11 gap-2 px-2 sm:px-4"
          >
            <Download size={17} />
            Save PNG
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={copyText}
            className="min-h-11 gap-2 px-2 sm:px-4"
          >
            <Copy size={17} />
            Copy text
          </Button>
        </div>
        <p role="status" className="text-center text-sm text-secondary-wh40k">
          {status || 'Paste into Discord or attach the PNG.'}
        </p>
      </div>
    </>
  )
}
