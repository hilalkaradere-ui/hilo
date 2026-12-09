import React, { useState } from 'react';
import {
  CurriculumOutcome,
  DocumentCategory,
  TimetableSlot,
  UploadedDocument,
  WorkplaceScenario,
} from '../types';
import { fileToBase64, parseUploadedDocument } from '../services/apiService';
import {
  logUploadedDocument,
  saveOutcomesBatch,
  saveTimetableBatch,
  saveWorkplaceScenario,
  deleteWorkplaceScenario,
} from '../services/firestoreService';
import {
  CalendarDays,
  BookMarked,
  MapPin,
  BarChart3,
  Upload,
  CheckCircle2,
  FileText,
  AlertCircle,
  Loader2,
  Trash2,
  Plus,
} from 'lucide-react';

interface DocumentsCenterViewProps {
  uid: string;
  documents: UploadedDocument[];
  scenarios: WorkplaceScenario[];
  hasDemoData: boolean;
  onSlotsAdded: (slots: TimetableSlot[]) => void;
  onOutcomesAdded: (outcomes: CurriculumOutcome[]) => void;
  onScenarioAdded: (scenario: WorkplaceScenario) => void;
  onScenarioDeleted: (id: string) => void;
  onDocumentLogged: (docItem: UploadedDocument) => void;
  onSeedSample: () => Promise<void>;
  onGoToExamAnalysis: () => void;
}

const DOC_REQUIREMENTS: Array<{
  category: DocumentCategory;
  title: string;
  formats: string;
  purpose: string;
  exampleText: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    category: 'timetable',
    title: '1. Haftalık Ders Programı',
    formats: 'PDF · Excel (.xlsx) · Word (.docx) · Fotoğraf (.jpg/.png) · Metin',
    purpose: 'e-Okul veya okul idaresinin verdiği haftalık program. Hangi gün, hangi saatte hangi sınıfa girdiğinizi otomatik çıkarır.',
    exampleText: 'Pazartesi 1. Ders 08:30-09:10 8-A Matematik\nPazartesi 2. Ders 09:20-10:00 8-A Matematik\nSalı 3. Ders 10:10-10:50 7-B Matematik',
    icon: CalendarDays,
  },
  {
    category: 'curriculum',
    title: '2. Yıllık Plan ve Müfredat Kazanım Listesi',
    formats: 'Word (.docx) · Excel (.xlsx) · PDF · CSV · Metin',
    purpose: 'Zümre yıllık planınız veya MEB kazanım çizelgesi. Hafta, ünite, kazanım kodu ve açıklamalarını sisteme işler.',
    exampleText: '14. Hafta | 3. Ünite Cebirsel İfadeler | M.8.2.1.1 | Basit cebirsel ifadeleri anlar ve farklı biçimlerde yazar.\n15. Hafta | 3. Ünite Cebirsel İfadeler | M.8.2.1.2 | Cebirsel ifadelerin çarpımını yapar.',
    icon: BookMarked,
  },
  {
    category: 'scenario',
    title: '3. Görev Yeri ve Ortak Sınav Senaryosu',
    formats: 'PDF · Word (.docx) · Fotoğraf · Metin',
    purpose: 'İl/ilçe zümre sınav senaryoları, MEB ortak yazılı konu-soru dağılım tablosu ve okulunuzdaki öğrenci seviyesi notları.',
    exampleText: 'İlçe Zümre 1. Dönem 2. Sınav Senaryosu: 8. Sınıf Matematik. 6 adet yeni nesil çoktan seçmeli, 4 adet açık uçlu kısa yanıtlı soru. Köy/ilçe merkezi karma seviye, işlem yükü dengeli.',
    icon: MapPin,
  },
  {
    category: 'exam_results',
    title: '4. Deneme / Sınav Sonuç Çizelgesi (İsteğe Bağlı)',
    formats: 'Excel (.xlsx) · CSV · PDF · e-Okul Not Çizelgesi',
    purpose: 'Ünite veya dönem sonunda yapılan deneme ve yazılı sonuçlarını analiz edip telafi planı çıkarmak için kullanılır.',
    exampleText: 'Sınıf: 8-A | Öğrenci: 30 | M.8.5.1.1: %82 doğru | M.8.2.1.1: %46 doğru',
    icon: BarChart3,
  },
];

