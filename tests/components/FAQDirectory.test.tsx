import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import FAQDirectory from '@/app/(public)/faq/FAQDirectory'
import { topics, matchTopics } from '@/app/(public)/faq/questions'
import { FAQSchema } from '@/app/components/SEO/FAQSchema'

afterEach(() => {
  window.history.replaceState(null, '', '/')
  vi.restoreAllMocks()
})
const answer = (question: RegExp) => {
  const buttons = screen
    .getAllByRole('button', { name: question })
    .filter(
      (node) => !node.getAttribute('aria-label')?.startsWith('Copy link to')
    )
  expect(buttons).toHaveLength(1)
  return buttons[0]!
}
const search = () =>
  screen.getByRole('searchbox', { name: 'Search questions and answers' })
const route = (key: string) =>
  act(() => {
    window.history.replaceState({}, '', '/faq#' + key)
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  })
const topicIds: Record<string, RegExp> = {
  'general-questions': /What is Tacticus Analytics/,
  'token-system': /Token Tracking/,
  'api-keys-data-sync': /What are API Keys/,
  'themes-customization': /dashboard theme/,
  'meta-analysis': /Meta Analysis page/,
  troubleshooting: /No data/,
  votlw: /VOTLW standings/,
  'support-contact': /support the project/,
  'two-factor': /add two-factor/
}
describe('Public FAQ', () => {
  it('keeps existing help and sign-in fragments attached to the right topics', () => {
    render(<FAQDirectory />)
    for (const [fragment, question] of Object.entries(topicIds)) {
      route(fragment)
      const section = document.getElementById(fragment)!
      expect(section.contains(answer(question)), fragment).toBe(true)
      expect(answer(question).getAttribute('aria-expanded')).toBe('true')
    }
    const anchors = topics.flatMap((topic) => [
      topic.id,
      ...topic.items.map((item) => item.id)
    ])
    expect(new Set(anchors).size).toBe(anchors.length)
    expect(anchors.every((anchor) => document.getElementById(anchor))).toBe(
      true
    )
  })
  it('uses each featured answer once in structured data and in visible help', () => {
    const { container } = render(<FAQSchema />)
    const structured = JSON.parse(
      container.querySelector('script')?.textContent ?? '{}'
    ).mainEntity as Array<{ name: string; acceptedAnswer: { text: string } }>
    const all = topics.flatMap((topic) => topic.items)
    expect(structured).toHaveLength(10)
    expect(new Set(all.map((x) => x.question)).size).toBe(all.length)
    for (const item of structured) {
      const row = all.find((q) => q.question === item.name)!
      expect(item.acceptedAnswer.text).toContain(row.answer)
    }
  })
  it('finds answer words, aliases and punctuation and omits unrelated topics', () => {
    expect(matchTopics('  18-HOUR   bombs ').map((t) => t.id)).toEqual([
      'token-system'
    ])
    expect(matchTopics('MFA').map((t) => t.id)).toEqual(['two-factor'])
    expect(matchTopics(' two FACTOR! ').map((t) => t.id)).toEqual([
      'two-factor'
    ])
    expect(matchTopics('   ')).toEqual(topics)
    expect(matchTopics('NoMatchingExample')).toHaveLength(0)
  })
  it('describes browser support and keeps the existing sign-in anchor', () => {
    const results = matchTopics('desktop download').flatMap((t) => t.items)
    expect(results.find((item) => item.id === 'native-apps')?.answer).toMatch(
      /on hold/i
    )
    render(<FAQDirectory />)
    route('two-factor-scope')
    expect(answer(/two-factor.*API keys/i)).toHaveAttribute(
      'aria-expanded',
      'true'
    )
    expect(
      screen.queryByText(/desktop app uses its own local workspace/i)
    ).toBeNull()
  })
  it('opens matching questions and returns focus to search after no results', async () => {
    const user = userEvent.setup()
    render(<FAQDirectory />)
    fireEvent.change(search(), { target: { value: 'authenticator' } })
    expect(screen.queryByRole('button', { name: /VOTLW standings/ })).toBeNull()
    await user.click(answer(/^Expand all/))
    expect(answer(/lose my authenticator/).getAttribute('aria-expanded')).toBe(
      'true'
    )
    await user.click(answer(/^Collapse all/))
    expect(answer(/lose my authenticator/).getAttribute('aria-expanded')).toBe(
      'false'
    )
    fireEvent.change(search(), { target: { value: 'NoMatchingExample' } })
    await user.click(answer(/^Show all questions/))
    expect(document.activeElement).toBe(search())
    expect((search() as HTMLInputElement).value).toBe('')
    expect(answer(/VOTLW standings/)).toBeTruthy()
  })
  it('restores a single answer even if a previous filter excluded it', async () => {
    const user = userEvent.setup()
    render(<FAQDirectory />)
    fireEvent.change(search(), { target: { value: 'unmatched' } })
    route('lost-authenticator')
    const button = answer(/lose my authenticator/)
    expect(document.activeElement).toBe(button)
    expect(button.getAttribute('aria-expanded')).toBe('true')
    await user.keyboard(' ')
    expect(button.getAttribute('aria-expanded')).toBe('false')
    route('how-tokens-work')
    expect(document.activeElement).toBe(answer(/Token Tracking/))
  })
  it('copies a canonical answer link without search text and offers manual copying on failure', async () => {
    const user = userEvent.setup()
    window.history.replaceState(null, '', '/faq?example=1#two-factor')
    render(<FAQDirectory />)
    const help = within(document.getElementById('two-factor')!)
    const copy = help.getByRole('button', { name: /Copy link to Can I add/ })
    await user.click(copy)
    const expected = window.location.origin + '/faq#enable-two-factor'
    expect(await navigator.clipboard.readText()).toBe(expected)
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(
      new Error('Denied')
    )
    await user.click(copy)
    const fallback = help.getByRole('textbox', {
      name: 'Answer link'
    }) as HTMLInputElement
    expect(fallback.value).toBe(expected)
  })
})
