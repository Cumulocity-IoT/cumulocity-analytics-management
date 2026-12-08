import { createShortId } from '../util/utils';
import type { ParsedBlockMetadata } from './apama-block-metadata';

export interface ApplicationState {
  label: string;
  class: string;
}

export enum Wizards {
  APPLICATION_UPLOAD = 'applicationUpload',
  MICROSERVICE_UPLOAD = 'microserviceUpload',
  RELEASE_DEPLOY = 'deployFromGitHubRelease'
}

export enum ErrorType {
  TYPE_VALIDATION = 'TYPE_VALIDATION',
  ALREADY_SUBSCRIBED = 'ALREADY_SUBSCRIBED',
  INTERNAL_ERROR = 'INTERNAL_ERROR',
  NO_MANIFEST_FILE = 'NO_MANIFEST_FILE',
  INVALID_PACKAGE = 'INVALID_PACKAGE',
  INVALID_APPLICATION = 'INVALID_APPLICATION'
}

export enum Category {
  INPUT = 'INPUT',
  OUTPUT = 'OUTPUT',
  LOGIC = 'LOGIC',
  CALCULATION = 'CALCULATION',
  AGGREGATE = 'AGGREGATE',
  FLOW_MANIPULATION = 'FLOW_MANIPULATION',
  UTILITY = 'UTILITY'
}

export interface CepExtensionsMetadata {
  metadatas: string[];
  messages: string[];
}

export interface CepExtension {
  name: string;
  analytics: CepBlock[];
  version: string;
  loaded: true;
  extensionType?: ExtensionType;
  build_information?: ExtensionBuildInformation;
}

export interface CepBlock {
  id: string;
  name: string;
  file: string;
  type: string;
  installed?: boolean;
  producesOutput?: string;
  description?: string;
  url: string;
  downloadUrl: string;
  path?: string;
  custom: boolean;
  extension?: string;
  resultingExtension?: string;
  // Only populated for repository-sourced blocks; deployed blocks read back from
  // the CEP correlator have no originating repository, so these stay undefined.
  repositoryName?: string;
  repositoryId?: string;
  category?: Category;
}

/**
 * Raw block payload as returned by the CEP correlator
 * (`service/cep/apamacorrelator/en/<extension>.json` → `analytics[]`).
 * Every field is optional/untrusted; `addBlockMetadata` normalizes it into a
 * {@link CepBlock}.
 */
export interface RawCepBlock {
  id?: string;
  name?: string;
  file?: string;
  type?: string;
  installed?: boolean;
  producesOutput?: string;
  description?: string;
  url?: string;
  downloadUrl?: string;
  path?: string;
  resultingExtension?: string;
  category?: Category;
}

export interface RepositoryItem {
  id: string;
  name: string;
  path?: string;
  url: string;
  downloadUrl: string;
  type: string;
  file: string;
  repositoryName: string;
  repositoryId: string;
  installed?: boolean;
  extensionsYamlItem?: RepositoryItem;
  /** Base names of the `.mon` files an extensions.yaml section lists. */
  sectionFiles?: string[];
  /**
   * All fully-qualified block names this item's file defines (see
   * `extractBlockFqns`). A `.mon` file can define more than one block, so
   * "installed" status is decided against this whole set, not just `id`
   * (which holds just the first one, for display/identification).
   */
  blockIds?: string[];
  /** The blocks the file defines, parsed from its doc comments (title, category, ports, parameters). */
  blocks?: ParsedBlockMetadata[];
  /** Size of the file in bytes, from the GitHub contents listing. */
  size?: number;
  /** Link to the file on github.com, from the GitHub contents listing. */
  htmlUrl?: string;
}

export interface Repository {
  id: string;
  name: string;
  url: string;
  accessToken: string;
}

export interface RepositoryTestResult {
  success: boolean;
  message?: string;
  status?: number;
}

/**
 * A single asset (file) attached to a GitHub Release, e.g. a pre-built
 * extension zip such as `Abs-1.0.1.zip`.
 */
