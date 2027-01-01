// Datos de ventas: completa al menos uno. El botón del que quede vacío no se muestra.
const WHATSAPP = '51961659126'; // con código de país y solo números, por ejemplo 51987654321
const CORREO = '';

const form = document.getElementById('contacto');
const aviso = document.getElementById('aviso');
const plan = new URLSearchParams(location.search).get('plan');
for (const r of form.elements.plan) if (plan && r.dataset.plan === plan) r.checked = true;
const boton = (canal) => form.querySelector(`button[value=${canal}]`);
boton('whatsapp').hidden = !WHATSAPP;
boton('correo').hidden = !CORREO;
if (!WHATSAPP && !CORREO) aviso.textContent = 'El contacto todavía no está disponible.';
form.addEventListener('submit', (e) => {
  e.preventDefault();
  const canal = e.submitter?.value || (WHATSAPP ? 'whatsapp' : 'correo');
  if (!(canal === 'whatsapp' ? WHATSAPP : CORREO)) return;
  const d = new FormData(form);
  const v = (k) => String(d.get(k)).trim();
  if (!v('nombre') || !v('clinica')) {
    aviso.textContent = 'Escribe tu nombre y el de la clínica.';
    return;
  }
  aviso.textContent = '';
  const texto =
    `Hola, soy ${v('nombre')}, de ${v('clinica')}. Quiero información sobre VetCare.\n` +
    `Plan: ${v('plan')}` +
    (v('mensaje') ? `\n${v('mensaje')}` : '');
  location.href =
    canal === 'whatsapp'
      ? `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(texto)}`
      : `mailto:${CORREO}?subject=${encodeURIComponent('Información sobre VetCare')}&body=${encodeURIComponent(texto)}`;
});
