// "+51987654321" -> "+51 987 654 321"; other countries stay as stored.
export const showPhone = (phone: string) =>
  phone.replace(/^(\+51)(\d{3})(\d{3})(\d{3})$/, '$1 $2 $3 $4');
// Contact card (vCard 3.0): phones open it straight in their contacts app.
export function contactCard(name: string, phone: string) {
  const text = name.replace(/[\r\n]+/g, ' ').replace(/[\\;,]/g, '\\$&');
  return [
    'BEGIN:VCARD',
    'VERSION:3.0',
    'N:;' + text + ';;;',
    'FN:' + text,
    'ORG:' + text,
    'TEL;TYPE=CELL:' + phone,
    'END:VCARD',
    '',
  ].join('\r\n');
}
export const chatLink = (phone: string, message: string) =>
  'https://wa.me/' + phone.replace(/\D/g, '') + '?text=' + encodeURIComponent(message);
