import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Camera, Download, Eye, LogOut } from 'lucide-react';
import { avatarBucket, db, errorText, ownProfile, resizeAvatar } from './api';
import { ageAt, genderKeys, genders, goalKeys, goals, isGender, needsGenderUpdate, sportLabel, sports, toggle, type Gender, type Goal, type Profile, type Sport } from './domain';
import { ProfileCard } from './Card';
import { Modal, Problem, useAvatar } from './ui';
import { useI18n } from './i18n';
import { androidDownload, isNative } from './native';

export function ProfileEditor({ id, profile, saved, signOut }: {
  id: string; profile: Profile | null; saved: (profile: Profile) => void; signOut: () => void;
}) {
  const { t } = useI18n();
  const [name, setName] = useState(profile?.display_name ?? '');
  const [birth, setBirth] = useState(profile?.birth_date ?? '');
  const [city, setCity] = useState(profile?.city ?? '');
  const [gender, setGender] = useState<Gender | ''>(profile && isGender(profile.gender) ? profile.gender : '');
  const [preferences, setPreferences] = useState<Gender[]>(profile?.preferences.filter(isGender) ?? []);
  const [selectedGoals, setGoals] = useState<Goal[]>(profile?.goals ?? []);
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [selectedSports, setSports] = useState<Sport[]>(profile?.sports ?? []);
  const [height, setHeight] = useState(profile?.height_cm.toString() ?? '');
  const [weight, setWeight] = useState(profile?.weight_kg.toString() ?? '');
  const [hideWeight, setHideWeight] = useState(profile?.hide_weight ?? true);
  const [avatar, setAvatar] = useState<Blob | null>(null);
  const [localUrl, setLocalUrl] = useState<string>();
  const [processing, setProcessing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [preview, setPreview] = useState(false);
  const saving = useRef(false);
  const remoteUrl = useAvatar(profile?.avatar_path ?? null);

  useEffect(() => {
    if (!avatar) { setLocalUrl(undefined); return; }
    const source = URL.createObjectURL(avatar);
    setLocalUrl(source);
    return () => URL.revokeObjectURL(source);
  }, [avatar]);

  async function pick(file?: File) {
    if (!file) return;
    setError('');
    setNotice('');
    setProcessing(true);
    try {
      setAvatar(await resizeAvatar(file));
    } catch (failure) {
      setError(errorText(failure, 'Zdjęcie nie mogło zostać przetworzone. Wybierz inny plik.'));
    } finally {
      setProcessing(false);
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (saving.current || processing) return;
    setError('');
    setNotice('');
    if (!profile && ageAt(birth) < 18) { setError('Wspólne Tempo jest dostępne od 18 lat.'); return; }
    if (!name.trim() || !city.trim() || !gender || !preferences.length || !selectedGoals.length
      || !selectedSports.length || !bio.trim() || (!avatar && !profile)) {
      setError('Uzupełnij wszystkie pola, dodaj zdjęcie i wybierz co najmniej jeden cel, sport i preferencję.');
      return;
    }
    saving.current = true;
    setBusy(true);
    let path: string | null = null;
    let committed = false;
    try {
      if (avatar) {
        path = `${id}/${crypto.randomUUID()}.jpg`;
        const { error: uploadError } = await avatarBucket().upload(path, avatar, {
          contentType: 'image/jpeg', cacheControl: '60', upsert: false,
        });
        if (uploadError) throw uploadError;
      }
      const { data: oldAvatar, error: saveError } = await db().rpc('save_profile', {
        p_name: name, p_birth_date: birth, p_city: city, p_gender: gender, p_preferences: preferences,
        p_goals: selectedGoals, p_bio: bio, p_sports: selectedSports, p_height: Number(height),
        p_weight: Number(weight), p_hide_weight: hideWeight, p_avatar: path,
      });
      if (saveError) throw saveError;
      committed = true;
      const updated = await ownProfile(id);
      if (!updated) throw new Error('Zapisano profil, ale trzeba ponowić odczyt.');
      saved(updated);
      setAvatar(null);
      setNotice('Profil zapisany.');
      if (typeof oldAvatar === 'string') {
        try {
          const { error: cleanupError } = await avatarBucket().remove([oldAvatar]);
          if (cleanupError) throw cleanupError;
        } catch {
          setNotice('Profil zapisany. Ponowienie usunięcia poprzedniego zdjęcia może być konieczne.');
        }
      }
    } catch (failure) {
      if (path && !committed) {
        // Storage also denies removal if an interrupted response followed a successful commit.
        void avatarBucket().remove([path]).catch(() => undefined);
      }
      setError(errorText(failure, committed
        ? 'Profil zapisano. Odśwież stronę, aby wczytać zmiany.'
        : 'Nie udało się zapisać profilu. Sprawdź dane i spróbuj ponownie.'));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return <>
    <div className="page-heading"><h1>{profile ? t("Profil") : t("Utwórz profil")}</h1>
      {profile && <button className="icon-button" aria-label={t("Podgląd własnej karty")} onClick={() => setPreview(true)}><Eye size={21} /></button>}
    </div>
    {profile && needsGenderUpdate(profile) &&
      <p className="notice" role="status">{t("Uzupełnij płeć i preferencje, aby wrócić do odkrywania.")}</p>}
    <form className="form-panel" onSubmit={save}>
      <fieldset disabled={busy || processing}>
        <legend className="sr-only">{t("Dane profilu")}</legend>
        <label className="photo-input">
          <span className="profile-thumbnail">{localUrl || remoteUrl
            ? <img src={localUrl || remoteUrl || ''} alt={t("Twoje zdjęcie")} /> : <Camera size={24} aria-hidden="true" />}</span>
          <span><strong>{profile || avatar ? t("Zmień zdjęcie") : t("Dodaj zdjęcie")}</strong>
            <small>{t("Jedno zdjęcie · JPEG, PNG lub WebP · do 5 MB")}</small></span>
          <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" onChange={event => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            void pick(file);
          }} />
        </label>
        <label>{t("Imię lub pseudonim")}<input value={name} onChange={event => setName(event.target.value)} required maxLength={60} autoComplete="nickname" /></label>
        <div className="two-fields">
          <label>{t("Data urodzenia")}<input type="date" value={birth} onChange={event => setBirth(event.target.value)}
            required readOnly={!!profile} min="1900-01-01" autoComplete="bday" />
            <small>{profile ? t("Data została zapisana.") : t("Na karcie widoczny będzie wiek.")}</small></label>
          <label>{t("Miasto")}<input value={city} onChange={event => setCity(event.target.value)} required maxLength={80} autoComplete="address-level2" /></label>
        </div>
        <label>{t("Płeć")}<select value={gender} required onChange={event => setGender(event.target.value as Gender | '')}>
          <option value="">{t("Wybierz")}</option>{genderKeys.map(value => <option key={value} value={value}>{t(genders[value])}</option>)}
        </select></label>
        <fieldset><legend>{t("Kogo chcesz poznawać?")}</legend>
          <div className="choices">
            <label className="choice"><input type="checkbox" checked={preferences.length === genderKeys.length}
              onChange={event => setPreferences(event.target.checked ? [...genderKeys] : [])} />{t("Wszyscy")}</label>
            {genderKeys.map(value => <label className="choice" key={value}><input type="checkbox" checked={preferences.includes(value)}
              onChange={() => setPreferences(toggle(preferences, value))} />{t(genders[value])}</label>)}
          </div>
        </fieldset>
        <fieldset><legend>{t("Czego szukasz?")}</legend><p className="field-note">{t("Wybierz co najmniej jeden cel.")}</p>
          <div className="goal-choices">{goalKeys.map(value => <label key={value}>
            <input type="checkbox" checked={selectedGoals.includes(value)} onChange={() => setGoals(toggle(selectedGoals, value))} />
            <span><strong><span aria-hidden="true">{goals[value].icon} </span>{t(goals[value].label)}</strong>
              <small>{t(goals[value].description)}</small></span>
          </label>)}</div>
        </fieldset>
        <label>{t("O mnie")}<textarea rows={4} value={bio} onChange={event => setBio([...event.target.value].slice(0, 300).join(''))} required />
          <small>{[...bio].length}/300</small></label>
        <fieldset><legend>{t("Twoje sporty")}</legend><p className="field-note">{t("Wybierz od 1 do 5 dyscyplin.")}</p>
          <div className="choices">{sports.map(sport => <label className="choice sport" key={sport}>
            <input type="checkbox" checked={selectedSports.includes(sport)}
              disabled={selectedSports.length === 5 && !selectedSports.includes(sport)}
              onChange={() => setSports(toggle(selectedSports, sport))} />{t(sportLabel(sport))}
          </label>)}</div>
        </fieldset>
        <div className="two-fields">
          <label>{t("Wzrost (cm)")}<input type="number" value={height} onChange={event => setHeight(event.target.value)} min={1} max={999} required /></label>
          <label>{t("Waga (kg)")}<input type="number" value={weight} onChange={event => setWeight(event.target.value)} min={1} max={999} required /></label>
        </div>
        <label className="inline-check"><input type="checkbox" checked={hideWeight} onChange={event => setHideWeight(event.target.checked)} /> {t("Ukryj wagę na karcie")}</label>
      </fieldset>
      {error && <Problem>{error}</Problem>}
      {notice && <p className="notice" role="status">{t(notice)}</p>}
      <button className="primary full" disabled={busy || processing}>{busy ? t("Zapisywanie…") : processing ? t("Przetwarzanie zdjęcia…") : t("Zapisz profil")}</button>
    </form>
    <div className="profile-actions">
      {!isNative && <a className="text-button" href={androidDownload}><Download size={18} aria-hidden="true" />{t('Pobierz na Androida (.apk)')}</a>}
      <button className="text-button" onClick={signOut} disabled={busy}><LogOut size={18} /> {t("Wyloguj się")}</button>
    </div>
    {preview && profile && <Modal title={t("Podgląd karty")} close={() => setPreview(false)}>
      <ProfileCard card={{ ...profile, age: ageAt(profile.birth_date),
        weight_kg: profile.hide_weight ? null : profile.weight_kg, shared_goals: [], shared_sports: [], score: 0 }} />
    </Modal>}
  </>;
}
