import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { Pool } from 'pg';
import { generateSampleOmrPdf } from './sample-pdf';

export interface BranchRecord {
  id: number;
  code: number; // 1..9 (1 = Lumina, 2 = Durlești, etc.)
  name_ro: string;
  name_ru: string;
  name_en: string;
  city: string;
  address: string;
  is_active: boolean;
}

export interface AdminEmailRecord {
  id: number;
  email: string;
  name: string;
  role: string;
  created_at: string;
}

export const INITIAL_ADMIN_EMAILS: { email: string; name: string; role: string }[] = [
  { email: 'luminamath@orizont.md', name: 'LuminaMath Moldova (Orizont)', role: 'Super Admin' },
  { email: 'azamatjauysh@orizont.md', name: 'Azamat Jauysh (Orizont)', role: 'Super Admin' },
  { email: 'jeyhunalakbarov@orizont.md', name: 'Jeyhun Alakbarov (Orizont)', role: 'Admin' },
  { email: 'a.jauysh@gmail.com', name: 'Azamat Jauysh (Gmail)', role: 'Super Admin' },
];

export interface SiteSettingsRecord {
  edition: string;
  exam_time: string;
  stage1_date_ro: string;
  stage1_date_ru: string;
  stage1_date_en: string;
  stage2_date_ro: string;
  stage2_date_ru: string;
  stage2_date_en: string;
  stage3_date_ro: string;
  stage3_date_ru: string;
  stage3_date_en: string;
  stage4_date_ro: string;
  stage4_date_ru: string;
  stage4_date_en: string;
  contact_email: string;
  contact_phone: string;
  google_client_id?: string;
  registration_open?: boolean;
  registration_deadline?: string;
  threshold_1st?: number;
  threshold_2nd?: number;
  threshold_3rd?: number;
  threshold_mention?: number;
}

export type AwardTier = '1st' | '2nd' | '3rd' | 'mention' | 'participation';

export const DEFAULT_SITE_SETTINGS: SiteSettingsRecord = {
  edition: '2026–2027',
  exam_time: '10:00 – 12:00',
  stage1_date_ro: '05 – 25 Noiembrie 2026',
  stage1_date_ru: '05 – 25 Ноября 2026',
  stage1_date_en: '05 – 25 November 2026',
  stage2_date_ro: '28 Noiembrie 2026',
  stage2_date_ru: '28 Ноября 2026',
  stage2_date_en: '28 November 2026',
  stage3_date_ro: 'Până pe 08 Decembrie 2026 (în 10 zile)',
  stage3_date_ru: 'До 08 Декабря 2026 (в течение 10 дней)',
  stage3_date_en: 'By 08 December 2026 (within 10 days)',
  stage4_date_ro: 'Decembrie 2026',
  stage4_date_ru: 'Декабрь 2026',
  stage4_date_en: 'December 2026',
  contact_email: 'luminamath@orizont.md',
  contact_phone: '+373 (79) 000 073',
  google_client_id:
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
    '592645627631-jvrb0v4vq581avfjf1o53a5rkhfvjapm.apps.googleusercontent.com',
  registration_open: true,
  registration_deadline: '',
  threshold_1st: 95,
  threshold_2nd: 90,
  threshold_3rd: 85,
  threshold_mention: 80,
};

export function gradeRankToAwardTier(gradeRank: number | null | undefined): AwardTier {
  const r = Number(gradeRank);
  if (r === 1) return '1st';
  if (r === 2) return '2nd';
  if (r === 3) return '3rd';
  if (r === 4) return 'mention';
  return 'participation';
}

export function resolveStudentAwardTier(
  student: {
    has_result_pdf?: boolean;
    score?: number | string | null;
    grade_rank?: number | null;
    award_tier?: AwardTier | null;
  } | null | undefined
): AwardTier {
  if (
    !student ||
    !student.has_result_pdf ||
    student.score === null ||
    student.score === undefined ||
    String(student.score) === '' ||
    isNaN(Number(student.score))
  ) {
    return 'participation';
  }
  if (student.award_tier) {
    return student.award_tier;
  }
  if (student.grade_rank !== null && student.grade_rank !== undefined) {
    return gradeRankToAwardTier(Number(student.grade_rank));
  }
  return 'participation';
}

export function getStudentAwardTier(
  score: number | string | null | undefined,
  settings?: Partial<SiteSettingsRecord>
): AwardTier {
  if (score === null || score === undefined || score === '') {
    return 'participation';
  }
  const num = Number(score);
  if (isNaN(num)) {
    return 'participation';
  }
  const t1 = Number(settings?.threshold_1st ?? 95);
  const t2 = Number(settings?.threshold_2nd ?? 90);
  const t3 = Number(settings?.threshold_3rd ?? 85);
  const tm = Number(settings?.threshold_mention ?? 80);

  if (num >= t1) return '1st';
  if (num >= t2) return '2nd';
  if (num >= t3) return '3rd';
  if (num >= tm) return 'mention';
  return 'participation';
}

export function isRegistrationCurrentlyOpen(settings: {
  registration_open?: boolean;
  registration_deadline?: string;
}): boolean {
  if (settings.registration_open === false) {
    return false;
  }
  const deadlineStr = settings.registration_deadline?.trim();
  if (deadlineStr) {
    const deadlineMs = Date.parse(deadlineStr);
    if (!isNaN(deadlineMs) && Date.now() > deadlineMs) {
      return false;
    }
  }
  return true;
}

export interface EmailConfigRecord {
  smtp_host: string;
  smtp_port: number;
  smtp_user: string;
  smtp_pass: string;
  smtp_from: string;
}

export const DEFAULT_EMAIL_CONFIG: EmailConfigRecord = {
  smtp_host: process.env.SMTP_HOST || 'smtp.gmail.com',
  smtp_port: Number(process.env.SMTP_PORT || 465),
  smtp_user: process.env.SMTP_USER || 'luminamath@orizont.md',
  smtp_pass: process.env.SMTP_PASS || '',
  smtp_from: process.env.SMTP_FROM || 'LuminaMath Moldova <luminamath@orizont.md>',
};

export interface StudentRecord {
  id: string;
  student_code: string; // 6-digit ID: [Branch: 1][Grade: 2][Seq: 3], e.g. 201001, 202001
  access_pin: string; // 6-digit secret PIN/password for viewing results
  first_name: string;
  last_name: string;
  grade: number;
  school: string;
  teacher_name: string;
  exam_language: 'RO' | 'RU' | 'EN';
  branch_id: number;
  branch_code: number;
  branch_name_ro?: string;
  branch_name_ru?: string;
  branch_name_en?: string;
  branch_address?: string;
  email: string;
  phone: string;
  email_sent: boolean;
  has_result_pdf: boolean;
  result_uploaded_at: string | null;
  result_email_sent?: boolean;
  result_email_sent_at?: string | null;
  school_code?: number;
  score?: number | null;
  grade_rank?: number | null;
  award_tier?: AwardTier;
  portal_synced_at?: string | null;
  portal_synced_tier?: string | null;
  admissions_gdpr_consent?: boolean;
  admissions_gdpr_consent_at?: string | null;
  created_at: string;
}

export interface CreateStudentInput {
  firstName: string;
  lastName: string;
  grade: number;
  school: string;
  schoolCode?: number; // 1..7 for Orizont branches, 8 for Other School
  teacherName: string;
  examLanguage: 'RO' | 'RU' | 'EN';
  branchId: number;
  email: string;
  phone: string;
}

const OTHER_SCHOOLS_OVERFLOW_PREFIXES: number[] = (() => {
  const reserved = new Set<number>([1, 2, 3, 4, 5, 6, 7, 8]);
  for (let s = 1; s <= 7; s++) {
    for (let b = 1; b <= 4; b++) {
      reserved.add(s * 10 + b); // 11..14, 21..24, ..., 71..74
    }
  }
  const list: number[] = [];
  for (let p = 9; p <= 99; p++) {
    if (!reserved.has(p)) {
      list.push(p);
    }
  }
  return list;
})();

