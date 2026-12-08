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

import { Component } from '@angular/core';
import { C8yTranslatePipe, CellRendererContext, IconDirective } from '@c8y/ngx-components';
import { PopoverModule } from 'ngx-bootstrap/popover';

/** What the cells read from a row: the Block library rows and the deployed blocks both fit. */
export interface BlockCellRow {
  blockTitle: string;
  /** Second line of the Block cell: a file name, a block ID or a section description. */
  fileLabel: string;
  installed?: boolean;
  extraBlocks?: number;
  helper?: boolean;
  isSection?: boolean;
  file?: string;
  blocks?: { id: string; name: string }[];
  description?: string;
}

/**
 * Block cell: the block title with a Loaded chip, a "+N blocks" chip and a Helper chip, and the
 * file name below. The `block-installed` marker lets the grid CSS disable the selection
 * checkbox of the same row.
 */
@Component({
  selector: 'a17t-block-cell',
  template: `
    <div class="block-cell">
      <div class="d-flex a-i-center flex-wrap gap-8">
        <strong>{{ row.blockTitle }}</strong>
        @if (row.installed) {
          <span class="block-chip block-chip--loaded block-installed">
            <i c8yIcon="check"></i>{{ 'Loaded' | translate }}
          </span>
        }
        @if ((row.extraBlocks ?? 0) > 0) {
          <button
            type="button"
            class="block-chip block-chip--more"
            [popover]="blocksPopover"
            container="body"
            placement="bottom"
            [outsideClick]="true"
            [attr.aria-label]="'Show all blocks of this file' | translate"
          >
            +{{ row.extraBlocks }} {{ (row.extraBlocks === 1 ? 'block' : 'blocks') | translate }}
          </button>
        }
        @if (row.helper) {
          <span class="block-chip">{{ 'Helper, no block' | translate }}</span>
        }
      </div>
      <div class="text-12 text-muted m-t-4" [class.text-monospace]="!row.isSection">
        {{ row.fileLabel }}
      </div>
    </div>

    <ng-template #blocksPopover>
      <div class="text-12">
        <strong>{{ row.blocks?.length }} {{ 'blocks in' | translate }} {{ row.file }}</strong>
        @for (block of row.blocks; track block.id) {
          <div class="p-t-4 p-b-4">
            {{ block.name }}
            <div class="text-monospace text-muted">{{ block.id }}</div>
          </div>
        }
      </div>
    </ng-template>
  `,
  imports: [C8yTranslatePipe, IconDirective, PopoverModule]
})
export class BlockCellComponent {
  constructor(private readonly context: CellRendererContext) {}

  get row(): BlockCellRow {
    return this.context.item as BlockCellRow;
  }
}

/** Category as an outlined label; a dash for helpers and extensions.yaml sections. */
@Component({
  selector: 'a17t-category-cell',
  template: `
    @if (context.value) {
      <span class="block-category">{{ context.value }}</span>
    } @else {
      <span class="text-muted">–</span>
    }
  `
})
export class CategoryCellComponent {
  constructor(public context: CellRendererContext) {}
}

/** Description clamped to two lines, the full text on hover. */
@Component({
  selector: 'a17t-description-cell',
  template: `
    <div
      class="block-description"
      [class.text-muted]="row.helper"
      [class.block-description--helper]="row.helper"
      [class.text-monospace]="row.isSection"
      [title]="text"
    >
      {{ text }}
    </div>
  `
})
export class DescriptionCellComponent {
  constructor(private readonly context: CellRendererContext) {}

  get row(): BlockCellRow {
    return this.context.item as BlockCellRow;
  }

  get text(): string {
    return this.row.helper
      ? 'No block in this file. Helper code that other blocks use.'
      : (this.row.description ?? '');
  }
}
