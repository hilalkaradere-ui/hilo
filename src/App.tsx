import { useEffect, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import {
  auth,
  sendEmailVerification,
  signOut,
} from './firebase';
import {
  getOrCreateTeacherProfile,
  loadAllWorkspaceData,
  seedSampleSchoolData,
} from './services/firestoreService';
import {
  CurriculumOutcome,
  ExamAnalysis,
  LessonEvaluation,
  LessonPlan,
  QuestionBank,
  TeacherProfile,
  TimetableSlot,
  UploadedDocument,
  WorkplaceScenario,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthScreen } from './components/AuthScreen';
import { ClassroomTodayView } from './components/ClassroomTodayView';
import { CurriculumTrackerView } from './components/CurriculumTrackerView';
import { LessonPlanView } from './components/LessonPlanView';
import { LessonSurveyView } from './components/LessonSurveyView';
import { AssessmentHubView } from './components/AssessmentHubView';
import { DocumentsCenterView } from './components/DocumentsCenterView';
import {
  BookOpenCheck,
  CalendarCheck,
  ListChecks,
  FileText,
  ClipboardCheck,
  GraduationCap,
  FolderUp,
  LogOut,
  Menu,
  X,
  MailCheck,
  Loader2,
} from 'lucide-react';

type NavTab = 'today' | 'curriculum' | 'plan' | 'survey' | 'assessment' | 'documents';

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'today', label: 'Sınıfa Giriş', icon: CalendarCheck },
  { id: 'curriculum', label: 'Müfredat Takibi', icon: ListChecks },
  { id: 'plan', label: 'Günlük Plan', icon: FileText },
  { id: 'survey', label: 'Ders Sonu Anketi', icon: ClipboardCheck },
  { id: 'assessment', label: 'Soru & Deneme', icon: GraduationCap },
  { id: 'documents', label: 'Belgelerim', icon: FolderUp },
];

