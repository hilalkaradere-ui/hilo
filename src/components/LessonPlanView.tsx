import React, { useMemo, useState } from 'react';
import {
  CurriculumOutcome,
  LessonEvaluation,
  LessonPlan,
  TimetableSlot,
  WorkplaceScenario,
} from '../types';
import { generateDailyLessonPlan } from '../services/apiService';
import { saveLessonPlan, updateLessonPlan } from '../services/firestoreService';
import { Sparkles, Save, Printer, Loader2, AlertCircle, CheckCircle2, FileText } from 'lucide-react';

interface LessonPlanViewProps {
  uid: string;
  timetable: TimetableSlot[];
  outcomes: CurriculumOutcome[];
  scenarios: WorkplaceScenario[];
  evaluations: LessonEvaluation[];
  savedPlans: LessonPlan[];
  initialClassContext?: { slot: TimetableSlot; outcomes: CurriculumOutcome[] } | null;
  onPlanSaved: (plan: LessonPlan) => void;
  onPlanUpdated: (plan: LessonPlan) => void;
}

export function LessonPlanView({
  uid,
  timetable,
  outcomes,
  scenarios,
  evaluations,
  savedPlans,
  initialClassContext,
  onPlanSaved,
  onPlanUpdated,
}: LessonPlanViewProps) {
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

  const [selectedClassKey, setSelectedClassKey] = useState<string>(() => {
    if (initialClassContext) {
      return `${initialClassContext.slot.className}|${initialClassContext.slot.subject}`;
    }
    const first = uniqueClasses[0];
    return first ? `${first.className}|${first.subject}` : '8-A|Matematik';
  });

  const [dateStr, setDateStr] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [durationMinutes, setDurationMinutes] = useState<number>(40);
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(scenarios[0]?.id || '');
  const [selectedOutcomeIds, setSelectedOutcomeIds] = useState<string[]>(() =>
    initialClassContext ? initialClassContext.outcomes.map((o) => o.id) : []
  );

  // Active plan fields
  const [activePlanId, setActivePlanId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [warmUp, setWarmUp] = useState('');
  const [exploration, setExploration] = useState('');
  const [practice, setPractice] = useState('');
  const [assessment, setAssessment] = useState('');
  const [differentiation, setDifferentiation] = useState('');
  const [materialsText, setMaterialsText] = useState('');

  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  const [className, subject] = selectedClassKey.split('|');
  const classMeta = uniqueClasses.find((c) => c.className === className && c.subject === subject);
  const gradeLevel = classMeta?.gradeLevel || initialClassContext?.slot.gradeLevel || '8. Sınıf';

  const availableOutcomes = useMemo(() => {
    return outcomes.filter(
      (o) =>
        o.gradeLevel.toLowerCase() === gradeLevel.toLowerCase() &&
        o.subject.toLowerCase() === (subject || '').toLowerCase()
    );
  }, [outcomes, gradeLevel, subject]);

  const toggleOutcome = (id: string) => {
    setSelectedOutcomeIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleGenerate = async () => {
    const pickedOutcomes = availableOutcomes.filter((o) => selectedOutcomeIds.includes(o.id));
    const finalOutcomes = pickedOutcomes.length > 0 ? pickedOutcomes : availableOutcomes.slice(0, 2);

    if (finalOutcomes.length === 0) {
      setError('Bu sınıf ve ders için en az bir kazanım bulunmalıdır. Önce Belge Merkezinden yıllık plan yükleyin.');
      return;
    }

    setError(null);
    setSavedToast(null);
    setGenerating(true);

    try {
      const scenario = scenarios.find((s) => s.id === selectedScenarioId);
      const recentEvals = evaluations.filter((e) => e.className === className && e.subject === subject);
      const result = await generateDailyLessonPlan({
        className: className || '8-A',
        gradeLevel,
        subject: subject || 'Matematik',
        durationMinutes,
        dateStr,
        outcomes: finalOutcomes,
        scenario,
        recentEvaluations: recentEvals,
      });

      setActivePlanId(null);
      setTitle(result.title);
      setWarmUp(result.warmUp);
      setExploration(result.exploration);
      setPractice(result.practice);
      setAssessment(result.assessment);
      setDifferentiation(result.differentiation);
      setMaterialsText((result.materials || []).join(', '));
      if (pickedOutcomes.length === 0) {
        setSelectedOutcomeIds(finalOutcomes.map((o) => o.id));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Plan üretilirken bir hata oluştu.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSave = async () => {
    if (!title.trim()) {
      setError('Lütfen plan başlığı girin veya yapay zeka ile oluşturun.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const pickedCodes = availableOutcomes
        .filter((o) => selectedOutcomeIds.includes(o.id))
        .map((o) => o.outcomeCode);
      const materials = materialsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      if (activePlanId) {
        await updateLessonPlan(activePlanId, {
          title,
          warmUp,
          exploration,
          practice,
          assessment,
          differentiation,
          materials,
          durationMinutes,
          outcomeCodes: pickedCodes,
        });
        const existing = savedPlans.find((p) => p.id === activePlanId);
        if (existing) {
          onPlanUpdated({
            ...existing,
            title,
            warmUp,
            exploration,
            practice,
            assessment,
            differentiation,
            materials,
            durationMinutes,
            outcomeCodes: pickedCodes,
          });
        }
        setSavedToast('Günlük plan güncellendi.');
      } else {
        const created = await saveLessonPlan(uid, {
          dateStr,
          className: className || '8-A',
          gradeLevel,
          subject: subject || 'Matematik',
          durationMinutes,
          outcomeCodes: pickedCodes,
          title,
          warmUp,
          exploration,
          practice,
          assessment,
          differentiation,
          materials,
        });
        setActivePlanId(created.id);
        onPlanSaved(created);
        setSavedToast('Günlük plan veritabanına kaydedildi.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Plan kaydedilemedi.');
    } finally {
      setSaving(false);
    }
  };

  const loadSavedPlan = (plan: LessonPlan) => {
    setActivePlanId(plan.id);
    setDateStr(plan.dateStr);
    setDurationMinutes(plan.durationMinutes);
    setTitle(plan.title);
    setWarmUp(plan.warmUp);
    setExploration(plan.exploration);
    setPractice(plan.practice);
    setAssessment(plan.assessment);
    setDifferentiation(plan.differentiation || '');
    setMaterialsText((plan.materials || []).join(', '));
    setSavedToast(null);
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
            Günlük Ders Planı Hazırlama
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Seçili sınıfın kazanımları, görev yeri senaryosu ve son ders sonu notlarınıza göre uygulanabilir günlük plan oluşturun.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => window.print()}
            disabled={!title}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            Yazdır / PDF
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || !title}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Kaydediliyor...' : 'Planı Kaydet'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Config & Saved Plans */}
        <div className="no-print lg:col-span-4 space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">Plan Parametreleri</h2>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Sınıf ve Ders</label>
              <select
                value={selectedClassKey}
                onChange={(e) => {
                  setSelectedClassKey(e.target.value);
                  setSelectedOutcomeIds([]);
                }}
                className="w-full p-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {uniqueClasses.length > 0 ? (
                  uniqueClasses.map((c) => (
                    <option key={`${c.className}|${c.subject}`} value={`${c.className}|${c.subject}`}>
                      {c.className} ({c.gradeLevel}) · {c.subject}
                    </option>
                  ))
                ) : (
                  <option value="8-A|Matematik">8-A (8. Sınıf) · Matematik</option>
                )}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Tarih</label>
                <input
                  type="date"
                  value={dateStr}
                  onChange={(e) => setDateStr(e.target.value)}
                  className="w-full p-2 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Süre</label>
                <select
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full p-2 text-xs font-mono border border-slate-300 rounded-lg bg-white"
                >
                  <option value={40}>40 dk (1 Ders)</option>
                  <option value={80}>80 dk (Blok)</option>
                </select>
              </div>
            </div>

            {scenarios.length > 0 && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Görev Yeri Senaryosu
                </label>
                <select
                  value={selectedScenarioId}
                  onChange={(e) => setSelectedScenarioId(e.target.value)}
                  className="w-full p-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  {scenarios.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Hedef Kazanımlar ({availableOutcomes.length})
              </label>
              <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
                {availableOutcomes.length === 0 ? (
                  <div className="p-3 text-xs text-slate-500">Bu ders için kazanım bulunamadı.</div>
                ) : (
                  availableOutcomes.map((o) => (
                    <label
                      key={o.id}
                      className="flex items-start gap-2.5 p-2.5 text-xs hover:bg-slate-50 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={selectedOutcomeIds.includes(o.id)}
                        onChange={() => toggleOutcome(o.id)}
                        className="mt-0.5 rounded border-slate-300 text-blue-700"
                      />
                      <span>
                        <strong className="font-mono text-slate-900">{o.outcomeCode}</strong>{' '}
                        <span className="text-slate-600">{o.outcomeText}</span>
                      </span>
                    </label>
                  ))
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating}
              className="w-full py-2.5 px-4 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800 transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Plan Hazırlanıyor...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Günlük Plan Oluştur
                </>
              )}
            </button>
          </div>

          {savedPlans.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">Kayıtlı Planlar</h3>
              <div className="divide-y divide-slate-100">
                {savedPlans.slice(0, 8).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => loadSavedPlan(p)}
                    className="w-full text-left py-2.5 hover:bg-slate-50 transition-colors flex items-start gap-2.5"
                  >
                    <FileText className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-900 truncate">{p.title}</div>
                      <div className="text-xs font-mono tabular-nums text-slate-500">
                        {p.dateStr} · {p.className} · {p.durationMinutes} dk
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Plan Editor & Printable Document */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2 text-xs text-red-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {savedToast && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-2 text-xs text-emerald-800">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{savedToast}</span>
            </div>
          )}

          <div className="border-b border-slate-200 pb-4">
            <div className="text-xs font-mono tabular-nums text-slate-500 mb-2">
              {className} · {gradeLevel} · {subject} · {dateStr} · {durationMinutes} Dakika
            </div>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Günlük Plan Başlığı (Sol taraftan 'Günlük Plan Oluştur'a basın veya kendiniz yazın)"
              className="w-full text-xl font-semibold text-slate-900 bg-transparent border-b border-transparent focus:border-blue-600 focus:outline-none py-1"
            />
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                01. Giriş, Dikkat Çekme ve Ön Bilgi Yoklama
              </label>
              <textarea
                rows={3}
                value={warmUp}
                onChange={(e) => setWarmUp(e.target.value)}
                placeholder="Öğrencilerin derse ilgisini çekecek başlangıç sorusu veya kısa etkinlik..."
                className="w-full p-3 text-sm bg-slate-50/70 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-blue-600 leading-relaxed"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                02. Keşfetme ve Konu Anlatımı
              </label>
              <textarea
                rows={5}
                value={exploration}
                onChange={(e) => setExploration(e.target.value)}
                placeholder="Kavramların sunumu, tahta düzeni ve rehberli keşif adımları..."
                className="w-full p-3 text-sm bg-slate-50/70 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-blue-600 leading-relaxed"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                03. Uygulama ve Sınıf İçi Etkinlik
              </label>
              <textarea
                rows={4}
                value={practice}
                onChange={(e) => setPractice(e.target.value)}
                placeholder="Bireysel/grup çalışması ve örnek çözümler..."
                className="w-full p-3 text-sm bg-slate-50/70 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-blue-600 leading-relaxed"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  04. Ölçme, Değerlendirme ve Ödev
                </label>
                <textarea
                  rows={3}
                  value={assessment}
                  onChange={(e) => setAssessment(e.target.value)}
                  placeholder="Ders sonu çıkış bileti veya pekiştirme soruları..."
                  className="w-full p-3 text-sm bg-slate-50/70 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-blue-600 leading-relaxed"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  05. Farklılaştırma (Destekleme / Zenginleştirme)
                </label>
                <textarea
                  rows={3}
                  value={differentiation}
                  onChange={(e) => setDifferentiation(e.target.value)}
                  placeholder="Farklı öğrenme hızındaki öğrenciler için uyarlamalar..."
                  className="w-full p-3 text-sm bg-slate-50/70 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-blue-600 leading-relaxed"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Araç-Gereç ve Materyaller (virgülle ayırın)
              </label>
              <input
                type="text"
                value={materialsText}
                onChange={(e) => setMaterialsText(e.target.value)}
                placeholder="Akıllı tahta, çalışma kağıdı, birim kare modelleri..."
                className="w-full p-2.5 text-sm bg-slate-50/70 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
