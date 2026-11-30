/**
 * Operator-facing text for the admin deployments page and API.
 *
 * Releases and rollbacks are run by the operator release process outside the
 * app, so this text must not name hosts, clusters, namespaces, workloads or
 * private scripts.
 */
export const DEPLOYMENT_RUNBOOK_GUIDANCE =
  'Releases and rollbacks run through the operator release runbook using immutable image tags. The app does not deploy itself.'

export const DEPLOYMENT_ACTIONS_DISABLED_MESSAGE =
  'Admin deployment actions are disabled. Use the operator release runbook, and check every app and worker service after a rollback.'
