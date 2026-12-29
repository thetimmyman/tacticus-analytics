export const leadTimes = [
  15, 30, 45, 60, 90, 120, 180, 240, 360, 480, 720, 1440
]

export function leadLabel(minutes: number) {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return [hours && hours + ' hr', rest && rest + ' min']
    .filter(Boolean)
    .join(' ')
}

export function validRole(role: string) {
  return !role || /^\d{17,20}$/.test(role)
}
