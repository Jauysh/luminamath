'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { GRADES, SCHOOL_OPTIONS, SchoolOption } from '@/lib/i18n';
import { useLanguage, SiteSettingsClient } from '@/context/LanguageContext';
import {
  Award,
  BarChart3,
  Building2,
  Calendar,
  CheckCircle2,
  Download,
  Edit3,
  ExternalLink,
  FileArchive,
  FileCheck2,
  FileUp,
  Lock,
  LogOut,
  Mail,
  PlusCircle,
  Printer,
  RefreshCw,
  Save,
  School,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';

interface AdminBranch {
  id: number;
  code: number;
  name_ro: string;
  name_ru: string;
  name_en: string;
  city: string;
  address: string;
  is_active: boolean;
}

interface AdminEmailItem {
  id: number;
  email: string;
  name: string;
  role: string;
  created_at: string;
}

interface AdminStudent {
  id: string;
  student_code: string;
  access_pin?: string;
  first_name: string;
  last_name: string;
  grade: number;
  school: string;
  school_code?: number;
  teacher_name: string;
  exam_language: string;
  branch_code: number;
  branch_name_ro?: string;
  branch_name_ru?: string;
  branch_name_en?: string;
  email: string;
  phone: string;
  email_sent?: boolean;
  has_result_pdf: boolean;
  score?: number | null;
  portal_synced_at?: string | null;
  portal_synced_tier?: string | null;
  admissions_gdpr_consent?: boolean;
  admissions_gdpr_consent_at?: string | null;
  result_uploaded_at: string | null;
  result_email_sent?: boolean;
  result_email_sent_at?: string | null;
  created_at: string;
}

interface UploadReport {
  totalExtractedCount?: number;
  matchedCount: number;
  unmatchedCount: number;
  matchedIds: string[];
  unmatchedFiles: string[];
}

interface BulkEmailReport {
  totalTargeted: number;
  sentCount: number;
  failedCount: number;
  sentCodes: string[];
  errors: string[];
}

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential: string }) => void;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              theme?: string;
              size?: string;
              width?: number;
              text?: string;
              shape?: string;
            }
          ) => void;
        };
      };
    };
  }
}

