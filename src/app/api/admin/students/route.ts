import { NextRequest, NextResponse } from 'next/server';
import JSZip from 'jszip';
import { getAdminSessionFromRequest, sanitizePlainText } from '@/lib/auth';
import {
  deleteAllStudents,
  deleteStudentByCode,
  getAllStudents,
  getBranches,
  isEmailAuthorizedAdmin,
  isSuperAdminRecord,
  registerStudent,
  StudentRecord,
  updateStudentDetails,
} from '@/lib/db';
import { SCHOOL_OPTIONS } from '@/lib/i18n';

export const dynamic = 'force-dynamic';

async function isAuthorized(req: NextRequest): Promise<boolean> {
  const session = getAdminSessionFromRequest(req);
  if (session) {
    const admin = await isEmailAuthorizedAdmin(session.email);
    if (admin) return true;
  }
  return false;
}

async function isAuthorizedSuperAdmin(req: NextRequest): Promise<boolean> {
  const session = getAdminSessionFromRequest(req);
  if (session) {
    const admin = await isEmailAuthorizedAdmin(session.email);
    if (isSuperAdminRecord(admin)) return true;
  }
  return false;
}

const EXPORT_HEADERS = [
  'STUDENT_ID',
  'ACCESS_PIN',
  'FIRST_NAME',
  'LAST_NAME',
  'GRADE',
  'EXAM_LANGUAGE',
  'BRANCH_CODE',
  'BRANCH_NAME',
  'SCHOOL_CODE',
  'SCHOOL',
  'TEACHER_NAME',
  'EMAIL',
  'PHONE',
  'HAS_RESULT_PDF',
  'REGISTERED_AT',
];

