import { Button } from '@mui/material';
import { COLOR_PRESETS, DEFAULT_COLORS, mainColors, type BrandColors } from './brand';
export default function ColorPalette({
  value,
  onChange,
}: {
  value: BrandColors;
  onChange: (value: BrandColors) => void;
}) {
  const primary = value.primary || DEFAULT_COLORS.primary,
    accent = value.accent || DEFAULT_COLORS.accent;
  const same = (p: { primary: string; accent: string }) =>
    p.primary === primary && p.accent === accent;
  // The original palette is stored as "no custom colors".
  const set = (p: { primary: string; accent: string }) =>
    onChange(
      p.primary === DEFAULT_COLORS.primary && p.accent === DEFAULT_COLORS.accent
        ? { primary: null, accent: null }
        : p,
    );
  const painted = mainColors(value, false);
  const adjusted = painted.primary !== primary || painted.accent !== accent;
  return (
    <>
      <h2 className="settings-subtitle">Colores</h2>
      <p className="muted">
        Elige una combinación o crea la tuya. La ves aplicada al instante y se
        guarda para todo el equipo con «Guardar cambios».
      </p>
      <div className="palette" role="group" aria-label="Combinaciones de colores">
        {COLOR_PRESETS.map((p) => (
          <button
            type="button"
            key={p.name}
            className="palette-option"
            aria-pressed={same(p)}
            onClick={() => set(p)}
          >
            <span className="palette-swatch" aria-hidden="true">
              <i style={{ background: p.primary }} />
              <i style={{ background: p.accent }} />
            </span>
            {p.name}
          </button>
        ))}
      </div>
      <div className="palette-custom">
        <label>
          <input
            type="color"
            value={primary}
            onChange={(e) => set({ primary: e.target.value, accent })}
          />
          Color principal
        </label>
        <label>
          <input
            type="color"
            value={accent}
            onChange={(e) => set({ primary, accent: e.target.value })}
          />
          Color de acento
        </label>
        {(value.primary || value.accent) && (
          <Button color="inherit" onClick={() => set(DEFAULT_COLORS)}>
            Restablecer colores
          </Button>
        )}
      </div>
      {adjusted && (
        <p className="muted">
          Ese color es muy claro para leer texto encima, así que se muestra un
          poco más oscuro.
        </p>
      )}
    </>
  );
}
