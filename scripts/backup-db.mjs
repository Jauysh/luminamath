import fs from 'fs';
import path from 'path';
import pg from 'pg';

const { Pool } = pg;

function loadEnvDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const envPath = path.join(process.cwd(), '.env');
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, 'utf8');
    const match = content.match(/^DATABASE_URL=(.+)$/m);
    if (match) {
      return match[1].trim().replace(/^["']|["']$/g, '');
    }
  }
  throw new Error('DATABASE_URL not found in environment or .env file');
}

function sqlLiteral(val) {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : 'NULL';
  if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
  if (val instanceof Date) return `'${val.toISOString()}'`;
  if (typeof val === 'object') {
    const jsonStr = JSON.stringify(val).replace(/'/g, "''");
    return `'${jsonStr}'::jsonb`;
  }
  const str = String(val).replace(/'/g, "''");
  return `'${str}'`;
}

function csvCell(val) {
  if (val === null || val === undefined) return '""';
  const str = String(val).replace(/"/g, '""');
  return `"${str}"`;
}

async function runBackup() {
  const connectionString = loadEnvDatabaseUrl();
  const pool = new Pool({
    connectionString,
    ssl: { rejectUnauthorized: false },
  });

  try {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const timestamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(
      now.getDate()
    )}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;

    const baseBackupDir = path.join(process.cwd(), 'backups');
    const snapshotDir = path.join(baseBackupDir, `backup_${timestamp}`);
    const latestDir = path.join(baseBackupDir, 'latest');

    fs.mkdirSync(snapshotDir, { recursive: true });
    fs.mkdirSync(latestDir, { recursive: true });

    console.log(`Connecting to Neon PostgreSQL database...`);

    const [
      branchesRes,
      studentsRes,
      settingsRes,
      adminsRes,
      emailConfigRes,
      idCountersRes,
      pdfsRes,
    ] = await Promise.all([
      pool.query('SELECT * FROM branches ORDER BY code ASC'),
      pool.query(`
        SELECT s.*, b.name_ro AS branch_name_ro, b.city AS branch_city
        FROM students s
        LEFT JOIN branches b ON b.code = s.branch_code
        ORDER BY s.created_at DESC, s.student_code ASC
      `),
      pool.query('SELECT * FROM site_settings ORDER BY id ASC'),
      pool.query('SELECT * FROM admin_emails ORDER BY id ASC'),
      pool.query('SELECT * FROM email_config ORDER BY id ASC'),
      pool.query('SELECT * FROM id_counters ORDER BY branch_code ASC, grade ASC'),
      pool.query(
        "SELECT student_code, file_name, file_size, uploaded_at, encode(pdf_data, 'base64') AS pdf_base64 FROM student_results ORDER BY student_code ASC"
      ),
    ]);

    const fullData = {
      backed_up_at: now.toISOString(),
      counts: {
        students: studentsRes.rows.length,
        branches: branchesRes.rows.length,
        site_settings: settingsRes.rows.length,
        admin_emails: adminsRes.rows.length,
        email_config: emailConfigRes.rows.length,
        id_counters: idCountersRes.rows.length,
        student_results: pdfsRes.rows.length,
      },
      branches: branchesRes.rows,
      students: studentsRes.rows,
      site_settings: settingsRes.rows,
      admin_emails: adminsRes.rows,
      email_config: emailConfigRes.rows,
      id_counters: idCountersRes.rows,
      student_results: pdfsRes.rows,
    };

    // 1. Write full JSON backup
    const jsonContent = JSON.stringify(fullData, null, 2);
    fs.writeFileSync(path.join(snapshotDir, 'full_database.json'), jsonContent, 'utf8');
    fs.writeFileSync(path.join(latestDir, 'full_database.json'), jsonContent, 'utf8');

    // 2. Write Excel-ready UTF-8 BOM CSV of students
    const csvHeaders = [
      'ID (6 cifre)',
      'PIN',
      'Prenume (First Name)',
      'Nume (Last Name)',
      'Clasa (Grade)',
      'Limba (Language)',
      'Scoala (School)',
      'Cod Scoala',
      'Profesor (Teacher)',
      'Filiala (Branch)',
      'Cod Filiala',
      'Email Parinte',
      'Telefon Parinte',
      'Punctaj (Score)',
      'Are PDF Rezultat',
      'Data Inregistrarii',
    ];

    const csvLines = [csvHeaders.map(csvCell).join(',')];
    for (const s of studentsRes.rows) {
      csvLines.push(
        [
          s.student_code,
          s.access_pin,
          s.first_name,
          s.last_name,
          s.grade,
          s.exam_language,
          s.school,
          s.school_code ?? 8,
          s.teacher_name,
          s.branch_name_ro || s.branch_city || s.branch_code,
          s.branch_code,
          s.email,
          s.phone,
          s.score ?? '',
          s.has_result_pdf ? 'DA' : 'NU',
          s.created_at instanceof Date ? s.created_at.toISOString() : s.created_at,
        ]
          .map(csvCell)
          .join(',')
      );
    }
    const csvContent = '\uFEFF' + csvLines.join('\r\n');
    fs.writeFileSync(path.join(snapshotDir, 'students.csv'), csvContent, 'utf8');
    fs.writeFileSync(path.join(latestDir, 'students.csv'), csvContent, 'utf8');

    // 3. Write complete SQL restore script
    const sqlLines = [
      `-- LuminaMath Moldova PostgreSQL Full Backup`,
      `-- Generated at: ${now.toISOString()}`,
      `-- Students count: ${studentsRes.rows.length}`,
      `BEGIN;`,
      ``,
    ];

    for (const b of branchesRes.rows) {
      sqlLines.push(
        `INSERT INTO branches (id, code, name_ro, name_ru, name_en, city, address, is_active, created_at) VALUES (${sqlLiteral(
          b.id
        )}, ${sqlLiteral(b.code)}, ${sqlLiteral(b.name_ro)}, ${sqlLiteral(
          b.name_ru
        )}, ${sqlLiteral(b.name_en)}, ${sqlLiteral(b.city)}, ${sqlLiteral(
          b.address
        )}, ${sqlLiteral(b.is_active)}, ${sqlLiteral(
          b.created_at
        )}) ON CONFLICT (code) DO UPDATE SET name_ro = EXCLUDED.name_ro, name_ru = EXCLUDED.name_ru, name_en = EXCLUDED.name_en, city = EXCLUDED.city, address = EXCLUDED.address, is_active = EXCLUDED.is_active;`
      );
    }

    for (const c of idCountersRes.rows) {
      sqlLines.push(
        `INSERT INTO id_counters (branch_code, grade, last_seq) VALUES (${sqlLiteral(
          c.branch_code
        )}, ${sqlLiteral(c.grade)}, ${sqlLiteral(
          c.last_seq
        )}) ON CONFLICT (branch_code, grade) DO UPDATE SET last_seq = EXCLUDED.last_seq;`
      );
    }

    for (const s of studentsRes.rows) {
      sqlLines.push(
        `INSERT INTO students (id, student_code, access_pin, first_name, last_name, grade, school, school_code, teacher_name, exam_language, branch_id, branch_code, email, phone, email_sent, has_result_pdf, result_uploaded_at, result_email_sent, result_email_sent_at, score, created_at) VALUES (${sqlLiteral(
          s.id
        )}, ${sqlLiteral(s.student_code)}, ${sqlLiteral(s.access_pin)}, ${sqlLiteral(
          s.first_name
        )}, ${sqlLiteral(s.last_name)}, ${sqlLiteral(s.grade)}, ${sqlLiteral(
          s.school
        )}, ${sqlLiteral(s.school_code ?? 8)}, ${sqlLiteral(
          s.teacher_name
        )}, ${sqlLiteral(s.exam_language)}, ${sqlLiteral(
          s.branch_id
        )}, ${sqlLiteral(s.branch_code)}, ${sqlLiteral(s.email)}, ${sqlLiteral(
          s.phone
        )}, ${sqlLiteral(s.email_sent)}, ${sqlLiteral(
          s.has_result_pdf
        )}, ${sqlLiteral(s.result_uploaded_at)}, ${sqlLiteral(
          s.result_email_sent ?? false
        )}, ${sqlLiteral(s.result_email_sent_at)}, ${sqlLiteral(
          s.score
        )}, ${sqlLiteral(
          s.created_at
        )}) ON CONFLICT (student_code) DO UPDATE SET access_pin = EXCLUDED.access_pin, first_name = EXCLUDED.first_name, last_name = EXCLUDED.last_name, grade = EXCLUDED.grade, school = EXCLUDED.school, school_code = EXCLUDED.school_code, teacher_name = EXCLUDED.teacher_name, exam_language = EXCLUDED.exam_language, branch_id = EXCLUDED.branch_id, branch_code = EXCLUDED.branch_code, email = EXCLUDED.email, phone = EXCLUDED.phone, email_sent = EXCLUDED.email_sent, has_result_pdf = EXCLUDED.has_result_pdf, result_uploaded_at = EXCLUDED.result_uploaded_at, result_email_sent = EXCLUDED.result_email_sent, result_email_sent_at = EXCLUDED.result_email_sent_at, score = EXCLUDED.score;`
      );
    }

    sqlLines.push(``, `COMMIT;`);
    const sqlContent = sqlLines.join('\n');
    fs.writeFileSync(path.join(snapshotDir, 'full_database.sql'), sqlContent, 'utf8');
    fs.writeFileSync(path.join(latestDir, 'full_database.sql'), sqlContent, 'utf8');

    // 4. Save any uploaded student PDFs as individual PDF files
    if (pdfsRes.rows.length > 0) {
      const pdfDirSnap = path.join(snapshotDir, 'pdfs');
      const pdfDirLatest = path.join(latestDir, 'pdfs');
      fs.mkdirSync(pdfDirSnap, { recursive: true });
      fs.mkdirSync(pdfDirLatest, { recursive: true });
      for (const p of pdfsRes.rows) {
        if (p.pdf_base64) {
          const buf = Buffer.from(p.pdf_base64, 'base64');
          fs.writeFileSync(path.join(pdfDirSnap, `${p.student_code}.pdf`), buf);
          fs.writeFileSync(path.join(pdfDirLatest, `${p.student_code}.pdf`), buf);
        }
      }
    }

    console.log(`✅ Backup completed successfully!`);
    console.log(`📂 Snapshot folder: ${snapshotDir}`);
    console.log(`📂 Latest folder:   ${latestDir}`);
    console.log(`👨‍🎓 Registered students backed up: ${studentsRes.rows.length}`);
    console.log(`🏫 Branches backed up:            ${branchesRes.rows.length}`);
    console.log(`🔢 ID Counters backed up:         ${idCountersRes.rows.length}`);
    console.log(`📄 Result PDFs backed up:         ${pdfsRes.rows.length}`);

    if (studentsRes.rows.length > 0) {
      console.log(`\nRegistered students in backup:`);
      for (const s of studentsRes.rows) {
        console.log(
          ` - [${s.student_code} | PIN: ${s.access_pin}] ${s.first_name} ${s.last_name} | Clasa ${s.grade} (${s.exam_language}) | ${s.school} | ${s.branch_name_ro || s.branch_code} | ${new Date(s.created_at).toLocaleString()}`
        );
      }
    }
  } finally {
    await pool.end();
  }
}

runBackup().catch((err) => {
  console.error('Backup failed:', err);
  process.exit(1);
});
