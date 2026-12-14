import { formatGuildDisplayLabel } from '@/app/lib/format/guild'
import { LANGUAGES, type ClusterData } from '../_lib/cluster-types'

export function StepReview({ data }: { data: ClusterData }) {
  const invite = data.setupMethod === 'invite_code'
  const rows = [
    ['Cluster code', data.clusterCode],
    ['Time zone', data.timezone],
    [
      'Language',
      LANGUAGES.find((option) => option.code === data.primaryLanguage)?.name ||
        data.primaryLanguage
    ],
    ['Maximum guilds', data.maxGuilds],
    [
      'Token thresholds',
      data.tokenOffenderThreshold + ' / ' + data.tokenAbuserThreshold
    ],
    [
      'Images',
      [data.logoUrl && 'Logo', data.bannerUrl && 'Banner']
        .filter(Boolean)
        .join(', ') || 'None'
    ],
    [
      'Discord',
      [
        data.discordServerId && 'Server',
        data.discordInviteUrl && 'Invite',
        data.discordWebhookUrl && 'Webhook'
      ]
        .filter(Boolean)
        .join(', ') || 'None'
    ]
  ]
  return (
    <div className="space-y-(--kit-gap) wrap-anywhere">
      <div className="overflow-hidden rounded-xl border border-(--card-border)">
        <div className="flex h-3" aria-hidden="true">
          {(['primaryColor', 'secondaryColor', 'accentColor'] as const).map(
            (color) => (
              <span
                key={color}
                className={color === 'primaryColor' ? 'flex-3' : 'flex-1'}
                style={{ backgroundColor: data[color] }}
              />
            )
          )}
        </div>
        <div className="space-y-1 px-3 py-2">
          <p className="text-base font-semibold">{data.displayName}</p>
          {data.tagline && <p>{data.tagline}</p>}
          {data.description && (
            <p className="whitespace-pre-line text-secondary-wh40k">
              {data.description}
            </p>
          )}
        </div>
      </div>
      <dl className="grid gap-x-6 sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div
            key={label}
            className="flex flex-wrap justify-between gap-x-2 border-b border-(--card-border) py-1.5"
          >
            <dt className="text-secondary-wh40k">{label}</dt>
            <dd className="font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="rounded-lg bg-(--hover-bg) p-(--kit-pad)">
        <h3 className="font-semibold">
          {invite ? 'Invite code' : 'Direct setup'}
        </h3>
        {invite ? (
          <p>
            After creation, share the code with trusted guild leaders. No guilds
            will be added automatically.
          </p>
        ) : data.foundingGuilds.length ? (
          data.foundingGuilds.map((g) => (
            <p key={g.guildCode}>
              <strong>{g.displayName}</strong> ·{' '}
              {formatGuildDisplayLabel(null, g.guildCode)} ·{' '}
              {g.apiKey ? 'Key included for verification' : 'No key supplied'}
            </p>
          ))
        ) : (
          <p>
            You’re creating an empty cluster. Go back to add your guild or
            generate an invite code.
          </p>
        )}
      </div>
    </div>
  )
}
