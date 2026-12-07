import { NextRequest, NextResponse } from 'next/server';
import { getAdminSessionFromRequest } from '@/lib/auth';
import {
  AwardTier,
  getAllStudents,
  getSiteSettings,
  getStudentAwardTier,
  isEmailAuthorizedAdmin,
  isSuperAdminRecord,
} from '@/lib/db';

export const dynamic = 'force-dynamic';

function formatTierLabel(tier: AwardTier): string {
  if (tier === '1st') return 'GOLD (1st Place)';
  if (tier === '2nd') return 'SILVER (2nd Place)';
  if (tier === '3rd') return 'BRONZE (3rd Place)';
  if (tier === 'mention') return 'HONORABLE (Mentiune)';
  return 'PARTICIPATION';
}

function escapeCsvCell(val: unknown): string {
  let str = String(val ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim();
  if (/^[=@]/.test(str) || (/^[+\-]/.test(str) && !/^[+\-][\d\s()\-]+$/.test(str))) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export async function GET(req: NextRequest) {
  const session = getAdminSessionFromRequest(req);
  const admin = session ? await isEmailAuthorizedAdmin(session.email) : null;
  if (!admin || !isSuperAdminRecord(admin)) {
    return NextResponse.json(
      { error: 'Acces permis doar pentru Super Admin' },
      { status: 403 }
    );
  }

  try {
    // Dynamically evaluate thresholds at export time so any future score threshold edits apply immediately
    const [settings, allStudents] = await Promise.all([
      getSiteSettings(),
      getAllStudents(),
    ]);

    const consentedExternalLaureates = allStudents
      .filter((s) => {
        const isExternal = Number(s.school_code ?? 8) === 8;
        const tier = getStudentAwardTier(s.score, settings);
        return (
          isExternal &&
          s.has_result_pdf &&
          tier !== 'participation' &&
          Boolean(s.admissions_gdpr_consent) === true
        );
      })
      .sort((a, b) => Number(b.score ?? 0) - Number(a.score ?? 0));

    const header = [
      'STUDENT_ID',
      'FIRST_NAME',
      'LAST_NAME',
      'GRADE',
      'SCHOOL_NAME',
      'EXAM_BRANCH',
      'EXAM_LANGUAGE',
      'SCORE',
      'AWARD_TIER',
      'TEACHER_NAME',
      'PARENT_EMAIL',
      'PARENT_PHONE',
      'GDPR_CONSENT_AT',
    ].join(',');

    const rows = consentedExternalLaureates.map((s) => {
      const tier = getStudentAwardTier(s.score, settings);
      const consentDate =
        (s.admissions_gdpr_consent_at as unknown) instanceof Date
          ? ((s.admissions_gdpr_consent_at as unknown) as Date).toISOString()
          : s.admissions_gdpr_consent_at || '';

      return [
        escapeCsvCell(s.student_code),
        escapeCsvCell(s.first_name),
        escapeCsvCell(s.last_name),
        escapeCsvCell(s.grade),
        escapeCsvCell(s.school),
        escapeCsvCell(s.branch_name_ro || `Branch #${s.branch_code}`),
        escapeCsvCell(s.exam_language),
        escapeCsvCell(s.score ?? ''),
        escapeCsvCell(formatTierLabel(tier)),
        escapeCsvCell(s.teacher_name),
        escapeCsvCell(s.email),
        escapeCsvCell(s.phone),
        escapeCsvCell(consentDate),
      ].join(',');
    });

    const csvContent = '\uFEFF' + [header, ...rows].join('\r\n');
    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="LuminaMath_External_Laureates_GDPR_Export_${consentedExternalLaureates.length}.csv"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    console.error('[GET /api/admin/export/admissions-talents] Error:', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
