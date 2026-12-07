import { NextRequest, NextResponse } from 'next/server';
import {
  checkRateLimit,
  getAdminSessionFromRequest,
  getClientIp,
  isStudentPinLocked,
  recordStudentPinFailure,
  timingSafePinMatch,
} from '@/lib/auth';
import {
  getSiteSettings,
  getStudentAwardTier,
  getStudentByCode,
  isEmailAuthorizedAdmin,
  recordStudentAdmissionsConsent,
} from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function POST(
  req: NextRequest,
  { params }: { params: { studentCode: string } }
) {
  const ip = getClientIp(req);
  const code = (params.studentCode || '').trim();

  const ipLimit = checkRateLimit(`consent_ip:${ip}`, 100, 10 * 60);
  if (!ipLimit.allowed || isStudentPinLocked(ip, code)) {
    return NextResponse.json(
      { error: 'Prea multe încercări. Vă rugăm să așteptați câteva minute.' },
      { status: 429 }
    );
  }

  try {
    if (!/^\d{6}$/.test(code)) {
      return NextResponse.json({ error: 'Invalid 6-digit student ID' }, { status: 400 });
    }

    const body = await req.json().catch(() => ({}));
    const pin = String(body.pin || req.nextUrl.searchParams.get('pin') || '').trim();

    const student = await getStudentByCode(code);
    if (!student) {
      recordStudentPinFailure(ip, code);
      return NextResponse.json({ error: 'Student not found' }, { status: 404 });
    }

    let authorized = Boolean(
      pin && student.access_pin && timingSafePinMatch(pin, student.access_pin)
    );
    if (!authorized) {
      const adminSession = getAdminSessionFromRequest(req);
      if (adminSession && (await isEmailAuthorizedAdmin(adminSession.email))) {
        authorized = true;
      }
    }

    if (!authorized) {
      recordStudentPinFailure(ip, code);
      return NextResponse.json({ error: 'Unauthorized: valid PIN required' }, { status: 401 });
    }

    // Dynamic eligibility check using live site_settings thresholds (not hardcoded)
    const settings = await getSiteSettings();
    const tier = getStudentAwardTier(student.score, settings);
    if (Number(student.school_code ?? 8) !== 8 || !student.has_result_pdf || tier === 'participation') {
      return NextResponse.json(
        { error: 'Admissions GDPR consent applies only to external school laureates.' },
        { status: 400 }
      );
    }

    await recordStudentAdmissionsConsent(student.student_code);
    return NextResponse.json({
      success: true,
      admissions_gdpr_consent: true,
    });
  } catch (error) {
    console.error('[POST /api/results/[studentCode]/consent] Error:', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
