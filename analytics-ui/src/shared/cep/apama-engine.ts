import { CepStatusObject } from '../model/analytics.model';

/**
 * Whether the engine behind this tenant is a shared multi-tenant Apama. Extensions cannot be
 * deployed on it, so the application only works with a per-tenant engine.
 *
 * The authoritative signal is the isolation of the engine's microservice (`MULTI_TENANT` or
 * `PER_TENANT`, in the application manifest). The same microservice name, for example
 * `apama-ctrl-1c-4g`, is built in both modes, so the name alone cannot tell them apart.
 * `isolation` is `undefined` when the manifest could not be read.
 */
export function isSharedApama(
  isolation: string | undefined,
  status?: CepStatusObject | null
): boolean {
  if (typeof isolation === 'string') {
    return isolation.toUpperCase() === 'MULTI_TENANT';
  }
  // Fallback when the application cannot be read (missing permission): the engines built for
  // shared use are named ...mt, for example apama-ctrl-mt. An unknown name is not shared, so the
  // hint never shows without a reason.
  const name = status?.microservice_name;
  return typeof name === 'string' && /^apama-ctrl-.*mt$/i.test(name);
}
