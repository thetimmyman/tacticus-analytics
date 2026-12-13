'use client'

import { useEffect, useRef } from 'react'
import { Button, Panel, Stat } from '@tacticus/ui-kit'
import {
  CheckCircle2,
  ClipboardList,
  FileCheck2,
  LoaderCircle,
  TriangleAlert,
  Upload
} from 'lucide-react'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'
import type { WarImportState } from '../_hooks/useWarImport'
import type { Counts, ImportReview, Outcome } from './war-import'

const digits = new Intl.NumberFormat('en-US')

function ReportTotals({ counts }: { counts: Counts }) {
  return (
    <div className="grid grid-cols-2 gap-3 rounded-lg bg-(--bg-secondary) p-3 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
      <Stat size="lg" label="Wars" value={digits.format(counts.wars)} />
      <Stat size="lg" label="Zones" value={digits.format(counts.zones)} />
      <Stat size="lg" label="Attempts" value={digits.format(counts.attempts)} />
      <Stat
        size="lg"
        label="Roster entries"
        value={digits.format(counts.participation)}
      />
      {counts.battles !== undefined && (
        <Stat size="lg" label="Battles" value={digits.format(counts.battles)} />
      )}
      {counts.lineups !== undefined && (
        <Stat size="lg" label="Lineups" value={digits.format(counts.lineups)} />
      )}
    </div>
  )
}

function Archive({
  review
}: {
  review: Extract<ImportReview, { kind: 'archive' }>
}) {
  const occurrences = new Map<string, number>()
  const rows = review.data.wars.map((war) => {
    const sequence = (occurrences.get(war.war_id) ?? 0) + 1
    occurrences.set(war.war_id, sequence)
    return { war, key: war.war_id + '-' + sequence }
  })
  return (
    <>
      <ReportTotals counts={review.counts} />
      <ul
        aria-label="Wars in this file"
        tabIndex={review.counts.wars > 3 ? 0 : undefined}
        className="max-h-48 divide-y divide-(--card-border) overflow-y-auto overscroll-contain text-sm"
      >
        {rows.map(({ war, key }) => (
          <li
            key={key}
            className="flex flex-wrap items-center gap-x-2 gap-y-1 py-2"
          >
            <div className="min-w-0 flex-1 basis-28 wrap-anywhere">
              <span className="block font-semibold">
                {war.opponent_guild_name}
              </span>
              <span className="text-xs text-secondary-wh40k">
                {war.war_season != null && 'Season ' + war.war_season + ' · '}
                <span className="capitalize">{war.war_status}</span>
              </span>
            </div>
            {war.guild_score != null && war.opponent_score != null && (
              <span className="font-semibold tabular-nums">
                {digits.format(war.guild_score)} –{' '}
                {digits.format(war.opponent_score)}
              </span>
            )}
          </li>
        ))}
      </ul>
      <p className="text-sm text-secondary-wh40k">
        Matching records will update. Check that these wars belong to your
        guild.
      </p>
    </>
  )
}

const control =
  'block mt-1.5 min-h-11 w-full min-w-0 rounded-md border border-(--card-border) bg-(--input-bg) px-2 font-normal text-base sm:text-sm'
function Raw({
  state,
  review
}: {
  state: WarImportState
  review: Extract<ImportReview, { kind: 'raw' }>
}) {
  const { statusResponses, warResponses } = review
  return (
    <>
      <div className="grid grid-cols-2 gap-3 rounded-lg bg-(--bg-secondary) p-3">
        <Stat
          size="lg"
          label="Activity logs"
          value={digits.format(warResponses)}
        />
        <Stat
          size="lg"
          label="Status reports"
          value={digits.format(statusResponses)}
        />
      </div>
      <div className="space-y-1 text-sm text-secondary-wh40k">
        <p>The server checks in-game responses during import.</p>
        {!statusResponses && (
          <p>
            Add a status report to include the roster and remaining attempts.
          </p>
        )}
        {!warResponses && (
          <p>
            The roster will attach to the current war. Import an activity log
            first if there is no war on record.
          </p>
        )}
        {!!statusResponses && (
          <p>Each roster import saves a new participation snapshot.</p>
        )}
      </div>
      {!!warResponses && (
        <fieldset disabled={state.submitting} className="min-w-0">
          <legend className="text-sm font-semibold">Season and war</legend>
          <p className="mt-1 mb-2 text-xs text-secondary-wh40k">
            Leave both on Auto to use the start date. Set these fields only for
            a single war.
          </p>
          <div className="grid grid-cols-2 gap-2 text-sm font-medium">
            <label>
              Season
              <input
                inputMode="numeric"
                placeholder="Auto"
                value={state.season}
                onChange={(e) => state.changeSeason(e.target.value)}
                className={control}
                aria-invalid={!!state.requestError && !!state.season}
              />
            </label>
            <label>
              War
              <select
                aria-label="War"
                value={state.number}
                onChange={(e) => state.changeNumber(e.target.value)}
                className={control}
              >
                <option value="">Auto</option>
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </fieldset>
      )}
    </>
  )
}

