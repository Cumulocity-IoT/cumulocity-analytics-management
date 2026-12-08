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
import { ParsedBlockMetadata } from '../../shared/model/apama-block-metadata';
import { formatSize, toBlockGridRow } from './block-grid-row';

const block = (over: Partial<ParsedBlockMetadata> = {}): ParsedBlockMetadata => ({
  id: 'p.Abs',
  name: 'Abs',
  description: 'Return the absolute value.',
  category: 'Calculations',
  inputs: [{ id: 'a', name: 'a', description: '', type: 'float' }],
  outputs: [{ id: 'o', name: 'o', description: '', type: 'float' }],
  parameters: [],
  ...over
});

const item = (over: Partial<RepositoryItem> = {}): RepositoryItem =>
  ({
    id: 'r::u',
    name: 'Abs',
    file: 'Abs.mon',
    type: 'file',
    url: 'u',
    downloadUrl: 'u',
    repositoryName: 'repo',
    repositoryId: 'r',
    ...over
  }) as RepositoryItem;

describe('toBlockGridRow', () => {
  it('shows the doc comment title, category, description, ports and params of the first block', () => {
    const row = toBlockGridRow(
      item({
        name: 'BaseNConverter',
        file: 'BaseNConverter.mon',
        blocks: [
          block({
            name: 'Parse numbers',
            parameters: [{ id: 'x', name: 'x', description: '', type: 'integer' }]
          })
        ],
        blockIds: ['p.Abs']
      })
    );
    expect(row.blockTitle).toBe('Parse numbers');
    expect(row.fileLabel).toBe('BaseNConverter.mon');
    expect(row.category).toBe('Calculations');
    expect(row.description).toBe('Return the absolute value.');
    expect(row.ports).toBe('1 in · 1 out');
    expect(row.params).toBe('1');
    expect(row.blockIdText).toBe('p.Abs');
    expect(row.extraBlocks).toBe(0);
    expect(row.helper).toBeFalse();
  });

  it('counts the blocks beyond the first one', () => {
    const row = toBlockGridRow(
      item({ blocks: [block(), block({ id: 'p.Other', name: 'Other' })] })
    );
    expect(row.blockTitle).toBe('Abs');
    expect(row.extraBlocks).toBe(1);
  });

  it('marks a parsed file without a block as helper and falls back to the file name', () => {
    const row = toBlockGridRow(
      item({ name: 'CSVJSONUtils', file: 'CSVJSONUtils.mon', blocks: [] })
    );
    expect(row.helper).toBeTrue();
    expect(row.blockTitle).toBe('CSVJSONUtils');
    expect(row.category).toBe('');
    expect(row.ports).toBe('–');
    expect(row.params).toBe('–');
  });

  it('does not call a file helper when its content could not be parsed', () => {
    const row = toBlockGridRow(item({ blocks: undefined }));
    expect(row.helper).toBeFalse();
    expect(row.blockTitle).toBe('Abs');
  });

  it('describes an extensions.yaml section by its files', () => {
    const row = toBlockGridRow({
      ...item({
        name: 'Python',
        file: 'extensions.yaml',
        sectionFiles: ['Python.mon', 'plugin.py']
      }),
      isYamlSection: true
    } as RepositoryItem);
    expect(row.isSection).toBeTrue();
    expect(row.blockTitle).toBe('Python');
    expect(row.fileLabel).toBe('extensions.yaml section, 2 files');
    expect(row.description).toBe('Python.mon, plugin.py');
    expect(row.helper).toBeFalse();
  });

  it('formats the size', () => {
    expect(formatSize(undefined)).toBe('–');
    expect(formatSize(512)).toBe('512 B');
    expect(formatSize(2048)).toBe('2.0 KB');
  });
});
