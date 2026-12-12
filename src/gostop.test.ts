import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DECK, score } from './gostop.ts';

test('deck has 48 unique cards', () => {
  assert.equal(DECK.length, 48);
  assert.equal(new Set(DECK.map((c) => c.id)).size, 48);
});

test('gwang tiers', () => {
  assert.equal(score(['01-gwang', '03-gwang', '08-gwang']).total, 3);
  assert.equal(score(['01-gwang', '03-gwang', '12-gwang']).total, 2);
  assert.equal(score(['01-gwang', '03-gwang', '08-gwang', '12-gwang']).total, 4);
  assert.equal(score(['01-gwang', '03-gwang', '08-gwang', '11-gwang', '12-gwang']).total, 15);
});

test('godori + animals', () => {
  // 3 birds = 5, plus 5 animals = 1
  assert.equal(score(['02-yeol', '04-yeol', '08-yeol', '05-yeol', '06-yeol']).total, 6);
});

test('ribbon sets and count', () => {
  assert.equal(score(['01-tti', '02-tti', '03-tti']).total, 3);
  // hongdan 3 + chodan 3 + 6 ribbons = 2
  assert.equal(score(['01-tti', '02-tti', '03-tti', '04-tti', '05-tti', '07-tti']).total, 8);
});

test('pi with ssangpi', () => {
  const pis = ['01-pi1', '01-pi2', '02-pi1', '02-pi2', '03-pi1', '03-pi2', '04-pi1', '04-pi2'];
  assert.equal(score(pis).total, 0); // 8
  assert.equal(score([...pis, '11-ssangpi']).total, 1); // 10
  assert.equal(score([...pis, '11-ssangpi', '12-ssangpi']).total, 3); // 12
});

test('sake cup goes wherever it scores more', () => {
  const pis = ['01-pi1', '01-pi2', '02-pi1', '02-pi2', '03-pi1', '03-pi2', '04-pi1', '04-pi2'];
  const r = score([...pis, '09-yeol']);
  assert.equal(r.total, 1); // 8 + 2 = 10 pi
  const animals = score(['02-yeol', '04-yeol', '05-yeol', '06-yeol', '09-yeol']);
  assert.equal(animals.total, 1); // stays an animal: 5 yeol
});

test('unknown ids and duplicates are ignored', () => {
  assert.equal(score(['01-gwang', '01-gwang', 'bogus', '03-gwang', '08-gwang']).total, 3);
});