export function formatStudentId(schoolCode: number, grade: number, seq: number): string {
  const cleanSchool = Math.max(1, Math.min(99, Number(schoolCode) || 8));
  const g = String(grade).padStart(2, '0').slice(-2);
  if (seq <= 99) {
    const sPrefix = String(cleanSchool).padStart(2, '0').slice(-2);
    const sSeq = String(seq).padStart(2, '0').slice(-2);
    return `${sPrefix}${g}${sSeq}`;
  }
  const overflowBlock = Math.floor((seq - 1) / 99); // 1, 2, 3, ...
  const remSeq = ((seq - 1) % 99) + 1;
  let nextPrefix: number;
  if (cleanSchool >= 1 && cleanSchool <= 7 && overflowBlock <= 4) {
    nextPrefix = cleanSchool * 10 + overflowBlock;
  } else {
    const idx =
      cleanSchool === 8
        ? overflowBlock - 1
        : 4 + (cleanSchool - 1) * 4 + (overflowBlock - 5);
    nextPrefix =
      OTHER_SCHOOLS_OVERFLOW_PREFIXES[
        Math.min(Math.max(0, idx), OTHER_SCHOOLS_OVERFLOW_PREFIXES.length - 1)
      ] || 99;
  }
  const sPrefix = String(nextPrefix).padStart(2, '0').slice(-2);
  const sSeq = String(remSeq).padStart(2, '0').slice(-2);
  return `${sPrefix}${g}${sSeq}`;
}

// ============================================================================
// PostgreSQL Connection Pool (High Concurrency: 1,200+ simultaneous users)
// ============================================================================
declare global {
  // eslint-disable-next-line no-var
  var __luminaPgPool: Pool | undefined;
  // eslint-disable-next-line no-var
  var __luminaPgInitialized: boolean | undefined;
  // eslint-disable-next-line no-var
  var __luminaPgInitPromise: Promise<boolean> | undefined;
  // eslint-disable-next-line no-var
  var __luminaSettingsCache: { data: SiteSettingsRecord; expiresAt: number } | undefined;
  // eslint-disable-next-line no-var
  var __luminaBranchesCache: { data: BranchRecord[]; expiresAt: number } | undefined;
  // eslint-disable-next-line no-var
  var __luminaAdminEmailsCache: { data: AdminEmailRecord[]; expiresAt: number } | undefined;
}

function getPgPool(): Pool | null {
  const dbUrl = process.env.DATABASE_URL?.trim();
  if (!dbUrl) return null;

  if (!global.__luminaPgPool) {
    const needsSsl = dbUrl.includes('sslmode=require') || dbUrl.includes('neon.tech');
    global.__luminaPgPool = new Pool({
      connectionString: dbUrl,
      ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
      max: 25,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    });
  }
  return global.__luminaPgPool;
}

async function ensurePgInitialized(pool: Pool): Promise<boolean> {
  if (global.__luminaPgInitialized) return true;
  if (global.__luminaPgInitPromise) return global.__luminaPgInitPromise;

  global.__luminaPgInitPromise = (async () => {
    try {
      // Fast-path check: if schema (including score column) is already provisioned, skip heavy DDL/DML migrations on cold start
      const fastCheck = await pool.query(`
        SELECT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'students' AND column_name = 'score'
        ) AS schema_ready
      `);
      if (fastCheck.rows[0]?.schema_ready === true) {
        global.__luminaPgInitialized = true;
        return true;
      }

      await pool.query(`
      CREATE TABLE IF NOT EXISTS branches (
        id SERIAL PRIMARY KEY,
        code INT UNIQUE NOT NULL CHECK (code >= 1 AND code <= 9),
        name_ro VARCHAR(150) NOT NULL,
        name_ru VARCHAR(150) NOT NULL,
        name_en VARCHAR(150) NOT NULL,
        city VARCHAR(100) NOT NULL DEFAULT 'Chișinău',
        address TEXT NOT NULL DEFAULT '',
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS admin_emails (
        id SERIAL PRIMARY KEY,
        email VARCHAR(160) UNIQUE NOT NULL,
        name VARCHAR(150) NOT NULL DEFAULT '',
        role VARCHAR(50) NOT NULL DEFAULT 'Admin',
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS site_settings (
        id INT PRIMARY KEY DEFAULT 1,
        settings_json JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS email_config (
        id INT PRIMARY KEY DEFAULT 1,
        smtp_host VARCHAR(150) NOT NULL DEFAULT 'smtp.gmail.com',
        smtp_port INT NOT NULL DEFAULT 465,
        smtp_user VARCHAR(160) NOT NULL DEFAULT '',
        smtp_pass TEXT NOT NULL DEFAULT '',
        smtp_from VARCHAR(200) NOT NULL DEFAULT 'LuminaMath Moldova <azamatjauysh@orizont.md>',
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS id_counters (
        branch_code INT NOT NULL,
        grade INT NOT NULL,
        last_seq INT NOT NULL DEFAULT 0,
        PRIMARY KEY (branch_code, grade)
      );

      CREATE TABLE IF NOT EXISTS students (
        id VARCHAR(36) PRIMARY KEY,
        student_code VARCHAR(6) UNIQUE NOT NULL,
        access_pin VARCHAR(12) NOT NULL DEFAULT '',
        first_name VARCHAR(100) NOT NULL,
        last_name VARCHAR(100) NOT NULL,
        grade INT NOT NULL CHECK (grade >= 1 AND grade <= 12),
        school VARCHAR(200) NOT NULL,
        teacher_name VARCHAR(150) NOT NULL,
        exam_language VARCHAR(5) NOT NULL CHECK (exam_language IN ('RO', 'RU', 'EN')),
        branch_id INT NOT NULL REFERENCES branches(id),
        branch_code INT NOT NULL,
        email VARCHAR(150) NOT NULL,
        phone VARCHAR(50) NOT NULL,
        email_sent BOOLEAN NOT NULL DEFAULT false,
        has_result_pdf BOOLEAN NOT NULL DEFAULT false,
        result_uploaded_at TIMESTAMPTZ,
        result_email_sent BOOLEAN NOT NULL DEFAULT false,
        result_email_sent_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      ALTER TABLE students ADD COLUMN IF NOT EXISTS access_pin VARCHAR(12) NOT NULL DEFAULT '';
      ALTER TABLE students ADD COLUMN IF NOT EXISTS school_code INT NOT NULL DEFAULT 8;
      ALTER TABLE students ADD COLUMN IF NOT EXISTS result_email_sent BOOLEAN NOT NULL DEFAULT false;
      ALTER TABLE students ADD COLUMN IF NOT EXISTS result_email_sent_at TIMESTAMPTZ;
      ALTER TABLE students ADD COLUMN IF NOT EXISTS score NUMERIC(6,2);
      ALTER TABLE students ADD COLUMN IF NOT EXISTS portal_synced_at TIMESTAMPTZ;
      ALTER TABLE students ADD COLUMN IF NOT EXISTS portal_synced_tier VARCHAR(20);
      ALTER TABLE students ADD COLUMN IF NOT EXISTS admissions_gdpr_consent BOOLEAN NOT NULL DEFAULT false;
      ALTER TABLE students ADD COLUMN IF NOT EXISTS admissions_gdpr_consent_at TIMESTAMPTZ;

      UPDATE students
      SET access_pin = LPAD(FLOOR(100000 + RANDOM() * 899999)::int::text, 6, '0')
      WHERE access_pin IS NULL OR access_pin = '';

      UPDATE students
      SET grade = 3,
          school_code = CASE WHEN school_code = 8 AND school ILIKE '%Orizont%' THEN 3 ELSE school_code END
      WHERE grade < 3;

      CREATE UNIQUE INDEX IF NOT EXISTS idx_students_student_code ON students(student_code);
      CREATE INDEX IF NOT EXISTS idx_students_branch_grade ON students(branch_code, grade);
      CREATE INDEX IF NOT EXISTS idx_students_school_grade ON students(school_code, grade);
      CREATE INDEX IF NOT EXISTS idx_students_created_at ON students(created_at DESC);

      CREATE TABLE IF NOT EXISTS student_results (
        student_code VARCHAR(6) PRIMARY KEY REFERENCES students(student_code) ON DELETE CASCADE,
        file_name VARCHAR(150) NOT NULL,
        pdf_data BYTEA NOT NULL,
        file_size INT NOT NULL,
        uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      INSERT INTO branches (code, name_ro, name_ru, name_en, city, address, is_active)
      VALUES
        (1, 'Filiala Ceadîr-Lunga', 'Филиал Чадыр-Лунга (Ceadîr-Lunga)', 'CEADIR LUNGA BRANCH', 'Ceadîr-Lunga', 'Str. Lenin 87, MD-6104, Ceadir Lunga, Moldova', true),
        (2, 'Filiala Ciocana Primary (Chișinău)', 'Филиал Чеканы Primary (Кишинёв)', 'CIOCANA PRIMARY BRANCH', 'Chișinău', 'Str. Mircea Cel Batrin 10/2, MD-2044, Ciocana, Mun. Chisinau, Moldova', true),
        (3, 'Filiala Buiucani (Chișinău)', 'Филиал Буюканы (Кишинёв)', 'BUIUCANI BRANCH', 'Chișinău', 'Str. Ion Pelivan 13/A, MD-2064, Buiucani, Mun. Chisinau, Moldova', true),
        (4, 'Filiala Bălți', 'Филиал Бельцы (Bălți)', 'BALTI BRANCH', 'Bălți', 'Str. Chisinaului 28, MD-3310, Balti, Moldova', true)
      ON CONFLICT (code) DO UPDATE SET
        name_ro = EXCLUDED.name_ro,
        name_ru = EXCLUDED.name_ru,
        name_en = EXCLUDED.name_en,
        city = EXCLUDED.city,
        address = EXCLUDED.address,
        is_active = true;

      INSERT INTO admin_emails (email, name, role)
      VALUES
        ('luminamath@orizont.md', 'LuminaMath Moldova (Orizont)', 'Super Admin'),
        ('azamatjauysh@orizont.md', 'Azamat Jauysh (Orizont)', 'Super Admin'),
        ('jeyhunalakbarov@orizont.md', 'Jeyhun Alakbarov (Orizont)', 'Admin'),
        ('a.jauysh@gmail.com', 'Azamat Jauysh (Gmail)', 'Super Admin')
      ON CONFLICT (email) DO NOTHING;
    `);

      await pool.query(
        `INSERT INTO site_settings (id, settings_json)
         VALUES (1, $1::jsonb)
         ON CONFLICT (id) DO NOTHING`,
        [JSON.stringify(DEFAULT_SITE_SETTINGS)]
      );

      global.__luminaPgInitialized = true;
      return true;
    } catch (err) {
      global.__luminaPgInitPromise = undefined;
      console.warn(
        '[DB] PostgreSQL connection failed, using local JSON fallback store:',
        (err as Error).message
      );
      return false;
    }
  })();

  return global.__luminaPgInitPromise;
}

