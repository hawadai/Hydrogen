import assert from 'node:assert/strict';
import { test } from 'node:test';
import { personalIn } from '../src/services/photo/personal.ts';

test('names the kinds of personal details in the words of a photo', () => {
  assert.deepEqual(personalIn(['Call 98-1234-5678', 'ram@example.com']), ['phone', 'email']);
  assert.deepEqual(personalIn(['4111 1111 1111 1111']), ['card']);
  assert.deepEqual(personalIn(['BA 2 CHA 4567']), ['plate']);
  assert.deepEqual(personalIn(['Citizenship 27-01-75-01234']), ['number']);
});

test('ordinary signs hold none', () => {
  assert.deepEqual(personalIn(['MOMO HOUSE', 'OPEN 10-7', 'Since 1998', 'Rs 1,200', 'Durbar Marg 44600']), []);
});
