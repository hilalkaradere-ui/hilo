export type OutcomeStatus = 'planned' | 'in_progress' | 'completed' | 'needs_remediation';
export type MasteryLevel = 'full' | 'partial' | 'remediation';
export type LessonPacing = 'sufficient' | 'too_short' | 'too_long';
export type DocumentCategory = 'timetable' | 'curriculum' | 'scenario' | 'exam_results';

export const FIELD_LIMITS = {
  username: 80,
  email: 160,
  schoolName: 160,
  branch: 80,
  locationContext: 500,
  className: 30,
  gradeLevel: 30,
  subject: 100,
  room: 40,
  unitName: 200,
  outcomeCode: 40,
  outcomeText: 1200,
  teacherNote: 600,
  planTitle: 240,
  warmUp: 2500,
  exploration: 4500,
  practice: 3500,
  assessment: 2500,
  differentiation: 2500,
  difficulties: 1200,
  nextAction: 1200,
  scenarioTitle: 180,
  schoolType: 120,
  provinceDistrict: 140,
  examFormat: 140,
  studentProfile: 2000,
  scenarioRules: 4000,
  fileName: 200,
  extractedSummary: 1000,
  aiSummary: 5000,
  remediationPlan: 5000,
} as const;

export interface TeacherProfile {
  id: string;
  ownerId: string;
  username: string;
  email: string;
  schoolName?: string;
  branch?: string;
  locationContext?: string;
  demoSeeded?: boolean;
}

export interface TimetableSlot {
  id: string;
  ownerId: string;
  dayOfWeek: number; // 1 = Pazartesi .. 7 = Pazar
  lessonNumber: number;
  startTime: string;
  endTime: string;
  className: string;
  gradeLevel: string;
  subject: string;
  room?: string;
}

export interface CurriculumOutcome {
  id: string;
  ownerId: string;
  gradeLevel: string;
  subject: string;
  weekNumber: number;
  unitName: string;
  outcomeCode: string;
  outcomeText: string;
  status: OutcomeStatus;
  completedClasses: string[];
  teacherNote?: string;
}

export interface LessonPlan {
  id: string;
  ownerId: string;
  dateStr: string;
  className: string;
  gradeLevel: string;
  subject: string;
  durationMinutes: number;
  outcomeCodes: string[];
  title: string;
  warmUp: string;
  exploration: string;
  practice: string;
  assessment: string;
  differentiation?: string;
  materials?: string[];
}

export interface LessonEvaluation {
  id: string;
  ownerId: string;
  dateStr: string;
  className: string;
  subject: string;
  outcomeCode: string;
  masteryLevel: MasteryLevel;
  engagementScore: number;
  pacing: LessonPacing;
  difficulties?: string;
  nextAction?: string;
  aiFollowUpAnswers?: string[];
}

export interface WorkplaceScenario {
  id: string;
  ownerId: string;
  title: string;
  schoolType: string;
  provinceDistrict?: string;
  examFormat: string;
  studentProfile?: string;
  scenarioRules: string;
  sourceFileName?: string;
}

export interface GeneratedQuestion {
  id: string;
  outcomeCode: string;
  difficulty: 'Kolay' | 'Orta' | 'Zor' | 'Beceri Temelli';
  questionType: 'Çoktan Seçmeli' | 'Açık Uçlu' | 'Boşluk Doldurma' | 'Doğru/Yanlış';
  stem: string;
  options?: string[];
  correctAnswer: string;
  explanation: string;
  scenarioTag: string;
}

export interface QuestionBank {
  id: string;
  ownerId: string;
  title: string;
  gradeLevel: string;
  subject: string;
  scenarioTitle: string;
  unitScope?: string;
  questions: GeneratedQuestion[];
}

export interface OutcomeBreakdownItem {
  outcomeCode: string;
  outcomeText: string;
  successRate: number;
  commonMistake: string;
  priority: 'Kritik' | 'Destek' | 'Yeterli';
}

export interface ExamAnalysis {
  id: string;
  ownerId: string;
  examTitle: string;
  className: string;
  subject: string;
  dateStr: string;
  studentCount: number;
  averageScore: number;
  outcomeBreakdown: OutcomeBreakdownItem[];
  aiSummary: string;
  remediationPlan: string;
}

export interface UploadedDocument {
  id: string;
  ownerId: string;
  category: DocumentCategory;
  fileName: string;
  fileType: string;
  extractedSummary: string;
  itemCount: number;
}

export function clampStr(value: string | undefined | null, maxLen: number): string {
  return (value ?? '').trim().slice(0, maxLen);
}
