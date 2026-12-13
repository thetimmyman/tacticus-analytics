'use client'
import { useEffect, useRef, useState } from 'react'
import {
  MAX_IMPORT_CHARS,
  exportFileName,
  exportGoalsJson,
  mergeImportedGoals,
  parseGoalsImport
} from '@/app/lib/goals/transfer'
import type { useGoals } from './useGoals'

const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? '' : 's'}`

export function useGoalTransfer(
  { latest, commit }: Pick<ReturnType<typeof useGoals>, 'latest' | 'commit'>,
  setNotice: (text: string) => void
) {
  const [importError, setImportError] = useState<string | null>(null)
  const [reading, setReading] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const request = useRef(0)
  useEffect(
    () => () => {
      request.current++
    },
    []
  )
  const exportGoals = () => {
    const goals = latest()
    const now = new Date()
    const blob = new Blob([exportGoalsJson(goals, now)], {
      type: 'application/json'
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = exportFileName(now)
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    setNotice(`Exported ${plural(goals.length, 'goal')}.`)
  }

  async function importFile(file?: File) {
    if (!file) return
    const id = ++request.current
    setImportError(null)
    setReading(false)
    if (file.size > MAX_IMPORT_CHARS * 4) {
      setImportError('This file is too large to be a goals export.')
      return
    }
    setReading(true)
    try {
      const text = await file.text()
      if (id !== request.current) return
      const parsed = parseGoalsImport(text)
      if (!parsed.ok) {
        setImportError(parsed.message)
        return
      }
      const merged = mergeImportedGoals(latest(), parsed.goals)
      if (!merged.ok) {
        setImportError(merged.message)
        return
      }
      const success = merged.added === 0 || commit(merged.goals)
      setNotice(
        'Imported ' +
          plural(merged.added, 'goal') +
          '.' +
          (merged.skipped ? ' Already here ' + merged.skipped + '.' : '') +
          (success ? '' : ' Export to keep these changes.')
      )
    } catch {
      if (id === request.current) setImportError('This file could not be read.')
    } finally {
      if (id === request.current) setReading(false)
    }
  }
  return {
    exportGoals,
    importFile,
    reading,
    importError,
    setImportError,
    fileInput
  }
}
