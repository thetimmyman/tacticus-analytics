'use client'

import { useRef, useState } from 'react'
import { Button, Panel } from '@tacticus/ui-kit'
import { Download, FileDown } from 'lucide-react'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'
import { reviewDownload } from './war-import'

// A real zone type id: the schema accepts any string and a placeholder would render as a name.
const warTemplate = {
  wars: [
    {
      war_id: 'example-war-001',
      opponent_guild_name: 'Opponent Guild Name',
      war_status: 'completed',
      war_result: 'win',
      guild_score: 1500,
      opponent_score: 1200,
      war_start_date: '2025-01-01T00:00:00Z',
      war_end_date: '2025-01-02T00:00:00Z',
      war_season: 1,
      battlefield_level: 5,
      zones: [
        {
          zone_number: 1,
          zone_type: 'Trenches1',
          zone_status: 'completed',
          assigned_players: ['player-uuid-1'],
          attempts: [
            {
              player_id: 'player-uuid-1',
              player_name: 'PlayerName',
              attempt_number: 1,
              attempt_status: 'success',
              attempt_result: 'win',
              damage_dealt: 5000,
              score_earned: 100
            }
          ]
        }
      ],
      participation: [
        {
          user_id: 'player-uuid-1',
          display_name: 'PlayerName',
          opted_in: true,
          attempts_used: 1,
          attempts_remaining: 2,
          score: 100
        }
      ]
    }
  ]
}

function download(blob: Blob, name: string) {
  const href = URL.createObjectURL(blob)
  try {
    const link = document.createElement('a')
    link.href = href
    link.download = name
    link.click()
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(href), 30000)
  }
}

export function WarTemplate() {
  const [error, setError] = useState(false)
  return (
    <div>
      <Button
        variant="ghost"
        type="button"
        className="min-h-11 gap-2 px-2! text-sm"
        onClick={() => {
          try {
            download(
              new Blob([JSON.stringify(warTemplate, null, 2)], {
                type: 'application/json'
              }),
              'war-import-template.json'
            )
            setError(false)
          } catch {
            setError(true)
          }
        }}
      >
        <FileDown className="size-4" aria-hidden />
        Download example
      </Button>
      {error && (
        <p role="alert" className="text-sm">
          Could not prepare the example. Try again.
        </p>
      )}
    </div>
  )
}
const size = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })

export function WarReportDownload({
  guildCode,
  locked
}: {
  guildCode: string
  locked: boolean
}) {
  const [limit, setLimit] = useState('20')
  const [result, setResult] = useState<{
    message: string
    warning?: string | null
    error?: boolean
  }>()
  const [loading, setLoading] = useState(false)
  const downloading = useRef(false)
  async function getReports() {
    if (locked || downloading.current) return
    downloading.current = true
    setLoading(true)
    setResult(undefined)
    try {
      const response = await fetch('/api/guild-war/export?limit=' + limit, {
        cache: 'no-store'
      })
      if (!response.ok) throw new Error('Export failed')
      const data: unknown = await response.json()
      const summary = reviewDownload(guildCode, data)
      if (!summary) throw new Error('Invalid response')
      if (!summary.wars) {
        setResult({ message: 'No wars to export for this guild yet.' })
        return
      }
      const blob = new Blob([JSON.stringify(data)], {
        type: 'application/json'
      })
      const fileSize =
        blob.size < 1024 * 1024
          ? size.format(Math.max(1, Math.ceil(blob.size / 1024))) + ' KB'
          : size.format(blob.size / (1024 * 1024)) + ' MB'
      download(
        blob,
        'war-data-' +
          formatGuildDisplayLabel(null, guildCode) +
          '-' +
          new Date().toISOString().slice(0, 10) +
          '.json'
      )
      setResult({
        message:
          'Download started for ' +
          summary.wars +
          (summary.wars === 1 ? ' war' : ' wars') +
          ' · ' +
          fileSize,
        warning: summary.warning
      })
    } catch {
      setResult({
        error: true,
        message:
          'Could not prepare a complete export. Try again or choose fewer wars.'
      })
    } finally {
      downloading.current = false
      setLoading(false)
    }
  }
  return (
    <Panel>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1 basis-64">
          <h2 className="font-semibold">Export war history</h2>
          <p className="mt-1 text-sm text-secondary-wh40k">
            Save scores, zones, attempts and participation as JSON. Keep this
            file private.
          </p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <select
            aria-label="Wars to export"
            className="min-h-11 min-w-0 grow rounded-md border border-(--card-border) bg-(--input-bg) px-2 text-sm"
            disabled={loading || locked}
            value={limit}
            onChange={(e) => {
              setLimit(e.target.value)
              setResult(undefined)
            }}
          >
            {[1, 6, 12, 20].map((value) => (
              <option key={value} value={value}>
                {value === 1 ? 'Latest war' : 'Last ' + value + ' wars'}
              </option>
            ))}
          </select>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 grow gap-2 px-3! text-sm"
            disabled={locked}
            loading={loading}
            loadingText="Preparing…"
            onClick={getReports}
          >
            <Download aria-hidden className="size-4" /> Export
          </Button>
        </div>
      </div>
      {result && (
        <div
          role={result.error ? 'alert' : 'status'}
          className="mt-3 space-y-1 border-t border-(--card-border) pt-3 text-sm wrap-anywhere"
        >
          <p className="font-semibold">{result.message}</p>
          {result.warning && (
            <p>This file exceeds the import rules. {result.warning}</p>
          )}
        </div>
      )}
    </Panel>
  )
}
