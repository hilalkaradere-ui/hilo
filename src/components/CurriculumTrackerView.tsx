import React, { useMemo, useState } from 'react';
import { CurriculumOutcome, OutcomeStatus } from '../types';
import {
  saveOutcomesBatch,
  updateOutcomeProgress,
  deleteCurriculumOutcome,
} from '../services/firestoreService';
import {
  Search,
  Plus,
  CheckCircle2,
  AlertTriangle,
  PlayCircle,
  CircleDashed,
  Trash2,
} from 'lucide-react';

interface CurriculumTrackerViewProps {
  uid: string;
  outcomes: CurriculumOutcome[];
  onOutcomesAdded: (items: CurriculumOutcome[]) => void;
  onOutcomeUpdated: (item: CurriculumOutcome) => void;
  onOutcomeDeleted: (id: string) => void;
}

export function CurriculumTrackerView({
  uid,
  outcomes,
  onOutcomesAdded,
  onOutcomeUpdated,
  onOutcomeDeleted,
}: CurriculumTrackerViewProps) {
  const [gradeFilter, setGradeFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | OutcomeStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);

  // Manual outcome form
  const [gradeLevel, setGradeLevel] = useState('8. Sınıf');
  const [subject, setSubject] = useState('Matematik');
  const [weekNumber, setWeekNumber] = useState(14);
  const [unitName, setUnitName] = useState('');
  const [outcomeCode, setOutcomeCode] = useState('');
  const [outcomeText, setOutcomeText] = useState('');
  const [saving, setSaving] = useState(false);

  const grades = useMemo(() => {
    const set = new Set(outcomes.map((o) => o.gradeLevel));
    return ['ALL', ...Array.from(set)];
  }, [outcomes]);

  const filtered = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return outcomes.filter((o) => {
      if (gradeFilter !== 'ALL' && o.gradeLevel !== gradeFilter) return false;
      if (statusFilter !== 'ALL' && o.status !== statusFilter) return false;
      if (q) {
        const hay = `${o.outcomeCode} ${o.outcomeText} ${o.unitName} ${o.subject}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [outcomes, gradeFilter, statusFilter, searchQuery]);

  const stats = useMemo(() => {
    const total = outcomes.length;
    const completed = outcomes.filter((o) => o.status === 'completed').length;
    const remediation = outcomes.filter((o) => o.status === 'needs_remediation').length;
    const inProgress = outcomes.filter((o) => o.status === 'in_progress').length;
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, remediation, inProgress, pct };
  }, [outcomes]);

  const handleAddOutcome = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!outcomeCode.trim() || !outcomeText.trim()) return;
    setSaving(true);
    try {
      const saved = await saveOutcomesBatch(uid, [
        {
          gradeLevel,
          subject,
          weekNumber,
          unitName: unitName || 'Genel Ünite',
          outcomeCode,
          outcomeText,
          status: 'planned',
          completedClasses: [],
          teacherNote: '',
        },
      ]);
      onOutcomesAdded(saved);
      setShowAddForm(false);
      setOutcomeCode('');
      setOutcomeText('');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (outcome: CurriculumOutcome, nextStatus: OutcomeStatus) => {
    await updateOutcomeProgress(outcome.id, {
      status: nextStatus,
      completedClasses: outcome.completedClasses,
      teacherNote: outcome.teacherNote,
    });
    onOutcomeUpdated({ ...outcome, status: nextStatus });
  };

  const renderStatusLabel = (status: OutcomeStatus) => {
    if (status === 'completed') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Tamamlandı
        </span>
      );
    }
    if (status === 'needs_remediation') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700">
          <AlertTriangle className="w-3.5 h-3.5" />
          Telafi Gerekli
        </span>
      );
    }
    if (status === 'in_progress') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
          <PlayCircle className="w-3.5 h-3.5" />
          İşleniyor
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
        <CircleDashed className="w-3.5 h-3.5" />
        Planlandı
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
            Müfredat ve Kazanım Takibi
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Tüm sınıflara ait haftalık kazanımları, işlenme durumunu ve telafi gereken başlıkları tek çizelgeden yönetin.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddForm(!showAddForm)}
          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-700 text-white text-xs font-medium rounded-lg hover:bg-blue-800 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Manuel Kazanım Ekle
        </button>
      </div>

      {/* Summary KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Toplam Kazanım</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
            {stats.total}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Tamamlanma Oranı</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-emerald-700 mt-1">
            %{stats.pct}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Aktif İşlenen</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-amber-700 mt-1">
            {stats.inProgress}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Telafi Bekleyen</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-red-700 mt-1">
            {stats.remediation}
          </div>
        </div>
      </div>

      {showAddForm && (
        <form onSubmit={handleAddOutcome} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Yeni Kazanım Ekle</h2>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              required
              value={gradeLevel}
              onChange={(e) => setGradeLevel(e.target.value)}
              placeholder="Sınıf Düzeyi (Örn. 8. Sınıf)"
              className="p-2.5 text-sm border border-slate-300 rounded-lg"
            />
            <input
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Ders (Örn. Matematik)"
              className="p-2.5 text-sm border border-slate-300 rounded-lg"
            />
            <input
              required
              type="number"
              min={1}
              max={45}
              value={weekNumber}
              onChange={(e) => setWeekNumber(Number(e.target.value))}
              placeholder="Hafta"
              className="p-2.5 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
            />
            <input
              required
              value={outcomeCode}
              onChange={(e) => setOutcomeCode(e.target.value)}
              placeholder="Kod (Örn. M.8.2.1.3)"
              className="p-2.5 text-sm border border-slate-300 rounded-lg font-mono"
            />
          </div>
          <input
            required
            value={unitName}
            onChange={(e) => setUnitName(e.target.value)}
            placeholder="Ünite / Tema Adı"
            className="w-full p-2.5 text-sm border border-slate-300 rounded-lg"
          />
          <textarea
            required
            rows={2}
            value={outcomeText}
            onChange={(e) => setOutcomeText(e.target.value)}
            placeholder="Kazanım / Öğrenme Çıktısı Metni..."
            className="w-full p-2.5 text-sm border border-slate-300 rounded-lg"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-3 py-2 text-xs text-slate-600"
            >
              İptal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-blue-700 text-white text-xs font-medium rounded-lg"
            >
              {saving ? 'Kaydediliyor...' : 'Kazanımı Kaydet'}
            </button>
          </div>
        </form>
      )}

      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Kazanım kodu, metin veya ünite ara..."
              className="pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg w-64 focus:bg-white focus:outline-none focus:border-blue-600"
            />
          </div>

          <select
            value={gradeFilter}
            onChange={(e) => setGradeFilter(e.target.value)}
            className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
          >
            {grades.map((g) => (
              <option key={g} value={g}>
                {g === 'ALL' ? 'Tüm Sınıflar' : g}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {(
            [
              { val: 'ALL', label: 'Tümü' },
              { val: 'planned', label: 'Planlandı' },
              { val: 'in_progress', label: 'İşleniyor' },
              { val: 'completed', label: 'Tamamlandı' },
              { val: 'needs_remediation', label: 'Telafi' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.val}
              type="button"
              onClick={() => setStatusFilter(tab.val)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === tab.val
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* High-Density Data Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-3 px-4 whitespace-nowrap">Hafta</th>
                <th className="py-3 px-4 whitespace-nowrap">Sınıf · Ders</th>
                <th className="py-3 px-4 whitespace-nowrap">Kod</th>
                <th className="py-3 px-4">Kazanım ve Ünite</th>
                <th className="py-3 px-4 whitespace-nowrap">Durum</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    Kriterlere uygun kazanım kaydı bulunamadı.
                  </td>
                </tr>
              ) : (
                filtered.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                      {o.weekNumber}. Hafta
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                      {o.gradeLevel} · {o.subject}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                      {o.outcomeCode}
                    </td>
                    <td className="py-3 px-4 max-w-md">
                      <div className="text-xs text-slate-500 mb-0.5">{o.unitName}</div>
                      <div className="text-sm text-slate-900 leading-snug">{o.outcomeText}</div>
                      {o.teacherNote && (
                        <div className="text-xs text-blue-700 mt-1">Not: {o.teacherNote}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">{renderStatusLabel(o.status)}</td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <select
                          value={o.status}
                          onChange={(e) => handleToggleStatus(o, e.target.value as OutcomeStatus)}
                          className="px-2 py-1 text-xs border border-slate-300 rounded-md bg-white"
                        >
                          <option value="planned">Planlandı</option>
                          <option value="in_progress">İşleniyor</option>
                          <option value="completed">Tamamlandı</option>
                          <option value="needs_remediation">Telafi</option>
                        </select>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteCurriculumOutcome(o.id);
                            onOutcomeDeleted(o.id);
                          }}
                          title="Kazanımı Sil"
                          className="p-1.5 text-slate-400 hover:text-red-600 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
