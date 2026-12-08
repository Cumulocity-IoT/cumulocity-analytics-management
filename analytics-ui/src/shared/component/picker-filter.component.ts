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

import { Component, HostListener, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { C8yTranslatePipe, Column, FilteringFormRendererContext } from '@c8y/ngx-components';

/** A column that offers a fixed list of values to filter by. */
export interface PickerColumn extends Column {
  filterOptions?: string[];
}

/**
 * Filter form of a column with a short list of values (the category): a picker instead of free
 * text. The values are read from `filterOptions` of the column.
 *
 * Like the filter forms of the Cumulocity UI, it hands the grid a string `filterPredicate`
 * (not a function): only then does the grid show the filter chip, and the chip's remove
 * button works. The grid matches the string against the column value as a case-insensitive
 * search, so the categories must not contain one another.
 */
@Component({
  selector: 'a17t-picker-filter',
  template: `
    <div class="form-group p-t-8">
      <label for="picker-filter">{{ 'Category' | translate }}</label>
      <div class="c8y-select-wrapper">
        <select
          id="picker-filter"
          class="form-control"
          data-cy="picker-filter-select"
          [(ngModel)]="selected"
        >
          <option value="" disabled>
            {{ 'Select a value' | translate }}
          </option>
          @for (option of options; track option) {
            <option [value]="option">{{ option }}</option>
          }
        </select>
      </div>
    </div>
    <div class="data-grid__dropdown__footer d-flex separator-top">
      <button type="button" class="btn btn-default btn-sm flex-grow m-r-8" (click)="reset()">
        {{ 'Reset' | translate }}
      </button>
      <button
        type="button"
        class="btn btn-primary btn-sm flex-grow"
        [disabled]="!selected"
        (click)="apply()"
      >
        {{ 'Apply' | translate }}
      </button>
    </div>
  `,
  imports: [FormsModule, C8yTranslatePipe]
})
export class PickerFilterComponent implements OnInit {
  private readonly context = inject(FilteringFormRendererContext);

  selected = '';

  @HostListener('keyup.enter', ['$event']) onEnterKeyUp(event: Event) {
    event.stopPropagation();
    if (this.selected) {
      this.apply();
    }
  }

  @HostListener('keydown.escape', ['$event']) onEscapeKeyDown(event: Event) {
    event.stopPropagation();
    this.reset();
  }

  ngOnInit(): void {
    // Show the value that is applied when the dropdown is opened again.
    const applied = this.context.property.filterPredicate;
    this.selected = typeof applied === 'string' ? applied : '';
  }

  get options(): string[] {
    return (this.context.property as PickerColumn).filterOptions ?? [];
  }

  apply(): void {
    this.context.applyFilter({ filterPredicate: this.selected });
  }

  reset(): void {
    this.selected = '';
    this.context.resetFilter();
  }
}
