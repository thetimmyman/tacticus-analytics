'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { WAR_IMPORT_LIMITS } from '@/app/lib/war/import-schema'
import {
  importOutcome,
  inspectWarInput,
  prepareImport,
  type Outcome
} from '../_components/war-import'
import { useWarDraftWarning } from './useWarDraftWarning'

export function useWarImport(guildCode: string) {
  const [{ text, review }, setInput] = useState(() => ({
    text: '',
    review: inspectWarInput('')
  }))
  const [fileName, setFileName] = useState('')
  const [fileError, setFileError] = useState('')
  const [reading, setReading] = useState(false)
  const [season, setSeason] = useState('')
  const [number, setNumber] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<Outcome | null>(null)
  const generation = useRef(0)
  const pending = useRef(false)
  useEffect(
    () => () => {
      generation.current++
    },
    []
  )
  useWarDraftWarning(!!text.trim() || submitting || reading)
  const request = useMemo(
    () => prepareImport(guildCode, review, season, number),
    [guildCode, review, season, number]
  )
  const canSubmit = !!request.body && !reading && !fileError && !submitting

  function replace(value: string, name = '', checked = inspectWarInput(value)) {
    if (pending.current) return
    generation.current++
    setInput({ text: value, review: checked })
    setFileName(name)
    setResult(null)
    setReading(false)
    setFileError('')
    setSeason('')
    setNumber('')
  }
  async function choose(files: FileList | null) {
    if (pending.current || !files?.length) return
    const id = ++generation.current
    setReading(false)
    setResult(null)
    const file = files[0]
    if (
      files.length !== 1 ||
      !file ||
      !file.name.toLowerCase().endsWith('.json')
    ) {
      setFileError('Choose one .json file at a time.')
      return
    }
    if (file.size > WAR_IMPORT_LIMITS.maxBytes) {
      setFileError('Choose a smaller file. The import limit is 10 MB.')
      return
    }
    setFileError('')
    setReading(true)
    try {
      const value = await file.text()
      if (id !== generation.current) return
      const next = inspectWarInput(value)
      if (next.kind === 'empty' || next.kind === 'error') {
        setReading(false)
        setFileError(
          next.kind === 'empty'
            ? 'This file is empty. Choose another report.'
            : next.error
        )
        return
      }
      replace(value, file.name, next)
    } catch {
      if (id === generation.current) {
        setReading(false)
        setFileError(
          'Could not read this file. Choose another file or paste the JSON.'
        )
      }
    }
  }
  async function submit() {
    if (pending.current || !request.body || !canSubmit) return
    pending.current = true
    setSubmitting(true)
    setResult(null)
    try {
      const response = await fetch('/api/guild-war/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: request.body
      })
      const outcome = importOutcome(response.ok, await response.text())
      setResult(outcome)
      if (outcome.success) {
        setInput({ text: '', review: { kind: 'empty' } })
        setFileName('')
        setSeason('')
        setNumber('')
      }
    } catch {
      setResult({
        success: false,
        message:
          'The connection was interrupted. Check war history before trying again.'
      })
    } finally {
      pending.current = false
      setSubmitting(false)
    }
  }
  return {
    text,
    fileName,
    fileError,
    reading,
    season,
    number,
    result,
    review,
    submitting,
    canSubmit,
    requestError: request.error,
    choose,
    replace,
    submit,
    recover: () => setFileError(''),
    changeSeason: (value: string) => {
      setSeason(value)
      setResult(null)
    },
    changeNumber: (value: string) => {
      setNumber(value)
      setResult(null)
    }
  }
}

export type WarImportState = ReturnType<typeof useWarImport>
