import type { ReactNode } from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import { PAGE_DESIGNS, type PageDesign } from './page';
const main = 'var(--c-176b55)',
  accent = 'var(--c-197356)',
  pale = 'var(--c-e7f3ee)',
  photo = 'var(--c-9fb3a7)',
  grey = 'var(--c-cae2d7)';
const bar = (x: number, y: number, w: number, h: number, fill: string, rx = 2) => (
  <rect x={x} y={y} width={w} height={h} rx={rx} fill={fill} />
);
// Small drawings with the clinic's colors.
const SKETCH: Record<PageDesign, ReactNode> = {
  clasico: (
    <>
      {bar(14, 30, 62, 9, main)}
      {bar(14, 44, 48, 9, accent)}
      {bar(14, 62, 66, 4, grey)}
      {bar(14, 76, 36, 11, main, 4)}
      <path d="M120 18h54a8 8 0 0 1 8 8v50a24 24 0 0 1-24 24h-54a8 8 0 0 1-8-8V42a24 24 0 0 1 24-24z" fill={photo} />
    </>
  ),
  portada: (
    <>
      {bar(0, 14, 200, 90, photo, 0)}
      {bar(0, 14, 200, 90, 'rgb(8 12 28 / 62%)', 0)}
      {bar(14, 34, 84, 9, '#fff')}
      {bar(14, 48, 64, 9, '#fff')}
      {bar(14, 65, 76, 4, '#ffffffb0')}
      {bar(14, 78, 38, 11, main, 4)}
    </>
  ),
  moderno: (
    <>
      <rect x="12" y="16" width="176" height="86" rx="9" fill={main} />
      <path d="M21 16h67v86H21a9 9 0 0 1-9-9V25a9 9 0 0 1 9-9z" fill={photo} />
      {bar(102, 36, 62, 8, '#fff')}
      {bar(102, 49, 46, 8, '#fff')}
      {bar(102, 65, 66, 4, '#ffffffb0')}
      {bar(102, 78, 36, 11, '#fff', 4)}
    </>
  ),
  elegante: (
    <>
      {bar(50, 16, 100, 8, main, 0)}
      {bar(66, 28, 68, 8, accent, 0)}
      {bar(80, 42, 40, 9, main, 1)}
      {bar(16, 58, 168, 46, photo, 1)}
    </>
  ),
  alegre: (
    <>
      <path d="M0 0h200v84a20 20 0 0 1-20 20H20A20 20 0 0 1 0 84z" fill={pale} />
      {bar(14, 28, 66, 10, main, 5)}
      {bar(14, 43, 50, 10, accent, 5)}
      {bar(14, 60, 66, 4, grey)}
      {bar(14, 74, 40, 12, main, 6)}
      <circle cx="145" cy="52" r="38" fill={photo} stroke="#fff" strokeWidth="5" />
    </>
  ),
};
export default function DesignPicker({
  value,
  onPick,
  onClose,
}: {
  value: PageDesign;
  onPick: (design: PageDesign) => void;
  onClose: () => void;
}) {
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>Elige un diseño</DialogTitle>
      <DialogContent>
        <p className="muted">
          Cambia la forma de la página con tus colores. Tus textos y tu foto se
          conservan, y puedes seguir editándolos.
        </p>
        <div className="design-options">
          {(Object.keys(PAGE_DESIGNS) as PageDesign[]).map((key) => (
            <button
              key={key}
              type="button"
              className="design-option"
              aria-pressed={key === value}
              onClick={() => onPick(key)}
            >
              <svg viewBox="0 0 200 110" aria-hidden="true">
                {SKETCH[key]}
              </svg>
              <b>{PAGE_DESIGNS[key].name}</b>
              <small>{PAGE_DESIGNS[key].about}</small>
            </button>
          ))}
        </div>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancelar</Button>
      </DialogActions>
    </Dialog>
  );
}
