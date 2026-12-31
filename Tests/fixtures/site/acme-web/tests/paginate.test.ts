import assert from 'node:assert/strict';
import { paginate } from '../src/lib/paginate.ts';

export const suite = 'paginate';

const rows = Array.from({ length: 45 }, (_, index) => index + 1);

export const tests = {
  'returns the first page'() {
    assert.deepEqual(paginate(rows, 1).items.slice(0, 3), [1, 2, 3]);
  },
  'counts the pages'() {
    assert.equal(paginate(rows, 1).pages, 3);
  },
  'clamps a page past the end'() {
    assert.equal(paginate(rows, 7).page, 3);
  },
};