export default function AdminPage() {
  const { locale, t, settings, isRegistrationOpen, refreshSettings } = useLanguage();

  const [checkingSession, setCheckingSession] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [currentAdmin, setCurrentAdmin] = useState<{
    email: string;
    name?: string;
    role?: string;
    picture?: string;
  } | null>(null);
  const [googleClientId, setGoogleClientId] = useState(
    '592645627631-jvrb0v4vq581avfjf1o53a5rkhfvjapm.apps.googleusercontent.com'
  );

  const isSuperAdmin =
    currentAdmin?.role === 'Super Admin' ||
    ['luminamath@orizont.md', 'azamatjauysh@orizont.md', 'a.jauysh@gmail.com'].includes(
      currentAdmin?.email?.toLowerCase() || ''
    );

  // Google OAuth 2.0 Sign-In state (Zero-Password Authentication)
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const googleBtnRef = useRef<HTMLDivElement | null>(null);

  const [activeTab, setActiveTab] = useState<
    'stats' | 'overview' | 'calendar' | 'branches' | 'admins'
  >('stats');

  const [students, setStudents] = useState<AdminStudent[]>([]);
  const [allStudents, setAllStudents] = useState<AdminStudent[]>([]);
  const [branches, setBranches] = useState<AdminBranch[]>([]);
  const [adminEmails, setAdminEmails] = useState<AdminEmailItem[]>([]);
  const [stats, setStats] = useState({ totalStudents: 0, withPdf: 0, withoutPdf: 0 });
  const [loading, setLoading] = useState(false);

  // Statistics Tab Filter
  const [statsBranchFilter, setStatsBranchFilter] = useState<string>('ALL');

  // Filters
  const [filterBranch, setFilterBranch] = useState('');
  const [filterSchool, setFilterSchool] = useState('');
  const [filterGrade, setFilterGrade] = useState('');
  const [filterLang, setFilterLang] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Edit Student Modal State
  const [editingStudent, setEditingStudent] = useState<AdminStudent | null>(null);
  const [editFirstName, setEditFirstName] = useState('');
  const [editLastName, setEditLastName] = useState('');
  const [editGrade, setEditGrade] = useState<number>(3);
  const [editSchoolCode, setEditSchoolCode] = useState<number>(8);
  const [editCustomSchool, setEditCustomSchool] = useState('');
  const [editTeacherName, setEditTeacherName] = useState('');
  const [editExamLanguage, setEditExamLanguage] = useState<'RO' | 'RU' | 'EN'>('RO');
  const [editBranchCode, setEditBranchCode] = useState<number>(1);
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editScore, setEditScore] = useState<string>('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Bulk PDF / ZIP upload state
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [splittingZip, setSplittingZip] = useState(false);
  const [uploadReport, setUploadReport] = useState<UploadReport | null>(null);

  // Branch form state
  const [bCode, setBCode] = useState(3);
  const [bNameRo, setBNameRo] = useState('');
  const [bNameRu, setBNameRu] = useState('');
  const [bNameEn, setBNameEn] = useState('');
  const [bAddress, setBAddress] = useState('');
  const [savingBranch, setSavingBranch] = useState(false);

  // New Admin Email form state
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminRole, setNewAdminRole] = useState('Admin');
  const [savingAdminEmail, setSavingAdminEmail] = useState(false);

  // SMTP / Email Configuration state
  const [smtpHost, setSmtpHost] = useState('smtp.gmail.com');
  const [smtpPort, setSmtpPort] = useState(465);
  const [smtpUser, setSmtpUser] = useState('luminamath@orizont.md');
  const [smtpPass, setSmtpPass] = useState('');
  const [smtpFrom, setSmtpFrom] = useState('LuminaMath Moldova <luminamath@orizont.md>');
  const [smtpHasPassword, setSmtpHasPassword] = useState(false);
  const [testEmailRecipient, setTestEmailRecipient] = useState('a.jauysh@gmail.com');
  const [savingSmtp, setSavingSmtp] = useState(false);
  const [smtpFeedback, setSmtpFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Post-Olympiad Ecosystem Export state (Orizont Hall of Fame + Admissions GDPR)
  const [syncingPortal, setSyncingPortal] = useState(false);
  const [portalSyncReport, setPortalSyncReport] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const handleSyncOrizontPortal = async () => {
    setSyncingPortal(true);
    setPortalSyncReport(null);
    try {
      const res = await fetch('/api/admin/export/orizont-portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        setPortalSyncReport({ type: 'err', text: data.error || 'Sync failed' });
      } else {
        const msg =
          locale === 'RU'
            ? `Отправлено в Зал Славы (PENDING): ${data.sentCount} • Уже синхронизировано: ${data.skippedAlreadySynced} • Ошибок: ${data.failedCount}`
            : locale === 'EN'
            ? `Sent to Hall of Fame (PENDING): ${data.sentCount} • Already synced: ${data.skippedAlreadySynced} • Failed: ${data.failedCount}`
            : `Trimis în Hall of Fame (PENDING): ${data.sentCount} • Deja sincronizați: ${data.skippedAlreadySynced} • Erori: ${data.failedCount}`;
        setPortalSyncReport({
          type: data.failedCount > 0 ? 'err' : 'ok',
          text: data.errors?.length ? `${msg} (${data.errors.slice(0, 3).join('; ')})` : msg,
        });
        fetchAdminData();
      }
    } catch (err) {
      setPortalSyncReport({ type: 'err', text: (err as Error).message });
    } finally {
      setSyncingPortal(false);
    }
  };

  // Sending student emails state
  const [sendingStudentEmail, setSendingStudentEmail] = useState<string | null>(null);
  const [sendingBulkEmails, setSendingBulkEmails] = useState(false);
  const [bulkEmailProgressText, setBulkEmailProgressText] = useState<string | null>(null);
  const [uploadProgressText, setUploadProgressText] = useState<string | null>(null);
  const [bulkEmailReport, setBulkEmailReport] = useState<BulkEmailReport | null>(null);
  const [deletingStudentCode, setDeletingStudentCode] = useState<string | null>(null);
  const [clearingAllStudents, setClearingAllStudents] = useState(false);

  // Bulk Class CSV / Excel Import state
  const [showCsvImport, setShowCsvImport] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [importingCsv, setImportingCsv] = useState(false);
  const [csvImportReport, setCsvImportReport] = useState<{
    importedCount: number;
    errors: string[];
  } | null>(null);

  const handleDownloadCsvTemplate = () => {
    const bom = '\uFEFF';
    const sample = [
      'FirstName,LastName,Grade,SchoolCode,SchoolName,TeacherName,Language,BranchCode,Email,Phone',
      'Ion,Popescu,5,2,IPLT Orizont Durlesti,Maria Ionescu,RO,3,parent@gmail.com,+373 69 123 456',
      'Anna,Smirnova,6,8,Liceul Mihai Eminescu,Elena Rusu,RU,2,anna@gmail.com,+373 79 222 333',
    ].join('\r\n');
    const blob = new Blob([bom + sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'LuminaMath_Class_Import_Template.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleCsvFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
  };

  const handleBulkCsvImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!csvText.trim()) return;
    setImportingCsv(true);
    setCsvImportReport(null);

    try {
      const lines = csvText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0);

      const parsedRows = [];
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        // Skip header row
        if (
          i === 0 &&
          (line.toLowerCase().includes('firstname') ||
            line.toLowerCase().includes('prenume') ||
            line.toLowerCase().includes('grade'))
        ) {
          continue;
        }
        const sep = line.includes('\t') ? '\t' : line.includes(';') ? ';' : ',';
        const cols = line
          .split(sep)
          .map((c) => c.trim().replace(/^"|"$/g, ''));
        if (cols.length < 3) continue;

        parsedRows.push({
          firstName: cols[0] || '',
          lastName: cols[1] || '',
          grade: Number(cols[2]) || 5,
          schoolCode: Number(cols[3]) || 8,
          school: cols[4] || '',
          teacherName: cols[5] || '-',
          examLanguage: cols[6] || 'RO',
          branchCode: Number(cols[7]) || 3,
          email: cols[8] || 'luminamath@orizont.md',
          phone: cols[9] || '-',
        });
      }

      const res = await fetch('/api/admin/students', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows: parsedRows }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Import error');
      } else {
        setCsvImportReport({
          importedCount: data.importedCount || 0,
          errors: data.errors || [],
        });
        setCsvText('');
        fetchAdminData();
      }
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setImportingCsv(false);
    }
  };

  const handlePrintAttendanceSheet = () => {
    const win = window.open('', '_blank');
    if (!win) return;
    const esc = (v: unknown) =>
      String(v ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const sorted = [...students].sort((a, b) =>
      a.student_code.localeCompare(b.student_code)
    );
    const branchTitle = esc(
      filterBranch
        ? branches.find((b) => String(b.code) === filterBranch)?.name_ro ||
            `Filiala #${filterBranch}`
        : 'Toate Filialele / Все филиалы'
    );
    const gradeTitle = esc(filterGrade ? `Clasa ${filterGrade}` : 'Clasele III – VIII');

    const rowsHtml = sorted
      .map(
        (s, idx) => `
      <tr>
        <td style="text-align:center;font-weight:bold;">${idx + 1}</td>
        <td style="font-family:monospace;font-size:14px;font-weight:900;text-align:center;">${esc(
          s.student_code
        )}</td>
        <td style="font-weight:bold;">${esc(s.last_name)} ${esc(s.first_name)}</td>
        <td style="text-align:center;font-weight:bold;">${esc(s.grade)}</td>
        <td style="text-align:center;font-weight:bold;">${esc(s.exam_language)}</td>
        <td style="font-size:11px;">[${esc(
          String(s.school_code || 8).padStart(2, '0')
        )}] ${esc(s.school)}</td>
        <td style="width:120px;"></td>
      </tr>`
      )
      .join('');

    win.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>LuminaMath Moldova — Listă de Prezență (${branchTitle} • ${gradeTitle})</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 24px; color: #0f172a; }
    h1 { margin: 0 0 4px 0; font-size: 18px; color: #2C3987; }
    p { margin: 0 0 14px 0; font-size: 12px; color: #475569; font-weight: bold; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border: 1px solid #94a3b8; padding: 7px 8px; }
    th { background: #f1f5f9; text-transform: uppercase; font-size: 10px; }
    @media print { button { display: none; } }
  </style>
</head>
<body>
  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
    <div>
      <h1>LUMINAMATH MOLDOVA — LISTĂ DE PREZENȚĂ LA EXAMEN / ВЕДОМОСТЬ ЯВКИ</h1>
      <p>Centrul: ${branchTitle} &nbsp;|&nbsp; ${gradeTitle} &nbsp;|&nbsp; Total elevi: ${sorted.length}</p>
    </div>
    <button onclick="window.print()" style="padding:8px 16px;background:#2C3987;color:#fff;border:0;border-radius:8px;font-weight:bold;cursor:pointer;">🖨️ Print / Tipărește</button>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:34px;">#</th>
        <th style="width:85px;">ID (6 cifre)</th>
        <th>Nume, Prenume / ФИО</th>
        <th style="width:45px;">Clasa</th>
        <th style="width:48px;">Limba</th>
        <th>Școala / Школа</th>
        <th style="width:125px;">Semnătura / Подпись</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
</body>
</html>`);
    win.document.close();
  };

  // Calendar & Site Settings form state
  const [calForm, setCalForm] = useState<SiteSettingsClient & { google_client_id?: string }>(
    settings
  );
  const [savingCal, setSavingCal] = useState(false);
  const [calSavedMsg, setCalSavedMsg] = useState(false);

  useEffect(() => {
    setCalForm(settings);
  }, [settings]);

  // Check active HttpOnly cookie session on mount
  useEffect(() => {
    fetch('/api/admin/auth')
      .then((r) => r.json())
      .then((data) => {
        if (data.googleClientId) {
          setGoogleClientId(data.googleClientId);
        }
        if (data.authenticated && data.admin) {
          setAuthenticated(true);
          setCurrentAdmin(data.admin);
        }
      })
      .catch(() => {})
      .finally(() => setCheckingSession(false));
  }, []);

  // Initialize official Google Sign-In button if googleClientId is configured
  useEffect(() => {
    if (checkingSession || authenticated || !googleClientId) return;

    const handleGoogleCredential = async (response: { credential: string }) => {
      setSigningIn(true);
      setAuthError(null);
      try {
        const res = await fetch('/api/admin/auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken: response.credential }),
        });
        const data = await res.json();
        if (!res.ok) {
          setAuthError(data.error || t.admin.invalidPassword);
        } else {
          setAuthenticated(true);
          setCurrentAdmin(data.admin);
        }
      } catch (err) {
        setAuthError((err as Error).message);
      } finally {
        setSigningIn(false);
      }
    };

    const scriptId = 'google-gsi-client-script';
    let script = document.getElementById(scriptId) as HTMLScriptElement | null;

    const initGsi = () => {
      if (window.google?.accounts?.id && googleBtnRef.current) {
        googleBtnRef.current.innerHTML = '';
        window.google.accounts.id.initialize({
          client_id: googleClientId,
          callback: handleGoogleCredential,
        });
        window.google.accounts.id.renderButton(googleBtnRef.current, {
          theme: 'outline',
          size: 'large',
          width: 340,
          text: 'signin_with',
          shape: 'pill',
        });
      }
    };

    if (!script) {
      script = document.createElement('script');
      script.id = scriptId;
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = initGsi;
      document.head.appendChild(script);
    } else if (window.google?.accounts?.id) {
      initGsi();
    } else {
      script.addEventListener('load', initGsi);
      return () => script?.removeEventListener('load', initGsi);
    }
  }, [checkingSession, authenticated, googleClientId, t.admin.invalidPassword]);

  const getBranchName = (b: { name_ro?: string; name_ru?: string; name_en?: string }) => {
    if (locale === 'RU') return b.name_ru || b.name_ro;
    if (locale === 'EN') return b.name_en || b.name_ro;
    return b.name_ro;
  };

  const getSchoolOptionLabel = (opt: SchoolOption) => {
    const label =
      locale === 'RU' ? opt.name_ru : locale === 'EN' ? opt.name_en : opt.name_ro;
    return `${opt.codeStr} — ${label}`;
  };

  const fetchAdminData = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filterBranch) params.set('branchCode', filterBranch);
      if (filterSchool) params.set('schoolCode', filterSchool);
      if (filterGrade) params.set('grade', filterGrade);
      if (filterLang) params.set('language', filterLang);
      if (searchQuery) params.set('search', searchQuery);

      const studentsRes = await fetch(`/api/admin/students?${params.toString()}`, {
        cache: 'no-store',
      });

      if (studentsRes.status === 401) {
        setAuthenticated(false);
        setCurrentAdmin(null);
        return;
      }

      const data = await studentsRes.json();
      setStudents(data.students || []);
      setAllStudents(data.allStudents || data.students || []);
      setBranches(data.branches || []);
      setStats(data.stats || { totalStudents: 0, withPdf: 0, withoutPdf: 0 });

      if (isSuperAdmin) {
        const [adminsRes, emailCfgRes] = await Promise.all([
          fetch('/api/admin/admins'),
          fetch('/api/admin/email'),
        ]);

        if (adminsRes.ok) {
          const adminsData = await adminsRes.json();
          setAdminEmails(adminsData.admins || []);
        }

        if (emailCfgRes.ok) {
          const emailData = await emailCfgRes.json();
          if (emailData.config) {
            setSmtpHost(emailData.config.smtp_host || 'smtp.gmail.com');
            setSmtpPort(Number(emailData.config.smtp_port || 465));
            setSmtpUser(emailData.config.smtp_user || 'azamatjauysh@orizont.md');
            setSmtpFrom(
              emailData.config.smtp_from || 'LuminaMath Moldova <azamatjauysh@orizont.md>'
            );
            setSmtpHasPassword(Boolean(emailData.config.has_password));
          }
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authenticated) {
      fetchAdminData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authenticated, filterBranch, filterSchool, filterGrade, filterLang, isSuperAdmin]);

  useEffect(() => {
    if (!authenticated) return;
    const tId = setTimeout(() => {
      fetchAdminData();
    }, 250);
    return () => clearTimeout(tId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery]);

  const hasOverviewFilters = Boolean(
    filterBranch || filterSchool || filterGrade || filterLang || searchQuery.trim()
  );

  const clearOverviewFilters = () => {
    setFilterBranch('');
    setFilterSchool('');
    setFilterGrade('');
    setFilterLang('');
    setSearchQuery('');
  };

  const buildExportUrl = (fmt: 'xlsx' | 'csv') => {
    const p = new URLSearchParams({ format: fmt });
    if (activeTab === 'stats') {
      if (statsBranchFilter !== 'ALL') {
        p.set('branchCode', statsBranchFilter);
      }
      return `/api/admin/students?${p.toString()}`;
    }
    if (activeTab === 'overview') {
      if (filterBranch) p.set('branchCode', filterBranch);
      if (filterSchool) p.set('schoolCode', filterSchool);
      if (filterGrade) p.set('grade', filterGrade);
      if (filterLang) p.set('language', filterLang);
      if (searchQuery.trim()) p.set('search', searchQuery.trim());
    }
    return `/api/admin/students?${p.toString()}`;
  };

  const activeExportCount =
    activeTab === 'stats'
      ? statsBranchFilter === 'ALL'
        ? allStudents.length
        : allStudents.filter((s) => String(s.branch_code) === statsBranchFilter).length
      : activeTab === 'overview'
      ? students.length
      : allStudents.length;

  const openEditModal = (s: AdminStudent) => {
    setEditingStudent(s);
    setEditFirstName(s.first_name);
    setEditLastName(s.last_name);
    setEditGrade(s.grade);
    const sCode = s.school_code && s.school_code >= 1 && s.school_code <= 8 ? s.school_code : 8;
    setEditSchoolCode(sCode);
    setEditCustomSchool(s.school || '');
    setEditTeacherName(s.teacher_name);
    setEditExamLanguage((['RO', 'RU', 'EN'].includes(s.exam_language) ? s.exam_language : 'RO') as 'RO' | 'RU' | 'EN');
    setEditBranchCode(s.branch_code || 1);
    setEditEmail(s.email || '');
    setEditPhone(s.phone || '');
    setEditScore(
      s.score !== null && s.score !== undefined ? String(s.score) : ''
    );
  };

  const handleSaveEditStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent) return;
    setSavingEdit(true);
    try {
      const selectedSchoolOpt =
        SCHOOL_OPTIONS.find((o) => o.code === editSchoolCode) || SCHOOL_OPTIONS[7];
      const finalSchoolName = selectedSchoolOpt.isOther
        ? editCustomSchool.trim() || editingStudent.school
        : selectedSchoolOpt.name_ro;

      const res = await fetch('/api/admin/students', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentCode: editingStudent.student_code,
          firstName: editFirstName,
          lastName: editLastName,
          grade: editGrade,
          schoolCode: editSchoolCode,
          school: finalSchoolName,
          teacherName: editTeacherName,
          examLanguage: editExamLanguage,
          branchCode: editBranchCode,
          email: editEmail,
          phone: editPhone,
          score: editScore,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Eroare la actualizarea datelor elevului');
      } else {
        setEditingStudent(null);
        fetchAdminData();
      }
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteStudent = async (studentCode: string, fullName: string) => {
    const confirmMsg =
      locale === 'RU'
        ? `Вы уверены, что хотите удалить ученика «${fullName}» (ID: ${studentCode}) из базы данных?`
        : locale === 'EN'
        ? `Are you sure you want to delete student "${fullName}" (ID: ${studentCode}) from the database?`
        : `Sigur doriți să ștergeți elevul „${fullName}” (ID: ${studentCode}) din baza de date?`;

    if (!window.confirm(confirmMsg)) return;

    setDeletingStudentCode(studentCode);
    try {
      const res = await fetch(
        `/api/admin/students?studentCode=${encodeURIComponent(studentCode)}`,
        { method: 'DELETE' }
      );
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Eroare la ștergerea elevului');
      } else {
        if (editingStudent?.student_code === studentCode) {
          setEditingStudent(null);
        }
        fetchAdminData();
      }
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setDeletingStudentCode(null);
    }
  };

  const handleDeleteAllStudents = async () => {
    const confirmMsg =
      locale === 'RU'
        ? `ВНИМАНИЕ! Вы уверены, что хотите ПОЛНОСТЬЮ ОЧИСТИТЬ базу учеников (${allStudents.length} чел.) и сбросить счетчики ID (001)? Это действие необратимо.`
        : locale === 'EN'
        ? `WARNING! Are you sure you want to DELETE ALL ${allStudents.length} registered students and reset ID counters back to 01? This action cannot be undone.`
        : `ATENȚIE! Sigur doriți să ȘTERGEȚI TOȚI cei ${allStudents.length} elevi înregistrați și să resetați contoarele ID la 01? Această acțiune este ireversibilă.`;

    if (!window.confirm(confirmMsg)) return;

    setClearingAllStudents(true);
    try {
      const res = await fetch('/api/admin/students?all=true', {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Eroare la curățarea bazei de date');
      } else {
        fetchAdminData();
      }
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setClearingAllStudents(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/admin/auth', { method: 'DELETE' });
    setAuthenticated(false);
    setCurrentAdmin(null);
  };

  const handleAddAdminEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAdminEmail.trim()) return;
    setSavingAdminEmail(true);
    try {
      const res = await fetch('/api/admin/admins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: newAdminEmail,
          name: newAdminName,
          role: newAdminRole,
        }),
      });
      const data = await res.json();
      if (res.ok && data.admins) {
        setAdminEmails(data.admins);
        setNewAdminEmail('');
        setNewAdminName('');
      } else {
        alert(data.error || 'Failed to add admin email');
      }
    } finally {
      setSavingAdminEmail(false);
    }
  };

  const handleRemoveAdminEmail = async (email: string) => {
    const res = await fetch(`/api/admin/admins?email=${encodeURIComponent(email)}`, {
      method: 'DELETE',
    });
    const data = await res.json();
    if (res.ok && data.admins) {
      setAdminEmails(data.admins);
    } else if (data.error) {
      alert(data.error);
    }
  };

  const handleSaveSmtpConfig = async (e: React.FormEvent, sendTest = false) => {
    e.preventDefault();
    setSavingSmtp(true);
    setSmtpFeedback(null);
    try {
      const res = await fetch('/api/admin/email', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          smtp_host: smtpHost,
          smtp_port: smtpPort,
          smtp_user: smtpUser,
          smtp_pass: smtpPass,
          smtp_from: smtpFrom,
          sendTestTo: sendTest ? testEmailRecipient : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSmtpFeedback({
          type: 'error',
          text: data.error || 'Eroare la salvarea configurării SMTP',
        });
      } else {
        setSmtpHasPassword(Boolean(data.config?.has_password));
        setSmtpPass('');
        setSmtpFeedback({
          type: 'success',
          text: sendTest
            ? `✅ Configurarea SMTP a fost salvată și email-ul de test a fost trimis către ${testEmailRecipient}!`
            : '✅ Configurarea SMTP a fost salvată cu succes!',
        });
      }
    } catch (err) {
      setSmtpFeedback({ type: 'error', text: (err as Error).message });
    } finally {
      setSavingSmtp(false);
    }
  };

  const handleSendSingleStudentEmail = async (
    studentCode: string,
    action: 'send_registration' | 'send_result'
  ) => {
    setSendingStudentEmail(`${studentCode}:${action}`);
    try {
      const res = await fetch('/api/admin/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, studentCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Eroare la trimiterea email-ului');
      } else {
        alert(data.message || 'Email trimis cu succes!');
        fetchAdminData();
      }
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setSendingStudentEmail(null);
    }
  };

  const handleSendBulkResultEmails = async (onlyUnsent: boolean) => {
    setSendingBulkEmails(true);
    setBulkEmailReport(null);
    setBulkEmailProgressText('0...');

    const accumulatedSentCodes: string[] = [];
    const accumulatedErrors: string[] = [];
    const attemptedSoFar: string[] = [];
    let totalSent = 0;
    let totalFailed = 0;
    let totalTargetedOverall = 0;

    try {
      while (true) {
        const res = await fetch('/api/admin/email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'send_bulk_results',
            onlyUnsent,
            limit: 25,
            excludeCodes: attemptedSoFar,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          alert(data.error || 'Eroare la expedierea în masă');
          break;
        }

        const batchAttempted: string[] = Array.isArray(data.attemptedCodes)
          ? data.attemptedCodes
          : [];
        attemptedSoFar.push(...batchAttempted);

        totalSent += Number(data.sentCount || 0);
        totalFailed += Number(data.failedCount || 0);
        if (Array.isArray(data.sentCodes)) {
          accumulatedSentCodes.push(...data.sentCodes);
        }
        if (Array.isArray(data.errors)) {
          accumulatedErrors.push(...data.errors);
        }

        const remaining = Number(data.remainingCount || 0);
        totalTargetedOverall = attemptedSoFar.length + remaining;

        setBulkEmailProgressText(
          `${attemptedSoFar.length} / ${totalTargetedOverall}`
        );
        setBulkEmailReport({
          totalTargeted: attemptedSoFar.length,
          sentCount: totalSent,
          failedCount: totalFailed,
          sentCodes: [...accumulatedSentCodes],
          errors: [...accumulatedErrors],
        });

        if (
          remaining <= 0 ||
          batchAttempted.length === 0 ||
          Boolean(data.fatalSmtpError)
        ) {
          break;
        }
      }
      fetchAdminData();
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setSendingBulkEmails(false);
      setBulkEmailProgressText(null);
    }
  };

  const handleUploadPdfs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedFiles.length === 0) return;
    setUploading(true);
    setUploadReport(null);
    setUploadProgressText(`0 / ${selectedFiles.length}`);

    // Split selectedFiles into safe batches (max 40 files or ~18 MB per request) so 700+ PDFs never hit Cloud Run's 32 MB body limit
    const MAX_FILES_PER_BATCH = 40;
    const MAX_BYTES_PER_BATCH = 18 * 1024 * 1024;
    const batches: File[][] = [];
    let currentBatch: File[] = [];
    let currentBytes = 0;

    for (const file of selectedFiles) {
      if (
        currentBatch.length > 0 &&
        (currentBatch.length >= MAX_FILES_PER_BATCH ||
          currentBytes + file.size > MAX_BYTES_PER_BATCH)
      ) {
        batches.push(currentBatch);
        currentBatch = [];
        currentBytes = 0;
      }
      currentBatch.push(file);
      currentBytes += file.size;
    }
    if (currentBatch.length > 0) {
      batches.push(currentBatch);
    }

    let totalExtractedCount = 0;
    let matchedCount = 0;
    let unmatchedCount = 0;
    const matchedIdsSet = new Set<string>();
    const unmatchedFilesList: string[] = [];
    let processedFiles = 0;

    try {
      for (const batch of batches) {
        const formData = new FormData();
        batch.forEach((file) => formData.append('files', file));

        const res = await fetch('/api/admin/upload-pdfs', {
          method: 'POST',
          body: formData,
        });

        const data = await res.json();
        if (!res.ok) {
          alert(data.error || 'Upload failed');
          break;
        }

        totalExtractedCount += Number(data.totalExtractedCount || 0);
        matchedCount += Number(data.matchedCount || 0);
        unmatchedCount += Number(data.unmatchedCount || 0);
        if (Array.isArray(data.matchedIds)) {
          data.matchedIds.forEach((id: string) => matchedIdsSet.add(id));
        }
        if (Array.isArray(data.unmatchedFiles)) {
          unmatchedFilesList.push(...data.unmatchedFiles);
        }

        processedFiles += batch.length;
        setUploadProgressText(`${processedFiles} / ${selectedFiles.length}`);
        setUploadReport({
          totalExtractedCount,
          matchedCount,
          unmatchedCount,
          matchedIds: Array.from(matchedIdsSet),
          unmatchedFiles: [...unmatchedFilesList],
        });
      }

      setSelectedFiles([]);
      fetchAdminData();
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setUploading(false);
      setUploadProgressText(null);
    }
  };

  const handleSplitAndDownloadZip = async () => {
    if (selectedFiles.length === 0) return;
    setSplittingZip(true);

    try {
      const formData = new FormData();
      selectedFiles.forEach((file) => formData.append('files', file));

      const res = await fetch('/api/admin/upload-pdfs?downloadZip=1', {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        alert(errData.error || 'Failed to split PDFs into ZIP');
        return;
      }

      const totalExtracted = Number(res.headers.get('X-Total-Extracted') || 0);
      const matchedCount = Number(res.headers.get('X-Matched-Count') || 0);
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'LuminaMath_Individual_Karne_PDFs.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);

      setUploadReport({
        totalExtractedCount: totalExtracted,
        matchedCount,
        unmatchedCount: Math.max(0, totalExtracted - matchedCount),
        matchedIds: [],
        unmatchedFiles: [],
      });
      fetchAdminData();
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setSplittingZip(false);
    }
  };

  const handleDemoGenerateAllPdfs = async () => {
    setUploading(true);
    setUploadReport(null);
    try {
      const res = await fetch('/api/admin/upload-pdfs?demoGenerate=1', {
        method: 'POST',
      });
      const data = await res.json();
      if (res.ok) {
        setUploadReport(data);
        fetchAdminData();
      }
    } finally {
      setUploading(false);
    }
  };

  const handleSaveBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bNameRo.trim()) return;
    setSavingBranch(true);
    try {
      const res = await fetch('/api/admin/branches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: bCode,
          name_ro: bNameRo,
          name_ru: bNameRu || bNameRo,
          name_en: bNameEn || bNameRo,
          city: 'Chișinău',
          address: bAddress,
          is_active: true,
        }),
      });
      if (res.ok) {
        setBNameRo('');
        setBNameRu('');
        setBNameEn('');
        setBAddress('');
        setBCode((c) => Math.min(9, c + 1));
        fetchAdminData();
      }
    } finally {
      setSavingBranch(false);
    }
  };

  const handleSaveCalendar = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCal(true);
    setCalSavedMsg(false);
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(calForm),
      });
      if (res.ok) {
        await refreshSettings();
        if (calForm.google_client_id !== undefined) {
          setGoogleClientId(calForm.google_client_id);
        }
        setCalSavedMsg(true);
        setTimeout(() => setCalSavedMsg(false), 5000);
      }
    } finally {
      setSavingCal(false);
    }
  };

  const handleQuickToggleRegistration = async () => {
    const nextOpen = !isRegistrationOpen;
    // If reopening when a past auto-deadline was set, clear the expired deadline so it reopens cleanly
    let nextDeadline = calForm.registration_deadline || '';
    if (nextOpen && nextDeadline) {
      const parsed = Date.parse(nextDeadline);
      if (!isNaN(parsed) && Date.now() > parsed) {
        nextDeadline = '';
      }
    }
    const updated = {
      ...calForm,
      registration_open: nextOpen,
      registration_deadline: nextDeadline,
    };
    setCalForm(updated);
    setSavingCal(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated),
      });
      if (res.ok) {
        await refreshSettings();
      }
    } finally {
      setSavingCal(false);
    }
  };

  if (checkingSession) {
    return (
      <div className="max-w-md mx-auto px-4 py-24 text-center text-slate-500 text-sm">
        {t.admin.checkingSession}
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="max-w-md mx-auto px-4 py-20">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xl p-8">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-700 flex items-center justify-center mx-auto mb-4">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-extrabold text-center text-slate-900">
            {t.admin.loginTitle}
          </h1>
          <p className="text-xs text-center text-slate-500 mt-1.5 mb-6 leading-relaxed">
            {t.admin.loginAllowedNotice}
          </p>

          {authError && (
            <div className="mb-5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold text-center">
              {authError}
            </div>
          )}

          {/* Official Google Sign-In Button (Zero-Password Authentication) */}
          <div className="py-4 flex flex-col items-center justify-center min-h-[72px]">
            <div ref={googleBtnRef} className="flex justify-center" />
            {signingIn && (
              <p className="text-xs font-bold text-indigo-600 mt-3 animate-pulse">
                {locale === 'RU'
                  ? 'Проверка Google-аккаунта...'
                  : locale === 'EN'
                  ? 'Verifying Google account...'
                  : 'Se verifică contul Google...'}
              </p>
            )}
          </div>

          <div className="mt-4 pt-4 border-t border-slate-100 text-center">
            <p className="text-[11px] text-slate-500 leading-relaxed">
              {locale === 'RU'
                ? '🔒 Вход возможен исключительно через официальный аккаунт Google (@orizont.md / авторизованный Gmail).'
                : locale === 'EN'
                ? '🔒 Sign-in is permitted exclusively via official Google account (@orizont.md / authorized Gmail).'
                : '🔒 Autentificarea este permisă exclusiv prin contul oficial Google (@orizont.md / Gmail autorizat).'}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Header & Top Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold mb-2">
            <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>
              {currentAdmin?.name} ({currentAdmin?.email})
            </span>
            <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-extrabold uppercase">
              {isSuperAdmin ? 'Super Admin' : 'Coordinator'}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            {t.admin.headerTitle}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {t.admin.headerSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isSuperAdmin && (
            <button
              type="button"
              disabled={savingCal}
              onClick={handleQuickToggleRegistration}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border-2 text-xs font-extrabold transition-all shadow-sm ${
                isRegistrationOpen
                  ? 'border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900'
                  : 'border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-900'
              }`}
            >
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  isRegistrationOpen ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'
                }`}
              />
              <span>
                {isRegistrationOpen
                  ? locale === 'RU'
                    ? 'Регистрация ОТКРЫТА (Нажмите, чтобы закрыть)'
                    : locale === 'EN'
                    ? 'Registration OPEN (Click to Close)'
                    : 'Înregistrare DESCHISĂ (Apasă pt. a Închide)'
                  : locale === 'RU'
                  ? 'Регистрация ЗАКРЫТА (Нажмите, чтобы открыть)'
                  : locale === 'EN'
                  ? 'Registration CLOSED (Click to Open)'
                  : 'Înregistrare ÎNCHISĂ (Apasă pt. a Deschide)'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => fetchAdminData()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            {t.admin.refreshBtn}
          </button>

          <a
            href={buildExportUrl('xlsx')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold shadow-sm transition-all"
          >
            <Download className="w-4 h-4" />
            <span>
              Excel (.xlsx) ({activeExportCount})
            </span>
          </a>

          <a
            href={buildExportUrl('csv')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-extrabold transition-all"
            title="CSV (UTF-8 for OMR Scanner)"
          >
            <Download className="w-3.5 h-3.5" />
            <span>OMR CSV ({activeExportCount})</span>
          </a>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-bold text-rose-700 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            {t.admin.logoutBtn}
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 bg-slate-200/70 p-1.5 rounded-2xl w-full sm:w-fit">
        <button
          type="button"
          onClick={() => setActiveTab('stats')}
          className={`flex-1 sm:flex-initial justify-center inline-flex items-center gap-2 px-3.5 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold transition-all ${
            activeTab === 'stats'
              ? 'bg-white text-indigo-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <BarChart3 className="w-4 h-4 shrink-0" />
          <span>
            {locale === 'RU'
              ? '📊 Статистика (Филиалы & Школы)'
              : locale === 'EN'
              ? '📊 Statistics (Branches & Schools)'
              : '📊 Statistici (Filiale & Școli)'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className={`flex-1 sm:flex-initial justify-center inline-flex items-center gap-2 px-3.5 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold transition-all ${
            activeTab === 'overview'
              ? 'bg-white text-indigo-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Users className="w-4 h-4 shrink-0" />
          <span>{t.admin.tabOverview} ({allStudents.length})</span>
        </button>

        {isSuperAdmin && (
          <>
            <button
              type="button"
              onClick={() => setActiveTab('calendar')}
              className={`flex-1 sm:flex-initial justify-center inline-flex items-center gap-2 px-3.5 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold transition-all ${
                activeTab === 'calendar'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Calendar className="w-4 h-4 shrink-0" />
              <span>{t.admin.tabCalendar}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('branches')}
              className={`flex-1 sm:flex-initial justify-center inline-flex items-center gap-2 px-3.5 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold transition-all ${
                activeTab === 'branches'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Building2 className="w-4 h-4 shrink-0" />
              <span>{t.admin.tabBranches}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('admins')}
              className={`flex-1 sm:flex-initial justify-center inline-flex items-center gap-2 px-3.5 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold transition-all ${
                activeTab === 'admins'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>
                {t.admin.tabAdmins} ({adminEmails.length})
              </span>
            </button>
          </>
        )}
      </div>

      {/* TAB 0: REGISTRATION STATISTICS MATRIX (BRANCHES × GRADES × LANGUAGES + SCHOOLS) */}
      {activeTab === 'stats' && (
        <div className="space-y-8">
          {/* 1. EXAM BRANCHES SUMMARY CARDS + SELECTOR */}
          <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
                  <BarChart3 className="w-6 h-6 text-indigo-600" />
                  {locale === 'RU'
                    ? '1. Экзаменационные Центры (Матрица: Класс × Язык для печати буклетов)'
                    : locale === 'EN'
                    ? '1. Exam Branches Matrix (Grade × Language for Booklet Printing)'
                    : '1. Centre de Examen (Matrice: Clasă × Limbă pentru tipărirea subiectelor)'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-1">
                  {locale === 'RU'
                    ? 'Выберите филиал проведения экзамена, чтобы увидеть точное количество учеников по каждому классу (3–8) и языку теста (RO / RU / EN).'
                    : locale === 'EN'
                    ? 'Select an exam branch to view the exact number of registered students per grade (3–8) and exam language (RO / RU / EN).'
                    : 'Selectați filiala de examen pentru a vedea numărul exact de elevi înscriși pe fiecare clasă (3–8) și limbă de examen (RO / RU / EN).'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={`/api/admin/students?format=xlsx${statsBranchFilter !== 'ALL' ? `&branchCode=${statsBranchFilter}` : ''}`}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-sm transition-all"
                >
                  <Download className="w-4 h-4" />
                  {statsBranchFilter === 'ALL'
                    ? locale === 'RU'
                      ? `Скачать Excel (Все филиалы: ${allStudents.length})`
                      : locale === 'EN'
                      ? `Export Excel (All Branches: ${allStudents.length})`
                      : `Descarcă Excel (Toate Filialele: ${allStudents.length})`
                    : locale === 'RU'
                    ? `Скачать Excel (Филиал #${statsBranchFilter})`
                    : locale === 'EN'
                    ? `Export Excel (Branch #${statsBranchFilter})`
                    : `Descarcă Excel (Filiala #${statsBranchFilter})`}
                </a>
                <a
                  href={`/api/admin/students?format=csv${statsBranchFilter !== 'ALL' ? `&branchCode=${statsBranchFilter}` : ''}`}
                  className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-extrabold transition-all"
                >
                  <Download className="w-3.5 h-3.5" />
                  CSV
                </a>
              </div>
            </div>

            {/* Branch Selector Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
              {/* ALL BRANCHES CARD */}
              {(() => {
                const totalAll = allStudents.length;
                const roAll = allStudents.filter((s) => s.exam_language === 'RO').length;
                const ruAll = allStudents.filter((s) => s.exam_language === 'RU').length;
                const enAll = allStudents.filter((s) => s.exam_language === 'EN').length;
                const isSelected = statsBranchFilter === 'ALL';
                return (
                  <button
                    type="button"
                    onClick={() => setStatsBranchFilter('ALL')}
                    className={`text-left p-4 rounded-2xl border-2 transition-all ${
                      isSelected
                        ? 'border-indigo-600 bg-indigo-50/70 shadow-sm'
                        : 'border-slate-200 bg-slate-50/60 hover:border-indigo-300 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[11px] font-black uppercase tracking-wider text-indigo-700">
                        {locale === 'RU' ? 'ВСЕ ФИЛИАЛЫ' : locale === 'EN' ? 'ALL BRANCHES' : 'TOATE FILIALELE'}
                      </span>
                      <span className="text-2xl font-black text-slate-900">{totalAll}</span>
                    </div>
                    <div className="text-xs font-bold text-slate-700 truncate mb-2.5">
                      LuminaMath Moldova (1–4)
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] font-extrabold">
                      <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800">RO: {roAll}</span>
                      <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800">RU: {ruAll}</span>
                      <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800">EN: {enAll}</span>
                    </div>
                  </button>
                );
              })()}

              {branches.map((b) => {
                const bStudents = allStudents.filter((s) => String(s.branch_code) === String(b.code));
                const roCount = bStudents.filter((s) => s.exam_language === 'RO').length;
                const ruCount = bStudents.filter((s) => s.exam_language === 'RU').length;
                const enCount = bStudents.filter((s) => s.exam_language === 'EN').length;
                const isSelected = statsBranchFilter === String(b.code);

                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setStatsBranchFilter(String(b.code))}
                    className={`text-left p-4 rounded-2xl border-2 transition-all ${
                      isSelected
                        ? 'border-indigo-600 bg-indigo-50/70 shadow-sm'
                        : 'border-slate-200 bg-white hover:border-indigo-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[11px] font-black uppercase px-2 py-0.5 rounded bg-slate-900 text-white">
                        #{b.code}
                      </span>
                      <span className="text-2xl font-black text-indigo-700">{bStudents.length}</span>
                    </div>
                    <div className="text-xs font-extrabold text-slate-900 truncate mb-2.5" title={getBranchName(b)}>
                      {getBranchName(b)}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] font-extrabold">
                      <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800">RO: {roCount}</span>
                      <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800">RU: {ruCount}</span>
                      <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800">EN: {enCount}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* MATRIX TABLE: GRADE (3..8) × LANGUAGE (RO, RU, EN) FOR SELECTED BRANCH */}
            {(() => {
              const subset =
                statsBranchFilter === 'ALL'
                  ? allStudents
                  : allStudents.filter((s) => String(s.branch_code) === statsBranchFilter);
              const selectedBranchObj = branches.find((b) => String(b.code) === statsBranchFilter);

              const totalRO = subset.filter((s) => s.exam_language === 'RO').length;
              const totalRU = subset.filter((s) => s.exam_language === 'RU').length;
              const totalEN = subset.filter((s) => s.exam_language === 'EN').length;

              return (
                <div className="border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="bg-slate-900 text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="font-extrabold text-sm sm:text-base flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-amber-400" />
                      <span>
                        {statsBranchFilter === 'ALL'
                          ? locale === 'RU'
                            ? 'Все экзаменационные центры (Сводная таблица буклетов)'
                            : locale === 'EN'
                            ? 'All Exam Branches (Combined Booklet Matrix)'
                            : 'Toate Centrele de Examen (Tabel Centralizator Subiecte)'
                          : `[#${selectedBranchObj?.code}] ${
                              selectedBranchObj ? getBranchName(selectedBranchObj) : ''
                            } — ${selectedBranchObj?.city || ''}`}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setFilterBranch(statsBranchFilter === 'ALL' ? '' : statsBranchFilter);
                        setFilterSchool('');
                        setActiveTab('overview');
                      }}
                      className="text-xs font-extrabold px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white transition-colors"
                    >
                      {locale === 'RU'
                        ? 'Показать список этих учеников →'
                        : locale === 'EN'
                        ? 'View these students →'
                        : 'Vezi lista acestor elevi →'}
                    </button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs sm:text-sm">
                      <thead>
                        <tr className="bg-slate-100 border-b border-slate-200 text-[11px] font-extrabold uppercase text-slate-600">
                          <th className="py-3.5 px-5">
                            {locale === 'RU' ? 'Класс (Grade)' : locale === 'EN' ? 'Grade' : 'Clasa'}
                          </th>
                          <th className="py-3.5 px-5 text-center bg-blue-50/60 text-blue-900">
                            🇷🇴 RO (Română)
                          </th>
                          <th className="py-3.5 px-5 text-center bg-rose-50/60 text-rose-900">
                            🇷🇺 RU (Русский)
                          </th>
                          <th className="py-3.5 px-5 text-center bg-amber-50/60 text-amber-900">
                            🇬🇧 EN (English)
                          </th>
                          <th className="py-3.5 px-5 text-center bg-indigo-50/80 text-indigo-950">
                            {locale === 'RU' ? 'ВСЕГО БУКЛЕТОВ' : locale === 'EN' ? 'TOTAL BOOKLETS' : 'TOTAL SUBIECTE'}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {GRADES.map((g) => {
                          const gStudents = subset.filter((s) => Number(s.grade) === g);
                          const ro = gStudents.filter((s) => s.exam_language === 'RO').length;
                          const ru = gStudents.filter((s) => s.exam_language === 'RU').length;
                          const en = gStudents.filter((s) => s.exam_language === 'EN').length;
                          const total = gStudents.length;

                          return (
                            <tr key={g} className="hover:bg-slate-50/80">
                              <td className="py-3.5 px-5 font-extrabold text-slate-900">
                                {t.register.gradeLabel} {g}
                              </td>
                              <td className="py-3.5 px-5 text-center font-bold text-blue-800 bg-blue-50/20">
                                {ro > 0 ? (
                                  <span className="inline-block px-2.5 py-0.5 rounded-lg bg-blue-100 text-blue-900 font-extrabold">
                                    {ro}
                                  </span>
                                ) : (
                                  <span className="text-slate-300">0</span>
                                )}
                              </td>
                              <td className="py-3.5 px-5 text-center font-bold text-rose-800 bg-rose-50/20">
                                {ru > 0 ? (
                                  <span className="inline-block px-2.5 py-0.5 rounded-lg bg-rose-100 text-rose-900 font-extrabold">
                                    {ru}
                                  </span>
                                ) : (
                                  <span className="text-slate-300">0</span>
                                )}
                              </td>
                              <td className="py-3.5 px-5 text-center font-bold text-amber-800 bg-amber-50/20">
                                {en > 0 ? (
                                  <span className="inline-block px-2.5 py-0.5 rounded-lg bg-amber-100 text-amber-900 font-extrabold">
                                    {en}
                                  </span>
                                ) : (
                                  <span className="text-slate-300">0</span>
                                )}
                              </td>
                              <td className="py-3.5 px-5 text-center font-black text-base text-indigo-900 bg-indigo-50/40">
                                {total}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr className="bg-slate-900 text-white font-black text-sm">
                          <td className="py-4 px-5 uppercase">
                            {locale === 'RU' ? 'ИТОГО ПО ФИЛИАЛУ' : locale === 'EN' ? 'TOTAL FOR BRANCH' : 'TOTAL PE FILIALĂ'}
                          </td>
                          <td className="py-4 px-5 text-center text-blue-300">RO: {totalRO}</td>
                          <td className="py-4 px-5 text-center text-rose-300">RU: {totalRU}</td>
                          <td className="py-4 px-5 text-center text-amber-300">EN: {totalEN}</td>
                          <td className="py-4 px-5 text-center text-lg text-amber-400">
                            {subset.length}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* 2. SCHOOLS BREAKDOWN TABLE (01–07 ORIZONT + 08 OTHER SCHOOLS) */}
          <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-6">
            <div>
              <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
                <School className="w-6 h-6 text-indigo-600" />
                {locale === 'RU'
                  ? '2. Статистика по Школам (01–07 Филиалы Orizont и 08 Другие школы Молдовы)'
                  : locale === 'EN'
                  ? '2. Registration Statistics by School (01–07 Orizont & 08 Other Schools)'
                  : '2. Statistici pe Școli (01–07 Filialele Orizont & 08 Alte Școli din Moldova)'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                {locale === 'RU'
                  ? 'Ответственные от каждой школы видят, сколько их учеников зарегистрировалось по каждому классу (3–8) и языку. Примечание: таблица №1 выше считает место сдачи экзамена, а таблица №2 ниже — школу обучения, выбранную при регистрации (общая сумма обеих таблиц одинакова).'
                  : locale === 'EN'
                  ? 'School coordinators can check how many students selected their school per grade (3–8) and language. Note: Table #1 above counts the chosen Exam Center, whereas Table #2 below counts the Home School selected during registration (both sum to the exact same total).'
                  : 'Responsabilii din fiecare școală văd câți elevi au selectat școala respectivă pe clase (3–8) și limbă. Notă: Tabelul #1 de mai sus numără Centrul de Examen ales, iar Tabelul #2 de mai jos numără Școala de proveniență selectată la înscriere (ambele au același total).'}
              </p>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-2xl">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-200 text-[11px] font-extrabold uppercase text-slate-600">
                    <th className="py-3.5 px-4">
                      {locale === 'RU' ? 'Код & Школа' : locale === 'EN' ? 'Code & School' : 'Cod & Școală'}
                    </th>
                    {GRADES.map((g) => (
                      <th key={g} className="py-3.5 px-3 text-center">
                        Cl. {g}
                      </th>
                    ))}
                    <th className="py-3.5 px-3 text-center bg-blue-50/70 text-blue-900">RO</th>
                    <th className="py-3.5 px-3 text-center bg-rose-50/70 text-rose-900">RU</th>
                    <th className="py-3.5 px-3 text-center bg-amber-50/70 text-amber-900">EN</th>
                    <th className="py-3.5 px-4 text-center bg-indigo-50 text-indigo-950">TOTAL</th>
                    <th className="py-3.5 px-4 text-right">
                      {locale === 'RU' ? 'Список / CSV' : locale === 'EN' ? 'List / CSV' : 'Listă / CSV'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {SCHOOL_OPTIONS.map((sch) => {
                    const sList = allStudents.filter((st) => Number(st.school_code) === sch.code);
                    const ro = sList.filter((st) => st.exam_language === 'RO').length;
                    const ru = sList.filter((st) => st.exam_language === 'RU').length;
                    const en = sList.filter((st) => st.exam_language === 'EN').length;
                    const schoolLabel =
                      locale === 'RU' ? sch.name_ru : locale === 'EN' ? sch.name_en : sch.name_ro;

                    return (
                      <tr key={sch.code} className="hover:bg-slate-50/90">
                        <td className="py-3.5 px-4 font-bold text-slate-900">
                          <span className="inline-block font-mono text-xs px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 mr-2">
                            {sch.codeStr}
                          </span>
                          {schoolLabel}
                        </td>
                        {GRADES.map((g) => {
                          const cnt = sList.filter((st) => Number(st.grade) === g).length;
                          return (
                            <td key={g} className="py-3.5 px-3 text-center font-bold">
                              {cnt > 0 ? (
                                <span className="text-slate-900">{cnt}</span>
                              ) : (
                                <span className="text-slate-300">0</span>
                              )}
                            </td>
                          );
                        })}
                        <td className="py-3.5 px-3 text-center font-bold text-blue-800 bg-blue-50/20">
                          {ro}
                        </td>
                        <td className="py-3.5 px-3 text-center font-bold text-rose-800 bg-rose-50/20">
                          {ru}
                        </td>
                        <td className="py-3.5 px-3 text-center font-bold text-amber-800 bg-amber-50/20">
                          {en}
                        </td>
                        <td className="py-3.5 px-4 text-center font-black text-base text-indigo-900 bg-indigo-50/40">
                          {sList.length}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setFilterSchool(String(sch.code));
                              setFilterBranch('');
                              setActiveTab('overview');
                            }}
                            className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-extrabold text-xs transition-colors"
                          >
                            {locale === 'RU' ? 'Ученики' : locale === 'EN' ? 'Students' : 'Elevi'}
                          </button>
                          <a
                            href={`/api/admin/students?format=xlsx&schoolCode=${sch.code}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs transition-colors"
                          >
                            <Download className="w-3 h-3" />
                            Excel ({sList.length})
                          </a>
                          <a
                            href={`/api/admin/students?format=csv&schoolCode=${sch.code}`}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-extrabold text-xs transition-colors"
                          >
                            CSV
                          </a>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: AUTHORIZED ADMIN EMAILS (GOOGLE / ORIZONT.MD WHITELIST) */}
      {isSuperAdmin && activeTab === 'admins' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-6">
            <div>
              <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-6 h-6 text-indigo-600" />
                {t.admin.whitelistTitle}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                {t.admin.whitelistDesc}
              </p>
            </div>

            <div className="divide-y divide-slate-200 border border-slate-200 rounded-2xl overflow-hidden">
              {adminEmails.map((adm) => {
                const isSelf =
                  adm.email.toLowerCase() === currentAdmin?.email?.toLowerCase();
                return (
                  <div
                    key={adm.email}
                    className="p-4 bg-white hover:bg-slate-50 flex items-center justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 text-sm">
                          {adm.email}
                        </span>
                        <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                          {adm.role}
                        </span>
                        {isSelf && (
                          <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                            {t.admin.youActiveBadge}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">{adm.name}</div>
                    </div>

                    {!isSelf && (
                      <button
                        type="button"
                        onClick={() => handleRemoveAdminEmail(adm.email)}
                        className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 transition-colors"
                        title={t.admin.removeAccessTitle}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Add New Admin Email Form */}
            <form
              onSubmit={handleAddAdminEmail}
              className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4"
            >
              <div className="text-xs font-extrabold uppercase text-indigo-700 flex items-center gap-1.5">
                <PlusCircle className="w-4 h-4" />
                {t.admin.addAdminTitle}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    {t.admin.adminEmailInputLabel}
                  </label>
                  <input
                    type="email"
                    required
                    placeholder={t.admin.adminEmailInputPlaceholder}
                    value={newAdminEmail}
                    onChange={(e) => setNewAdminEmail(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    {t.admin.adminRoleLabel}
                  </label>
                  <select
                    value={newAdminRole}
                    onChange={(e) => setNewAdminRole(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold"
                  >
                    <option value="Admin">
                      Coordinator (Școală / Filială)
                    </option>
                    <option value="Super Admin">Super Admin</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  {t.admin.adminNameLabel}
                </label>
                <input
                  type="text"
                  placeholder={t.admin.adminNamePlaceholder}
                  value={newAdminName}
                  onChange={(e) => setNewAdminName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={savingAdminEmail}
                className="px-6 py-2.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white font-extrabold text-xs sm:text-sm shadow-sm transition-all"
              >
                {savingAdminEmail ? '...' : t.admin.addAdminBtn}
              </button>
            </form>
          </div>

          {/* Right column: Email (SMTP) & Google OAuth Client ID configuration */}
          <div className="lg:col-span-5 space-y-6">
            {/* SMTP / EMAIL SENDER CONFIGURATION CARD */}
            <div className="bg-white rounded-3xl border-2 border-indigo-200 p-6 sm:p-8 shadow-sm space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                  <Mail className="w-5 h-5 text-indigo-600" />
                  {t.admin.smtpTitle}
                </h3>
                <span
                  className={`text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full ${
                    smtpHasPassword
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                      : 'bg-amber-100 text-amber-800 border border-amber-300'
                  }`}
                >
                  {smtpHasPassword ? t.admin.smtpActiveBadge : t.admin.smtpPendingBadge}
                </span>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">
                {t.admin.smtpDesc}
              </p>

              <div className="p-3 rounded-xl bg-indigo-50/80 border border-indigo-200 text-[11px] text-indigo-950 leading-relaxed">
                <strong>💡 Google Workspace (@orizont.md — 2 000 email/zi):</strong>{' '}
                {locale === 'RU'
                  ? 'Для рассылки 700+ ученикам обязательно используйте корпоративную почту luminamath@orizont.md и её 16-значный App Password (лимит Google Workspace — 2 000 писем/сутки, тогда как у личного @gmail.com — только 500/сутки).'
                  : locale === 'EN'
                  ? 'For 700+ students, always use the corporate Google Workspace account luminamath@orizont.md and its 16-character App Password (2,000 emails/day limit vs. 500/day on personal @gmail.com).'
                  : 'Pentru 700+ elevi, utilizați obligatoriu contul corporativ Google Workspace luminamath@orizont.md și parola de aplicație (App Password) de 16 caractere (limită de 2 000 email-uri/zi, față de doar 500/zi pe @gmail.com personal).'}
              </div>

              {smtpFeedback && (
                <div
                  className={`p-3.5 rounded-xl text-xs font-bold ${
                    smtpFeedback.type === 'success'
                      ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border border-rose-200 text-rose-700'
                  }`}
                >
                  {smtpFeedback.text}
                </div>
              )}

              <form
                onSubmit={(e) => handleSaveSmtpConfig(e, false)}
                className="space-y-3"
              >
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="col-span-2">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      {t.admin.smtpServerLabel}
                    </label>
                    <input
                      type="text"
                      value={smtpHost}
                      onChange={(e) => setSmtpHost(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      {t.admin.smtpPortLabel}
                    </label>
                    <input
                      type="number"
                      value={smtpPort}
                      onChange={(e) => setSmtpPort(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    {t.admin.smtpSenderLabel}
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="luminamath@orizont.md"
                    value={smtpUser}
                    onChange={(e) => {
                      setSmtpUser(e.target.value);
                      setSmtpFrom(`LuminaMath Moldova <${e.target.value}>`);
                    }}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    {t.admin.smtpAppPassLabel}
                  </label>
                  <input
                    type="password"
                    placeholder={
                      smtpHasPassword
                        ? t.admin.smtpAppPassSavedPlaceholder
                        : 'xxxx xxxx xxxx xxxx'
                    }
                    value={smtpPass}
                    onChange={(e) => setSmtpPass(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    {t.admin.smtpTestRecipientLabel}
                  </label>
                  <input
                    type="email"
                    placeholder="a.jauysh@gmail.com"
                    value={testEmailRecipient}
                    onChange={(e) => setTestEmailRecipient(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>

                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={savingSmtp}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white font-bold text-xs transition-all"
                  >
                    {savingSmtp ? '...' : t.admin.smtpSaveBtn}
                  </button>

                  <button
                    type="button"
                    disabled={savingSmtp}
                    onClick={(e) => handleSaveSmtpConfig(e, true)}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-all inline-flex items-center justify-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {t.admin.smtpSaveAndTestBtn}
                  </button>
                </div>
              </form>
            </div>

            {/* GOOGLE OAUTH CLIENT ID CARD */}
            <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-4">
              <h3 className="text-lg font-extrabold text-slate-900">
                {t.admin.googleOauthTitle}
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                {t.admin.googleOauthDesc}
              </p>
              <form onSubmit={handleSaveCalendar} className="space-y-3">
                <input
                  type="text"
                  placeholder="xxxx-xxxx.apps.googleusercontent.com"
                  value={calForm.google_client_id || ''}
                  onChange={(e) =>
                    setCalForm({ ...calForm, google_client_id: e.target.value.trim() })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-mono"
                />
                <button
                  type="submit"
                  disabled={savingCal}
                  className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition-all"
                >
                  {t.admin.googleOauthSaveBtn}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CALENDAR & DATES EDITOR */}
      {isSuperAdmin && activeTab === 'calendar' && (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm">
          <div className="max-w-4xl">
            <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
              <Calendar className="w-6 h-6 text-indigo-600" />
              {t.admin.calendarEditorTitle}
            </h2>
            <p className="text-sm text-slate-600 mt-1 mb-6 leading-relaxed">
              {t.admin.calendarEditorDesc}
            </p>

            {calSavedMsg && (
              <div className="mb-6 p-4 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-800 text-sm font-extrabold flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                {t.admin.savedSuccess}
              </div>
            )}

            <form onSubmit={handleSaveCalendar} className="space-y-6">
              {/* REGISTRATION SWITCH & AUTO-DEADLINE CARD */}
              <div
                className={`p-5 rounded-2xl border-2 space-y-4 ${
                  isRegistrationOpen
                    ? 'bg-emerald-50/60 border-emerald-300'
                    : 'bg-rose-50/60 border-rose-300'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-3 h-3 rounded-full ${
                          isRegistrationOpen ? 'bg-emerald-500 animate-pulse' : 'bg-rose-600'
                        }`}
                      />
                      <h3 className="text-base font-extrabold text-slate-900">
                        {locale === 'RU'
                          ? 'Управление регистрацией и дедлайн'
                          : locale === 'EN'
                          ? 'Registration Status & Auto-Deadline'
                          : 'Controlul Înregistrării & Termen Limită (Deadline)'}
                      </h3>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      {locale === 'RU'
                        ? 'Вы можете в любой момент вручную закрыть/открыть регистрацию одной кнопкой или задать точное время автоматического закрытия.'
                        : locale === 'EN'
                        ? 'You can manually open/close registration at any time with 1 click, or set an optional automatic deadline date & time.'
                        : 'Puteți închide sau redeschide manual înregistrarea în orice moment cu un singur click, sau puteți seta o dată și oră de închidere automată.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={savingCal}
                    onClick={handleQuickToggleRegistration}
                    className={`px-5 py-3 rounded-xl font-extrabold text-xs sm:text-sm text-white shadow-sm transition-all shrink-0 ${
                      isRegistrationOpen
                        ? 'bg-rose-600 hover:bg-rose-700'
                        : 'bg-emerald-600 hover:bg-emerald-700'
                    }`}
                  >
                    {isRegistrationOpen
                      ? locale === 'RU'
                        ? '🔴 Остановить / Закрыть регистрацию сейчас'
                        : locale === 'EN'
                        ? '🔴 Close Registration Now'
                        : '🔴 Închide Înregistrarea Acum'
                      : locale === 'RU'
                      ? '🟢 Открыть регистрацию снова'
                      : locale === 'EN'
                      ? '🟢 Reopen Registration Now'
                      : '🟢 Redeschide Înregistrarea Acum'}
                  </button>
                </div>

                <div className="pt-3 border-t border-slate-200/80 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-8">
                    <label className="block text-xs font-extrabold text-slate-800 mb-1">
                      {locale === 'RU'
                        ? 'Автоматический дедлайн закрытия (необязательно — оставьте пустым для ручного управления)'
                        : locale === 'EN'
                        ? 'Automatic Closing Deadline (Optional — leave empty for manual control)'
                        : 'Termen limită de închidere automată (Opțional — lăsați gol pentru control manual)'}
                    </label>
                    <input
                      type="datetime-local"
                      value={calForm.registration_deadline || ''}
                      onChange={(e) =>
                        setCalForm({
                          ...calForm,
                          registration_deadline: e.target.value,
                        })
                      }
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-mono font-bold text-slate-900"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <button
                      type="button"
                      onClick={() =>
                        setCalForm({
                          ...calForm,
                          registration_deadline: '',
                          registration_open: true,
                        })
                      }
                      className="w-full py-2 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700"
                    >
                      {locale === 'RU'
                        ? 'Очистить авто-дедлайн'
                        : locale === 'EN'
                        ? 'Clear Auto-Deadline'
                        : 'Șterge termenul automat'}
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-2xl bg-indigo-50/60 border border-indigo-200">
                <div>
                  <label className="block text-xs font-extrabold uppercase text-indigo-950 mb-1.5">
                    {t.admin.editionLabel}
                  </label>
                  <input
                    type="text"
                    required
                    value={calForm.edition}
                    onChange={(e) => setCalForm({ ...calForm, edition: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold uppercase text-indigo-950 mb-1.5">
                    {t.admin.examTimeLabel}
                  </label>
                  <input
                    type="text"
                    required
                    value={calForm.exam_time}
                    onChange={(e) => setCalForm({ ...calForm, exam_time: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-bold"
                  />
                </div>
              </div>

              {/* Stage 1 */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <h3 className="text-sm font-extrabold text-slate-900">
                  {t.admin.stage1Section}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">
                      🇲🇩 {t.admin.dateRoLabel}
                    </label>
                    <input
                      type="text"
                      value={calForm.stage1_date_ro}
                      onChange={(e) => setCalForm({ ...calForm, stage1_date_ro: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">
                      🇷🇺 {t.admin.dateRuLabel}
                    </label>
                    <input
                      type="text"
                      value={calForm.stage1_date_ru}
                      onChange={(e) => setCalForm({ ...calForm, stage1_date_ru: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">
                      🇬🇧 {t.admin.dateEnLabel}
                    </label>
                    <input
                      type="text"
                      value={calForm.stage1_date_en}
                      onChange={(e) => setCalForm({ ...calForm, stage1_date_en: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
                    />
                  </div>
                </div>
              </div>

              {/* Stage 2 */}
              <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200 space-y-3">
                <h3 className="text-sm font-extrabold text-slate-900">
                  {t.admin.stage2Section}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      🇲🇩 {t.admin.dateRoLabel}
                    </label>
                    <input
                      type="text"
                      value={calForm.stage2_date_ro}
                      onChange={(e) => setCalForm({ ...calForm, stage2_date_ro: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      🇷🇺 {t.admin.dateRuLabel}
                    </label>
                    <input
                      type="text"
                      value={calForm.stage2_date_ru}
                      onChange={(e) => setCalForm({ ...calForm, stage2_date_ru: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      🇬🇧 {t.admin.dateEnLabel}
                    </label>
                    <input
                      type="text"
                      value={calForm.stage2_date_en}
                      onChange={(e) => setCalForm({ ...calForm, stage2_date_en: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
                    />
                  </div>
                </div>
              </div>

              {/* Stage 3 */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <h3 className="text-sm font-extrabold text-slate-900">
                  {t.admin.stage3Section}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">
                      🇲🇩 {t.admin.dateRoLabel}
                    </label>
                    <input
                      type="text"
                      value={calForm.stage3_date_ro}
                      onChange={(e) => setCalForm({ ...calForm, stage3_date_ro: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">
                      🇷🇺 {t.admin.dateRuLabel}
                    </label>
                    <input
                      type="text"
                      value={calForm.stage3_date_ru}
                      onChange={(e) => setCalForm({ ...calForm, stage3_date_ru: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">
                      🇬🇧 {t.admin.dateEnLabel}
                    </label>
                    <input
                      type="text"
                      value={calForm.stage3_date_en}
                      onChange={(e) => setCalForm({ ...calForm, stage3_date_en: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
                    />
                  </div>
                </div>
              </div>

              {/* Contact Info */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <h3 className="text-sm font-extrabold text-slate-900">
                  {t.admin.contactSection}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">
                      {t.admin.contactEmailLabel}
                    </label>
                    <input
                      type="email"
                      value={calForm.contact_email}
                      onChange={(e) => setCalForm({ ...calForm, contact_email: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">
                      {t.admin.contactPhoneLabel}
                    </label>
                    <input
                      type="text"
                      value={calForm.contact_phone}
                      onChange={(e) => setCalForm({ ...calForm, contact_phone: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={savingCal}
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl bg-gradient-to-r from-indigo-600 to-lumina-600 hover:from-indigo-700 hover:to-lumina-700 text-white font-extrabold text-sm shadow-md transition-all"
              >
                <Save className="w-4 h-4" />
                {savingCal ? t.admin.savingBtn : t.admin.saveCalendarBtn}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TAB 3: BRANCHES MANAGER */}
      {isSuperAdmin && activeTab === 'branches' && (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm max-w-3xl space-y-6">
          <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <Building2 className="w-6 h-6 text-indigo-600" />
            {t.admin.branchesTitle}
          </h2>

          <div className="space-y-3">
            {branches.map((b) => (
              <div
                key={b.id}
                className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs sm:text-sm"
              >
                <div>
                  <span className="inline-block font-mono font-extrabold px-2.5 py-0.5 rounded-lg bg-indigo-700 text-white mr-2">
                    {t.admin.branchCodeBadge} {b.code}
                  </span>
                  <strong className="text-slate-900">{getBranchName(b)}</strong>
                  <div className="text-xs text-slate-500 mt-1">{b.address}</div>
                </div>
                <span className="font-mono text-xs font-bold text-slate-600 bg-white px-3 py-1 rounded-lg border border-slate-200">
                  {b.code}XX001
                </span>
              </div>
            ))}
          </div>

          <form onSubmit={handleSaveBranch} className="pt-4 border-t border-slate-200 space-y-4">
            <div className="text-xs font-extrabold uppercase text-indigo-700 flex items-center gap-1.5">
              <PlusCircle className="w-4 h-4" />
              {t.admin.addBranchTitle}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  {t.admin.branchCodeInput}
                </label>
                <input
                  type="number"
                  min={1}
                  max={9}
                  required
                  value={bCode}
                  onChange={(e) => setBCode(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono font-bold"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  {t.admin.branchNameRoInput}
                </label>
                <input
                  type="text"
                  required
                  placeholder="Chișinău — Filiala Botanica"
                  value={bNameRo}
                  onChange={(e) => setBNameRo(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  {t.admin.branchNameRuInput}
                </label>
                <input
                  type="text"
                  placeholder="Кишинёв — Филиал Ботаника"
                  value={bNameRu}
                  onChange={(e) => setBNameRu(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  {t.admin.branchNameEnInput}
                </label>
                <input
                  type="text"
                  placeholder="Chișinău — Botanica Branch"
                  value={bNameEn}
                  onChange={(e) => setBNameEn(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  {t.admin.branchAddressInput}
                </label>
                <input
                  type="text"
                  placeholder="mun. Chișinău..."
                  value={bAddress}
                  onChange={(e) => setBAddress(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={savingBranch}
              className="px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs sm:text-sm transition-all"
            >
              {savingBranch ? t.admin.savingBtn : t.admin.saveBranchBtn}
            </button>
          </form>
        </div>
      )}

      {/* TAB 1: OVERVIEW (STATS + BULK PDF UPLOAD + STUDENTS LIST) */}
      {activeTab === 'overview' && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
                <Users className="w-6 h-6" />
              </div>
              <div>
                <div className="text-xs font-bold uppercase text-slate-400">
                  {t.admin.statTotalStudents}
                </div>
                <div className="text-3xl font-extrabold text-slate-900">
                  {stats.totalStudents}
                </div>
              </div>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <FileCheck2 className="w-6 h-6" />
              </div>
              <div>
                <div className="text-xs font-bold uppercase text-slate-400">
                  {t.admin.statWithPdf}
                </div>
                <div className="text-3xl font-extrabold text-emerald-700">
                  {stats.withPdf}
                </div>
              </div>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <FileArchive className="w-6 h-6" />
              </div>
              <div>
                <div className="text-xs font-bold uppercase text-slate-400">
                  {t.admin.statWithoutPdf}
                </div>
                <div className="text-3xl font-extrabold text-amber-600">
                  {stats.withoutPdf}
                </div>
              </div>
            </div>
          </div>

          {/* BULK PDF / ZIP UPLOAD SECTION (Method 1 — Super Admin Only) */}
          {isSuperAdmin && (
            <div className="bg-white rounded-3xl border-2 border-indigo-200 p-6 sm:p-8 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                  <FileUp className="w-5 h-5 text-indigo-600" />
                  {t.admin.uploadTitle}
                </h2>
                <span className="text-xs font-bold px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                  {t.admin.uploadBadge}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 mb-3 leading-relaxed">
                {t.admin.uploadDesc}
              </p>

              <div className="mb-5 p-3.5 rounded-2xl bg-indigo-50/80 border border-indigo-200 text-xs text-indigo-950 leading-relaxed">
                <strong>
                  {locale === 'RU'
                    ? '✨ Распознавание индивидуальных PDF («Ayrı PDF Oluştur») и общих PDF: '
                    : locale === 'EN'
                    ? '✨ Supports Individual OMR PDFs ("Ayrı PDF Oluştur") & Multi-Page PDFs: '
                    : '✨ Suportă PDF-uri Individuale („Ayrı PDF Oluştur”) & PDF-uri pe Clase: '}
                </strong>
                {locale === 'RU'
                  ? 'Вы можете выделить сразу все отдельные PDF из папки «Başarı Belgeleri» (формат: 010301_ИМЯ_ФАМИЛИЯ_Sonuc_Belgesi.pdf или ZIP-архив папки) либо загрузить общие многостраничные PDF. Система автоматически считывает ID в начале имени файла, сохраняет как {ID}.pdf и прикрепляет результат к ученику!'
                  : locale === 'EN'
                  ? 'You can select all individual PDFs generated by "Ayrı PDF Oluştur" in the "Başarı Belgeleri" folder (format: 010301_NAME_SURNAME_Sonuc_Belgesi.pdf or a .ZIP of the folder) or multi-page class PDFs. The system automatically extracts the leading ID from each filename and links it to the student!'
                  : 'Puteți selecta toate fișierele PDF individuale generate prin „Ayrı PDF Oluştur” din mapa „Başarı Belgeleri” (format: 010301_NUME_PRENUME_Sonuc_Belgesi.pdf sau o arhivă .ZIP a mapei) ori PDF-uri pe clase. Sistemul extrage automat ID-ul de la începutul numelui fișierului și îl atașează elevului!'}
              </div>

              <form onSubmit={handleUploadPdfs} className="space-y-4">
                <label className="block border-2 border-dashed border-slate-300 hover:border-indigo-500 rounded-2xl p-6 text-center cursor-pointer bg-slate-50/60 transition-colors">
                  <FileArchive className="w-8 h-8 text-indigo-600 mx-auto mb-2" />
                  <span className="block text-sm font-bold text-slate-800">
                    {t.admin.dropzoneTitle}
                  </span>
                  <span className="block text-xs text-slate-500 mt-1">
                    {locale === 'RU'
                      ? 'Примеры: 010301_ION_POPESCU_Sonuc_Belgesi.pdf, 040701.pdf, Basari_Belgeleri.zip'
                      : locale === 'EN'
                      ? 'Examples: 010301_ION_POPESCU_Sonuc_Belgesi.pdf, 040701.pdf, Basari_Belgeleri.zip'
                      : 'Exemple: 010301_ION_POPESCU_Sonuc_Belgesi.pdf, 040701.pdf, Basari_Belgeleri.zip'}
                  </span>
                  <input
                    type="file"
                    multiple
                    accept=".pdf,.zip,application/pdf,application/zip"
                    onChange={(e) => {
                      if (e.target.files) {
                        setSelectedFiles(Array.from(e.target.files));
                      }
                    }}
                    className="hidden"
                  />
                </label>

                {selectedFiles.length > 0 && (
                  <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-900 font-medium">
                    {t.admin.selectedFilesLabel} ({selectedFiles.length}):{' '}
                    {selectedFiles.map((f) => f.name).join(', ')}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={uploading || splittingZip || selectedFiles.length === 0}
                    className="px-6 py-2.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white font-bold text-xs sm:text-sm shadow-sm transition-all"
                  >
                    {uploading
                      ? `${t.admin.uploadingBtn} ${uploadProgressText ? `(${uploadProgressText})` : ''}`
                      : t.admin.uploadBtn}
                  </button>

                  <button
                    type="button"
                    disabled={uploading || splittingZip || selectedFiles.length === 0}
                    onClick={handleSplitAndDownloadZip}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold text-xs sm:text-sm shadow-sm transition-all"
                  >
                    <Download className="w-4 h-4" />
                    {splittingZip
                      ? locale === 'RU'
                        ? 'Нарезка PDF в ZIP...'
                        : locale === 'EN'
                        ? 'Splitting into ZIP...'
                        : 'Se împarte în ZIP...'
                      : locale === 'RU'
                      ? '📦 Разрезать на {ID}.pdf и скачать .ZIP'
                      : locale === 'EN'
                      ? '📦 Split into {ID}.pdf & Download .ZIP'
                      : '📦 Decupează în {ID}.pdf & Descarcă .ZIP'}
                  </button>

                  <button
                    type="button"
                    disabled={uploading || splittingZip}
                    onClick={handleDemoGenerateAllPdfs}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold text-xs transition-all"
                  >
                    <Sparkles className="w-4 h-4 text-amber-700" />
                    {t.admin.demoGenerateBtn}
                  </button>
                </div>
              </form>

              {uploadReport && (
                <div className="mt-4 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2">
                  <div className="flex flex-wrap items-center gap-4 font-bold">
                    {uploadReport.totalExtractedCount !== undefined && (
                      <span className="text-indigo-700 flex items-center gap-1">
                        <FileCheck2 className="w-4 h-4" />
                        {locale === 'RU'
                          ? 'Всего распознано карне (Student Num.):'
                          : locale === 'EN'
                          ? 'Total Cards Extracted (Student Num.):'
                          : 'Total Fișe Extrase (Student Num.):'}{' '}
                        {uploadReport.totalExtractedCount}
                      </span>
                    )}
                    <span className="text-emerald-700 flex items-center gap-1">
                      <CheckCircle2 className="w-4 h-4" />
                      {t.admin.matchedLabel} {uploadReport.matchedCount}
                    </span>
                    {uploadReport.unmatchedCount > 0 && (
                      <span className="text-rose-600 flex items-center gap-1">
                        <XCircle className="w-4 h-4" />
                        {t.admin.unmatchedLabel} {uploadReport.unmatchedCount}
                      </span>
                    )}
                  </div>
                  {uploadReport.matchedIds.length > 0 && (
                    <div className="text-slate-600 max-h-28 overflow-y-auto">
                      <strong>{t.admin.updatedIdsLabel}</strong>{' '}
                      {uploadReport.matchedIds.join(', ')}
                    </div>
                  )}
                  {uploadReport.unmatchedFiles.length > 0 && (
                    <div className="text-rose-600 max-h-28 overflow-y-auto">
                      <strong>{t.admin.unmatchedFilesLabel}</strong>{' '}
                      {uploadReport.unmatchedFiles.join('; ')}
                    </div>
                  )}
                </div>
              )}

              {/* SEND RESULTS BY EMAIL TO ALL STUDENTS WITH PDF */}
              <div className="mt-6 pt-6 border-t border-slate-200">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <h3 className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-2">
                      <Send className="w-4 h-4 text-emerald-600" />
                      {t.admin.bulkEmailSectionTitle}
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {t.admin.bulkEmailSectionDesc}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={sendingBulkEmails || stats.withPdf === 0}
                      onClick={() => handleSendBulkResultEmails(true)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold text-xs sm:text-sm shadow-sm transition-all"
                    >
                      <Send className="w-4 h-4" />
                      {sendingBulkEmails
                        ? `${t.admin.bulkEmailSendingBtn} ${bulkEmailProgressText ? `(${bulkEmailProgressText})` : ''}`
                        : t.admin.bulkEmailSendUnsentBtn}
                    </button>

                    <button
                      type="button"
                      disabled={sendingBulkEmails || stats.withPdf === 0}
                      onClick={() => handleSendBulkResultEmails(false)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-700 font-bold text-xs transition-all"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      {t.admin.bulkEmailResendAllBtn} ({stats.withPdf})
                    </button>
                  </div>
                </div>

                {bulkEmailReport && (
                  <div className="mt-4 p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs space-y-1.5">
                    <div className="font-extrabold text-emerald-950 flex flex-wrap gap-4">
                      <span>
                        {t.admin.bulkEmailTotalProcessed} {bulkEmailReport.totalTargeted}
                      </span>
                      <span className="text-emerald-700">
                        {t.admin.bulkEmailSentSuccess} {bulkEmailReport.sentCount}
                      </span>
                      {bulkEmailReport.failedCount > 0 && (
                        <span className="text-rose-600">
                          {t.admin.bulkEmailFailed} {bulkEmailReport.failedCount}
                        </span>
                      )}
                    </div>
                    {bulkEmailReport.sentCodes.length > 0 && (
                      <div className="text-slate-700">
                        <strong>{t.admin.bulkEmailSentToLabel}</strong>{' '}
                        {bulkEmailReport.sentCodes.join(', ')}
                      </div>
                    )}
                    {bulkEmailReport.errors.length > 0 && (
                      <div className="text-rose-700 font-semibold">
                        <strong>{t.admin.bulkEmailErrorsLabel}</strong>{' '}
                        {bulkEmailReport.errors.join(' | ')}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* DIPLOMA & MEDAL SCORE THRESHOLDS CONFIGURATION (1st, 2nd, 3rd, Mention) */}
              <div className="mt-6 pt-6 border-t border-slate-200">
                <form onSubmit={handleSaveCalendar} className="space-y-4">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-2">
                        <Award className="w-5 h-5 text-amber-500" />
                        {locale === 'RU'
                          ? '🏆 Шкала баллов для Дипломов и Медалей (I, II, III место и Mențiune)'
                          : locale === 'EN'
                          ? '🏆 Diploma & Medal Score Thresholds (1st, 2nd, 3rd Place & Honorable Mention)'
                          : '🏆 Praguri de Punctaj pentru Diplome & Medalii (Locul I, II, III și Mențiune)'}
                      </h3>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {locale === 'RU'
                          ? 'Баллы учеников считываются автоматически из загруженных OMR PDF (или редактируются вручную в списке). Ученики ниже порога Mențiune получают Сертификат участника.'
                          : locale === 'EN'
                          ? 'Student scores are extracted automatically from uploaded OMR PDFs (or edited manually). Students below the Honorable Mention threshold receive a Certificate of Participation.'
                          : 'Punctajul este extras automat din fișierele PDF OMR încărcate (sau editat manual în tabel). Elevii sub pragul de Mențiune primesc Certificat de Participare.'}
                      </p>
                    </div>

                    <button
                      type="submit"
                      disabled={savingCal}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-xs sm:text-sm shadow-sm transition-all shrink-0"
                    >
                      <Save className="w-4 h-4" />
                      {savingCal
                        ? '...'
                        : locale === 'RU'
                        ? 'Сохранить пороги баллов'
                        : locale === 'EN'
                        ? 'Save Score Thresholds'
                        : 'Salvează Pragurile de Punctaj'}
                    </button>
                  </div>

                  {calSavedMsg && (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-extrabold flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      {t.admin.savedSuccess}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="p-3.5 rounded-2xl bg-amber-50/80 border-2 border-amber-300">
                      <label className="block text-[11px] font-extrabold uppercase text-amber-900 mb-1">
                        🥇 1st Place • Gold Medal (≥)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={calForm.threshold_1st ?? 95}
                        onChange={(e) =>
                          setCalForm({ ...calForm, threshold_1st: Number(e.target.value) })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-amber-300 bg-white text-sm font-mono font-black text-slate-900"
                      />
                      <div className="text-[10px] font-semibold text-amber-800 mt-1">
                        First Prize Diploma (≥ {calForm.threshold_1st ?? 95} p.)
                      </div>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-slate-100/90 border-2 border-slate-300">
                      <label className="block text-[11px] font-extrabold uppercase text-slate-800 mb-1">
                        🥈 2nd Place • Silver Medal (≥)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={calForm.threshold_2nd ?? 90}
                        onChange={(e) =>
                          setCalForm({ ...calForm, threshold_2nd: Number(e.target.value) })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-mono font-black text-slate-900"
                      />
                      <div className="text-[10px] font-semibold text-slate-600 mt-1">
                        Second Prize Diploma ({calForm.threshold_2nd ?? 90} –{' '}
                        {Number(calForm.threshold_1st ?? 95) - 0.01} p.)
                      </div>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-orange-50/80 border-2 border-orange-300">
                      <label className="block text-[11px] font-extrabold uppercase text-orange-900 mb-1">
                        🥉 3rd Place • Bronze Medal (≥)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={calForm.threshold_3rd ?? 85}
                        onChange={(e) =>
                          setCalForm({ ...calForm, threshold_3rd: Number(e.target.value) })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-orange-300 bg-white text-sm font-mono font-black text-slate-900"
                      />
                      <div className="text-[10px] font-semibold text-orange-800 mt-1">
                        Third Prize Diploma ({calForm.threshold_3rd ?? 85} –{' '}
                        {Number(calForm.threshold_2nd ?? 90) - 0.01} p.)
                      </div>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-emerald-50/80 border-2 border-emerald-300">
                      <label className="block text-[11px] font-extrabold uppercase text-emerald-900 mb-1">
                        🎖️ Mențiune • Honorable (≥)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={calForm.threshold_mention ?? 80}
                        onChange={(e) =>
                          setCalForm({
                            ...calForm,
                            threshold_mention: Number(e.target.value),
                          })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-emerald-300 bg-white text-sm font-mono font-black text-slate-900"
                      />
                      <div className="text-[10px] font-semibold text-emerald-800 mt-1">
                        Honorable Mention ({calForm.threshold_mention ?? 80} –{' '}
                        {Number(calForm.threshold_3rd ?? 85) - 0.01} p.)
                      </div>
                    </div>
                  </div>
                </form>
              </div>

              {/* POST-OLYMPIAD ECOSYSTEM INTEGRATION (2 OPTIONAL 1-CLICK EXPORTS — DYNAMIC THRESHOLDS) */}
              {stats.withPdf > 0 && (() => {
                const liveMentionThreshold = Number(settings.threshold_mention ?? 80);
                const liveT1 = Number(settings.threshold_1st ?? 95);
                const liveT2 = Number(settings.threshold_2nd ?? 90);
                const liveT3 = Number(settings.threshold_3rd ?? 85);

                const computePortalTier = (scVal: number | null | undefined) => {
                  if (scVal === null || scVal === undefined || isNaN(Number(scVal))) return null;
                  const n = Number(scVal);
                  if (n >= liveT1) return 'GOLD';
                  if (n >= liveT2) return 'SILVER';
                  if (n >= liveT3) return 'BRONZE';
                  if (n >= liveMentionThreshold) return 'HONORABLE';
                  return null;
                };

                const orizontWinners = allStudents.filter((s) => {
                  const sc = Number(s.school_code);
                  return sc >= 1 && sc <= 7 && s.has_result_pdf && computePortalTier(s.score) !== null;
                });
                const orizontPending = orizontWinners.filter((s) => {
                  const pt = computePortalTier(s.score);
                  return !s.portal_synced_at || s.portal_synced_tier !== pt;
                });

                const externalWinners = allStudents.filter(
                  (s) =>
                    Number(s.school_code ?? 8) === 8 &&
                    s.has_result_pdf &&
                    computePortalTier(s.score) !== null
                );
                const externalConsented = externalWinners.filter((s) =>
                  Boolean(s.admissions_gdpr_consent)
                );

                return (
                  <div className="mt-6 pt-6 border-t border-slate-200 space-y-4">
                    <div>
                      <h3 className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-2">
                        <ExternalLink className="w-4 h-4 text-indigo-600" />
                        {locale === 'RU'
                          ? '🏛️ Интеграция с экосистемой Orizont (Опциональный экспорт призёров)'
                          : locale === 'EN'
                          ? '🏛️ Orizont Ecosystem Integration (Optional 1-Click Laureate Exports)'
                          : '🏛️ Integrare Ecosistem Orizont (Export Opțional 1-Click Laureați)'}
                      </h3>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {locale === 'RU'
                          ? `Списки пересчитываются автоматически по сохранённому порогу призовых мест (сейчас ≥ ${liveMentionThreshold} баллов). Если вы измените пороги баллов выше и сохраните, оба экспорта автоматически обновятся.`
                          : locale === 'EN'
                          ? `Counts recalculate dynamically from the saved score thresholds (currently ≥ ${liveMentionThreshold} pts). If you adjust and save the thresholds above, both exports update automatically.`
                          : `Listele se recalculează dinamic pe baza pragurilor salvate mai sus (acum ≥ ${liveMentionThreshold} p.). Dacă modificați și salvați pragurile, ambele exporturi se adaptează automat.`}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Button 1: Orizont Hall of Fame */}
                      <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200 flex flex-col justify-between gap-3">
                        <div>
                          <div className="text-xs font-extrabold uppercase text-indigo-900">
                            {locale === 'RU'
                              ? '1. Призёры филиалов «Orizont» → Зал Славы'
                              : locale === 'EN'
                              ? '1. Orizont Branch Laureates → Hall of Fame'
                              : '1. Laureați Filiale „Orizont” → Hall of Fame'}
                          </div>
                          <p className="text-[11px] text-slate-600 mt-1">
                            {locale === 'RU'
                              ? `Всего призёров Orizont (01–07): ${orizontWinners.length} • Ожидают отправки/обновления: ${orizontPending.length} (статус PENDING для модерации директором).`
                              : locale === 'EN'
                              ? `Eligible Orizont laureates (01–07): ${orizontWinners.length} • Pending sync/tier update: ${orizontPending.length} (lands as PENDING for branch moderation).`
                              : `Total laureați Orizont (01–07): ${orizontWinners.length} • Nesincronizați / actualizați: ${orizontPending.length} (moderați ulterior ca PENDING).`}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={syncingPortal || orizontPending.length === 0}
                          onClick={handleSyncOrizontPortal}
                          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white font-extrabold text-xs shadow-sm transition-all"
                        >
                          <Send className="w-3.5 h-3.5" />
                          {syncingPortal
                            ? '...'
                            : locale === 'RU'
                            ? `Отправить призёров Orizont в Зал Славы (${orizontPending.length})`
                            : locale === 'EN'
                            ? `Send Orizont Laureates to Hall of Fame (${orizontPending.length})`
                            : `Trimite Laureații Orizont în Hall of Fame (${orizontPending.length})`}
                        </button>
                      </div>

                      {/* Button 2: External Talents Admissions GDPR Export */}
                      <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 flex flex-col justify-between gap-3">
                        <div>
                          <div className="text-xs font-extrabold uppercase text-emerald-950">
                            {locale === 'RU'
                              ? '2. Внешние таланты → Приёмная комиссия (GDPR)'
                              : locale === 'EN'
                              ? '2. External Top Talents → Admissions Committee (GDPR)'
                              : '2. Talente Externe → Comisia de Admitere (GDPR)'}
                          </div>
                          <p className="text-[11px] text-slate-600 mt-1">
                            {locale === 'RU'
                              ? `Внешних призёров (код 08): ${externalWinners.length} • Дали согласие GDPR на странице результатов: ${externalConsented.length}.`
                              : locale === 'EN'
                              ? `External school laureates (code 08): ${externalWinners.length} • Confirmed GDPR opt-in on Results page: ${externalConsented.length}.`
                              : `Laureați școli externe (cod 08): ${externalWinners.length} • Cu acord GDPR confirmat pe pagina Rezultate: ${externalConsented.length}.`}
                          </p>
                        </div>

                        <a
                          href="/api/admin/export/admissions-talents"
                          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-sm transition-all"
                        >
                          <Download className="w-3.5 h-3.5" />
                          {locale === 'RU'
                            ? `Экспорт для Приёмной комиссии CSV (${externalConsented.length})`
                            : locale === 'EN'
                            ? `Export External Talents GDPR CSV (${externalConsented.length})`
                            : `Exportă Talente Externe GDPR CSV (${externalConsented.length})`}
                        </a>
                      </div>
                    </div>

                    {portalSyncReport && (
                      <div
                        className={`p-3.5 rounded-xl text-xs font-bold ${
                          portalSyncReport.type === 'ok'
                            ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
                            : 'bg-rose-50 border border-rose-200 text-rose-800'
                        }`}
                      >
                        {portalSyncReport.text}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          )}

          {/* STUDENTS TABLE & FILTERS */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-6 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-lg font-extrabold text-slate-900">
                  {t.admin.studentsListTitle}{' '}
                  <span className="text-indigo-700">
                    (
                    {hasOverviewFilters
                      ? `${students.length} / ${allStudents.length}`
                      : students.length}
                    )
                  </span>
                </h2>

                {hasOverviewFilters && (
                  <button
                    type="button"
                    onClick={clearOverviewFilters}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 text-xs font-extrabold transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                    {locale === 'RU'
                      ? 'Сбросить фильтры (Показать все)'
                      : locale === 'EN'
                      ? 'Clear Filters (Show All)'
                      : 'Șterge Filtrele (Arată Toți)'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setShowCsvImport(!showCsvImport);
                    setCsvImportReport(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-extrabold transition-colors"
                >
                  <FileUp className="w-3.5 h-3.5" />
                  {locale === 'RU'
                    ? '📥 Импорт класса (CSV / Excel)'
                    : locale === 'EN'
                    ? '📥 Bulk Import (CSV / Excel)'
                    : '📥 Import Clasă (CSV / Excel)'}
                </button>

                <button
                  type="button"
                  disabled={students.length === 0}
                  onClick={handlePrintAttendanceSheet}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-extrabold transition-colors disabled:opacity-50"
                >
                  <Printer className="w-3.5 h-3.5" />
                  {locale === 'RU'
                    ? '🖨️ Ведомость явки (Печать)'
                    : locale === 'EN'
                    ? '🖨️ Attendance Sheet (Print)'
                    : '🖨️ Listă Prezență (Print)'}
                </button>

                {isSuperAdmin && allStudents.length > 0 && (
                  <button
                    type="button"
                    disabled={clearingAllStudents}
                    onClick={handleDeleteAllStudents}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-extrabold transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {clearingAllStudents
                      ? '...'
                      : locale === 'RU'
                      ? 'Очистить всю базу учеников'
                      : locale === 'EN'
                      ? 'Clear All Students'
                      : 'Șterge Toți Elevii (Reset DB)'}
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder={t.admin.searchPlaceholder}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && fetchAdminData()}
                    className="pl-9 pr-3 py-1.5 rounded-xl border border-slate-300 text-xs outline-none focus:border-indigo-600"
                  />
                </div>

                <select
                  value={filterBranch}
                  onChange={(e) => setFilterBranch(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs bg-white font-semibold"
                >
                  <option value="">{t.admin.allBranchesFilter}</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.code}>
                      [{b.code}] {getBranchName(b)}
                    </option>
                  ))}
                </select>

                <select
                  value={filterSchool}
                  onChange={(e) => setFilterSchool(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs bg-white font-semibold max-w-[230px]"
                >
                  <option value="">
                    {locale === 'RU'
                      ? 'Все школы (01–08)'
                      : locale === 'EN'
                      ? 'All Schools (01–08)'
                      : 'Toate Școlile (01–08)'}
                  </option>
                  {SCHOOL_OPTIONS.map((sch) => (
                    <option key={sch.code} value={sch.code}>
                      [{sch.codeStr}]{' '}
                      {locale === 'RU'
                        ? sch.name_ru
                        : locale === 'EN'
                        ? sch.name_en
                        : sch.name_ro}
                    </option>
                  ))}
                </select>

                <select
                  value={filterGrade}
                  onChange={(e) => setFilterGrade(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs bg-white font-semibold"
                >
                  <option value="">{t.admin.allGradesFilter}</option>
                  {GRADES.map((g) => (
                    <option key={g} value={g}>
                      {t.register.gradeLabel} {g}
                    </option>
                  ))}
                </select>

                <select
                  value={filterLang}
                  onChange={(e) => setFilterLang(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs bg-white font-semibold"
                >
                  <option value="">{t.admin.allLangsFilter}</option>
                  <option value="RO">RO (Română)</option>
                  <option value="RU">RU (Русский)</option>
                  <option value="EN">EN (English)</option>
                </select>
              </div>
            </div>

            {/* BULK CSV / EXCEL CLASS IMPORT PANEL */}
            {showCsvImport && (
              <div className="p-6 bg-indigo-50/50 border-b border-indigo-200 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      {locale === 'RU'
                        ? '📥 Массовый импорт учеников класса (CSV или копирование из Excel)'
                        : locale === 'EN'
                        ? '📥 Bulk Class Student Import (CSV or Paste from Excel)'
                        : '📥 Import în Masă al Elevilor (Fișier CSV sau Copy-Paste din Excel)'}
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {locale === 'RU'
                        ? 'Формат колонок: FirstName, LastName, Grade (3..8), SchoolCode (1..8), SchoolName, TeacherName, Language (RO/RU/EN), BranchCode (1..4), Email, Phone'
                        : locale === 'EN'
                        ? 'Columns: FirstName, LastName, Grade (3..8), SchoolCode (1..8), SchoolName, TeacherName, Language (RO/RU/EN), BranchCode (1..4), Email, Phone'
                        : 'Coloane: FirstName, LastName, Grade (3..8), SchoolCode (1..8), SchoolName, TeacherName, Language (RO/RU/EN), BranchCode (1..4), Email, Phone'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadCsvTemplate}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-50 text-indigo-700 border border-indigo-200 text-xs font-extrabold shadow-sm"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {locale === 'RU'
                        ? 'Скачать шаблон CSV'
                        : locale === 'EN'
                        ? 'Download CSV Template'
                        : 'Descarcă Șablon CSV'}
                    </button>

                    <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs font-extrabold shadow-sm">
                      <FileUp className="w-3.5 h-3.5" />
                      <span>CSV File</span>
                      <input
                        type="file"
                        accept=".csv,.txt"
                        onChange={handleCsvFileSelect}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                <form onSubmit={handleBulkCsvImport} className="space-y-3">
                  <textarea
                    rows={4}
                    value={csvText}
                    onChange={(e) => setCsvText(e.target.value)}
                    placeholder="Ion,Popescu,5,2,IPLT Orizont Durlesti,Maria Ionescu,RO,3,parent@gmail.com,+373 69 123 456"
                    className="w-full p-3 rounded-xl border border-slate-300 font-mono text-xs bg-white focus:border-indigo-600 outline-none"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowCsvImport(false)}
                      className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 font-bold text-xs"
                    >
                      {locale === 'RU' ? 'Закрыть' : locale === 'EN' ? 'Close' : 'Închide'}
                    </button>
                    <button
                      type="submit"
                      disabled={importingCsv || !csvText.trim()}
                      className="px-5 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white font-extrabold text-xs shadow-sm"
                    >
                      {importingCsv
                        ? '...'
                        : locale === 'RU'
                        ? 'Зарегистрировать список и выдать 6-значные ID'
                        : locale === 'EN'
                        ? 'Import Students & Generate 6-Digit IDs'
                        : 'Importă Elevii & Generează ID-uri din 6 cifre'}
                    </button>
                  </div>
                </form>

                {csvImportReport && (
                  <div className="p-3 rounded-xl bg-white border border-indigo-200 text-xs space-y-1">
                    <div className="font-extrabold text-emerald-700">
                      ✅ Импортировано / Importați cu succes: {csvImportReport.importedCount}
                    </div>
                    {csvImportReport.errors.length > 0 && (
                      <div className="text-rose-600 font-semibold">
                        ⚠️ {csvImportReport.errors.join(' | ')}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold uppercase text-slate-500">
                    <th className="py-3.5 px-4">{t.admin.colId}</th>
                    <th className="py-3.5 px-4">{t.admin.colName}</th>
                    <th className="py-3.5 px-4">{t.admin.colGrade}</th>
                    <th className="py-3.5 px-4">{t.admin.colLang}</th>
                    <th className="py-3.5 px-4">{t.admin.colBranch}</th>
                    <th className="py-3.5 px-4">{t.admin.colSchool}</th>
                    <th className="py-3.5 px-4">{t.admin.colContact}</th>
                    <th className="py-3.5 px-4 text-center">{t.admin.colPdf}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {students.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-4 font-mono">
                        <Link
                          href={`/results?id=${s.student_code}&pin=${s.access_pin || ''}`}
                          className="font-black text-base text-indigo-700 hover:underline block"
                        >
                          {s.student_code}
                        </Link>
                        {s.access_pin && (
                          <span className="inline-block mt-0.5 text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                            PIN: {s.access_pin}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-slate-900">
                        <div>
                          {s.first_name} {s.last_name}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(s)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-extrabold border border-indigo-200 transition-colors"
                          >
                            <Edit3 className="w-3 h-3" />
                            {locale === 'RU'
                              ? 'Изменить'
                              : locale === 'EN'
                              ? 'Edit'
                              : 'Editează'}
                          </button>

                          <a
                            href={`/api/results/${s.student_code}/ticket`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-extrabold border border-emerald-200 transition-colors"
                            title="Permis de Acces PDF (QR)"
                          >
                            <Download className="w-3 h-3" />
                            {locale === 'RU' ? 'Билет' : locale === 'EN' ? 'Pass' : 'Permis'}
                          </a>

                          {s.has_result_pdf && (
                            <a
                              href={`/api/results/${s.student_code}/certificate?lang=${locale}`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 hover:bg-amber-100 text-amber-900 text-[11px] font-extrabold border border-amber-200 transition-colors"
                              title="Diplomă / Certificat PDF"
                            >
                              <Award className="w-3 h-3" />
                              {(() => {
                                const sc =
                                  s.score !== null && s.score !== undefined
                                    ? Number(s.score)
                                    : null;
                                if (sc === null || isNaN(sc)) {
                                  return locale === 'RU'
                                    ? 'Серт.'
                                    : locale === 'EN'
                                    ? 'Cert.'
                                    : 'Certificat';
                                }
                                if (sc >= Number(calForm.threshold_1st ?? 95)) {
                                  return `🥇 I (${sc}p)`;
                                }
                                if (sc >= Number(calForm.threshold_2nd ?? 90)) {
                                  return `🥈 II (${sc}p)`;
                                }
                                if (sc >= Number(calForm.threshold_3rd ?? 85)) {
                                  return `🥉 III (${sc}p)`;
                                }
                                if (sc >= Number(calForm.threshold_mention ?? 80)) {
                                  return `🎖️ M (${sc}p)`;
                                }
                                return `🏅 Cert (${sc}p)`;
                              })()}
                            </a>
                          )}

                          <button
                            type="button"
                            disabled={deletingStudentCode === s.student_code}
                            onClick={() =>
                              handleDeleteStudent(
                                s.student_code,
                                `${s.first_name} ${s.last_name}`
                              )
                            }
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-extrabold border border-rose-200 transition-colors disabled:opacity-50"
                          >
                            <Trash2 className="w-3 h-3" />
                            {deletingStudentCode === s.student_code
                              ? '...'
                              : locale === 'RU'
                              ? 'Удалить'
                              : locale === 'EN'
                              ? 'Delete'
                              : 'Șterge'}
                          </button>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-700">
                        {t.register.gradeLabel} {s.grade}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="px-2 py-0.5 rounded font-bold text-xs bg-slate-100 text-slate-800">
                          {s.exam_language}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs font-semibold text-slate-700">
                        [{s.branch_code}]{' '}
                        {locale === 'RU'
                          ? s.branch_name_ru || s.branch_name_ro
                          : locale === 'EN'
                          ? s.branch_name_en || s.branch_name_ro
                          : s.branch_name_ro}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600">
                        <div className="font-semibold text-slate-800">
                          {s.school_code ? (
                            <span className="inline-block font-mono text-[10px] px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 mr-1">
                              [{String(s.school_code).padStart(2, '0')}]
                            </span>
                          ) : null}
                          {s.school}
                        </div>
                        <div>{s.teacher_name}</div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600">
                        <div className="font-semibold text-slate-800">{s.email}</div>
                        <div>{s.phone}</div>
                        <div className="mt-1">
                          <button
                            type="button"
                            disabled={
                              sendingStudentEmail === `${s.student_code}:send_registration`
                            }
                            onClick={() =>
                              handleSendSingleStudentEmail(s.student_code, 'send_registration')
                            }
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:text-indigo-800 underline"
                          >
                            <Mail className="w-3 h-3" />
                            {sendingStudentEmail === `${s.student_code}:send_registration`
                              ? t.admin.sendingSingleEmail
                              : s.email_sent
                              ? t.admin.resendIdEmailBtn
                              : t.admin.sendIdEmailBtn}
                          </button>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-center space-y-1.5">
                        {s.has_result_pdf ? (
                          <div className="flex flex-col items-center gap-1.5">
                            <a
                              href={`/api/results/${s.student_code}/pdf`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold text-xs hover:bg-emerald-200"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {t.admin.pdfActiveBadge}
                              <ExternalLink className="w-3 h-3 ml-0.5" />
                            </a>

                            {isSuperAdmin && (
                              <button
                                type="button"
                                disabled={
                                  sendingStudentEmail === `${s.student_code}:send_result`
                                }
                                onClick={() =>
                                  handleSendSingleStudentEmail(s.student_code, 'send_result')
                                }
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition-colors ${
                                  s.result_email_sent
                                    ? 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-300'
                                    : 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm'
                                }`}
                              >
                                <Send className="w-3 h-3" />
                                {sendingStudentEmail === `${s.student_code}:send_result`
                                  ? '...'
                                  : s.result_email_sent
                                  ? t.admin.resultEmailSentBadge
                                  : t.admin.sendResultEmailBtn}
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 font-semibold text-xs">
                            {t.admin.pdfPendingBadge}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {students.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-400">
                        {t.admin.noStudentsFound}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* EDIT STUDENT DETAILS MODAL */}
      {editingStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-2xl w-full p-6 sm:p-8 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <div className="text-xs font-extrabold uppercase text-indigo-700">
                  ID: {editingStudent.student_code} • PIN: {editingStudent.access_pin}
                </div>
                <h3 className="text-xl font-extrabold text-slate-900">
                  {locale === 'RU'
                    ? 'Редактирование данных ученика'
                    : locale === 'EN'
                    ? 'Edit Student Details'
                    : 'Editare Date Elev'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingStudent(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEditStudent} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    {t.register.firstName}
                  </label>
                  <input
                    type="text"
                    required
                    value={editFirstName}
                    onChange={(e) => setEditFirstName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    {t.register.lastName}
                  </label>
                  <input
                    type="text"
                    required
                    value={editLastName}
                    onChange={(e) => setEditLastName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    {t.admin.colGrade}
                  </label>
                  <select
                    value={editGrade}
                    onChange={(e) => setEditGrade(Number(e.target.value))}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-bold"
                  >
                    {GRADES.map((g) => (
                      <option key={g} value={g}>
                        {t.register.gradeLabel} {g}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    {t.admin.colLang}
                  </label>
                  <select
                    value={editExamLanguage}
                    onChange={(e) =>
                      setEditExamLanguage(e.target.value as 'RO' | 'RU' | 'EN')
                    }
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-bold"
                  >
                    <option value="RO">RO (Română)</option>
                    <option value="RU">RU (Русский)</option>
                    <option value="EN">EN (English)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    {t.admin.colBranch}
                  </label>
                  <select
                    value={editBranchCode}
                    onChange={(e) => setEditBranchCode(Number(e.target.value))}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-bold"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.code}>
                        [{b.code}] {getBranchName(b)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    {locale === 'RU'
                      ? 'Код школы (01–08)'
                      : locale === 'EN'
                      ? 'School Code (01–08)'
                      : 'Cod Școală (01–08)'}
                  </label>
                  <select
                    value={editSchoolCode}
                    onChange={(e) => {
                      const code = Number(e.target.value);
                      setEditSchoolCode(code);
                      const found = SCHOOL_OPTIONS.find((s) => s.code === code);
                      if (found && code !== 8) {
                        setEditCustomSchool(found.name_ro);
                      }
                      if (found?.maxGrade && editGrade > found.maxGrade) {
                        setEditGrade(3);
                      }
                    }}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold"
                  >
                    {SCHOOL_OPTIONS.map((sch) => (
                      <option key={sch.code} value={sch.code}>
                        [{sch.codeStr}] {sch.name_ro}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    {t.admin.colSchool}
                  </label>
                  <input
                    type="text"
                    required
                    value={editCustomSchool}
                    onChange={(e) => setEditCustomSchool(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    {t.register.teacherName}
                  </label>
                  <input
                    type="text"
                    required
                    value={editTeacherName}
                    onChange={(e) => setEditTeacherName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    {t.register.email}
                  </label>
                  <input
                    type="email"
                    required
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    {t.register.phone}
                  </label>
                  <input
                    type="text"
                    required
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200">
                <label className="block text-xs font-extrabold uppercase text-amber-950 mb-1">
                  {locale === 'RU'
                    ? '🏆 Баллы за экзамен (Score — определяет Диплом I, II, III место / Mențiune / Сертификат)'
                    : locale === 'EN'
                    ? '🏆 Exam Score (Determines 1st, 2nd, 3rd Prize Diploma / Honorable Mention / Certificate)'
                    : '🏆 Punctaj Examen (Determină Diploma de Locul I, II, III / Mențiune / Certificat)'}
                </label>
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Ex: 96.5"
                    value={editScore}
                    onChange={(e) => setEditScore(e.target.value)}
                    className="w-full sm:w-48 px-3.5 py-2 rounded-xl border border-amber-300 bg-white text-sm font-mono font-black text-slate-900"
                  />
                  <span className="text-xs font-extrabold text-amber-900">
                    {(() => {
                      const sc =
                        editScore.trim() === '' ? null : Number(editScore.replace(',', '.'));
                      if (sc === null || isNaN(sc)) {
                        return '🏅 Certificat de Participare (fără punctaj specificat)';
                      }
                      if (sc >= Number(calForm.threshold_1st ?? 95)) {
                        return '🥇 1st Place • Gold Medal (First Prize Diploma)';
                      }
                      if (sc >= Number(calForm.threshold_2nd ?? 90)) {
                        return '🥈 2nd Place • Silver Medal (Second Prize Diploma)';
                      }
                      if (sc >= Number(calForm.threshold_3rd ?? 85)) {
                        return '🥉 3rd Place • Bronze Medal (Third Prize Diploma)';
                      }
                      if (sc >= Number(calForm.threshold_mention ?? 80)) {
                        return '🎖️ Mențiune • Honorable Mention (Diploma & Medal)';
                      }
                      return '🏅 Certificat de Participare';
                    })()}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditingStudent(null)}
                  className="px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs sm:text-sm"
                >
                  {locale === 'RU' ? 'Отмена' : locale === 'EN' ? 'Cancel' : 'Anulează'}
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white font-extrabold text-xs sm:text-sm shadow-sm transition-all"
                >
                  <Save className="w-4 h-4" />
                  {savingEdit
                    ? '...'
                    : locale === 'RU'
                    ? 'Сохранить изменения'
                    : locale === 'EN'
                    ? 'Save Changes'
                    : 'Salvează Modificările'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
