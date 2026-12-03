import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AnalyticsService } from './analytics.service';
import { AnalyticsTabFactory } from './analytics-tab.factory';

describe('AnalyticsTabFactory', () => {
  let shared: () => Promise<boolean>;
  const tabsFor = (url: string) =>
    firstValueFrom(
      new AnalyticsTabFactory(
        { url } as Router,
        { isSharedApamaEngine: () => shared() } as AnalyticsService
      ).get()
    );

  beforeEach(() => {
    shared = () => Promise.resolve(false);
  });

  it('offers no tabs on a shared multi-tenant Apama', async () => {
    shared = () => Promise.resolve(true);
    expect(await tabsFor('/c8y-pkg-analytics-extension/manage')).toEqual([]);
  });

  it('keeps the tabs when the engine cannot be asked', async () => {
    shared = () => Promise.reject(new Error('engine down'));
    expect((await tabsFor('/c8y-pkg-analytics-extension/manage')).length).toBe(3);
  });

  it('offers no tabs outside the analytics extension pages', async () => {
    expect(await tabsFor('/apps/administration/#/devices')).toEqual([]);
  });

  it('offers the three tabs in display order on every analytics extension page', async () => {
    for (const url of [
      '/c8y-pkg-analytics-extension/manage',
      '/x/c8y-pkg-analytics-extension/repository'
    ]) {
      const tabs = await tabsFor(url);
      expect(tabs.map(t => t.path)).toEqual([
        'c8y-pkg-analytics-extension/manage',
        'c8y-pkg-analytics-extension/repository',
        'c8y-pkg-analytics-extension/installed-blocks'
      ]);
    }
  });

  it('names the tabs after the page names and routes (single source: analytics.constants.ts)', async () => {
    const tabs = await tabsFor('/c8y-pkg-analytics-extension/manage');
    expect(tabs.map(t => t.label)).toEqual(['Extensions', 'Block library', 'Installed blocks']);
    expect(tabs[2].path).toBe('c8y-pkg-analytics-extension/installed-blocks');
  });

  it('orders tabs by descending priority and lays them out horizontally', async () => {
    const tabs = await tabsFor('/c8y-pkg-analytics-extension/manage');
    const priorities = tabs.map(t => t.priority!);
    expect(priorities).toEqual([...priorities].sort((a, b) => b - a));
    expect(new Set(priorities).size).toBe(tabs.length);
    expect(tabs.every(t => t.orientation === 'horizontal')).toBeTrue();
  });
});
