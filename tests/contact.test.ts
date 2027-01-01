import test from 'node:test';
import assert from 'node:assert/strict';
import { chatLink, contactCard, showPhone } from '../src/contact.ts';
test('contact card, chat link and phone of a clinic', () => {
  const card = contactCard('Patitas, Gatos; y\nmás', '+51900000000');
  assert.ok(card.includes('FN:Patitas\\, Gatos\\; y más\r\n'));
  assert.ok(card.includes('TEL;TYPE=CELL:+51900000000\r\nEND:VCARD\r\n'));
  assert.equal(chatLink('+51900000000', '¿Hola & qué?'), 'https://wa.me/51900000000?text=%C2%BFHola%20%26%20qu%C3%A9%3F');
  assert.equal(showPhone('+51987654321'), '+51 987 654 321');
  assert.equal(showPhone('+14155550123'), '+14155550123');
});
