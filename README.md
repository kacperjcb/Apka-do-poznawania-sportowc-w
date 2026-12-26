# Wspólne Tempo

Polska aplikacja 18+ do randek i znajomości dla aktywnych. React, TypeScript i Vite działają jako statyczna SPA. Supabase obsługuje logowanie przez Google lub e-mail i hasło, Postgres, prywatny Storage i czat Realtime.

## Supabase i Google OAuth

1. Utwórz świeży projekt Supabase. W **SQL Editor** uruchom wszystkie pliki z [katalogu migracji](supabase/migrations) w kolejności nazw. W **Storage** sprawdź prywatny bucket `avatars` z limitem 5 MB i formatami JPEG, PNG, WebP. W ustawieniach publikacji sprawdź, czy `supabase_realtime` obejmuje `messages` i `matches`.
2. W **Authentication → Sign In / Providers → Google** skopiuj adres callbacku, zwykle `https://PROJECT_REF.supabase.co/auth/v1/callback`. W **Google Auth Platform** skonfiguruj ekran zgody i utwórz klienta OAuth typu **Web application**. Wklej skopiowany callback w **Authorized redirect URIs**. Zapisz identyfikator klienta i sekret w konfiguracji dostawcy Google w Supabase. Włącz Google oraz rejestrację nowych użytkowników. Pozostaw anonimowe logowanie wyłączone.
3. W **Authentication → URL Configuration** wpisz `https://kacperjcb.github.io/Apka-do-poznawania-sportowc-w/` jako **Site URL**. Na liście **Redirect URLs** dodaj dokładnie `https://kacperjcb.github.io/Apka-do-poznawania-sportowc-w/` i `http://localhost:5173/wspolne-tempo/`. Jeśli zmienisz lokalną ścieżkę bazową lub host, dodaj odpowiadający im pełny adres z końcowym ukośnikiem. Dla preview dodaj osobno `http://localhost:4173/wspolne-tempo/`. Aplikacja używa `signInWithOAuth` z powrotem do adresu bazowego i wymienia kod PKCE przed odczytaniem trasy hash.
4. Skopiuj **Project URL** oraz **Publishable key** (`sb_publishable_…`) z panelu Supabase. Sekret OAuth pozostaje w konfiguracji dostawcy Supabase.
5. Po uruchomieniu migracji kont z hasłem, w **Authentication → Sign In / Providers → Email** włącz dostawcę Email, wyłącz **Confirm email** oraz **Enable magic links and email OTP** i ustaw minimalną długość hasła na 8 znaków. Przeglądarka przekształca e-mail w identyfikator w zarezerwowanej domenie `.invalid`, a baza wymusza oddzielenie tych identyfikatorów od kont Google. E-mail wpisany przy rejestracji hasłem służy wyłącznie jako login. Konto Google z tym samym adresem jest osobnym kontem.

