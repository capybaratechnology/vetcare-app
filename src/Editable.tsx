import { createContext, Fragment, useContext, useEffect, useRef, type ElementType } from 'react';
import { cleanRuns, fieldOf, pageText, textOf, type PageKey, type PageTexts, type Run } from './page';
export type PageEdit = {
  version: number; // changes when the texts are replaced from outside (undo everything)
  onText: (key: PageKey, runs: Run[]) => void;
  onFocus: (key: PageKey) => void;
  onPhoto: () => void;
};
// null = public page; otherwise the texts are typed in place.
export const PageContext = createContext<{ texts: PageTexts; edit: PageEdit | null }>({
  texts: {},
  edit: null,
});
const lines = (t: string) =>
  t.split('\n').map((line, i) => (
    <Fragment key={i}>
      {i > 0 && <br />}
      {line}
    </Fragment>
  ));
export function RichText({ runs }: { runs: Run[] }) {
  return runs.map((r, i) => {
    let node = <>{lines(r.t)}</>;
    if (r.b) node = <b>{node}</b>;
    if (r.i) node = <i>{node}</i>;
    if (r.a) node = <em className="accent">{node}</em>;
    return <Fragment key={i}>{node}</Fragment>;
  });
}
// The editor uses <b>, <i> and <u> (accent) because the browser can switch those three by itself.
function fill(el: HTMLElement, runs: Run[]) {
  el.replaceChildren();
  for (const r of runs) {
    let parent: HTMLElement = el;
    for (const [on, tag] of [[r.a, 'u'], [r.b, 'b'], [r.i, 'i']] as const)
      if (on) parent = parent.appendChild(document.createElement(tag));
    r.t.split('\n').forEach((line, i) => {
      if (i) parent.append(document.createElement('br'));
      if (line) parent.append(line);
    });
  }
}
function read(el: Node, marks: Omit<Run, 't'> = {}, out: Run[] = []): Run[] {
  el.childNodes.forEach((n) => {
    if (n.nodeType === Node.TEXT_NODE) out.push({ t: n.textContent || '', ...marks });
    else if (n.nodeName === 'BR') out.push({ t: '\n', ...marks });
    else {
      if (/^(DIV|P)$/.test(n.nodeName) && out.length) out.push({ t: '\n' });
      const next = { ...marks };
      if (/^(B|STRONG)$/.test(n.nodeName)) next.b = 1;
      if (/^(I|EM)$/.test(n.nodeName)) next.i = 1;
      if (n.nodeName === 'U') next.a = 1;
      read(n, next, out);
    }
  });
  return out;
}
export function Editable({
  k,
  as: Tag = 'span',
  className,
}: {
  k: PageKey;
  as?: ElementType;
  className?: string;
}) {
  const { texts, edit } = useContext(PageContext);
  const ref = useRef<HTMLElement>(null);
  const field = fieldOf(k);
  const runs = pageText(texts, k);
  const version = edit?.version;
  // The browser owns the content while typing: it is filled only when the editor opens or resets.
  useEffect(() => {
    if (version !== undefined && ref.current) fill(ref.current, runs);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, k]);
  if (!edit)
    return runs.length ? (
      <Tag className={className}>
        <RichText runs={runs} />
      </Tag>
    ) : null;
  const room = () => {
    const el = ref.current!;
    const selected = window.getSelection()?.toString().length || 0;
    return field.max - textOf(read(el)).length + selected;
  };
  return (
    <Tag
      ref={ref}
      className={'editable ' + (className || '')}
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-label={field.label}
      aria-multiline={!!field.lines}
      data-placeholder={field.label}
      spellCheck
      onFocus={() => edit.onFocus(k)}
      onInput={() => {
        const next = cleanRuns(read(ref.current!), field);
        if (!next.length) ref.current!.replaceChildren();
        edit.onText(k, next);
      }}
      onBeforeInput={(e: React.InputEvent<HTMLElement>) => {
        if (e.data && e.data.length > room()) e.preventDefault();
      }}
      onKeyDown={(e: React.KeyboardEvent) => {
        e.stopPropagation();
        if ((e.ctrlKey || e.metaKey) && /^[biu]$/i.test(e.key) && !field.rich) e.preventDefault();
        if (e.key !== 'Enter') return;
        e.preventDefault();
        if (field.lines && room() > 0) document.execCommand('insertLineBreak');
      }}
      onPaste={(e: React.ClipboardEvent) => {
        // Plain text only: formats and code of other pages are left out.
        e.preventDefault();
        let text = e.clipboardData.getData('text/plain').replace(/\r/g, '');
        if (!field.lines) text = text.replace(/\n+/g, ' ');
        document.execCommand('insertText', false, text.slice(0, Math.max(0, room())));
      }}
      onDrop={(e: React.DragEvent) => e.preventDefault()}
    />
  );
}
