import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { PrivacySettingsPanel } from '@/app/(dashboard)/guild-management/settings/PrivacySettingsPanel'

describe('Guild settings primitive migration', () => {
  it('combines public filters and keeps the two visibility extremes exclusive', () => {
    const onChange = vi.fn()
    const props = {
      onExplorePrivacyModeChange: onChange,
      obfuscationPercent: 10,
      onObfuscationPercentChange: vi.fn()
    }
    const { rerender } = render(
      <PrivacySettingsPanel {...props} explorePrivacyMode={['hide_players']} />
    )
    fireEvent.click(screen.getByRole('button', { name: /^Hide prime bosses/ }))
    expect(onChange).toHaveBeenLastCalledWith(['hide_players', 'hide_primes'])
    fireEvent.click(screen.getByRole('button', { name: /^Hide guild/ }))
    expect(onChange).toHaveBeenLastCalledWith(['hide_all'])
    rerender(
      <PrivacySettingsPanel {...props} explorePrivacyMode={['hide_all']} />
    )
    expect(screen.getByRole('button', { name: /^Hide guild/ })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    fireEvent.click(screen.getByRole('button', { name: /^Show all/ }))
    expect(onChange).toHaveBeenLastCalledWith(['public'])
  })
  it('prevents a refresh of pending public changes', () => {
    render(
      <PrivacySettingsPanel
        hasPendingChanges
        explorePrivacyMode={['hide_all']}
        onExplorePrivacyModeChange={vi.fn()}
        obfuscationPercent={10}
        onObfuscationPercentChange={vi.fn()}
        onExploreCacheSync={vi.fn()}
      />
    )
    expect(
      screen.getByRole('button', { name: 'Refresh public pages' })
    ).toBeDisabled()
  })
  it('keeps obfuscation slider changes separate from privacy mode toggles', () => {
    const onExplorePrivacyModeChange = vi.fn()
    const onObfuscationPercentChange = vi.fn()

    render(
      <PrivacySettingsPanel
        explorePrivacyMode={['obfuscate_values']}
        onExplorePrivacyModeChange={onExplorePrivacyModeChange}
        obfuscationPercent={12}
        onObfuscationPercentChange={onObfuscationPercentChange}
      />
    )

    fireEvent.keyDown(
      screen.getByRole('slider', { name: /obfuscation percent/i }),
      { key: 'ArrowRight' }
    )

    expect(onObfuscationPercentChange).toHaveBeenCalledWith(15)
    expect(onExplorePrivacyModeChange).not.toHaveBeenCalled()
  })

  it('passes disabled state into the custom privacy slider', () => {
    render(
      <PrivacySettingsPanel
        explorePrivacyMode={['obfuscate_values']}
        onExplorePrivacyModeChange={() => {}}
        obfuscationPercent={10}
        onObfuscationPercentChange={() => {}}
        disabled
      />
    )

    const slider = screen.getByRole('slider', { name: /obfuscation percent/i })
    expect(slider).toHaveAttribute('aria-disabled', 'true')
    expect(slider).toHaveAttribute('tabindex', '-1')
  })
})
