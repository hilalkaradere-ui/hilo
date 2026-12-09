import React, { useMemo, useState } from 'react';
import { CurriculumOutcome, OutcomeStatus, TimetableSlot } from '../types';
import { updateOutcomeProgress } from '../services/firestoreService';
import {
  Clock,
  CheckCircle2,
  AlertTriangle,
  PlayCircle,
  FilePlus2,
  ClipboardCheck,
  ChevronRight,
  FolderUp,
} from 'lucide-react';

interface ClassroomTodayViewProps {
  timetable: TimetableSlot[];
  outcomes: CurriculumOutcome[];
  activeWeek: number;
  onChangeWeek: (week: number) => void;
  onOutcomeUpdated: (updated: CurriculumOutcome) => void;
  onCreatePlanForClass: (slot: TimetableSlot, slotOutcomes: CurriculumOutcome[]) => void;
  onStartSurveyForClass: (slot: TimetableSlot, outcome: CurriculumOutcome) => void;
  onGoToDocuments: () => void;
}

const DAY_NAMES = [
  { id: 1, label: 'Pazartesi' },
  { id: 2, label: 'Salı' },
  { id: 3, label: 'Çarşamba' },
  { id: 4, label: 'Perşembe' },
  { id: 5, label: 'Cuma' },
];

