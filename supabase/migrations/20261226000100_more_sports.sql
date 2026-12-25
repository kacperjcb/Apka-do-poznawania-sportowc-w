begin;

alter table public.profiles
  drop constraint profiles_sports_check,
  add constraint profiles_sports_check check (tempo_private.valid_choices(sports,
    array['bieganie','siłownia','rower','pływanie','tenis','padel','piłka nożna','siatkówka',
          'koszykówka','joga','wspinaczka','trekking','sporty walki','taniec',
          'street workout','street lifting','pole dance','hyrox','crossfit',
          'pilates','trening siłowy','barre','trening low impact','boks',
          'hiit','kajakarstwo','golf','spacery','pickleball','inne'], 1, 5));

commit;