export function DocumentsCenterView({
  uid,
  documents,
  scenarios,
  hasDemoData,
  onSlotsAdded,
  onOutcomesAdded,
  onScenarioAdded,
  onScenarioDeleted,
  onDocumentLogged,
  onSeedSample,
  onGoToExamAnalysis,
}: DocumentsCenterViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<DocumentCategory>('timetable');
  const [rawText, setRawText] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [processing, setProcessing] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Manual quick scenario form
  const [showManualScenario, setShowManualScenario] = useState(false);
  const [scenTitle, setScenTitle] = useState('');
  const [scenSchoolType, setScenSchoolType] = useState('');
  const [scenProvince, setScenProvince] = useState('');
  const [scenFormat, setScenFormat] = useState('');
  const [scenProfile, setScenProfile] = useState('');
  const [scenRules, setScenRules] = useState('');

  // Manual quick timetable slot form (works offline/static without backend)
  const [showManualSlot, setShowManualSlot] = useState(false);
  const [slotDay, setSlotDay] = useState(1);
  const [slotLessonNo, setSlotLessonNo] = useState(1);
  const [slotStart, setSlotStart] = useState('08:30');
  const [slotEnd, setSlotEnd] = useState('09:10');
  const [slotClass, setSlotClass] = useState('8-A');
  const [slotGrade, setSlotGrade] = useState('8. Sınıf');
  const [slotSubject, setSlotSubject] = useState('Matematik');
  const [slotRoom, setSlotRoom] = useState('');

  const handleUploadAndParse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedCategory === 'exam_results') {
      onGoToExamAnalysis();
      return;
    }
    if (!selectedFile && !rawText.trim()) {
      setError('Lütfen bir dosya seçin veya metin yapıştırın.');
      return;
    }

    setError(null);
    setSuccessMsg(null);
    setProcessing(true);

    try {
      const base64Data = selectedFile ? await fileToBase64(selectedFile) : undefined;
      const result = await parseUploadedDocument({
        category: selectedCategory,
        fileName: selectedFile?.name || 'Manuel_Metin.txt',
        mimeType: selectedFile?.type || 'text/plain',
        base64Data,
        rawText: rawText.trim(),
      });

      let savedCount = 0;
      if (selectedCategory === 'timetable' && result.slots?.length) {
        const saved = await saveTimetableBatch(uid, result.slots);
        onSlotsAdded(saved);
        savedCount = saved.length;
      } else if (selectedCategory === 'curriculum' && result.outcomes?.length) {
        const formatted = result.outcomes.map((o) => ({
          ...o,
          status: 'planned' as const,
          completedClasses: [],
          teacherNote: '',
        }));
        const saved = await saveOutcomesBatch(uid, formatted);
        onOutcomesAdded(saved);
        savedCount = saved.length;
      } else if (selectedCategory === 'scenario' && result.scenario) {
        const saved = await saveWorkplaceScenario(uid, {
          ...result.scenario,
          sourceFileName: selectedFile?.name || 'Manuel_Senaryo',
        });
        onScenarioAdded(saved);
        savedCount = 1;
      }

      const logged = await logUploadedDocument(uid, {
        category: selectedCategory,
        fileName: selectedFile?.name || 'Metin Girişi',
        fileType: selectedFile?.type || 'text/plain',
        extractedSummary: result.summary || `${savedCount} kayıt işlendi.`,
        itemCount: savedCount,
      });
      onDocumentLogged(logged);

      setSuccessMsg(`${savedCount} kayıt başarıyla sisteme aktarıldı: ${result.summary}`);
      setSelectedFile(null);
      setRawText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Belge ayrıştırılırken hata oluştu.');
    } finally {
      setProcessing(false);
    }
  };

  const handleSaveManualScenario = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scenTitle.trim() || !scenRules.trim()) return;
    setProcessing(true);
    setError(null);
    try {
      const saved = await saveWorkplaceScenario(uid, {
        title: scenTitle,
        schoolType: scenSchoolType || 'Devlet Okulu',
        provinceDistrict: scenProvince,
        examFormat: scenFormat || 'MEB Ortak Sınav Senaryosu',
        studentProfile: scenProfile,
        scenarioRules: scenRules,
        sourceFileName: 'Manuel Tanımlama',
      });
      onScenarioAdded(saved);
      setShowManualScenario(false);
      setScenTitle('');
      setScenRules('');
      setSuccessMsg('Görev yeri senaryosu kaydedildi.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Senaryo kaydedilemedi.');
    } finally {
      setProcessing(false);
    }
  };

  const handleSaveManualSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slotClass.trim() || !slotSubject.trim()) return;
    setProcessing(true);
    setError(null);
    try {
      const saved = await saveTimetableBatch(uid, [
        {
          dayOfWeek: slotDay,
          lessonNumber: slotLessonNo,
          startTime: slotStart,
          endTime: slotEnd,
          className: slotClass,
          gradeLevel: slotGrade,
          subject: slotSubject,
          room: slotRoom,
        },
      ]);
      onSlotsAdded(saved);
      setShowManualSlot(false);
      setSuccessMsg(`${slotClass} (${slotSubject}) ders saati programa eklendi.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ders saati kaydedilemedi.');
    } finally {
      setProcessing(false);
    }
  };

  const handleSeed = async () => {
    setSeeding(true);
    setError(null);
    try {
      await onSeedSample();
      setSuccessMsg('Örnek okul verileri (ders programı, kazanımlar ve zümre senaryosu) yüklendi.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Örnek veri yüklenemedi.');
    } finally {
      setSeeding(false);
    }
  };

  const activeSpec = DOC_REQUIREMENTS.find((d) => d.category === selectedCategory)!;

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
            Belgelerim ve Görev Yeri Kurulumu
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Sistemin sınıf bazlı kazanım listesi, günlük plan, soru bankası ve deneme analizi üretebilmesi için aşağıdaki belgeleri PDF, Word, Excel veya fotoğraf olarak yükleyebilirsiniz.
          </p>
        </div>
        {!hasDemoData && (
          <button
            type="button"
            onClick={handleSeed}
            disabled={seeding}
            className="px-4 py-2.5 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            {seeding ? 'Yükleniyor...' : 'Örnek Okul Verisi ile Hemen Dene'}
          </button>
        )}
      </div>

      {/* 4 Document Requirement Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {DOC_REQUIREMENTS.map((item) => {
          const Icon = item.icon;
          const isSelected = selectedCategory === item.category;
          const count = documents.filter((d) => d.category === item.category).length;
          return (
            <button
              key={item.category}
              type="button"
              onClick={() => {
                setSelectedCategory(item.category);
                setError(null);
                setSuccessMsg(null);
              }}
              className={`text-left p-5 rounded-xl border transition-colors ${
                isSelected
                  ? 'bg-blue-50/50 border-blue-600'
                  : 'bg-white border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-start justify-between gap-3 mb-2">
                <div className="flex items-center gap-2.5">
                  <Icon className={`w-5 h-5 shrink-0 ${isSelected ? 'text-blue-700' : 'text-slate-600'}`} />
                  <span className="font-semibold text-sm text-slate-900">{item.title}</span>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {count} belge
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed mb-2">{item.purpose}</p>
              <div className="text-xs font-mono text-slate-500">{item.formats}</div>
            </button>
          );
        })}
      </div>

      {/* Upload & Parse Form */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">{activeSpec.title} Yükle</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Dosya seçin veya içeriği doğrudan yapıştırın — yapay zeka alanları otomatik ayrıştırır.
            </p>
          </div>
          {selectedCategory !== 'exam_results' && (
            <div className="flex items-center gap-3 shrink-0">
              {selectedCategory === 'timetable' && (
                <button
                  type="button"
                  onClick={() => setShowManualSlot(!showManualSlot)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-300 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Manuel Ders Ekle
                </button>
              )}
              <button
                type="button"
                onClick={() => setRawText(activeSpec.exampleText)}
                className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
              >
                Örnek Metin Doldur
              </button>
            </div>
          )}
        </div>

        {showManualSlot && selectedCategory === 'timetable' && (
          <form onSubmit={handleSaveManualSlot} className="mb-5 p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
            <div className="text-xs font-semibold text-slate-900">Haftalık Programa Manuel Ders Ekle</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <select
                value={slotDay}
                onChange={(e) => setSlotDay(Number(e.target.value))}
                className="p-2 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value={1}>Pazartesi</option>
                <option value={2}>Salı</option>
                <option value={3}>Çarşamba</option>
                <option value={4}>Perşembe</option>
                <option value={5}>Cuma</option>
              </select>
              <input
                type="number"
                min={1}
                max={12}
                value={slotLessonNo}
                onChange={(e) => setSlotLessonNo(Number(e.target.value))}
                placeholder="Ders No"
                className="p-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
              />
              <input
                value={slotStart}
                onChange={(e) => setSlotStart(e.target.value)}
                placeholder="Başlangıç (08:30)"
                className="p-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
              />
              <input
                value={slotEnd}
                onChange={(e) => setSlotEnd(e.target.value)}
                placeholder="Bitiş (09:10)"
                className="p-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <input
                required
                value={slotClass}
                onChange={(e) => setSlotClass(e.target.value)}
                placeholder="Şube (8-A)"
                className="p-2 text-xs bg-white border border-slate-300 rounded-lg"
              />
              <input
                required
                value={slotGrade}
                onChange={(e) => setSlotGrade(e.target.value)}
                placeholder="Düzey (8. Sınıf)"
                className="p-2 text-xs bg-white border border-slate-300 rounded-lg"
              />
              <input
                required
                value={slotSubject}
                onChange={(e) => setSlotSubject(e.target.value)}
                placeholder="Ders (Matematik)"
                className="p-2 text-xs bg-white border border-slate-300 rounded-lg"
              />
              <input
                value={slotRoom}
                onChange={(e) => setSlotRoom(e.target.value)}
                placeholder="Derslik (İsteğe bağlı)"
                className="p-2 text-xs bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowManualSlot(false)}
                className="px-3 py-1.5 text-xs text-slate-600"
              >
                Vazgeç
              </button>
              <button
                type="submit"
                disabled={processing}
                className="px-4 py-1.5 bg-blue-700 text-white text-xs font-medium rounded-lg"
              >
                Dersi Ekle
              </button>
            </div>
          </form>
        )}

        {error && (
          <div className="mb-4 p-3.5 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2.5 text-xs text-red-800">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="mb-4 p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg flex items-start gap-2.5 text-xs text-emerald-800">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
        )}

        {selectedCategory === 'exam_results' ? (
          <div className="p-6 bg-slate-50 border border-slate-200 rounded-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="text-sm text-slate-700">
              Deneme ve yazılı sonuç çizelgelerini doğrudan <strong>Soru Bankası &amp; Deneme Analizi</strong> ekranından yükleyerek kazanım bazlı başarı grafiği ve telafi planı oluşturabilirsiniz.
            </div>
            <button
              type="button"
              onClick={onGoToExamAnalysis}
              className="px-4 py-2 bg-blue-700 text-white text-xs font-medium rounded-lg hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              Deneme Analizine Git
            </button>
          </div>
        ) : (
          <form onSubmit={handleUploadAndParse} className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <label className="flex flex-col items-center justify-center p-6 border border-dashed border-slate-300 rounded-lg bg-slate-50/60 hover:bg-slate-50 cursor-pointer transition-colors">
                <Upload className="w-6 h-6 text-slate-500 mb-2" />
                <span className="text-sm font-medium text-slate-800">
                  {selectedFile ? selectedFile.name : 'Bilgisayardan Dosya Seç'}
                </span>
                <span className="text-xs text-slate-500 mt-1">
                  PDF, .docx, .xlsx, .csv, .txt, .jpg, .png
                </span>
                <input
                  type="file"
                  accept=".pdf,.docx,.xlsx,.xls,.csv,.txt,.md,.json,image/*"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
              </label>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Veya İçeriği Metin Olarak Yapıştırın
                </label>
                <textarea
                  rows={5}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder={activeSpec.exampleText}
                  className="w-full p-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3">
              {selectedFile && (
                <button
                  type="button"
                  onClick={() => setSelectedFile(null)}
                  className="px-3 py-2 text-xs text-slate-600 hover:text-slate-900"
                >
                  Dosyayı Kaldır
                </button>
              )}
              <button
                type="submit"
                disabled={processing}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800 transition-colors disabled:opacity-50"
              >
                {processing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Belge Ayrıştırılıyor...
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4" />
                    Belgeyi Çözümle ve Sisteme Kaydet
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Workplace Scenarios Management */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Kayıtlı Görev Yeri Senaryoları</h2>
            <p className="text-xs text-slate-500">
              Günlük planlar ve dönem sonu soru bankaları seçili senaryonuzun kurallarına göre hazırlanır.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowManualScenario(!showManualScenario)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Manuel Senaryo Ekle
          </button>
        </div>

        {showManualScenario && (
          <form onSubmit={handleSaveManualScenario} className="mb-6 p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                required
                value={scenTitle}
                onChange={(e) => setScenTitle(e.target.value)}
                placeholder="Senaryo Başlığı (Örn. İlçe Ortak Sınav Senaryo 1)"
                className="p-2.5 text-sm bg-white border border-slate-300 rounded-lg"
              />
              <input
                value={scenSchoolType}
                onChange={(e) => setScenSchoolType(e.target.value)}
                placeholder="Okul Türü (Örn. Fen Lisesi / Köy Ortaokulu)"
                className="p-2.5 text-sm bg-white border border-slate-300 rounded-lg"
              />
              <input
                value={scenProvince}
                onChange={(e) => setScenProvince(e.target.value)}
                placeholder="İl / İlçe (Örn. Kayseri / Melikgazi)"
                className="p-2.5 text-sm bg-white border border-slate-300 rounded-lg"
              />
              <input
                value={scenFormat}
                onChange={(e) => setScenFormat(e.target.value)}
                placeholder="Sınav Formatı (Örn. 10 Açık Uçlu + 10 Test)"
                className="p-2.5 text-sm bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <input
              value={scenProfile}
              onChange={(e) => setScenProfile(e.target.value)}
              placeholder="Öğrenci Seviyesi / Sınıf Profili"
              className="w-full p-2.5 text-sm bg-white border border-slate-300 rounded-lg"
            />
            <textarea
              required
              rows={3}
              value={scenRules}
              onChange={(e) => setScenRules(e.target.value)}
              placeholder="Soru dağılımı ve senaryo kuralları..."
              className="w-full p-2.5 text-sm bg-white border border-slate-300 rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowManualScenario(false)}
                className="px-3 py-1.5 text-xs text-slate-600"
              >
                Vazgeç
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 bg-blue-700 text-white text-xs font-medium rounded-lg"
              >
                Kaydet
              </button>
            </div>
          </form>
        )}

        {scenarios.length === 0 ? (
          <p className="text-sm text-slate-500 py-4">
            Henüz görev yeri senaryosu eklenmedi. Yukarıdan senaryo belgesi yükleyebilir veya manuel ekleyebilirsiniz.
          </p>
        ) : (
          <div className="divide-y divide-slate-200">
            {scenarios.map((sc) => (
              <div key={sc.id} className="py-4 flex items-start justify-between gap-4">
                <div>
                  <div className="font-medium text-sm text-slate-900">{sc.title}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {sc.schoolType}
                    {sc.provinceDistrict ? ` · ${sc.provinceDistrict}` : ''}
                    {` · ${sc.examFormat}`}
                  </div>
                  <p className="text-xs text-slate-600 mt-2 leading-relaxed">{sc.scenarioRules}</p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteWorkplaceScenario(sc.id);
                    onScenarioDeleted(sc.id);
                  }}
                  title="Senaryoyu Sil"
                  className="p-2 text-slate-400 hover:text-red-600 transition-colors shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Uploaded Document History */}
      {documents.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-slate-900 mb-4">Yüklenen Belgeler Geçmişi</h2>
          <div className="divide-y divide-slate-200">
            {documents.map((d) => (
              <div key={d.id} className="py-3 flex items-center justify-between gap-4 text-sm">
                <div className="flex items-center gap-3 min-w-0">
                  <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 truncate">{d.fileName}</div>
                    <div className="text-xs text-slate-500 truncate">{d.extractedSummary}</div>
                  </div>
                </div>
                <div className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                  {d.itemCount} kayıt
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