// ============================================================================
// Local File Store Fallback (for instant zero-config local preview)
// ============================================================================
interface LocalStoreSchema {
  branches: BranchRecord[];
  adminEmails?: AdminEmailRecord[];
  settings?: SiteSettingsRecord;
  emailConfig?: EmailConfigRecord;
  counters: Record<string, number>;
  students: StudentRecord[];
}

const DATA_DIR = path.join(process.cwd(), '.data');
const PDF_DIR = path.join(DATA_DIR, 'pdfs');
const DB_FILE = path.join(DATA_DIR, 'luminamath-db.json');

function ensureLocalStore(): LocalStoreSchema {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(PDF_DIR)) {
    fs.mkdirSync(PDF_DIR, { recursive: true });
  }

  if (!fs.existsSync(DB_FILE)) {
    const now = new Date().toISOString();
    const initialBranches: BranchRecord[] = [
      {
        id: 1,
        code: 1,
        name_ro: 'Filiala Ceadîr-Lunga',
        name_ru: 'Филиал Чадыр-Лунга (Ceadîr-Lunga)',
        name_en: 'CEADIR LUNGA BRANCH',
        city: 'Ceadîr-Lunga',
        address: 'Str. Lenin 87, MD-6104, Ceadir Lunga, Moldova',
        is_active: true,
      },
      {
        id: 2,
        code: 2,
        name_ro: 'Filiala Ciocana Primary (Chișinău)',
        name_ru: 'Филиал Чеканы Primary (Кишинёв)',
        name_en: 'CIOCANA PRIMARY BRANCH',
        city: 'Chișinău',
        address: 'Str. Mircea Cel Batrin 10/2, MD-2044, Ciocana, Mun. Chisinau, Moldova',
        is_active: true,
      },
      {
        id: 3,
        code: 3,
        name_ro: 'Filiala Buiucani (Chișinău)',
        name_ru: 'Филиал Буюканы (Кишинёв)',
        name_en: 'BUIUCANI BRANCH',
        city: 'Chișinău',
        address: 'Str. Ion Pelivan 13/A, MD-2064, Buiucani, Mun. Chisinau, Moldova',
        is_active: true,
      },
      {
        id: 4,
        code: 4,
        name_ro: 'Filiala Bălți',
        name_ru: 'Филиал Бельцы (Bălți)',
        name_en: 'BALTI BRANCH',
        city: 'Bălți',
        address: 'Str. Chisinaului 28, MD-3310, Balti, Moldova',
        is_active: true,
      },
    ];

    const demoPdf201001 = generateSampleOmrPdf({
      studentCode: '201001',
      fullName: 'Damir Rusu',
      grade: 3,
      school: 'IPLT „Orizont” — Filiala Durlești',
      branchName: 'Filiala Ciocana Primary (Chisinau)',
      examLanguage: 'RO',
      score: 95.0,
    });
    fs.writeFileSync(path.join(PDF_DIR, '201001.pdf'), demoPdf201001);

    const demoPdf105001 = generateSampleOmrPdf({
      studentCode: '105001',
      fullName: 'Sofia Cebotari',
      grade: 5,
      school: 'Liceul Teoretic Mihai Eminescu',
      branchName: 'Filiala Ceadir-Lunga',
      examLanguage: 'RO',
      score: 88.5,
    });
    fs.writeFileSync(path.join(PDF_DIR, '105001.pdf'), demoPdf105001);

    const initialData: LocalStoreSchema = {
      branches: initialBranches,
      adminEmails: INITIAL_ADMIN_EMAILS.map((item, idx) => ({
        id: idx + 1,
        email: item.email,
        name: item.name,
        role: item.role,
        created_at: now,
      })),
      settings: DEFAULT_SITE_SETTINGS,
      counters: {
        '2_3': 1,
        '1_5': 1,
      },
      students: [
        {
          id: crypto.randomUUID(),
          student_code: '201001',
          access_pin: '482915',
          first_name: 'Damir',
          last_name: 'Rusu',
          grade: 3,
          school: 'IPLT „Orizont” — Filiala Durlești',
          school_code: 3,
          teacher_name: 'Elena Moraru',
          exam_language: 'RO',
          branch_id: 2,
          branch_code: 2,
          email: 'damir.rusu@example.md',
          phone: '+373 69 123 456',
          email_sent: true,
          has_result_pdf: true,
          result_uploaded_at: now,
          created_at: now,
        },
        {
          id: crypto.randomUUID(),
          student_code: '105001',
          access_pin: '739204',
          first_name: 'Sofia',
          last_name: 'Cebotari',
          grade: 5,
          school: 'Liceul Teoretic Mihai Eminescu',
          teacher_name: 'Ion Munteanu',
          exam_language: 'RO',
          branch_id: 1,
          branch_code: 1,
          email: 'sofia.cebotari@example.md',
          phone: '+373 68 555 777',
          email_sent: true,
          has_result_pdf: true,
          result_uploaded_at: now,
          created_at: now,
        },
      ],
    };

    fs.writeFileSync(DB_FILE, JSON.stringify(initialData, null, 2), 'utf8');
    return initialData;
  }

  const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) as LocalStoreSchema;
  if (!parsed.settings) {
    parsed.settings = DEFAULT_SITE_SETTINGS;
  }
  if (
    !parsed.branches ||
    parsed.branches.length < 4 ||
    parsed.branches[0]?.name_en !== 'CEADIR LUNGA BRANCH'
  ) {
    parsed.branches = [
      {
        id: 1,
        code: 1,
        name_ro: 'Filiala Ceadîr-Lunga',
        name_ru: 'Филиал Чадыр-Лунга (Ceadîr-Lunga)',
        name_en: 'CEADIR LUNGA BRANCH',
        city: 'Ceadîr-Lunga',
        address: 'Str. Lenin 87, MD-6104, Ceadir Lunga, Moldova',
        is_active: true,
      },
      {
        id: 2,
        code: 2,
        name_ro: 'Filiala Ciocana Primary (Chișinău)',
        name_ru: 'Филиал Чеканы Primary (Кишинёв)',
        name_en: 'CIOCANA PRIMARY BRANCH',
        city: 'Chișinău',
        address: 'Str. Mircea Cel Batrin 10/2, MD-2044, Ciocana, Mun. Chisinau, Moldova',
        is_active: true,
      },
      {
        id: 3,
        code: 3,
        name_ro: 'Filiala Buiucani (Chișinău)',
        name_ru: 'Филиал Буюканы (Кишинёв)',
        name_en: 'BUIUCANI BRANCH',
        city: 'Chișinău',
        address: 'Str. Ion Pelivan 13/A, MD-2064, Buiucani, Mun. Chisinau, Moldova',
        is_active: true,
      },
      {
        id: 4,
        code: 4,
        name_ro: 'Filiala Bălți',
        name_ru: 'Филиал Бельцы (Bălți)',
        name_en: 'BALTI BRANCH',
        city: 'Bălți',
        address: 'Str. Chisinaului 28, MD-3310, Balti, Moldova',
        is_active: true,
      },
    ];
    saveLocalStore(parsed);
  }
  if (!parsed.adminEmails || parsed.adminEmails.length === 0) {
    const now = new Date().toISOString();
    parsed.adminEmails = INITIAL_ADMIN_EMAILS.map((item, idx) => ({
      id: idx + 1,
      email: item.email,
      name: item.name,
      role: item.role,
      created_at: now,
    }));
    saveLocalStore(parsed);
  }
  return parsed;
}

