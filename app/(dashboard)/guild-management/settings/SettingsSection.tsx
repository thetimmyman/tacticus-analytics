'use client'

import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Panel } from '@tacticus/ui-kit'

type SectionTone = 'default' | 'accent' | 'warning' | 'success' | 'danger'

interface SettingsSectionProps {
  id?: string
  title: string
  description?: string
  icon: LucideIcon
  tone?: SectionTone
  children: ReactNode
  headerActions?: ReactNode
  className?: string
}

export function SettingsSection({
  id,
  title,
  description,
  icon: Icon,
  tone = 'default',
  children,
  headerActions,
  className
}: SettingsSectionProps) {
  return (
    <Panel
      id={id}
      title={
        <span className="flex items-center gap-2 text-base sm:text-lg">
          <Icon
            aria-hidden="true"
            className={
              'size-5 shrink-0 ' +
              (tone === 'danger'
                ? 'text-(--danger)'
                : tone === 'warning'
                  ? 'text-(--warning)'
                  : 'text-(--primary)')
            }
          />
          {title}
        </span>
      }
      headingLevel={2}
      meta={
        description && (
          <span className="block max-w-prose text-sm font-normal text-secondary-wh40k">
            {description}
          </span>
        )
      }
      actions={headerActions}
      className={className}
    >
      <div className="min-w-0 space-y-(--kit-gap) text-sm text-primary-wh40k">
        {children}
      </div>
    </Panel>
  )
}
