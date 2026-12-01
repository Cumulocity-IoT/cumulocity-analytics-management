import { isSharedApama } from './apama-engine';

describe('isSharedApama', () => {
  it('detects the shared multi-tenant engines', () => {
    expect(isSharedApama({ microservice_name: 'apama-ctrl-mt' })).toBeTrue();
    expect(isSharedApama({ microservice_name: 'apama-ctrl-smartrulesmt' })).toBeTrue();
  });

  it('treats per-tenant engines as not shared', () => {
    for (const name of [
      'apama-ctrl-250mc-1g',
      'apama-ctrl-1c-4g',
      'apama-ctrl-2c-8g',
      'apama-ctrl-4c-16g',
      'apama-ctrl-starter',
      'apama-ctrl-smartrules'
    ]) {
      expect(isSharedApama({ microservice_name: name })).withContext(name).toBeFalse();
    }
  });

  it('does not show the hint when the name is unknown', () => {
    expect(isSharedApama(undefined)).toBeFalse();
    expect(isSharedApama(null)).toBeFalse();
    expect(isSharedApama({})).toBeFalse();
  });
});