export function ClassroomTodayView({
  timetable,
  outcomes,
  activeWeek,
  onChangeWeek,
  onOutcomeUpdated,
  onCreatePlanForClass,
  onStartSurveyForClass,
  onGoToDocuments,
}: ClassroomTodayViewProps) {
  const jsDay = new Date().getDay();
  const defaultDay = jsDay >= 1 && jsDay <= 5 ? jsDay : 1;

  const [selectedDay, setSelectedDay] = useState<number>(defaultDay);
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const daySlots = useMemo(
    () =>
      timetable
        .filter((s) => s.dayOfWeek === selectedDay)
        .sort((a, b) => a.lessonNumber - b.lessonNumber),
    [timetable, selectedDay]
  );

  // Pick active slot based on current clock time if on today's day, else first slot
  const activeSlot = useMemo(() => {
    if (daySlots.length === 0) return null;
    if (selectedSlotId) {
      const found = daySlots.find((s) => s.id === selectedSlotId);
      if (found) return found;
    }
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const current = daySlots.find((s) => s.startTime <= hhmm && s.endTime >= hhmm);
    return current || daySlots[0];
  }, [daySlots, selectedSlotId]);

  const matchedOutcomes = useMemo(() => {
    if (!activeSlot) return [];
    const normGrade = activeSlot.gradeLevel.toLowerCase().trim();
    const normSubject = activeSlot.subject.toLowerCase().trim();

    const sameCourse = outcomes.filter(
      (o) =>
        o.gradeLevel.toLowerCase().trim() === normGrade &&
        o.subject.toLowerCase().trim() === normSubject
    );

    // Current week outcomes + any unfinished outcomes from previous weeks (carry-over / remediation)
    const thisWeek = sameCourse.filter((o) => o.weekNumber === activeWeek);
    const carriedOver = sameCourse.filter(
      (o) =>
        o.weekNumber < activeWeek &&
        (o.status === 'needs_remediation' ||
          o.status === 'in_progress' ||
          (!o.completedClasses.includes(activeSlot.className) && o.status !== 'completed'))
    );

    const combined = [...thisWeek, ...carriedOver.slice(0, 4)];
    if (combined.length > 0) return combined;
    return sameCourse.slice(0, 5);
  }, [outcomes, activeSlot, activeWeek]);

  const handleStatusChange = async (outcome: CurriculumOutcome, nextStatus: OutcomeStatus) => {
    if (!activeSlot) return;
    setSavingId(outcome.id);
    try {
      const nextClasses = new Set(outcome.completedClasses || []);
      if (nextStatus === 'completed') {
        nextClasses.add(activeSlot.className);
      } else {
        nextClasses.delete(activeSlot.className);
      }
      const note = noteDrafts[outcome.id] ?? outcome.teacherNote ?? '';
      await updateOutcomeProgress(outcome.id, {
        status: nextStatus,
        completedClasses: Array.from(nextClasses),
        teacherNote: note,
      });
      onOutcomeUpdated({
        ...outcome,
        status: nextStatus,
        completedClasses: Array.from(nextClasses),
        teacherNote: note,
      });
    } finally {
      setSavingId(null);
    }
  };

  const handleSaveNote = async (outcome: CurriculumOutcome) => {
    setSavingId(outcome.id);
    try {
      const note = noteDrafts[outcome.id] ?? outcome.teacherNote ?? '';
      await updateOutcomeProgress(outcome.id, {
        status: outcome.status,
        completedClasses: outcome.completedClasses,
        teacherNote: note,
      });
      onOutcomeUpdated({ ...outcome, teacherNote: note });
    } finally {
      setSavingId(null);
    }
  };

  if (timetable.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-2xl mx-auto mt-6">
        <FolderUp className="w-10 h-10 text-blue-700 mx-auto mb-4" />
        <h2 className="text-xl font-semibold text-slate-900 mb-2">
          Henüz Ders Programı Yüklenmedi
        </h2>
        <p className="text-sm text-slate-600 leading-relaxed mb-6">
          Sınıfa girdiğinizde o günün ve o sınıfın kazanımlarını anında görebilmek için haftalık ders programınızı ve yıllık planınızı yükleyin veya örnek okul verisiyle hemen deneyin.
        </p>
        <button
          type="button"
          onClick={onGoToDocuments}
          className="px-5 py-2.5 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800 transition-colors"
        >
          Belgeleri Yükle veya Örnek Veri Aç
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Toolbar: Day & Week Switcher */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {DAY_NAMES.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => {
                setSelectedDay(d.id);
                setSelectedSlotId(null);
              }}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                selectedDay === d.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {d.label}
              {d.id === defaultDay ? ' (Bugün)' : ''}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <label className="text-xs font-medium text-slate-600 whitespace-nowrap">
            Müfredat Haftası:
          </label>
          <select
            value={activeWeek}
            onChange={(e) => onChangeWeek(Number(e.target.value))}
            className="px-3 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg text-slate-900"
          >
            {Array.from({ length: 40 }, (_, i) => i + 1).map((w) => (
              <option key={w} value={w}>
                {w}. Hafta
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Split: Left Schedule Timeline + Right Active Class Outcomes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Day's Classes */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              {DAY_NAMES.find((d) => d.id === selectedDay)?.label} Ders Programı
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {daySlots.length} ders
            </span>
          </div>

          {daySlots.length === 0 ? (
            <div className="p-6 text-sm text-slate-500">
              Seçili günde kayıtlı ders bulunmuyor.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {daySlots.map((slot) => {
                const isActive = activeSlot?.id === slot.id;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => setSelectedSlotId(slot.id)}
                    className={`w-full text-left px-5 py-3.5 flex items-center justify-between gap-3 transition-colors ${
                      isActive ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-slate-500">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{slot.startTime} – {slot.endTime}</span>
                        <span aria-hidden="true">·</span>
                        <span>{slot.lessonNumber}. Ders</span>
                      </div>
                      <div className="font-semibold text-sm text-slate-900 mt-1 truncate">
                        {slot.className} · {slot.subject}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {slot.gradeLevel}
                        {slot.room ? ` · Derslik ${slot.room}` : ''}
                      </div>
                    </div>
                    <ChevronRight
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-blue-700' : 'text-slate-300'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Active Class Outcomes & Actions */}
        <div className="lg:col-span-8 space-y-5">
          {activeSlot ? (
            <>
              <div className="bg-white border border-slate-200 rounded-xl p-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5 mb-5">
                  <div>
                    <div className="text-xs font-mono tabular-nums text-blue-700 font-medium mb-1">
                      {activeSlot.className} · {activeSlot.gradeLevel} · {activeSlot.startTime}–{activeSlot.endTime} · {activeWeek}. Hafta
                    </div>
                    <h2 className="text-xl font-semibold text-slate-900">
                      {activeSlot.subject} — Günün Kazanımları
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onCreatePlanForClass(activeSlot, matchedOutcomes)}
                      className="inline-flex items-center gap-2 px-4 py-2 bg-blue-700 text-white text-xs font-medium rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap"
                    >
                      <FilePlus2 className="w-4 h-4" />
                      Günlük Plan Hazırla
                    </button>
                  </div>
                </div>

                {matchedOutcomes.length === 0 ? (
                  <div className="py-8 text-center">
                    <p className="text-sm text-slate-600 mb-3">
                      {activeSlot.gradeLevel} {activeSlot.subject} dersi için henüz kazanım yüklenmemiş.
                    </p>
                    <button
                      type="button"
                      onClick={onGoToDocuments}
                      className="text-xs font-medium text-blue-700 hover:underline"
                    >
                      Yıllık Plan / Kazanım Belgesi Yükle
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200">
                    {matchedOutcomes.map((outcome) => {
                      const isDoneInClass =
                        outcome.status === 'completed' ||
                        outcome.completedClasses?.includes(activeSlot.className);
                      const isCarryOver = outcome.weekNumber < activeWeek;
                      const noteValue = noteDrafts[outcome.id] ?? outcome.teacherNote ?? '';

                      return (
                        <div key={outcome.id} className="py-5 first:pt-0 last:pb-0 space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                            <div>
                              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1">
                                <span className="font-mono font-semibold text-slate-800">
                                  {outcome.outcomeCode}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">{outcome.weekNumber}. Hafta</span>
                                <span aria-hidden="true">·</span>
                                <span>{outcome.unitName}</span>
                                {isCarryOver && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-amber-700 font-medium">Önceki Haftadan Devir</span>
                                  </>
                                )}
                              </div>
                              <p className="text-sm text-slate-900 leading-relaxed font-medium">
                                {outcome.outcomeText}
                              </p>
                            </div>

                            <div className="flex items-center gap-2 text-xs shrink-0">
                              {isDoneInClass ? (
                                <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                                  <CheckCircle2 className="w-4 h-4" />
                                  İşlendi ({activeSlot.className})
                                </span>
                              ) : outcome.status === 'needs_remediation' ? (
                                <span className="inline-flex items-center gap-1 text-red-700 font-medium">
                                  <AlertTriangle className="w-4 h-4" />
                                  Telafi Gerekli
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                                  <PlayCircle className="w-4 h-4" />
                                  {outcome.status === 'in_progress' ? 'İşleniyor' : 'Planlandı'}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Status controls + Survey Trigger */}
                          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                              {(
                                [
                                  { val: 'planned', label: 'Planlandı' },
                                  { val: 'in_progress', label: 'İşleniyor' },
                                  { val: 'completed', label: 'Tamamlandı' },
                                  { val: 'needs_remediation', label: 'Telafi' },
                                ] as const
                              ).map((st) => (
                                <button
                                  key={st.val}
                                  type="button"
                                  disabled={savingId === outcome.id}
                                  onClick={() => handleStatusChange(outcome, st.val)}
                                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                                    outcome.status === st.val
                                      ? 'bg-white text-slate-900 shadow-xs'
                                      : 'text-slate-600 hover:text-slate-900'
                                  }`}
                                >
                                  {st.label}
                                </button>
                              ))}
                            </div>

                            <button
                              type="button"
                              onClick={() => onStartSurveyForClass(activeSlot, outcome)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 text-slate-800 text-xs font-medium rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                            >
                              <ClipboardCheck className="w-3.5 h-3.5 text-blue-700" />
                              Ders Sonu Anketi Doldur
                            </button>
                          </div>

                          {/* Quick inline note */}
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={noteValue}
                              onChange={(e) =>
                                setNoteDrafts((prev) => ({ ...prev, [outcome.id]: e.target.value }))
                              }
                              placeholder="Bu sınıf için kısa ders notu ekleyin (örn. ödev, eksik kalan kısım)..."
                              className="flex-1 px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-blue-600"
                            />
                            <button
                              type="button"
                              disabled={savingId === outcome.id}
                              onClick={() => handleSaveNote(outcome)}
                              className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                            >
                              Notu Kaydet
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
              Soldaki listeden bir ders seçin veya farklı bir gün görüntüleyin.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