function sanitizeSpreadsheetCell(val: unknown): string {
  let str = String(val ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim();
  if (/^[=@]/.test(str) || (/^[+\-]/.test(str) && !/^[+\-][\d\s()\-]+$/.test(str))) {
    str = `'${str}`;
  }
  return str;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colLetter(colIdx: number): string {
  let n = colIdx + 1;
  let res = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    res = String.fromCharCode(65 + rem) + res;
    n = Math.floor((n - 1) / 26);
  }
  return res;
}

async function buildStudentsXlsxBuffer(students: StudentRecord[]): Promise<Buffer> {
  const zip = new JSZip();

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`
  );

  zip.file(
    'xl/workbook.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="LuminaMath Students" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`
  );

  zip.file(
    'xl/_rels/workbook.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`
  );

  zip.file(
    'xl/styles.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/></font>
  </fonts>
  <fills count="2">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
  </fills>
  <borders count="1">
    <border><left/><right/><top/><bottom/><diagonal/></border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="3">
    <xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
    <xf numFmtId="49" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1"/>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
  </cellXfs>
</styleSheet>`
  );

  const widths = [14, 12, 18, 18, 8, 14, 12, 32, 12, 38, 26, 28, 18, 14, 24];
  const colsXml = widths
    .map((w, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`)
    .join('');

  const headerCells = EXPORT_HEADERS.map(
    (h, idx) =>
      `<c r="${colLetter(idx)}1" s="1" t="inlineStr"><is><t>${escapeXml(h)}</t></is></c>`
  ).join('');

  const xmlRows: string[] = [`<row r="1">${headerCells}</row>`];

  for (let i = 0; i < students.length; i++) {
    const s = students[i];
    const rowNum = i + 2;
    const regDate =
      (s.created_at as unknown) instanceof Date
        ? ((s.created_at as unknown) as Date).toISOString()
        : String(s.created_at ?? '');

    const cells: Array<{ val: string | number; numeric?: boolean }> = [
      { val: sanitizeSpreadsheetCell(s.student_code) },
      { val: sanitizeSpreadsheetCell(s.access_pin) },
      { val: sanitizeSpreadsheetCell(s.first_name) },
      { val: sanitizeSpreadsheetCell(s.last_name) },
      { val: Number(s.grade) || 0, numeric: true },
      { val: sanitizeSpreadsheetCell(s.exam_language) },
      { val: Number(s.branch_code) || 0, numeric: true },
      { val: sanitizeSpreadsheetCell(s.branch_name_ro || '') },
      { val: String(s.school_code || 8).padStart(2, '0') },
      { val: sanitizeSpreadsheetCell(s.school) },
      { val: sanitizeSpreadsheetCell(s.teacher_name) },
      { val: sanitizeSpreadsheetCell(s.email) },
      { val: sanitizeSpreadsheetCell(s.phone) },
      { val: s.has_result_pdf ? 'YES' : 'NO' },
      { val: sanitizeSpreadsheetCell(regDate) },
    ];

    const rowCells = cells
      .map((cell, cIdx) => {
        const ref = `${colLetter(cIdx)}${rowNum}`;
        if (cell.numeric) {
          return `<c r="${ref}" s="2" t="n"><v>${cell.val}</v></c>`;
        }
        return `<c r="${ref}" s="0" t="inlineStr"><is><t xml:space="preserve">${escapeXml(
          String(cell.val)
        )}</t></is></c>`;
      })
      .join('');

    xmlRows.push(`<row r="${rowNum}">${rowCells}</row>`);
  }

  zip.file(
    'xl/worksheets/sheet1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <cols>${colsXml}</cols>
  <sheetData>${xmlRows.join('')}</sheetData>
</worksheet>`
  );

  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

export async function GET(req: NextRequest) {
  if (!(await isAuthorized(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const branchCode = req.nextUrl.searchParams.get('branchCode')
      ? Number(req.nextUrl.searchParams.get('branchCode'))
      : undefined;
    const schoolCode = req.nextUrl.searchParams.get('schoolCode')
      ? Number(req.nextUrl.searchParams.get('schoolCode'))
      : undefined;
    const grade = req.nextUrl.searchParams.get('grade')
      ? Number(req.nextUrl.searchParams.get('grade'))
      : undefined;
    const language = req.nextUrl.searchParams.get('language') || undefined;
    const search = req.nextUrl.searchParams.get('search') || undefined;
    const format = req.nextUrl.searchParams.get('format');

    const hasFilters = Boolean(
      branchCode !== undefined ||
        schoolCode !== undefined ||
        grade !== undefined ||
        language ||
        search
    );

    if (format === 'xlsx' || format === 'csv') {
      const students = await getAllStudents({
        branchCode,
        schoolCode,
        grade,
        language,
        search,
      });

      const suffixParts: string[] = [];
      if (branchCode !== undefined) suffixParts.push(`Branch_${branchCode}`);
      if (schoolCode !== undefined) suffixParts.push(`School_${String(schoolCode).padStart(2, '0')}`);
      if (grade !== undefined) suffixParts.push(`Grade_${grade}`);
      if (language) suffixParts.push(language);
      const fileSuffix = suffixParts.length > 0 ? `_${suffixParts.join('_')}` : '_ALL';

      if (format === 'xlsx') {
        const xlsxBuffer = await buildStudentsXlsxBuffer(students);
        return new NextResponse(new Uint8Array(xlsxBuffer), {
          status: 200,
          headers: {
            'Content-Type':
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition': `attachment; filename="LuminaMath_Students${fileSuffix}_${students.length}.xlsx"`,
            'Cache-Control': 'private, no-store',
          },
        });
      }

      const bom = '\uFEFF';
      const header = EXPORT_HEADERS.join(',');

      const escapeCsv = (val: unknown) => {
        const clean = sanitizeSpreadsheetCell(val).replace(/"/g, '""');
        return `"${clean}"`;
      };

      const rows = students.map((s) =>
        [
          escapeCsv(s.student_code),
          escapeCsv(s.access_pin),
          escapeCsv(s.first_name),
          escapeCsv(s.last_name),
          escapeCsv(s.grade),
          escapeCsv(s.exam_language),
          escapeCsv(s.branch_code),
          escapeCsv(s.branch_name_ro || ''),
          escapeCsv(String(s.school_code || 8).padStart(2, '0')),
          escapeCsv(s.school),
          escapeCsv(s.teacher_name),
          escapeCsv(s.email),
          escapeCsv(s.phone),
          escapeCsv(s.has_result_pdf ? 'YES' : 'NO'),
          escapeCsv(
            (s.created_at as unknown) instanceof Date
              ? ((s.created_at as unknown) as Date).toISOString()
              : s.created_at
          ),
        ].join(',')
      );

      const csvContent = bom + [header, ...rows].join('\r\n');
      return new NextResponse(csvContent, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="LuminaMath_Students_OMR${fileSuffix}_${students.length}.csv"`,
          'Cache-Control': 'private, no-store',
        },
      });
    }

    const [allStudents, branches, filteredStudents] = await Promise.all([
      getAllStudents(),
      getBranches(true),
      hasFilters
        ? getAllStudents({ branchCode, schoolCode, grade, language, search })
        : Promise.resolve(null),
    ]);
    const students = filteredStudents ?? allStudents;

    return NextResponse.json(
      {
        students,
        allStudents,
        branches,
        stats: {
          totalStudents: allStudents.length,
          withPdf: allStudents.filter((s) => s.has_result_pdf).length,
          withoutPdf: allStudents.filter((s) => !s.has_result_pdf).length,
        },
      },
      {
        headers: { 'Cache-Control': 'private, no-store' },
      }
    );
  } catch (error) {
    console.error('[GET /api/admin/students] Error:', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  if (!(await isAuthorized(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const {
      studentCode,
      firstName,
      lastName,
      grade,
      school,
      schoolCode,
      teacherName,
      examLanguage,
      branchCode,
      email,
      phone,
      score,
    } = body;

    if (
      !studentCode ||
      !firstName?.trim() ||
      !lastName?.trim() ||
      !grade ||
      !school?.trim() ||
      !teacherName?.trim() ||
      !examLanguage ||
      !branchCode
    ) {
      return NextResponse.json(
        { error: 'Toate câmpurile principale sunt obligatorii' },
        { status: 400 }
      );
    }

    const numGrade = Number(grade);
    if (isNaN(numGrade) || numGrade < 3 || numGrade > 12) {
      return NextResponse.json(
        { error: 'Clasa trebuie să fie între 3 și 12' },
        { status: 400 }
      );
    }

    const updated = await updateStudentDetails(String(studentCode), {
      firstName: sanitizePlainText(firstName, 80),
      lastName: sanitizePlainText(lastName, 80),
      grade: numGrade,
      school: sanitizePlainText(school, 160),
      schoolCode: Number(schoolCode) || 8,
      teacherName: sanitizePlainText(teacherName, 120),
      examLanguage: (['RO', 'RU', 'EN'].includes(examLanguage) ? examLanguage : 'RO') as
        | 'RO'
        | 'RU'
        | 'EN',
      branchCode: Number(branchCode),
      email: sanitizePlainText(email, 140),
      phone: sanitizePlainText(phone, 45),
      score,
    });

    if (!updated) {
      return NextResponse.json({ error: 'Elevul nu a fost găsit' }, { status: 404 });
    }

    return NextResponse.json({ success: true, student: updated });
  } catch (error) {
    console.error('[PUT /api/admin/students] Error:', error);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  if (!(await isAuthorized(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const clearAll = req.nextUrl.searchParams.get('all') === 'true';
    if (clearAll) {
      if (!(await isAuthorizedSuperAdmin(req))) {
        return NextResponse.json(
          { error: 'Doar Super Admin poate șterge întreaga bază de date' },
          { status: 403 }
        );
      }
      const deletedCount = await deleteAllStudents();
      return NextResponse.json({ success: true, deletedCount });
    }

    const studentCode = req.nextUrl.searchParams.get('studentCode')?.trim();
    if (!studentCode) {
      return NextResponse.json(
        { error: 'Codul elevului (studentCode) este obligatoriu' },
        { status: 400 }
      );
    }

    const deleted = await deleteStudentByCode(studentCode);
    if (!deleted) {
      return NextResponse.json({ error: 'Elevul nu a fost găsit' }, { status: 404 });
    }

    return NextResponse.json({ success: true, studentCode });
  } catch (error) {
    console.error('[DELETE /api/admin/students] Error:', error);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (!(await isAuthorized(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const rows = Array.isArray(body.rows) ? body.rows : [];
    if (rows.length === 0) {
      return NextResponse.json(
        { error: 'Nu au fost găsite rânduri valide pentru import.' },
        { status: 400 }
      );
    }

    const branches = await getBranches(true);
    const defaultBranch = branches[0];
    if (!defaultBranch) {
      return NextResponse.json({ error: 'No branches configured' }, { status: 400 });
    }

    const imported: StudentRecord[] = [];
    const errors: string[] = [];

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const firstName = sanitizePlainText(r.firstName, 80);
      const lastName = sanitizePlainText(r.lastName, 80);
      const grade = Number(r.grade);
      const schoolCodeNum = Number(r.schoolCode);
      const validSchoolCode =
        schoolCodeNum >= 1 && schoolCodeNum <= 8 ? schoolCodeNum : 8;
      const schoolOpt = SCHOOL_OPTIONS.find((s) => s.code === validSchoolCode);
      const school =
        sanitizePlainText(r.school, 160) ||
        (schoolOpt && !schoolOpt.isOther ? schoolOpt.name_ro : 'Altă școală');
      const teacherName = sanitizePlainText(r.teacherName || '-', 120) || '-';
      const langRaw = String(r.examLanguage || 'RO')
        .trim()
        .toUpperCase();
      const examLanguage = (['RO', 'RU', 'EN'].includes(langRaw) ? langRaw : 'RO') as
        | 'RO'
        | 'RU'
        | 'EN';
      const branchCodeNum = Number(r.branchCode);
      const matchedBranch =
        branches.find((b) => b.code === branchCodeNum) || defaultBranch;
      const email = sanitizePlainText(r.email || 'luminamath@orizont.md', 140);
      const phone = sanitizePlainText(r.phone || '-', 45);

      if (!firstName || !lastName || isNaN(grade) || grade < 3 || grade > 8) {
        errors.push(
          `Rândul #${i + 1}: Nume, Prenume sau Clasă (3–8) invalidă (${firstName} ${lastName}, cl. ${r.grade})`
        );
        continue;
      }

      try {
        const student = await registerStudent(
          {
            firstName,
            lastName,
            grade,
            school,
            schoolCode: validSchoolCode,
            teacherName,
            examLanguage,
            branchId: matchedBranch.id,
            email,
            phone,
          },
          { allowEmailOverride: true }
        );
        imported.push(student);
      } catch (e) {
        errors.push(`Rândul #${i + 1} (${firstName} ${lastName}): ${(e as Error).message}`);
      }
    }

    return NextResponse.json({
      success: true,
      importedCount: imported.length,
      students: imported,
      errors,
    });
  } catch (error) {
    console.error('[POST /api/admin/students] Bulk import error:', error);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
