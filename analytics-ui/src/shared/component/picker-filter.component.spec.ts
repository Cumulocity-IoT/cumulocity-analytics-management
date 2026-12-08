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

import { TestBed } from '@angular/core/testing';
import { FilteringFormRendererContext } from '@c8y/ngx-components';
import { PickerFilterComponent } from './picker-filter.component';

describe('PickerFilterComponent', () => {
  let context: { property: object; applyFilter: jasmine.Spy; resetFilter: jasmine.Spy };

  const create = (extra: object = {}) => {
    context = {
      property: {
        name: 'category',
        path: 'category',
        filterOptions: ['Calculations', 'Utilities'],
        ...extra
      },
      applyFilter: jasmine.createSpy('applyFilter'),
      resetFilter: jasmine.createSpy('resetFilter')
    };
    TestBed.configureTestingModule({
      providers: [{ provide: FilteringFormRendererContext, useValue: context }]
    });
    return TestBed.runInInjectionContext(() => new PickerFilterComponent());
  };

  it('offers the values of the column', () => {
    expect(create().options).toEqual(['Calculations', 'Utilities']);
  });

  it('applies the picked value as a string predicate, so the grid shows a filter chip', () => {
    const picker = create();
    picker.selected = 'Utilities';
    picker.apply();
    expect(context.applyFilter).toHaveBeenCalledWith({ filterPredicate: 'Utilities' });
  });

  it('starts with the value that is already applied', () => {
    const picker = create({ filterPredicate: 'Utilities' });
    picker.ngOnInit();
    expect(picker.selected).toBe('Utilities');
  });

  it('applies on Enter only with a value, and resets on Escape', () => {
    const picker = create();
    const event = { stopPropagation: jasmine.createSpy() } as unknown as Event;
    picker.onEnterKeyUp(event);
    expect(context.applyFilter).not.toHaveBeenCalled();
    picker.selected = 'Utilities';
    picker.onEnterKeyUp(event);
    expect(context.applyFilter).toHaveBeenCalled();
    picker.onEscapeKeyDown(event);
    expect(context.resetFilter).toHaveBeenCalled();
  });

  it('resets the filter and the picked value', () => {
    const picker = create();
    picker.selected = 'Utilities';
    picker.reset();
    expect(picker.selected).toBe('');
    expect(context.resetFilter).toHaveBeenCalled();
  });
});
