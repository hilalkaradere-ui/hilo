import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from '../firebase';
import {
  TeacherProfile,
  TimetableSlot,
  CurriculumOutcome,
  LessonPlan,
  LessonEvaluation,
  WorkplaceScenario,
  QuestionBank,
  ExamAnalysis,
  UploadedDocument,
  FIELD_LIMITS,
  clampStr,
} from '../types';

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export async function getOrCreateTeacherProfile(params: {
  uid: string;
  username: string;
  email: string;
}): Promise<TeacherProfile> {
  const { uid, username, email } = params;
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return { id: snap.id, ...(snap.data() as Omit<TeacherProfile, 'id'>) };
    }
    const payload = {
      ownerId: uid,
      username: clampStr(username || email.split('@')[0] || 'Öğretmen', FIELD_LIMITS.username),
      email: clampStr(email, FIELD_LIMITS.email),
      schoolName: '',
      branch: '',
      locationContext: '',
      demoSeeded: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return {
      id: uid,
      ownerId: uid,
      username: payload.username,
      email: payload.email,
      schoolName: '',
      branch: '',
      locationContext: '',
      demoSeeded: false,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateTeacherProfile(
  uid: string,
  updates: Partial<Pick<TeacherProfile, 'username' | 'schoolName' | 'branch' | 'locationContext' | 'demoSeeded'>>
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.username !== undefined) payload.username = clampStr(updates.username, FIELD_LIMITS.username);
    if (updates.schoolName !== undefined) payload.schoolName = clampStr(updates.schoolName, FIELD_LIMITS.schoolName);
    if (updates.branch !== undefined) payload.branch = clampStr(updates.branch, FIELD_LIMITS.branch);
    if (updates.locationContext !== undefined) payload.locationContext = clampStr(updates.locationContext, FIELD_LIMITS.locationContext);
    if (updates.demoSeeded !== undefined) payload.demoSeeded = Boolean(updates.demoSeeded);
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

async function listOwnedCollection<T>(collectionName: string, uid: string, maxItems = 150): Promise<T[]> {
  try {
    const q = query(
      collection(db, collectionName),
      where('ownerId', '==', uid),
      limit(maxItems)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) } as T));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, collectionName);
  }
}

export async function loadAllWorkspaceData(uid: string) {
  const [
    timetable,
    outcomes,
    lessonPlans,
    evaluations,
    scenarios,
    questionBanks,
    examAnalyses,
    documents,
  ] = await Promise.all([
    listOwnedCollection<TimetableSlot>('timetableSlots', uid, 100),
    listOwnedCollection<CurriculumOutcome>('curriculumOutcomes', uid, 200),
    listOwnedCollection<LessonPlan>('lessonPlans', uid, 80),
    listOwnedCollection<LessonEvaluation>('lessonEvaluations', uid, 100),
    listOwnedCollection<WorkplaceScenario>('workplaceScenarios', uid, 30),
    listOwnedCollection<QuestionBank>('questionBanks', uid, 40),
    listOwnedCollection<ExamAnalysis>('examAnalyses', uid, 40),
    listOwnedCollection<UploadedDocument>('uploadedDocuments', uid, 50),
  ]);

  return {
    timetable: timetable.sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.lessonNumber - b.lessonNumber),
    outcomes: outcomes.sort((a, b) => a.weekNumber - b.weekNumber || a.outcomeCode.localeCompare(b.outcomeCode)),
    lessonPlans,
    evaluations,
    scenarios,
    questionBanks,
    examAnalyses,
    documents,
  };
}

export async function saveTimetableBatch(
  uid: string,
  slots: Array<Omit<TimetableSlot, 'id' | 'ownerId'>>
): Promise<TimetableSlot[]> {
  try {
    const created: TimetableSlot[] = [];
    const batch = writeBatch(db);
    for (const s of slots.slice(0, 60)) {
      const id = makeId('slot');
      const ref = doc(db, 'timetableSlots', id);
      const item = {
        ownerId: uid,
        dayOfWeek: Math.min(Math.max(Math.round(s.dayOfWeek), 1), 7),
        lessonNumber: Math.min(Math.max(Math.round(s.lessonNumber), 1), 12),
        startTime: clampStr(s.startTime, 10) || '08:30',
        endTime: clampStr(s.endTime, 10) || '09:10',
        className: clampStr(s.className, FIELD_LIMITS.className) || '8-A',
        gradeLevel: clampStr(s.gradeLevel, FIELD_LIMITS.gradeLevel) || '8. Sınıf',
        subject: clampStr(s.subject, FIELD_LIMITS.subject) || 'Ders',
        room: clampStr(s.room, FIELD_LIMITS.room),
      };
      batch.set(ref, { ...item, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      created.push({ id, ...item });
    }
    await batch.commit();
    return created;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'timetableSlots');
  }
}

export async function deleteTimetableSlot(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'timetableSlots', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `timetableSlots/${id}`);
  }
}

