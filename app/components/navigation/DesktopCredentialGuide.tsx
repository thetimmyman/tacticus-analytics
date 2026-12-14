import { Panel } from '@tacticus/ui-kit'
import { ArrowUpRight } from 'lucide-react'

export function DesktopCredentialGuide() {
  return (
    <Panel title="Tacticus API access" headingLevel={2} role="note">
      <div className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-2 text-sm text-primary-wh40k">
        <div className="min-w-0 flex-1 basis-72 space-y-2">
          <p>
            Sync saved access, replace a key or add access in a secure native
            dialog. Player access enables your roster. Guild and Guild Raid
            access unlock guild features.
          </p>
          <p className="text-secondary-wh40k">
            This preview supports manual current-raid and roster sync. Your
            workspace opens automatically on this device. Saved rosters remain
            available offline after restart or key removal. Your local player
            identity remains unverified.
          </p>
        </div>
        <a
          href="/desktop/connect"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-(--card-border) bg-(--bg-secondary) px-3 font-semibold hover:bg-(--hover-bg)"
        >
          API access and sync{' '}
          <ArrowUpRight className="size-4 shrink-0" aria-hidden />
        </a>
      </div>
    </Panel>
  )
}
