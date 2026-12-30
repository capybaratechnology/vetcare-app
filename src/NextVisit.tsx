import { Checkbox, FormControlLabel, MenuItem, TextField } from '@mui/material';
import {
  freeTimes,
  hoursSummary,
  type Appointment,
  type Hours,
} from './domain';
export type NextVisitDraft = { day: string; time: string; reason: string };
// Optional block of the consultation and control forms: books the pet's next appointment on save.
export default function NextVisit({
  value,
  onChange,
  suggestedDay,
  suggestedReason,
  reasons,
  today,
  hours,
  appointments,
}: {
  value?: NextVisitDraft;
  onChange: (value?: NextVisitDraft) => void;
  suggestedDay: string;
  suggestedReason: string;
  reasons: string[];
  today: string;
  hours: Hours;
  appointments: Appointment[];
}) {
  const times = value?.day ? freeTimes(value.day, hours, appointments) : [];
  return (
    <div className="next-visit">
      <FormControlLabel
        control={
          <Checkbox
            checked={!!value}
            onChange={(e) =>
              onChange(
                e.target.checked
                  ? {
                      day: suggestedDay >= today ? suggestedDay : '',
                      time: '',
                      reason: suggestedReason,
                    }
                  : undefined,
              )
            }
          />
        }
        label="Agendar próxima cita"
      />
      {value && (
        <>
          <div className="form-pair">
            <TextField
              type="date"
              label="Fecha de la próxima cita"
              required
              value={value.day}
              onChange={(e) => {
                const day = e.target.value;
                const free = day ? freeTimes(day, hours, appointments) : [];
                onChange({
                  ...value,
                  day,
                  time: free.includes(value.time) ? value.time : '',
                });
              }}
              slotProps={{
                inputLabel: { shrink: true },
                htmlInput: { min: today },
              }}
            />
            <TextField
              select
              label="Hora disponible"
              required
              disabled={!times.length}
              value={times.includes(value.time) ? value.time : ''}
              onChange={(e) => onChange({ ...value, time: e.target.value })}
              slotProps={{ inputLabel: { shrink: true } }}
            >
              {times.map((t) => (
                <MenuItem key={t} value={t}>
                  {t}
                </MenuItem>
              ))}
            </TextField>
          </div>
          {value.day && !times.length && (
            <small className="overdue">
              No hay horarios disponibles ese día. Atención:{' '}
              {hoursSummary(hours)}.
            </small>
          )}
          <TextField
            select
            label="Motivo de la próxima cita"
            required
            value={value.reason}
            onChange={(e) => onChange({ ...value, reason: e.target.value })}
          >
            {reasons.map((r) => (
              <MenuItem key={r} value={r}>
                {r}
              </MenuItem>
            ))}
          </TextField>
        </>
      )}
    </div>
  );
}
