import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Chip } from '@mui/material';
import { supabase } from './data';
import { clock, dateLabel, reminderLabels } from './domain';
type Entry = {
  id: string;
  starts_at: string;
  hours_before: number;
  phone: string;
  state: string;
  error: string | null;
  updated_at: string;
  appointments: {
    pets: { name: string; clients: { name: string } | null } | null;
  } | null;
};
const when = (iso: string) => dateLabel(iso) + ' · ' + clock(iso);
const COLORS: Record<string, 'success' | 'error' | 'warning' | 'default'> = {
  accepted: 'success',
  failed: 'error',
  uncertain: 'warning',
};
// Last WhatsApp reminders and whether the automatic job is running.
export default function ReminderLog({ demo }: { demo: boolean }) {
  const [rows, setRows] = useState<Entry[] | null>(null),
    [checked, setChecked] = useState<string | null>(null),
    [stopped, setStopped] = useState(false),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    if (demo) return;
    setBusy(true);
    const [log, worker] = await Promise.all([
      supabase!
        .from('reminder_log')
        .select(
          'id,starts_at,hours_before,phone,state,error,updated_at,appointments(pets(name,clients(name)))',
        )
        .order('updated_at', { ascending: false })
        .limit(50),
      supabase!.from('reminder_worker').select('checked_at').maybeSingle(),
    ]);
    setBusy(false);
    if (log.error || worker.error)
      return setError(
        'No se pudo cargar el historial de envíos: ' +
          (log.error || worker.error)!.message,
      );
    setError('');
    setRows(log.data as unknown as Entry[]);
    const at = worker.data?.checked_at ?? null;
    setChecked(at);
    setStopped(!at || Date.now() - new Date(at).getTime() > 5 * 60000);
  }, [demo]);
  useEffect(() => {
    void load();
  }, [load]);
  return (
    <section className="panel settings-panel reminder-log">
      <div className="reminder-log-head">
        <h2>Envíos de WhatsApp</h2>
        {!demo && (
          <Button onClick={() => void load()} disabled={busy}>
            {busy ? 'Cargando…' : 'Actualizar'}
          </Button>
        )}
      </div>
      {demo ? (
        <p className="muted">
          El modo demostración no envía mensajes. Aquí verás los últimos 50
          envíos con su resultado.
        </p>
      ) : error ? (
        <Alert severity="error">{error}</Alert>
      ) : (
        rows && (
          <>
            {stopped ? (
              <Alert severity="warning" sx={{ mb: 2 }}>
                {checked
                  ? 'El envío automático no se ejecuta desde el ' +
                    when(checked) +
                    '. Los recordatorios no están saliendo: avisa a soporte.'
                  : 'El envío automático todavía no se ha ejecutado. Espera un par de minutos y pulsa Actualizar.'}
              </Alert>
            ) : (
              <p className="muted">
                Envío automático funcionando. Última revisión: {when(checked!)}.
              </p>
            )}
            {rows.length ? (
              <ul>
                {rows.map((r) => {
                  const pet = r.appointments?.pets;
                  return (
                    <li key={r.id}>
                      <div>
                        <b>
                          {pet?.clients?.name || 'Cliente'} · {pet?.name || 'Mascota'}
                        </b>
                        <small>
                          {r.phone} · Cita: {when(r.starts_at)}
                        </small>
                        {r.error && <small>{r.error}</small>}
                      </div>
                      <div>
                        <Chip
                          size="small"
                          color={COLORS[r.state] || 'default'}
                          label={reminderLabels[r.state] || r.state}
                        />
                        <small>
                          {when(r.updated_at)} ({r.hours_before} h antes)
                        </small>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="muted">Todavía no hay envíos registrados.</p>
            )}
          </>
        )
      )}
      <p className="muted">
        «Aceptado por WhatsApp» significa que el servicio recibió el mensaje; no
        confirma que el cliente lo haya recibido o leído.
      </p>
    </section>
  );
}
