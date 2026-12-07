import { NextRequest, NextResponse } from 'next/server';
import { getAdminSessionFromRequest } from '@/lib/auth';
import {
  AwardTier,
  getAllStudents,
  getSiteSettings,
  getStudentAwardTier,
  isEmailAuthorizedAdmin,
  isSuperAdminRecord,
  markStudentPortalSynced,
} from '@/lib/db';

export const dynamic = 'force-dynamic';

type PortalAwardTier = 'GOLD' | 'SILVER' | 'BRONZE' | 'HONORABLE';

function mapToPortalAwardTier(tier: AwardTier): PortalAwardTier | null {
  if (tier === '1st') return 'GOLD';
  if (tier === '2nd') return 'SILVER';
  if (tier === '3rd') return 'BRONZE';
  if (tier === 'mention') return 'HONORABLE';
  return null;
}

export async function POST(req: NextRequest) {
  const session = getAdminSessionFromRequest(req);
  const admin = session ? await isEmailAuthorizedAdmin(session.email) : null;
  if (!admin || !isSuperAdminRecord(admin)) {
    return NextResponse.json(
      { error: 'Acces permis doar pentru Super Admin' },
      { status: 403 }
    );
  }

  try {
    const body = await req.json().catch(() => ({}));
    const forceResync = Boolean(body.forceResync);

    // Dynamically compute laureates from live site_settings score thresholds
    const [settings, allStudents] = await Promise.all([
      getSiteSettings(),
      getAllStudents(),
    ]);

    const orizontLaureates = allStudents
      .map((s) => {
        const tier = getStudentAwardTier(s.score, settings);
        const portalTier = mapToPortalAwardTier(tier);
        return { student: s, portalTier };
      })
      .filter(
        (item): item is { student: (typeof allStudents)[number]; portalTier: PortalAwardTier } => {
          const sc = Number(item.student.school_code);
          return sc >= 1 && sc <= 7 && item.student.has_result_pdf && item.portalTier !== null;
        }
      );

    // Include unsynced students OR students whose medal tier changed after a threshold adjustment
    const pendingTargets = orizontLaureates.filter(({ student, portalTier }) => {
      if (forceResync) return true;
      if (!student.portal_synced_at) return true;
      return student.portal_synced_tier !== portalTier;
    });

    const apiKey = process.env.ORIZONT_PORTAL_API_KEY?.trim();
    const portalUrl =
      process.env.ORIZONT_PORTAL_API_URL?.trim() ||
      'https://api.orizont.md/api/v1/olympiads/portal';

    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            `ORIZONT_PORTAL_API_KEY nu este configurat în Cloud Run. (${pendingTargets.length} laureați Orizont pregătiți pentru export / ` +
            `${orizontLaureates.length} total la pragul actual ≥ ${settings.threshold_mention ?? 80}p).`,
          totalEligible: orizontLaureates.length,
          pendingCount: pendingTargets.length,
        },
        { status: 400 }
      );
    }

    let sentCount = 0;
    let failedCount = 0;
    const errors: string[] = [];

    for (const { student, portalTier } of pendingTargets) {
      try {
        const res = await fetch(portalUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Orizont-Api-Key': apiKey,
          },
          body: JSON.stringify({
            actorRole: 'TEACHER',
            externalRef: `luminamath-2026-${student.student_code}`,
            olympiadName: 'LuminaMath Moldova',
            edition: settings.edition || '2026-2027',
            subject: 'MATHEMATICS',
            level: 'NATIONAL',
            studentCode: student.student_code,
            firstName: student.first_name,
            lastName: student.last_name,
            grade: Number(student.grade),
            schoolCode: Number(student.school_code),
            schoolName: student.school,
            teacherName: student.teacher_name,
            score: Number(student.score),
            awardTier: portalTier,
          }),
        });

        if (res.ok) {
          await markStudentPortalSynced(student.student_code, portalTier);
          sentCount += 1;
        } else {
          const errBody = await res.text().catch(() => '');
          failedCount += 1;
          errors.push(`${student.student_code}: HTTP ${res.status} ${errBody.slice(0, 100)}`);
        }
      } catch (err) {
        failedCount += 1;
        errors.push(`${student.student_code}: ${(err as Error).message}`);
      }
    }

    return NextResponse.json({
      success: true,
      totalEligible: orizontLaureates.length,
      skippedAlreadySynced: orizontLaureates.length - pendingTargets.length,
      sentCount,
      failedCount,
      errors,
    });
  } catch (error) {
    console.error('[POST /api/admin/export/orizont-portal] Error:', error);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