function saveLocalStore(data: LocalStoreSchema) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf8');
}

// ============================================================================
// Admin Whitelisted Emails (Google Sign-In / Gmail Access Control)
// ============================================================================

export async function getAdminEmails(): Promise<AdminEmailRecord[]> {
  const now = Date.now();
  if (global.__luminaAdminEmailsCache && global.__luminaAdminEmailsCache.expiresAt > now) {
    return global.__luminaAdminEmailsCache.data;
  }

  const pool = getPgPool();
  if (pool && (await ensurePgInitialized(pool))) {
    const res = await pool.query('SELECT * FROM admin_emails ORDER BY id ASC');
    global.__luminaAdminEmailsCache = { data: res.rows, expiresAt: now + 60000 };
    return res.rows;
  }

  const store = ensureLocalStore();
  return store.adminEmails || [];
}

export async function isEmailAuthorizedAdmin(email: string): Promise<AdminEmailRecord | null> {
  const clean = email.toLowerCase().trim();
  if (!clean) return null;

  const list = await getAdminEmails();
  return list.find((a) => a.email.toLowerCase() === clean) || null;
}

export function isSuperAdminRecord(admin: AdminEmailRecord | null | undefined): boolean {
  if (!admin) return false;
  const email = admin.email.toLowerCase().trim();
  if (
    email === 'luminamath@orizont.md' ||
    email === 'azamatjauysh@orizont.md' ||
    email === 'a.jauysh@gmail.com'
  ) {
    return true;
  }
  return admin.role === 'Super Admin';
}

export async function addAdminEmail(input: {
  email: string;
  name?: string;
  role?: string;
}): Promise<AdminEmailRecord[]> {
  global.__luminaAdminEmailsCache = undefined;
  const cleanEmail = input.email.toLowerCase().trim();
  const cleanName = (input.name || cleanEmail.split('@')[0]).trim();
  const cleanRole = (input.role || 'Admin').trim();

  const pool = getPgPool();
  if (pool && (await ensurePgInitialized(pool))) {
    await pool.query(
      `INSERT INTO admin_emails (email, name, role)
       VALUES ($1, $2, $3)
       ON CONFLICT (email) DO UPDATE SET
         name = EXCLUDED.name,
         role = EXCLUDED.role`,
      [cleanEmail, cleanName, cleanRole]
    );
    return getAdminEmails();
  }

  const store = ensureLocalStore();
  const list = store.adminEmails || [];
  const existingIdx = list.findIndex((a) => a.email.toLowerCase() === cleanEmail);
  if (existingIdx >= 0) {
    list[existingIdx].name = cleanName;
    list[existingIdx].role = cleanRole;
  } else {
    list.push({
      id: list.length > 0 ? Math.max(...list.map((a) => a.id)) + 1 : 1,
      email: cleanEmail,
      name: cleanName,
      role: cleanRole,
      created_at: new Date().toISOString(),
    });
  }
  store.adminEmails = list;
  saveLocalStore(store);
  return list;
}

export async function removeAdminEmail(emailToRemove: string): Promise<AdminEmailRecord[]> {
  global.__luminaAdminEmailsCache = undefined;
  const clean = emailToRemove.toLowerCase().trim();
  const pool = getPgPool();
  if (pool && (await ensurePgInitialized(pool))) {
    await pool.query('DELETE FROM admin_emails WHERE LOWER(email) = $1', [clean]);
    return getAdminEmails();
  }

  const store = ensureLocalStore();
  store.adminEmails = (store.adminEmails || []).filter(
    (a) => a.email.toLowerCase() !== clean
  );
  saveLocalStore(store);
  return store.adminEmails;
}

// ============================================================================
// Site Settings (Dynamic Calendar & Dates)
// ============================================================================

export async function getSiteSettings(): Promise<SiteSettingsRecord> {
  const now = Date.now();
  if (global.__luminaSettingsCache && global.__luminaSettingsCache.expiresAt > now) {
    return global.__luminaSettingsCache.data;
  }

  const normalizeContact = (s: SiteSettingsRecord): SiteSettingsRecord => {
    const isOldDefaultDates =
      s.stage2_date_ro === '05 Decembrie 2026' ||
      s.stage1_date_ro === '08 Septembrie – 31 Octombrie 2026' ||
      s.stage1_date_ro === '15 Octombrie – 30 Noiembrie 2026';

    return {
      ...s,
      ...(isOldDefaultDates
        ? {
            stage1_date_ro: DEFAULT_SITE_SETTINGS.stage1_date_ro,
            stage1_date_ru: DEFAULT_SITE_SETTINGS.stage1_date_ru,
            stage1_date_en: DEFAULT_SITE_SETTINGS.stage1_date_en,
            stage2_date_ro: DEFAULT_SITE_SETTINGS.stage2_date_ro,
            stage2_date_ru: DEFAULT_SITE_SETTINGS.stage2_date_ru,
            stage2_date_en: DEFAULT_SITE_SETTINGS.stage2_date_en,
            stage3_date_ro: DEFAULT_SITE_SETTINGS.stage3_date_ro,
            stage3_date_ru: DEFAULT_SITE_SETTINGS.stage3_date_ru,
            stage3_date_en: DEFAULT_SITE_SETTINGS.stage3_date_en,
            stage4_date_ro: DEFAULT_SITE_SETTINGS.stage4_date_ro,
            stage4_date_ru: DEFAULT_SITE_SETTINGS.stage4_date_ru,
            stage4_date_en: DEFAULT_SITE_SETTINGS.stage4_date_en,
          }
        : {}),
      contact_email:
        !s.contact_email || s.contact_email === 'info@luminamath.md'
          ? 'luminamath@orizont.md'
          : s.contact_email,
      contact_phone:
        !s.contact_phone || s.contact_phone === '+373 22 000 000'
          ? '+373 (79) 000 073'
          : s.contact_phone,
      google_client_id:
        s.google_client_id ||
        process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
        '592645627631-jvrb0v4vq581avfjf1o53a5rkhfvjapm.apps.googleusercontent.com',
    };
  };

  const pool = getPgPool();
  if (pool && (await ensurePgInitialized(pool))) {
    const res = await pool.query('SELECT settings_json FROM site_settings WHERE id = 1 LIMIT 1');
    if (res.rows[0]?.settings_json) {
      const data = normalizeContact({
        ...DEFAULT_SITE_SETTINGS,
        ...res.rows[0].settings_json,
        google_client_id:
          res.rows[0].settings_json.google_client_id ||
          process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
          '',
      });
      global.__luminaSettingsCache = { data, expiresAt: now + 120000 };
      return data;
    }
    global.__luminaSettingsCache = { data: DEFAULT_SITE_SETTINGS, expiresAt: now + 120000 };
    return DEFAULT_SITE_SETTINGS;
  }

  const store = ensureLocalStore();
  return normalizeContact({
    ...DEFAULT_SITE_SETTINGS,
    ...(store.settings || {}),
    google_client_id:
      store.settings?.google_client_id || process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '',
  });
}

export async function updateSiteSettings(
  partial: Partial<SiteSettingsRecord>
): Promise<SiteSettingsRecord> {
  global.__luminaSettingsCache = undefined;
  const current = await getSiteSettings();
  const merged: SiteSettingsRecord = {
    ...current,
    ...partial,
  };

  const pool = getPgPool();
  if (pool && (await ensurePgInitialized(pool))) {
    await pool.query(
      `INSERT INTO site_settings (id, settings_json, updated_at)
       VALUES (1, $1::jsonb, now())
       ON CONFLICT (id) DO UPDATE SET
         settings_json = EXCLUDED.settings_json,
         updated_at = now()`,
      [JSON.stringify(merged)]
    );
    global.__luminaSettingsCache = { data: merged, expiresAt: Date.now() + 120000 };
    return merged;
  }

  const store = ensureLocalStore();
  store.settings = merged;
  saveLocalStore(store);
  return merged;
}

// ============================================================================
// Email / SMTP Configuration (Admin-Protected)
// ============================================================================

