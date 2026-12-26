import { useRef, useState, type FormEvent } from 'react';
import { isAuthError } from '@supabase/supabase-js';
import { passwordAuth } from './api';
import { Modal, Problem } from './ui';
import { useI18n } from './i18n';

export type PasswordMode = 'login' | 'register';

function failureMessage(error: unknown, registering: boolean) {
  if (isAuthError(error)) {
    switch (error.code) {
      case 'invalid_credentials': return 'Nieprawidłowy e-mail lub hasło.';
      case 'email_exists':
      case 'user_already_exists': return 'Konto z tym adresem już istnieje. Zaloguj się e-mailem.';
      case 'weak_password': return 'Ustaw silniejsze hasło, zawierające co najmniej 8 znaków.';
    }
    if (error.status === 429) return 'Zbyt wiele prób. Odczekaj chwilę i spróbuj ponownie.';
  }
  return registering
    ? 'Nie udało się utworzyć konta. Spróbuj ponownie.'
    : 'Nie udało się zalogować. Spróbuj ponownie.';
}

export function PasswordDialog({ mode, switchMode, close }: {
  mode: PasswordMode;
  switchMode: (mode: PasswordMode) => void;
  close: () => void;
}) {
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  const registering = mode === 'register';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      await passwordAuth(mode, email, password);
    } catch (failure) {
      setError(failureMessage(failure, registering));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <Modal title={registering ? t("Zarejestruj się") : t("Zaloguj się e-mailem")}
    close={() => { if (!pending.current) close(); }}>
    <form className="password-form" onSubmit={submit}>
      <label>{t("E-mail")}
        <input type="email" name="username" autoComplete="username" autoCapitalize="none" required
          value={email} onChange={event => setEmail(event.target.value)} disabled={busy} />
      </label>
      <label>{t("Hasło")}
        <input type="password" name="password" autoComplete={registering ? 'new-password' : 'current-password'}
          minLength={registering ? 8 : undefined} required value={password}
          onChange={event => setPassword(event.target.value)} disabled={busy} />
        {registering && <small>{t("Co najmniej 8 znaków.")}</small>}
      </label>
      <p className="field-note">{t("Konto z hasłem i konto Google są oddzielne, nawet przy tym samym adresie.")}</p>
      {error && <Problem>{error}</Problem>}
      <button className="primary full" disabled={busy}>
        {busy ? t("Łączenie…") : registering ? t("Utwórz konto") : t("Zaloguj się")}
      </button>
      <button type="button" className="text-button" disabled={busy} onClick={() => {
        setError('');
        setPassword('');
        switchMode(registering ? 'login' : 'register');
      }}>{registering ? t("Mam już konto") : t("Załóż konto")}</button>
    </form>
  </Modal>;
}
