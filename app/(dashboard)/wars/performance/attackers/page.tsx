import {
  redirectToReport,
  type ReportLink
} from '@/app/(dashboard)/wars/_lib/report-redirect'

export default async function Page(props: ReportLink) {
  return redirectToReport('/wars/lineups/attackers', props)
}
