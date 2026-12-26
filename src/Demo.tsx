import { useState } from 'react';
import { ArrowLeft, Compass } from 'lucide-react';
import { ProfileCard, SwipeActions } from './Card';
import type { Card, Goal, Sport } from './domain';
import { LanguageSwitch, useI18n, type Language } from './i18n';
import { Brand, Empty } from './ui';
import portraits from './assets/demo-portraits.jpg';

interface Example {
  name: string;
  age: number;
  city: string;
  height: number;
  sports: Sport[];
  goals: Goal[];
  bio: Record<Language, string>;
}

const examples: Example[] = [
  { name: 'Ola', age: 27, city: 'Gdańsk', height: 172, sports: ['bieganie', 'rower', 'joga'], goals: ['dating', 'sport_buddy'],
    bio: { pl: 'W soboty biegam nad morzem. Znasz dobrą trasę na spokojne 5 km?', en: 'I run by the sea on Saturdays. Know a good route for an easy 5K?' } },
  { name: 'Lena', age: 30, city: 'Warszawa', height: 167, sports: ['trening siłowy', 'hyrox', 'crossfit'], goals: ['gym_buddy', 'friends'],
    bio: { pl: 'Pierwszy start w HYROX za mną. Chętnie znajdę kogoś do treningów w parach.', en: 'I just finished my first HYROX. I’d love a partner for doubles training.' } },
  { name: 'Maja', age: 29, city: 'Wrocław', height: 169, sports: ['pilates', 'barre', 'pole dance'], goals: ['friends', 'sport_buddy'],
    bio: { pl: 'Lubię pilates po pracy i pole dance w weekendy. Masz ulubione studio?', en: 'I do Pilates after work and pole dance on weekends. What’s your favourite studio?' } },
  { name: 'Kasia', age: 36, city: 'Poznań', height: 174, sports: ['rower', 'kajakarstwo', 'trekking'], goals: ['dating', 'sport_buddy'],
    bio: { pl: 'Rowerem najchętniej poza miasto. Mam kilka sprawdzonych tras z przystankiem na kawę.', en: 'I like cycling out of town. I know a few good routes with a coffee stop along the way.' } },
  { name: 'Zosia', age: 33, city: 'Kraków', height: 165, sports: ['wspinaczka', 'trekking', 'joga'], goals: ['sport_buddy', 'friends'],
    bio: { pl: 'W tygodniu ścianka, w sobotę skałki. Szukam osoby do wspólnego wspinania.', en: 'Climbing gym on weekdays, outdoors on Saturdays. Looking for a climbing partner.' } },
  { name: 'Adam', age: 31, city: 'Bielsko-Biała', height: 182, sports: ['bieganie', 'trekking', 'rower'], goals: ['dating', 'sport_buddy'],
    bio: { pl: 'Na górskich trasach liczy się dla mnie widok i dobre towarzystwo.', en: 'On mountain trails, I’m here for the view and the company.' } },
  { name: 'Kuba', age: 26, city: 'Łódź', height: 178, sports: ['street workout', 'street lifting', 'boks'], goals: ['gym_buddy', 'friends'],
    bio: { pl: 'Najczęściej trenuję na drążkach w parku. Podrzucisz swoją ulubioną miejscówkę?', en: 'I usually train on the bars in the park. Got a favourite spot?' } },
  { name: 'Michał', age: 38, city: 'Katowice', height: 185, sports: ['siłownia', 'trening siłowy', 'hyrox'], goals: ['gym_buddy', 'dating'],
    bio: { pl: 'Trenuję wcześnie rano. Szukam kogoś, z kim łatwiej dotrzymać planu.', en: 'I train early in the morning. Looking for someone to help stick to the routine.' } },
  { name: 'Paweł', age: 40, city: 'Szczecin', height: 181, sports: ['pływanie', 'kajakarstwo', 'spacery'], goals: ['friends', 'sport_buddy'],
    bio: { pl: 'Latem zamieniam basen na jezioro. Chętnie poznam innych fanów wody.', en: 'In summer I swap the pool for a lake. I’d love to meet other people who enjoy the water.' } },
  { name: 'Tomek', age: 34, city: 'Lublin', height: 184, sports: ['tenis', 'padel', 'pickleball'], goals: ['sport_buddy', 'dating'],
    bio: { pl: 'Najchętniej gram w debla po pracy. Masz stałą ekipę na kort?', en: 'I like playing doubles after work. Got a regular group at the courts?' } },
];

export function Demo({ signedIn }: { signedIn: boolean }) {
  const { language, t } = useI18n();
  const [index, setIndex] = useState(0);
  const example = examples[index];
  const sample: Card | null = example ? {
    id: String(index),
    display_name: example.name,
    age: example.age,
    city: example.city,
    height_cm: example.height,
    weight_kg: null,
    sports: example.sports,
    goals: example.goals,
    bio: example.bio[language],
    avatar_path: '',
    shared_sports: [],
    shared_goals: [],
    score: 0,
  } : null;

  function advance() { setIndex(current => Math.min(current + 1, examples.length)); }

  return <div className="member">
    <header className="app-header"><div className="app-header-inner"><Brand /><LanguageSwitch /></div></header>
    <main className="app-main">
      <a className="text-button" href={signedIn ? '#/odkrywaj' : '#/'}><ArrowLeft size={18} aria-hidden="true" />{t('Wróć do aplikacji')}</a>
      <div className="page-heading"><h1>{t('Profile demonstracyjne')}</h1></div>
      <p className="notice">{t('To fikcyjne profile. Polubienia i pominięcia działają w tym podglądzie.')}</p>
      <p className="demo-progress" role="status">{t('Sprawdzono {count} z {total} profili', { count: index, total: examples.length })}</p>
      {sample ? <div className="deck">
        <ProfileCard key={sample.id} card={sample} decide={advance} actions={<SwipeActions decide={advance} />}
          photo={<div className="demo-portrait" role="img" aria-label={t('Zdjęcie: {name}', { name: sample.display_name })}
            style={{ backgroundImage: `url("${portraits}")`, backgroundPosition: `${index % 5 * 25}% ${index < 5 ? 0 : 100}%` }} />} />
      </div> : <Empty icon={<Compass size={29} />} title={t('To już wszystkie profile')}>
        <button className="secondary" onClick={() => setIndex(0)}>{t('Pokaż ponownie')}</button>
      </Empty>}
    </main>
  </div>;
}
