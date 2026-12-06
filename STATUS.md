# Жоба Мәртебесі, Сәулеттік Жадынама және Көшу Нұсқаулығы (`STATUS.md`)

* **Жоба:** LuminaMath Moldova — Республикалық математика олимпиадасы (`Clasele III – VIII`)
* **Соңғы жаңарту:** `06.12.2026`
* **Стандарт:** ASD-STE100 (құпиясөздер мен құпия кілттерсіз)

---

## 1. Сервер, Инфрақұрылым және Папка Атаулары

| Компонент | Нақты атауы / Мекенжайы |
| :--- | :--- |
| **Өндірістік домен** | `https://luminamath.orizont.md` |
| **GitHub репозиторийі** | `https://github.com/Jauysh/luminamath` (`main` тармағы) |
| **GCP Project ID** | `dvc-lab-486908` |
| **Cloud Run сервисі** | `luminamath-md` (аймақ: `europe-west1`, `2 vCPU / 1 GiB RAM`, `concurrency: 80`, `maxScale: 15`, порт `8080`) |
| **Cloud Run URL (ішкі)** | `https://luminamath-md-u5vyr5k5bq-ew.a.run.app` |
| **Cloud Build авто-триггері** | `rmgpgab-luminamath-md-europe-west1-Jauysh-luminamath--mafzv` (`main` тармағынан авто-деплой) |
| **Контейнер папкасы** | `/app` (`node:20-alpine`, Next.js `standalone`, `nextjs` non-root қолданушысы) |
| **Дерекқор (PostgreSQL)** | Neon Serverless (`eu-central-1.aws.neon.tech`, `-pooler` / PgBouncer қосулы, `max_conn: 901`) |
| **Корпоративтік SMTP жәшігі** | `luminamath@orizont.md` (`smtp.gmail.com:465`, Google Workspace App Password, лимит: `2 000` хат/тәулік) |
| **Google OAuth Client ID** | `592645627631-jvrb0v4vq581avfjf1o53a5rkhfvjapm.apps.googleusercontent.com` (ашық идентификатор) |
| **Бэкап скрипті** | `npm run backup` (`scripts/backup-db.mjs` -> `./backups/`, `.gitignore` арқылы Git-тен жасырылған) |
| **Сәулеттік құжаттар** | `docs/01-PROJECT-REQUIREMENTS-TZ.md` .. `docs/04-ECOSYSTEM-INTEGRATION-PLAN.md` |

**Ағымдағы дерекқор күйі (`06.12.2026`):** Тіркелу жабық (`registration_open: false`), тіркелген оқушылар саны — **`539`**, емтихан филиалдары — `4`, админдер — `14` (`4` Super Admin, `10` Coordinator).

---

## 2. Негізгі Сәулеттік Шешімдер

1. **Ішкі мектеп базасынан қатаң оқшаулау (`Strict Isolation`, `07-ECOSYSTEM-INTEGRATION-SPEC.md §3.7`):**
   * `luminamath` дерекқоры ішкі `CT 107` (`orizont_core`) базасымен біріктірілмейді (`700–1 200` бір мезеттік сыртқы сессияны оқшау ұстау үшін).
2. **Олимпиада құрылымы және `6-таңбалы ID` генерациясы:**
   * Сыныптар: `3–8` (`Clasele III – VIII`), тілдер: `RO`, `RU`, `EN`, қатысу: `100%` тегін.
   * Емтихан филиалдары (`4` орталық): `[1]` Ceadîr-Lunga, `[2]` Ciocana Primary, `[3]` Buiucani, `[4]` Bălți.
   * Мектеп кодтары (`SCHOOL_OPTIONS`): `01..07` — IPLT «Orizont» филиалдары (`07` Kindergarten тек `3–4` сынып), `08` — Молдованың басқа мектептері.
   * Қатысушы ID форматы: `[Мектеп: 2][Сынып: 2][Реттік №: 2]` (мысалы, `010302`, бастапқы нөлдер сақталады).
3. **Күйсіз (Stateless) PDF сақтау, OMR сплиттер және `.xlsx` экспорт:**
   * Жеке OMR табельдері (`{ID}.pdf`, `{ID}_{NAME}_Sonuc_Belgesi.pdf`, көпбеттік сынып PDF-тері және `.zip` архивтері) серверде беттерге бөлініп, балдары (`score`) автоматты оқылып, PostgreSQL `student_results.pdf_data` (`BYTEA`) бағанында сақталады.
   * Админ-панельде сүзгілермен 100% синхрондалған нағыз **Excel (`.xlsx`)** және **OMR CSV (`.csv`)** экспорты бар (`0`-мен басталатын ID кодтары Excel-де мәтін ретінде сақталады).
