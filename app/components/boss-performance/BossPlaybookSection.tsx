'use client'

import { useEffect, useId, useState } from 'react'
import { BookOpen, ChevronDown, Lock } from 'lucide-react'
import { Panel } from '@tacticus/ui-kit'
import { ReleaseStageBadge } from '@/app/components/release/ReleaseStageBadge'
import { useFeatureStage } from '@/app/lib/hooks/useFeatureStage'
import { getPlaybookId } from '@/app/lib/boss-playbooks/playbook-id'
import type { Boss } from '@/app/(dashboard)/boss-playbooks/types'
import { BossPlaybookDetail } from '@/app/(dashboard)/boss-playbooks/[bossId]/BossPlaybookDetail'

interface PlaybookData {
  boss: Boss
  lastUpdated: string
}

function ReportGuide({ playbookId }: { playbookId: string }) {
  const [result, setResult] = useState<
    PlaybookData | 'loading' | 'restricted' | 'failed'
  >('loading')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    async function load() {
      try {
        const response = await fetch('/api/playbooks/' + playbookId, { signal })
        if (signal.aborted) return
        if (response.status === 403) {
          setResult('restricted')
          return
        }
        if (!response.ok) throw new Error('Playbook unavailable')
        const payload = await response.json()
        if (payload?.data?.boss?.id !== playbookId)
          throw new Error('Unexpected guide')
        if (!signal.aborted) setResult(payload.data)
      } catch {
        if (!signal.aborted) setResult('failed')
      }
    }
    void load()
    return () => controller.abort()
  }, [playbookId, attempt])
  if (result === 'loading')
    return (
      <p role="status" className="py-2 text-sm text-secondary-wh40k">
        Loading playbook…
      </p>
    )
  if (result === 'restricted')
    return (
      <div
        role="status"
        className="flex items-center gap-2 py-2 text-sm font-semibold text-primary-wh40k"
      >
        <Lock className="size-4" aria-hidden />
        Playbook access required
      </div>
    )
  if (result === 'failed')
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-2 text-sm text-primary-wh40k"
      >
        Couldn’t load this playbook.
        <button
          type="button"
          onClick={() => {
            setResult('loading')
            setAttempt((n) => n + 1)
          }}
          className="inline-flex min-h-11 items-center rounded-lg border border-(--card-border) px-3 font-semibold hover:bg-(--hover-bg)"
        >
          Retry playbook
        </button>
      </div>
    )
  return (
    <>
      <BossPlaybookDetail embedded boss={result.boss} canEdit={false} />
      {result.lastUpdated && (
        <p className="mt-3 text-xs text-secondary-wh40k">
          Guide updated{' '}
          <time dateTime={result.lastUpdated}>{result.lastUpdated}</time>
        </p>
      )}
    </>
  )
}

function Disclosure({ playbookId }: { playbookId: string }) {
  const stage = useFeatureStage('boss_playbooks') || 'beta'
  const id = useId()
  const [state, setState] = useState<'initial' | 'open' | 'closed'>('initial')
  const open = state === 'open'
  return (
    <Panel flush as="div">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setState(open ? 'closed' : 'open')}
        className="flex min-h-12 w-full min-w-0 flex-wrap items-center gap-2 px-(--kit-pad) py-2 text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg)"
      >
        <BookOpen className="size-4 text-(--accent)" aria-hidden />
        Boss Playbook
        {stage !== 'public' && <ReleaseStageBadge stage={stage} size="sm" />}
        <ChevronDown
          aria-hidden
          className={'ml-auto size-4 ' + (open ? 'rotate-180' : '')}
        />
      </button>
      <div
        id={id}
        hidden={!open}
        className="min-w-0 border-t border-(--card-border) px-2 pb-2 sm:px-(--kit-pad) sm:pb-(--kit-pad)"
      >
        {state !== 'initial' && <ReportGuide playbookId={playbookId} />}
      </div>
    </Panel>
  )
}

function GuideReport({ playbookId }: { playbookId: string }) {
  const stage = useFeatureStage('boss_playbooks') || 'beta'
  return (
    <Panel
      as="div"
      title="Boss playbook"
      actions={
        stage !== 'public' && <ReleaseStageBadge stage={stage} size="sm" />
      }
    >
      <ReportGuide playbookId={playbookId} />
    </Panel>
  )
}

export function BossPlaybookSection({
  asReport = false,
  displayBossName
}: {
  displayBossName: string
  asReport?: boolean
}) {
  const playbookId = getPlaybookId(displayBossName)
  if (playbookId && asReport)
    return <GuideReport key={playbookId} playbookId={playbookId} />
  return playbookId ? (
    <Disclosure key={playbookId} playbookId={playbookId} />
  ) : null
}
