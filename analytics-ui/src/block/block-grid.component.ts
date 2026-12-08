import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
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

import {
  ChangeDetectorRef,
  Component,
  EventEmitter,
  inject,
  OnInit,
  ViewEncapsulation,
  DestroyRef
} from '@angular/core';

import {
  ActionControl,
  AlertService,
  Column,
  ColumnDataType,
  CoreModule,
  Pagination
} from '@c8y/ngx-components';
import {
  AnalyticsService,
  BooleanRendererComponent,
  CepBlock,
  PAGE_LABELS,
  ROUTES
} from '../shared';
import { PickerColumn, PickerFilterComponent } from '../shared/component/picker-filter.component';
import {
  BlockCellComponent,
  CategoryCellComponent,
  DescriptionCellComponent
} from '../shared/component/block-cells.component';

import { gettext } from '@c8y/ngx-components/gettext';

@Component({
  selector: 'a17t-block-grid',
  templateUrl: 'block-grid.component.html',
  styleUrls: ['./block-grid.component.css', '../shared/component/block-cells.component.css'],
  encapsulation: ViewEncapsulation.None,
  imports: [CoreModule]
})
export class BlockGridComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  readonly labels = PAGE_LABELS;
  readonly routes = ROUTES;

  loading: boolean = true;

  refresh: EventEmitter<void> = new EventEmitter<void>();

  /** The deployed blocks with the values the table shows: the block ID takes the file line. */
  blocks: (CepBlock & { blockTitle: string; fileLabel: string })[] = [];
  actionControls: ActionControl[] = [];

  titleBlock: string = gettext('Blocks in the engine');

  /** Categories of the loaded blocks, offered by the Category filter. */
  private readonly categoryOptions: string[] = [];

  columnsBlocks: Column[] = [
    {
      name: 'block',
      header: 'Block',
      path: 'blockTitle',
      dataType: ColumnDataType.TextLong,
      sortable: true,
      filterable: true,
      visible: true,
      gridTrackSize: 'minmax(240px, 1.2fr)',
      cellRendererComponent: BlockCellComponent
    },
    {
      name: 'category',
      header: 'Category',
      path: 'category',
      dataType: ColumnDataType.TextShort,
      sortable: true,
      filterable: true,
      visible: true,
      gridTrackSize: '150px',
      cellRendererComponent: CategoryCellComponent,
      filteringFormRendererComponent: PickerFilterComponent,
      filterOptions: this.categoryOptions
    } as PickerColumn,
    {
      name: 'description',
      header: 'Description',
      path: 'description',
      dataType: ColumnDataType.TextLong,
      filterable: true,
      sortable: true,
      visible: true,
      gridTrackSize: 'minmax(300px, 2.5fr)',
      cellRendererComponent: DescriptionCellComponent
    },
    {
      name: 'extension',
      header: 'Extension',
      path: 'extension',
      dataType: ColumnDataType.TextShort,
      filterable: true,
      sortable: true,
      visible: true,
      gridTrackSize: '180px'
    },
    {
      name: 'custom',
      header: 'Custom',
      path: 'custom',
      dataType: ColumnDataType.TextShort,
      filterable: true,
      sortable: true,
      visible: true,
      gridTrackSize: '100px',
      cellRendererComponent: BooleanRendererComponent
    }
  ];

  /**
   * The data grid has no default pagination and fails to render rows without one. 25 is the
   * smallest page size it offers.
   */
  pagination: Pagination = { pageSize: 25, currentPage: 1 };

  // The shell may run Angular without zone.js, where a plain field changed after an
  // `await` is not rendered by itself. `markForCheck` asks for a render in either mode.
  private readonly cdr = inject(ChangeDetectorRef);

  constructor(
    public analyticsService: AnalyticsService,
    public alertService: AlertService
  ) {}

  async ngOnInit() {
    await this.loadBlocks();
    this.refresh.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.loadBlocks();
    });
  }

  async loadBlocks() {
    this.loading = true;
    this.cdr.markForCheck();
    try {
      this.analyticsService.clearAllCaches();
      const blocks = await this.analyticsService.getDeployedBlocks();
      this.blocks = blocks.map(block => ({
        ...block,
        // The Loaded chip is for the Block library; every row here is loaded.
        installed: false,
        blockTitle: block.name,
        fileLabel: block.id
      }));
      this.categoryOptions.splice(
        0,
        this.categoryOptions.length,
        ...[...new Set(blocks.map(block => String(block.category ?? '')).filter(Boolean))].sort()
      );
      this.cdr.markForCheck();
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
    }
  }
}
