import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { User } from '@supabase/supabase-js';
import { ArrowUpRight, Compass, Download, HeartHandshake, UserRound } from 'lucide-react';
import '@fontsource-variable/manrope';
import { appBaseUrl, db, isConfigured, ownProfile } from './api';
import { defaultFilters, needsGenderUpdate, type Filters, type Profile } from './domain';
import { Discover } from './Discover';
import { ProfileEditor } from './Profile';
import { Chat, Pairs } from './Conversations';
import { Brand, Loading, Problem } from './ui';
import { PasswordDialog, type PasswordMode } from './PasswordDialog';
import { Demo } from './Demo';
import { androidDownload, beginGoogle, isNative, restoreOAuth } from './native';
import runners from './assets/biegacze.jpg';
import './style.css';
import { I18nProvider, LanguageSwitch, useI18n } from './i18n';

type Tab = 'odkrywaj' | 'pary' | 'profil';
const tabs = [
  { id: 'odkrywaj', label: 'Odkrywaj', icon: Compass },
  { id: 'pary', label: 'Pary', icon: HeartHandshake },
  { id: 'profil', label: 'Profil', icon: UserRound },
] as const;

function readRoute(): { tab: Tab; match?: string } {
  const match = /^#\/pary\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i.exec(location.hash);
  if (match) return { tab: 'pary', match: match[1] };
  return { tab: location.hash === '#/pary' ? 'pary' : location.hash === '#/profil' ? 'profil' : 'odkrywaj' };
}

function Landing({ authError }: { authError: string | null }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(authError);
  const [passwordMode, setPasswordMode] = useState<PasswordMode | null>(null);
  useEffect(() => { setError(authError); }, [authError]);

  async function login() {
    setBusy(true);
    setError(null);
    try {
      await beginGoogle();
      if (isNative) setBusy(false);
    } catch {
      setError('Nie udało się rozpocząć logowania Google. Spróbuj ponownie.');
      setBusy(false);
    }
  }

  return <div className="landing">
    <header className="landing-header"><Brand /><LanguageSwitch /></header>
    <main className="landing-main">
      <div className="landing-copy">
        <p className="section-kicker">{t("Randki i znajomości dla aktywnych")}</p>
        <h1>{t("Znajdź kogoś")}<br className="desktop-break" /> {t("w swoim")} <em>{t("tempie")}</em></h1>
        <p className="landing-description">{t("Poznaj osoby, z którymi chcesz pobiec, potrenować albo po prostu pogadać.")}</p>
        <button className="primary google-button" disabled={busy || !isConfigured} onClick={() => void login()}>
          <span className="google-mark" aria-hidden="true">G</span>
          {busy ? t("Łączenie z Google…") : t("Kontynuuj z Google")}<ArrowUpRight size={19} aria-hidden="true" />
        </button>
        <div className="auth-options">
          <button className="secondary" disabled={busy || !isConfigured} onClick={() => setPasswordMode('login')}>
            {t("Zaloguj się e-mailem")}
          </button>
          <button className="secondary" disabled={busy || !isConfigured} onClick={() => setPasswordMode('register')}>
            {t("Zarejestruj się")}
          </button>
        </div>
        <div className="landing-links">
          <a className="text-button" href="#/demo">{t('Wypróbuj demo')}</a>
          {!isNative && <a className="text-button" href={androidDownload}><Download size={18} aria-hidden="true" />
            {t('Pobierz na Androida (.apk)')}</a>}
        </div>
        {!isConfigured && <Problem>{t("Logowanie wymaga konfiguracji projektu Supabase.")}</Problem>}
        {error && <Problem>{error}</Problem>}
        <p className="age-note"><span>18+</span> {t("Tylko dla osób pełnoletnich")}</p>
      </div>
      <figure className="landing-photo"><img src={runners} alt={t("Dwie osoby biegną nad morzem")} fetchPriority="high" /></figure>
    </main>
    {passwordMode && <PasswordDialog mode={passwordMode} switchMode={setPasswordMode} close={() => setPasswordMode(null)} />}
  </div>;
}

