export const genders = {
  woman: 'Kobieta',
  man: 'Mężczyzna',
} as const;
export type Gender = keyof typeof genders;
export const genderKeys = Object.keys(genders) as Gender[];
export const isGender = (value: string): value is Gender => Object.hasOwn(genders, value);

export const goals = {
  dating: { label: 'Randki', icon: '❤️', description: 'Szukam drugiej połówki.' },
  gym_buddy: { label: 'Gym Buddy', icon: '💪', description: 'Szukam osoby do treningów na siłowni.' },
  sport_buddy: { label: 'Sport Buddy', icon: '🏃', description: 'Szukam osoby do wspólnego uprawiania sportu.' },
  friends: { label: 'Znajomości', icon: '🤝', description: 'Chcę poznać aktywnych ludzi.' },
} as const;
export type Goal = keyof typeof goals;
export const goalKeys = Object.keys(goals) as Goal[];

export const sports = [
  'bieganie', 'siłownia', 'rower', 'pływanie', 'tenis', 'padel', 'piłka nożna', 'siatkówka',
  'koszykówka', 'joga', 'wspinaczka', 'trekking', 'sporty walki', 'taniec', 'inne',
] as const;
export type Sport = typeof sports[number];

const starters: Record<Sport, string> = {
  bieganie: 'Gdzie najchętniej biegasz?',
  siłownia: 'Jak wygląda Twój ulubiony trening na siłowni?',
  rower: 'Jaką trasę rowerową najbardziej lubisz?',
  pływanie: 'Wolisz basen czy pływanie na otwartej wodzie?',
  tenis: 'Na jakim korcie najchętniej grasz?',
  padel: 'Gdzie najchętniej grasz w padla?',
  'piłka nożna': 'Na jakiej pozycji najbardziej lubisz grać?',
  siatkówka: 'Wolisz siatkówkę na hali czy na plaży?',
  koszykówka: 'Gdzie najchętniej grasz w kosza?',
  joga: 'Jaki styl jogi najbardziej Ci odpowiada?',
  wspinaczka: 'Wolisz wspinanie w skałach czy na ściance?',
  trekking: 'Jaki szlak polecasz na weekend?',
  'sporty walki': 'Jaką dyscyplinę trenujesz?',
  taniec: 'Jaki styl tańca najbardziej lubisz?',
  inne: 'Jak najchętniej spędzasz aktywny weekend?',
};
export const icebreaker = (sport?: Sport) => starters[sport ?? 'inne'];

export interface Profile {
  id: string;
  display_name: string;
  birth_date: string;
  city: string;
  gender: string;
  preferences: string[];
  goals: Goal[];
  bio: string;
  sports: Sport[];
  height_cm: number;
  weight_kg: number;
  hide_weight: boolean;
  avatar_path: string;
}

export function needsGenderUpdate(profile: Profile) {
  return !isGender(profile.gender) || !profile.preferences.some(isGender);
}

export interface Card {
  id: string;
  display_name: string;
  age: number;
  city: string;
  bio: string;
  sports: Sport[];
  goals: Goal[];
  height_cm: number;
  weight_kg: number | null;
  avatar_path: string;
  shared_sports: Sport[];
  shared_goals: Goal[];
  score: number;
}

export interface Filters {
  city: string;
  minAge: number;
  maxAge: number | null;
  sports: Sport[];
  goals: Goal[];
}

export const defaultFilters: Filters = { city: '', minAge: 18, maxAge: null, sports: [], goals: [] };
export type Decision = 'like' | 'skip';

export interface Match {
  id: string;
  partner_id: string;
  display_name: string;
  avatar_path: string;
  shared_sports: Sport[];
  shared_goals: Goal[];
  last_message: string | null;
  activity_at: string;
}

export interface Message {
  id: string;
  sender_id: string;
  body: string;
  created_at: string;
}

export const toggle = <T>(list: T[], value: T) => list.includes(value)
  ? list.filter(item => item !== value)
  : [...list, value];

export function ageAt(birthDate: string, today = new Date()) {
  const [year, month, day] = birthDate.split('-').map(Number);
  const passedBirthday = today.getUTCMonth() + 1 > month
    || (today.getUTCMonth() + 1 === month && today.getUTCDate() >= day);
  return today.getUTCFullYear() - year - (passedBirthday ? 0 : 1);
}

export function serverDate(timestamp: string) {
  return new Date(timestamp.replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00"));
}

function fraction(timestamp: string) {
  return (timestamp.match(/\.(\d+)/)?.[1] ?? "").padEnd(6, "0");
}

export const sortMessages = (a: Message, b: Message) =>
  serverDate(a.created_at).getTime() - serverDate(b.created_at).getTime()
  || fraction(a.created_at).localeCompare(fraction(b.created_at))
  || a.id.localeCompare(b.id);

export function mergeMessages(current: Message[], incoming: Message[]) {
  const byId = new Map(current.map(message => [message.id, message]));
  for (const message of incoming) byId.set(message.id, message);
  return Array.from(byId.values()).sort(sortMessages);
}
