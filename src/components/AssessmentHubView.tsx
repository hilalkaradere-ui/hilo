import React, { useMemo, useState } from 'react';
import {
  CurriculumOutcome,
  ExamAnalysis,
  LessonEvaluation,
  QuestionBank,
  WorkplaceScenario,
} from '../types';
import {
  analyzeMockExam,
  fileToBase64,
  generateScenarioQuestionBank,
} from '../services/apiService';
import { saveExamAnalysis, saveQuestionBank } from '../services/firestoreService';
import {
  Sparkles,
  Printer,
  Upload,
  Loader2,
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
  Eye,
  EyeOff,
} from 'lucide-react';

interface AssessmentHubViewProps {
  uid: string;
  outcomes: CurriculumOutcome[];
  scenarios: WorkplaceScenario[];
  evaluations: LessonEvaluation[];
  questionBanks: QuestionBank[];
  examAnalyses: ExamAnalysis[];
  initialTab?: 'bank' | 'exam';
  onQuestionBankSaved: (bank: QuestionBank) => void;
  onExamAnalysisSaved: (analysis: ExamAnalysis) => void;
}

export function AssessmentHubView({
  uid,
  outcomes,
  scenarios,
  evaluations,
  questionBanks,
  examAnalyses,
  initialTab = 'bank',
  onQuestionBankSaved,
  onExamAnalysisSaved,
}: AssessmentHubViewProps) {
  const [activeTab, setActiveTab] = useState<'bank' | 'exam'>(initialTab);

  // Question Bank state
  const gradeOptions = useMemo(
    () => Array.from(new Set(outcomes.map((o) => o.gradeLevel))),
    [outcomes]
  );
  const [selectedGrade, setSelectedGrade] = useState<string>(gradeOptions[0] || '8. Sınıf');
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(scenarios[0]?.id || '');
  const [questionCount, setQuestionCount] = useState<number>(8);
  const [difficultyMix, setDifficultyMix] = useState<string>('Dengeli (Kolay %25, Orta %45, Beceri Temelli %30)');
  const [questionTypes, setQuestionTypes] = useState<string[]>(['Çoktan Seçmeli', 'Açık Uçlu']);
  const [selectedOutcomeIds, setSelectedOutcomeIds] = useState<string[]>([]);
  const [activeBank, setActiveBank] = useState<QuestionBank | null>(questionBanks[0] || null);
  const [showAnswers, setShowAnswers] = useState<boolean>(true);
  const [generatingBank, setGeneratingBank] = useState(false);

  // Exam Analysis state
  const [examTitle, setExamTitle] = useState('1. Dönem Sonu Kazanım Değerlendirme Denemesi');
  const [examClassName, setExamClassName] = useState('8-A');
  const [examSubject, setExamSubject] = useState('Matematik');
  const [rawResultsText, setRawResultsText] = useState('');
  const [examFile, setExamFile] = useState<File | null>(null);
  const [analyzingExam, setAnalyzingExam] = useState(false);
  const [activeAnalysis, setActiveAnalysis] = useState<ExamAnalysis | null>(examAnalyses[0] || null);

  const [error, setError] = useState<string | null>(null);

  const gradeOutcomes = useMemo(
    () => outcomes.filter((o) => o.gradeLevel === selectedGrade),
    [outcomes, selectedGrade]
  );

  const toggleType = (t: string) => {
    setQuestionTypes((prev) =>
      prev.includes(t) ? (prev.length > 1 ? prev.filter((x) => x !== t) : prev) : [...prev, t]
    );
  };

  const handleGenerateBank = async () => {
    const picked = gradeOutcomes.filter((o) => selectedOutcomeIds.includes(o.id));
    const scopeOutcomes = picked.length > 0 ? picked : gradeOutcomes;
    if (scopeOutcomes.length === 0) {
      setError('Soru bankası oluşturmak için önce müfredat kazanımları yüklemelisiniz.');
      return;
    }

    setError(null);
    setGeneratingBank(true);
    try {
      const scenario = scenarios.find((s) => s.id === selectedScenarioId);
      const subject = scopeOutcomes[0].subject;
      const unitScope = Array.from(new Set(scopeOutcomes.map((o) => o.unitName))).join(' / ').slice(0, 200);

      const generated = await generateScenarioQuestionBank({
        gradeLevel: selectedGrade,
        subject,
        unitScope,
        outcomes: scopeOutcomes,
        scenario,
        evaluations,
        questionCount,
        difficultyMix,
        questionTypes,
      });

      const saved = await saveQuestionBank(uid, {
        title: generated.title,
        gradeLevel: selectedGrade,
        subject,
        scenarioTitle: scenario?.title || 'Genel MEB Senaryosu',
        unitScope,
        questions: generated.questions,
      });
      setActiveBank(saved);
      onQuestionBankSaved(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Soru bankası üretilemedi.');
    } finally {
      setGeneratingBank(false);
    }
  };

  const handleAnalyzeExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!examFile && !rawResultsText.trim()) {
      setError('Lütfen deneme sonuç dosyasını yükleyin veya sonuç verisini metin olarak yapıştırın.');
      return;
    }
    setError(null);
    setAnalyzingExam(true);
    try {
      const base64Data = examFile ? await fileToBase64(examFile) : undefined;
      const scenario = scenarios.find((s) => s.id === selectedScenarioId);
      const dateStr = new Date().toISOString().slice(0, 10);

      const result = await analyzeMockExam({
        examTitle,
        className: examClassName,
        subject: examSubject,
        dateStr,
        rawResultsText,
        base64Data,
        mimeType: examFile?.type,
        fileName: examFile?.name,
        outcomes,
        scenario,
      });

      const saved = await saveExamAnalysis(uid, {
        examTitle,
        className: examClassName,
        subject: examSubject,
        dateStr,
        studentCount: result.studentCount,
        averageScore: result.averageScore,
        outcomeBreakdown: result.outcomeBreakdown,
        aiSummary: result.aiSummary,
        remediationPlan: result.remediationPlan,
      });
      setActiveAnalysis(saved);
      onExamAnalysisSaved(saved);
      setExamFile(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Deneme analizi yapılamadı.');
    } finally {
      setAnalyzingExam(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
            Senaryo Tabanlı Soru Bankası ve Deneme Analizi
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Müfredat sonunda görev yeri senaryonuza ve ders sonu geri bildirimlerinize göre soru bankası üretin, deneme sonuçlarını kazanım bazlı analiz edin.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveTab('bank');
              setError(null);
            }}
            className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'bank' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Soru Bankası Üretici
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('exam');
              setError(null);
            }}
            className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'exam' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Deneme ve Kazanım Analizi
          </button>
        </div>
      </div>

      {error && (
        <div className="no-print p-3.5 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2.5 text-xs text-red-800">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {activeTab === 'bank' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Generator Settings */}
          <div className="no-print lg:col-span-4 space-y-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <h2 className="text-sm font-semibold text-slate-900">Soru Bankası Kriterleri</h2>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Sınıf Düzeyi</label>
                <select
                  value={selectedGrade}
                  onChange={(e) => {
                    setSelectedGrade(e.target.value);
                    setSelectedOutcomeIds([]);
                  }}
                  className="w-full p-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {gradeOptions.length > 0 ? (
                    gradeOptions.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))
                  ) : (
                    <option value="8. Sınıf">8. Sınıf</option>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Görev Yeri Senaryosu
                </label>
                <select
                  value={selectedScenarioId}
                  onChange={(e) => setSelectedScenarioId(e.target.value)}
                  className="w-full p-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  {scenarios.length === 0 && <option value="">Standart MEB Senaryosu</option>}
                  {scenarios.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Soru Sayısı</label>
                  <select
                    value={questionCount}
                    onChange={(e) => setQuestionCount(Number(e.target.value))}
                    className="w-full p-2 text-xs font-mono border border-slate-300 rounded-lg bg-white"
                  >
                    <option value={5}>5 Soru</option>
                    <option value={8}>8 Soru</option>
                    <option value={12}>12 Soru</option>
                    <option value={16}>16 Soru</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Zorluk Dengesi</label>
                  <select
                    value={difficultyMix}
                    onChange={(e) => setDifficultyMix(e.target.value)}
                    className="w-full p-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Dengeli (Kolay %25, Orta %45, Beceri Temelli %30)">Dengeli Karma</option>
                    <option value="Temel Kavrama Ağırlıklı (Kolay-Orta)">Temel Destek</option>
                    <option value="LGS/YKS Beceri Temelli Ağırlıklı">Beceri Temelli</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Soru Tipleri</label>
                <div className="flex flex-wrap gap-2">
                  {['Çoktan Seçmeli', 'Açık Uçlu', 'Boşluk Doldurma', 'Doğru/Yanlış'].map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => toggleType(t)}
                      className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                        questionTypes.includes(t)
                          ? 'bg-blue-700 text-white border-blue-700'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Kapsanacak Kazanımlar (Boş bırakılırsa tümü alınır)
                </label>
                <div className="max-h-40 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
                  {gradeOutcomes.map((o) => (
                    <label key={o.id} className="flex items-start gap-2 p-2 text-xs cursor-pointer hover:bg-slate-50">
                      <input
                        type="checkbox"
                        checked={selectedOutcomeIds.includes(o.id)}
                        onChange={() =>
                          setSelectedOutcomeIds((prev) =>
                            prev.includes(o.id) ? prev.filter((x) => x !== o.id) : [...prev, o.id]
                          )
                        }
                        className="mt-0.5"
                      />
                      <span>
                        <strong className="font-mono">{o.outcomeCode}</strong> — {o.outcomeText.slice(0, 75)}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={handleGenerateBank}
                disabled={generatingBank}
                className="w-full py-2.5 px-4 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800 inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {generatingBank ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Sorular Hazırlanıyor...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Senaryoya Göre Soru Bankası Üret
                  </>
                )}
              </button>
            </div>

            {questionBanks.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <h3 className="text-sm font-semibold text-slate-900 mb-3">Önceki Soru Bankaları</h3>
                <div className="divide-y divide-slate-100">
                  {questionBanks.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setActiveBank(b)}
                      className={`w-full text-left py-2.5 px-2 rounded-md text-xs transition-colors ${
                        activeBank?.id === b.id ? 'bg-blue-50 text-blue-900' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="font-medium truncate">{b.title}</div>
                      <div className="text-slate-500 font-mono tabular-nums mt-0.5">
                        {b.gradeLevel} · {b.questions.length} soru
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right: Question Bank Paper */}
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
            {!activeBank ? (
              <div className="py-14 text-center text-sm text-slate-500">
                Soldaki panelden senaryonuzu seçip soru bankası oluşturun.
              </div>
            ) : (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 pb-5">
                  <div>
                    <div className="text-xs font-mono text-blue-700 mb-1">
                      {activeBank.gradeLevel} · {activeBank.subject} · {activeBank.scenarioTitle}
                    </div>
                    <h2 className="text-xl font-semibold text-slate-900">{activeBank.title}</h2>
                  </div>

                  <div className="no-print flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowAnswers(!showAnswers)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 text-xs font-medium rounded-lg hover:bg-slate-50"
                    >
                      {showAnswers ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      {showAnswers ? 'Cevapları Gizle' : 'Cevapları Göster'}
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Yazdır
                    </button>
                  </div>
                </div>

                <div className="divide-y divide-slate-200">
                  {(activeBank.questions || []).map((q, index) => (
                    <div key={q.id || index} className="py-5 first:pt-0 space-y-3">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono font-semibold text-slate-900">
                          Soru {index + 1}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-blue-700">{q.outcomeCode}</span>
                        <span aria-hidden="true">·</span>
                        <span>{q.difficulty}</span>
                        <span aria-hidden="true">·</span>
                        <span>{q.questionType}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-slate-600">{q.scenarioTag}</span>
                      </div>

                      <p className="text-sm text-slate-900 leading-relaxed whitespace-pre-line font-medium">
                        {q.stem}
                      </p>

                      {q.options && q.options.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pl-2">
                          {q.options.map((opt, oi) => (
                            <div key={oi} className="text-sm text-slate-700">
                              {opt}
                            </div>
                          ))}
                        </div>
                      )}

                      {showAnswers && (
                        <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1">
                          <div className="font-semibold text-emerald-800">
                            Doğru Yanıt: {q.correctAnswer}
                          </div>
                          <div className="text-slate-700 leading-relaxed">{q.explanation}</div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* TAB 2: MOCK EXAM ANALYSIS */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="no-print lg:col-span-4 space-y-5">
            <form onSubmit={handleAnalyzeExam} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">Deneme Sonuçlarını Yükle</h2>
                <button
                  type="button"
                  onClick={() =>
                    setRawResultsText(
                      'Sınıf: 8-A (30 Öğrenci) | Ortalama: 68.4\nM.8.5.1.1 (Olasılık): 25/30 doğru (%83) - Yaygın hata: eş olasılıklı durumları sayma\nM.8.2.1.1 (Cebirsel İfadeler): 13/30 doğru (%43) - Yaygın hata: katsayı ve sabit terimi karıştırma, eksi işaret hatası\nM.8.2.1.2 (Özdeşlikler): 17/30 doğru (%57) - Yaygın hata: (a-b)^2 açılımında ortanca terimi unutma'
                    )
                  }
                  className="text-xs text-blue-700 hover:underline"
                >
                  Örnek Veri Doldur
                </button>
              </div>

              <input
                required
                value={examTitle}
                onChange={(e) => setExamTitle(e.target.value)}
                placeholder="Deneme / Sınav Başlığı"
                className="w-full p-2.5 text-sm border border-slate-300 rounded-lg"
              />

              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  value={examClassName}
                  onChange={(e) => setExamClassName(e.target.value)}
                  placeholder="Sınıf (Örn. 8-A)"
                  className="p-2.5 text-sm border border-slate-300 rounded-lg"
                />
                <input
                  required
                  value={examSubject}
                  onChange={(e) => setExamSubject(e.target.value)}
                  placeholder="Ders (Örn. Matematik)"
                  className="p-2.5 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <label className="flex flex-col items-center justify-center p-4 border border-dashed border-slate-300 rounded-lg bg-slate-50 cursor-pointer hover:bg-slate-100/70">
                <Upload className="w-5 h-5 text-slate-500 mb-1" />
                <span className="text-xs font-medium text-slate-800">
                  {examFile ? examFile.name : 'Optik / Excel / PDF Sonuç Dosyası Seç'}
                </span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv,.pdf,.txt,image/*"
                  onChange={(e) => setExamFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
              </label>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Veya Kazanım Doğru/Yanlış Özetini Yapıştırın
                </label>
                <textarea
                  rows={5}
                  value={rawResultsText}
                  onChange={(e) => setRawResultsText(e.target.value)}
                  placeholder="Öğrenci sayısını, ortalama puanı ve kazanım bazlı doğru oranlarını yazın..."
                  className="w-full p-2.5 text-xs border border-slate-300 rounded-lg"
                />
              </div>

              <button
                type="submit"
                disabled={analyzingExam}
                className="w-full py-2.5 px-4 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800 inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {analyzingExam ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Analiz Ediliyor...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Deneme ve Telafi Analizi Oluştur
                  </>
                )}
              </button>
            </form>

            {examAnalyses.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <h3 className="text-sm font-semibold text-slate-900 mb-3">Geçmiş Analizler</h3>
                <div className="divide-y divide-slate-100">
                  {examAnalyses.map((ex) => (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() => setActiveAnalysis(ex)}
                      className={`w-full text-left py-2.5 px-2 rounded-md text-xs ${
                        activeAnalysis?.id === ex.id ? 'bg-blue-50 text-blue-900' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="font-medium truncate">{ex.examTitle}</div>
                      <div className="text-slate-500 font-mono tabular-nums mt-0.5">
                        {ex.className} · Ort: {ex.averageScore} · {ex.dateStr}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
            {!activeAnalysis ? (
              <div className="py-14 text-center text-sm text-slate-500">
                Soldan bir deneme sonuç dosyası yükleyerek kazanım bazlı analiz raporu oluşturun.
              </div>
            ) : (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
                  <div>
                    <div className="text-xs font-mono tabular-nums text-blue-700 mb-1">
                      {activeAnalysis.className} · {activeAnalysis.subject} · {activeAnalysis.dateStr}
                    </div>
                    <h2 className="text-xl font-semibold text-slate-900">{activeAnalysis.examTitle}</h2>
                  </div>
                  <div className="flex items-center gap-6 shrink-0">
                    <div>
                      <div className="text-xs text-slate-500">Öğrenci</div>
                      <div className="text-xl font-semibold font-mono tabular-nums text-slate-900">
                        {activeAnalysis.studentCount}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">Sınıf Ortalaması</div>
                      <div className="text-xl font-semibold font-mono tabular-nums text-blue-700">
                        {activeAnalysis.averageScore}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Outcome Breakdown Table */}
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                        <th className="py-2.5 px-3">Kazanım</th>
                        <th className="py-2.5 px-3 w-36">Başarı %</th>
                        <th className="py-2.5 px-3">Öncelik</th>
                        <th className="py-2.5 px-3">Yaygın Hata / Çeldirici</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {activeAnalysis.outcomeBreakdown.map((item, idx) => (
                        <tr key={idx}>
                          <td className="py-3 px-3">
                            <div className="font-mono font-semibold text-slate-900">{item.outcomeCode}</div>
                            <div className="text-slate-600 mt-0.5">{item.outcomeText}</div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2">
                              <span className="font-mono tabular-nums font-semibold text-slate-900 w-9">
                                %{Math.round(item.successRate)}
                              </span>
                              <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className={`h-full ${
                                    item.successRate < 50
                                      ? 'bg-red-600'
                                      : item.successRate < 75
                                        ? 'bg-amber-500'
                                        : 'bg-emerald-600'
                                  }`}
                                  style={{ width: `${Math.min(Math.max(item.successRate, 0), 100)}%` }}
                                />
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            {item.priority === 'Kritik' ? (
                              <span className="inline-flex items-center gap-1 text-red-700 font-medium">
                                <AlertTriangle className="w-3.5 h-3.5" /> Kritik
                              </span>
                            ) : item.priority === 'Destek' ? (
                              <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                                Destek
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Yeterli
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-slate-700 leading-relaxed">
                            {item.commonMistake}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
                    <h3 className="text-xs font-semibold text-slate-900 mb-2">
                      Genel Değerlendirme Özeti
                    </h3>
                    <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                      {activeAnalysis.aiSummary}
                    </p>
                  </div>
                  <div className="p-4 bg-blue-50/50 border border-blue-200 rounded-lg">
                    <h3 className="text-xs font-semibold text-blue-900 mb-2">
                      Telafi ve Etüt Eylem Planı
                    </h3>
                    <p className="text-xs text-slate-800 leading-relaxed whitespace-pre-line">
                      {activeAnalysis.remediationPlan}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
