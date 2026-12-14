import { TACTICUS_API } from '@tacticus/app-core/app-config'
import { Panel } from '@tacticus/ui-kit'
import { ReweaveLink } from '../ReweaveLink'
import type { ComponentProps } from 'react'

export function EditProfileApiKeySection(
  props: ComponentProps<typeof ReweaveLink>
) {
  return (
    <Panel title="Tacticus API key" headingLevel={2}>
      <ReweaveLink {...props} />
      <details className="mt-2 border-t border-(--card-border)">
        <summary className="min-h-11 cursor-pointer content-center rounded-md py-2 font-medium">
          Where to get a key
        </summary>
        <p className="text-sm text-secondary-wh40k">
          Create a key with Player read access for your roster. Paste the key
          here to connect.
        </p>
        <a
          href={TACTICUS_API.ORIGIN}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center text-(--accent) underline underline-offset-4"
        >
          Open the Tacticus API site
        </a>
      </details>
    </Panel>
  )
}
