import React, { useMemo, useState } from 'react';
import {
  CurriculumOutcome,
  LessonEvaluation,
  LessonPacing,
  MasteryLevel,
  TimetableSlot,
} from '../types';
import { generateTailoredSurveyQuestions } from '../services/apiService';
import { saveLessonEvaluation, updateOutcomeProgress } from '../services/firestoreService';
import { CheckCircle2, Sparkles, Loader2, ClipboardCheck, AlertTriangle } from 'lucide-react';

interface LessonSurveyViewProps {
  uid: string;
  timetable: TimetableSlot[];
  outcomes: CurriculumOutcome[];
  evaluations: LessonEvaluation[];
  initialTarget?: { slot: TimetableSlot; outcome: CurriculumOutcome } | null;
  onEvaluationSaved: (evalItem: LessonEvaluation) => void;
  onOutcomeUpdated: (outcome: CurriculumOutcome) => void;
}

export function LessonSurveyView({
  uid,
  timetable,
  outcomes,
  evaluations,
  initialTarget,
  onEvaluationSaved,
  onOutcomeUpdated,
}: LessonSurveyViewProps) {
  const uniqueClasses = useMemo(() => {
    const map = new Map<string, { className: string; gradeLevel: string; subject: string }>();
    for (const s of timetable) {
      const key = `${s.className}|${s.subject}`;
      if (!map.has(key)) {
        map.set(key, { className: s.className, gradeLevel: s.gradeLevel, subject: s.subject });
      }
    }
    return Array.from(map.values());
  }, [timetable]);

  const [classKey, setClassKey] = useState<string>(() => {
    if (initialTarget) {
      return `${initialTarget.slot.className}|${initialTarget.slot.subject}`;
    }
    const first = uniqueClasses[0];
    return first ? `${first.className}|${first.subject}` : '8-A|Matematik';
  });

  const [className, subject] = classKey.split('|');
  const classMeta = uniqueClasses.find((c) => c.className === className && c.subject === subject);
  const gradeLevel = classMeta?.gradeLevel || initialTarget?.slot.gradeLevel || '8. Sınıf';

  const matchingOutcomes = useMemo(
    () =>
      outcomes.filter(
        (o) =>
          o.gradeLevel.toLowerCase() === gradeLevel.toLowerCase() &&
          o.subject.toLowerCase() === (subject || '').toLowerCase()
      ),
    [outcomes, gradeLevel, subject]
  );

  const [outcomeId, setOutcomeId] = useState<string>(() => initialTarget?.outcome.id || matchingOutcomes[0]?.id || '');
  const activeOutcome = matchingOutcomes.find((o) => o.id === outcomeId) || matchingOutcomes[0];

  const [masteryLevel, setMasteryLevel] = useState<MasteryLevel>('full');
  const [engagementScore, setEngagementScore] = useState<number>(4);
  const [pacing, setPacing] = useState<LessonPacing>('sufficient');
  const [difficulties, setDifficulties] = useState('');
  const [nextAction, setNextAction] = useState('');

  const [aiQuestions, setAiQuestions] = useState<string[]>([]);
  const [aiAnswers, setAiAnswers] = useState<string[]>(['', '', '']);
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const handleGenerateQuestions = async () => {
    if (!activeOutcome) return;
    setLoadingQuestions(true);
    try {
      const res = await generateTailoredSurveyQuestions({
        className: className || '8-A',
        subject: subject || 'Matematik',
        outcomeCode: activeOutcome.outcomeCode,
        outcomeText: activeOutcome.outcomeText,
      });
      setAiQuestions(res.questions || []);
      setAiAnswers((res.questions || []).map(() => ''));
    } finally {
      setLoadingQuestions(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(null);
    try {
      const dateStr = new Date().toISOString().slice(0, 10);
      const formattedAnswers = aiQuestions
        .map((q, idx) => (aiAnswers[idx]?.trim() ? `${q} -> ${aiAnswers[idx].trim()}` : ''))
        .filter(Boolean);

      const saved = await saveLessonEvaluation(uid, {
        dateStr,
        className: className || '8-A',
        subject: subject || 'Matematik',
        outcomeCode: activeOutcome?.outcomeCode || 'GENEL',
        masteryLevel,
        engagementScore,
        pacing,
        difficulties,
        nextAction,
        aiFollowUpAnswers: formattedAnswers,
      });
      onEvaluationSaved(saved);

      // Automatically sync outcome progress in curriculum tracker
      if (activeOutcome) {
        const nextStatus =
          masteryLevel === 'full'
            ? 'completed'
            : masteryLevel === 'remediation'
              ? 'needs_remediation'
              : 'in_progress';
        const nextClasses = new Set(activeOutcome.completedClasses || []);
        if (masteryLevel === 'full' && className) {
          nextClasses.add(className);
        }
        await updateOutcomeProgress(activeOutcome.id, {
          status: nextStatus,
          completedClasses: Array.from(nextClasses),
          teacherNote: nextAction || difficulties || activeOutcome.teacherNote || '',
        });
        onOutcomeUpdated({
          ...activeOutcome,
          status: nextStatus,
          completedClasses: Array.from(nextClasses),
          teacherNote: nextAction || difficulties || activeOutcome.teacherNote || '',
        });
      }

      setDifficulties('');
      setNextAction('');
      setAiQuestions([]);
      setSavedNotice('Ders sonu değerlendirmeniz kaydedildi ve müfredat takibine otomatik işlendi.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
          Ders Sonu Öğretmen Değerlendirme Anketi
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Her ders çıkışında 60 saniyede sınıfın kavrama düzeyini işaretleyin; eksik kalan noktalar sonraki günlük planlara ve dönem sonu soru bankasına otomatik yansısın.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form onSubmit={handleSubmit} className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          {savedNotice && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-2 text-xs text-emerald-800">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{savedNotice}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Sınıf ve Ders</label>
              <select
                value={classKey}
                onChange={(e) => setClassKey(e.target.value)}
                className="w-full p-2.5 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {uniqueClasses.length > 0 ? (
                  uniqueClasses.map((c) => (
                    <option key={`${c.className}|${c.subject}`} value={`${c.className}|${c.subject}`}>
                      {c.className} ({c.gradeLevel}) · {c.subject}
                    </option>
                  ))
                ) : (
                  <option value="8-A|Matematik">8-A · Matematik</option>
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">İşlenen Kazanım</label>
              <select
                value={activeOutcome?.id || ''}
                onChange={(e) => setOutcomeId(e.target.value)}
                className="w-full p-2.5 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {matchingOutcomes.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.outcomeCode} — {o.outcomeText.slice(0, 60)}...
                  </option>
                ))}
              </select>
            </div>
          </div>

          {activeOutcome && (
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-slate-700">
                <span className="font-mono font-semibold text-slate-900">{activeOutcome.outcomeCode}</span>:{' '}
                {activeOutcome.outcomeText}
              </div>
              <button
                type="button"
                onClick={handleGenerateQuestions}
                disabled={loadingQuestions}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 text-slate-800 text-xs font-medium rounded-lg hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                {loadingQuestions ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-blue-700" />
                )}
                Derse Özel Anket Sorusu Üret
              </button>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              1. Kazanım Gerçekleşme Düzeyi
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { val: 'full', label: 'Tamamen Kavrandı' },
                  { val: 'partial', label: 'Kısmen Kavrandı' },
                  { val: 'remediation', label: 'Telafi Gerekli' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => setMasteryLevel(opt.val)}
                  className={`py-2.5 px-3 text-xs font-medium rounded-lg border transition-colors ${
                    masteryLevel === opt.val
                      ? 'bg-blue-700 text-white border-blue-700'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                2. Sınıf Katılım ve İlgi (1–5)
              </label>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setEngagementScore(n)}
                    className={`flex-1 py-1.5 text-xs font-mono font-semibold rounded-md transition-colors ${
                      engagementScore === n
                        ? 'bg-white text-blue-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                3. Süre ve Ders Temposu
              </label>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(
                  [
                    { val: 'sufficient', label: 'Yeterli' },
                    { val: 'too_short', label: 'Yetmedi' },
                    { val: 'too_long', label: 'Erken Bitti' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.val}
                    type="button"
                    onClick={() => setPacing(p.val)}
                    className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      pacing === p.val
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {aiQuestions.length > 0 && (
            <div className="space-y-3 border-t border-slate-200 pt-4">
              <div className="text-xs font-semibold text-blue-800">
                Bu Derse Özel Öz-Değerlendirme Soruları
              </div>
              {aiQuestions.map((q, idx) => (
                <div key={idx}>
                  <label className="block text-xs text-slate-700 mb-1">{q}</label>
                  <input
                    type="text"
                    value={aiAnswers[idx] || ''}
                    onChange={(e) => {
                      const next = [...aiAnswers];
                      next[idx] = e.target.value;
                      setAiAnswers(next);
                    }}
                    placeholder="Kısa yanıtınız..."
                    className="w-full p-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              ))}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              4. Zorlanılan Noktalar / Kavram Yanılgıları
            </label>
            <textarea
              rows={2}
              value={difficulties}
              onChange={(e) => setDifficulties(e.target.value)}
              placeholder="Örn. Öğrenciler negatif işaret dağıtırken hata yaptı; yeni nesil grafik okumada zorlandılar."
              className="w-full p-2.5 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              5. Bir Sonraki Ders İçin Karar / Telafi Notu
            </label>
            <input
              type="text"
              value={nextAction}
              onChange={(e) => setNextAction(e.target.value)}
              placeholder="Örn. Dersin ilk 10 dakikasında 3 örnek üzerinden tekrar yapılacak."
              className="w-full p-2.5 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 px-4 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800 transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <ClipboardCheck className="w-4 h-4" />
            {saving ? 'Kaydediliyor...' : 'Değerlendirmeyi Kaydet ve Kazanımı Güncelle'}
          </button>
        </form>

        {/* Right: Evaluation History */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-900 mb-4">
            Son Ders Değerlendirmeleri ({evaluations.length})
          </h2>

          {evaluations.length === 0 ? (
            <p className="text-sm text-slate-500 py-4">
              Henüz ders sonu değerlendirmesi kaydedilmedi.
            </p>
          ) : (
            <div className="divide-y divide-slate-200">
              {evaluations.slice(0, 10).map((ev) => (
                <div key={ev.id} className="py-3.5 first:pt-0 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-semibold text-slate-900">
                      {ev.className} · {ev.outcomeCode}
                    </span>
                    <span className="font-mono tabular-nums text-slate-500">{ev.dateStr}</span>
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    {ev.masteryLevel === 'full' ? (
                      <span className="text-emerald-700 font-medium inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Tam Kavrandı
                      </span>
                    ) : ev.masteryLevel === 'remediation' ? (
                      <span className="text-red-700 font-medium inline-flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5" /> Telafi Gerekli
                      </span>
                    ) : (
                      <span className="text-amber-700 font-medium">Kısmen Kavrandı</span>
                    )}
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className="font-mono tabular-nums text-slate-600">
                      Katılım: {ev.engagementScore}/5
                    </span>
                  </div>
                  {ev.difficulties && (
                    <p className="text-xs text-slate-600 leading-relaxed">{ev.difficulties}</p>
                  )}
                  {ev.nextAction && (
                    <p className="text-xs text-blue-700">Karar: {ev.nextAction}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
