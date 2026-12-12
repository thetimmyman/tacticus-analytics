'use client'

import { useRef, useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@tacticus/ui-kit'
import {
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  Palette,
  Rocket,
  Shield,
  UserCheck,
  Users,
  X
} from 'lucide-react'

import { createComponentLogger } from '@/app/lib/logging/client'
const logger = createComponentLogger('clusters.create.ClusterCreationWizard')
import { extractErrorMessage } from '@/app/lib/utils/error-message'
import { ConfirmDialog } from '@/app/components/ui/ConfirmDialog'
import { InlineAlert } from '@/app/components/ui/InlineAlert'

import { useFoundingGuildDraft } from './_lib/use-founding-guild-draft'
import { newCluster, creationRequest, stepErrors } from './_lib/creation-draft'
import type { ClusterData, ClusterSetupMethod } from './_lib/cluster-types'
import { StepBasicInfo } from './_components/StepBasicInfo'
import { StepBranding } from './_components/StepBranding'
import { StepDiscord } from './_components/StepDiscord'
import { StepSettings } from './_components/StepSettings'
import { StepSetupMethod } from './_components/StepSetupMethod'
import { StepReview } from './_components/StepReview'

const STEPS = [
  { id: 1, title: 'Basic Information', icon: Shield },
  { id: 2, title: 'Branding (Optional)', icon: Palette, optional: true },
  { id: 3, title: 'Discord (Optional)', icon: MessageSquare, optional: true },
  { id: 4, title: 'Cluster Settings', icon: Users },
  { id: 5, title: 'Guild Setup Method', icon: UserCheck },
  { id: 6, title: 'Review & Create', icon: Rocket }
]

interface ClusterCreationResponse {
  cluster: Record<string, unknown>
  inviteCode?: string
  setupMethod: ClusterSetupMethod
  warnings?: string[]
  success?: boolean
  error?: string
}

type ClusterCreationSummary = ClusterCreationResponse['cluster'] & {
  inviteCode?: string
  setupMethod: ClusterSetupMethod
}

interface ClusterCreationWizardProps {
  onClusterCreated?: (cluster: ClusterCreationSummary) => void
  onCancel?: () => void
  onBusyChange?: (busy: boolean) => void
}

export default function ClusterCreationWizard({
  onClusterCreated,
  onCancel,
  onBusyChange
}: ClusterCreationWizardProps) {
  const router = useRouter()
  const [currentStep, setCurrentStep] = useState(1)
  const [skipBranding, setSkipBranding] = useState(false)
  const [skipDiscord, setSkipDiscord] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  // Never auto-dismiss success: for invite-code setups the dialog first shows the code.
  const [successInfo, setSuccessInfo] = useState<{
    message: string
    warnings: string[]
    proceed: () => void
  } | null>(null)
  const [successDialogOpen, setSuccessDialogOpen] = useState(false)
  const [successProceedStarted, setSuccessProceedStarted] = useState(false)
  const successProceedStartedRef = useRef(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const [clusterData, setClusterData] = useState<ClusterData>(newCluster)
  const guild = useFoundingGuildDraft(clusterData, setClusterData)
  const selected = creationRequest(clusterData, skipBranding, skipDiscord)
  const view = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const previous = useRef(currentStep)
  const step = STEPS[currentStep - 1]!
  const Icon = step.icon
  const Heading = onCancel ? 'h3' : 'h2'
  useEffect(() => {
    if (previous.current === currentStep) return
    previous.current = currentStep
    heading.current?.focus()
    heading.current?.scrollIntoView?.({ block: 'start' })
  }, [currentStep])

  const handleNext = () => {
    if (loading || successInfo) return
    const issues = stepErrors(selected, currentStep, guild.pending)
    setErrors(issues)
    if (Object.keys(issues).length) {
      requestAnimationFrame(() =>
        view.current
          ?.querySelector<HTMLElement>('[aria-invalid="true"]')
          ?.focus()
      )
      return
    }
    setSubmitError(null)
    if (currentStep < STEPS.length) setCurrentStep(currentStep + 1)
  }
  const handleBack = () => {
    if (loading || successInfo) return
    setErrors({})
    setSubmitError(null)
    if (currentStep > 1) setCurrentStep(currentStep - 1)
    else if (onCancel) onCancel()
    else router.push('/guild-settings')
  }

  const handleCreate = async () => {
    if (loading || successInfo || currentStep !== STEPS.length) return
    setLoading(true)
    onBusyChange?.(true)
    setSubmitError(null)
    try {
      const clusterPayload = selected
      const response = await fetch('/api/clusters/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(clusterPayload)
      })

      const result: ClusterCreationResponse = await response.json()

      if (!response.ok || result.success === false || !result.cluster) {
        throw new Error(extractErrorMessage(result, 'Failed to create cluster'))
      }

      const setupMethod = result.setupMethod ?? clusterData.setupMethod

      logger.info(
        {
          clusterCode: clusterData.clusterCode,
          setupMethod,
          hasInviteCode: Boolean(result.inviteCode)
        },
        'Cluster created successfully'
      )

      const warnings = Array.isArray(result.warnings)
        ? result.warnings.filter(
            (warning): warning is string => typeof warning === 'string'
          )
        : []
      const successMessage =
        setupMethod === 'invite_code'
          ? 'Cluster ' +
            clusterData.clusterCode +
            ' created! ' +
            (result.inviteCode
              ? 'Invite code: ' + result.inviteCode
              : 'No invite code returned.')
          : warnings.length
            ? 'Cluster ' +
              clusterData.clusterCode +
              ' created. Review the following before continuing.'
            : 'Cluster ' +
              clusterData.clusterCode +
              ' created with ' +
              selected.foundingGuilds.length +
              ' founding guild' +
              (selected.foundingGuilds.length === 1 ? '' : 's') +
              '!'
      successProceedStartedRef.current = false
      setSuccessProceedStarted(false)
      setSuccessInfo({
        message: successMessage,
        warnings,
        proceed: () => {
          if (onClusterCreated) {
            const clusterSummary: ClusterCreationSummary = {
              ...(result.cluster ?? {}),
              inviteCode: result.inviteCode,
              setupMethod
            }
            onClusterCreated(clusterSummary)
          } else {
            router.push(`/leaderboards?cluster=${clusterData.clusterCode}`)
          }
        }
      })
      setSuccessDialogOpen(true)
    } catch (error: unknown) {
      logger.error({ err: error }, 'Error creating cluster:')
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error'
      setSubmitError(errorMessage)
      onBusyChange?.(false)
    } finally {
      setLoading(false)
    }
  }

  const handleSuccessProceed = () => {
    if (!successInfo || successProceedStartedRef.current) return

    successProceedStartedRef.current = true
    setSuccessProceedStarted(true)
    setSuccessDialogOpen(false)
    onBusyChange?.(false)
    successInfo.proceed()
  }

  const renderStepContent = () => {
    switch (currentStep) {
      case 1:
        return (
          <StepBasicInfo
            data={clusterData}
            setData={setClusterData}
            errors={errors}
          />
        )
      case 2:
        return (
          <StepBranding
            errors={errors}
            data={clusterData}
            setData={setClusterData}
            skipBranding={skipBranding}
            setSkipBranding={setSkipBranding}
          />
        )
      case 3:
        return (
          <StepDiscord
            data={clusterData}
            setData={setClusterData}
            errors={errors}
            skipDiscord={skipDiscord}
            setSkipDiscord={setSkipDiscord}
          />
        )
      case 4:
        return (
          <StepSettings
            data={clusterData}
            setData={setClusterData}
            errors={errors}
          />
        )
      case 5:
        return (
          <StepSetupMethod
            data={clusterData}
            setData={setClusterData}
            errors={errors}
            guild={guild}
          />
        )
      case 6:
        return <StepReview data={selected} />
      default:
        return null
    }
  }

  const resultCopy = successInfo && (
    <span className="block wrap-anywhere">
      <span className="block whitespace-pre-line select-text">
        {successInfo.message}
      </span>
      {[...new Set(successInfo.warnings)].map((warning) => (
        <span
          key={warning}
          className="mt-2 block border-l-2 border-(--warning) pl-2"
        >
          {warning}
        </span>
      ))}
    </span>
  )
  return (
    <div
      ref={view}
      className="min-w-0 space-y-(--kit-pad) text-sm text-primary-wh40k"
    >
      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-1">
          <Heading
            ref={heading}
            tabIndex={-1}
            className="flex scroll-mt-20 items-center gap-2 text-base font-semibold focus:outline-none"
          >
            <Icon aria-hidden="true" className="size-4 shrink-0" />
            {step.title}
          </Heading>
          <span className="text-xs font-medium tabular-nums text-secondary-wh40k">
            Step {currentStep} of {STEPS.length}
          </span>
        </div>
        <ol aria-label="Cluster setup" className="grid grid-cols-6 gap-1">
          {STEPS.map((item, index) => {
            const skipped =
              item.id < currentStep &&
              ((item.id === 2 && skipBranding) ||
                (item.id === 3 && skipDiscord))
            return (
              <li
                key={item.id}
                aria-current={item.id === currentStep ? 'step' : undefined}
              >
                <div
                  className={
                    'h-1.5 rounded-full ' +
                    (skipped
                      ? 'border border-dashed border-current text-secondary-wh40k'
                      : item.id <= currentStep
                        ? 'bg-accent-wh40k'
                        : 'bg-(--card-border)')
                  }
                />
                <span className="sr-only">
                  {item.title}
                  {skipped ? ', skipped' : ''}
                </span>
                <span
                  aria-hidden="true"
                  className={
                    'mt-1 hidden text-xs md:block ' +
                    (item.id === currentStep
                      ? 'font-semibold text-primary-wh40k'
                      : 'text-secondary-wh40k')
                  }
                >
                  {
                    [
                      'Identity',
                      'Branding',
                      'Discord',
                      'Limits',
                      'Membership',
                      'Review'
                    ][index]
                  }
                </span>
              </li>
            )
          })}
        </ol>
      </div>
      <div className="min-w-0">{renderStepContent()}</div>
      {submitError && (
        <InlineAlert tone="danger" title="Couldn’t create cluster" role="alert">
          {submitError}
        </InlineAlert>
      )}
      {successInfo && (
        <InlineAlert
          tone={successInfo.warnings.length ? 'warning' : 'success'}
          title="Cluster created"
          action={
            !successDialogOpen ? (
              <Button
                type="button"
                className="min-h-11"
                onClick={handleSuccessProceed}
                disabled={successProceedStarted}
              >
                {successProceedStarted ? 'Continuing…' : 'Continue'}
              </Button>
            ) : undefined
          }
        >
          {resultCopy}
        </InlineAlert>
      )}
      <div className="flex items-center justify-between gap-2 border-t border-(--card-border) pt-(--kit-gap)">
        <Button
          type="button"
          onClick={handleBack}
          disabled={loading || !!successInfo}
          size="sm"
          className="min-h-11 gap-1 text-sm"
          variant="outline"
        >
          {currentStep === 1 && onCancel ? (
            <>
              <X aria-hidden="true" className="size-4" />
              Cancel
            </>
          ) : (
            <>
              <ChevronLeft aria-hidden="true" className="size-4" />
              Back
            </>
          )}
        </Button>
        {currentStep < STEPS.length ? (
          <Button
            type="button"
            onClick={handleNext}
            size="sm"
            className="min-h-11 min-w-24 gap-1 text-sm"
          >
            Next
            <ChevronRight aria-hidden="true" className="size-4" />
          </Button>
        ) : (
          <Button
            type="button"
            size="sm"
            className="min-h-11 gap-1 text-sm"
            onClick={handleCreate}
            disabled={loading || !!successInfo}
          >
            {loading
              ? 'Creating…'
              : successInfo
                ? 'Cluster created'
                : 'Create cluster'}
            <Rocket aria-hidden="true" className="hidden size-4 sm:inline" />
          </Button>
        )}
      </div>
      <ConfirmDialog
        open={successInfo !== null && successDialogOpen}
        title="Cluster created"
        description={resultCopy}
        confirmLabel="Continue"
        cancelLabel="Stay here"
        onCancel={() => {
          setSuccessDialogOpen(false)
          onBusyChange?.(false)
        }}
        onConfirm={handleSuccessProceed}
      />
    </div>
  )
}
