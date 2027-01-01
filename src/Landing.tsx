import { useContext, useState, useEffect, useRef } from 'react';
import {
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  MenuItem,
  IconButton,
  Checkbox,
  FormControlLabel,
  Alert,
  Chip,
  CircularProgress,
} from '@mui/material';
import ArrowForward from '@mui/icons-material/ArrowForward';
import Close from '@mui/icons-material/Close';
import CheckCircleOutline from '@mui/icons-material/CheckCircleOutline';
import HealthAndSafetyOutlined from '@mui/icons-material/HealthAndSafetyOutlined';
import MedicalServicesOutlined from '@mui/icons-material/MedicalServicesOutlined';
import FavoriteBorder from '@mui/icons-material/FavoriteBorder';
import ChatBubbleOutline from '@mui/icons-material/ChatBubbleOutline';
import ArrowBack from '@mui/icons-material/ArrowBack';
import ContentCutOutlined from '@mui/icons-material/ContentCutOutlined';
import PhotoCameraOutlined from '@mui/icons-material/PhotoCameraOutlined';
import Pets from '@mui/icons-material/Pets';
import { supabase } from './data';
import { Editable, PageContext } from './Editable';
import { pageDesign, pageText } from './page';
import SaveContact from './SaveContact';
import { showPhone } from './contact';
import { Brand, ClinicLogo, type Clinic } from './clinic';
import {
  TIMEZONE,
  localDate,
  dateLabel,
  clock,
  validPhone,
  slotsForDay,
  hoursSummary,
  reminderSummary,
  type Data,
  type Client,
  type Pet,
  type Appointment,
  type Service,
} from './domain';
declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, options: Record<string, unknown>) => string;
      remove: (id: string) => void;
      reset: (id: string) => void;
    };
  }
}
function Captcha({ onToken }: { onToken: (token: string) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const callback = useRef(onToken);
  callback.current = onToken;
  useEffect(() => {
    let id: string | undefined;
    let alive = true;
    const render = () => {
      if (alive && el.current && window.turnstile && !id)
        id = window.turnstile.render(el.current, {
          sitekey: import.meta.env.VITE_TURNSTILE_SITE_KEY,
          callback: (token: string) => callback.current(token),
          'expired-callback': () => callback.current(''),
          'error-callback': () => callback.current(''),
        });
    };
    let script = document.querySelector<HTMLScriptElement>('#turnstile-sdk');
    if (!script) {
      script = document.createElement('script');
      script.id = 'turnstile-sdk';
      script.src =
        'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      document.head.appendChild(script);
    }
    script.addEventListener('load', render);
    render();
    return () => {
      alive = false;
      script?.removeEventListener('load', render);
      if (id) window.turnstile?.remove(id);
    };
  }, []);
  return <div ref={el} />;
}
const CATEGORY_CARDS = [
  { category: 'Consultas', Icon: MedicalServicesOutlined, title: 'Consultas veterinarias' },
  { category: 'Prevención', Icon: HealthAndSafetyOutlined, title: 'Vacunas y prevención' },
  { category: 'Baño y estética', Icon: ContentCutOutlined, title: 'Baño y estética' },
  { category: 'Cirugía', Icon: FavoriteBorder, title: 'Cirugías' },
  { category: 'Otros', Icon: Pets, title: 'Otros servicios' },
];
type Props = {
  demo: boolean;
  clinic: Clinic;
  services: Service[];
  data: Data;
  navigate: (p: string) => void;
  onDemoBooking: (c: Client, p: Pet, a: Appointment) => void;
};
const prompts = [
  'Primero, ¿cuál es tu nombre?',
  '¿A qué número podemos contactarte?',
  'Cuéntame sobre tu mascota.',
  '¿Qué atención necesita?',
  'Elige el día y la hora de su visita.',
  'Revisa los datos antes de reservar.',
];
export default function Landing({
  demo,
  clinic,
  services,
  data,
  navigate,
  onDemoBooking,
}: Props) {
  const [open, setOpen] = useState(false),
    [step, setStep] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [result, setResult] = useState('');
  const [name, setName] = useState(''),
    // Peru prefix prefilled; it can be erased for numbers from other countries.
    [phone, setPhone] = useState('+51'),
    [petName, setPetName] = useState(''),
    [species, setSpecies] = useState('Perro'),
    [pickedReason, setReason] = useState(''),
    [day, setDay] = useState(localDate()),
    [slot, setSlot] = useState(''),
    [slots, setSlots] = useState<string[]>([]),
    [consent, setConsent] = useState(false),
    [token, setToken] = useState(''),
    [requestKey, setRequestKey] = useState(() => crypto.randomUUID()),
    [captchaVersion, setCaptchaVersion] = useState(0);
  const shown = services
    .filter((s) => s.active && s.show_on_landing)
    .sort((a, b) => a.sort - b.sort);
  const bookable = services
    .filter((s) => s.active && s.bookable)
    .sort((a, b) => a.sort - b.sort)
    .map((s) => s.name);
  // The editor provides its own texts while they are being changed.
  const { edit, texts } = useContext(PageContext);
  const page = { edit, texts: edit ? texts : clinic.landing || {} };
  const has = (...keys: Parameters<typeof pageText>[1][]) =>
    !!edit || keys.some((k) => pageText(page.texts, k).length);
  // Number that sends the reminders; empty while the clinic has none.
  const whatsapp = clinic.whatsapp?.phone || '';
  const willRemind = consent && !!clinic.reminder_hours.length;
  // Until the visitor picks one, the first bookable service is preselected.
  const reason = bookable.includes(pickedReason) ? pickedReason : bookable[0] || '';
  useEffect(() => {
    if (!open || step !== 4 || !day) return;
    let alive = true;
    setBusy(true);
    setError('');
    setSlots([]);
    setSlot('');
    (async () => {
      try {
        if (demo) {
          if (alive)
            setSlots(
              slotsForDay(
                day,
                data.appointments
                  .filter((a) => a.status !== 'cancelled')
                  .map((a) => new Date(a.starts_at).toISOString()),
                clinic.hours,
              ),
            );
        } else {
          const { data: response, error } = await supabase!.functions.invoke(
            'public-booking',
            { body: { action: 'slots', clinic: clinic.slug, day } },
          );
          if (error || response?.error)
            throw Error(
              response?.error ||
                'No pudimos consultar los horarios. Inténtalo de nuevo.',
            );
          if (alive)
            setSlots(
              response.slots.map((s: { starts_at: string }) => s.starts_at),
            );
        }
      } catch (e) {
        if (alive) setError((e as Error).message);
      } finally {
        if (alive) setBusy(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [day, step, open, demo, data.appointments]);
  function begin() {
    if (edit) return;
    setOpen(true);
  }
  function next() {
    setError('');
    if (step === 0 && name.trim().length < 2) {
      setError('Escribe tu nombre completo.');
      return;
    }
    if (step === 1 && !validPhone(phone)) {
      setError('Incluye el código de país. Ejemplo: +51987654321');
      return;
    }
    if (step === 2 && !petName.trim()) {
      setError('Escribe el nombre de tu mascota.');
      return;
    }
    if (step === 4 && !slot) {
      setError('Selecciona un horario disponible.');
      return;
    }
    setStep((x) => x + 1);
  }
  async function book() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (demo) {
        if (
          data.appointments.some(
            (a) =>
              a.status !== 'cancelled' &&
              new Date(a.starts_at).getTime() === new Date(slot).getTime(),
          )
        )
          throw Error('El horario se ocupó. Vuelve y elige otro.');
        const client: Client = {
          id: crypto.randomUUID(),
          name: name.trim(),
          phone,
          email: '',
          consent,
        };
        const pet: Pet = {
          id: crypto.randomUUID(),
          client_id: client.id,
          name: petName.trim(),
          species,
          breed: '',
          birth_date: null,
          sex: 'No registrado',
          weight: null,
          allergies: '',
        };
        const appointment: Appointment = {
          id: crypto.randomUUID(),
          pet_id: pet.id,
          starts_at: slot,
          reason,
          status: 'confirmed',
          source: 'web',
          reminder_state: 'pending',
        };
        onDemoBooking(client, pet, appointment);
        setResult(appointment.id);
      } else {
        const { data: response, error } = await supabase!.functions.invoke(
          'public-booking',
          {
            body: {
              action: 'book',
              clinic: clinic.slug,
              key: requestKey,
              name: name.trim(),
              phone,
              pet: petName.trim(),
              species,
              reason,
              starts_at: slot,
              consent,
              token,
            },
          },
        );
        if (error || response?.error)
          throw Error(
            response?.error ||
              'No pudimos confirmar la reserva. Inténtalo otra vez.',
          );
        setResult(response.id);
      }
    } catch (e) {
      setError((e as Error).message);
      setToken('');
      setCaptchaVersion((v) => v + 1);
    } finally {
      setBusy(false);
    }
  }
  function reset() {
    setStep(0);
    setResult('');
    setName('');
    setPhone('+51');
    setPetName('');
    setSlot('');
    setConsent(false);
    setToken('');
    setRequestKey(crypto.randomUUID());
    setOpen(false);
    setError('');
  }
  return (
    <PageContext.Provider value={page}>
    <div className={'landing design-' + pageDesign(page.texts)}>
      <nav className="landing-nav">
        <a className="brand" href="#landing">
          <Brand clinic={clinic} />
        </a>
        <div className="landing-links">
          <a
            href="#servicios"
            onClick={(e) => {
              e.preventDefault();
              document
                .getElementById('servicios')
                ?.scrollIntoView({ behavior: 'smooth' });
            }}
          >
            Nuestros cuidados
          </a>
          <Button onClick={() => navigate('login')}>Acceso del equipo</Button>
          <Button variant="contained" onClick={begin}>
            Reservar cita
          </Button>
        </div>
      </nav>
      {demo && (
        <div className="landing-demo">
          Demostración · Las reservas son de prueba y no se envían mensajes.
        </div>
      )}
      <section className="hero">
        <div className="hero-copy">
          {has('tag') && (
            <span className="hero-tag">
              <span className="dot" />
              <Editable k="tag" />
            </span>
          )}
          <Editable k="title" as="h1" />
          <Editable k="intro" as="p" />
          <Button
            component={edit ? 'div' : 'button'}
            disableRipple={!!edit}
            size="large"
            variant="contained"
            endIcon={<ArrowForward />}
            onClick={begin}
          >
            <Editable k="cta" />
          </Button>
          {has('caption') && (
            <div className="hero-caption">
              <CheckCircleOutline />
              <Editable k="caption" />
            </div>
          )}
        </div>
        <div className="hero-photo">
          <img
            src={clinic.hero_photo_url || '/veterinaria.jpg'}
            className={clinic.hero_photo_url ? 'own-photo' : undefined}
            alt={
              clinic.hero_photo_url
                ? 'Foto de ' + clinic.name
                : 'Profesional veterinario abrazando con cariño a un perro en una consulta'
            }
            width="1200"
            height="1350"
          />
          {edit && (
            <Button
              data-edit
              className="photo-change"
              variant="contained"
              startIcon={<PhotoCameraOutlined />}
              onClick={edit.onPhoto}
            >
              Cambiar foto
            </Button>
          )}
          {has('noteTitle', 'noteText') && (
            <div className="photo-note">
              <span className="pet-avatar">
                <FavoriteBorder />
              </span>
              <div>
                <Editable k="noteTitle" as="b" />
                <Editable k="noteText" as="small" />
              </div>
            </div>
          )}
        </div>
      </section>
      <section className="services-section" id="servicios">
        <div className="section-heading">
          <div>
            <Editable k="servicesTag" as="p" className="eyebrow" />
            <Editable k="servicesTitle" as="h2" />
          </div>
          <Editable k="servicesSide" className="muted" />
        </div>
        {/* Catalog from the database; prices are never sent to the public page. */}
        <div className="services-grid">
          {CATEGORY_CARDS.filter(({ category }) =>
            shown.some((s) => s.category === category),
          ).map(({ category, Icon, title }) => (
            <article key={category}>
              <Icon />
              <h3>{title}</h3>
              <ul className="service-list">
                {shown
                  .filter((s) => s.category === category)
                  .map((s) => (
                    <li key={s.id}>
                      <b>{s.name}</b>
                      {s.description && <span>{s.description}</span>}
                    </li>
                  ))}
              </ul>
            </article>
          ))}
        </div>
      </section>
      {has('aboutTitle', 'aboutText') && (
        <section className="about-section">
          <Editable k="aboutTitle" as="h2" />
          <Editable k="aboutText" as="p" />
        </section>
      )}
      <section className="booking-banner">
        <div>
          <Editable k="bannerTitle" as="h2" />
          <Editable k="bannerText" as="p" />
        </div>
        <Button
          component={edit ? 'div' : 'button'}
          disableRipple={!!edit}
          variant="contained"
          color="secondary"
          startIcon={<ChatBubbleOutline />}
          onClick={begin}
        >
          <Editable k="bannerCta" />
        </Button>
      </section>
      {whatsapp && (
        <section className="contact-card" id="contacto">
          <div>
            <p className="eyebrow">NUESTRO WHATSAPP</p>
            <h2>{showPhone(whatsapp)}</h2>
            <Editable k="contactText" as="p" />
          </div>
          <SaveContact
            demo={demo}
            name={clinic.name}
            phone={whatsapp}
            message={'Hola, ' + clinic.name + '. Quisiera hacer una consulta.'}
          />
        </section>
      )}
      <footer className="landing-footer">
        <div className="brand">
          <Brand clinic={clinic} />
        </div>
        {clinic.address && <span>{clinic.address}</span>}
        {whatsapp && <span>WhatsApp {showPhone(whatsapp)}</span>}
        <span>
          {hoursSummary(clinic.hours)} · {TIMEZONE}
        </span>
        {!clinic.hero_photo_url && <small>Foto: Mikhail Nilov / Pexels</small>}
      </footer>
      {!edit && (
        <button
          className="chat-fab"
          onClick={begin}
          aria-label="Abrir asistente de citas"
        >
          <ChatBubbleOutline /> Agenda una visita
        </button>
      )}
      <Dialog
        open={open}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle className="chat-title">
          <span className="pet-avatar">
            <ClinicLogo clinic={clinic} />
          </span>
          <div>
            Asistente {clinic.name}<small>Reservas paso a paso</small>
          </div>
          <IconButton
            aria-label="Cerrar asistente"
            onClick={() => setOpen(false)}
            disabled={busy}
          >
            <Close />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          {result ? (
            <div className="booking-success">
              <CheckCircleOutline color="primary" sx={{ fontSize: 60 }} />
              <h2>
                {demo
                  ? 'Reserva de prueba registrada'
                  : 'Tu cita está confirmada'}
              </h2>
              <p>
                {petName} · {reason}
              </p>
              <b>
                {dateLabel(slot)} · {clock(slot)}
              </b>
              <small>Código: {result.slice(0, 8).toUpperCase()}</small>
              <Alert severity={demo ? 'warning' : 'success'}>
                {demo
                  ? 'Puedes verla en el panel. Se borrará al recargar; no se enviará WhatsApp.'
                  : consent
                    ? clinic.reminder_hours.length
                      ? 'Intentaremos recordarte la cita por WhatsApp ' +
                        reminderSummary(clinic.reminder_hours) +
                        '.'
                      : 'Tu reserva está confirmada.'
                    : 'Tu reserva está confirmada. No se enviará recordatorio por WhatsApp.'}
              </Alert>
              {whatsapp && (
                <div className="booking-contact">
                  <p>
                    {willRemind
                      ? 'El recordatorio te llegará desde este número de la clínica:'
                      : 'Este es el WhatsApp de la clínica:'}
                  </p>
                  <b>{showPhone(whatsapp)}</b>
                  <p>
                    {willRemind
                      ? 'Te recomendamos agregarlo a tus contactos para reconocer el mensaje. También puedes escribirnos ahí si necesitas cambiar tu cita.'
                      : 'Te recomendamos agregarlo a tus contactos y escribirnos ahí si necesitas cambiar tu cita.'}
                  </p>
                  <SaveContact
                    demo={demo}
                    name={clinic.name}
                    phone={whatsapp}
                    message={
                      'Hola, soy ' +
                      name.trim() +
                      '. Reservé una cita para ' +
                      petName.trim() +
                      ' el ' +
                      dateLabel(slot) +
                      ' a las ' +
                      clock(slot) +
                      '.'
                    }
                  />
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="chat-progress">
                Paso {step + 1} de 6{' '}
                <span>
                  {
                    [
                      'Tus datos',
                      'Contacto',
                      'Tu mascota',
                      'Atención',
                      'Horario',
                      'Confirmación',
                    ][step]
                  }
                </span>
              </div>
              <div className="chat-bubble">
                ¡
                {step === 0
                  ? 'Hola! Soy el asistente de citas de ' + clinic.name + '. '
                  : ''}
                {prompts[step]}
              </div>
              <div className="form-grid">
                {step === 0 && (
                  <TextField
                    autoFocus
                    label="Tu nombre completo"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    slotProps={{ htmlInput: { maxLength: 120 } }}
                  />
                )}
                {step === 1 && (
                  <>
                    <TextField
                      autoFocus
                      type="tel"
                      label="Número de teléfono"
                      placeholder="+51987654321"
                      value={phone}
                      onChange={(e) =>
                        setPhone(e.target.value.replace(/\s/g, ''))
                      }
                      onFocus={(e) => {
                        // Caret after the prefilled +51, ready to type the number.
                        const end = e.target.value.length;
                        e.target.setSelectionRange(end, end);
                      }}
                      slotProps={{ htmlInput: { maxLength: 16 } }}
                    />
                    <p className="muted">Ya está el código de Perú (+51); escribe tu número a continuación. Si es de otro país, cambia el código.</p>
                  </>
                )}
                {step === 2 && (
                  <>
                    <TextField
                      label="Nombre de tu mascota"
                      value={petName}
                      onChange={(e) => setPetName(e.target.value)}
                      slotProps={{ htmlInput: { maxLength: 100 } }}
                    />
                    <TextField
                      select
                      label="Especie"
                      value={species}
                      onChange={(e) => setSpecies(e.target.value)}
                    >
                      {['Perro', 'Gato', 'Otro'].map((s) => (
                        <MenuItem key={s} value={s}>
                          {s}
                        </MenuItem>
                      ))}
                    </TextField>
                  </>
                )}
                {step === 3 && (
                  <div className="service-options">
                    {bookable.map((s) => (
                      <Button
                        key={s}
                        variant={reason === s ? 'contained' : 'outlined'}
                        onClick={() => setReason(s)}
                      >
                        {s}
                      </Button>
                    ))}
                  </div>
                )}
                {step === 4 && (
                  <>
                    <TextField
                      label="Fecha de la visita"
                      type="date"
                      value={day}
                      onChange={(e) => setDay(e.target.value)}
                      slotProps={{
                        inputLabel: { shrink: true },
                        htmlInput: {
                          min: localDate(),
                          max: localDate(new Date(Date.now() + 59 * 86400000)),
                        },
                      }}
                    />
                    <small>
                      Horarios de {TIMEZONE}. Reservas con al menos 2 horas de
                      anticipación.
                    </small>
                    {busy ? (
                      <CircularProgress size={24} />
                    ) : (
                      <div className="slots">
                        {slots.map((s) => (
                          <Button
                            key={s}
                            variant={slot === s ? 'contained' : 'outlined'}
                            onClick={() => setSlot(s)}
                          >
                            {clock(s)}
                          </Button>
                        ))}
                      </div>
                    )}
                    {!busy && !slots.length && (
                      <Alert severity="info">
                        No hay horarios disponibles ese día. Selecciona otro.
                        Atendemos: {hoursSummary(clinic.hours)}.
                      </Alert>
                    )}
                  </>
                )}
                {step === 5 && (
                  <>
                    <div className="booking-summary">
                      <p>
                        <span>Responsable</span>
                        <b>{name}</b>
                      </p>
                      <p>
                        <span>Teléfono</span>
                        <b>{phone}</b>
                      </p>
                      <p>
                        <span>Paciente</span>
                        <b>
                          {petName} · {species}
                        </b>
                      </p>
                      <p>
                        <span>Atención</span>
                        <b>{reason}</b>
                      </p>
                      <p>
                        <span>Fecha y hora</span>
                        <b>
                          {dateLabel(slot)} · {clock(slot)}
                        </b>
                      </p>
                    </div>
                    <FormControlLabel
                      control={
                        <Checkbox
                          checked={consent}
                          onChange={(e) => setConsent(e.target.checked)}
                        />
                      }
                      label={
                        'Autorizo recibir recordatorios de mis citas por WhatsApp' +
                        (clinic.reminder_hours.length
                          ? ' (' + reminderSummary(clinic.reminder_hours) + ').'
                          : '.')
                      }
                    />
                    {whatsapp && willRemind && (
                      <Alert severity="info">
                        Te escribiremos desde {showPhone(whatsapp)}, el WhatsApp
                        de la clínica. Al terminar podrás guardarlo en tus
                        contactos.
                      </Alert>
                    )}
                    <small>
                      Usaremos estos datos para gestionar tu cita y crear tu
                      ficha de cliente y mascota. Para cambiar o cancelar la
                      cita, contacta al equipo de la clínica.
                    </small>
                    {!demo &&
                      (import.meta.env.VITE_TURNSTILE_SITE_KEY ? (
                        <Captcha key={captchaVersion} onToken={setToken} />
                      ) : (
                        <Alert severity="warning">
                          Las reservas en línea aún requieren activar la
                          verificación de seguridad. Contacta al equipo.
                        </Alert>
                      ))}
                  </>
                )}
                {error && <Alert severity="error">{error}</Alert>}
              </div>
            </>
          )}
        </DialogContent>
        <DialogActions>
          {result ? (
            <>
              <Button
                onClick={() => {
                  setOpen(false);
                  navigate('Citas');
                }}
              >
                {demo ? 'Ver en el panel' : 'Acceso del equipo'}
              </Button>
              <Button variant="contained" onClick={reset}>
                Listo
              </Button>
            </>
          ) : (
            <>
              {step > 0 && (
                <Button
                  startIcon={<ArrowBack />}
                  onClick={() => {
                    setError('');
                    setStep((s) => s - 1);
                  }}
                  disabled={busy}
                >
                  Atrás
                </Button>
              )}
              {step < 5 ? (
                <Button
                  variant="contained"
                  endIcon={<ArrowForward />}
                  onClick={next}
                  disabled={busy}
                >
                  Continuar
                </Button>
              ) : (
                <Button
                  variant="contained"
                  onClick={book}
                  disabled={busy || (!demo && !token)}
                >
                  {busy
                    ? 'Confirmando…'
                    : demo
                      ? 'Confirmar reserva de prueba'
                      : 'Confirmar mi cita'}
                </Button>
              )}
            </>
          )}
        </DialogActions>
      </Dialog>
    </div>
    </PageContext.Provider>
  );
}
