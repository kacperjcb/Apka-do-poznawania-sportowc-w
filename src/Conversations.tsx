import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, ChevronUp, HeartHandshake, MessageCircle, Send, Sparkles } from 'lucide-react';
import { activeMatches, db, errorText, messagePage, sendMessage } from './api';
import { icebreaker, mergeMessages, serverDate, type Match, type Message } from './domain';
import { Avatar, Empty, GoalTags, Loading, Problem, SafetyButton, SafetyMenu } from './ui';
import { useI18n } from './i18n';

const CHECK_INTERVAL = 10000;
const displayTime = {
  pl: new Intl.DateTimeFormat('pl-PL', { hour: '2-digit', minute: '2-digit' }),
  en: new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' }),
};

export function Pairs({ open }: { open: (id: string) => void }) {
  const { t, language } = useI18n();
  const [pairs, setPairs] = useState<Match[] | null>(null);
  const [error, setError] = useState(false);
  const refresh = useRef<() => void>(() => {});

  useEffect(() => {
    let alive = true;
    let loading = false;
    let queued = false;
    async function load() {
      if (loading) { queued = true; return; }
      loading = true;
      try {
        const data = await activeMatches();
        if (alive) { setPairs(data); setError(false); }
      } catch {
        if (alive) setError(true);
      } finally {
        loading = false;
        if (alive && queued) { queued = false; void load(); }
      }
    }
    refresh.current = load;
    const channel = db().channel(`pairs-${crypto.randomUUID()}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'matches' }, () => void load())
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'matches' }, () => void load())
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, () => void load())
      .subscribe(status => { if (status === 'SUBSCRIBED') void load(); });
    void load();
    const timer = window.setInterval(load, CHECK_INTERVAL);
    window.addEventListener('online', load);
    window.addEventListener('focus', load);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener('online', load);
      window.removeEventListener('focus', load);
      void db().removeChannel(channel);
    };
  }, []);

  return <>
    <div className="page-heading"><h1>{t("Pary")}</h1></div>
    {error && <Problem retry={() => refresh.current()}>{t("Nie udało się odświeżyć par.")}</Problem>}
    {!pairs ? !error && <Loading>{t("Wczytywanie par…")}</Loading> : pairs.length === 0
      ? <Empty icon={<HeartHandshake size={30} />} title={t("Nie masz jeszcze par")}>
        <p>{t("Gdy polubicie się nawzajem, tutaj rozpoczniesz rozmowę.")}</p>
        <a className="primary" href="#/odkrywaj">{t("Odkrywaj")}</a>
      </Empty> : <ul className="pair-list">{pairs.map(pair => <li key={pair.id}>
        <button className="pair-row" onClick={() => open(pair.id)}>
          <Avatar path={pair.avatar_path} name={pair.display_name} />
          <span className="pair-person"><strong>{pair.display_name}</strong>
            <span>{pair.last_message ?? t("Zacznij rozmowę")}</span>
            {pair.shared_goals.length > 0 && <span className="pair-goal-text"><GoalTags values={pair.shared_goals} /></span>}
          </span>
          <time dateTime={pair.activity_at}>{displayTime[language].format(serverDate(pair.activity_at))}</time>
        </button>
      </li>)}</ul>}
  </>;
}

export function Chat({ id, viewer, back, unavailable }: {
  id: string; viewer: string; back: () => void; unavailable: () => void;
}) {
  const { t, language } = useI18n();
  const [match, setMatch] = useState<Match | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [refreshError, setRefreshError] = useState(false);
  const [older, setOlder] = useState(false);
  const [paging, setPaging] = useState(false);
  const [pageError, setPageError] = useState(false);
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [safety, setSafety] = useState(false);
  const alive = useRef(false);
  const busy = useRef(false);
  const retryMessage = useRef<{ id: string; text: string } | null>(null);
  const pagingRef = useRef(false);
  const refresh = useRef<() => void>(() => {});
  const scroller = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const stickToEnd = useRef(true);
  const scrollBefore = useRef<{ height: number; top: number } | null>(null);
  const onUnavailable = useRef(unavailable);
  onUnavailable.current = unavailable;

  useEffect(() => {
    alive.current = true;
    let initialized = false;
    let loading = false;
    let queued = false;
    let watermark: Message | undefined;
    let closed = false;
    async function synchronize() {
      if (closed) return;
      if (loading) { queued = true; return; }
      loading = true;
      try {
        const [current] = await activeMatches(id);
        if (!alive.current || closed) return;
        if (!current) {
          closed = true;
          onUnavailable.current();
          return;
        }
        setMatch(current);
        if (!initialized) {
          const latest = await messagePage(id, 'older');
          if (!alive.current || closed) return;
          watermark = latest[0];
          setOlder(latest.length === 30);
          setMessages(existing => mergeMessages(existing, latest));
          initialized = true;
        } else {
          let batch: Message[];
          do {
            const next = await messagePage(id, 'newer', watermark);
            batch = next;
            if (!alive.current || closed) return;
            if (batch.length > 0) {
              watermark = batch[batch.length - 1];
              setMessages(existing => mergeMessages(existing, next));
            }
          } while (batch.length === 30);
        }
        setStatus('ready');
        setRefreshError(false);
      } catch {
        if (alive.current && !closed) {
          if (!initialized) setStatus('error');
          else setRefreshError(true);
        }
      } finally {
        loading = false;
        if (alive.current && !closed && queued) { queued = false; void synchronize(); }
      }
    }
    refresh.current = synchronize;
    const channel = db().channel(`chat-${id}-${crypto.randomUUID()}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `match_id=eq.${id}` }, event => {
        if (!alive.current || closed) return;
        if (initialized) setMessages(existing => mergeMessages(existing, [event.new as Message]));
        else void synchronize();
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'matches', filter: `id=eq.${id}` }, () => void synchronize())
      .subscribe(state => { if (state === 'SUBSCRIBED') void synchronize(); });
    void synchronize();
    const timer = window.setInterval(synchronize, CHECK_INTERVAL);
    window.addEventListener('online', synchronize);
    window.addEventListener('focus', synchronize);
    return () => {
      alive.current = false;
      closed = true;
      clearInterval(timer);
      window.removeEventListener('online', synchronize);
      window.removeEventListener('focus', synchronize);
      void db().removeChannel(channel);
    };
  }, [id]);

  useLayoutEffect(() => {
    const node = scroller.current;
    if (!node) return;
    if (scrollBefore.current) {
      node.scrollTop = scrollBefore.current.top + node.scrollHeight - scrollBefore.current.height;
      scrollBefore.current = null;
    } else if (stickToEnd.current) node.scrollTop = node.scrollHeight;
  }, [messages, status]);

  async function loadOlder() {
    if (!messages[0] || pagingRef.current) return;
    pagingRef.current = true;
    setPaging(true);
    setPageError(false);
    try {
      const result = await messagePage(id, 'older', messages[0]);
      if (!alive.current) return;
      const node = scroller.current;
      if (result.length && node) scrollBefore.current = { height: node.scrollHeight, top: node.scrollTop };
      setMessages(existing => mergeMessages(existing, result));
      setOlder(result.length === 30);
    } catch {
      if (alive.current) setPageError(true);
    } finally {
      pagingRef.current = false;
      if (alive.current) setPaging(false);
    }
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    const text = body.trim();
    if (!text || [...text].length > 1000 || busy.current) return;
    if (retryMessage.current?.text !== text) retryMessage.current = { id: crypto.randomUUID(), text };
    busy.current = true;
    setSending(true);
    setSendError('');
    try {
      const message = await sendMessage(id, retryMessage.current.id, text);
      retryMessage.current = null;
      if (!alive.current) return;
      stickToEnd.current = true;
      setMessages(existing => mergeMessages(existing, [message]));
      setBody(current => current === body ? '' : current);
    } catch (failure) {
      if (alive.current) {
        setSendError(errorText(failure, 'Nie udało się wysłać wiadomości. Spróbuj ponownie.'));
        refresh.current();
      }
    } finally {
      busy.current = false;
      if (alive.current) setSending(false);
    }
  }

  return <>
    <div className="chat-heading">
      <button className="icon-button" aria-label={t("Wróć do par")} onClick={back}><ArrowLeft size={22} /></button>
      {match && <Avatar path={match.avatar_path} name={match.display_name} />}
      <h1>{match?.display_name ?? t("Rozmowa")}</h1>
      {match && <SafetyButton open={() => setSafety(true)} />}
    </div>
    {match && match.shared_goals.length > 0 && <div className="chat-goals"><GoalTags values={match.shared_goals} /></div>}
    {status === 'loading' && <Loading>{t("Wczytywanie rozmowy…")}</Loading>}
    {status === 'error' && <Problem retry={() => refresh.current()}>{t("Nie udało się otworzyć rozmowy.")}</Problem>}
    {status === 'ready' && match && <section className="chat-panel" aria-label={t("Rozmowa")}>
      {refreshError && <Problem retry={() => refresh.current()}>{t("Nie udało się odświeżyć rozmowy.")}</Problem>}
      <div className="message-scroll" ref={scroller} onScroll={event => {
        const node = event.currentTarget;
        stickToEnd.current = node.scrollHeight - node.clientHeight - node.scrollTop < 64;
      }}>
        {older && <button className="text-button older-button" onClick={() => void loadOlder()} disabled={paging}>
          <ChevronUp size={17} />{paging ? t("Wczytywanie…") : t("Wczytaj starsze wiadomości")}
        </button>}
        {pageError && <Problem retry={() => void loadOlder()}>{t("Nie udało się wczytać starszych wiadomości.")}</Problem>}
        {messages.length === 0 ? <Empty icon={<MessageCircle size={25} />} title={t("Zacznij rozmowę")}>
          <button type="button" className="secondary starter" disabled={!!body.trim()} onClick={() => {
            setBody(t(icebreaker(match.shared_sports[0]))); composer.current?.focus();
          }}><Sparkles size={17} aria-hidden="true" />{t(icebreaker(match.shared_sports[0]))}</button>
        </Empty> : <ol className="messages" role="log" aria-label={t("Wiadomości")} aria-relevant="additions">{messages.map(message => {
          const own = message.sender_id === viewer;
          return <li key={message.id} className={own ? 'outgoing' : 'incoming'}>
            <span className="sr-only">{own ? t("Ty") : match.display_name}: </span>
            <p>{message.body}</p><time dateTime={message.created_at} title={serverDate(message.created_at).toLocaleString(language === 'pl' ? 'pl-PL' : 'en-GB')}>
              {displayTime[language].format(serverDate(message.created_at))}
            </time>
          </li>;
        })}</ol>}
      </div>
      {sendError && <Problem>{sendError}</Problem>}
      <form className="composer" onSubmit={send}>
        <textarea ref={composer} value={body} rows={2} aria-label={t("Wiadomość")}
          placeholder={t("Napisz wiadomość…")} onChange={event => setBody([...event.target.value].slice(0, 1000).join(''))} />
        <button className="primary icon-button" aria-label={t("Wyślij wiadomość")} disabled={!body.trim() || sending}><Send size={20} /></button>
      </form>
    </section>}
    {safety && match && <SafetyMenu name={match.display_name} person={match.partner_id} match={id}
      close={() => setSafety(false)} removed={back} />}
  </>;
}