function Receipt({ result }: { result: Outcome }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const receipt = ref.current
    if (receipt && !receipt.closest('[hidden]')) receipt.focus()
  }, [result])
  const { success, message, counts } = result
  const partial =
    !success && counts && Object.values(counts).some((value) => value > 0)
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role={success ? 'status' : 'alert'}
      className="scroll-mt-28 space-y-2 rounded-lg text-sm wrap-anywhere"
    >
      <div className="flex items-center gap-2 font-semibold">
        {success ? (
          <CheckCircle2 aria-hidden className="size-5 text-(--success)" />
        ) : (
          <TriangleAlert aria-hidden className="size-5 text-(--danger)" />
        )}
        {success
          ? 'Import complete'
          : partial
            ? 'Some records were saved'
            : 'Import incomplete'}
      </div>
      {counts && <ReportTotals counts={counts} />}
      {success && counts ? (
        result.note && <p>{result.note}</p>
      ) : (
        <p>{message}</p>
      )}
      {!success && (
        <p className="text-secondary-wh40k">
          Your input is still here. Review it before retrying.
        </p>
      )}
    </div>
  )
}

export function WarImportReview({
  state,
  guildCode
}: {
  state: WarImportState
  guildCode: string
}) {
  const {
    fileError,
    reading,
    review,
    requestError,
    result,
    submitting,
    canSubmit
  } = state
  const ready =
    !fileError &&
    !reading &&
    (review.kind === 'archive' || review.kind === 'raw')
  const guildLabel = formatGuildDisplayLabel(null, guildCode)
  const title = reading
    ? 'Preparing preview'
    : fileError || review.kind === 'error'
      ? 'Check your input'
      : 'Ready for a report'
  return (
    <Panel className="[&>div]:flex [&>div]:h-full [&>div]:flex-col">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Review import</h2>
        <span className="min-w-0 text-sm wrap-anywhere text-secondary-wh40k">
          {guildLabel === 'Guild' ? (
            'Your guild'
          ) : (
            <>
              Guild <strong className="text-primary-wh40k">{guildLabel}</strong>
            </>
          )}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-3 text-sm">
        {ready && (
          <div role="status" className="flex items-center gap-1.5 font-medium">
            <FileCheck2 aria-hidden className="size-4 text-(--success)" />
            {review.kind === 'archive'
              ? 'Tacticus Analytics export'
              : 'In-game data'}
          </div>
        )}
        {ready && review.kind === 'archive' && <Archive review={review} />}
        {ready && review.kind === 'raw' && (
          <Raw state={state} review={review} />
        )}
        {requestError && ready && (
          <p role="alert" className="border-l-2 border-(--danger) pl-3">
            {requestError}
          </p>
        )}
        {!ready && !result && (
          <div className="flex flex-1 flex-col items-center justify-center rounded-lg bg-(--bg-secondary) p-4 text-center">
            {reading ? (
              <LoaderCircle
                className="mb-2 size-6 motion-safe:animate-spin"
                aria-hidden
              />
            ) : (
              <ClipboardList
                aria-hidden
                className="mb-2 size-6 text-secondary-wh40k"
              />
            )}
            <p className="font-semibold">{title}</p>
            <p className="mt-1 max-w-xs text-sm text-secondary-wh40k">
              {reading
                ? 'Checking the file format.'
                : review.kind === 'error' || fileError
                  ? 'Correct the report or choose another file to continue.'
                  : 'Choose a file or paste JSON to review the contents before sending anything.'}
            </p>
          </div>
        )}
        {result && <Receipt result={result} />}
        {submitting && (
          <p role="status">
            Saving to your guild. Keep this tab open until the import finishes.
          </p>
        )}
        {!result?.success && (
          <div className="mt-auto pt-1">
            <Button
              type="button"
              onClick={state.submit}
              loading={submitting}
              loadingText="Importing…"
              disabled={!canSubmit}
              className="min-h-11 w-full gap-2 text-sm"
            >
              <Upload aria-hidden className="size-4" /> Import Data
            </Button>
          </div>
        )}
      </div>
    </Panel>
  )
}
