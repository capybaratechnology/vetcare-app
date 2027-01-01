import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  MenuItem,
  Snackbar,
  Switch,
  TextField,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import { supabase } from './data';
import { PLANS, slugify, type Plan } from './clinic';
type Row = {
  id: string;
  slug: string;
  name: string;
  plan: Plan;
  active: boolean;
  users: number;
  // null = no number connected; '' = connected without the number written down.
  whatsapp: string | null;
};
type Draft = {
  id?: string;
  name: string;
  slug: string;
  plan: Plan;
  active: boolean;
  admin: string;
  email: string;
  password: string;
  phone: string;
  appKey: string;
  authKey: string;
  connected: boolean;
};
// Super user only: clinics of the system, their plan and access to each one.
export default function Clinics({
  currentId,
  onEnter,
}: {
  currentId: string;
  onEnter: (id: string | null) => Promise<void>;
}) {
  const [rows, setRows] = useState<Row[] | null>(null),
    [error, setError] = useState(''),
    [draft, setDraft] = useState<Draft | null>(null),
    [formError, setFormError] = useState(''),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState('');
  const load = useCallback(async (keepError = false) => {
    const { data, error } = await supabase!.rpc('list_clinics');
    if (error) return setError('No se pudieron cargar las clínicas: ' + error.message);
    if (!keepError) setError('');
    setRows(data as Row[]);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  async function enter(id: string | null) {
    setBusy(true);
    setError('');
    try {
      await onEnter(id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!draft) return;
    setFormError('');
    const name = draft.name.trim();
    if (name.length < 2) return setFormError('Escribe el nombre de la clínica.');
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(draft.slug) || draft.slug.length < 3)
      return setFormError(
        'La dirección web usa al menos 3 letras minúsculas, números o guiones.',
      );
    const phone = draft.phone.replace(/[\s()-]/g, ''),
      appKey = draft.appKey.trim(),
      authKey = draft.authKey.trim(),
      previous = rows?.find((r) => r.id === draft.id)?.whatsapp ?? '';
    const setWhatsapp =
      draft.plan === 'completo' && (phone !== previous || !!appKey || !!authKey);
    if (setWhatsapp) {
      if (!/^\+[1-9]\d{7,14}$/.test(phone))
        return setFormError(
          'Escribe el número de WhatsApp con código de país, por ejemplo +51987654321.',
        );
      if (!appKey !== !authKey || (!appKey && !draft.connected))
        return setFormError('Escribe las dos claves de Braintech: App key y Auth key.');
    }
    // The keys are stored by the database and never come back to the browser.
    const connect = async (id: string) => {
      const { error } = await supabase!.rpc('set_clinic_whatsapp', {
        p_clinic: id,
        p_phone: phone,
        p_app_key: appKey || null,
        p_auth_key: authKey || null,
      });
      return !error
        ? ''
        : error.code === '23505'
          ? 'Esa App key ya la usa otra clínica. Cada clínica necesita la suya.'
          : error.code === '23514'
            ? 'Revisa las claves de Braintech: no deben tener espacios.'
            : 'No se pudo guardar el WhatsApp: ' + error.message;
    };
    setBusy(true);
    try {
      if (draft.id) {
        const { error } = await supabase!.rpc('update_clinic', {
          p_clinic: draft.id,
          p_name: name,
          p_slug: draft.slug,
          p_plan: draft.plan,
          p_active: draft.active,
        });
        if (error)
          throw Error(
            error.code === '23505'
              ? 'Esa dirección web ya la usa otra clínica.'
              : 'No se pudo guardar: ' + error.message,
          );
        const problem = setWhatsapp ? await connect(draft.id) : '';
        if (problem) throw Error(problem);
        setNotice('Clínica actualizada.');
      } else {
        const { data, error } = await supabase!.functions.invoke('manage-users', {
          body: {
            action: 'create_clinic',
            clinic: name,
            slug: draft.slug,
            plan: draft.plan,
            name: draft.admin.trim(),
            email: draft.email.trim(),
            password: draft.password,
          },
        });
        if (error) {
          const json =
            error.context instanceof Response
              ? await error.context.json().catch(() => null)
              : null;
          throw Error(json?.error || 'No se pudo crear la clínica. Vuelve a intentarlo.');
        }
        if (data?.error) throw Error(data.error);
        const problem = setWhatsapp ? await connect(data.id) : '';
        if (problem) {
          // The clinic exists: only the number is left to complete, from Editar.
          setError('La clínica se creó, pero falta su WhatsApp. ' + problem + ' Complétalo con «Editar».');
          setDraft(null);
          await load(true);
          return;
        }
        setNotice('Clínica creada. Entrega el correo y la contraseña a su administrador.');
      }
      setDraft(null);
      await load();
    } catch (e) {
      setFormError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const text = (
    key: 'name' | 'slug' | 'admin' | 'email' | 'password' | 'phone' | 'appKey' | 'authKey',
    label: string,
    extra: object = {},
  ) => (
    <TextField
      label={label}
      value={draft![key]}
      onChange={(e) => setDraft((d) => d && { ...d, [key]: e.target.value })}
      required
      {...extra}
    />
  );
  return (
    <section className="panel clinics">
      <div className="clinics-head">
        <h2>Clínicas {rows ? '(' + rows.length + ')' : ''}</h2>
        <Button
          variant="contained"
          startIcon={<Add />}
          onClick={() => {
            setFormError('');
            setDraft({
              name: '',
              slug: '',
              plan: 'basico',
              active: true,
              admin: '',
              email: '',
              password: '',
              phone: '',
              appKey: '',
              authKey: '',
              connected: false,
            });
          }}
        >
          Nueva clínica
        </Button>
      </div>
      {error && <Alert severity="error">{error}</Alert>}
      <ul>
        {rows?.map((c) => (
          <li key={c.id}>
            <div>
              <b>{c.name}</b>
              <small>
                {PLANS[c.plan]} · {c.users} {c.users === 1 ? 'usuario activo' : 'usuarios activos'}
                {c.plan === 'completo' && ' · /c/' + c.slug}
                {c.plan === 'completo' && c.whatsapp && ' · WhatsApp ' + c.whatsapp}
              </small>
            </div>
            <div className="clinics-actions">
              {c.plan === 'completo' && c.whatsapp === null && (
                <Chip size="small" color="warning" variant="outlined" label="Falta WhatsApp" />
              )}
              {!c.active && <Chip size="small" color="warning" label="Suspendida" />}
              <Button
                aria-label={'Editar ' + c.name}
                onClick={() => {
                  setFormError('');
                  setDraft({
                    ...c,
                    admin: '',
                    email: '',
                    password: '',
                    phone: c.whatsapp ?? '',
                    appKey: '',
                    authKey: '',
                    connected: c.whatsapp !== null,
                  });
                }}
              >
                Editar
              </Button>
              {c.id === currentId ? (
                <Button disabled={busy} onClick={() => void enter(null)}>
                  Salir
                </Button>
              ) : (
                <Button
                  variant="outlined"
                  disabled={busy}
                  aria-label={'Entrar a ' + c.name}
                  onClick={() => void enter(c.id)}
                >
                  Entrar
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
      <p className="muted">
        Al entrar trabajas como administrador de esa clínica. Cada entrada queda
        registrada.
      </p>
      <Dialog open={!!draft} onClose={() => !busy && setDraft(null)} fullWidth maxWidth="sm">
        {draft && (
          <form onSubmit={save}>
            <DialogTitle>{draft.id ? 'Editar clínica' : 'Nueva clínica'}</DialogTitle>
            <DialogContent>
              <div className="clinics-form">
                {text('name', 'Nombre de la clínica', {
                  onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
                    setDraft(
                      (d) =>
                        d && {
                          ...d,
                          name: e.target.value,
                          // Suggested from the name until edited by hand; never changed on an existing clinic.
                          slug:
                            !d.id && d.slug === slugify(d.name)
                              ? slugify(e.target.value)
                              : d.slug,
                        },
                    ),
                  slotProps: { htmlInput: { maxLength: 80 } },
                })}
                {text('slug', 'Dirección web', {
                  helperText: location.origin + '/c/' + (draft.slug || 'nombre'),
                  slotProps: { htmlInput: { maxLength: 50 } },
                })}
                <TextField
                  select
                  label="Plan"
                  value={draft.plan}
                  onChange={(e) => setDraft({ ...draft, plan: e.target.value as Plan })}
                  helperText={
                    draft.plan === 'completo'
                      ? 'Con recordatorios por WhatsApp y página de reservas.'
                      : 'Sin WhatsApp ni página de reservas.'
                  }
                >
                  {Object.entries(PLANS).map(([value, label]) => (
                    <MenuItem key={value} value={value}>
                      {label}
                    </MenuItem>
                  ))}
                </TextField>
                {draft.plan === 'completo' && (
                  <>
                    <b>WhatsApp de la clínica</b>
                    <p className="muted">
                      Conecta primero el número de la clínica en Braintech y copia
                      aquí sus claves: el mensaje sale del número al que pertenecen.
                      {!draft.connected &&
                        ' Puedes completarlo después; mientras tanto no se envían recordatorios.'}
                    </p>
                    {text('phone', 'Número de WhatsApp', {
                      required: false,
                      type: 'tel',
                      placeholder: '+51987654321',
                      helperText: 'Se muestra en la página pública para que los clientes lo guarden.',
                      slotProps: { htmlInput: { maxLength: 24 } },
                    })}
                    {(['appKey', 'authKey'] as const).map((key) => (
                      <div key={key}>
                        {text(key, key === 'appKey' ? 'App key' : 'Auth key', {
                          required: false,
                          type: 'password',
                          autoComplete: 'new-password',
                          helperText: draft.connected
                            ? 'Ya hay una guardada. Déjala vacía para conservarla.'
                            : undefined,
                          slotProps: { htmlInput: { maxLength: 300 } },
                        })}
                      </div>
                    ))}
                  </>
                )}
                {draft.id ? (
                  <FormControlLabel
                    control={
                      <Switch
                        checked={draft.active}
                        onChange={(e) => setDraft({ ...draft, active: e.target.checked })}
                      />
                    }
                    label={
                      draft.active
                        ? 'Activa'
                        : 'Suspendida: su equipo no puede entrar. Los datos se conservan.'
                    }
                  />
                ) : (
                  <>
                    <b>Cuenta de su administrador</b>
                    {text('admin', 'Nombre completo')}
                    {text('email', 'Correo electrónico', { type: 'email' })}
                    {text('password', 'Contraseña inicial', {
                      helperText: 'Mínimo 10 caracteres. Entrégala por un medio seguro.',
                      autoComplete: 'off',
                      slotProps: { htmlInput: { minLength: 10, maxLength: 128 } },
                    })}
                  </>
                )}
                {formError && <Alert severity="error">{formError}</Alert>}
              </div>
            </DialogContent>
            <DialogActions>
              <Button color="inherit" disabled={busy} onClick={() => setDraft(null)}>
                Cancelar
              </Button>
              <Button type="submit" variant="contained" disabled={busy}>
                {busy ? 'Guardando…' : draft.id ? 'Guardar cambios' : 'Crear clínica'}
              </Button>
            </DialogActions>
          </form>
        )}
      </Dialog>
      <Snackbar
        open={!!notice}
        autoHideDuration={6000}
        onClose={() => setNotice('')}
        message={notice}
      />
    </section>
  );
}
