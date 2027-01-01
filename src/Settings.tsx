import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Checkbox,
  FormControlLabel,
  MenuItem,
  Snackbar,
  TextField,
} from '@mui/material';
import { supabase } from './data';
import { ClinicLogo, type Clinic } from './clinic';
import {
  DAY_NAMES,
  HALF_HOURS,
  REMINDER_HOURS,
  hoursSummary,
  reminderSummary,
  type Data,
  type Hours,
} from './domain';
import ColorPalette from './ColorPalette';
import { setBrand, type BrandColors } from './brand';
import PageEditor from './PageEditor';
import ReminderLog from './ReminderLog';
const LOGO_TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};
const BUCKET = 'clinic-assets';
export default function Settings({
  demo,
  clinic,
  data,
  onChange,
}: {
  demo: boolean;
  clinic: Clinic;
  data: Data;
  onChange: (clinic: Clinic) => void;
}) {
  const [name, setName] = useState(clinic.name),
    [address, setAddress] = useState(clinic.address),
    [hours, setHours] = useState<Hours>(clinic.hours),
    [reminders, setReminders] = useState(clinic.reminder_hours),
    [colors, setColors] = useState<BrandColors>({
      primary: clinic.color_primary ?? null,
      accent: clinic.color_accent ?? null,
    }),
    [logo, setLogo] = useState<File | null>(null),
    [preview, setPreview] = useState(clinic.logo_url),
    [removeLogo, setRemoveLogo] = useState(false),
    [designing, setDesigning] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState('');
  const full = clinic.plan === 'completo';
  const blob = useRef('');
  // Release the last local preview on unmount, unless demo mode kept it as the logo.
  useEffect(
    () => () => {
      if (blob.current && !demo) URL.revokeObjectURL(blob.current);
    },
    [demo],
  );
  // Colors are previewed on the whole app; leaving without saving restores the stored ones.
  useEffect(() => setBrand(colors.primary, colors.accent), [colors]);
  const stored = useRef(clinic);
  stored.current = clinic;
  useEffect(
    () => () =>
      setBrand(stored.current.color_primary, stored.current.color_accent),
    [],
  );
  function pick(file?: File) {
    setError('');
    if (!file) return;
    if (!LOGO_TYPES[file.type])
      return setError('El logo debe ser una imagen PNG, JPG o WebP.');
    if (file.size > 1024 * 1024)
      return setError('El logo no puede superar 1 MB.');
    if (blob.current && !demo) URL.revokeObjectURL(blob.current);
    blob.current = URL.createObjectURL(file);
    setPreview(blob.current);
    setLogo(file);
    setRemoveLogo(false);
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const next = { name: name.trim(), address: address.trim() };
    if (next.name.length < 2 || next.name.length > 80)
      return setError('El nombre debe tener entre 2 y 80 caracteres.');
    if (next.address.length > 200)
      return setError('La dirección no puede superar 200 caracteres.');
    const wrong = hours.findIndex((h) => h && h.open >= h.close);
    if (wrong >= 0)
      return setError(
        DAY_NAMES[wrong] + ': la hora de cierre debe ser posterior a la de apertura.',
      );
    // Only send hours when they changed, so the form still works before the hours migration.
    const hoursChanged = JSON.stringify(hours) !== JSON.stringify(clinic.hours);
    const remindersChanged =
      reminderSummary(reminders) !== reminderSummary(clinic.reminder_hours);
    const palette = {
      color_primary: colors.primary,
      color_accent: colors.accent,
    };
    const colorsChanged =
      colors.primary !== (clinic.color_primary ?? null) ||
      colors.accent !== (clinic.color_accent ?? null);
    setBusy(true);
    try {
      let logo_url = removeLogo ? null : clinic.logo_url;
      if (demo) {
        // Demo mode keeps the logo in memory only; it disappears on reload.
        if (logo) logo_url = preview;
      } else {
        if (logo) {
          // A new file name per upload avoids stale cached logos.
          const path = clinic.id + '/logo-' + Date.now() + '.' + LOGO_TYPES[logo.type];
          const { error: uploadError } = await supabase!.storage
            .from(BUCKET)
            .upload(path, logo, { contentType: logo.type });
          if (uploadError)
            throw Error('No se pudo subir el logo: ' + uploadError.message);
          logo_url = supabase!.storage.from(BUCKET).getPublicUrl(path)
            .data.publicUrl;
        }
        const { error: saveError } = await supabase!
          .from('clinics')
          .update({
            ...next,
            logo_url,
            ...(hoursChanged ? { hours } : {}),
            ...(remindersChanged ? { reminder_hours: reminders } : {}),
            ...(colorsChanged ? palette : {}),
          })
          .eq('id', clinic.id);
        if (saveError)
          throw Error(
            saveError.code === '42501'
              ? 'Solo un administrador puede cambiar los datos de la clínica.'
              : 'No se pudieron guardar los cambios: ' + saveError.message,
          );
        const previous = clinic.logo_url?.split('/' + BUCKET + '/')[1];
        if (previous && clinic.logo_url !== logo_url)
          await supabase!.storage.from(BUCKET).remove([previous]);
      }
      onChange({
        ...clinic,
        ...next,
        ...palette,
        logo_url,
        hours,
        reminder_hours: reminders,
      });
      setLogo(null);
      setRemoveLogo(false);
      setPreview(logo_url);
      setNotice('Datos de la clínica actualizados.');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
    <section className="panel settings-panel">
      <form onSubmit={save}>
        <div className="settings-logo">
          <span className="clinic-icon settings-logo-preview">
            <ClinicLogo
              clinic={{ ...clinic, logo_url: removeLogo ? null : preview }}
            />
          </span>
          <div>
            <b>Logo</b>
            <p className="muted">PNG, JPG o WebP, hasta 1 MB. Mejor si es cuadrado.</p>
            <Button component="label" disabled={busy}>
              Elegir imagen
              <input
                hidden
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  pick(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </Button>
            {(preview || logo) && !removeLogo && (
              <Button
                color="inherit"
                disabled={busy}
                onClick={() => {
                  setLogo(null);
                  setRemoveLogo(true);
                }}
              >
                Quitar logo
              </Button>
            )}
          </div>
        </div>
        <div className="form-grid">
          <TextField
            label="Nombre de la veterinaria"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            slotProps={{ htmlInput: { minLength: 2, maxLength: 80 } }}
          />
          <TextField
            label="Dirección"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Av. Ejemplo 123, Miraflores, Lima"
            slotProps={{ htmlInput: { maxLength: 200 } }}
          />
        </div>
        <p className="muted">
          {full
            ? 'El nombre y la dirección aparecen en la página pública y en el recordatorio de WhatsApp.'
            : 'El nombre y la dirección aparecen en los recibos y en la historia clínica.'}
        </p>
        {full && clinic.slug && (
          <p className="muted">
            Tu página de reservas, para compartir con tus clientes:{' '}
            <a href={'/c/' + clinic.slug} target="_blank" rel="noopener">
              {location.origin}/c/{clinic.slug}
            </a>
          </p>
        )}
        {full && (
          <>
            <h2 className="settings-subtitle">Página web</h2>
            <p className="muted">
              Elige entre 5 diseños y cambia la foto principal y los textos de
              tu página pública escribiendo directamente sobre ella.
            </p>
            <Button variant="outlined" onClick={() => setDesigning(true)}>
              Diseñar página web
            </Button>
          </>
        )}
        <ColorPalette value={colors} onChange={setColors} />
        <h2 className="settings-subtitle">Horario de atención</h2>
        <p className="muted">
          Define los días y horas en que se pueden agendar citas de 30
          minutos. La última cita
          empieza 30 minutos antes del cierre. Las citas ya agendadas no se
          modifican.
        </p>
        <div className="hours-grid">
          {DAY_NAMES.map((dayName, i) => {
            const h = hours[i];
            const set = (value: Hours[number]) =>
              setHours((all) => all.map((x, j) => (j === i ? value : x)));
            return (
              <div className="hours-row" key={dayName}>
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={!!h}
                      onChange={(e) =>
                        set(
                          e.target.checked
                            ? { open: '09:00', close: '18:00' }
                            : null,
                        )
                      }
                    />
                  }
                  label={dayName}
                />
                {h ? (
                  <>
                    <TextField
                      select
                      label="Abre"
                      value={h.open}
                      onChange={(e) => set({ ...h, open: e.target.value })}
                    >
                      {HALF_HOURS.map((t) => (
                        <MenuItem key={t} value={t}>
                          {t}
                        </MenuItem>
                      ))}
                    </TextField>
                    <TextField
                      select
                      label="Cierra"
                      value={h.close}
                      onChange={(e) => set({ ...h, close: e.target.value })}
                    >
                      {HALF_HOURS.map((t) => (
                        <MenuItem key={t} value={t}>
                          {t}
                        </MenuItem>
                      ))}
                    </TextField>
                  </>
                ) : (
                  <span className="muted hours-closed">Cerrado</span>
                )}
              </div>
            );
          })}
        </div>
        <p className="muted">Resumen: {hoursSummary(hours)}</p>
        {full ? (
          <>
        <h2 className="settings-subtitle">Recordatorios por WhatsApp</h2>
        <p className="muted">
          Marca cuántas horas antes de la cita se avisa al cliente. Puedes
          elegir varias: se envía un mensaje por cada una, solo a quienes lo
          autorizaron.
        </p>
        {!demo &&
          (clinic.whatsapp === null ? (
            <Alert severity="warning" sx={{ my: 1 }}>
              Tu clínica todavía no tiene un número de WhatsApp conectado, así
              que no se envían recordatorios.{' '}
              <a href="/contacto.html" target="_blank" rel="noopener">
                Contactar a VetCare
              </a>
            </Alert>
          ) : (
            clinic.whatsapp?.phone && (
              <p className="muted">
                Los mensajes salen del número {clinic.whatsapp.phone}. Para
                cambiarlo, contacta a VetCare.
              </p>
            )
          ))}
        <div className="reminder-options">
          {REMINDER_HOURS.map((h) => (
            <FormControlLabel
              key={h}
              control={
                <Checkbox
                  checked={reminders.includes(h)}
                  onChange={(e) =>
                    setReminders((all) =>
                      e.target.checked
                        ? [...all, h].sort((a, b) => b - a)
                        : all.filter((x) => x !== h),
                    )
                  }
                />
              }
              label={h + (h === 1 ? ' hora antes' : ' horas antes')}
            />
          ))}
        </div>
        <p className="muted">
          {reminders.length
            ? 'Hasta ' +
              reminders.length +
              (reminders.length === 1 ? ' mensaje' : ' mensajes') +
              ' por cita: ' +
              reminderSummary(reminders) +
              '. Los de 3 horas o más que caigan entre las 21:00 y las 07:00 salen a las 07:00.'
            : 'Sin marcar ninguna, no se envían recordatorios.'}
        </p>
          </>
        ) : (
          <p className="muted">
            Los recordatorios por WhatsApp y la página de reservas están en el
            plan Completo.{' '}
            <a href="/contacto.html?plan=completo" target="_blank" rel="noopener">
              Pedir información
            </a>
          </p>
        )}
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}
        <Button type="submit" variant="contained" disabled={busy}>
          {busy ? 'Guardando…' : 'Guardar cambios'}
        </Button>
      </form>
      <Snackbar
        open={!!notice}
        autoHideDuration={4000}
        onClose={() => setNotice('')}
        message={notice}
      />
    </section>
    {designing && (
      <PageEditor
        demo={demo}
        clinic={clinic}
        data={data}
        onChange={onChange}
        onClose={() => setDesigning(false)}
      />
    )}
    {full && <ReminderLog demo={demo} />}
    </>
  );
}