export async function getEmailConfig(): Promise<EmailConfigRecord> {
  const pool = getPgPool();
  if (pool && (await ensurePgInitialized(pool))) {
    const res = await pool.query('SELECT * FROM email_config WHERE id = 1 LIMIT 1');
    if (res.rows[0]) {
      const row = res.rows[0];
      return {
        smtp_host: row.smtp_host || DEFAULT_EMAIL_CONFIG.smtp_host,
        smtp_port: Number(row.smtp_port || DEFAULT_EMAIL_CONFIG.smtp_port),
        smtp_user: row.smtp_user || DEFAULT_EMAIL_CONFIG.smtp_user,
        smtp_pass: row.smtp_pass || DEFAULT_EMAIL_CONFIG.smtp_pass,
        smtp_from: row.smtp_from || DEFAULT_EMAIL_CONFIG.smtp_from,
      };
    }
    return DEFAULT_EMAIL_CONFIG;
  }

  const store = ensureLocalStore();
  return {
    ...DEFAULT_EMAIL_CONFIG,
    ...(store.emailConfig || {}),
  };
}

export async function updateEmailConfig(
  input: Partial<EmailConfigRecord>
): Promise<EmailConfigRecord> {
  const current = await getEmailConfig();
  const nextPass =
    input.smtp_pass && !input.smtp_pass.includes('•')
      ? input.smtp_pass.replace(/\s+/g, '') // Strip spaces from 16-char Google App Passwords
      : current.smtp_pass;

  const merged: EmailConfigRecord = {
    smtp_host: (input.smtp_host ?? current.smtp_host).trim() || 'smtp.gmail.com',
    smtp_port: Number(input.smtp_port ?? current.smtp_port) || 465,
    smtp_user: (input.smtp_user ?? current.smtp_user).trim(),
    smtp_pass: nextPass,
    smtp_from:
      (input.smtp_from ?? current.smtp_from).trim() ||
      `LuminaMath Moldova <${(input.smtp_user ?? current.smtp_user).trim()}>`,
  };

  const pool = getPgPool();
  if (pool && (await ensurePgInitialized(pool))) {
    await pool.query(
      `INSERT INTO email_config (id, smtp_host, smtp_port, smtp_user, smtp_pass, smtp_from, updated_at)
       VALUES (1, $1, $2, $3, $4, $5, now())
       ON CONFLICT (id) DO UPDATE SET
         smtp_host = EXCLUDED.smtp_host,
         smtp_port = EXCLUDED.smtp_port,
         smtp_user = EXCLUDED.smtp_user,
         smtp_pass = EXCLUDED.smtp_pass,
         smtp_from = EXCLUDED.smtp_from,
         updated_at = now()`,
      [
        merged.smtp_host,
        merged.smtp_port,
        merged.smtp_user,
        merged.smtp_pass,
        merged.smtp_from,
      ]
    );
    return merged;
  }

  const store = ensureLocalStore();
  store.emailConfig = merged;
  saveLocalStore(store);
  return merged;
}

export async function markStudentEmailStatus(
  studentCode: string,
  type: 'registration' | 'result',
  sent: boolean
): Promise<void> {
  const cleanCode = studentCode.trim();
  const pool = getPgPool();
  if (pool && (await ensurePgInitialized(pool))) {
    if (type === 'registration') {
      await pool.query(`UPDATE students SET email_sent = $1 WHERE student_code = $2`, [
        sent,
        cleanCode,
      ]);
    } else {
      await pool.query(
        `UPDATE students SET result_email_sent = $1, result_email_sent_at = CASE WHEN $1 THEN now() ELSE result_email_sent_at END WHERE student_code = $2`,
        [sent, cleanCode]
      );
    }
    return;
  }

  const store = ensureLocalStore();
  const student = store.students.find((s) => s.student_code === cleanCode);
  if (student) {
    if (type === 'registration') {
      student.email_sent = sent;
    } else {
      student.result_email_sent = sent;
      if (sent) student.result_email_sent_at = new Date().toISOString();
    }
    saveLocalStore(store);
  }
}

// ============================================================================
// Unified Repository Functions
// ============================================================================

export async function getBranches(includeInactive = false): Promise<BranchRecord[]> {
  const now = Date.now();
  if (!includeInactive && global.__luminaBranchesCache && global.__luminaBranchesCache.expiresAt > now) {
    return global.__luminaBranchesCache.data;
  }

  const pool = getPgPool();
  if (pool && (await ensurePgInitialized(pool))) {
    const query = includeInactive
      ? 'SELECT * FROM branches ORDER BY code ASC'
      : 'SELECT * FROM branches WHERE is_active = true ORDER BY code ASC';
    const res = await pool.query(query);
    if (!includeInactive) {
      global.__luminaBranchesCache = { data: res.rows, expiresAt: now + 120000 };
    }
    return res.rows;
  }

  const store = ensureLocalStore();
  return store.branches
    .filter((b) => (includeInactive ? true : b.is_active))
    .sort((a, b) => a.code - b.code);
}

export async function createOrUpdateBranch(input: {
  code: number;
  name_ro: string;
  name_ru: string;
  name_en: string;
  city: string;
  address: string;
  is_active?: boolean;
}): Promise<BranchRecord> {
  global.__luminaBranchesCache = undefined;
  const pool = getPgPool();
  if (pool && (await ensurePgInitialized(pool))) {
    const res = await pool.query(
      `INSERT INTO branches (code, name_ro, name_ru, name_en, city, address, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (code) DO UPDATE SET
         name_ro = EXCLUDED.name_ro,
         name_ru = EXCLUDED.name_ru,
         name_en = EXCLUDED.name_en,
         city = EXCLUDED.city,
         address = EXCLUDED.address,
         is_active = EXCLUDED.is_active
       RETURNING *`,
      [
        input.code,
        input.name_ro,
        input.name_ru,
        input.name_en,
        input.city || 'Chișinău',
        input.address || '',
        input.is_active ?? true,
      ]
    );
    return res.rows[0];
  }

  const store = ensureLocalStore();
  const existingIdx = store.branches.findIndex((b) => b.code === input.code);
  if (existingIdx >= 0) {
    store.branches[existingIdx] = {
      ...store.branches[existingIdx],
      name_ro: input.name_ro,
      name_ru: input.name_ru,
      name_en: input.name_en,
      city: input.city || 'Chișinău',
      address: input.address || '',
      is_active: input.is_active ?? true,
    };
    saveLocalStore(store);
    return store.branches[existingIdx];
  }

  const newBranch: BranchRecord = {
    id: store.branches.length > 0 ? Math.max(...store.branches.map((b) => b.id)) + 1 : 1,
    code: input.code,
    name_ro: input.name_ro,
    name_ru: input.name_ru,
    name_en: input.name_en,
    city: input.city || 'Chișinău',
    address: input.address || '',
    is_active: input.is_active ?? true,
  };
  store.branches.push(newBranch);
  saveLocalStore(store);
  return newBranch;
}

export interface AlreadyRegisteredPublicInfo {
  student_code: string;
  first_name: string;
  last_name: string;
  grade: number;
  school: string;
  exam_language: 'RO' | 'RU' | 'EN';
  branch_name_ro: string;
  branch_name_ru: string;
  branch_name_en: string;
}

export class DuplicateStudentConflictError extends Error {
  public readonly existing: AlreadyRegisteredPublicInfo;

  constructor(existing: AlreadyRegisteredPublicInfo) {
    super(`Student ${existing.first_name} ${existing.last_name} is already registered (${existing.student_code})`);
    this.name = 'DuplicateStudentConflictError';
    this.existing = existing;
  }
}

