import { isSharedApama } from './apama-engine';

describe('isSharedApama', () => {
  it('goes by the isolation of the microservice', () => {
    expect(isSharedApama('MULTI_TENANT')).toBeTrue();
    expect(isSharedApama('multi_tenant')).toBeTrue();
    expect(isSharedApama('PER_TENANT')).toBeFalse();
  });

  it('prefers the isolation over the name', () => {
    expect(isSharedApama('MULTI_TENANT', { microservice_name: 'apama-ctrl-1c-4g' })).toBeTrue();
    expect(isSharedApama('PER_TENANT', { microservice_name: 'apama-ctrl-mt' })).toBeFalse();
  });

  it('falls back to the name when the isolation is unknown', () => {
    expect(isSharedApama(undefined, { microservice_name: 'apama-ctrl-mt' })).toBeTrue();
    expect(isSharedApama(undefined, { microservice_name: 'apama-ctrl-smartrulesmt' })).toBeTrue();
    expect(isSharedApama(undefined, { microservice_name: 'apama-ctrl-1c-4g' })).toBeFalse();
  });

  it('does not show the hint when nothing is known', () => {
    expect(isSharedApama(undefined)).toBeFalse();
    expect(isSharedApama(undefined, null)).toBeFalse();
    expect(isSharedApama(undefined, {})).toBeFalse();
  });
});
