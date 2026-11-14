# Экожүйелік Интеграция Жоспары (`07-ECOSYSTEM-INTEGRATION-SPEC.md §3.7`)

* **Стандарт:** ASD-STE100
* **Мәртебесі:** Бекітілген техникалық жоспар (`14.11.2026`)
* **Іске асыру терезесі:** `29.11.2026 – 07.12.2026` (жазбаша емтихан өткен соң, `08.12.2026` нәтиже жарияланар алдында)

---

## 1. Архитектуралық Шекара (`Strict Isolation`)

1. `luminamath` — Молдова мектептерінің оқушыларына арналған дербес республикалық олимпиада платформасы (`700–1 200` бір мезеттік сессия).
2. `luminamath` дерекқоры (Neon PostgreSQL) ішкі мектептік `CT 107` (`orizont_core`) дерекқорымен біріктірілмейді. Екі жүйе арасында тікелей SQL немесе ішкі желілік қосылым орнатылмайды.
3. Тіркелу кезеңінде (`25.11.2026` дейін) `/register` формасына ешқандай өзгеріс енгізілмейді.
4. Деректерді тасымалдау тек олимпиада қорытындысы шыққан соң (`has_result_pdf = true`, `score IS NOT NULL`), админ-панельдегі `Super Admin` батырмалары арқылы бірбағытты режимде орындалады.

---

## 2. Дерекқор Миграциясы (`src/lib/db.ts`)

`ensurePgInitialized` ішіндегі қауіпсіз идемпотентті миграцияға (`ALTER TABLE students ADD COLUMN IF NOT EXISTS`) 3 баған қосылады:

| Баған атауы | Типі | Әдепкі мәні | Қызметі |
| :--- | :--- | :--- | :--- |
| `portal_synced_at` | `TIMESTAMPTZ` | `NULL` | `api.orizont.md` Даңқ залына сәтті жіберілген уақыты (қайта жібермеу белгісі) |
| `admissions_gdpr_consent` | `BOOLEAN NOT NULL` | `false` | Сыртқы мектеп жүлдегерінің грант/жеңілдік ұсынысын алуға берген GDPR келісімі |
| `admissions_gdpr_consent_at` | `TIMESTAMPTZ` | `NULL` | GDPR келісімі берілген нақты уақыт белгісі (аудит дәлелі) |

---

## 3. GDPR Келісімін Жинау — Нұсқа А (`/results` бетінде)

### 3.1. Қолданушы сценарийі (`src/app/results/page.tsx`)
1. Оқушы немесе ата-ана `/results` бетінде `6-таңбалы ID` және құпия `PIN` арқылы өз нәтижесін ашады.
2. Егер оқушы барлық 3 шартқа сай болса:
   * `school_code = 8` (сыртқы мектеп оқушысы);
   * `has_result_pdf = true` және `score >= threshold_mention` (`>= 80` балл — `1st`, `2nd`, `3rd` немесе `mention`);
   * `admissions_gdpr_consent = false`,
   онда диплом жүктеу блогының астында үш тілде (`RO` / `RU` / `EN`) арнайы құттықтау баннері көрсетіледі.
3. Баннер мәтіні IPLT «Orizont» Қабылдау комиссиясынан оқу гранты мен жеңілдік шарттары бойынша жеке ұсыныс алуға ерікті келісім беруді ұсынады.
4. Ата-ана/оқушы келісім батырмасын басқанда, жүйе келісімді тіркейді және растау белгісін шығарады.

### 3.2. Серверлік маршрут (`POST /api/results/[studentCode]/consent`)
* **Аутентификация:** `studentCode` + тұрақты уақытта тексерілетін `access_pin` (`timingSafePinMatch`) + `isStudentPinLocked(ip, code)` қорғанысы.
* **Шектеу:** Тек `school_code = 8` және `has_result_pdf = true` жазбалары үшін орындалады.
* **Әрекет:** `UPDATE students SET admissions_gdpr_consent = true, admissions_gdpr_consent_at = now() WHERE student_code = $1`.

---

## 4. Админ-панельдегі Екі Опционалды 1-Click Батырма

Орналасу орны: `src/app/admin/page.tsx` (`activeTab === 'overview'`, «Диплом мен медаль шекті балдары» блогының астында, тек `isSuperAdmin === true` және `stats.withPdf > 0` кезінде көрінеді).

### 4.1. Батырма 1: «Orizont жүлдегерлерін Даңқ залына жіберу»
* **Ішкі API маршруты:** `POST /api/admin/export/orizont-portal` (`Super Admin` сессиясы міндетті).
* **Іріктеу сүзгісі:**
  * `school_code IN (1, 2, 3, 4, 5, 6, 7)` (тек «Orizont» филиалдарының оқушылары);
  * `has_result_pdf = true` және `score >= settings.threshold_mention` (`>= 80` балл);
  * `portal_synced_at IS NULL` (тек бұрын жіберілмеген жазбалар).
