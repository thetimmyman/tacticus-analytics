'use client'
import AttackReport from '../../_components/AttackReport'
export default function FailedAttemptsClient({ warId }: { warId: string }) {
  return <AttackReport key={warId} warId={warId} kind="failed" />
}