function Member({ user }: { user: User }) {
  const { t } = useI18n();
  const [profile, setProfile] = useState<Profile | null | undefined>();
  const [profileError, setProfileError] = useState(false);
  const [authError, setAuthError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [route, setRoute] = useState(readRoute);
  const [filters, setFilters] = useState<Filters>(defaultFilters);
  const [closed, setClosed] = useState(false);
  const genderUpdateRequired = profile ? needsGenderUpdate(profile) : false;

  useEffect(() => {
    let running = true;
    ownProfile(user.id).then(result => { if (running) setProfile(result); })
      .catch(() => { if (running) setProfileError(true); });
    return () => { running = false; };
  }, [user.id, retry]);

  useEffect(() => {
    function routeChange() { setRoute(readRoute()); window.scrollTo(0, 0); }
    window.addEventListener('hashchange', routeChange);
    return () => window.removeEventListener('hashchange', routeChange);
  }, []);

  useEffect(() => {
    if (profile && !location.hash) history.replaceState(null, '', '#/odkrywaj');
  }, [profile]);

  function saved(updated: Profile) {
    if (!profile || profile.goals.length !== updated.goals.length || profile.goals.some(goal => !updated.goals.includes(goal))) {
      setFilters(current => ({ ...current, goals: [] }));
    }
    if (!profile || genderUpdateRequired) location.hash = '/odkrywaj';
    setProfile(updated);
  }

  async function signOut() {
    setAuthError(false);
    try {
      const { error } = await db().auth.signOut({ scope: 'local' });
      if (error) throw error;
      history.replaceState(null, '', appBaseUrl);
    } catch {
      setAuthError(true);
    }
  }

  function openChat(id: string) {
    setClosed(false);
    location.hash = `/pary/${id}`;
  }
  function closeChat(inaccessible = false) {
    setClosed(inaccessible);
    location.hash = '/pary';
    setRoute({ tab: 'pary' });
  }

  return <div className="member">
    <header className="app-header"><div className="app-header-inner"><Brand />
      <div className="app-header-actions"><a className="text-button" href="#/demo" aria-label={t('Wypróbuj demo')}>Demo</a>
        <LanguageSwitch /></div>
    </div></header>
    <main className="app-main" id="main">
      {profileError ? <Problem retry={() => { setProfileError(false); setRetry(value => value + 1); }}>
        {t("Nie udało się wczytać Twojego profilu.")}
      </Problem> : profile === undefined ? <Loading>{t("Wczytywanie profilu…")}</Loading>
        : !profile || genderUpdateRequired || route.tab === 'profil' ? <ProfileEditor id={user.id} profile={profile} saved={saved} signOut={() => void signOut()} />
          : route.tab === 'odkrywaj' ? <Discover filters={filters} ownGoals={profile.goals} apply={setFilters} openChat={openChat} />
            : route.match ? <Chat key={route.match} id={route.match} viewer={user.id}
              back={() => closeChat()} unavailable={() => closeChat(true)} />
              : <>{closed && <p className="notice" role="status">{t("Rozmowa jest już niedostępna.")}</p>}<Pairs open={openChat} /></>}
      {authError && <Problem retry={() => void signOut()}>{t("Nie udało się wylogować.")}</Problem>}
      {profileError && <button className="secondary" onClick={() => void signOut()}>{t("Wyloguj się")}</button>}
    </main>
    {profile && !genderUpdateRequired && <nav className="bottom-nav" aria-label={t("Nawigacja główna")}><div>
      {tabs.map(({ id, label, icon: Icon }) => <a key={id} href={`#/${id}`} aria-current={route.tab === id ? 'page' : undefined}
        onClick={() => { if (id === 'pary') setClosed(false); }}><span><Icon size={22} aria-hidden="true" /></span>{t(label)}</a>)}
    </div></nav>}
  </div>;
}

function App({ authError }: { authError: string | null }) {
  const { t } = useI18n();
  const [user, setUser] = useState<User | null | undefined>(isConfigured ? undefined : null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [demo, setDemo] = useState(() => location.hash === '#/demo');
  useEffect(() => {
    function routeChange() { setDemo(location.hash === '#/demo'); }
    window.addEventListener('hashchange', routeChange);
    return () => window.removeEventListener('hashchange', routeChange);
  }, []);
  useEffect(() => {
    if (!isConfigured) return;
    let active = true;
    const { data: { subscription } } = db().auth.onAuthStateChange((_event, session) => {
      if (active) { setUser(session?.user ?? null); setError(false); }
    });
    db().auth.getSession().then(({ data, error: restoreError }) => {
      if (!active) return;
      if (restoreError) setError(true);
      else setUser(data.session?.user ?? null);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; subscription.unsubscribe(); };
  }, [retry]);

  if (demo) return <Demo signedIn={!!user} />;
  if (error) return <main className="app-main"><Problem retry={() => { setError(false); setRetry(value => value + 1); }}>
    {t("Nie udało się przywrócić sesji.")}
  </Problem></main>;
  if (user === undefined) return <main className="app-main"><Loading>{t("Przywracanie sesji…")}</Loading></main>;
  if (!user) return <Landing authError={authError} />;
  return <Member key={user.id} user={user} />;
}

function Startup() {
  const [authError, setAuthError] = useState<string | null | undefined>();
  useEffect(() => {
    void restoreOAuth(setAuthError).catch(() => setAuthError('Logowanie Google nie zostało zakończone. Spróbuj ponownie.'));
  }, []);
  return authError === undefined
    ? <main className="app-main"><Loading>Uruchamianie…</Loading></main>
    : <App authError={authError} />;
}

createRoot(document.getElementById('root')!).render(<I18nProvider><Startup /></I18nProvider>);
