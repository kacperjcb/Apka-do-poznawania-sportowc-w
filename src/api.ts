import { createClient } from '@supabase/supabase-js';
import type { Card, Decision, Filters, Match, Message, Profile } from './domain';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const configured = !!url && /^https?:\/\//.test(url) && !!key?.startsWith('sb_publishable_');
const client = configured ? createClient(url, key, {
  auth: { flowType: 'pkce', detectSessionInUrl: false },
}) : null;
export const isConfigured = client !== null;
export const appBaseUrl = new URL(import.meta.env.BASE_URL, window.location.origin).href;

export function db() {
  if (!client) throw new Error('Skonfiguruj adres projektu i klucz publiczny Supabase.');
  return client;
}

export async function passwordAuth(mode: 'login' | 'register', email: string, password: string) {
  // Use the address as a login name without claiming ownership of the mailbox.
  const identifier = new TextEncoder().encode(email.trim().toLowerCase());
  const digest = await crypto.subtle.digest('SHA-256', identifier);
  const account = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  const credentials = { email: `${account}@haslo.wspolne-tempo.invalid`, password };
  const auth = db().auth;
  const { data, error } = mode === 'register'
    ? await auth.signUp(credentials)
    : await auth.signInWithPassword(credentials);
  if (error) throw error;
  if (!data.session) throw new Error('Brak sesji po uwierzytelnieniu.');
}

export async function finishOAuth(callback?: URL) {
  const current = callback ?? new URL(window.location.href);
  const hash = new URLSearchParams(current.hash.slice(1));
  const code = current.searchParams.get('code');
  const oauthError = current.searchParams.get('error') || hash.get('error');
  if (!code && !oauthError) return null;
  if (!callback) history.replaceState(null, '', appBaseUrl);
  if (oauthError) return 'Logowanie Google nie zostało zakończone. Spróbuj ponownie.';
  try {
    const { error } = await db().auth.exchangeCodeForSession(code!);
    if (error) throw error;
    return null;
  } catch {
    return 'Nie udało się dokończyć logowania Google. Spróbuj ponownie w tym samym oknie.';
  }
}

export function errorText(error: unknown, fallback: string) {
  if (typeof error === 'object' && error && 'message' in error && typeof error.message === 'string') {
    if (/^(Rozmowa|Profil|Nie znaleziono zdjęcia|Daty urodzenia|Dodaj własne zdjęcie|Ten profil|Wybierz|Zdjęcie)/.test(error.message)) {
      return error.message;
    }
  }
  return fallback;
}

export async function ownProfile(id: string) {
  const { data, error } = await db().from('profiles').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data as Profile | null;
}

export async function discover(filters: Filters, cursor: Card | null, signal: AbortSignal) {
  const { data, error } = await db().rpc('discover_cards', {
    p_city: filters.city, p_min_age: filters.minAge, p_max_age: filters.maxAge,
    p_sports: filters.sports, p_goals: filters.goals,
    p_after_score: cursor?.score ?? null, p_after_id: cursor?.id ?? null,
  }).abortSignal(signal);
  if (error) throw error;
  return data as Card[];
}

export async function swipe(target: string, decision: Decision) {
  const { data, error } = await db().rpc('swipe', { target, decision });
  if (error) throw error;
  return data as string | null;
}

export async function activeMatches(id: string | null = null) {
  const { data, error } = await db().rpc('active_matches', { p_match: id });
  if (error) throw error;
  return data as Match[];
}

export async function personAction(action: 'block' | 'end' | 'report', target: string, reason: string) {
  const { error } = action === 'end'
    ? await db().rpc('end_match', { p_match: target })
    : await db().rpc(action === 'block' ? 'block_profile' : 'report_profile',
      action === 'block' ? { p_target: target } : { p_target: target, p_reason: reason });
  if (error) throw error;
}

const messageFields = 'id,sender_id,body,created_at';
export async function messagePage(matchId: string, direction: 'older' | 'newer', cursor?: Message) {
  const ascending = direction === 'newer';
  let query = db().from('messages').select(messageFields).eq('match_id', matchId)
    .order('created_at', { ascending }).order('id', { ascending }).limit(30);
  if (cursor) {
    const comparison = ascending ? 'gt' : 'lt';
    query = query.or(`created_at.${comparison}.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.${comparison}.${cursor.id})`);
  }
  const { data, error } = await query;
  if (error) throw error;
  return data as Message[];
}

export async function sendMessage(matchId: string, id: string, body: string) {
  const result = await db().from('messages').insert({ id, match_id: matchId, body })
    .select(messageFields).single();
  if (result.error?.code === '23505') {
    const saved = await db().from('messages').select(messageFields).eq('match_id', matchId).eq('id', id).single();
    if (saved.error) throw saved.error;
    return saved.data as Message;
  }
  if (result.error) throw result.error;
  return result.data as Message;
}

export const avatarBucket = () => db().storage.from('avatars');

export async function resizeAvatar(file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
    throw new Error('Wybierz zdjęcie JPEG, PNG lub WebP o rozmiarze do 5 MB.');
  }
  const source = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = source;
    await image.decode();
    const scale = Math.min(1, 1200 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Zdjęcie nie mogło zostać przetworzone.');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(
      blob => blob && blob.size <= 5 * 1024 * 1024 ? resolve(blob) : reject(new Error('Zdjęcie nie mogło zostać przetworzone.')),
      'image/jpeg', .88,
    ));
  } finally {
    URL.revokeObjectURL(source);
  }
}