export interface GitHubReleaseAsset {
  id: number;
  name: string;
  size: number;
  browserDownloadUrl: string;
  contentType: string;
}

/**
 * A GitHub Release (`GET /repos/{owner}/{repo}/releases`), with its attached
 * assets already embedded — no separate "list assets" call is needed.
 */
export interface GitHubRelease {
  id: number;
  tagName: string;
  name: string;
  publishedAt: string;
  assets: GitHubReleaseAsset[];
}

export const CEP_PATH_BASE = 'service/cep';
export const CEP_PATH_CORRELATOR = `${CEP_PATH_BASE}/apamacorrelator`;
export const CEP_PATH_EN = `${CEP_PATH_CORRELATOR}/en`;
export const CEP_PATH_METADATA_EN = `${CEP_PATH_CORRELATOR}/en/block-metadata.json`;
export const CEP_PATH_DIAGNOSTICS = `${CEP_PATH_BASE}/diagnostics`;
export const CEP_PATH_DIAGNOSTICS_EXTENSION_NAMES = `${CEP_PATH_BASE}/diagnostics/extensionNames`;
export const CEP_PATH_STATUS = `${CEP_PATH_DIAGNOSTICS}/apamaCtrlStatus`;

export const BACKEND_PATH_BASE = 'service/analytics-ext-service';
export const EXTENSION_ENDPOINT = 'extension';
export const CEP_ENDPOINT = 'cep';
export const REPOSITORY_CONTENT_ENDPOINT = 'repository/content';
export const REPOSITORY_CONTENT_LIST_ENDPOINT = 'repository/contentList';
export const APPLICATION_ANALYTICS_BUILDER_SERVICE = 'analytics-ext-service';

/**
 * Tenant option category repository config is stored under, read/written
 * directly via `@c8y/client`'s `TenantOptionsService` (no backend proxy).
 * Must match `analytics-service/c8y_agent.py`'s `CATEGORY` constant so that
 * repos created by either the microservice or the browser stay interoperable.
 */
export const REPOSITORY_OPTION_CATEGORY = 'analytics-management.repository';

/**
 * Placeholder shown for an already-set access token instead of the real
 * secret. Must match `analytics-service/c8y_agent.py`'s `DUMMY_ACCESS_TOKEN`.
 * On save, a repository whose `accessToken` still equals this sentinel is
 * treated as "unchanged" and the previously stored token is kept as-is.
 */
export const DUMMY_ACCESS_TOKEN = '_DUMMY_ACCESS_CODE_';

/**
 * Tenant option category for browser-only UI preferences (e.g. "Expert
 * mode"). Stored the same way as repository config/PAT — directly as a
 * Cumulocity tenant option, not `localStorage` — so the setting follows the
 * user's tenant rather than one browser/device.
 */
export const SETTINGS_OPTION_CATEGORY = 'analytics-management.settings';
/**
 * User preference for whether the `analytics-service` backend microservice
 * should be used when it's deployed — lets a user force browser-only mode
 * even on a tenant where the backend is available. Has no effect when the
 * backend isn't deployed at all (there's nothing to opt into). Defaults to
 * `true` (use it when available) when never explicitly set.
 */

/**
 * Fallback Personal Access Token used for any repository that doesn't have
 * its own token set. Stored the same way as the per-repo PAT/settings —
 * directly as a Cumulocity tenant option. A per-repository token, when set,
 * always takes precedence over this one (see
 * `RepositoryConfigService.resolveAccessToken`).
 */
export const GLOBAL_ACCESS_TOKEN_OPTION_KEY = 'globalAccessToken';

