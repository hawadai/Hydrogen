import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findingsOf, topicOf } from '../src/services/photo/companies.ts';

const EMPTY = { tags: { coordinates: null, places: [] }, words: null, guess: null, objects: null };

test('a photo that gives nothing away gives companies nothing', () => {
  assert.deepEqual(findingsOf(EMPTY), []);
  assert.deepEqual(findingsOf({ ...EMPTY, objects: [{ name: 'espresso', score: 0.1 }] }), []);
  assert.deepEqual(findingsOf({ ...EMPTY, tags: { places: [], coordinates: { lat: 0, lon: 0, placeholder: true } } }), []);
});

test('only what was found is listed', () => {
  const list = findingsOf({
    tags: { coordinates: { lat: 27.7172, lon: 85.324, placeholder: false }, places: ['Kathmandu'], camera: 'Pixel 9', serial: '123' },
    words: { lines: ['MOMO HOUSE', 'OPEN'], places: [] }, guess: null, objects: [{ name: 'espresso', score: 0.6 }],
  });
  assert.deepEqual(list.map((f) => f.kind), ['where', 'device', 'identity', 'words', 'object']);
  assert.equal(list[0].value, '27.71720, 85.32400, Kathmandu');
  assert.deepEqual(list[4], { kind: 'object', value: 'espresso', topic: 'food' });
});

test('object names go to the right kind of advert, and unknown ones to none', () => {
  const cases = { 'golden retriever': 'pets', 'cheeseburger': 'food', 'mountain bike, all-terrain bike': 'vehicle', 'notebook, notebook computer': 'tech', 'running shoe': 'sport', 'stupa, tope': 'travel', 'studio couch, day bed': 'home', 'jean, blue jean, denim': 'fashion' };
  for (const [name, topic] of Object.entries(cases)) assert.equal(topicOf(name), topic, name);
  for (const name of ['cabbage butterfly', 'orangutan, orang', 'potpie', 'screwdriver', 'web site']) assert.equal(topicOf(name), null, name);
});
