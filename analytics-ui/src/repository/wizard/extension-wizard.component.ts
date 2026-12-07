import { NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { IManagedObject } from '@c8y/client';
import { AlertService, BottomDrawerRef, CoreModule } from '@c8y/ngx-components';
import { gettext } from '@c8y/ngx-components/gettext';
import { firstValueFrom } from 'rxjs';
import {
  AnalyticsService,
  ExtensionAddComponent,
  GitHubRelease,
  GitHubReleaseAsset,
  GitHubReleaseService,
  Repository,
  RepositoryItem,
  RepositoryService,
  UploadMode,
  canPickFromDownloads,
  compareVersions,
  pickZipFromDownloads,
  removeZipSuffix,
  splitExtensionVersion,
  triggerBrowserDownload
} from '../../shared';
import { MessageService } from '../../shared/analytics/message.service';
import {
  ContentState,
  evaluateContent,
  findSelectionConflicts,
  SectionOutcome,
  isSection,
  parseSectionOutcome,
  toBuildInput
} from './extension-wizard.logic';

export type WizardSource = 'release' | 'build' | 'upload';
type StepId =
  | 'source'
  | 'repository'
  | 'release'
  | 'download'
  | 'content'
  | 'details'
  | 'review'
  | 'result'
  | 'upload';
type ResultState = 'running' | 'done' | 'partial' | 'failed';

/**
 * With the backend service a release is deployed server-side (the browser cannot read GitHub
 * release assets). Without it the user downloads the file and uploads it in two separate steps.
 */
const steps = (source: WizardSource, backendAvailable: boolean, hasSections: boolean): StepId[] => {
  switch (source) {
    case 'release':
      return backendAvailable
        ? ['source', 'repository', 'release', 'review', 'result']
        : ['source', 'repository', 'release', 'download', 'upload'];
    case 'build':
      // Each section becomes its own extension, named after the section: nothing to name.
      return hasSections
        ? ['source', 'repository', 'content', 'review', 'result']
        : ['source', 'repository', 'content', 'details', 'review', 'result'];
    default:
      return ['source', 'upload'];
  }
};

const STEP_LABELS: Record<StepId, string> = {
  source: gettext('Source'),
  repository: gettext('Repository'),
  release: gettext('Release and asset'),
  download: gettext('Download'),
  content: gettext('Content'),
  details: gettext('Name'),
  review: gettext('Review'),
  result: gettext('Result'),
  upload: gettext('Upload')
};

const STEP_TITLES: Record<StepId, string> = {
  source: gettext('What do you want to do?'),
  repository: gettext('Select a repository'),
  release: gettext('Select a release and an asset'),
  download: gettext('Download the extension file'),
  content: gettext('Select what goes into the extension'),
  details: gettext('Name the extension'),
  review: gettext('Review the extension'),
  result: gettext('Creating the extension'),
  upload: gettext('Upload a *.zip file')
};

/**
 * One guided path for adding an extension: deploy a release, build a new
 * extension from one repository, or upload a zip. Replaces the separate
 * release wizard, create modal and the grid's bulk "Create extension" action.
 *
 * Opened through `ExtensionWizardService` in a Cumulocity bottom drawer. `added` is `true` when an
 * extension was added (callers reload their list), `false` otherwise.
 */
@Component({
  selector: 'a17t-extension-wizard',
  templateUrl: './extension-wizard.component.html',
  styleUrls: ['./extension-wizard.component.css'],
  host: { class: 'd-flex d-col fit-h min-height-0' },
  imports: [FormsModule, CoreModule, ExtensionAddComponent, NgTemplateOutlet]
})
export class ExtensionWizardComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly messages = inject(MessageService);
  private readonly repositoryService = inject(RepositoryService);
  private readonly analyticsService = inject(AnalyticsService);
  private readonly githubReleaseService = inject(GitHubReleaseService);
  private readonly alertService = inject(AlertService);
  private readonly drawerRef = inject(BottomDrawerRef);

  readonly stepLabels = STEP_LABELS;

  /** Whether an extension was added; read by `ExtensionWizardService` when the drawer closes. */
  added = false;

  /** Set through `initialState` to skip the first step. */
  initialSource: WizardSource | null = null;

  /**
   * Set together with `initialSelectedIds` when the user has already ticked blocks in the Block
   * library: the wizard then starts as a build from that repository, with those blocks chosen.
   */
  initialRepositoryId: string | null = null;
  initialSelectedIds: string[] = [];

  readonly source = signal<WizardSource | null>(null);
  readonly stepIndex = signal(0);

  readonly repositories = signal<Repository[]>([]);
  readonly repositoryId = signal<string | null>(null);
  readonly backendAvailable = signal(false);

  readonly items = signal<RepositoryItem[]>([]);
  readonly itemsLoading = signal(false);
  readonly selectedIds = signal<ReadonlySet<string>>(new Set());
  readonly filter = signal('');
  readonly name = signal('');

  readonly releases = signal<GitHubRelease[]>([]);
  readonly releasesLoading = signal(false);
  readonly releaseId = signal<number | null>(null);
  readonly assetId = signal<number | null>(null);
  readonly assetFilter = signal('');
  /** The user started the download (or said the file is already there). */
  readonly downloaded = signal(false);
  readonly loadError = signal<string | null>(null);
  /** Repositories that were asked for releases and have none, so the list can mark them. */
  readonly reposWithoutReleases = signal<ReadonlySet<string>>(new Set());

  readonly result = signal<ResultState>('running');
  /** Sections created and failed, set when the backend answers 207 (partial success). */
  readonly sectionOutcome = signal<SectionOutcome | null>(null);
  /** The user accepts replacing an installed extension with an older or equal version. */
  readonly replaceAnyway = signal(false);
  readonly uploaded = signal(false);
  readonly restartState = signal<'idle' | 'running' | 'done' | 'failed'>('idle');
  readonly stepTitles: Record<StepId, string> = STEP_TITLES;

  readonly steps = computed<StepId[]>(() => {
    const source = this.source();
    return source
      ? steps(source, this.backendAvailable(), this.hasSections())
      : ['source', 'repository', 'content', 'details', 'review', 'result'];
  });
  /** The selection contains `extensions.yaml` sections, each of which becomes its own extension. */
  readonly hasSections = computed(() => this.selectedItems().some(isSection));
  readonly step = computed(() => this.steps()[this.stepIndex()]);

  readonly repository = computed(
    () => this.repositories().find(r => r.id === this.repositoryId()) ?? null
  );
  readonly states = computed<Map<string, ContentState>>(() =>
    evaluateContent(this.items(), this.selectedIds(), this.backendAvailable())
  );
  readonly visibleItems = computed(() => {
    const filter = this.filter().trim().toLowerCase();
    return this.items().filter(item => !filter || item.name.toLowerCase().includes(filter));
  });
  readonly selectedItems = computed(() => this.items().filter(i => this.selectedIds().has(i.id)));
  readonly selectableCount = computed(
    () => this.items().filter(i => !this.states().get(i.id)?.disabled).length
  );
  readonly allSelected = computed(
    () => this.selectableCount() > 0 && this.selectableCount() === this.selectedIds().size
  );

  readonly release = computed(() => this.releases().find(r => r.id === this.releaseId()) ?? null);
  readonly assets = computed<GitHubReleaseAsset[]>(() =>
    (this.release()?.assets ?? []).filter(a => a.name.toLowerCase().endsWith('.zip'))
  );
  readonly visibleAssets = computed(() => {
    const filter = this.assetFilter().trim().toLowerCase();
    return this.assets().filter(a => !filter || a.name.toLowerCase().includes(filter));
  });
  readonly asset = computed(() => this.assets().find(a => a.id === this.assetId()) ?? null);

  /** The chosen repository publishes no GitHub releases at all. */
  readonly noReleases = computed(
    () =>
      this.step() === 'release' &&
      !this.releasesLoading() &&
      !this.loadError() &&
      !!this.repository() &&
      this.releases().length === 0
  );

  readonly canContinue = computed(() => {
    switch (this.step()) {
      case 'source':
        return !!this.source();
      case 'repository':
        return !!this.repository();
      case 'release':
        return !!this.asset();
      case 'download':
        return this.downloaded();
      case 'content':
        return this.selectedIds().size > 0 && !this.itemsLoading() && !this.hasSelectionConflict();
      case 'details':
        return this.name().trim().length > 0;
      case 'review':
        return !this.versionWarning() || this.replaceAnyway();
      default:
        return true;
    }
  });

  /** An upload started in the embedded uploader is running. */
  readonly uploading = signal(false);

  /** Two ticked rows define the same block; the engine would refuse the extension. */
  readonly hasSelectionConflict = computed(
    () => findSelectionConflicts(this.items(), this.selectedIds()).size > 0
  );

  /** Why the next button is disabled, shown next to it. Empty when nothing blocks. */
  readonly blockedReason = computed(() => {
    if (this.canContinue()) {
      return '';
    }
    switch (this.step()) {
      case 'repository':
        return gettext('Select a repository to continue.');
      case 'release':
        return this.noReleases()
          ? gettext('This repository has no releases.')
          : gettext('Select an asset to continue.');
      case 'download':
        return gettext('Download the file to continue.');
      case 'content':
        return this.hasSelectionConflict()
          ? gettext('Untick the items that define the same block.')
          : gettext('Select at least one item to continue.');
      case 'details':
        return gettext('Enter a name to continue.');
      case 'review':
        return gettext('Tick "Replace anyway" to continue.');
      default:
        return '';
    }
  });

  uploadExtensionHandler = (file: File, extension: Partial<IManagedObject>, mode: UploadMode) =>
    this.analyticsService.uploadExtension(file, extension as IManagedObject, mode);

  ngOnInit(): void {
    this.repositoryService
      .getRepositories()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(repositories => this.repositories.set(repositories));
    this.analyticsService
      .isBackendServiceAvailable()
      .then(available => this.backendAvailable.set(available))
      .catch(() => this.backendAvailable.set(false));
    if (this.initialRepositoryId && this.initialSelectedIds.length > 0) {
      void this.startFromSelection(this.initialRepositoryId, this.initialSelectedIds);
    } else if (this.initialSource) {
      this.chooseSource(this.initialSource);
      this.next();
    }
  }

  /**
   * Skips the source, repository and content steps: the blocks are already ticked in the Block
   * library. What cannot be built (installed, a conflict, sections without the backend) is left
   * out, and the content step stays open so that the user sees the difference.
   */
  private async startFromSelection(repositoryId: string, wantedIds: string[]): Promise<void> {
    this.chooseSource('build');
    this.chooseRepository(repositoryId);
    const [repositories, backend] = await Promise.all([
      firstValueFrom(this.repositoryService.getRepositories()),
      this.analyticsService.isBackendServiceAvailable().catch(() => false)
    ]);
    this.repositories.set(repositories);
    this.backendAvailable.set(backend);
    this.stepIndex.set(this.steps().indexOf('content'));
    await this.loadItems();

    const wanted = new Set(wantedIds);
    const chosen = new Set<string>();
    for (const item of this.items()) {
      if (
        wanted.has(item.id) &&
        !evaluateContent(this.items(), chosen, backend).get(item.id)?.disabled
      ) {
        chosen.add(item.id);
      }
    }
    this.selectedIds.set(chosen);
    if (chosen.size > 0 && chosen.size === wanted.size) {
      await this.suggestName();
      const details = this.steps().indexOf('details');
      this.stepIndex.set(details >= 0 ? details : this.steps().indexOf('review'));
    }
  }

  /**
   * Prefills the name: with exactly one block chosen, the block's name (without `.mon`);
   * otherwise, or when that name is already an installed extension, the first free
   * `custom-blocks-N` (N = 1, 2, ...).
   */
  private async suggestName(): Promise<void> {
    if (this.name()) {
      return;
    }
    let taken = new Set<string>();
    try {
      const installed = await this.analyticsService.getExtensionsFromInventory();
      taken = new Set(
        installed.map(ext =>
          String(ext['name'] ?? '')
            .replace(/\.zip$/i, '')
            .toLowerCase()
        )
      );
    } catch (error) {
      console.error(
        '[ExtensionWizardComponent] Could not look up the installed extensions:',
        error
      );
    }
    const chosen = this.selectedItems();
    const single = chosen.length === 1 ? chosen[0].name.replace(/\.mon$/i, '') : '';
    if (single && !taken.has(single.toLowerCase())) {
      if (!this.name()) {
        this.name.set(single);
      }
      return;
    }
    let n = 1;
    while (taken.has(`custom-blocks-${n}`)) {
      n++;
    }
    // The user may have typed a name while the lookup was running.
    if (!this.name()) {
      this.name.set(`custom-blocks-${n}`);
    }
  }

  chooseSource(source: WizardSource): void {
    if (this.source() !== source) {
      this.source.set(source);
      this.resetSelections();
    }
  }

  chooseRepository(id: string): void {
    if (this.repositoryId() !== id) {
      this.repositoryId.set(id);
      this.resetSelections();
    }
  }

  private resetSelections(): void {
    this.items.set([]);
    this.selectedIds.set(new Set());
    this.filter.set('');
    this.name.set('');
    this.releases.set([]);
    this.releaseId.set(null);
    this.assetId.set(null);
    this.downloaded.set(false);
    this.loadError.set(null);
    this.replaceAnyway.set(false);
  }

  next(): void {
    const step = this.step();
    this.stepIndex.update(i => i + 1);
    const upcoming = this.step();
    if (step === 'repository' && upcoming === 'content') {
      void this.loadItems();
    } else if (step === 'repository' && upcoming === 'release') {
      void this.loadReleases();
    } else if (step === 'content' && upcoming === 'details') {
      void this.suggestName();
    } else if (upcoming === 'review' && this.source() === 'release') {
      void this.loadInstalledExtension();
    } else if (upcoming === 'result') {
      void this.create();
    }
  }

  back(): void {
    this.stepIndex.update(i => Math.max(0, i - 1));
  }

  toggleItem(item: RepositoryItem, checked: boolean): void {
    const next = new Set(this.selectedIds());
    if (checked) {
      next.add(item.id);
    } else {
      next.delete(item.id);
    }
    this.selectedIds.set(next);
  }

  toggleAll(checked: boolean): void {
    if (!checked) {
      this.selectedIds.set(new Set());
      return;
    }
    // One row at a time, so a row that clashes with an earlier pick is left out.
    const chosen = new Set<string>();
    const backend = this.backendAvailable();
    for (const item of this.items()) {
      if (!evaluateContent(this.items(), chosen, backend).get(item.id)?.disabled) {
        chosen.add(item.id);
      }
    }
    this.selectedIds.set(chosen);
  }

  reason(item: RepositoryItem): string {
    const state = this.states().get(item.id);
    return state?.reason
      ? this.messages.format(state.reason, { blockName: state.conflictsWith ?? '' })
      : '';
  }

  kind(item: RepositoryItem): string {
    if (isSection(item)) {
      return gettext('Section of extensions.yaml');
    }
    return item.type === 'dir' ? gettext('Directory') : gettext('Monitor file (.mon)');
  }

  isDisabled(item: RepositoryItem): boolean {
    return !!this.states().get(item.id)?.disabled;
  }

  private async loadItems(): Promise<void> {
    const repository = this.repository();
    if (!repository) {
      return;
    }
    this.itemsLoading.set(true);
    try {
      this.items.set(
        await firstValueFrom(this.repositoryService.getRepositoryItemsAnalyzedFor(repository.id))
      );
    } catch (error) {
      console.error('[ExtensionWizardComponent] Failed to load repository items:', error);
      this.items.set([]);
    } finally {
      this.itemsLoading.set(false);
    }
  }

  private async loadReleases(): Promise<void> {
    const repository = this.repository();
    if (!repository) {
      return;
    }
    const ownerRepo = this.githubReleaseService.parseOwnerRepo(repository);
    if (!ownerRepo) {
      this.loadError.set(
        gettext('This repository URL could not be parsed as a GitHub owner/repo.')
      );
      return;
    }
    this.releasesLoading.set(true);
    try {
      // repository.accessToken is the masked placeholder; the real token is read separately.
      const token = await this.repositoryService.getRepositoryAccessToken(repository.id);
      const releases = await this.githubReleaseService.listReleases(
        ownerRepo.owner,
        ownerRepo.repo,
        token
      );
      this.releases.set(releases);
      if (releases.length === 0) {
        this.reposWithoutReleases.update(set => new Set(set).add(repository.id));
      }
      this.chooseRelease(releases[0]?.id ?? null);
    } catch (error: unknown) {
      this.loadError.set(
        (error as { userMessage?: string })?.userMessage || gettext('Failed to list releases.')
      );
    } finally {
      this.releasesLoading.set(false);
    }
  }

  /** Switches from the release path to building from the same repository. */
  buildFromRepository(): void {
    this.chooseSource('build');
    this.stepIndex.set(this.steps().indexOf('content'));
    void this.loadItems();
  }

  chooseRelease(id: number | null): void {
    this.releaseId.set(id);
    this.assetFilter.set('');
    this.downloaded.set(false);
    // With a single zip there is nothing to choose, and the list may sit below the fold.
    const [only, ...others] = this.assets();
    this.assetId.set(only && others.length === 0 ? only.id : null);
  }

  downloadAsset(): void {
    const asset = this.asset();
    if (asset) {
      // One user gesture can start one download; the upload step needs its own click.
      triggerBrowserDownload(asset.browserDownloadUrl, asset.name);
      this.downloaded.set(true);
    }
  }

  /** For users who already have the file: continue without downloading it again. */
  skipDownload(): void {
    this.downloaded.set(true);
    this.next();
  }

  private async create(): Promise<void> {
    const repository = this.repository();
    if (!repository) {
      return;
    }
    this.result.set('running');
    this.sectionOutcome.set(null);
    if (this.source() === 'release') {
      await this.deployRelease(repository);
      return;
    }
    const { sections, monitors } = toBuildInput(this.items(), this.selectedIds());
    // The backend names each section's extension after the section; it still expects a name.
    const name = sections.length ? sections[0] : this.name().trim();
    try {
      const response = sections.length
        ? await this.repositoryService.createExtensionFromYaml(
            name,
            monitors[0],
            sections,
            repository,
            true,
            false
          )
        : await this.repositoryService.createExtensionFromList(
            name,
            monitors,
            repository,
            true,
            false
          );
      if (response.status === 207) {
        await this.showPartialResult(response);
        return;
      }
      if (response.status < 400) {
        this.alertService.success(
          this.messages.format(gettext('The extension "{{fileName}}" has been uploaded.'), {
            fileName: `${name}.zip`
          })
        );
        this.result.set('done');
        return;
      }
      this.result.set('failed');
    } catch (error) {
      // RepositoryService already showed a specific alert for every failure path.
      console.error('[ExtensionWizardComponent] Failed to create extension:', error);
      this.result.set('failed');
    }
  }

  /** 207: some sections were uploaded and some failed. The result step lists both. */
  private async showPartialResult(response: { json(): Promise<unknown> }): Promise<void> {
    let outcome: SectionOutcome = { created: [], failed: [] };
    try {
      outcome = parseSectionOutcome(await response.json());
    } catch (error) {
      console.error('[ExtensionWizardComponent] Could not read the partial result:', error);
    }
    this.sectionOutcome.set(outcome);
    // Nothing created is an error; the backend normally answers 400 then.
    this.result.set(outcome.created.length > 0 ? 'partial' : 'failed');
    if (outcome.created.length > 0) {
      this.alertService.warning(gettext('Some sections could not be created.'));
    }
  }

  /** The release asset is not newer than the installed extension; unknown versions do not warn. */
  readonly versionWarning = computed(() => {
    const installed = this.installedExtension();
    if (this.source() !== 'release' || !installed) {
      return '';
    }
    const installedVersion: string | undefined = installed['build_information']?.version;
    const assetVersion = this.assetExtension().version;
    const order = compareVersions(assetVersion, installedVersion);
    if (order === undefined || order > 0) {
      return '';
    }
    return this.messages.format(
      gettext(
        'Version {{assetVersion}} is not newer than the installed version {{installedVersion}}.'
      ),
      { assetVersion: assetVersion ?? '', installedVersion: installedVersion ?? '' }
    );
  });

  /** Tells what a release deployment replaces; empty when it installs something new. */
  readonly replaceNote = computed(() => {
    const installed = this.installedExtension();
    if (!installed) {
      return '';
    }
    const version = installed['build_information']?.version;
    const extensionName = this.assetExtensionName();
    return version
      ? this.messages.format(
          gettext(
            'The installed extension "{{extensionName}}" (version {{version}}) will be replaced.'
          ),
          { extensionName, version }
        )
      : this.messages.format(
          gettext('The installed extension "{{extensionName}}" will be replaced.'),
          {
            extensionName
          }
        );
  });

  private async loadInstalledExtension(): Promise<void> {
    this.installedExtension.set(null);
    this.replaceAnyway.set(false);
    try {
      const name = this.assetExtensionName();
      const installed = await this.analyticsService.getExtensionsFromInventory();
      this.installedExtension.set(installed.find(ext => ext['name'] === name) ?? null);
    } catch (error) {
      // Without the list the deployment simply does not replace anything; the service refuses
      // a name that exists and says so.
      console.error('[ExtensionWizardComponent] Could not look up the installed extension:', error);
    }
  }

  /** Backend path: the service downloads the asset and uploads it as an extension. */
  private async deployRelease(repository: Repository): Promise<void> {
    const asset = this.asset();
    const release = this.release();
    if (!asset || !release) {
      this.result.set('failed');
      return;
    }
    try {
      const { warning } = await this.repositoryService.deployReleaseAsset(
        repository,
        asset,
        release.tagName,
        false,
        !!this.installedExtension()
      );
      if (warning) {
        this.alertService.warning(warning);
      }
      this.alertService.success(
        this.messages.format(gettext('The extension "{{fileName}}" has been uploaded.'), {
          fileName: asset.name
        })
      );
      this.result.set('done');
    } catch (error) {
      // RepositoryBackendService already showed the reason.
      console.error('[ExtensionWizardComponent] Failed to deploy the release:', error);
      this.result.set('failed');
    }
  }

  /** What a release asset is stored as: `Abs-1.0.1.zip` is the extension `Abs`, version `1.0.1`. */
  readonly assetExtension = computed(() =>
    splitExtensionVersion(removeZipSuffix(this.asset()?.name ?? ''))
  );
  readonly assetExtensionName = computed(() => this.assetExtension().name);

  /** The installed extension a release deployment replaces, if there is one. */
  readonly installedExtension = signal<IManagedObject | null>(null);

  private readonly extensionAdd = viewChild(ExtensionAddComponent);

  /** Chromium only: a dialog that opens in the Downloads folder. Others keep the drop box. */
  readonly canPickDownloaded = canPickFromDownloads();

  /** The Downloads dialog; a property so tests can replace it. */
  pickDownloadedFile: () => Promise<File | null> = () => pickZipFromDownloads();

  /** Hands the file chosen in the Downloads dialog to the upload, as if it had been dropped. */
  async selectDownloadedFile(): Promise<void> {
    try {
      const file = await this.pickDownloadedFile();
      if (file) {
        await this.extensionAdd()?.onFile(file);
      }
    } catch (error) {
      console.error('[ExtensionWizardComponent] Could not open the Downloads dialog:', error);
    }
  }

  /** An extension was added, whichever path: the restart is offered next, and is optional. */
  readonly completed = computed(
    () =>
      (this.step() === 'result' && (this.result() === 'done' || this.result() === 'partial')) ||
      (this.step() === 'upload' && this.uploaded())
  );

  /**
   * The optional restart that makes the new blocks available, offered the same way after every
   * path. `AnalyticsService` shows the restart progress and any failure itself.
   */
  async restartNow(): Promise<void> {
    this.restartState.set('running');
    try {
      await this.analyticsService.restartCepEngine();
      this.restartState.set('done');
    } catch (error) {
      console.error('[ExtensionWizardComponent] Failed to restart the engine:', error);
      this.restartState.set('failed');
    }
  }

  onUploaded(): void {
    this.uploaded.set(true);
  }

  /** Closes the drawer. Callers reload their list when `added` is true. */
  finish(added: boolean): void {
    this.added = added;
    void this.drawerRef.close();
  }
}