4. **Қауіпсіздік және Қолжетімділік моделі:**
   * **Оқушы кабинеті (`/results`):** Жеке табель, емтихан билеті (`Exam Pass PDF + QR`) және диплом тек `ID + 6-таңбалы құпия PIN` арқылы ашылады (`timingSafePinMatch`, `IP + ID` бойынша brute-force қорғанысы).
   * **Админ аутентификациясы (`/admin`):** Тек **Google OAuth 2.0** және `admin_emails` ақ тізімі. Тіркелуді ашу/жабу, күнтізбе, PDF жүктеу және жаппай хат жіберу тек `Super Admin` рөліне рұқсат етілген.
5. **5-деңгейлі Диплом мен Сертификат жүйесі (`RO` / `RU` / `EN`):**
   * Шекті балдар (`>=`): `1-орын Алтын` (`95`), `2-орын Күміс` (`90`), `3-орын Қола` (`85`), `Mențiune` (`80`), `Қатысу сертификаты` (`< 80`). Диплом жүктеу тек `has_result_pdf = true` болғанда ашылады (`HTTP 403`).

---

## 3. Ескеретін Тұзақтар (Gotchas & Pitfalls)

1. **Деплой тәртібі:** `git push origin main` жасалғанда Cloud Build контейнерді автоматты түрде жинап, Cloud Run-ға шығарады (`~2.5 мин`). Қолмен `deploy-cloudrun.sh` қатар қоспаңыз (қос құрастыру қақтығысы болмауы үшін).
2. **SMTP квотасы:** Тек корпоративтік `luminamath@orizont.md` (`2 000` хат/тәулік) қолданылады; жаппай хат жіберу админ-панельден пакеттеп (`batched`) орындалады.
3. **`npm audit fix --force` қолданбау:** Бұл команда жобаны `next@16` нұсқасына секіртіп жібереді; пакеттерді тек `next@14.2.x` шегінде ұстаңыз.
4. **Нәтиже жарияланатын күнгі жүктеме:** Нәтиже шығатын күні суық старт болмауы үшін Cloud Run сервисіне уақытша `--min-instances 1` қосуға болады.

---

## 4. Алдағы Орындалатын Қадамдар

- [ ] **OMR PDF нәтижелерін жүктеу және жариялау:** Оптикалық оқығыштан шыққан PDF/ZIP файлдарды `/admin` -> `Students & PDF Upload` арқылы жүктеу, шекті балдарды тексеру және ата-аналарға жаппай хат жіберу (`Send Results by Email`).
- [ ] **Экожүйелік интеграция (`docs/04-ECOSYSTEM-INTEGRATION-PLAN.md`):**
  1. `/results` бетінде сыртқы мектеп жүлдегерлерінен (`school_code = 8`, `score >= 80`) GDPR opt-in жинау (`Нұсқа А`);
  2. Админ-панельге **«Orizont жүлдегерлерін Даңқ залына жіберу»** (`POST https://api.orizont.md/api/v1/olympiads/portal`, `X-Orizont-Api-Key`, `actorRole: "TEACHER"` -> `PENDING`) және **«Сыртқы үздік таланттарды Қабылдау комиссиясына экспорттау»** (UTF-8 BOM CSV) батырмаларын қосу.

---

## 5. Басқа Компьютерге Көшу Нұсқаулығы (New Computer Setup)

Қауіпсіздік талабы бойынша `.env` (құпия кілттер) және `backups/` (оқушылардың жеке деректері) GitHub-қа салынбайды. Жаңа компьютерде жобаны **3 минутта** толық іске қосу реті:

### 1-қадам: Репозиторийді жүктеу және пакеттерді орнату
Жаңа компьютерде `Node.js >= 20`, `git` және (қажет болса) `Google Cloud SDK (gcloud)` орнатылған болуы тиіс:
```bash
git clone https://github.com/Jauysh/luminamath.git
cd luminamath
npm install
```

### 2-қадам: `.env` файлын орнату (2 тәсілдің бірін таңдаңыз)
* **А тәсілі (Ескі компьютерден көшіру):** Ескі компьютердегі `/Users/jauysh/Documents/luminamath/.env` файлын (және қаласаңыз `backups/` папкасын) жаңа компьютердегі жоба түбіріне көшіріп қойыңыз.
* **Б тәсілі (Ескі компьютерсіз — тікелей Google Cloud Run-нан автоматты алу):**
  ```bash
  gcloud auth login
  gcloud config set project dvc-lab-486908
  gcloud run services describe luminamath-md --region=europe-west1 --format=json \
    | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); const env=(d.spec.template.spec.containers[0].env||[]); console.log(env.filter(e=>e.value).map(e=>`${e.name}="${e.value}"`).join("\n"));' > .env
  ```

### 3-қадам: Дерекқор бэкабын тартып алу және локалды іске қосу
```bash
npm run backup   # Neon базасынан барлық 539+ оқушыны жаңа компьютердің ./backups/ папкасына түсіреді
npm run dev      # Локалды серверді http://localhost:3000 адресінде ашады
```
