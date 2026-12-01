import { fakeAsync, flush, TestBed, tick } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { IManagedObject } from '@c8y/client';
import { AlertService, StatusBarService } from '@c8y/ngx-components';
import { ExtensionWizardService } from '../repository/wizard/extension-wizard.service';
import { BehaviorSubject, Subject } from 'rxjs';
import { AnalyticsService } from '../shared';
import { ExtensionGridComponent } from './extension-grid.component';

const mo = (id: string, extra: Record<string, unknown> = {}) =>
  ({ id, ...extra }) as unknown as IManagedObject;
const cepObject = (status: string, safeMode = false) =>
  mo('cep', { c8y_Status: { status, is_safe_mode: safeMode } });

describe('ExtensionGridComponent', () => {
  let component: ExtensionGridComponent;
  let analytics: jasmine.SpyObj<AnalyticsService>;
  let alerts: jasmine.SpyObj<AlertService>;
  let wizard: jasmine.SpyObj<ExtensionWizardService>;
  let cep$: BehaviorSubject<IManagedObject>;
  let cacheReload$: Subject<boolean>;
  let statusBar: jasmine.SpyObj<StatusBarService>;

  async function create(routeData: Record<string, unknown> = { isBackendServiceAvailable: true }) {
    TestBed.configureTestingModule({
      imports: [ExtensionGridComponent],
      providers: [
        { provide: AnalyticsService, useValue: analytics },
        { provide: AlertService, useValue: alerts },
        { provide: ExtensionWizardService, useValue: wizard },
        { provide: StatusBarService, useValue: statusBar },
        { provide: ActivatedRoute, useValue: { snapshot: { data: routeData } } }
      ]
    });
    // Test the component logic only; the template pulls in the whole c8y UI kit.
    TestBed.overrideComponent(ExtensionGridComponent, {
      set: { template: '', templateUrl: undefined, styleUrls: [], imports: [] }
    });
    component = TestBed.createComponent(ExtensionGridComponent).componentInstance;
    await component.ngOnInit();
  }

  /** Subscribes to extensions$ and records every emission. */
  function collect(): (IManagedObject[] | null)[] {
    const values: (IManagedObject[] | null)[] = [];
    component.extensions$.subscribe(v => values.push(v));
    return values;
  }

  beforeEach(() => {
    cep$ = new BehaviorSubject<IManagedObject>(cepObject('UP'));
    cacheReload$ = new Subject<boolean>();
    analytics = jasmine.createSpyObj<AnalyticsService>('AnalyticsService', [
      'getCepOperationObjectStream$',
      'getCacheReloadRequests$',
      'clearAllCaches',
      'getEnrichedExtensions',
      'getCepStatus',
      'isSharedApamaEngine',
      'restartCepEngine',
      'isExpectedTransientError',
      'uploadExtension'
    ]);
    analytics.getCepOperationObjectStream$.and.returnValue(cep$);
    analytics.getCacheReloadRequests$.and.returnValue(cacheReload$);
    analytics.getEnrichedExtensions.and.resolveTo([mo('1'), mo('2')]);
    analytics.getCepStatus.and.resolveTo({} as never);
    analytics.isSharedApamaEngine.and.resolveTo(false);
    analytics.isExpectedTransientError.and.returnValue(false);
    statusBar = jasmine.createSpyObj<StatusBarService>('StatusBarService', ['add', 'remove']);
    alerts = jasmine.createSpyObj<AlertService>('AlertService', ['add']);
    wizard = jasmine.createSpyObj<ExtensionWizardService>('ExtensionWizardService', ['open']);
    spyOn(console, 'error');
    spyOn(console, 'warn');
  });

  it('reads backend availability from the route data', async () => {
    await create({ isBackendServiceAvailable: Promise.resolve(false) });
    expect(component.isBackendServiceAvailable).toBeFalse();
  });

  describe('engine status streams', () => {
    it('lower-cases the reported status', async () => {
      await create();
      let status: string | undefined;
      component.cepStatus$.subscribe(s => (status = s));
      expect(status).toBe('up');
    });

    it('falls back to "down" when no status is reported', async () => {
      cep$.next(mo('cep'));
      await create();
      let status: string | undefined;
      component.cepStatus$.subscribe(s => (status = s));
      expect(status).toBe('down');
    });

    it('exposes safe mode, defaulting to false', async () => {
      await create();
      const modes: boolean[] = [];
      component.isSafeMode$.subscribe(m => modes.push(m));
      cep$.next(cepObject('UP', true));
      cep$.next(cepObject('UP', true)); // unchanged -> distinct
      expect(modes).toEqual([false, true]);
    });
  });

  describe('extensions$', () => {
    it('emits null while the engine is down and never loads extensions', fakeAsync(async () => {
      cep$.next(cepObject('DOWN'));
      await create();
      const values = collect();
      tick(100);
      expect(values).toEqual([null]);
      expect(analytics.getEnrichedExtensions).not.toHaveBeenCalled();
    }));

    it('emits a loading state (null) and then the extensions once the engine is up', fakeAsync(async () => {
      await create();
      const values = collect();
      tick(100);
      flush();
      expect(values).toEqual([null, [mo('1'), mo('2')]]);
    }));

    it('does not blame an extension that was last updated long ago', fakeAsync(async () => {
      cep$.next(cepObject('UP', true));
      analytics.getEnrichedExtensions.and.resolveTo([
        {
          ...mo('1'),
          lastUpdated: new Date(Date.now() - 30 * 86400000).toISOString()
        } as IManagedObject
      ]);
      await create();
      const values = collect();
      tick(100);
      flush();
      const last = values[values.length - 1] as IManagedObject[];
      expect(last[0]['suspectedCause']).toBe(false);
    }));

    it('detects safe mode from the engine status when the operation object lacks the flag', async () => {
      analytics.getCepStatus.and.resolveTo({ is_safe_mode: true } as never);
      await create();
      const modes: boolean[] = [];
      component.isSafeMode$.subscribe(m => modes.push(m));
      await Promise.resolve();
      await Promise.resolve();
      expect(modes).toEqual([false, true]);
    });

    it('shows a warning status bar for a shared multi-tenant Apama', async () => {
      analytics.isSharedApamaEngine.and.resolveTo(true);
      await create();
      await Promise.resolve();
      await Promise.resolve();
      expect(statusBar.add).toHaveBeenCalledWith(
        jasmine.objectContaining({ id: 'analytics-management-shared-apama', theme: 'warning' })
      );
    });

    it('does not show the status bar for a per-tenant Apama', async () => {
      analytics.isSharedApamaEngine.and.resolveTo(false);
      await create();
      await Promise.resolve();
      await Promise.resolve();
      expect(statusBar.add).not.toHaveBeenCalled();
    });

    it('uses the shell status bar when the shell provides it', async () => {
      await create();
      expect(component.useStatusBar).toBeTrue();
    });

    it('removes the status bar when the page is left', async () => {
      await create();
      component.ngOnDestroy();
      expect(statusBar.remove).toHaveBeenCalled();
    });

    it('marks every extension as not loaded while the engine is in safe mode', fakeAsync(async () => {
      cep$.next(cepObject('UP', true));
      analytics.getEnrichedExtensions.and.resolveTo([
        { ...mo('1'), loaded: true, blocksCount: 3 } as IManagedObject
      ]);
      await create();
      const values = collect();
      tick(100);
      flush();
      const last = values[values.length - 1] as IManagedObject[];
      expect(last[0]['loaded']).toBe(false);
      expect(last[0]['blocksCount']).toBe(0);
    }));

    it('flags the most recently updated extension as the suspected cause in safe mode', fakeAsync(async () => {
      cep$.next(cepObject('UP', true));
      analytics.getEnrichedExtensions.and.resolveTo([
        {
          ...mo('1'),
          lastUpdated: new Date(Date.now() - 30 * 86400000).toISOString()
        } as IManagedObject,
        { ...mo('2'), lastUpdated: new Date(Date.now() - 3600000).toISOString() } as IManagedObject
      ]);
      await create();
      const values = collect();
      tick(100);
      flush();
      const last = values[values.length - 1] as IManagedObject[];
      expect(last.map(e => e['suspectedCause'])).toEqual([false, true]);
    }));

    it('keeps a genuinely empty list distinct from "not yet known"', fakeAsync(async () => {
      analytics.getEnrichedExtensions.and.resolveTo([]);
      await create();
      const values = collect();
      tick(100);
      flush();
      expect(values).toEqual([null, []]);
    }));

    it('reloads when the engine comes back up', fakeAsync(async () => {
      cep$.next(cepObject('DOWN'));
      await create();
      const values = collect();
      tick(100);
      cep$.next(cepObject('UP'));
      tick(100);
      flush();
      expect(values[values.length - 1]?.length).toBe(2);
    }));

    it('retries transient failures with a growing backoff, then succeeds quietly', fakeAsync(async () => {
      analytics.isExpectedTransientError.and.returnValue(true);
      let calls = 0;
      analytics.getEnrichedExtensions.and.callFake(() =>
        ++calls < 3 ? Promise.reject(new Error('502')) : Promise.resolve([mo('1')])
      );
      await create();
      const values = collect();
      tick(100);
      flush();
      tick(1500); // 1st retry delay
      tick(3000); // 2nd retry delay
      flush();

      expect(analytics.getEnrichedExtensions).toHaveBeenCalledTimes(3);
      expect(values[values.length - 1]).toEqual([mo('1')]);
      expect(alerts.add).not.toHaveBeenCalled();
    }));

    it('stays quiet (no alert) when transient failures outlast all retries', fakeAsync(async () => {
      analytics.isExpectedTransientError.and.returnValue(true);
      analytics.getEnrichedExtensions.and.callFake(() => Promise.reject(new Error('502')));
      await create();
      const values = collect();
      tick(100);
      flush();
      tick(60000);

      expect(analytics.getEnrichedExtensions).toHaveBeenCalledTimes(7); // 1 + 6 retries
      expect(values[values.length - 1]).toEqual([]);
      expect(alerts.add).not.toHaveBeenCalled();
    }));

    it('alerts once and emits an empty list for non-transient failures, without retrying', fakeAsync(async () => {
      analytics.getEnrichedExtensions.and.callFake(() => Promise.reject(new Error('boom')));
      await create();
      const values = collect();
      tick(100);
      flush();

      expect(analytics.getEnrichedExtensions).toHaveBeenCalledTimes(1);
      expect(alerts.add).toHaveBeenCalledOnceWith(jasmine.objectContaining({ type: 'warning' }));
      expect(values[values.length - 1]).toEqual([]);
    }));

    it('clears the caches when a cache-clearing reload is requested', fakeAsync(async () => {
      await create();
      collect();
      tick(100);
      analytics.clearAllCaches.calls.reset();

      cacheReload$.next(true);
      tick(100);
      flush();
      expect(analytics.clearAllCaches).toHaveBeenCalledTimes(1);

      cacheReload$.next(false);
      tick(100);
      flush();
      expect(analytics.clearAllCaches).toHaveBeenCalledTimes(1);
    }));

    it('debounces bursts of reload requests into one load', fakeAsync(async () => {
      await create();
      collect();
      tick(100);
      flush();
      analytics.getEnrichedExtensions.calls.reset();

      cacheReload$.next(false);
      cacheReload$.next(false);
      cacheReload$.next(false);
      tick(100);
      flush();
      expect(analytics.getEnrichedExtensions).toHaveBeenCalledTimes(1);
    }));
  });

  describe('actions', () => {
    beforeEach(async () => create());

    it('reload() clears caches immediately and triggers a (debounced) reload', fakeAsync(() => {
      collect();
      tick(100);
      flush();
      analytics.clearAllCaches.calls.reset();
      analytics.getEnrichedExtensions.calls.reset();

      component.reload();
      expect(analytics.clearAllCaches).toHaveBeenCalledTimes(1);
      tick(100);
      flush();
      expect(analytics.getEnrichedExtensions).toHaveBeenCalledTimes(1);
    }));

    it('restartCep() delegates to the service', async () => {
      analytics.restartCepEngine.and.resolveTo();
      await component.restartCep();
      expect(analytics.restartCepEngine).toHaveBeenCalled();
    });

    it('restartCep() swallows errors to avoid unhandled rejections', async () => {
      analytics.restartCepEngine.and.rejectWith(new Error('fail'));
      await expectAsync(component.restartCep()).toBeResolved();
      expect(console.error).toHaveBeenCalled();
    });

    it('addExtension() opens the wizard and reloads only when an extension was added', () => {
      const closed = new Subject<boolean>();
      wizard.open.and.returnValue(closed);
      const reload = spyOn(component, 'reload');

      component.addExtension();
      closed.next(false);
      expect(reload).not.toHaveBeenCalled();
      closed.next(true);
      expect(reload).toHaveBeenCalledTimes(1);
    });

    it('trackByExtension() uses the managed object id', () => {
      expect(component.trackByExtension(0, mo('abc'))).toBe('abc');
    });

    it('links to the microservices page of the administration app', () => {
      expect(component.getCepMicroserviceUrl()).toContain('/ecosystem/microservice/microservices');
    });

    it('stops its streams on destroy', fakeAsync(() => {
      const values = collect();
      tick(100);
      flush();
      component.ngOnDestroy();
      const before = values.length;
      cep$.next(cepObject('DOWN'));
      tick(100);
      expect(values.length).toBe(before);
    }));
  });
});