export async function registerStudent(
  input: CreateStudentInput,
  options?: { allowEmailOverride?: boolean }
): Promise<StudentRecord> {
  const pool = getPgPool();
  if (pool && (await ensurePgInitialized(pool))) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const branchRes = await client.query('SELECT * FROM branches WHERE id = $1 LIMIT 1', [
        input.branchId,
      ]);
      if (branchRes.rowCount === 0) {
        throw new Error('Selected branch does not exist');
      }
      const branch: BranchRecord = branchRes.rows[0];
      const schoolCode =
        Number(input.schoolCode) >= 1 && Number(input.schoolCode) <= 8
          ? Number(input.schoolCode)
          : 8;

      // Duplicate Registration Guard: check if the exact same student (First Name + Last Name + Grade + School Code) is already registered
      const dupRes = await client.query(
        `SELECT * FROM students
         WHERE LOWER(TRIM(first_name)) = LOWER(TRIM($1))
           AND LOWER(TRIM(last_name)) = LOWER(TRIM($2))
           AND grade = $3
           AND school_code = $4
         LIMIT 1`,
        [input.firstName, input.lastName, Number(input.grade), schoolCode]
      );

      if ((dupRes.rowCount || 0) > 0) {
        const existingStudent = dupRes.rows[0];
        const sameEmail =
          String(existingStudent.email || '')
            .trim()
            .toLowerCase() === input.email.trim().toLowerCase();

        if (!sameEmail && !options?.allowEmailOverride) {
          const existingBranchRes = await client.query(
            'SELECT * FROM branches WHERE id = $1 OR code = $2 LIMIT 1',
            [existingStudent.branch_id, existingStudent.branch_code]
          );
          const eb: BranchRecord = existingBranchRes.rows[0] || branch;
          await client.query('ROLLBACK');
          throw new DuplicateStudentConflictError({
            student_code: existingStudent.student_code,
            first_name: existingStudent.first_name,
            last_name: existingStudent.last_name,
            grade: Number(existingStudent.grade),
            school: existingStudent.school,
            exam_language: existingStudent.exam_language,
            branch_name_ro: eb.name_ro,
            branch_name_ru: eb.name_ru,
            branch_name_en: eb.name_en,
          });
        }

        const updRes = await client.query(
          `UPDATE students
           SET school = $1,
               teacher_name = $2,
               exam_language = $3,
               branch_id = $4,
               branch_code = $5,
               email = $6,
               phone = $7
           WHERE id = $8
           RETURNING *`,
          [
            input.school.trim(),
            input.teacherName.trim(),
            input.examLanguage,
            branch.id,
            branch.code,
            input.email.trim(),
            input.phone.trim(),
            existingStudent.id,
          ]
        );
        await client.query('COMMIT');
        return {
          ...updRes.rows[0],
          branch_name_ro: branch.name_ro,
          branch_name_ru: branch.name_ru,
          branch_name_en: branch.name_en,
          branch_address: branch.address,
        };
      }

      const counterGroup = 100 + schoolCode;

      const counterRes = await client.query(
        `INSERT INTO id_counters (branch_code, grade, last_seq)
         VALUES ($1, $2, 1)
         ON CONFLICT (branch_code, grade)
         DO UPDATE SET last_seq = id_counters.last_seq + 1
         RETURNING last_seq`,
        [counterGroup, input.grade]
      );
      let seq: number = counterRes.rows[0].last_seq;
      let studentCode = formatStudentId(schoolCode, input.grade, seq);

      let attempts = 0;
      while (attempts < 9500) {
        const exists = await client.query(
          'SELECT 1 FROM students WHERE student_code = $1',
          [studentCode]
        );
        if (exists.rowCount === 0) break;
        const nextRes = await client.query(
          `UPDATE id_counters SET last_seq = last_seq + 1
           WHERE branch_code = $1 AND grade = $2 RETURNING last_seq`,
          [counterGroup, input.grade]
        );
        seq = nextRes.rows[0].last_seq;
        studentCode = formatStudentId(schoolCode, input.grade, seq);
        attempts += 1;
      }

      const id = crypto.randomUUID();
      const accessPin = String(crypto.randomInt(100000, 999999));
      const insertRes = await client.query(
        `INSERT INTO students (
          id, student_code, access_pin, first_name, last_name, grade, school, school_code,
          teacher_name, exam_language, branch_id, branch_code, email, phone, email_sent
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, false)
        RETURNING *`,
        [
          id,
          studentCode,
          accessPin,
          input.firstName.trim(),
          input.lastName.trim(),
          input.grade,
          input.school.trim(),
          schoolCode,
          input.teacherName.trim(),
          input.examLanguage,
          branch.id,
          branch.code,
          input.email.trim(),
          input.phone.trim(),
        ]
      );

      await client.query('COMMIT');

      return {
        ...insertRes.rows[0],
        branch_name_ro: branch.name_ro,
        branch_name_ru: branch.name_ru,
        branch_name_en: branch.name_en,
        branch_address: branch.address,
      };
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  const store = ensureLocalStore();
  const branch = store.branches.find((b) => b.id === Number(input.branchId));
  if (!branch) {
    throw new Error('Selected branch does not exist');
  }

  const schoolCode =
    Number(input.schoolCode) >= 1 && Number(input.schoolCode) <= 8
      ? Number(input.schoolCode)
      : 8;

  // Duplicate Registration Guard in local fallback store
  const existingLocalIdx = store.students.findIndex(
    (s) =>
      s.first_name.trim().toLowerCase() === input.firstName.trim().toLowerCase() &&
      s.last_name.trim().toLowerCase() === input.lastName.trim().toLowerCase() &&
      Number(s.grade) === Number(input.grade) &&
      (s.school_code || 8) === schoolCode
  );
  if (existingLocalIdx >= 0) {
    const existingLocal = store.students[existingLocalIdx];
    const sameEmail =
      String(existingLocal.email || '')
        .trim()
        .toLowerCase() === input.email.trim().toLowerCase();

    if (!sameEmail && !options?.allowEmailOverride) {
      throw new DuplicateStudentConflictError({
        student_code: existingLocal.student_code,
        first_name: existingLocal.first_name,
        last_name: existingLocal.last_name,
        grade: Number(existingLocal.grade),
        school: existingLocal.school,
        exam_language: existingLocal.exam_language,
        branch_name_ro: existingLocal.branch_name_ro || branch.name_ro,
        branch_name_ru: existingLocal.branch_name_ru || branch.name_ru,
        branch_name_en: existingLocal.branch_name_en || branch.name_en,
      });
    }

    store.students[existingLocalIdx] = {
      ...existingLocal,
      school: input.school.trim(),
      teacher_name: input.teacherName.trim(),
      exam_language: input.examLanguage,
      branch_id: branch.id,
      branch_code: branch.code,
      branch_name_ro: branch.name_ro,
      branch_name_ru: branch.name_ru,
      branch_name_en: branch.name_en,
      branch_address: branch.address,
      email: input.email.trim(),
      phone: input.phone.trim(),
    };
    saveLocalStore(store);
    return store.students[existingLocalIdx];
  }

  const counterKey = `s${schoolCode}_${input.grade}`;
  let seq = (store.counters[counterKey] || 0) + 1;
  let studentCode = formatStudentId(schoolCode, input.grade, seq);

  while (store.students.some((s) => s.student_code === studentCode)) {
    seq += 1;
    studentCode = formatStudentId(schoolCode, input.grade, seq);
  }
  store.counters[counterKey] = seq;

  const now = new Date().toISOString();
  const accessPin = String(crypto.randomInt(100000, 999999));
  const newStudent: StudentRecord = {
    id: crypto.randomUUID(),
    student_code: studentCode,
    access_pin: accessPin,
    first_name: input.firstName.trim(),
    last_name: input.lastName.trim(),
    grade: Number(input.grade),
    school: input.school.trim(),
    school_code: schoolCode,
    teacher_name: input.teacherName.trim(),
    exam_language: input.examLanguage,
    branch_id: branch.id,
    branch_code: branch.code,
    branch_name_ro: branch.name_ro,
    branch_name_ru: branch.name_ru,
    branch_name_en: branch.name_en,
    branch_address: branch.address,
    email: input.email.trim(),
    phone: input.phone.trim(),
    email_sent: false,
    has_result_pdf: false,
    result_uploaded_at: null,
    result_email_sent: false,
    result_email_sent_at: null,
    created_at: now,
  };

  store.students.unshift(newStudent);
  saveLocalStore(store);
  return newStudent;
}

function computeLocalGradeRankMap(students: StudentRecord[]): Map<string, number> {
  const rankMap = new Map<string, number>();
  const byGrade = new Map<number, number[]>();
  for (const s of students) {
    const g = Number(s.grade);
    if (
      g >= 3 &&
      g <= 8 &&
      s.has_result_pdf &&
      s.score !== null &&
      s.score !== undefined &&
      !isNaN(Number(s.score))
    ) {
      if (!byGrade.has(g)) byGrade.set(g, []);
      byGrade.get(g)!.push(Number(s.score));
    }
  }
  const distinctSortedByGrade = new Map<number, number[]>();
  for (const [g, scores] of Array.from(byGrade.entries())) {
    const distinct = Array.from(new Set(scores)).sort((a, b) => b - a);
    distinctSortedByGrade.set(g, distinct);
  }
  for (const s of students) {
    const g = Number(s.grade);
    if (
      g >= 3 &&
      g <= 8 &&
      s.has_result_pdf &&
      s.score !== null &&
      s.score !== undefined &&
      !isNaN(Number(s.score))
    ) {
      const distinct = distinctSortedByGrade.get(g) || [];
      const idx = distinct.indexOf(Number(s.score));
      if (idx >= 0) {
        rankMap.set(s.student_code, idx + 1);
      }
    }
  }
  return rankMap;
}

