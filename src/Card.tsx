import type { CSSProperties, PointerEvent, ReactNode } from 'react';
import { useRef, useState } from 'react';
import { Heart, MapPin, X } from 'lucide-react';
import { sportLabel, type Card, type Decision } from './domain';
import { Avatar, GoalTags, SafetyButton } from './ui';
import { useI18n } from './i18n';

export function ProfileCard({ card, decide, busy = false, onSafety, actions, photo }: {
  card: Card; decide?: (decision: Decision) => void; busy?: boolean; onSafety?: () => void; actions?: ReactNode; photo?: ReactNode;
}) {
  const { t } = useI18n();
  const gesture = useRef<{ id: number; x: number; y: number; horizontal: boolean } | null>(null);
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);

  function start(event: PointerEvent<HTMLElement>) {
    if (!decide || busy || !event.isPrimary || event.button !== 0 || gesture.current
      || (event.target as HTMLElement).closest('button, a')) return;
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, horizontal: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function move(event: PointerEvent<HTMLElement>) {
    const pointer = gesture.current;
    if (!pointer || pointer.id !== event.pointerId) return;
    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    if (!pointer.horizontal) {
      if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) { reset(); return; }
      if (Math.abs(dx) < 8) return;
      pointer.horizontal = true;
      setDragging(true);
    }
    setOffset(dx);
  }
  function reset() {
    gesture.current = null;
    setDragging(false);
    setOffset(0);
  }
  function end(event: PointerEvent<HTMLElement>) {
    const pointer = gesture.current;
    if (!pointer || pointer.id !== event.pointerId) return;
    const dx = event.clientX - pointer.x;
    const confirm = pointer.horizontal && Math.abs(dx) >= event.currentTarget.clientWidth * .30;
    reset();
    if (confirm) decide?.(dx > 0 ? 'like' : 'skip');
  }

  const style = { '--shift': `${offset}px`, '--rotation': `${Math.max(-15, Math.min(15, offset / 15))}deg` } as CSSProperties;
  return <article className={`profile-card ${decide ? 'gesture' : ''} ${dragging ? 'dragging' : ''}`}
    style={style} onPointerDown={start} onPointerMove={move} onPointerUp={end}
    onPointerCancel={reset} onLostPointerCapture={reset}>
    <div className="profile-photo">
      {photo ?? <Avatar path={card.avatar_path} name={card.display_name} />}
      {onSafety && <SafetyButton open={onSafety} />}
      {Math.abs(offset) > 18 && <span className={`stamp ${offset > 0 ? 'like' : 'skip'}`} aria-hidden="true">
        {offset > 0 ? t("Lubię") : t("Pomijam")}
      </span>}
      <div className="photo-caption">
        <h2>{card.display_name}, {card.age}</h2>
        <p><MapPin size={16} aria-hidden="true" />{card.city}</p>
      </div>
    </div>
    {actions}
    <div className="profile-details">
      <p className="measure">{card.height_cm} cm{card.weight_kg !== null && ` · ${card.weight_kg} kg`}</p>
      <ul className="tags sports" aria-label={t("Dyscypliny")}>{card.sports.map(sport => <li key={sport}
        className={card.shared_sports.includes(sport) ? 'shared' : ''}>
        {card.shared_sports.includes(sport) && <span className="sr-only">{t("Wspólny sport:")} </span>}{t(sportLabel(sport))}
      </li>)}</ul>
      <GoalTags values={card.goals} shared={card.shared_goals} />
      <p className="bio">{card.bio}</p>
    </div>
  </article>;
}

export function SwipeActions({ decide, busy = false }: { decide: (decision: Decision) => void; busy?: boolean }) {
  const { t } = useI18n();
  return <div className="swipe-actions" aria-label={t('Oceń profil')}>
    <button type="button" className="swipe-action pass" aria-label={t('Pomiń profil')} disabled={busy}
      onClick={() => decide('skip')}><X size={29} /></button>
    <button type="button" className="swipe-action like-button" aria-label={t('Polub profil')} disabled={busy}
      onClick={() => decide('like')}><Heart fill="currentColor" size={26} /></button>
  </div>;
}
