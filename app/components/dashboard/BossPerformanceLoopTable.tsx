'use client'

import React from 'react'
import type { Dispatch, SetStateAction } from 'react'
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  TrendingUp as TrendingUpAlt
} from 'lucide-react'
import { formatDamage, formatNumber } from '@tacticus/app-core/formatters'
import { getTrendIcon } from './boss-performance-trend-visuals'
import type { LoopMetric } from './target-laps'
export function BossPerformanceLoopTable({
  loopMetrics,
  expandedLoopIndex,
  setExpandedLoopIndex
}: {
  loopMetrics: LoopMetric[]
  expandedLoopIndex: number | null
  setExpandedLoopIndex: Dispatch<SetStateAction<number | null>>
}) {
  return (
    <div
      role="region"
      tabIndex={0}
      aria-label="Lap results by priority"
      className="mb-4 overflow-x-auto animate-in fade-in slide-in-from-top-2 duration-300"
    >
      <table className="w-full text-sm text-left border-collapse tabular-nums">
        <thead className="text-xs text-secondary-wh40k uppercase bg-card/50">
          <tr>
            <th
              scope="col"
              className="sticky left-0 bg-(--dropdown-bg-solid) px-3 py-2 rounded-tl-lg"
            >
              Lap
            </th>
            <th scope="col" className="px-3 py-2 text-center">
              Needs attention
            </th>
            <th scope="col" className="px-3 py-2 text-center">
              Performing well
            </th>
            <th scope="col" className="px-3 py-2 text-right">
              Avg. tokens
            </th>
            <th scope="col" className="px-3 py-2 text-right rounded-tr-lg">
              Damage / token
            </th>
          </tr>
        </thead>
        <tbody>
          {loopMetrics.map((loop) => (
            <React.Fragment key={`loop-metric-${loop.loopIndex}`}>
              <tr
                className="border-b border-card-border/30 hover:bg-(--card-hover) transition-colors cursor-pointer group/row"
                onClick={() =>
                  setExpandedLoopIndex(
                    expandedLoopIndex === loop.loopIndex ? null : loop.loopIndex
                  )
                }
              >
                <th
                  scope="row"
                  className="sticky left-0 bg-(--dropdown-bg-solid) font-medium"
                >
                  <button
                    type="button"
                    aria-expanded={expandedLoopIndex === loop.loopIndex}
                    className="flex min-h-11 items-center gap-1 whitespace-nowrap px-3 text-primary-wh40k"
                  >
                    {expandedLoopIndex === loop.loopIndex ? (
                      <ChevronUp className="h-3 w-3" />
                    ) : (
                      <ChevronDown className="h-3 w-3 text-secondary-wh40k group-hover/row:text-primary-wh40k" />
                    )}
                    Lap {loop.lap}
                  </button>
                </th>
                <td className="px-3 py-2 text-center">
                  <div className="flex items-center justify-center gap-1">
                    <span
                      className={
                        loop.problemCount > 0
                          ? 'text-primary-wh40k font-bold'
                          : 'text-secondary-wh40k'
                      }
                    >
                      {loop.problemCount}
                    </span>
                    {getTrendIcon(loop.trends.problemCount, true)}
                  </div>
                </td>
                <td className="px-3 py-2 text-center">
                  <div className="flex items-center justify-center gap-1">
                    <span className="text-primary-wh40k font-bold">
                      {loop.performingWellCount}
                    </span>
                    {getTrendIcon(loop.trends.performingWellCount)}
                  </div>
                </td>
                <td className="px-3 py-2 text-right">
                  <div className="flex items-center justify-end gap-1">
                    <span className="text-primary-wh40k font-mono">
                      {formatNumber(loop.avgTokensPerBoss, 1)}
                    </span>
                    {getTrendIcon(loop.trends.avgTokensPerBoss, true)}
                  </div>
                </td>
                <td className="px-3 py-2 text-right">
                  <div className="flex items-center justify-end gap-1">
                    <span className="text-primary-wh40k font-mono">
                      {formatDamage(loop.damagePerToken)}
                    </span>
                    {getTrendIcon(loop.trends.damagePerToken)}
                  </div>
                </td>
              </tr>
              {expandedLoopIndex === loop.loopIndex && (
                <tr className="bg-card/20">
                  <td
                    colSpan={5}
                    className="p-3 border-b border-card-border/30"
                  >
                    <p className="text-xs text-secondary-wh40k mb-2">
                      Average hit as a share of each target’s best hit
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Problems List */}
                      <div>
                        <h4 className="text-xs font-semibold text-primary-wh40k mb-2 flex items-center gap-1">
                          <AlertTriangle className="h-3 w-3" /> Needs attention
                        </h4>
                        {loop.problemBossesList.length > 0 ? (
                          <ul className="space-y-1">
                            {loop.problemBossesList.map((boss) => (
                              <li
                                key={boss.name}
                                className="flex justify-between text-xs text-secondary-wh40k"
                              >
                                <span>{boss.name}</span>
                                <span className="text-primary-wh40k font-mono">
                                  {Number(boss.efficiency.toFixed(1))}%
                                </span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <div className="text-xs text-secondary-wh40k italic">
                            None
                          </div>
                        )}
                      </div>

                      {/* Performing well List */}
                      <div>
                        <h4 className="text-xs font-semibold text-primary-wh40k mb-2 flex items-center gap-1">
                          <TrendingUpAlt className="h-3 w-3" /> Performing well
                        </h4>
                        {loop.performingWellList.length > 0 ? (
                          <ul className="space-y-1">
                            {loop.performingWellList.map((boss) => (
                              <li
                                key={boss.name}
                                className="flex justify-between text-xs text-secondary-wh40k"
                              >
                                <span>{boss.name}</span>
                                <span className="text-primary-wh40k font-mono">
                                  {Number(boss.efficiency.toFixed(1))}%
                                </span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <div className="text-xs text-secondary-wh40k italic">
                            None
                          </div>
                        )}
                      </div>
                    </div>
                  </td>
                </tr>
              )}
            </React.Fragment>
          ))}
        </tbody>
      </table>
    </div>
  )
}
