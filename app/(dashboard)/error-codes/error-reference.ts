import { ErrorCode, LEGACY_STATUS_BY_CODE } from '@/app/lib/errors/AppError'
import { guides } from './error-guidance'

const numbers = new Map<string, number>()
for (const [code, value] of Object.entries(ErrorCode)) {
  if (typeof value === 'number') numbers.set(code, value)
}

function normalize(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}
export const topics = Array.from(new Set(guides.map((guide) => guide.topic)))
export const entries = guides
  .flatMap(({ topic, codes, next }) =>
    Object.entries(codes).map(([code, meaning]) => {
      const number = numbers.get(code)
      const status = LEGACY_STATUS_BY_CODE[code]
      return { code, topic, meaning, next, number, status }
    })
  )
  .sort((a, b) => a.code.localeCompare(b.code, 'en-US'))
export type ReferenceEntry = (typeof entries)[number]
const searchIndex = entries.map((row) => ({
  row,
  name: normalize(row.code),
  text: normalize(
    [
      row.code,
      row.number,
      row.status ? 'HTTP ' + row.status : '',
      row.topic,
      row.meaning,
      row.next
    ].join(' ')
  )
}))

export function resolveCode(raw: string) {
  const code = raw.trim().toUpperCase()
  return entries.find(
    (row) => row.code === code || row.number?.toString() === code
  )
}

export function findEntries(query: string, topic = '') {
  const phrase = normalize(query)
  const words = phrase.split(' ')
  const matches = searchIndex.filter(({ row, text }) => {
    if (topic && row.topic !== topic) return false
    if (!query.trim()) return true
    if (!phrase) return false
    if (/^\d{3}$/.test(phrase)) return row.status === Number(phrase)
    if (/^\d{4}$/.test(phrase)) return row.number === Number(phrase)
    return words.every((word) => text.includes(word))
  })
  const priority = (name: string) =>
    name === phrase
      ? 0
      : name.startsWith(phrase)
        ? 1
        : words.every((word) => name.includes(word))
          ? 2
          : 3
  return matches
    .sort((left, right) => priority(left.name) - priority(right.name))
    .map((item) => item.row)
}
