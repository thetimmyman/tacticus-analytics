import { useEffect, useRef, useState } from 'react'
import {
  CalendarDays,
  CheckCheck,
  Clock3,
  ListChecks,
  Search,
  TriangleAlert
} from 'lucide-react'
import { Panel } from '@tacticus/ui-kit'
import { FilterBar } from '@/app/components/ui/FilterBar'
import { dueStatus, localDateKey, type Goal } from '@/app/lib/goals/model'
import { allGoals, dueDays, type GoalOrder, type GoalView } from './goal-view'

export function useToday() {
  const [today, setToday] = useState(() => localDateKey(new Date()))
  useEffect(() => {
    let timer: number
    const refresh = () => {
      const now = new Date()
      setToday(localDateKey(now))
      const tomorrow = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1
      )
      window.clearTimeout(timer)
      timer = window.setTimeout(
        refresh,
        tomorrow.getTime() - now.getTime() + 100
      )
    }
    refresh()
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  return today
}

export function GoalCalendar({
  view,
  goals,
  today,
  matched,
  change
}: {
  view: GoalView
  goals: Goal[]
  today: string
  matched: number
  change: (view: GoalView) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const active = goals.filter((g) => !g.done)
  const overdue = active.filter(
    (g) => dueStatus(g, today)?.state === 'overdue'
  ).length
  const days = dueDays(today, goals)
  const upcoming = days.reduce((n, d) => n + d.count, 0)
  const tabs = [
    {
      value: 'active',
      label: 'Active',
      Icon: ListChecks,
      count: active.length
    },
    { value: 'overdue', label: 'Overdue', Icon: TriangleAlert, count: overdue },
    { value: 'soon', label: 'Due soon', Icon: Clock3, count: upcoming },
    {
      value: 'completed',
      label: 'Completed',
      Icon: CheckCheck,
      count: goals.length - active.length
    }
  ]
  const toggle = (value: string) =>
    change({ ...view, scope: value === view.scope ? 'all' : value })
  const chosen = days.find((d) => d.date === view.scope)
  const showWeek = upcoming > 0 || Boolean(chosen)
  const filtered = view.scope !== 'all' || Boolean(view.query.trim())
  const selected =
    chosen?.label ??
    tabs.find((tab) => tab.value === view.scope)?.label ??
    (view.scope === 'all' ? null : view.scope)
  const button =
    'min-h-11 min-w-0 rounded-lg border border-transparent text-primary-wh40k hover:bg-(--hover-bg) aria-pressed:border-(--accent) aria-pressed:bg-(--hover-bg) aria-pressed:inset-ring-1 aria-pressed:inset-ring-(--accent)'
  return (
    <>
      <Panel
        flush
        aria-label="Goal overview"
        className="bg-linear-to-br from-[color-mix(in_srgb,var(--accent)_6%,transparent)] to-transparent"
      >
        <div
          className={`grid items-center ${showWeek ? 'xl:grid-cols-[minmax(21rem,0.92fr)_minmax(24rem,1.08fr)]' : ''}`}
        >
          <div className="grid grid-cols-2 gap-1 p-1.5 min-[440px]:grid-cols-4">
            {tabs.map(({ value, label, Icon, count }) => (
              <button
                type="button"
                key={value}
                aria-pressed={view.scope === value}
                onClick={() => toggle(value)}
                className={
                  button +
                  ' flex flex-wrap items-center justify-center gap-x-2 gap-y-1 px-1.5 py-1.5 min-[440px]:flex-col min-[440px]:py-2'
                }
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                  <Icon
                    aria-hidden
                    className={`size-4 shrink-0 ${value === 'overdue' && count ? 'text-(--danger)' : value === 'completed' && count ? 'text-(--success)' : 'text-(--accent)'}`}
                  />
                  {label}
                </span>
                <strong className="text-lg leading-none tabular-nums min-[440px]:text-2xl">
                  {count}
                </strong>
              </button>
            ))}
          </div>
          {showWeek && (
            <div className="min-w-0 border-t border-(--card-border) px-2 py-2 xl:border-t-0 xl:border-l">
              <div className="mb-1 flex flex-wrap items-center justify-between gap-x-2 px-1 text-xs font-semibold text-secondary-wh40k">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="size-3.5" aria-hidden />
                  Upcoming deadlines
                </span>
                <span>
                  {days[0]?.label} – {days.at(-1)?.label}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1 min-[440px]:grid-cols-8">
                {days.map((day) => (
                  <button
                    type="button"
                    key={day.date}
                    aria-pressed={view.scope === day.date}
                    aria-current={day.date === today ? 'date' : undefined}
                    onClick={() => toggle(day.date)}
                    className={
                      button +
                      ` flex flex-wrap items-center justify-center gap-x-1 p-0.5 text-xs tabular-nums min-[440px]:flex-col ${day.date === today ? 'border-(--accent)/60 bg-(--hover-bg)' : day.count ? 'bg-(--bg-secondary)' : ''}`
                    }
                  >
                    <span className="text-secondary-wh40k">{day.day}</span>
                    <strong className="text-sm">{day.number}</strong>
                    <span className="sr-only">
                      {day.count}
                      {day.count === 1 ? ' goal due' : ' goals due'} on{' '}
                      {day.label}
                    </span>
                    <span
                      className="flex h-3 w-full items-center justify-center gap-1"
                      aria-hidden
                    >
                      {day.count > 3 ? (
                        <span className="rounded-full bg-(--accent) px-1.5 text-micro leading-3 font-bold text-on-accent-wh40k">
                          {day.count}
                        </span>
                      ) : (
                        Array.from({ length: day.count }, (_, i) => (
                          <span
                            key={i}
                            className="size-1.5 rounded-full bg-(--accent)"
                          />
                        ))
                      )}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </Panel>
      <FilterBar
        inlineSearch
        activeCount={Number(filtered) + Number(view.order !== 'manual')}
        onReset={() => {
          change(allGoals)
          input.current?.focus()
        }}
        search={
          <label className="relative min-w-0 grow basis-36">
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary-wh40k"
            />
            <input
              type="search"
              aria-label="Search goals"
              ref={input}
              value={view.query}
              onChange={(e) => change({ ...view, query: e.target.value })}
              placeholder="Find a goal"
              className="min-h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--input-bg) pr-2 pl-9! text-base text-(--input-text) sm:text-sm"
            />
          </label>
        }
        primaryFilters={
          <select
            aria-label="Sort goals"
            value={view.order}
            onChange={(e) =>
              change({ ...view, order: e.target.value as GoalOrder })
            }
            className="min-h-11 min-w-0 grow basis-32 rounded-lg border border-(--card-border) bg-(--input-bg) px-2 text-base text-(--input-text) max-sm:[--select-arrow-space:1.65rem] max-sm:[background-position:right_4px_center] max-sm:[background-size:16px_16px] sm:max-w-56 sm:text-sm"
          >
            <option value="manual">My order</option>
            <option value="due">Due date</option>
            <option value="progress">Progress</option>
            <option value="name">Name A–Z</option>
          </select>
        }
        resultCount={
          filtered || view.order !== 'manual' ? (
            <>
              {matched} of {goals.length} goals
              {selected ? ' · ' + selected : ''}
              {view.order !== 'manual' ? ' · Saved order unchanged' : ''}
            </>
          ) : null
        }
      />
    </>
  )
}