export async function saveOutcomesBatch(
  uid: string,
  outcomes: Array<Omit<CurriculumOutcome, 'id' | 'ownerId'>>
): Promise<CurriculumOutcome[]> {
  try {
    const created: CurriculumOutcome[] = [];
    const chunkSize = 40;
    for (let i = 0; i < outcomes.length; i += chunkSize) {
      const chunk = outcomes.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const o of chunk) {
        const id = makeId('out');
        const ref = doc(db, 'curriculumOutcomes', id);
        const item = {
          ownerId: uid,
          gradeLevel: clampStr(o.gradeLevel, FIELD_LIMITS.gradeLevel) || '8. Sınıf',
          subject: clampStr(o.subject, FIELD_LIMITS.subject) || 'Matematik',
          weekNumber: Math.min(Math.max(Math.round(o.weekNumber), 1), 45),
          unitName: clampStr(o.unitName, FIELD_LIMITS.unitName) || 'Ünite',
          outcomeCode: clampStr(o.outcomeCode, FIELD_LIMITS.outcomeCode) || 'K.1',
          outcomeText: clampStr(o.outcomeText, FIELD_LIMITS.outcomeText) || 'Kazanım',
          status: o.status || 'planned',
          completedClasses: (o.completedClasses || []).slice(0, 25).map((c) => clampStr(c, 30)),
          teacherNote: clampStr(o.teacherNote, FIELD_LIMITS.teacherNote),
        };
        batch.set(ref, { ...item, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
        created.push({ id, ...item });
      }
      await batch.commit();
    }
    return created;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'curriculumOutcomes');
  }
}

export async function updateOutcomeProgress(
  id: string,
  updates: Pick<CurriculumOutcome, 'status' | 'completedClasses' | 'teacherNote'>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'curriculumOutcomes', id), {
      status: updates.status,
      completedClasses: (updates.completedClasses || []).slice(0, 25).map((c) => clampStr(c, 30)),
      teacherNote: clampStr(updates.teacherNote, FIELD_LIMITS.teacherNote),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `curriculumOutcomes/${id}`);
  }
}

export async function deleteCurriculumOutcome(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'curriculumOutcomes', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `curriculumOutcomes/${id}`);
  }
}

export async function saveLessonPlan(
  uid: string,
  plan: Omit<LessonPlan, 'id' | 'ownerId'>
): Promise<LessonPlan> {
  const id = makeId('plan');
  try {
    const item = {
      ownerId: uid,
      dateStr: clampStr(plan.dateStr, 20),
      className: clampStr(plan.className, FIELD_LIMITS.className),
      gradeLevel: clampStr(plan.gradeLevel, FIELD_LIMITS.gradeLevel),
      subject: clampStr(plan.subject, FIELD_LIMITS.subject),
      durationMinutes: Math.min(Math.max(Math.round(plan.durationMinutes), 10), 240),
      outcomeCodes: (plan.outcomeCodes || []).slice(0, 15).map((c) => clampStr(c, 40)),
      title: clampStr(plan.title, FIELD_LIMITS.planTitle) || 'Günlük Ders Planı',
      warmUp: clampStr(plan.warmUp, FIELD_LIMITS.warmUp),
      exploration: clampStr(plan.exploration, FIELD_LIMITS.exploration),
      practice: clampStr(plan.practice, FIELD_LIMITS.practice),
      assessment: clampStr(plan.assessment, FIELD_LIMITS.assessment),
      differentiation: clampStr(plan.differentiation, FIELD_LIMITS.differentiation),
      materials: (plan.materials || []).slice(0, 20).map((m) => clampStr(m, 120)),
    };
    await setDoc(doc(db, 'lessonPlans', id), {
      ...item,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id, ...item };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `lessonPlans/${id}`);
  }
}

