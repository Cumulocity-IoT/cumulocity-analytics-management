import { CepStatusObject } from '../model/analytics.model';

/**
 * Whether the engine behind this tenant is a shared multi-tenant Apama, for example
 * `apama-ctrl-mt` or `apama-ctrl-smartrulesmt`. Extensions cannot be deployed on it, so the
 * application can only be used with a per-tenant engine such as `apama-ctrl-1c-4g`.
 *
 * It goes by the microservice name that `apamaCtrlStatus` reports: the multi-tenant
 * variants end in `mt`. An unknown or missing name counts as per-tenant, so the hint never
 * shows without a reason.
 */
export function isSharedApama(status: CepStatusObject | null | undefined): boolean {
  const name = status?.microservice_name;
  return typeof name === 'string' && /^apama-ctrl-.*mt$/i.test(name);
}