export async function getStudentByCode(studentCode: string): Promise<StudentRecord | null> {
  const cleanCode = studentCode.trim();
  const pool = getPgPool();
  if (pool && (await ensurePgInitialized(pool))) {
    const res = await pool.query(
      `SELECT s.*,
              CASE
                WHEN s.has_result_pdf = true AND s.score IS NOT NULL AND s.grade BETWEEN 3 AND 8 THEN
                  1 + (
                    SELECT COUNT(DISTINCT s2.score::numeric)::int
                    FROM students s2
                    WHERE s2.grade = s.grade
                      AND s2.has_result_pdf = true
                      AND s2.score IS NOT NULL
                      AND s2.score::numeric > s.score::numeric
                  )
                ELSE NULL
              END AS grade_rank,
              b.name_ro AS branch_name_ro, b.name_ru AS branch_name_ru,
              b.name_en AS branch_name_en, b.address AS branch_address
       FROM students s
       LEFT JOIN branches b ON s.branch_id = b.id
       WHERE s.student_code = $1
       LIMIT 1`,
      [cleanCode]
    );
    const row = res.rows[0];
    if (!row) return null;
    const gRank = row.grade_rank !== null && row.grade_rank !== undefined ? Number(row.grade_rank) : null;
    return {
      ...row,
      grade_rank: gRank,
      award_tier: gRank ? gradeRankToAwardTier(gRank) : 'participation',
    };
  }

  const store = ensureLocalStore();
  const student = store.students.find((s) => s.student_code === cleanCode);
  if (!student) return null;
  const rankMap = computeLocalGradeRankMap(store.students);
  const gRank = rankMap.get(student.student_code) ?? null;
  const branch = store.branches.find((b) => b.id === student.branch_id);
  return {
    ...student,
    grade_rank: gRank,
    award_tier: gRank ? gradeRankToAwardTier(gRank) : 'participation',
    branch_name_ro: branch?.name_ro,
    branch_name_ru: branch?.name_ru,
    branch_name_en: branch?.name_en,
    branch_address: branch?.address,
  };
}

export async function getStudentsByEmail(email: string): Promise<StudentRecord[]> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) return [];

  const pool = getPgPool();
  if (pool && (await ensurePgInitialized(pool))) {
    const res = await pool.query(
      `WITH ranked_scores AS (
         SELECT student_code,
                DENSE_RANK() OVER (PARTITION BY grade ORDER BY score::numeric DESC)::int AS grade_rank
         FROM students
         WHERE has_result_pdf = true AND score IS NOT NULL AND grade BETWEEN 3 AND 8
       )
       SELECT s.*, rs.grade_rank,
              b.name_ro AS branch_name_ro, b.name_ru AS branch_name_ru,
              b.name_en AS branch_name_en, b.address AS branch_address
       FROM students s
       LEFT JOIN ranked_scores rs ON rs.student_code = s.student_code
       LEFT JOIN branches b ON s.branch_id = b.id
       WHERE LOWER(TRIM(s.email)) = $1
       ORDER BY s.created_at DESC`,
      [cleanEmail]
    );
    return res.rows.map((row) => {
      const gRank = row.grade_rank !== null && row.grade_rank !== undefined ? Number(row.grade_rank) : null;
      return {
        ...row,
        grade_rank: gRank,
        award_tier: gRank ? gradeRankToAwardTier(gRank) : 'participation',
      };
    });
  }

  const store = ensureLocalStore();
  const rankMap = computeLocalGradeRankMap(store.students);
  return store.students
    .filter((s) => s.email.trim().toLowerCase() === cleanEmail)
    .map((s) => {
      const branch = store.branches.find((b) => b.id === s.branch_id);
      const gRank = rankMap.get(s.student_code) ?? null;
      return {
        ...s,
        grade_rank: gRank,
        award_tier: gRank ? gradeRankToAwardTier(gRank) : 'participation',
        branch_name_ro: branch?.name_ro,
        branch_name_ru: branch?.name_ru,
        branch_name_en: branch?.name_en,
        branch_address: branch?.address,
      };
    });
}

