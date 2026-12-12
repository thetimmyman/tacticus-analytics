// Keep lookup keys and unlabelled player identifiers out of shared media.
export function memberName(value: string | null, id?: string | null) {
  const name = value?.trim()
  return !name ||
    name === id ||
    /[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}/i.test(name)
    ? 'Unknown'
    : name
}
