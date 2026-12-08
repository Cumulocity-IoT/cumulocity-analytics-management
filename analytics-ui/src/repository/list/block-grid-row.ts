/*
 * Copyright (c) 2025 Cumulocity GmbH
 *
 * SPDX-License-Identifier: Apache-2.0
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * @authors Christof Strack
 */

import { RepositoryItem } from '../../shared/model/analytics.model';

/** A repository item with the values the Block library table shows. */
export interface BlockGridRow extends RepositoryItem {
  /** Title from the block's doc comment; the file name when there is none. */
  blockTitle: string;
  /** Second line of the Block cell: the file name, or a description of an extensions.yaml section. */
  fileLabel: string;
  /** Number of blocks beyond the first one in the file. */
  extraBlocks: number;
  /** The file has no block: helper code that other blocks use. */
  helper: boolean;
  isSection: boolean;
  category: string;
  description: string;
  ports: string;
  params: string;
  blockIdText: string;
  sizeText: string;
}

const EN_DASH = '–';

export function formatSize(bytes?: number): string {
  if (bytes === undefined || bytes === null || Number.isNaN(bytes)) {
    return EN_DASH;
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  return `${(bytes / 1024).toFixed(1)} KB`;
}

/** Maps a repository item to the row of the Block library table. */
export function toBlockGridRow(item: RepositoryItem): BlockGridRow {
  const isSection = !!(item as { isYamlSection?: boolean }).isYamlSection;
  const blocks = item.blocks ?? [];
  const first = blocks[0];
  // Only a parsed `.mon` file without a block is a helper; a failed or missing parse is not.
  const helper =
    !isSection && item.blocks !== undefined && blocks.length === 0 && /\.mon$/i.test(item.file);
  const sectionFiles = item.sectionFiles ?? [];

  let description = first?.description ?? '';
  if (isSection) {
    description = sectionFiles.join(', ');
  }

  return {
    ...item,
    blockTitle: isSection ? item.name : first?.name || item.name,
    fileLabel: isSection
      ? `extensions.yaml section, ${sectionFiles.length} ${sectionFiles.length === 1 ? 'file' : 'files'}`
      : item.file,
    extraBlocks: Math.max(blocks.length - 1, 0),
    helper,
    isSection,
    category: first?.category ?? '',
    description,
    ports: first ? `${first.inputs.length} in · ${first.outputs.length} out` : EN_DASH,
    params: first ? String(first.parameters.length) : EN_DASH,
    blockIdText: (item.blockIds ?? []).join(', '),
    sizeText: formatSize(item.size)
  };
}
