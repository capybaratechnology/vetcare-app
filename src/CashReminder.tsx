import { useEffect, useState } from 'react';
import { Alert, Button } from '@mui/material';
import { dateLabel, type Data, type Hours } from './domain';
import { cashAlert, openSession, openedOn } from './money';
// Shown on every page to who handles the register. The system never closes it: only a person
// can count the cash.
export default function CashReminder({
  data,
  hours,
  onGo,
}: {
  data: Data;
  hours: Hours;
  // Missing when the register is already on screen.
  onGo?: () => void;
}) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);
  const alert = cashAlert(data, hours, now);
  if (!alert) return null;
  return (
    <Alert
      severity={alert === 'stale' ? 'error' : 'warning'}
      sx={{ mb: 3 }}
      action={
        onGo && (
          <Button color="inherit" onClick={onGo}>
            Ir a Caja
          </Button>
        )
      }
    >
      {alert === 'stale' ? (
        <>
          <b>La caja quedó abierta desde el {dateLabel(openedOn(openSession(data)!))}.</b>{' '}
          Cuenta el efectivo y ciérrala; después abre la de hoy para volver a cobrar.
        </>
      ) : (
        <>
          <b>La caja sigue abierta.</b> Antes de irte, cuenta el efectivo y ciérrala.
        </>
      )}
    </Alert>
  );
}
