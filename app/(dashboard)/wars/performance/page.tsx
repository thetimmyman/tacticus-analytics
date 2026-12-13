import {
  redirectToReport,
  type ReportLink
} from '@/app/(dashboard)/wars/_lib/report-redirect'

/** Keep this index out of the dynamic war detail route. */
export default async function Page(props: ReportLink) {
  return redirectToReport('/wars/lineups/attackers', props)
}