function MainWorkspace() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<TeacherProfile | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<NavTab>('today');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeWeek, setActiveWeek] = useState<number>(14);

  // Domain state
  const [timetable, setTimetable] = useState<TimetableSlot[]>([]);
  const [outcomes, setOutcomes] = useState<CurriculumOutcome[]>([]);
  const [lessonPlans, setLessonPlans] = useState<LessonPlan[]>([]);
  const [evaluations, setEvaluations] = useState<LessonEvaluation[]>([]);
  const [scenarios, setScenarios] = useState<WorkplaceScenario[]>([]);
  const [questionBanks, setQuestionBanks] = useState<QuestionBank[]>([]);
  const [examAnalyses, setExamAnalyses] = useState<ExamAnalysis[]>([]);
  const [documents, setDocuments] = useState<UploadedDocument[]>([]);

  // Cross-tab context shortcuts
  const [planContext, setPlanContext] = useState<{
    slot: TimetableSlot;
    outcomes: CurriculumOutcome[];
  } | null>(null);
  const [surveyTarget, setSurveyTarget] = useState<{
    slot: TimetableSlot;
    outcome: CurriculumOutcome;
  } | null>(null);
  const [assessmentInitialTab, setAssessmentInitialTab] = useState<'bank' | 'exam'>('bank');

  // Verification screen state
  const [verifying, setVerifying] = useState(false);
  const [verifyMessage, setVerifyMessage] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setAuthReady(true), 3000);
    const unsub = onAuthStateChanged(
      auth,
      (u) => {
        window.clearTimeout(timer);
        setUser(u);
        setAuthReady(true);
      },
      () => {
        window.clearTimeout(timer);
        setAuthReady(true);
      }
    );
    return () => {
      window.clearTimeout(timer);
      unsub();
    };
  }, []);

  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) return;
    let cancelled = false;

    async function initWorkspace() {
      setLoadingData(true);
      setLoadError(null);
      try {
        const [prof, data] = await Promise.all([
          getOrCreateTeacherProfile({
            uid: user!.uid,
            username: user!.displayName || user!.email?.split('@')[0] || 'Öğretmen',
            email: user!.email || '',
          }),
          loadAllWorkspaceData(user!.uid),
        ]);
        if (cancelled) return;
        setProfile(prof);
        setTimetable(data.timetable);
        setOutcomes(data.outcomes);
        setLessonPlans(data.lessonPlans);
        setEvaluations(data.evaluations);
        setScenarios(data.scenarios);
        setQuestionBanks(data.questionBanks);
        setExamAnalyses(data.examAnalyses);
        setDocuments(data.documents);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Veriler yüklenemedi.');
        }
      } finally {
        if (!cancelled) setLoadingData(false);
      }
    }

    initWorkspace();
    return () => {
      cancelled = true;
    };
  }, [authReady, user?.uid, user?.emailVerified]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-blue-700" />
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  if (!user.emailVerified) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 space-y-5">
          <div className="flex items-center gap-3 text-blue-700">
            <MailCheck className="w-6 h-6" />
            <h1 className="text-xl font-semibold text-slate-900">E-posta Doğrulaması Gerekli</h1>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            <strong>{user.email}</strong> adresine bir doğrulama bağlantısı gönderdik. Güvenliğiniz için veritabanına yazmadan önce e-postanızdaki bağlantıya tıklayın, ardından aşağıdaki butona basın.
          </p>
          {verifyMessage && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700">
              {verifyMessage}
            </div>
          )}
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              disabled={verifying}
              onClick={async () => {
                setVerifying(true);
                setVerifyMessage(null);
                try {
                  await user.reload();
                  if (auth.currentUser?.emailVerified) {
                    setUser({ ...auth.currentUser } as User);
                  } else {
                    setVerifyMessage('Henüz doğrulanmamış görünüyor. Lütfen gelen kutunuzu veya spam klasörünü kontrol edin.');
                  }
                } finally {
                  setVerifying(false);
                }
              }}
              className="w-full py-2.5 px-4 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800"
            >
              Doğruladım, Devam Et
            </button>
            <button
              type="button"
              onClick={async () => {
                await sendEmailVerification(user);
                setVerifyMessage('Doğrulama bağlantısı yeniden gönderildi.');
              }}
              className="w-full py-2 px-4 border border-slate-300 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50"
            >
              Bağlantıyı Tekrar Gönder
            </button>
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="w-full py-2 px-4 text-xs text-slate-500 hover:text-slate-900"
            >
              Farklı Hesapla Giriş Yap
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (loadError) {
    throw new Error(loadError);
  }

  const handleSeedSample = async () => {
    const seeded = await seedSampleSchoolData(user.uid);
    setTimetable((prev) => [...prev, ...seeded.timetable]);
    setOutcomes((prev) => [...prev, ...seeded.outcomes]);
    setScenarios((prev) => [...prev, ...seeded.scenarios]);
    setProfile((prev) => (prev ? { ...prev, demoSeeded: true } : prev));
  };

  const activeNavTitle = NAV_ITEMS.find((n) => n.id === activeTab)?.label || 'DersPusula';

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-white border-r border-slate-200">
        <div className="h-16 px-6 flex items-center gap-2.5 border-b border-slate-200">
          <BookOpenCheck className="w-5 h-5 text-blue-700 shrink-0" />
          <span className="font-display font-bold text-lg text-slate-900 tracking-tight whitespace-nowrap">
            DersPusula
          </span>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-50 text-blue-800'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-blue-700' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 truncate">
              {profile?.username || user.displayName || 'Öğretmen'}
            </div>
            <div className="text-xs text-slate-500 truncate">{user.email}</div>
          </div>
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 hover:text-slate-900 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Oturumu Kapat
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 md:hidden flex">
          <div className="fixed inset-0 bg-slate-900/30" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-64 max-w-full bg-white h-full flex flex-col border-r border-slate-200">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200">
              <span className="font-display font-bold text-base text-slate-900">DersPusula</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg ${
                      isActive ? 'bg-blue-50 text-blue-800' : 'text-slate-600'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200">
              <button
                type="button"
                onClick={() => signOut(auth)}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg"
              >
                <LogOut className="w-3.5 h-3.5" />
                Oturumu Kapat
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 md:pl-64 flex flex-col min-w-0">
        {/* Clean 3-Zone Top Bar */}
        <header className="no-print h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-8 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-2 text-slate-600 hover:text-slate-900"
              aria-label="Menüyü Aç"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-sm font-semibold text-slate-900 whitespace-nowrap truncate">
              {activeNavTitle}
            </span>
          </div>

          <div className="hidden lg:flex items-center gap-2 text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap shrink-0">
            <span>{activeWeek}. Hafta</span>
            <span aria-hidden="true">·</span>
            <span>{timetable.length} Ders Saati</span>
            <span aria-hidden="true">·</span>
            <span>{outcomes.length} Kazanım</span>
          </div>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab(activeTab === 'documents' ? 'today' : 'documents')}
              className="px-4 py-2 bg-blue-700 text-white text-xs font-medium rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
            >
              {activeTab === 'documents' ? 'Sınıfa Gir' : 'Belge Yükle'}
            </button>
          </div>
        </header>

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-8">
          {loadingData ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3 text-sm text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin text-blue-700" />
              <span>Öğretmen çalışma alanınız yükleniyor...</span>
            </div>
          ) : (
            <>
              {activeTab === 'today' && (
                <ClassroomTodayView
                  timetable={timetable}
                  outcomes={outcomes}
                  activeWeek={activeWeek}
                  onChangeWeek={setActiveWeek}
                  onOutcomeUpdated={(updated) =>
                    setOutcomes((prev) => prev.map((o) => (o.id === updated.id ? updated : o)))
                  }
                  onCreatePlanForClass={(slot, slotOutcomes) => {
                    setPlanContext({ slot, outcomes: slotOutcomes });
                    setActiveTab('plan');
                  }}
                  onStartSurveyForClass={(slot, outcome) => {
                    setSurveyTarget({ slot, outcome });
                    setActiveTab('survey');
                  }}
                  onGoToDocuments={() => setActiveTab('documents')}
                />
              )}

              {activeTab === 'curriculum' && (
                <CurriculumTrackerView
                  uid={user.uid}
                  outcomes={outcomes}
                  onOutcomesAdded={(items) =>
                    setOutcomes((prev) =>
                      [...prev, ...items].sort((a, b) => a.weekNumber - b.weekNumber)
                    )
                  }
                  onOutcomeUpdated={(updated) =>
                    setOutcomes((prev) => prev.map((o) => (o.id === updated.id ? updated : o)))
                  }
                  onOutcomeDeleted={(id) =>
                    setOutcomes((prev) => prev.filter((o) => o.id !== id))
                  }
                />
              )}

              {activeTab === 'plan' && (
                <LessonPlanView
                  uid={user.uid}
                  timetable={timetable}
                  outcomes={outcomes}
                  scenarios={scenarios}
                  evaluations={evaluations}
                  savedPlans={lessonPlans}
                  initialClassContext={planContext}
                  onPlanSaved={(p) => setLessonPlans((prev) => [p, ...prev])}
                  onPlanUpdated={(p) =>
                    setLessonPlans((prev) => prev.map((item) => (item.id === p.id ? p : item)))
                  }
                />
              )}

              {activeTab === 'survey' && (
                <LessonSurveyView
                  uid={user.uid}
                  timetable={timetable}
                  outcomes={outcomes}
                  evaluations={evaluations}
                  initialTarget={surveyTarget}
                  onEvaluationSaved={(ev) => setEvaluations((prev) => [ev, ...prev])}
                  onOutcomeUpdated={(updated) =>
                    setOutcomes((prev) => prev.map((o) => (o.id === updated.id ? updated : o)))
                  }
                />
              )}

              {activeTab === 'assessment' && (
                <AssessmentHubView
                  uid={user.uid}
                  outcomes={outcomes}
                  scenarios={scenarios}
                  evaluations={evaluations}
                  questionBanks={questionBanks}
                  examAnalyses={examAnalyses}
                  initialTab={assessmentInitialTab}
                  onQuestionBankSaved={(b) => setQuestionBanks((prev) => [b, ...prev])}
                  onExamAnalysisSaved={(a) => setExamAnalyses((prev) => [a, ...prev])}
                />
              )}

              {activeTab === 'documents' && (
                <DocumentsCenterView
                  uid={user.uid}
                  documents={documents}
                  scenarios={scenarios}
                  hasDemoData={Boolean(profile?.demoSeeded || timetable.length > 0)}
                  onSlotsAdded={(slots) =>
                    setTimetable((prev) =>
                      [...prev, ...slots].sort(
                        (a, b) => a.dayOfWeek - b.dayOfWeek || a.lessonNumber - b.lessonNumber
                      )
                    )
                  }
                  onOutcomesAdded={(items) =>
                    setOutcomes((prev) =>
                      [...prev, ...items].sort((a, b) => a.weekNumber - b.weekNumber)
                    )
                  }
                  onScenarioAdded={(s) => setScenarios((prev) => [s, ...prev])}
                  onScenarioDeleted={(id) =>
                    setScenarios((prev) => prev.filter((s) => s.id !== id))
                  }
                  onDocumentLogged={(d) => setDocuments((prev) => [d, ...prev])}
                  onSeedSample={handleSeedSample}
                  onGoToExamAnalysis={() => {
                    setAssessmentInitialTab('exam');
                    setActiveTab('assessment');
                  }}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainWorkspace />
    </ErrorBoundary>
  );
}
