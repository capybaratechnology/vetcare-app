import test from 'node:test';
import assert from 'node:assert/strict';
import { PAGE_FIELDS, cleanRuns, fieldOf, pageChanges, pageDesign, pageText, textOf, type PageKey } from '../src/page.ts';
const keys = Object.keys(PAGE_FIELDS) as PageKey[];
test('original texts fit their own limits and are not stored', () => {
  for (const k of keys) assert.deepEqual(cleanRuns(fieldOf(k).text, fieldOf(k)), fieldOf(k).text, k);
  assert.deepEqual(pageChanges({}), {});
  assert.deepEqual(pageChanges({ tag: [{ t: 'CERCA DE TI. ' }, { t: 'CERCA DE ELLOS.' }] }), {});
});
test('stored texts are reduced to what each field allows', () => {
  const dirty = [{ t: '<img onerror=x>', b: 1, href: 'x' }, { t: 5 }, null, { t: '\nhola  ' }];
  assert.deepEqual(cleanRuns(dirty, fieldOf('intro')), [{ t: '<img onerror=x>', b: 1 }, { t: '\nhola' }]);
  assert.deepEqual(cleanRuns(dirty, fieldOf('tag')), [{ t: '<img onerror=x> hola' }]);
  assert.equal(textOf(cleanRuns([{ t: 'x'.repeat(500) }], fieldOf('tag'))).length, 60);
  assert.deepEqual(cleanRuns('hola', fieldOf('tag')), []);
});
test('an empty text is hidden unless the page needs it', () => {
  assert.deepEqual(pageText({ tag: [] }, 'tag'), []);
  assert.deepEqual(pageChanges({ tag: [], cta: [] }), { tag: [] });
  assert.equal(textOf(pageText({ cta: [{ t: '  ' }] }, 'cta')), 'Agenda su próxima visita');
});
test('the design is stored only when it is a known one and not the original', () => {
  assert.deepEqual(pageChanges({ design: 'portada' }), { design: 'portada' });
  assert.deepEqual(pageChanges({ design: 'clasico' }), {});
  for (const bad of ['x" onload', 'toString', 5]) assert.equal(pageDesign({ design: bad as never }), 'clasico');
});
