'use client'

import { useId, useRef, useState } from 'react'
import { Button, Panel } from '@tacticus/ui-kit'
import { FileJson, Upload, X } from 'lucide-react'
import type { WarImportState } from '../_hooks/useWarImport'
import { WarTemplate } from './WarReportDownload'

export function WarReportInput({ state }: { state: WarImportState }) {
  const file = useRef<HTMLInputElement>(null)
  const [over, drag] = useState(false)
  const label = useId()
  const {
    fileName,
    text,
    review,
    reading,
    submitting,
    fileError,
    replace,
    choose,
    recover
  } = state
  const bad = review.kind === 'error'
  const problem = fileError || (bad ? review.error : '')
  return (
    <Panel
      className="min-w-0"
      onDragOver={(e) => {
        e.preventDefault()
        if (!submitting) drag(true)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null))
          drag(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        drag(false)
        void choose(e.dataTransfer.files)
      }}
    >
      <div className="flex min-h-11 items-center justify-between gap-2">
        <h2 className="font-semibold">Add a report</h2>
        {(text || reading || fileError) && (
          <Button
            variant="ghost"
            type="button"
            disabled={submitting}
            className="min-h-11 gap-1 px-2! text-sm"
            onClick={() => replace('')}
          >
            <X aria-hidden className="size-4" />
            Clear
          </Button>
        )}
      </div>
      <input
        ref={file}
        type="file"
        aria-label="War report file"
        accept=".json,application/json"
        disabled={submitting}
        hidden
        onChange={(e) => {
          void choose(e.target.files)
          e.target.value = ''
        }}
      />
      <button
        className={
          'flex min-h-20 w-full flex-wrap items-center gap-3 rounded-lg border border-dashed p-3 text-left transition-colors hover:bg-(--hover-bg) disabled:opacity-50 ' +
          (over
            ? 'border-(--accent) bg-(--hover-bg)'
            : 'border-(--text-secondary) bg-(--bg-secondary)')
        }
        type="button"
        disabled={submitting}
        aria-describedby={label + '-file'}
        onClick={() => file.current?.click()}
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-(--card-bg)">
          {fileName ? (
            <FileJson aria-hidden className="size-5" />
          ) : (
            <Upload aria-hidden className="size-5" />
          )}
        </span>
        <span className="min-w-0 flex-1 text-sm font-semibold wrap-anywhere">
          {fileName ? 'Replace file' : 'Choose a file'}
          <span
            aria-hidden
            className="mt-0.5 block text-xs font-normal text-secondary-wh40k"
          >
            {fileName || 'or drop a .json file here'}
          </span>
        </span>
        <span
          id={label + '-file'}
          aria-hidden
          className="text-xs text-secondary-wh40k"
        >
          10 MB max
        </span>
      </button>
      {reading && (
        <p role="status" className="mt-2 text-sm">
          Reading report…
        </p>
      )}
      <label
        htmlFor={label}
        className="mt-3 mb-1.5 block text-sm font-semibold"
      >
        {fileName ? 'Report JSON' : 'Paste JSON'}
      </label>
      <textarea
        id={label}
        rows={5}
        aria-invalid={bad}
        aria-describedby={problem ? label + '-error' : undefined}
        value={text}
        readOnly={submitting}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        className="block min-h-32 w-full resize-y rounded-lg border border-(--card-border) bg-(--input-bg) p-2.5 font-mono text-base leading-snug placeholder:text-secondary-wh40k sm:text-sm"
        placeholder={'{ "wars": [{ "war_id": "…" }] }'}
        onChange={(e) => replace(e.target.value)}
      />
      {problem && (
        <div
          role="alert"
          id={label + '-error'}
          className="mt-2 border-l-2 border-(--danger) pl-3 text-sm wrap-anywhere"
        >
          <p>{problem}</p>
          {fileError && text && (
            <Button
              className="mt-2 min-h-11 text-sm"
              type="button"
              variant="outline"
              onClick={recover}
            >
              Keep previous input
            </Button>
          )}
        </div>
      )}
      <details className="mt-1 text-sm">
        <summary className="min-h-11 cursor-pointer py-3 font-medium">
          Supported formats
        </summary>
        <p className="mb-2 text-secondary-wh40k">
          Use a Tacticus Analytics export with up to 50 wars and 50 attempts per
          zone. Each import must fit in 10 MB including options.
        </p>
        <p className="mb-2 text-secondary-wh40k wrap-anywhere">
          For in-game data, use GET_GUILD_WAR_ACTIVITY_LOGS or
          GET_GUILD_WAR_STATUS. Put both responses in one JSON array to include
          battles and the roster.
        </p>
        <WarTemplate />
      </details>
    </Panel>
  )
}
