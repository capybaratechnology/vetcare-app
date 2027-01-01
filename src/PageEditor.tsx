import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  ToggleButton,
  ToggleButtonGroup,
} from '@mui/material';
import FormatBold from '@mui/icons-material/FormatBold';
import FormatItalic from '@mui/icons-material/FormatItalic';
import FormatColorText from '@mui/icons-material/FormatColorText';
import { supabase } from './data';
import { setForcedLight } from './colorMode';
import type { Clinic } from './clinic';
import type { Data } from './domain';
import Landing from './Landing';
import { PageContext, type PageEdit } from './Editable';
import DesignPicker from './DesignPicker';
import { fieldOf, pageChanges, pageDesign, pageText, textOf, type PageKey, type PageTexts } from './page';
const BUCKET = 'clinic-assets';
// Any photo of a phone is reduced in the browser; this also drops its location data.
async function shrink(file: File): Promise<Blob> {
  const image = await createImageBitmap(file).catch(() => null);
  if (!image) throw Error('No se pudo leer la imagen. Usa una foto JPG, PNG o WebP.');
  for (const [side, quality] of [[1600, 0.85], [1200, 0.75], [900, 0.6]]) {
    const scale = Math.min(1, side / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', quality));
    if (blob && blob.size <= 1024 * 1024) return blob;
  }
  throw Error('La foto es demasiado pesada. Prueba con otra.');
}
// Design view of the public page: the administrator types over the real page.
export default function PageEditor({
  demo,
  clinic,
  data,
  onChange,
  onClose,
}: {
  demo: boolean;
  clinic: Clinic;
  data: Data;
  onChange: (clinic: Clinic) => void;
  onClose: () => void;
}) {
  const [texts, setTexts] = useState<PageTexts>(() => pageChanges(clinic.landing || {})),
    [saved, setSaved] = useState(() => JSON.stringify(pageChanges(clinic.landing || {}))),
    [version, setVersion] = useState(0),
    [photo, setPhoto] = useState<string | null>(clinic.hero_photo_url ?? null),
    [file, setFile] = useState<Blob | null>(null),
    [active, setActive] = useState<PageKey | null>(null),
    [marks, setMarks] = useState<string[]>([]),
    [choosing, setChoosing] = useState(false),
    [asking, setAsking] = useState<'close' | 'reset' | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [done, setDone] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const blobs = useRef<string[]>([]);
  const changes = pageChanges(texts);
  const dirty =
    JSON.stringify(changes) !== saved || photo !== (clinic.hero_photo_url ?? null);
  useEffect(() => {
    setForcedLight(true);
    const list = blobs.current;
    return () => {
      setForcedLight(false);
      // Demo mode keeps the photo in memory only.
      if (!demo) list.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [demo]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  useEffect(() => {
    const update = () =>
      setMarks(['bold', 'italic', 'underline'].filter((c) => document.queryCommandState(c)));
    document.addEventListener('selectionchange', update);
    return () => document.removeEventListener('selectionchange', update);
  }, []);
  const edit = useMemo<PageEdit>(
    () => ({
      version,
      onText: (key, runs) => {
        setDone(false);
        setTexts((t) => ({ ...t, [key]: runs }));
      },
      onFocus: setActive,
      onPhoto: () => input.current?.click(),
    }),
    [version],
  );
  async function pick(f?: File) {
    if (!f) return;
    setError('');
    setDone(false);
    try {
      const blob = await shrink(f);
      const url = URL.createObjectURL(blob);
      blobs.current.push(url);
      setFile(blob);
      setPhoto(url);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function save() {
    setBusy(true);
    setError('');
    try {
      let hero_photo_url = photo;
      if (!demo) {
        const bucket = supabase!.storage.from(BUCKET);
        let path = '';
        if (file && photo?.startsWith('blob:')) {
          path = clinic.id + '/portada-' + Date.now() + '.jpg';
          const { error } = await bucket.upload(path, file, { contentType: 'image/jpeg' });
          if (error) throw Error('No se pudo subir la foto: ' + error.message);
          hero_photo_url = bucket.getPublicUrl(path).data.publicUrl;
        }
        const { data: rows, error } = await supabase!
          .from('clinics')
          .update({ landing: changes, hero_photo_url })
          .eq('id', clinic.id)
          .select('id');
        if (error || !rows?.length) {
          if (path) await bucket.remove([path]);
          throw Error(
            error
              ? 'No se pudo guardar la página: ' + error.message
              : 'Solo un administrador puede cambiar la página.',
          );
        }
        const previous = clinic.hero_photo_url?.split('/' + BUCKET + '/')[1];
        if (previous && clinic.hero_photo_url !== hero_photo_url) await bucket.remove([previous]);
      }
      onChange({ ...clinic, landing: changes, hero_photo_url });
      setPhoto(hero_photo_url);
      setFile(null);
      setSaved(JSON.stringify(changes));
      setDone(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const field = active && fieldOf(active);
  const format = (command: string) => {
    document.execCommand(command);
    setMarks(['bold', 'italic', 'underline'].filter((c) => document.queryCommandState(c)));
  };
  return (
    <Dialog fullScreen open onClose={() => (dirty ? setAsking('close') : onClose())}>
      <div className="page-editor-bar">
        <div>
          <b>Diseñar página web</b>
          <small>
            {field
              ? field.label + ': ' + textOf(pageText(texts, active)).length + ' de ' + field.max
              : 'Haz clic en un texto para cambiarlo'}
          </small>
        </div>
        <Button variant="outlined" disabled={busy} onClick={() => setChoosing(true)}>
          Elegir diseño
        </Button>
        <ToggleButtonGroup
          size="small"
          value={marks}
          disabled={!field?.rich}
          aria-label="Formato del texto"
          // Keeps the selection of the text while pressing the buttons.
          onMouseDown={(e) => e.preventDefault()}
        >
          <ToggleButton value="bold" aria-label="Negrita" onClick={() => format('bold')}>
            <FormatBold />
          </ToggleButton>
          <ToggleButton value="italic" aria-label="Cursiva" onClick={() => format('italic')}>
            <FormatItalic />
          </ToggleButton>
          <ToggleButton value="underline" aria-label="Color de acento" onClick={() => format('underline')}>
            <FormatColorText color={field?.rich ? 'secondary' : 'inherit'} />
          </ToggleButton>
        </ToggleButtonGroup>
        <Button disabled={busy} onClick={() => input.current?.click()}>
          Cambiar foto
        </Button>
        {photo && (
          <Button
            color="inherit"
            disabled={busy}
            onClick={() => {
              setPhoto(null);
              setFile(null);
              setDone(false);
            }}
          >
            Foto original
          </Button>
        )}
        <Button color="inherit" disabled={busy} onClick={() => setAsking('reset')}>
          Textos originales
        </Button>
        <span className="page-editor-end">
          <Button
            color="inherit"
            disabled={busy}
            onClick={() => (dirty ? setAsking('close') : onClose())}
          >
            Cerrar
          </Button>
          <Button variant="contained" disabled={busy || !dirty} onClick={() => void save()}>
            {busy ? 'Publicando…' : 'Publicar cambios'}
          </Button>
        </span>
        <input
          ref={input}
          hidden
          type="file"
          aria-label="Foto principal"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => {
            void pick(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>
      {error && <Alert severity="error">{error}</Alert>}
      {done && !dirty && (
        <Alert severity="success">Cambios publicados. Ya se ven en tu página web.</Alert>
      )}
      <div
        className="page-editor-view"
        // Links and buttons of the page do nothing here.
        onClickCapture={(e) => {
          const el = e.target as HTMLElement;
          if (el.closest('a,button') && !el.closest('[contenteditable],[data-edit]')) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
      >
        <PageContext.Provider value={{ texts, edit }}>
          <Landing
            demo={demo}
            clinic={{ ...clinic, hero_photo_url: photo }}
            services={data.services}
            data={data}
            navigate={() => {}}
            onDemoBooking={() => {}}
          />
        </PageContext.Provider>
      </div>
      {choosing && (
        <DesignPicker
          value={pageDesign(texts)}
          onPick={(design) => {
            setTexts((t) => ({ ...t, design }));
            setDone(false);
            setChoosing(false);
          }}
          onClose={() => setChoosing(false)}
        />
      )}
      <Dialog open={!!asking} onClose={() => setAsking(null)}>
        <DialogTitle>
          {asking === 'reset' ? '¿Volver a los textos originales?' : '¿Salir sin publicar?'}
        </DialogTitle>
        <DialogContent>
          <DialogContentText>
            {asking === 'reset'
              ? 'Se reemplazan todos los textos de la página. El diseño y la foto no cambian. Se aplica cuando publiques.'
              : 'Los cambios que hiciste se perderán.'}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAsking(null)}>Seguir editando</Button>
          <Button
            color="error"
            onClick={() => {
              if (asking === 'close') return onClose();
              setTexts((t) => ({ design: pageDesign(t) }));
              setVersion((v) => v + 1);
              setDone(false);
              setAsking(null);
            }}
          >
            {asking === 'reset' ? 'Usar los originales' : 'Salir sin publicar'}
          </Button>
        </DialogActions>
      </Dialog>
    </Dialog>
  );
}
