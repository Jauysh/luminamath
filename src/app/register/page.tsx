'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/context/LanguageContext';
import { GRADES, SCHOOL_OPTIONS, SchoolOption } from '@/lib/i18n';
import { LuminaLogo } from '@/components/LuminaLogo';
import {
  Award,
  Building2,
  Calendar,
  CheckCircle2,
  Download,
  FileSearch,
  GraduationCap,
  Lock,
  Mail,
  Phone,
  Printer,
  School,
  User,
  UserCheck,
  UserPlus,
} from 'lucide-react';

interface BranchItem {
  id: number;
  code: number;
  name_ro: string;
  name_ru: string;
  name_en: string;
  city: string;
  address: string;
}

interface RegisteredStudent {
  student_code: string;
  access_pin: string;
  first_name: string;
  last_name: string;
  grade: number;
  school: string;
  teacher_name: string;
  exam_language: 'RO' | 'RU' | 'EN';
  branch_code: number;
  branch_name_ro?: string;
  branch_name_ru?: string;
  branch_name_en?: string;
  branch_address?: string;
  email: string;
  phone: string;
}

interface AlreadyRegisteredInfo {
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

export default function RegisterPage() {
  const { locale, t, settings, branches, isRegistrationOpen } = useLanguage();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [grade, setGrade] = useState<number>(3);
  const [schoolCode, setSchoolCode] = useState<number>(0);
  const [customSchool, setCustomSchool] = useState('');
  const [teacherName, setTeacherName] = useState('');
  const [examLanguage, setExamLanguage] = useState<'RO' | 'RU' | 'EN'>('RO');
  const [branchId, setBranchId] = useState<number>(0);
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [alreadyRegistered, setAlreadyRegistered] =
    useState<AlreadyRegisteredInfo | null>(null);
  const [registered, setRegistered] = useState<RegisteredStudent | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const gParam = Number(params.get('grade'));
      if (gParam >= 3 && gParam <= 8) {
        setGrade(gParam);
      }
    }
  }, []);

  useEffect(() => {
    if (branchId !== 0 && branches.length > 0 && !branches.some((b) => b.id === branchId)) {
      setBranchId(0);
    }
  }, [branches, branchId]);

  const getBranchName = (b: BranchItem) => {
    if (locale === 'RU') return b.name_ru;
    if (locale === 'EN') return b.name_en;
    return b.name_ro;
  };

  const getRegisteredBranchName = (s: RegisteredStudent) => {
    if (locale === 'RU') return s.branch_name_ru || s.branch_name_ro;
    if (locale === 'EN') return s.branch_name_en || s.branch_name_ro;
    return s.branch_name_ro;
  };

  const examDateForLocale =
    locale === 'RU'
      ? `${settings.stage2_date_ru}, ${settings.exam_time}`
      : locale === 'EN'
      ? `${settings.stage2_date_en}, ${settings.exam_time}`
      : `${settings.stage2_date_ro}, ${settings.exam_time}`;

  const getSchoolOptionLabel = (opt: SchoolOption) => {
    const label =
      locale === 'RU' ? opt.name_ru : locale === 'EN' ? opt.name_en : opt.name_ro;
    return `[${opt.codeStr}] ${label}`;
  };

  const selectedSchoolOption = SCHOOL_OPTIONS.find((s) => s.code === Number(schoolCode));
  const availableGrades = selectedSchoolOption?.maxGrade
    ? GRADES.filter((g) => g <= selectedSchoolOption.maxGrade!)
    : GRADES;

  const handleSchoolCodeChange = (newCode: number) => {
    setSchoolCode(newCode);
    const opt = SCHOOL_OPTIONS.find((s) => s.code === newCode);
    if (opt?.maxGrade && grade > opt.maxGrade) {
      setGrade(3);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setAlreadyRegistered(null);

    if (!branchId || !branches.some((b) => b.id === Number(branchId))) {
      setError(
        locale === 'RU'
          ? 'Пожалуйста, выберите экзаменационный центр (филиал).'
          : locale === 'EN'
          ? 'Please select the examination center (branch).'
          : 'Vă rugăm să selectați centrul de examen (filiala).'
      );
      return;
    }

    if (!selectedSchoolOption) {
      setError(
        locale === 'RU'
          ? 'Пожалуйста, выберите школу ученика из списка.'
          : locale === 'EN'
          ? "Please select the student's school from the list."
          : 'Vă rugăm să selectați școala elevului din listă.'
      );
      return;
    }

    const resolvedSchoolName = selectedSchoolOption.isOther
      ? customSchool.trim()
      : selectedSchoolOption.name_ro;

    if (!resolvedSchoolName) {
      setError(t.register.otherSchoolLabel);
      return;
    }

    setSubmitting(true);

    try {
      const res = await fetch('/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName,
          lastName,
          grade,
          school: resolvedSchoolName,
          schoolCode: selectedSchoolOption.code,
          teacherName,
          examLanguage,
          branchId,
          email,
          phone,
        }),
      });

      const data = await res.json();
      if (res.status === 409 && data.alreadyRegistered && data.existing) {
        setAlreadyRegistered(data.existing);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (!res.ok) {
        setError(data.error || 'Registration error');
      } else {
        setRegistered(data.student);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (err) {
      setError((err as Error).message || 'Network error');
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setRegistered(null);
    setAlreadyRegistered(null);
    setError(null);
    setFirstName('');
    setLastName('');
    setSchoolCode(0);
    setCustomSchool('');
    setTeacherName('');
    setEmail('');
    setPhone('');
  };

  if (registered) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="bg-white rounded-3xl border-2 border-emerald-500 shadow-xl overflow-hidden">
          {/* Official Logo Header for Printed Admission Slip */}
          <div className="bg-slate-50 border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-4">
            <LuminaLogo className="h-9 sm:h-10 w-auto" />
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#2C3987] bg-indigo-50 border border-indigo-200 px-3 py-1 rounded-full">
              {locale === 'RU'
                ? `3 – 8 Классы • ${settings.edition}`
                : locale === 'EN'
                ? `Grades III – VIII • ${settings.edition}`
                : `Clasele III – VIII • ${settings.edition}`}
            </span>
          </div>

          {/* Top Banner */}
          <div className="bg-gradient-to-r from-emerald-600 to-teal-700 text-white p-6 sm:p-8 text-center">
            <div className="w-14 h-14 rounded-2xl bg-white/20 flex items-center justify-center mx-auto mb-3">
              <CheckCircle2 className="w-8 h-8 text-white" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold">
              {t.register.successTitle}
            </h1>
            <p className="mt-2 text-emerald-50 text-sm sm:text-base max-w-2xl mx-auto">
              {t.register.successSubtitle}
            </p>
          </div>

          <div className="p-6 sm:p-10">
            {/* 6-Digit ID Highlight Box + Secret PIN + Official Exam Pass Card */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center bg-indigo-50/60 border-2 border-dashed border-indigo-400 rounded-2xl p-6 mb-8">
              <div className="md:col-span-7 text-center md:text-left space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-4 rounded-2xl bg-white border-2 border-indigo-300 shadow-sm">
                    <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-indigo-700 text-white mb-1">
                      {t.register.yourIdLabel}
                    </span>
                    <div className="text-3xl sm:text-4xl font-mono font-black tracking-widest text-slate-950">
                      {registered.student_code}
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-emerald-50 border-2 border-emerald-400 shadow-sm">
                    <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-700 text-white mb-1">
                      {locale === 'RU'
                        ? 'ПАРОЛЬ / PIN-КОД'
                        : locale === 'EN'
                        ? 'PASSWORD / ACCESS PIN'
                        : 'PAROLA / COD PIN REZULTATE'}
                    </span>
                    <div className="text-3xl sm:text-4xl font-mono font-black tracking-widest text-emerald-950">
                      {registered.access_pin}
                    </div>
                  </div>
                </div>

                <p className="text-xs sm:text-sm font-medium text-slate-600">
                  {t.register.idStructureHint}
                </p>
                <div className="p-3 rounded-xl bg-white border border-slate-200 text-xs text-slate-700 flex items-center gap-2">
                  <Mail className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    {t.register.emailSentNotice} <strong>{registered.email}</strong>
                  </span>
                </div>
              </div>

              <div className="md:col-span-5">
                <div className="rounded-2xl bg-slate-950 text-white p-5 border border-indigo-500/30 shadow-lg space-y-3">
                  <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-300">
                      <Award className="w-4 h-4" />
                      LuminaMath {settings.edition}
                    </span>
                    <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-md bg-white/10 text-indigo-200">
                      {t.register.gradeLabel} {registered.grade} • {registered.exam_language}
                    </span>
                  </div>
                  <div className="space-y-1.5 text-xs">
                    <div className="text-slate-400 uppercase font-semibold">
                      {t.register.examDateLabel}
                    </div>
                    <div className="font-extrabold text-amber-300 text-sm">
                      {examDateForLocale}
                    </div>
                  </div>
                  <div className="space-y-1 text-xs pt-1">
                    <div className="text-slate-400 uppercase font-semibold">
                      {t.register.branch}
                    </div>
                    <div className="font-bold text-white">
                      {getRegisteredBranchName(registered)}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Student Details Summary Table */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 rounded-2xl p-6 border border-slate-200 text-sm mb-8">
              <div>
                <span className="text-slate-500 block text-xs uppercase font-semibold">
                  {t.register.firstName} & {t.register.lastName}
                </span>
                <span className="font-extrabold text-slate-900 text-base">
                  {registered.first_name} {registered.last_name}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block text-xs uppercase font-semibold">
                  {t.register.grade} & {t.register.examLanguage}
                </span>
                <span className="font-extrabold text-slate-900 text-base">
                  {t.register.gradeLabel} {registered.grade} • {registered.exam_language}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block text-xs uppercase font-semibold">
                  {t.register.school}
                </span>
                <span className="font-bold text-slate-800">{registered.school}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-xs uppercase font-semibold">
                  {t.register.teacherName}
                </span>
                <span className="font-bold text-slate-800">{registered.teacher_name}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-xs uppercase font-semibold">
                  {t.register.branch}
                </span>
                <span className="font-bold text-indigo-800">
                  {getRegisteredBranchName(registered)} ({registered.branch_address})
                </span>
              </div>
              <div>
                <span className="text-slate-500 block text-xs uppercase font-semibold">
                  {t.register.examDateLabel}
                </span>
                <span className="font-extrabold text-emerald-700">
                  {examDateForLocale}
                </span>
              </div>
            </div>

            {/* Important Exam Day Instructions Box (10:00 start, 20 min early, Pen, Passport/Buletin) */}
            <div className="bg-amber-50/90 border-2 border-amber-400 rounded-2xl p-5 sm:p-6 mb-8 space-y-3">
              <div className="flex items-center gap-2 text-amber-950 font-extrabold text-sm sm:text-base uppercase tracking-wide">
                <Calendar className="w-5 h-5 text-amber-600 shrink-0" />
                <span>
                  {locale === 'RU'
                    ? 'Важные правила в день экзамена (Памятка участнику)'
                    : locale === 'EN'
                    ? 'Important Exam Day Instructions (Participant Checklist)'
                    : 'Reguli Importante pentru Ziua Examenului (Instrucțiuni Elev)'}
                </span>
              </div>
              <ul className="space-y-2 text-xs sm:text-sm text-slate-800 font-medium">
                <li className="flex items-start gap-2.5">
                  <span className="font-black text-amber-700">🕙</span>
                  <span>
                    {locale === 'RU' ? (
                      <>
                        <strong>Начало экзамена в 10:00.</strong> Ученик должен прибыть в школу (экзаменационный центр) минимум за <strong>20 минут до начала (к 09:40)</strong>.
                      </>
                    ) : locale === 'EN' ? (
                      <>
                        <strong>The exam starts at 10:00.</strong> The student must arrive at the exam school at least <strong>20 minutes early (by 09:40)</strong>.
                      </>
                    ) : (
                      <>
                        <strong>Examenul începe la ora 10:00.</strong> Elevul trebuie să fie prezent la centrul de examen (școală) cu cel puțin <strong>20 de minute înainte (la ora 09:40)</strong>.
                      </>
                    )}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-black text-amber-700">🖊️</span>
                  <span>
                    {locale === 'RU' ? (
                      <>
                        <strong>Письменные принадлежности:</strong> обязательно принесите с собой <strong>ручку (pix)</strong>.
                      </>
                    ) : locale === 'EN' ? (
                      <>
                        <strong>Writing Instruments:</strong> please bring a <strong>pen (ballpoint pen)</strong> with you.
                      </>
                    ) : (
                      <>
                        <strong>Instrumente de scris:</strong> elevii trebuie să aducă cu ei <strong>pix (stilou)</strong>.
                      </>
                    )}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-black text-amber-700">🪪</span>
                  <span>
                    {locale === 'RU' ? (
                      <>
                        <strong>Документ, удостоверяющий личность:</strong> при себе необходимо иметь <strong>Паспорт, Удостоверение личности (Buletin)</strong>, Свидетельство о рождении или Ученический билет, а также этот пропуск (билет с 6-значным ID).
                      </>
                    ) : locale === 'EN' ? (
                      <>
                        <strong>Identification Document:</strong> students must bring their <strong>Passport, National ID card (Buletin)</strong>, Birth Certificate, or Student Card, along with this 6-digit Exam Pass.
                      </>
                    ) : (
                      <>
                        <strong>Act de identitate:</strong> elevii trebuie să se prezinte cu <strong>Pașaportul, Buletinul de identitate (ID)</strong>, Certificatul de naștere sau Carnetul de elev, împreună cu acest Permis de Acces (ID-ul din 6 cifre).
                      </>
                    )}
                  </span>
                </li>
              </ul>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
              <div className="flex flex-wrap items-stretch sm:items-center gap-3">
                <a
                  href={`/api/results/${registered.student_code}/ticket?pin=${encodeURIComponent(
                    registered.access_pin
                  )}`}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-sm transition-all"
                >
                  <Download className="w-4 h-4" />
                  {locale === 'RU'
                    ? '🎫 Скачать билет участника (PDF + QR)'
                    : locale === 'EN'
                    ? '🎫 Download Exam Pass (PDF + QR)'
                    : '🎫 Descarcă Permisul de Acces (PDF + QR)'}
                </a>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white font-bold text-sm shadow-sm transition-all"
                >
                  <Printer className="w-4 h-4" />
                  {t.register.printSlipBtn}
                </button>

                <Link
                  href={`/results?id=${registered.student_code}&pin=${registered.access_pin}`}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm shadow-sm transition-all"
                >
                  <FileSearch className="w-4 h-4" />
                  {t.register.checkResultsNowBtn}
                </Link>
              </div>

              <button
                type="button"
                onClick={resetForm}
                className="text-sm font-semibold text-slate-600 hover:text-slate-900 underline text-center sm:text-right py-2"
              >
                {t.register.registerAnotherBtn}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!isRegistrationOpen) {
    const closedTitle =
      locale === 'RU'
        ? 'Регистрация на олимпиаду завершена'
        : locale === 'EN'
        ? 'Registration for the Competition is Closed'
        : 'Înregistrarea la Concurs s-a Încheiat';

    const closedDesc =
      locale === 'RU'
        ? 'Приём новых заявок на участие в национальной математической олимпиаде LuminaMath Moldova завершён. Зарегистрированных учеников ждём на письменном этапе в выбранном филиале!'
        : locale === 'EN'
        ? 'Online registration for the LuminaMath Moldova National Mathematics Competition has ended. Registered students are expected at their selected branch on the written exam day!'
        : 'Perioada de înscriere online la concursul național de matematică LuminaMath Moldova s-a încheiat. Elevii deja înregistrați sunt așteptați la proba scrisă în filiala selectată!';

    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="bg-white rounded-3xl border-2 border-slate-200 shadow-xl overflow-hidden text-center">
          <div className="bg-gradient-to-r from-[#2C3987] via-[#233075] to-indigo-900 text-white p-8 sm:p-10">
            <div className="w-16 h-16 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center mx-auto mb-4">
              <Lock className="w-8 h-8 text-[#F8A71A]" />
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-300 mb-2">
              LuminaMath Moldova • {settings.edition}
            </div>
            <h1 className="text-2xl sm:text-4xl font-black">{closedTitle}</h1>
          </div>

          <div className="p-6 sm:p-10 space-y-6">
            <p className="text-slate-600 text-base sm:text-lg leading-relaxed max-w-2xl mx-auto">
              {closedDesc}
            </p>

            <div className="inline-flex flex-col sm:flex-row items-center gap-3 px-6 py-4 rounded-2xl bg-indigo-50 border border-indigo-200 text-[#2C3987]">
              <Calendar className="w-5 h-5 text-[#F59122] shrink-0" />
              <div className="text-sm font-bold">
                <span className="text-slate-500 mr-1.5">{t.register.examDateLabel}:</span>
                <span className="font-black text-[#2C3987]">{examDateForLocale}</span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-2">
              <Link
                href="/results"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-4 rounded-2xl bg-gradient-to-r from-[#F59122] to-[#ED5526] hover:from-[#e48113] hover:to-[#d94618] text-white font-extrabold text-sm shadow-lg shadow-orange-500/20 transition-all"
              >
                <FileSearch className="w-4 h-4" />
                <span>{t.register.checkResultsNowBtn}</span>
              </Link>

              <Link
                href="/"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-4 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-sm transition-all"
              >
                <span>{t.nav.home}</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-lg overflow-hidden">
        {/* Form Header */}
        <div className="bg-gradient-to-r from-[#2C3987] via-[#233075] to-indigo-800 text-white p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300 mb-1">
              <UserPlus className="w-4 h-4 text-[#F59122]" />
              LuminaMath Moldova • {settings.edition} • Clasele III – VIII
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold">
              {t.register.title}
            </h1>
            <p className="text-indigo-100 text-sm mt-1">
              {t.register.subtitle}
            </p>
          </div>

          <div className="bg-white/10 border border-white/20 rounded-2xl px-4 py-2.5 text-center shrink-0">
            <div className="text-[10px] uppercase tracking-wider text-amber-300 font-bold flex items-center justify-center gap-1">
              <Calendar className="w-3 h-3" />
              {t.register.examDateLabel}
            </div>
            <div className="text-xs sm:text-sm font-extrabold text-white mt-0.5">
              {examDateForLocale}
            </div>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-6">
          {alreadyRegistered && (
            <div className="p-5 sm:p-6 rounded-2xl bg-indigo-50/90 border-2 border-indigo-300 text-slate-900 space-y-3">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-6 h-6 text-indigo-700 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h3 className="text-base sm:text-lg font-extrabold text-indigo-950">
                    {locale === 'RU'
                      ? 'Этот ученик уже зарегистрирован на олимпиаду!'
                      : locale === 'EN'
                      ? 'This student is already registered for the competition!'
                      : 'Acest elev este deja înregistrat la concurs!'}
                  </h3>
                  <p className="text-sm font-bold text-slate-800">
                    {alreadyRegistered.first_name} {alreadyRegistered.last_name} •{' '}
                    <span className="font-mono px-2 py-0.5 rounded bg-indigo-700 text-white">
                      ID: {alreadyRegistered.student_code}
                    </span>{' '}
                    • {t.register.gradeLabel} {alreadyRegistered.grade} (
                    {alreadyRegistered.exam_language}) •{' '}
                    {locale === 'RU'
                      ? alreadyRegistered.branch_name_ru || alreadyRegistered.branch_name_ro
                      : locale === 'EN'
                      ? alreadyRegistered.branch_name_en || alreadyRegistered.branch_name_ro
                      : alreadyRegistered.branch_name_ro}
                  </p>
                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed pt-1">
                    {locale === 'RU'
                      ? `Повторная регистрация не требуется — первичные данные сохранены. Пропуск и PIN-код отправлены на email, указанный при первой регистрации. Для восстановления PIN по тому же email перейдите в раздел «Результаты», а для изменения данных напишите на ${settings.contact_email}.`
                      : locale === 'EN'
                      ? `No duplicate registration is needed — the original registration is preserved. The Exam Pass and PIN were sent to the email used during initial registration. You can resend the PIN via the Results page, or contact ${settings.contact_email} if updates are needed.`
                      : `Nu este necesară o nouă înscriere — datele inițiale sunt păstrate în siguranță. Permisul de acces și codul PIN au fost trimise pe adresa de email de la prima înregistrare. Puteți recupera PIN-ul în secțiunea „Rezultate” sau scrie la ${settings.contact_email} pentru modificări.`}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs sm:text-sm font-bold transition-all"
                >
                  {t.register.registerAnotherBtn}
                </button>
                <Link
                  href="/results"
                  className="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 border border-indigo-200 text-indigo-900 text-xs sm:text-sm font-bold transition-all"
                >
                  {t.register.checkResultsNowBtn}
                </Link>
              </div>
            </div>
          )}

          {error && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-semibold">
              {error}
            </div>
          )}

          {/* Row 1: First Name & Last Name */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-6">
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1.5">
                {t.register.firstName} <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type="text"
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder={t.register.firstNamePlaceholder}
                  className="w-full pl-10 pr-4 py-3 sm:py-2.5 rounded-xl border border-slate-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-500/20 outline-none text-base sm:text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1.5">
                {t.register.lastName} <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type="text"
                  required
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder={t.register.lastNamePlaceholder}
                  className="w-full pl-10 pr-4 py-3 sm:py-2.5 rounded-xl border border-slate-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-500/20 outline-none text-base sm:text-sm"
                />
              </div>
            </div>
          </div>

          {/* Row 2: Branch (Filiala) & Grade (Clasa) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-6 p-4 rounded-2xl bg-indigo-50/60 border border-indigo-200">
            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1.5">
                <Building2 className="w-4 h-4 inline mr-1 text-indigo-700" />
                {t.register.branch} <span className="text-rose-500">*</span>
              </label>
              <select
                required
                value={branchId || ''}
                onChange={(e) => setBranchId(Number(e.target.value))}
                className="w-full px-3.5 py-3 sm:py-2.5 rounded-xl border border-slate-300 bg-white focus:border-indigo-600 focus:ring-2 focus:ring-indigo-500/20 outline-none text-base sm:text-sm font-semibold"
              >
                <option value="" disabled>
                  {locale === 'RU'
                    ? '— Выберите филиал проведения экзамена —'
                    : locale === 'EN'
                    ? '— Select exam branch —'
                    : '— Selectați filiala unde susțineți examenul —'}
                </option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {getBranchName(b)} — {b.address}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1.5">
                <GraduationCap className="w-4 h-4 inline mr-1 text-indigo-700" />
                {t.register.grade} <span className="text-rose-500">*</span>
              </label>
              <select
                required
                value={grade}
                onChange={(e) => setGrade(Number(e.target.value))}
                className="w-full px-3.5 py-3 sm:py-2.5 rounded-xl border border-slate-300 bg-white focus:border-indigo-600 focus:ring-2 focus:ring-indigo-500/20 outline-none text-base sm:text-sm font-semibold"
              >
                {availableGrades.map((g) => (
                  <option key={g} value={g}>
                    {t.register.gradeLabel} {g}
                  </option>
                ))}
              </select>
              {selectedSchoolOption?.maxGrade && (
                <p className="mt-1.5 text-xs font-semibold text-amber-800">
                  {t.register.kindergartenGradeHint}
                </p>
              )}
            </div>
          </div>

          {/* Row 3: School Selection (7 Orizont Branches + Other School) & Math Teacher */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-6">
            <div className="space-y-2.5">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1.5">
                  <School className="w-4 h-4 inline mr-1 text-indigo-700" />
                  {t.register.school} <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={schoolCode || ''}
                  onChange={(e) => handleSchoolCodeChange(Number(e.target.value))}
                  className="w-full px-3.5 py-3 sm:py-2.5 rounded-xl border border-slate-300 bg-white focus:border-indigo-600 focus:ring-2 focus:ring-indigo-500/20 outline-none text-base sm:text-sm font-semibold"
                >
                  <option value="" disabled>
                    {locale === 'RU'
                      ? '— Выберите школу ученика —'
                      : locale === 'EN'
                      ? "— Select student's school —"
                      : '— Selectați școala unde învață elevul —'}
                  </option>
                  {SCHOOL_OPTIONS.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {getSchoolOptionLabel(opt)}
                    </option>
                  ))}
                </select>
              </div>

              {selectedSchoolOption?.isOther && (
                <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-300 space-y-1.5">
                  <label className="block text-xs font-extrabold text-amber-950">
                    {t.register.otherSchoolLabel} <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <School className="w-4 h-4 text-amber-600 absolute left-3.5 top-3" />
                    <input
                      type="text"
                      required
                      value={customSchool}
                      onChange={(e) => setCustomSchool(e.target.value)}
                      placeholder={t.register.otherSchoolPlaceholder}
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-amber-300 bg-white focus:border-indigo-600 focus:ring-2 focus:ring-indigo-500/20 outline-none text-base sm:text-sm"
                    />
                  </div>
                </div>
              )}
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1.5">
                {t.register.teacherName} <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <UserCheck className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type="text"
                  required
                  value={teacherName}
                  onChange={(e) => setTeacherName(e.target.value)}
                  placeholder={t.register.teacherPlaceholder}
                  className="w-full pl-10 pr-4 py-3 sm:py-2.5 rounded-xl border border-slate-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-500/20 outline-none text-base sm:text-sm"
                />
              </div>
            </div>
          </div>

          {/* Row 4: Exam Language */}
          <div>
            <label className="block text-sm font-bold text-slate-700 mb-2">
              {t.register.examLanguage} <span className="text-rose-500">*</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
              {[
                { code: 'RO', label: '🇲🇩 Română (RO)' },
                { code: 'RU', label: '🇷🇺 Русский (RU)' },
                { code: 'EN', label: '🇬🇧 English (EN)' },
              ].map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => setExamLanguage(lang.code as 'RO' | 'RU' | 'EN')}
                  className={`py-3 px-4 rounded-xl border-2 text-sm font-bold transition-all ${
                    examLanguage === lang.code
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-900 shadow-sm'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                  }`}
                >
                  {lang.label}
                </button>
              ))}
            </div>
          </div>

          {/* Row 5: Email & Phone */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-6">
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1.5">
                {t.register.email} <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t.register.emailPlaceholder}
                  className="w-full pl-10 pr-4 py-3 sm:py-2.5 rounded-xl border border-slate-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-500/20 outline-none text-base sm:text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1.5">
                {t.register.phone} <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={t.register.phonePlaceholder}
                  className="w-full pl-10 pr-4 py-3 sm:py-2.5 rounded-xl border border-slate-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-500/20 outline-none text-base sm:text-sm"
                />
              </div>
            </div>
          </div>

          {/* Official Terms & Personal Data Protection Consent */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                required
                defaultChecked
                className="mt-1 w-4 h-4 rounded border-slate-300 text-[#2C3987] focus:ring-[#2C3987]"
              />
              <span className="text-xs text-slate-600 leading-relaxed">
                {locale === 'RU'
                  ? 'Подтверждаю, что ознакомился(ась) с правилами проведения олимпиады LuminaMath Moldova (IPLT «Orizont»), участием на бесплатной основе и даю согласие на обработку персональных данных для организации экзамена и публикации результатов.'
                  : locale === 'EN'
                  ? 'I confirm that I have read and understood the rules of the LuminaMath Moldova competition (IPLT "Orizont"), free participation, and consent to the processing of personal data for organizing the competition and publishing results.'
                  : 'Confirm că am citit și am înțeles regulamentul concursului LuminaMath Moldova (IPLT „Orizont”), participarea gratuită și îmi exprim acordul pentru prelucrarea datelor cu caracter personal în scopul organizării concursului și afișării rezultatelor.'}
              </span>
            </label>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-4 px-6 rounded-xl bg-gradient-to-r from-[#F59122] to-[#ED5526] hover:from-[#e48113] hover:to-[#d94618] disabled:opacity-60 text-white font-extrabold text-base shadow-lg shadow-orange-500/20 transition-all flex items-center justify-center gap-2"
            >
              <UserPlus className="w-5 h-5" />
              {submitting ? t.register.submitting : t.register.submitBtn}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