Dokumentacja [Google OAuth](https://supabase.com/docs/guides/auth/social-login/auth-google), [adresy powrotu](https://supabase.com/docs/guides/auth/redirect-urls), [Storage](https://supabase.com/docs/guides/storage/security/access-control) i [Realtime](https://supabase.com/docs/guides/realtime/postgres-changes).

## Lokalnie

Node.js 24 i pnpm w wersji zapisanej w `package.json`.

```sh
cp .env.example .env.local
pnpm install --frozen-lockfile
pnpm dev
```

W PowerShell zamiast `cp` można użyć `Copy-Item .env.example .env.local`. Przed uruchomieniem wpisz w `.env.local` zmienne `VITE_SUPABASE_URL` i `VITE_SUPABASE_PUBLISHABLE_KEY`. Otwórz [http://localhost:5173/wspolne-tempo/](http://localhost:5173/wspolne-tempo/). Polecenie `pnpm build` sprawdza typy i buduje `dist`. `pnpm preview` serwuje ten build na porcie 4173.

## GitHub Pages

1. Wgraj zawartość katalogu projektu do repozytorium i użyj gałęzi `main`.
2. W **Settings → Secrets and variables → Actions → Variables** wpisz `VITE_SUPABASE_URL` i `VITE_SUPABASE_PUBLISHABLE_KEY` jako zmienne repozytorium.
3. W **Settings → Pages → Build and deployment → Source** wybierz **GitHub Actions**. Wypchnij commit na `main` lub uruchom workflow **GitHub Pages** ręcznie. Workflow ustawia bazę na `/REPO/`, publikuje `dist` i pokazuje adres wdrożenia. Sprawdź, czy adres na liście powrotów Supabase jest identyczny z adresem witryny.
4. Po zalogowaniu otwórz `https://kacperjcb.github.io/Apka-do-poznawania-sportowc-w/#/pary` i odśwież. Hasz zachowuje trasę przy statycznym hostingu. [Wdrażanie Vite na GitHub Pages](https://vite.dev/guide/static-deploy.html#github-pages)

## Android i tryb demo

[Pobierz podpisany APK](https://github.com/kacperjcb/Apka-do-poznawania-sportowc-w/releases/download/android-v1.1.0/wspolne-tempo.apk) dla Androida 7.0 lub nowszego. Ten sam link znajdziesz na ekranie startowym i w profilu wersji webowej.

Do budowania użyj JDK 21, Android SDK 36 i tych samych zmiennych Vite co na stronie. Uruchom `pnpm build:android`, a potem `./gradlew :app:assembleRelease` z katalogu `android` (w PowerShell `./gradlew.bat :app:assembleRelease`). Podpisuj aktualizacje tym samym kluczem wydania. W Supabase dodaj do **Redirect URLs** dokładny adres `pl.wspolnetempo.app://auth/callback`. Google OAuth otwiera przeglądarkę systemową, a po powrocie aplikacja wymienia kod PKCE we własnej sesji.

Interfejs i przykładowe opisy mają wersje PL i EN. Przełącznik zapamiętuje wybór na urządzeniu. Tryb [Demo](https://kacperjcb.github.io/Apka-do-poznawania-sportowc-w/#/demo) zawiera dziesięć fikcyjnych profili i działa także bez logowania. Oceny w demo nie zapisują się w Supabase. Portrety pochodzą z ImageGen i są zapisane w `src/assets/demo-portraits.jpg`. Prompt opisywał siatkę pięciu kolumn i dwóch rzędów, pięć fikcyjnych dorosłych kobiet i pięciu mężczyzn uprawiających różne sporty oraz osobną scenerię każdego portretu.

## Scenariusz odbioru z trzema kontami

Użyj osobnych okien lub profili przeglądarki dla A, B i C. Zapisz po jednym zdjęciu oraz zgodne miasto i preferencje płci. Ustaw wspólną dyscyplinę A i B, a C przypisz inną. Testy celów wykonaj przed ocenami.

| Próba | Oczekiwany wynik |
| --- | --- |
| A próbuje utworzyć profil z datą sprzed 17 lat. Sprawdź również `save_profile` bezpośrednio przez API jako A przed zapisem prawidłowej daty. | Formularz i baza odmawiają. Po zapisaniu daty osoby 18+ próba zmiany przez API również jest odrzucana. |
| A zapisuje Randki i Gym Buddy, B Gym Buddy i Znajomości, C tylko Randki. A kolejno wybiera brak filtra, Gym Buddy, Randki, obie opcje. | Odpowiednio B i C, tylko B, tylko C, B i C. B i C nie widzą siebie wzajemnie. Wybranie dodatkowego niezgodnego sportu lub miasta wyklucza wyniki. |
| Odśwież Profil A i spróbuj usunąć wszystkie cele. Przetestuj także `p_goals: []` w RPC `save_profile`. Potem zmień cele A i zapisz. | Cele przetrwały odświeżenie. Pusty zapis jest odrzucony. Zmiana zapisanych celów czyści filtr celów Odkrywaj. Przywróć ustawienia początkowe. |
| C ma włączone ukrywanie wagi. W oknie A otwórz odpowiedź Network dla `/rest/v1/rpc/discover_cards`. | Karta C zawiera `weight_kg: null`. Nie ma w niej wartości ukrytej wagi, daty urodzenia, e-maila ani preferencji. |
| A pomija C i odświeża stronę. | C nie wraca na listę A. |
| A lubi B. B jeszcze niczego nie klika. Następnie B lubi A. | Po pierwszym like nie ma pary ani czatu. Po drugim jest jedna para, w oknie B pojawia się „Jest para!”, neutralny tekst i wspólny Gym Buddy. |
| Na osobnym świeżym zestawie danych testowych powtórz próbę A/B od początku i wyślij oba like równocześnie, np. z dwóch okien DevTools. | Łącznie jeden `match_id` w odpowiedziach oraz jeden wiersz w `matches`. Powtórzenie tych samych żądań nie tworzy duplikatu. |
| A i B otwierają czat i wysyłają wiadomości z obu okien. W czacie pustym kliknij propozycję pytania i zmień jej tekst przed wysłaniem. Przekrocz 30 wiadomości. W jednym oknie rozłącz sieć, wyślij w drugim, następnie przywróć połączenie. | Wiadomości widać bez odświeżania, z godziną i właściwym nadawcą. Pytanie trafia najpierw do edytora. Starsze wiadomości doładowują się, a po powrocie sieci historia się uzupełnia bez duplikatów. |
| Użyj klucza publicznego w nagłówku `apikey` i tokenu sesji C w `Authorization: Bearer …`. Wyślij `GET /rest/v1/messages?match_id=eq.UUID_PARY` oraz `POST /rest/v1/messages` z JSON `{"match_id":"UUID_PARY","body":"test"}`. | Odczyt zwraca pustą listę. Zapis zwraca odmowę. Powtórz po blokadzie jako uczestnik, aby sprawdzić utratę dostępu na poziomie API. |
| A blokuje B z czatu, podczas gdy rozmowa jest otwarta u B. Sprawdź też rozłączenie pary bez blokady na świeżej parze i zgłoszenie z powodem. | Obie strony tracą dostęp do czatu. Zdalne okno odświeża uprawnienia co ok. 10 s i po powrocie do karty. Para znika, a profile nie wracają wzajemnie na karty. Zgłoszenie jest dostępne operatorowi w tabeli `reports`. |
| W działającym wdrożeniu Pages odśwież `#/pary` i otwarty czat `#/pary/UUID_PARY` na aktywnej parze. | Strona i podstrona działają z repozytoryjną bazą URL, bez odpowiedzi 404. |

Do prób bezpośrednich bierz token bieżącego konta z nagłówka żądania w DevTools. Używaj go wyłącznie lokalnie. Podpisany link do zdjęcia uzyskany przed blokadą może działać do końca jego maksymalnie 60-sekundowej ważności. Po blokadzie polityka nie pozwala uzyskać nowego linku.

## Weryfikacja podczas budowy

- `pnpm build` wykonano lokalnie.
- Na PostgreSQL 17 z testowymi schematami i rolami Supabase uruchomiono migrację i sprawdzono wiek oraz niezmienność daty urodzenia, cele, filtry OR/AND i paginację kart, prywatność wag i zdjęć, trwałe pominięcie, jednostronne polubienie, równoczesne polubienia z dwóch sesji i ponowienia, RLS odczytu i zapisu wiadomości, zgłoszenia, blokowanie i rozłączanie.
- W Edge sprawdzono ekran startowy, filtry, ponowienie po błędzie, gesty myszą i dotykiem, klawiaturę, utworzenie pary, podpowiedź w czacie, renderowanie tekstu, odświeżenie trasy hash i podgląd profilu. Odpowiedzi Supabase były w tym teście symulowane.
- Google OAuth, rzeczywiste podpisywanie adresów Storage, dostarczanie zdarzeń przez usługę Supabase Realtime i publiczny adres GitHub Pages wymagają skonfigurowanego projektu i repozytorium. Scenariusz wyżej obejmuje te próby.

Ilustracja startowa [`src/assets/biegacze.jpg`](src/assets/biegacze.jpg) powstała w ImageGen. Prompt „Vertical 4:5 editorial lifestyle sports photograph for Wspólne Tempo. Two adult recreational runners, woman with dark ponytail in cobalt-blue training top and man in a light athletic tee, mid-stride together on a seaside promenade in Poland, independently focused and enjoying their easy morning run. Morning sunlight, subdued warm concrete and coastal greens, gentle film texture, visually clean, both people in the middle of the frame with sufficient framing margin. Photorealistic sports magazine photography, no text, brands, lettering or watermarks.”
