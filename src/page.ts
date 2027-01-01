// Texts of a clinic's public page. They are stored as pieces of text with marks, never as HTML:
// the page shares its origin with the system, so clinic code could steal a session.
export type Run = { t: string; b?: 1; i?: 1; a?: 1 }; // bold, italic, accent color
export type PageTexts = Partial<Record<PageKey, Run[]>> & { design?: PageDesign };
// Ready-made designs (designs.css). They change the layout, never the texts nor the photo.
export const PAGE_DESIGNS = {
  clasico: { name: 'Clásico', about: 'Texto a la izquierda y foto con curvas.' },
  portada: { name: 'Portada', about: 'Tu foto ocupa todo el inicio.' },
  moderno: { name: 'Moderno', about: 'Foto y bloque con tu color principal.' },
  elegante: { name: 'Elegante', about: 'Centrado, con letra clásica.' },
  alegre: { name: 'Alegre', about: 'Foto redonda y formas suaves.' },
};
export type PageDesign = keyof typeof PAGE_DESIGNS;
export const pageDesign = (texts: PageTexts | null | undefined): PageDesign =>
  texts?.design && Object.hasOwn(PAGE_DESIGNS, texts.design) ? texts.design : 'clasico';
type Field = {
  label: string;
  max: number;
  text: Run[];
  lines?: boolean; // line breaks allowed
  rich?: boolean; // bold, italic and accent allowed
  required?: boolean; // empty goes back to the original text; the others are hidden
};
const plain = (t: string): Run[] => (t ? [{ t }] : []);
export const PAGE_FIELDS = {
  tag: { label: 'Frase superior', max: 60, text: plain('CERCA DE TI. CERCA DE ELLOS.') },
  title: {
    label: 'Título',
    max: 90,
    lines: true,
    rich: true,
    required: true,
    text: [{ t: 'Son familia.\nSu cuidado,\n' }, { t: 'también lo es.', a: 1 }],
  },
  intro: {
    label: 'Presentación',
    max: 400,
    lines: true,
    rich: true,
    text: plain(
      'Medicina veterinaria con atención cercana, desde su primera vacuna hasta cada nueva etapa de su vida.',
    ),
  },
  cta: { label: 'Botón principal', max: 40, required: true, text: plain('Agenda su próxima visita') },
  caption: { label: 'Nota del botón', max: 80, text: plain('Reserva en línea · Sin llamadas ni esperas') },
  noteTitle: { label: 'Título sobre la foto', max: 40, text: plain('Atención con cariño') },
  noteText: { label: 'Texto sobre la foto', max: 60, text: plain('En cada etapa de su vida') },
  servicesTag: { label: 'Frase de servicios', max: 60, text: plain('BIENESTAR EN CADA ETAPA') },
  servicesTitle: {
    label: 'Título de servicios',
    max: 90,
    rich: true,
    text: plain('Todo comienza con un buen cuidado.'),
  },
  servicesSide: { label: 'Nota de servicios', max: 80, text: plain('Para perros, gatos y sus familias.') },
  aboutTitle: { label: 'Título de la sección propia', max: 90, rich: true, text: [] },
  aboutText: { label: 'Texto de la sección propia', max: 2000, lines: true, rich: true, text: [] },
  bannerTitle: { label: 'Título de reservas', max: 90, rich: true, text: plain('Su próxima visita empieza aquí.') },
  bannerText: {
    label: 'Texto de reservas',
    max: 200,
    text: plain('Nuestro asistente te ayuda a encontrar un horario, paso a paso.'),
  },
  bannerCta: { label: 'Botón de reservas', max: 40, required: true, text: plain('Conversar y reservar') },
  contactText: {
    label: 'Texto de contacto',
    max: 300,
    lines: true,
    rich: true,
    text: plain(
      'Agréganos a tus contactos: desde este número te recordaremos tus citas y puedes escribirnos cuando lo necesites.',
    ),
  },
} satisfies Record<string, Field>;
export type PageKey = keyof typeof PAGE_FIELDS;
export const fieldOf = (key: PageKey): Field => PAGE_FIELDS[key];
export const textOf = (runs: Run[]) => runs.map((r) => r.t).join('');
// Keeps only what the field allows: known marks, its length, its line breaks.
export function cleanRuns(value: unknown, field: Field): Run[] {
  if (!Array.isArray(value)) return [];
  let left = field.max;
  const out: Run[] = [];
  for (const r of value as Partial<Run>[]) {
    if (!r || typeof r.t !== 'string' || left <= 0) continue;
    let t = r.t.replace(/\r/g, '').replace(/\u00a0/g, ' ');
    if (!field.lines) t = t.replace(/\n+/g, ' ');
    t = t.slice(0, left);
    if (!t) continue;
    left -= t.length;
    const run: Run = { t };
    if (field.rich) {
      if (r.b) run.b = 1;
      if (r.i) run.i = 1;
      if (r.a) run.a = 1;
    }
    const last = out[out.length - 1];
    if (last && last.b === run.b && last.i === run.i && last.a === run.a) last.t += t;
    else out.push(run);
  }
  while (out.length) {
    const last = out[out.length - 1];
    last.t = last.t.replace(/\s+$/, '');
    if (last.t) break;
    out.pop();
  }
  return out;
}
// Text to show: the clinic's, or the original one when it was never changed.
export function pageText(texts: PageTexts | null | undefined, key: PageKey): Run[] {
  const field = fieldOf(key);
  const own = texts && Array.isArray(texts[key]) ? cleanRuns(texts[key], field) : null;
  return own && (own.length || !field.required) ? own : field.text;
}
// Only what differs from the original is stored.
export function pageChanges(texts: PageTexts): PageTexts {
  const out: PageTexts = {};
  const design = pageDesign(texts);
  if (design !== 'clasico') out.design = design;
  for (const key of Object.keys(PAGE_FIELDS) as PageKey[]) {
    const now = pageText(texts, key);
    if (JSON.stringify(now) !== JSON.stringify(fieldOf(key).text)) out[key] = now;
  }
  return out;
}