export async function getAllStudents(filters?: {
  branchCode?: number;
  schoolCode?: number;
  grade?: number;
  language?: string;
  search?: string;
}): Promise<StudentRecord[]> {
  const pool = getPgPool();
  if (pool && (await ensurePgInitialized(pool))) {
    const conditions: string[] = [];
    const values: unknown[] = [];

    if (filters?.branchCode) {
      values.push(filters.branchCode);
      conditions.push(`s.branch_code = $${values.length}`);
    }
    if (filters?.schoolCode) {
      values.push(filters.schoolCode);
      conditions.push(`s.school_code = $${values.length}`);
    }
    if (filters?.grade) {
      values.push(filters.grade);
      conditions.push(`s.grade = $${values.length}`);
    }
    if (filters?.language) {
      values.push(filters.language);
      conditions.push(`s.exam_language = $${values.length}`);
    }
    if (filters?.search) {
      values.push(`%${filters.search.trim()}%`);
      conditions.push(
        `(s.student_code ILIKE $${values.length} OR s.first_name ILIKE $${values.length} OR s.last_name ILIKE $${values.length} OR s.school ILIKE $${values.length} OR s.teacher_name ILIKE $${values.length})`
      );
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const res = await pool.query(
      `WITH ranked_scores AS (
         SELECT student_code,
                DENSE_RANK() OVER (PARTITION BY grade ORDER BY score::numeric DESC)::int AS grade_rank
         FROM students
         WHERE has_result_pdf = true AND score IS NOT NULL AND grade BETWEEN 3 AND 8
       )
       SELECT s.*, rs.grade_rank,
              b.name_ro AS branch_name_ro, b.name_ru AS branch_name_ru,
              b.name_en AS branch_name_en, b.address AS branch_address
       FROM students s
       LEFT JOIN ranked_scores rs ON rs.student_code = s.student_code
       LEFT JOIN branches b ON s.branch_id = b.id
       ${whereClause}
       ORDER BY s.created_at DESC`,
      values
    );
    return res.rows.map((row) => {
      const gRank = row.grade_rank !== null && row.grade_rank !== undefined ? Number(row.grade_rank) : null;
      return {
        ...row,
        grade_rank: gRank,
        award_tier: gRank ? gradeRankToAwardTier(gRank) : 'participation',
      };
    });
  }

  const store = ensureLocalStore();
  const rankMap = computeLocalGradeRankMap(store.students);
  return store.students
    .map((s) => {
      const branch = store.branches.find((b) => b.id === s.branch_id);
      const gRank = rankMap.get(s.student_code) ?? null;
      return {
        ...s,
        grade_rank: gRank,
        award_tier: gRank ? gradeRankToAwardTier(gRank) : 'participation',
        branch_name_ro: branch?.name_ro,
        branch_name_ru: branch?.name_ru,
        branch_name_en: branch?.name_en,
        branch_address: branch?.address,
      };
    })
    .filter((s) => {
      if (filters?.branchCode && s.branch_code !== Number(filters.branchCode)) return false;
      if (filters?.schoolCode && (s.school_code || 8) !== Number(filters.schoolCode)) return false;
      if (filters?.grade && s.grade !== Number(filters.grade)) return false;
      if (filters?.language && s.exam_language !== filters.language) return false;
      if (filters?.search) {
        const q = filters.search.toLowerCase();
        const match =
          s.student_code.toLowerCase().includes(q) ||
          s.first_name.toLowerCase().includes(q) ||
          s.last_name.toLowerCase().includes(q) ||
          s.school.toLowerCase().includes(q) ||
          s.teacher_name.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
}

export async function updateStudentDetails(
  studentCode: string,
  input: {
    firstName: string;
    lastName: string;
    grade: number;
    school: string;
    schoolCode?: number;
    teacherName: string;
    examLanguage: 'RO' | 'RU' | 'EN';
    branchCode: number;
    email: string;
    phone: string;
    score?: number | string | null;
  }
): Promise<StudentRecord | null> {
  const cleanCode = studentCode.trim();
  const schoolCode =
    Number(input.schoolCode) >= 1 && Number(input.schoolCode) <= 8
      ? Number(input.schoolCode)
      : 8;
  const parsedScore =
    input.score === undefined || input.score === null || String(input.score).trim() === ''
      ? null
      : isNaN(Number(String(input.score).replace(',', '.')))
      ? null
      : Number(String(input.score).replace(',', '.'));

  const pool = getPgPool();
  if (pool && (await ensurePgInitialized(pool))) {
    const branchRes = await pool.query(
      'SELECT * FROM branches WHERE code = $1 LIMIT 1',
      [Number(input.branchCode)]
    );
    const branch = branchRes.rows[0];
    if (!branch) {
      throw new Error('Selected branch does not exist');
    }

    const res = await pool.query(
      `UPDATE students
       SET first_name = $1,
           last_name = $2,
           grade = $3,
           school = $4,
           school_code = $5,
           teacher_name = $6,
           exam_language = $7,
           branch_id = $8,
           branch_code = $9,
           email = $10,
           phone = $11,
           score = $12
       WHERE student_code = $13
       RETURNING *`,
      [
        input.firstName.trim(),
        input.lastName.trim(),
        Number(input.grade),
        input.school.trim(),
        schoolCode,
        input.teacherName.trim(),
        input.examLanguage,
        branch.id,
        branch.code,
        input.email.trim(),
        input.phone.trim(),
        parsedScore,
        cleanCode,
      ]
    );
    if (res.rowCount === 0) return null;
    return {
      ...res.rows[0],
      branch_name_ro: branch.name_ro,
      branch_name_ru: branch.name_ru,
      branch_name_en: branch.name_en,
      branch_address: branch.address,
    };
  }

  const store = ensureLocalStore();
  const idx = store.students.findIndex((s) => s.student_code === cleanCode);
  if (idx === -1) return null;

  const branch =
    store.branches.find((b) => b.code === Number(input.branchCode)) ||
    store.branches[0];

  store.students[idx] = {
    ...store.students[idx],
    first_name: input.firstName.trim(),
    last_name: input.lastName.trim(),
    grade: Number(input.grade),
    school: input.school.trim(),
    school_code: schoolCode,
    teacher_name: input.teacherName.trim(),
    exam_language: input.examLanguage,
    branch_id: branch.id,
    branch_code: branch.code,
    branch_name_ro: branch.name_ro,
    branch_name_ru: branch.name_ru,
    branch_name_en: branch.name_en,
    branch_address: branch.address,
    email: input.email.trim(),
    phone: input.phone.trim(),
    score: parsedScore,
  };
  saveLocalStore(store);
  return store.students[idx];
}

export async function deleteStudentByCode(studentCode: string): Promise<boolean> {
  const cleanCode = studentCode.trim();
  const pool = getPgPool();

  if (pool && (await ensurePgInitialized(pool))) {
    const existingRes = await pool.query(
      'SELECT school_code, grade FROM students WHERE student_code = $1 LIMIT 1',
      [cleanCode]
    );
    const existing = existingRes.rows[0];
    await pool.query('DELETE FROM student_results WHERE student_code = $1', [cleanCode]);
    const delRes = await pool.query('DELETE FROM students WHERE student_code = $1', [
      cleanCode,
    ]);
    if (existing) {
      const sCode = Number(existing.school_code) || 8;
      const g = Number(existing.grade);
      const countRes = await pool.query(
        'SELECT COUNT(*)::int AS cnt FROM students WHERE school_code = $1 AND grade = $2',
        [sCode, g]
      );
      const remaining = countRes.rows[0]?.cnt || 0;
      await pool.query(
        `UPDATE id_counters SET last_seq = $1 WHERE branch_code = $2 AND grade = $3`,
        [remaining, 100 + sCode, g]
      );
    }
    return (delRes.rowCount || 0) > 0;
  }

  const store = ensureLocalStore();
  const idx = store.students.findIndex((s) => s.student_code === cleanCode);
  if (idx === -1) return false;
  const removed = store.students[idx];
  store.students.splice(idx, 1);

  const pdfPath = path.join(PDF_DIR, `${cleanCode}.pdf`);
  if (fs.existsSync(pdfPath)) {
    try {
      fs.unlinkSync(pdfPath);
    } catch {}
  }

  const sCode = removed.school_code || 8;
  const counterKey = `s${sCode}_${removed.grade}`;
  const remaining = store.students.filter(
    (s) => (s.school_code || 8) === sCode && s.grade === removed.grade
  ).length;
  store.counters[counterKey] = remaining;

  saveLocalStore(store);
  return true;
}

export async function deleteAllStudents(): Promise<number> {
  const pool = getPgPool();
  if (pool && (await ensurePgInitialized(pool))) {
    await pool.query('DELETE FROM student_results');
    const delRes = await pool.query('DELETE FROM students');
    await pool.query('DELETE FROM id_counters');
    return delRes.rowCount || 0;
  }

  const store = ensureLocalStore();
  const count = store.students.length;
  store.students = [];
  store.counters = {};
  saveLocalStore(store);
  return count;
}

export async function saveStudentResultPdf(
  studentCode: string,
  fileName: string,
  pdfBuffer: Buffer,
  score?: number | null
): Promise<{ matched: boolean; studentCode: string }> {
  const cleanCode = studentCode.trim();
  const validScore =
    score !== undefined && score !== null && !isNaN(Number(score)) ? Number(score) : null;
  const pool = getPgPool();

  if (pool && (await ensurePgInitialized(pool))) {
    const check = await pool.query('SELECT student_code FROM students WHERE student_code = $1', [
      cleanCode,
    ]);
    if (check.rowCount === 0) {
      return { matched: false, studentCode: cleanCode };
    }

    await pool.query(
      `INSERT INTO student_results (student_code, file_name, pdf_data, file_size, uploaded_at)
       VALUES ($1, $2, $3, $4, now())
       ON CONFLICT (student_code) DO UPDATE SET
         file_name = EXCLUDED.file_name,
         pdf_data = EXCLUDED.pdf_data,
         file_size = EXCLUDED.file_size,
         uploaded_at = now()`,
      [cleanCode, fileName, pdfBuffer, pdfBuffer.length]
    );

    await pool.query(
      `UPDATE students
       SET has_result_pdf = true,
           result_uploaded_at = now(),
           score = COALESCE($2, score)
       WHERE student_code = $1`,
      [cleanCode, validScore]
    );

    return { matched: true, studentCode: cleanCode };
  }

  const store = ensureLocalStore();
  const idx = store.students.findIndex((s) => s.student_code === cleanCode);
  if (idx === -1) {
    return { matched: false, studentCode: cleanCode };
  }

  fs.writeFileSync(path.join(PDF_DIR, `${cleanCode}.pdf`), pdfBuffer);
  store.students[idx].has_result_pdf = true;
  store.students[idx].result_uploaded_at = new Date().toISOString();
  if (validScore !== null) {
    store.students[idx].score = validScore;
  }
  saveLocalStore(store);

  return { matched: true, studentCode: cleanCode };
}

export async function getStudentResultPdf(
  studentCode: string
): Promise<{ fileName: string; pdfBuffer: Buffer } | null> {
  const cleanCode = studentCode.trim();
  const pool = getPgPool();

  if (pool && (await ensurePgInitialized(pool))) {
    const res = await pool.query(
      'SELECT file_name, pdf_data FROM student_results WHERE student_code = $1 LIMIT 1',
      [cleanCode]
    );
    if (res.rowCount === 0) return null;
    return {
      fileName: res.rows[0].file_name,
      pdfBuffer: res.rows[0].pdf_data,
    };
  }

  ensureLocalStore();
  const pdfPath = path.join(PDF_DIR, `${cleanCode}.pdf`);
  if (!fs.existsSync(pdfPath)) return null;
  return {
    fileName: `${cleanCode}.pdf`,
    pdfBuffer: fs.readFileSync(pdfPath),
  };
}

export async function recordStudentAdmissionsConsent(studentCode: string): Promise<boolean> {
  const cleanCode = studentCode.trim();
  const pool = getPgPool();
  if (pool && (await ensurePgInitialized(pool))) {
    const res = await pool.query(
      `UPDATE students
       SET admissions_gdpr_consent = true,
           admissions_gdpr_consent_at = COALESCE(admissions_gdpr_consent_at, now())
       WHERE student_code = $1`,
      [cleanCode]
    );
    return (res.rowCount || 0) > 0;
  }

  const store = ensureLocalStore();
  const st = store.students.find((s) => s.student_code === cleanCode);
  if (!st) return false;
  st.admissions_gdpr_consent = true;
  st.admissions_gdpr_consent_at = st.admissions_gdpr_consent_at || new Date().toISOString();
  saveLocalStore(store);
  return true;
}

export async function markStudentPortalSynced(
  studentCode: string,
  syncedTier: string
): Promise<void> {
  const cleanCode = studentCode.trim();
  const pool = getPgPool();
  if (pool && (await ensurePgInitialized(pool))) {
    await pool.query(
      `UPDATE students
       SET portal_synced_at = now(),
           portal_synced_tier = $2
       WHERE student_code = $1`,
      [cleanCode, syncedTier]
    );
    return;
  }

  const store = ensureLocalStore();
  const st = store.students.find((s) => s.student_code === cleanCode);
  if (st) {
    st.portal_synced_at = new Date().toISOString();
    st.portal_synced_tier = syncedTier;
    saveLocalStore(store);
  }
}
