import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Activity, CircleAlert, ImageOff, LoaderCircle, Shield, X } from 'lucide-react';
import { avatarBucket, errorText, personAction } from './api';
import { goals, type Goal } from './domain';

export function Brand() {
  return <div className="brand"><span className="brand-mark"><Activity aria-hidden="true" size={23} /></span>
    Wspólne Tempo</div>;
}

export function Loading({ children = 'Ładowanie…' }: { children?: ReactNode }) {
  return <div className="loading" role="status"><LoaderCircle aria-hidden="true" size={21} />{children}</div>;
}

export function Problem({ children, retry }: { children: ReactNode; retry?: () => void }) {
  return <div className="problem" role="alert">
    <CircleAlert aria-hidden="true" size={19} /><div>{children}
      {retry && <button className="text-button" onClick={retry}>Spróbuj ponownie</button>}
    </div>
  </div>;
}

export function Empty({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return <section className="empty"><div className="empty-icon">{icon}</div><h2>{title}</h2>{children}</section>;
}

export function useAvatar(path: string | null) {
  const [result, setResult] = useState<{ path: string; url: string | null } | null>(null);
  useEffect(() => {
    if (!path) return;
    let active = true;
    let fetching = false;
    async function refresh() {
      if (fetching || !path) return;
      fetching = true;
      try {
        const { data } = await avatarBucket().createSignedUrl(path, 60);
        if (active) setResult({ path, url: data?.signedUrl ?? null });
      } catch {
        if (active) setResult({ path, url: null });
      } finally {
        fetching = false;
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 45000);
    window.addEventListener('online', refresh);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('online', refresh);
    };
  }, [path]);
  return result?.path === path ? result?.url : null;
}

export function Avatar({ path, name, className = '' }: { path: string; name: string; className?: string }) {
  const url = useAvatar(path);
  const [broken, setBroken] = useState<string>();
  return <span className={`avatar ${className}`}>
    {url && broken !== url
      ? <img src={url} alt={`Zdjęcie: ${name}`} draggable={false} onError={() => setBroken(url)} />
      : <ImageOff aria-hidden="true" size={22} />}
  </span>;
}

export function GoalTags({ values, shared = values }: { values: Goal[]; shared?: Goal[] }) {
  return <span className="tags" role="list" aria-label="Cele znajomości">{values.map(value =>
    <span key={value} role="listitem" className={shared.includes(value) ? 'shared goal' : 'goal'}>
      {shared.includes(value) && <span className="sr-only">Wspólny cel: </span>}
      <span aria-hidden="true">{goals[value].icon} </span>{goals[value].label}
    </span>)}</span>;
}

export function Modal({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return <dialog ref={ref} aria-label={title} onCancel={event => { event.preventDefault(); close(); }}>
    <div className="dialog-heading"><h2>{title}</h2>
      <button type="button" className="icon-button" aria-label="Zamknij" onClick={close}><X size={21} /></button>
    </div>
    {children}
  </dialog>;
}

export function SafetyMenu({ name, person, match, close, removed }: {
  name: string; person: string; match?: string; close: () => void; removed: () => void;
}) {
  const [action, setAction] = useState<'block' | 'end' | 'report' | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reported, setReported] = useState(false);
  const pending = useRef(false);

  async function submit() {
    if (!action || pending.current || (action === 'report' && !reason.trim())) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      await personAction(action, action === 'end' ? match! : person, reason.trim());
      if (action === 'report') setReported(true);
      else removed();
    } catch (failure) {
      setError(errorText(failure, 'Nie udało się wykonać tej czynności. Spróbuj ponownie.'));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <Modal title={reported ? 'Zgłoszenie zapisane' : 'Bezpieczeństwo'} close={() => { if (!pending.current) close(); }}>
    {reported ? <><p>Zgłoszenie zostało przekazane do weryfikacji.</p><button className="primary full" onClick={close}>Gotowe</button></>
      : !action ? <div className="menu-list">
        <button className="secondary" onClick={() => setAction('report')}>Zgłoś profil</button>
        {match && <button className="secondary" onClick={() => setAction('end')}>Rozłącz parę</button>}
        <button className="secondary danger" onClick={() => setAction('block')}>Zablokuj profil</button>
      </div> : <form onSubmit={event => { event.preventDefault(); void submit(); }}>
        {action === 'report' ? <label>Powód zgłoszenia
          <textarea value={reason} onChange={event => setReason(event.target.value)} required maxLength={500} rows={4} />
        </label> : <p>{action === 'block' ? `Zablokować profil „${name}”?` : `Rozłączyć parę z profilem „${name}”?`}
          {' '}Profil zniknie z Odkrywaj, a ewentualna rozmowa zostanie zamknięta dla obu osób.</p>}
        {error && <Problem>{error}</Problem>}
        <div className="button-row">
          <button type="button" className="secondary" disabled={busy} onClick={() => { setError(''); setAction(null); }}>Wstecz</button>
          <button className="primary" disabled={busy || (action === 'report' && !reason.trim())}>
            {busy ? 'Zapisywanie…' : { report: 'Zgłoś', end: 'Rozłącz', block: 'Zablokuj' }[action]}
          </button>
        </div>
      </form>}
  </Modal>;
}

export function SafetyButton({ open }: { open: () => void }) {
  return <button className="icon-button safety" type="button" aria-label="Opcje bezpieczeństwa" onClick={open}>
    <Shield aria-hidden="true" size={20} />
  </button>;
}