export async function updateLessonPlan(
  id: string,
  updates: Partial<Omit<LessonPlan, 'id' | 'ownerId' | 'dateStr' | 'className' | 'gradeLevel' | 'subject'>>
): Promise<void> {
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.title !== undefined) payload.title = clampStr(updates.title, FIELD_LIMITS.planTitle);
    if (updates.warmUp !== undefined) payload.warmUp = clampStr(updates.warmUp, FIELD_LIMITS.warmUp);
    if (updates.exploration !== undefined) payload.exploration = clampStr(updates.exploration, FIELD_LIMITS.exploration);
    if (updates.practice !== undefined) payload.practice = clampStr(updates.practice, FIELD_LIMITS.practice);
    if (updates.assessment !== undefined) payload.assessment = clampStr(updates.assessment, FIELD_LIMITS.assessment);
    if (updates.differentiation !== undefined) payload.differentiation = clampStr(updates.differentiation, FIELD_LIMITS.differentiation);
    if (updates.materials !== undefined) payload.materials = updates.materials.slice(0, 20).map((m) => clampStr(m, 120));
    if (updates.durationMinutes !== undefined) payload.durationMinutes = Math.min(Math.max(Math.round(updates.durationMinutes), 10), 240);
    if (updates.outcomeCodes !== undefined) payload.outcomeCodes = updates.outcomeCodes.slice(0, 15).map((c) => clampStr(c, 40));
    await updateDoc(doc(db, 'lessonPlans', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `lessonPlans/${id}`);
  }
}

export async function saveLessonEvaluation(
  uid: string,
  evalData: Omit<LessonEvaluation, 'id' | 'ownerId'>
): Promise<LessonEvaluation> {
  const id = makeId('eval');
  try {
    const item = {
      ownerId: uid,
      dateStr: clampStr(evalData.dateStr, 20),
      className: clampStr(evalData.className, FIELD_LIMITS.className),
      subject: clampStr(evalData.subject, FIELD_LIMITS.subject),
      outcomeCode: clampStr(evalData.outcomeCode, FIELD_LIMITS.outcomeCode),
      masteryLevel: evalData.masteryLevel,
      engagementScore: Math.min(Math.max(Math.round(evalData.engagementScore), 1), 5),
      pacing: evalData.pacing,
      difficulties: clampStr(evalData.difficulties, FIELD_LIMITS.difficulties),
      nextAction: clampStr(evalData.nextAction, FIELD_LIMITS.nextAction),
      aiFollowUpAnswers: (evalData.aiFollowUpAnswers || []).slice(0, 10).map((a) => clampStr(a, 500)),
    };
    await setDoc(doc(db, 'lessonEvaluations', id), {
      ...item,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id, ...item };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `lessonEvaluations/${id}`);
  }
}

export async function saveWorkplaceScenario(
  uid: string,
  scenario: Omit<WorkplaceScenario, 'id' | 'ownerId'>
): Promise<WorkplaceScenario> {
  const id = makeId('scen');
  try {
    const item = {
      ownerId: uid,
      title: clampStr(scenario.title, FIELD_LIMITS.scenarioTitle) || 'Görev Yeri Senaryosu',
      schoolType: clampStr(scenario.schoolType, FIELD_LIMITS.schoolType) || 'Devlet Ortaokulu',
      provinceDistrict: clampStr(scenario.provinceDistrict, FIELD_LIMITS.provinceDistrict),
      examFormat: clampStr(scenario.examFormat, FIELD_LIMITS.examFormat) || 'MEB Ortak Sınav Senaryosu',
      studentProfile: clampStr(scenario.studentProfile, FIELD_LIMITS.studentProfile),
      scenarioRules: clampStr(scenario.scenarioRules, FIELD_LIMITS.scenarioRules) || 'MEB kazanım odaklı ölçme.',
      sourceFileName: clampStr(scenario.sourceFileName, FIELD_LIMITS.fileName),
    };
    await setDoc(doc(db, 'workplaceScenarios', id), {
      ...item,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id, ...item };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `workplaceScenarios/${id}`);
  }
}

export async function deleteWorkplaceScenario(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'workplaceScenarios', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `workplaceScenarios/${id}`);
  }
}

