import { useCallback, useEffect, useRef, useState } from 'react';
import { Compass, Heart, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { activeMatches, discover, errorText, swipe } from './api';
import { defaultFilters, goals, sportLabel, sports, toggle, type Card, type Decision, type Filters, type Goal, type Match } from './domain';
import { ProfileCard } from './Card';
import { Empty, GoalTags, Loading, Modal, Problem, SafetyMenu } from './ui';

function FilterForm({ filters, ownGoals, apply, close }: {
  filters: Filters; ownGoals: Goal[]; apply: (next: Filters) => void; close: () => void;
}) {
  const [draft, setDraft] = useState(filters);
  const [ageFrom, setAgeFrom] = useState(String(filters.minAge));
  const [ageTo, setAgeTo] = useState(filters.maxAge?.toString() ?? '');
  const [error, setError] = useState('');
  return <Modal title="Filtry" close={close}><form className="filter-form" onSubmit={event => {
    event.preventDefault();
    const minAge = Number(ageFrom);
    const maxAge = ageTo ? Number(ageTo) : null;
    if (maxAge !== null && maxAge < minAge) { setError('Górna granica wieku musi być większa lub równa dolnej.'); return; }
    apply({ ...draft, city: draft.city.trim(), minAge, maxAge });
  }}>
    <label>Miasto<input value={draft.city} maxLength={80}
      onChange={event => setDraft({ ...draft, city: event.target.value })} placeholder="Dowolne miasto" /></label>
    <div className="two-fields">
      <label>Wiek od<input type="number" min={18} max={999} required value={ageFrom} onChange={event => setAgeFrom(event.target.value)} /></label>
      <label>Wiek do<input type="number" min={18} max={999} placeholder="Bez limitu" value={ageTo} onChange={event => setAgeTo(event.target.value)} /></label>
    </div>
    <fieldset><legend>Cel znajomości</legend><p className="field-note">Pusty wybór uwzględnia wszystkie Twoje cele.</p>
      <div className="choices">{ownGoals.map(value => <label className="choice" key={value}>
        <input type="checkbox" checked={draft.goals.includes(value)} onChange={() => setDraft({ ...draft, goals: toggle(draft.goals, value) })} />
        {goals[value].label}</label>)}</div>
    </fieldset>
    <fieldset><legend>Dyscypliny</legend><p className="field-note">Wystarczy jedna z zaznaczonych dyscyplin.</p>
      <div className="choices">{sports.map(sport => <label className="choice sport" key={sport}>
        <input type="checkbox" checked={draft.sports.includes(sport)} onChange={() => setDraft({ ...draft, sports: toggle(draft.sports, sport) })} />
        {sportLabel(sport)}</label>)}</div>
    </fieldset>
    {error && <Problem>{error}</Problem>}
    <div className="button-row">
      <button type="button" className="secondary" onClick={() => {
        setDraft(defaultFilters); setAgeFrom('18'); setAgeTo(''); setError('');
      }}>Wyczyść</button><button className="primary">Pokaż profile</button>
    </div>
  </form></Modal>;
}

function PairAnnouncement({ id, close, openChat }: { id: string; close: () => void; openChat: () => void }) {
  const [pair, setPair] = useState<Match | null | undefined>();
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    activeMatches(id).then(([result]) => { if (active) setPair(result ?? null); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [id, retry]);

  return <Modal title="Jest para!" close={close}>
    <div className="pair-dialog">
      <span className="empty-icon"><Sparkles size={28} aria-hidden="true" /></span>
      {error ? <Problem retry={() => { setError(false); setRetry(value => value + 1); }}>
        Nie udało się wczytać szczegółów pary.
      </Problem> : pair === undefined ? <Loading>Wczytywanie pary…</Loading>
        : !pair ? <p>Rozmowa jest już niedostępna.</p> : <>
          <p>{pair.shared_goals.includes('dating') ? `Ty i ${pair.display_name} polubiliście się!` : 'Pasujecie do siebie!'}</p>
          <GoalTags values={pair.shared_goals} />
        </>}
    </div>
    <div className="button-row">
      <button className="secondary" onClick={close}>Odkrywaj dalej</button>
      {pair !== null && <button className="primary" onClick={openChat}>Napisz</button>}
    </div>
  </Modal>;
}

function Deck({ filters, editFilters, openChat, isFiltering }: {
  filters: Filters; editFilters: () => void; openChat: (id: string) => void; isFiltering: boolean;
}) {
  const [cursor, setCursor] = useState<Card | null>(null);
  const [page, setPage] = useState<Card[] | null>(null);
  const [index, setIndex] = useState(0);
  const [retry, setRetry] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [sendError, setSendError] = useState('');
  const [busy, setBusy] = useState(false);
  const [safety, setSafety] = useState(false);
  const [pair, setPair] = useState<string | null>(null);
  const pending = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    discover(filters, cursor, controller.signal).then(result => {
      if (!controller.signal.aborted) setPage(result);
    }).catch(() => { if (!controller.signal.aborted) setLoadError(true); });
    return () => controller.abort();
  }, [filters, cursor, retry]);

  const card = page?.[index];
  const advance = useCallback(() => {
    setSendError('');
    if (page && index === page.length - 1 && page.length === 10) {
      setCursor(page[index]); setPage(null); setIndex(0);
    } else {
      setIndex(index + 1);
    }
  }, [index, page]);

  const decide = useCallback(async (decision: Decision) => {
    if (!card || pending.current || isFiltering || safety || pair) return;
    pending.current = true;
    setBusy(true);
    setSendError('');
    try {
      const match = await swipe(card.id, decision);
      advance();
      if (match) setPair(match);
    } catch (failure) {
      setSendError(errorText(failure, 'Nie udało się zapisać decyzji. Spróbuj ponownie.'));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }, [card, isFiltering, safety, pair, advance]);

  useEffect(() => {
    function keyboard(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey
        || document.querySelector('dialog[open]')
        || (event.target instanceof HTMLElement && (event.target.isContentEditable
          || event.target.closest('input,textarea,select,button,a,[role="textbox"]')))) return;
      if (card && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        event.preventDefault();
        void decide(event.key === 'ArrowRight' ? 'like' : 'skip');
      }
    }
    window.addEventListener('keydown', keyboard);
    return () => window.removeEventListener('keydown', keyboard);
  }, [card, decide]);

  function reload() {
    setCursor(null); setIndex(0); setPage(null); setLoadError(false); setSendError('');
    setRetry(value => value + 1);
  }

  return <>
    {loadError ? <Problem retry={reload}>Nie udało się wczytać profili.</Problem> : !page
      ? <Loading>Wczytywanie profili…</Loading> : !card
        ? <Empty icon={<Compass size={29} />} title="To już wszystkie profile">
          <button className="secondary" onClick={editFilters}>Zmień filtry</button>
        </Empty> : <div className="deck">
          <ProfileCard key={card.id} card={card} busy={busy} decide={decision => void decide(decision)}
            onSafety={() => { if (!pending.current) setSafety(true); }}
            actions={<div className="swipe-actions" aria-label="Oceń profil">
            <button type="button" className="swipe-action pass" aria-label="Pomiń profil" disabled={busy} onClick={() => void decide('skip')}><X size={29} /></button>
            <button type="button" className="swipe-action like-button" aria-label="Polub profil" disabled={busy} onClick={() => void decide('like')}><Heart fill="currentColor" size={26} /></button>
            </div>} />
          {sendError && <Problem>{sendError}<button className="text-button" onClick={reload}>Odśwież profile</button></Problem>}
          {busy && <span className="sr-only" role="status">Zapisywanie decyzji…</span>}
        </div>}
    {safety && card && <SafetyMenu name={card.display_name} person={card.id} close={() => setSafety(false)}
      removed={() => { setSafety(false); advance(); }} />}
    {pair && <PairAnnouncement id={pair} close={() => setPair(null)} openChat={() => openChat(pair)} />}
  </>;
}

export function Discover({ filters, ownGoals, apply, openChat }: {
  filters: Filters; ownGoals: Goal[]; apply: (filters: Filters) => void; openChat: (id: string) => void;
}) {
  const [isFiltering, setFiltering] = useState(false);
  const [revision, setRevision] = useState(0);
  return <>
    <div className="page-heading"><h1>Odkrywaj</h1>
      <button className="secondary filter-button" onClick={() => setFiltering(true)}><SlidersHorizontal size={18} /> Filtry</button>
    </div>
    <Deck key={`${revision}${JSON.stringify(filters)}`} filters={filters} openChat={openChat}
      editFilters={() => setFiltering(true)} isFiltering={isFiltering} />
    {isFiltering && <FilterForm filters={filters} ownGoals={ownGoals} close={() => setFiltering(false)}
      apply={next => { apply(next); setRevision(value => value + 1); setFiltering(false); }} />}
  </>;
}
