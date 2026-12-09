import {
  CurriculumOutcome,
  DocumentCategory,
  GeneratedQuestion,
  LessonEvaluation,
  OutcomeBreakdownItem,
  TimetableSlot,
  WorkplaceScenario,
} from '../types';

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    if (res.status === 404 || res.status === 405) {
      throw new Error(
        'Yapay zeka belge ayrıştırma ve üretim servisi yalnızca tam sunucu (Node/Express) ortamında çalışır. Statik GitHub Pages üzerinde manuel ders/kazanım ekleme, müfredat takibi, ders sonu anketi ve örnek veri özelliklerini doğrudan kullanabilirsiniz.'
      );
    }
    throw new Error(`Sunucudan beklenmeyen yanıt alındı (${res.status}).`);
  }
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || `Sunucu hatası (${res.status})`);
  }
  return data as T;
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Dosya okunamadı.'));
    reader.readAsDataURL(file);
  });
}

export async function parseUploadedDocument(params: {
  category: DocumentCategory;
  fileName?: string;
  mimeType?: string;
  base64Data?: string;
  rawText?: string;
}): Promise<{
  summary: string;
  slots?: Array<Omit<TimetableSlot, 'id' | 'ownerId'>>;
  outcomes?: Array<Omit<CurriculumOutcome, 'id' | 'ownerId' | 'status' | 'completedClasses'>>;
  scenario?: Omit<WorkplaceScenario, 'id' | 'ownerId'>;
}> {
  return postJson('/api/parse-document', params);
}

export async function generateDailyLessonPlan(params: {
  className: string;
  gradeLevel: string;
  subject: string;
  durationMinutes: number;
  dateStr: string;
  outcomes: CurriculumOutcome[];
  scenario?: WorkplaceScenario;
  recentEvaluations: LessonEvaluation[];
}): Promise<{
  title: string;
  warmUp: string;
  exploration: string;
  practice: string;
  assessment: string;
  differentiation: string;
  materials: string[];
}> {
  return postJson('/api/generate-lesson-plan', params);
}

export async function generateTailoredSurveyQuestions(params: {
  className: string;
  subject: string;
  outcomeCode: string;
  outcomeText: string;
  lessonTitle?: string;
}): Promise<{ questions: string[] }> {
  return postJson('/api/generate-survey-questions', params);
}

export async function generateScenarioQuestionBank(params: {
  gradeLevel: string;
  subject: string;
  unitScope: string;
  outcomes: CurriculumOutcome[];
  scenario?: WorkplaceScenario;
  evaluations: LessonEvaluation[];
  questionCount: number;
  difficultyMix: string;
  questionTypes: string[];
}): Promise<{ title: string; questions: GeneratedQuestion[] }> {
  return postJson('/api/generate-question-bank', params);
}

export async function analyzeMockExam(params: {
  examTitle: string;
  className: string;
  subject: string;
  dateStr: string;
  rawResultsText?: string;
  base64Data?: string;
  mimeType?: string;
  fileName?: string;
  outcomes: CurriculumOutcome[];
  scenario?: WorkplaceScenario;
}): Promise<{
  studentCount: number;
  averageScore: number;
  outcomeBreakdown: OutcomeBreakdownItem[];
  aiSummary: string;
  remediationPlan: string;
}> {
  return postJson('/api/analyze-exam', params);
}