export async function saveQuestionBank(
  uid: string,
  bank: Omit<QuestionBank, 'id' | 'ownerId'>
): Promise<QuestionBank> {
  const id = makeId('qbank');
  try {
    const item = {
      ownerId: uid,
      title: clampStr(bank.title, FIELD_LIMITS.scenarioTitle) || 'Soru Bankası',
      gradeLevel: clampStr(bank.gradeLevel, FIELD_LIMITS.gradeLevel),
      subject: clampStr(bank.subject, FIELD_LIMITS.subject),
      scenarioTitle: clampStr(bank.scenarioTitle, FIELD_LIMITS.scenarioTitle) || 'Standart Senaryo',
      unitScope: clampStr(bank.unitScope, 240),
      questions: bank.questions.slice(0, 30),
    };
    await setDoc(doc(db, 'questionBanks', id), {
      ...item,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id, ...item };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `questionBanks/${id}`);
  }
}

export async function saveExamAnalysis(
  uid: string,
  analysis: Omit<ExamAnalysis, 'id' | 'ownerId'>
): Promise<ExamAnalysis> {
  const id = makeId('exam');
  try {
    const item = {
      ownerId: uid,
      examTitle: clampStr(analysis.examTitle, FIELD_LIMITS.scenarioTitle) || 'Deneme Analizi',
      className: clampStr(analysis.className, FIELD_LIMITS.className),
      subject: clampStr(analysis.subject, FIELD_LIMITS.subject),
      dateStr: clampStr(analysis.dateStr, 20),
      studentCount: Math.min(Math.max(Math.round(analysis.studentCount), 1), 500),
      averageScore: Number(analysis.averageScore) || 0,
      outcomeBreakdown: (analysis.outcomeBreakdown || []).slice(0, 35),
      aiSummary: clampStr(analysis.aiSummary, FIELD_LIMITS.aiSummary),
      remediationPlan: clampStr(analysis.remediationPlan, FIELD_LIMITS.remediationPlan),
    };
    await setDoc(doc(db, 'examAnalyses', id), {
      ...item,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id, ...item };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `examAnalyses/${id}`);
  }
}

export async function logUploadedDocument(
  uid: string,
  docMeta: Omit<UploadedDocument, 'id' | 'ownerId'>
): Promise<UploadedDocument> {
  const id = makeId('doc');
  try {
    const item = {
      ownerId: uid,
      category: docMeta.category,
      fileName: clampStr(docMeta.fileName, FIELD_LIMITS.fileName),
      fileType: clampStr(docMeta.fileType, 80),
      extractedSummary: clampStr(docMeta.extractedSummary, FIELD_LIMITS.extractedSummary),
      itemCount: Math.min(Math.max(Math.round(docMeta.itemCount), 0), 1000),
    };
    await setDoc(doc(db, 'uploadedDocuments', id), {
      ...item,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id, ...item };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `uploadedDocuments/${id}`);
  }
}

/**
 * Guarded single-action demo seeding (<= 10 documents total) triggered only when teacher clicks
 * "Örnek Okul Verisi Yükle".
 */
