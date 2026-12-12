import { partnerWarSnapshotRoute } from '@/app/lib/war/partner-war-snapshot-route'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const GET = partnerWarSnapshotRoute('attempts')
