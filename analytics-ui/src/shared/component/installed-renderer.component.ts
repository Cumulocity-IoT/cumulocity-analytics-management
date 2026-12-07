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
import { NgComponentOutlet } from '@angular/common';

import { CellRendererContext } from '@c8y/ngx-components';
import { BooleanRendererComponent } from './boolean-renderer.component';

/**
 * Renders the standard boolean cell and adds a `block-installed` marker for installed blocks,
 * so the grid CSS can disable the selection checkbox of the same row.
 */
@Component({
  selector: 'a17t-installed-renderer',
  template: `
    @if (context.value) {
      <span class="block-installed"></span>
    }
    <ng-container *ngComponentOutlet="booleanRenderer"></ng-container>
  `,
  imports: [NgComponentOutlet]
})
export class InstalledRendererComponent {
  readonly booleanRenderer = BooleanRendererComponent;
  constructor(public context: CellRendererContext) {}
}
