import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import ClusterCreationWizard from '@/app/(dashboard)/clusters/create/ClusterCreationWizard'
import {
  newCluster,
  creationRequest,
  foundingGuildIssue
} from '@/app/(dashboard)/clusters/create/_lib/creation-draft'
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
afterEach(() => {
  vi.unstubAllGlobals()
})
const example = {
  guildCode: 'FIRST',
  displayName: 'Example First',
  leaderEmail: '',
  apiKey: 'example input'
}

describe('Cluster creation review', () => {
  it('omits skipped entries and direct additions from an invite request without erasing the draft', () => {
    const data = {
      ...newCluster(),
      displayName: '  Example Group  ',
      setupMethod: 'invite_code' as const,
      primaryColor: '#123456',
      logoUrl: 'https://example.com/mark',
      discordServerId: 'demo',
      discordWebhookUrl: 'example draft',
      foundingGuilds: [example]
    }
    const outgoing = creationRequest(data, true, true)
    expect(outgoing).toMatchObject({
      primaryColor: newCluster().primaryColor,
      logoUrl: '',
      discordServerId: '',
      discordWebhookUrl: '',
      displayName: 'Example Group',
      generateInviteCode: true,
      foundingGuilds: []
    })
    expect(data.foundingGuilds).toHaveLength(1)
    expect(data.primaryColor).toBe('#123456')
    expect(data.discordServerId).toBe('demo')
    expect(
      creationRequest({ ...data, setupMethod: 'direct' }, false, false)
    ).toMatchObject({
      generateInviteCode: false,
      primaryColor: '#123456',
      discordServerId: 'demo',
      foundingGuilds: [example]
    })
  })
  it('catches repeated founding guilds, capacity and the per-request limit before sending', () => {
    const base = newCluster()
    expect(foundingGuildIssue(base, example)).toBeNull()
    expect(
      foundingGuildIssue(
        { ...base, foundingGuilds: [example] },
        { ...example, guildCode: ' first ' }
      )
    ).toMatch(/already/)
    expect(
      foundingGuildIssue(
        { ...base, maxGuilds: 1, foundingGuilds: [example] },
        { ...example, guildCode: 'BETA' }
      )
    ).toMatch(/capacity/)
    expect(
      foundingGuildIssue(
        { ...base, maxGuilds: 20, foundingGuilds: Array(10).fill(example) },
        { ...example, guildCode: 'BETA' }
      )
    ).toMatch(/10/)
  })
  it('reviews unsent drafts, omits skipped data, masks private inputs and keeps partial success visible', async () => {
    const request = vi.fn().mockResolvedValue(
      Response.json({
        success: true,
        cluster: { cluster_code: 'GROUP' },
        warnings: ['One guild could not be added.']
      })
    )
    vi.stubGlobal('fetch', request)
    render(<ClusterCreationWizard />)
    const click = (name: RegExp) =>
      fireEvent.click(screen.getByRole('button', { name }))
    const fill = (name: RegExp, value: string) =>
      fireEvent.change(screen.getByLabelText(name), { target: { value } })
    const next = () => click(/^Next/)
    next()
    expect(screen.getByText('Cluster code is required')).toBeVisible()
    fill(/^Cluster code/i, 'group')
    fill(/^Display name/i, 'Example group')
    next()
    fireEvent.click(screen.getByLabelText(/Use default branding/i))
    next()
    const webhook = screen.getByLabelText(/Discord webhook URL/i)
    expect(webhook).toHaveAttribute('type', 'password')
    fireEvent.change(webhook, { target: { value: 'example invalid field' } })
    next()
    expect(webhook).toHaveAttribute('aria-invalid', 'true')
    fireEvent.click(screen.getByLabelText(/Skip Discord/i))
    next()
    next()
    fill(/^Guild code/i, 'FIRST')
    fill(/^Guild name/i, 'Example First')
    fill(/^Guild API key/i, 'example input')
    next()
    expect(screen.getByText(/Add or clear/i)).toBeVisible()
    click(/^Add guild/i)
    next()
    expect(screen.getByText('Example First')).toBeVisible()
    expect(screen.queryByText('example input')).toBeNull()
    click(/^Create cluster/i)
    const dialog = await screen.findByRole('dialog', {
      name: 'Cluster created'
    })
    expect(
      within(dialog).getByText(/One guild could not be added/)
    ).toBeVisible()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Stay here' }))
    expect(screen.getByText(/One guild could not be added/)).toBeVisible()
    expect(request).toHaveBeenCalledTimes(1)
    expect(JSON.parse(request.mock.calls[0]![1].body)).toMatchObject({
      clusterCode: 'GROUP',
      discordWebhookUrl: '',
      foundingGuilds: [example]
    })
  })
})
