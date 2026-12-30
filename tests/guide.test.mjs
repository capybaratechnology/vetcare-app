import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { canAccess } from '../src/access.ts';
const html = readFileSync(new URL('../public/guia.html', import.meta.url), 'utf8');
const modules = {
  resumen: 'Resumen',
  citas: 'Citas',
  clientes: 'Clientes',
  mascotas: 'Mascotas',
  historial: 'Historial médico',
  controles: 'Vacunas y tratamientos',
  caja: 'Caja',
  gastos: 'Gastos',
  reportes: 'Reportes',
  servicios: 'Servicios',
  configuracion: 'Configuración',
  usuarios: 'Usuarios',
};
test('the user guide shows each role exactly the modules it can open', () => {
  for (const [id, page] of Object.entries(modules))
    for (const tag of [`<section id="${id}"`, `<a href="#${id}"`]) {
      const attrs = html.split(tag)[1]?.split('>')[0];
      assert.notEqual(attrs, undefined, tag);
      const roles = attrs.match(/data-roles="([^"]+)"/)?.[1].split(' ');
      for (const role of ['admin', 'vet', 'reception'])
        assert.equal(!roles || roles.includes(role), canAccess(role, page), `${tag} ${role}`);
    }
});
test('every internal link of the guide has a target', () => {
  for (const [, id] of html.matchAll(/href="#([^"]+)"/g))
    assert.ok(html.includes(`id="${id}"`), id);
});
test('every screenshot of the guide exists and none is left unused', () => {
  const used = [...html.matchAll(/<img src="\/guia\/([^"]+)"/g)].map((m) => m[1]);
  const files = readdirSync(new URL('../public/guia/', import.meta.url));
  assert.ok(used.length);
  assert.deepEqual([...new Set(used)].sort(), files.sort());
});