export async function seedSampleSchoolData(uid: string): Promise<{
  timetable: TimetableSlot[];
  outcomes: CurriculumOutcome[];
  scenarios: WorkplaceScenario[];
}> {
  if (!auth.currentUser) {
    throw new Error('Oturum doğrulanmadı.');
  }
  const todayDow = new Date().getDay();
  const activeDay = todayDow >= 1 && todayDow <= 5 ? todayDow : 1;
  const secondDay = activeDay === 5 ? 1 : activeDay + 1;

  const sampleSlots: Array<Omit<TimetableSlot, 'id' | 'ownerId'>> = [
    {
      dayOfWeek: activeDay,
      lessonNumber: 1,
      startTime: '08:30',
      endTime: '09:10',
      className: '8-A',
      gradeLevel: '8. Sınıf',
      subject: 'Matematik',
      room: '204',
    },
    {
      dayOfWeek: activeDay,
      lessonNumber: 2,
      startTime: '09:20',
      endTime: '10:00',
      className: '8-A',
      gradeLevel: '8. Sınıf',
      subject: 'Matematik',
      room: '204',
    },
    {
      dayOfWeek: activeDay,
      lessonNumber: 4,
      startTime: '11:00',
      endTime: '11:40',
      className: '7-B',
      gradeLevel: '7. Sınıf',
      subject: 'Matematik',
      room: '108',
    },
    {
      dayOfWeek: secondDay,
      lessonNumber: 3,
      startTime: '10:10',
      endTime: '10:50',
      className: '8-B',
      gradeLevel: '8. Sınıf',
      subject: 'Matematik',
      room: '206',
    },
  ];

  // Current week estimate (MEB calendar starts mid-Sept)
  const sampleOutcomes: Array<Omit<CurriculumOutcome, 'id' | 'ownerId'>> = [
    {
      gradeLevel: '8. Sınıf',
      subject: 'Matematik',
      weekNumber: 14,
      unitName: '3. Ünite: Basit Olayların Olma Olasılığı & Cebirsel İfadeler',
      outcomeCode: 'M.8.5.1.1',
      outcomeText: 'Bir olaya ait olası durumları belirler; daha fazla, eşit, daha az olasılıklı olayları ayırt eder.',
      status: 'completed',
      completedClasses: ['8-A'],
      teacherNote: 'Günlük yaşam örnekleri (torbadan top çekme, zar) ile hızlı kavrandı.',
    },
    {
      gradeLevel: '8. Sınıf',
      subject: 'Matematik',
      weekNumber: 14,
      unitName: '3. Ünite: Basit Olayların Olma Olasılığı & Cebirsel İfadeler',
      outcomeCode: 'M.8.2.1.1',
      outcomeText: 'Basit cebirsel ifadeleri anlar ve farklı biçimlerde yazar.',
      status: 'in_progress',
      completedClasses: [],
      teacherNote: 'Bugünkü derste modelleme ve çevre hesaplama etkinlikleri yapılacak.',
    },
    {
      gradeLevel: '8. Sınıf',
      subject: 'Matematik',
      weekNumber: 15,
      unitName: '3. Ünite: Basit Olayların Olma Olasılığı & Cebirsel İfadeler',
      outcomeCode: 'M.8.2.1.2',
      outcomeText: 'Cebirsel ifadelerin çarpımını yapar ve özdeşlikleri modellerle açıklar.',
      status: 'planned',
      completedClasses: [],
      teacherNote: '',
    },
    {
      gradeLevel: '7. Sınıf',
      subject: 'Matematik',
      weekNumber: 14,
      unitName: '3. Ünite: Cebirsel İfadeler ve Eşitlik - Denklem',
      outcomeCode: 'M.7.2.1.1',
      outcomeText: 'Cebirsel ifadelerle toplama ve çıkarma işlemleri yapar.',
      status: 'in_progress',
      completedClasses: [],
      teacherNote: 'İşaret hatası yapan öğrenciler için renkli kart etkinliği planlandı.',
    },
  ];

  const sampleScenario: Omit<WorkplaceScenario, 'id' | 'ownerId'> = {
    title: 'İlçe Zümre 1. Dönem 2. Ortak Sınav Senaryosu (Senaryo-2)',
    schoolType: 'Devlet Ortaokulu (32 Kişilik Sınıflar)',
    provinceDistrict: 'Merkez İlçe / Anadolu',
    examFormat: 'LGS Tarzı Beceri Temelli + MEB Açık Uçlu Karma (10 Soru)',
    studentProfile: 'Temel işlem becerisi orta düzeyde, uzun paragraflı yeni nesil problemlerde kademeli ipucuna ihtiyaç duyan sınıf profili.',
    scenarioRules: '1) Her kazanımdan en az 2 soru yer alır: 1 temel kavrama (açık uçlu veya kısa yanıtlı), 1 günlük yaşam bağlamlı beceri temelli çoktan seçmeli soru. 2) Hesaplamalarda tam sayı sadeleşmesi gözetilir. 3) Ders sonu anketinde zorlanıldığı belirtilen cebirsel ifade ve olasılık alt başlıklarına ek pekiştirme sorusu eklenir.',
    sourceFileName: 'Ornek_Zümre_Senaryosu.txt',
  };

  const [timetable, outcomes, savedScenario] = await Promise.all([
    saveTimetableBatch(uid, sampleSlots),
    saveOutcomesBatch(uid, sampleOutcomes),
    saveWorkplaceScenario(uid, sampleScenario),
  ]);

  await updateTeacherProfile(uid, { demoSeeded: true, branch: 'Matematik', schoolName: 'Örnek Cumhuriyet Ortaokulu' });

  return {
    timetable,
    outcomes,
    scenarios: [savedScenario],
  };
}
