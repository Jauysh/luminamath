import { NextRequest, NextResponse } from 'next/server';
import {
  checkRateLimit,
  getAdminSessionFromRequest,
  getClientIp,
  getTrustedSiteOrigin,
  isStudentPinLocked,
  recordStudentPinFailure,
  timingSafePinMatch,
} from '@/lib/auth';
import {
  getSiteSettings,
  getStudentByCode,
  getStudentResultPdf,
  isEmailAuthorizedAdmin,
  resolveStudentAwardTier,
  saveStudentResultPdf,
} from '@/lib/db';
import { extractKarnesFromPdfBuffer } from '@/lib/omr-pdf-splitter';
import { generateCertificatePdf } from '@/lib/pdf-documents';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  { params }: { params: { studentCode: string } }
) {
  try {
    const ip = getClientIp(req);
    const code = (params.studentCode || '').trim();
    const pin = (req.nextUrl.searchParams.get('pin') || '').trim();
    const langParam = (req.nextUrl.searchParams.get('lang') || '').trim().toUpperCase();

    const ipLimit = checkRateLimit(`cert_ip:${ip}`, 600, 10 * 60);
    if (!ipLimit.allowed || isStudentPinLocked(ip, code)) {
      return NextResponse.json(
        { error: 'Prea multe încercări. Vă rugăm să așteptați câteva minute.' },
        { status: 429 }
      );
    }

    const student = await getStudentByCode(code);
    if (!student) {
      recordStudentPinFailure(ip, code);
      return NextResponse.json({ error: 'Student not found' }, { status: 404 });
    }

    let isAdmin = false;
    const adminSession = getAdminSessionFromRequest(req);
    if (adminSession && (await isEmailAuthorizedAdmin(adminSession.email))) {
      isAdmin = true;
    }

    const authorized =
      isAdmin ||
      Boolean(pin && student.access_pin && timingSafePinMatch(pin, student.access_pin));

    if (!authorized) {
      recordStudentPinFailure(ip, code);
      return NextResponse.json(
        { error: 'Acces neautorizat: Codul PIN este necesar.' },
        { status: 401 }
      );
    }

    if (!student.has_result_pdf && !isAdmin) {
      return NextResponse.json(
        {
          error:
            'Certificatul / Diploma este disponibilă doar după publicarea rezultatelor oficiale. / Сертификат доступен только после публикации результатов экзамена.',
        },
        { status: 403 }
      );
    }

    let activeStudent = student;
    if (
      activeStudent.has_result_pdf &&
      (activeStudent.score === null || activeStudent.score === undefined)
    ) {
      try {
        const pdfRec = await getStudentResultPdf(activeStudent.student_code);
        if (pdfRec) {
          const extracted = await extractKarnesFromPdfBuffer(
            pdfRec.pdfBuffer,
            pdfRec.fileName || `${activeStudent.student_code}.pdf`
          );
          if (extracted[0]?.score !== undefined) {
            await saveStudentResultPdf(
              activeStudent.student_code,
              pdfRec.fileName || `${activeStudent.student_code}.pdf`,
              pdfRec.pdfBuffer,
              extracted[0].score
            );
            const refreshed = await getStudentByCode(code);
            if (refreshed) activeStudent = refreshed;
          }
        }
      } catch {}
    }

    const settings = await getSiteSettings();
    const origin = getTrustedSiteOrigin(req);
    const verifyUrl = `${origin}/results?id=${activeStudent.student_code}&pin=${activeStudent.access_pin}`;
    const preferredLang = (
      ['RO', 'RU', 'EN'].includes(langParam) ? langParam : activeStudent.exam_language
    ) as 'RO' | 'RU' | 'EN';

    const pdfBytes = await generateCertificatePdf(
      activeStudent,
      settings,
      verifyUrl,
      preferredLang
    );
    const tier = resolveStudentAwardTier(activeStudent);
    const filePrefix =
      tier === '1st'
        ? 'LuminaMath_Diploma_1st_Place'
        : tier === '2nd'
        ? 'LuminaMath_Diploma_2nd_Place'
        : tier === '3rd'
        ? 'LuminaMath_Diploma_3rd_Place'
        : tier === 'mention'
        ? 'LuminaMath_Diploma_Mentiune'
        : 'LuminaMath_Certificat_Participare';

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${filePrefix}_${code}.pdf"`,
        'Content-Length': String(pdfBytes.length),
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    console.error('[GET /api/results/[studentCode]/certificate] Error:', error);
    return NextResponse.json({ error: 'Failed to generate Certificate PDF' }, { status: 500 });
  }
}
