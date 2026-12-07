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
  getStudentByCode,
  getStudentResultPdf,
  isEmailAuthorizedAdmin,
  resolveStudentAwardTier,
  saveStudentResultPdf,
} from '@/lib/db';
import { extractKarnesFromPdfBuffer } from '@/lib/omr-pdf-splitter';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  { params }: { params: { studentCode: string } }
) {
  const ip = getClientIp(req);
  const code = (params.studentCode || '').trim();

  // School-wide NAT allowance (600 checks / 10 min per IP) + strict per-student failed PIN lockout (max 15 wrong PINs / 15 min)
  const ipLimit = checkRateLimit(`results_ip:${ip}`, 600, 10 * 60);
  if (!ipLimit.allowed || isStudentPinLocked(ip, code)) {
    return NextResponse.json(
      {
        error:
          'Prea multe încercări. Vă rugăm să așteptați câteva minute. / Слишком много попыток.',
      },
      { status: 429 }
    );
  }

  try {
    const pin = (req.nextUrl.searchParams.get('pin') || '').trim();

    if (!/^\d{6}$/.test(code)) {
      return NextResponse.json(
        { error: 'ID-ul trebuie să conțină exact 6 cifre / ID должен состоять из 6 цифр' },
        { status: 400 }
      );
    }

    const student = await getStudentByCode(code);
    if (!student) {
      recordStudentPinFailure(ip, code);
      return NextResponse.json(
        {
          error:
            'ID-ul sau Parola (Codul PIN) este incorectă / Неверный ID или Пароль (PIN) / Invalid ID or PIN',
        },
        { status: 401 }
      );
    }

    // Check if caller has valid PIN (constant-time) OR is an authenticated Admin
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
      return NextResponse.json(
        {
          error:
            'ID-ul sau Parola (Codul PIN) este incorectă / Неверный ID или Пароль (PIN) / Invalid ID or PIN',
        },
        { status: 401 }
      );
    }

    let activeStudent = student;
    let currentScore =
      activeStudent.score !== null && activeStudent.score !== undefined
        ? Number(activeStudent.score)
        : null;
    if (activeStudent.has_result_pdf && currentScore === null) {
      try {
        const pdfRec = await getStudentResultPdf(activeStudent.student_code);
        if (pdfRec) {
          const extracted = await extractKarnesFromPdfBuffer(
            pdfRec.pdfBuffer,
            pdfRec.fileName || `${activeStudent.student_code}.pdf`
          );
          if (extracted[0]?.score !== undefined) {
            currentScore = extracted[0].score;
            await saveStudentResultPdf(
              activeStudent.student_code,
              pdfRec.fileName || `${activeStudent.student_code}.pdf`,
              pdfRec.pdfBuffer,
              currentScore
            );
            const refreshed = await getStudentByCode(code);
            if (refreshed) activeStudent = refreshed;
          }
        }
      } catch {}
    }

    return NextResponse.json({
      student: {
        student_code: activeStudent.student_code,
        access_pin: activeStudent.access_pin,
        first_name: activeStudent.first_name,
        last_name: activeStudent.last_name,
        grade: activeStudent.grade,
        school: activeStudent.school,
        school_code: activeStudent.school_code ?? 8,
        teacher_name: activeStudent.teacher_name,
        exam_language: activeStudent.exam_language,
        branch_code: activeStudent.branch_code,
        branch_name_ro: activeStudent.branch_name_ro,
        branch_name_ru: activeStudent.branch_name_ru,
        branch_name_en: activeStudent.branch_name_en,
        branch_address: activeStudent.branch_address,
        has_result_pdf: activeStudent.has_result_pdf,
        score: currentScore,
        grade_rank: activeStudent.grade_rank ?? null,
        award_tier: resolveStudentAwardTier(activeStudent),
        admissions_gdpr_consent: Boolean(activeStudent.admissions_gdpr_consent),
        admissions_gdpr_consent_at: activeStudent.admissions_gdpr_consent_at || null,
        result_uploaded_at: activeStudent.result_uploaded_at,
        created_at: activeStudent.created_at,
      },
    });
  } catch (error) {
    console.error('[GET /api/results/[studentCode]] Error:', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