export const CEP_METADATA_JSON_SUFFIX = '.json';
export const CEP_DIAGNOSTICS_ZIP_SUFFIX = '.zip';
export const GITHUB_BASE = 'https://api.github.com';
export const REPO_OWNER = 'Cumulocity-IoT';
export const REPO_BLOCKSDK = `${GITHUB_BASE}/repos/${REPO_OWNER}/apama-analytics-builder-block-sdk/contents/samples/blocks`;
export const REPO_CONTRIB_BLOCK = `${GITHUB_BASE}/repos/${REPO_OWNER}/analytics-builder-blocks-contrib/contents/blocks`;
export const REPO_CONTRIB_CUMULOCITY = `${GITHUB_BASE}/repos/${REPO_OWNER}/analytics-builder-blocks-contrib/contents/cumulocity-blocks`;
export const REPO_CONTRIB_SIMULATION = `${GITHUB_BASE}/repos/${REPO_OWNER}/analytics-builder-blocks-contrib/contents/simulation-blocks`;
export const REPO_ANALYTICS_MANAGEMENT = `${GITHUB_BASE}/repos/${REPO_OWNER}/cumulocity-analytics-management/contents/repository/blocks`;

/**
 * Plain GitHub web URL (not a Content-API URL) for the community blocks
 * repo — matches the shape "Manage repositories" stores for user-added
 * repos (see `GitHubContentService.toContentApiUrl`), so this seeded entry
 * looks and behaves exactly like one the user typed in themselves.
 */
export const DEFAULT_REPOSITORY_URL = `https://github.com/${REPO_OWNER}/analytics-builder-blocks-contrib`;

/** Seeded when a tenant has no repositories configured yet — see `RepositoryService.loadRepositoriesFromConfig`. */
export function createDefaultRepository(): Repository {
  return {
    id: createShortId(),
    name: 'Community Blocks (analytics-builder-blocks-contrib)',
    url: DEFAULT_REPOSITORY_URL,
    accessToken: ''
  };
}
export const REPO_SAMPLES = [
  {
    id: createShortId(),
    name: 'Block SDK Quick Start Samples',
    url: REPO_ANALYTICS_MANAGEMENT
  },
  {
    id: createShortId(),
    name: 'Block SDK Samples',
    url: REPO_BLOCKSDK
  },
  {
    id: createShortId(),
    name: 'Contrib Samples Block',
    url: REPO_CONTRIB_BLOCK
  },
  {
    id: createShortId(),
    name: 'Contrib Samples Simulation-Block',
    url: REPO_CONTRIB_SIMULATION
  },
  {
    id: createShortId(),
    name: 'Contrib Samples Cumulocity-Block',
    url: REPO_CONTRIB_CUMULOCITY
  }
] as Repository[];

export const DESCRIPTOR_YAML = 'extensions.yaml';

export type CepEngineStatus =
  'loading' | 'loaded' | 'empty' | 'loadingError' | 'started' | 'down' | 'up' | 'unknown';

export type ExtensionType = 'block' | 'zip';

/**
 * Status payload for the CEP/Apama engine. Sourced either from the backend
 * microservice (`.../cep/status`) or, when it is unavailable, directly from the
 * CEP correlator diagnostics (`CEP_PATH_STATUS`). Only the fields the UI relies
 * on are typed; the index signature keeps the remaining diagnostic fields
 * accessible (e.g. the engine-monitoring view iterates all keys).
 */
export interface CepStatusObject {
  status?: string;
  is_safe_mode?: boolean;
  microservice_name?: string;
  microservice_application_id?: string;
  number_extensions?: number;
  // Remaining diagnostic fields are untyped; the engine-monitoring view iterates
  // and renders them generically.
  [key: string]: any;
}

export type UploadMode = 'add' | 'update';
/** Build information stored on an extension managed object (`build_information`). */
export interface ExtensionBuildInformation {
  build_type: 'repository' | 'list' | 'yaml' | 'release';
  /** The version of an uploaded or deployed extension; it is not part of the extension name. */
  version?: string;
  repository: Repository;
  monitors?: RepositoryItem[];
  yaml?: RepositoryItem;
  sections?: string[];
  section_name?: string;
  files?: { file?: string }[];
}