* **Жүлде дәрежесін сәйкестендіру (`AwardTier -> Orizont Portal`):**
  * `1st` (`>= 95`) -> `GOLD`
  * `2nd` (`>= 90`) -> `SILVER`
  * `3rd` (`>= 85`) -> `BRONZE`
  * `mention` (`>= 80`) -> `HONORABLE`
* **Сыртқы сұраныс форматы:**
  * **URL:** `POST https://api.orizont.md/api/v1/olympiads/portal`
  * **Тақырыптар (Headers):**
    * `Content-Type: application/json`
    * `X-Orizont-Api-Key: <process.env.ORIZONT_PORTAL_API_KEY>` (Cloud Run Secret айнымалысы)
  * **Денесі (JSON Payload):**
    ```json
    {
      "actorRole": "TEACHER",
      "externalRef": "luminamath-2026-010302",
      "olympiadName": "LuminaMath Moldova",
      "edition": "2026-2027",
      "subject": "MATHEMATICS",
      "level": "NATIONAL",
      "studentCode": "010302",
      "firstName": "Safiya",
      "lastName": "Jeksenbay",
      "grade": 3,
      "schoolCode": 1,
      "schoolName": "IPLT „Orizont” — Filiala Ciocana Primary",
      "teacherName": "Azamat Jauysh",
      "score": 96,
      "awardTier": "GOLD"
    }
    ```
  * **Модерация тәртібі:** `actorRole: "TEACHER"` мәні арқылы барлық жазбалар `orizont_core` жүйесіне `PENDING` күйінде түседі; тиісті филиал директоры оларды өзі тексереді және бекітеді.
  * **Тіркеу:** `HTTP 200/201` жауабы қайтқан оқушыларға `portal_synced_at = now()` жазылады. Админ-панельде `sentCount`, `skippedAlreadySynced` және `failed` есебі шығады.

### 4.2. Батырма 2: «Сыртқы үздік таланттарды Қабылдау комиссиясына экспорттау»
* **Ішкі API маршруты:** `GET /api/admin/export/admissions-talents` (`Super Admin` сессиясы міндетті).
* **Іріктеу сүзгісі:**
  * `school_code = 8` (Молдованың басқа мектептері);
  * `has_result_pdf = true` және `score >= settings.threshold_mention` (`>= 80` балл);
  * `admissions_gdpr_consent = true` (**қатаң шарт:** келісім бермеген оқушылар тізімге қосылмайды).
* **Шығыс форматы:**
  * Қорғалған **UTF-8 BOM CSV** (`Content-Type: text/csv; charset=utf-8`, файл аты: `LuminaMath_External_Laureates_GDPR_Export.csv`, Excel бағдарламасында тікелей ашылады).
  * Барлық ұяшықтар CSV формула-инъекциясынан (`=`, `@`, `+`, `-`, `\t`, `\r`) тазартылады.
  * Бағандар: `STUDENT_ID`, `FIRST_NAME`, `LAST_NAME`, `GRADE`, `SCHOOL_NAME`, `EXAM_BRANCH`, `EXAM_LANGUAGE`, `SCORE`, `AWARD_TIER`, `TEACHER_NAME`, `PARENT_EMAIL`, `PARENT_PHONE`, `GDPR_CONSENT_AT`.
* **Келесі кезең (Болашақ кеңейту):** `orizont_core` ішіндегі `admissions` CRM API эндпоинты дайын болғанда, осы маршрутқа тікелей API жіберу опциясы қосылады.

---

## 5. Қажетті Орта Айнымалылары (Cloud Run — Желтоқсан жаңартуы кезінде)

| Айнымалы | Сипаттамасы |
| :--- | :--- |
| `ORIZONT_PORTAL_API_KEY` | `https://api.orizont.md/api/v1/olympiads/portal` сервисіне арналған серверлік API кілті |
| `ORIZONT_PORTAL_API_URL` | Опционалды (әдепкі мәні: `https://api.orizont.md/api/v1/olympiads/portal`) |

---

## 6. Орындау және Тексеру Тізімі (Goal-Driven Checklist)

1. `students` кестесіне 3 баған қосу -> **Тексеру:** қолданыстағы оқушы жазбалары өзгеріссіз қалады.
2. `/results` бетіне GDPR opt-in баннері мен `POST /api/results/[studentCode]/consent` қосу -> **Тексеру:** тек дұрыс `PIN` + `school_code = 8` + `score >= 80` кезінде ғана `admissions_gdpr_consent = true` жазылады.
3. `POST /api/admin/export/orizont-portal` қосу -> **Тексеру:** тек `school_code 1..7` және `score >= 80` (`GOLD`, `SILVER`, `BRONZE`, `HONORABLE`) жіберіледі; екінші рет басқанда дубликат жіберілмейді (`portal_synced_at IS NOT NULL`).
4. `GET /api/admin/export/admissions-talents` қосу -> **Тексеру:** `admissions_gdpr_consent = false` жазбалары CSV файлға мүлдем түспейді.
5. `npm run build` және `npx tsc --noEmit` -> **Тексеру:** `0` қате.
