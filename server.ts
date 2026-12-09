import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { GoogleGenAI, Type } from '@google/genai';
import mammoth from 'mammoth';
import * as XLSX from 'xlsx';

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '25mb' }));

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY sunucu ortam değişkeni tanımlı değil.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function extractTextOrMultimodalParts(params: {
  fileName?: string;
  mimeType?: string;
  base64Data?: string;
  rawText?: string;
}): Promise<{ textContext: string; inlinePart?: { inlineData: { mimeType: string; data: string } } }> {
  const { fileName = '', mimeType = '', base64Data = '', rawText = '' } = params;

  if (rawText.trim() && !base64Data) {
    return { textContext: rawText.trim() };
  }

  if (!base64Data) {
    return { textContext: '' };
  }

  const lowerName = fileName.toLowerCase();
  const buffer = Buffer.from(base64Data, 'base64');

  // Word (.docx)
  if (
    lowerName.endsWith('.docx') ||
    mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    const result = await mammoth.extractRawText({ buffer });
    return { textContext: `${rawText ? rawText + '\n\n' : ''}${result.value}`.trim() };
  }

  // Excel (.xlsx / .xls)
  if (
    lowerName.endsWith('.xlsx') ||
    lowerName.endsWith('.xls') ||
    mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
    mimeType === 'application/vnd.ms-excel'
  ) {
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    const sheetsText = workbook.SheetNames.map((sheetName) => {
      const sheet = workbook.Sheets[sheetName];
      const csv = XLSX.utils.sheet_to_csv(sheet);
      return `--- Sayfa: ${sheetName} ---\n${csv}`;
    }).join('\n\n');
    return { textContext: `${rawText ? rawText + '\n\n' : ''}${sheetsText}`.trim() };
  }

  // Plain text / CSV / JSON / Markdown
  if (
    mimeType.startsWith('text/') ||
    mimeType === 'application/json' ||
    lowerName.endsWith('.csv') ||
    lowerName.endsWith('.txt') ||
    lowerName.endsWith('.md') ||
    lowerName.endsWith('.json')
  ) {
    const decoded = buffer.toString('utf-8');
    return { textContext: `${rawText ? rawText + '\n\n' : ''}${decoded}`.trim() };
  }

  // PDF or Image -> send directly as inlineData to Gemini multimodal
  const resolvedMime =
    mimeType ||
    (lowerName.endsWith('.pdf')
      ? 'application/pdf'
      : lowerName.endsWith('.png')
        ? 'image/png'
        : lowerName.endsWith('.webp')
          ? 'image/webp'
          : 'image/jpeg');

  return {
    textContext: rawText.trim(),
    inlinePart: {
      inlineData: {
        mimeType: resolvedMime,
        data: base64Data,
      },
    },
  };
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: 'Gemini API anahtarı geçersiz veya yetkisiz. Lütfen Settings > Secrets panelinden kontrol edin.',
    };
  }
  if (msg.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'API kullanım kotası aşıldı. Lütfen bir süre bekleyin veya Settings > Secrets üzerinden anahtarınızı kontrol edin.',
    };
  }
  return { status: 500, message: msg || 'Yapay zeka servisinde bir hata oluştu.' };
}

// 1. Parse Uploaded Document (Timetable, Curriculum, Workplace Scenario, Exam Results)
app.post('/api/parse-document', async (req, res) => {
  try {
    const { category, fileName, mimeType, base64Data, rawText } = req.body as {
      category: 'timetable' | 'curriculum' | 'scenario' | 'exam_results';
      fileName?: string;
      mimeType?: string;
      base64Data?: string;
      rawText?: string;
    };

    if (!category) {
      res.status(400).json({ error: 'Belge kategorisi belirtilmelidir.' });
      return;
    }

    const ai = getGeminiClient();
    const extracted = await extractTextOrMultimodalParts({ fileName, mimeType, base64Data, rawText });

    if (!extracted.textContext && !extracted.inlinePart) {
      res.status(400).json({ error: 'Okunabilecek bir dosya veya metin içeriği bulunamadı.' });
      return;
    }

    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
    if (extracted.inlinePart) {
      parts.push(extracted.inlinePart);
    }

    if (category === 'timetable') {
      parts.push({
        text: `Aşağıdaki öğretmen haftalık ders programını analiz et ve JSON formatında çıkar.
dayOfWeek: 1=Pazartesi, 2=Salı, 3=Çarşamba, 4=Perşembe, 5=Cuma, 6=Cumartesi, 7=Pazar.
lessonNumber: 1'den 12'ye kadar ders saati sırası.
startTime / endTime: HH:MM formatında (belgede yoksa MEB standart saatleri 08:30-09:10 vb. kullan).
className: örn "8-A", "10-B".
gradeLevel: örn "8. Sınıf", "10. Sınıf".
subject: ders adı.
Belge adı: ${fileName || 'Metin'}
İçerik:
${extracted.textContext}`,
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          systemInstruction: 'Sen Türkiye MEB sistemini iyi bilen bir eğitim veri ayrıştırma asistanısın. Yalnızca şemaya uygun JSON döndür.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              slots: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    dayOfWeek: { type: Type.INTEGER },
                    lessonNumber: { type: Type.INTEGER },
                    startTime: { type: Type.STRING },
                    endTime: { type: Type.STRING },
                    className: { type: Type.STRING },
                    gradeLevel: { type: Type.STRING },
                    subject: { type: Type.STRING },
                    room: { type: Type.STRING },
                  },
                  required: ['dayOfWeek', 'lessonNumber', 'startTime', 'endTime', 'className', 'gradeLevel', 'subject'],
                },
              },
            },
            required: ['summary', 'slots'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
      return;
    }

    if (category === 'curriculum') {
      parts.push({
        text: `Aşağıdaki yıllık plan / müfredat kazanım belgesini analiz et ve tüm kazanımları yapılandırılmış JSON olarak çıkar.
gradeLevel: örn "8. Sınıf".
subject: ders adı.
weekNumber: 1 ile 40 arası hafta numarası (tarih aralığı verilmişse Eylül 2. haftasını 1. hafta sayarak sırala).
unitName: Ünite veya tema adı.
outcomeCode: Kazanım/öğrenme çıktısı kodu (yoksa örn "K.1.1" üret).
outcomeText: Kazanım metni.
Belge adı: ${fileName || 'Metin'}
İçerik:
${extracted.textContext}`,
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          systemInstruction: 'Sen Türkiye MEB müfredatı ve Türkiye Yüzyılı Maarif Modeli konusunda uzman bir eğitim asistanısın. Belgedeki her kazanımı eksiksiz ayrıştır.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              outcomes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    gradeLevel: { type: Type.STRING },
                    subject: { type: Type.STRING },
                    weekNumber: { type: Type.INTEGER },
                    unitName: { type: Type.STRING },
                    outcomeCode: { type: Type.STRING },
                    outcomeText: { type: Type.STRING },
                  },
                  required: ['gradeLevel', 'subject', 'weekNumber', 'unitName', 'outcomeCode', 'outcomeText'],
                },
              },
            },
            required: ['summary', 'outcomes'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
      return;
    }

    if (category === 'scenario') {
      parts.push({
        text: `Aşağıdaki görev yeri / okul profili / il-ilçe ortak sınav senaryosu belgesini analiz et ve JSON olarak yapılandır.
Belge adı: ${fileName || 'Metin'}
İçerik:
${extracted.textContext}`,
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          systemInstruction: 'Sen ölçme ve değerlendirme uzmanısın. Belgedeki okul türü, il/ilçe, sınav senaryo kuralları, soru dağılımı ve öğrenci profilini net biçimde çıkar.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              scenario: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  schoolType: { type: Type.STRING },
                  provinceDistrict: { type: Type.STRING },
                  examFormat: { type: Type.STRING },
                  studentProfile: { type: Type.STRING },
                  scenarioRules: { type: Type.STRING },
                },
                required: ['title', 'schoolType', 'examFormat', 'scenarioRules'],
              },
            },
            required: ['summary', 'scenario'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
      return;
    }

    res.status(400).json({ error: 'Desteklenmeyen belge kategorisi.' });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// 2. Generate Daily Lesson Plan
app.post('/api/generate-lesson-plan', async (req, res) => {
  try {
    const { className, gradeLevel, subject, durationMinutes, dateStr, outcomes, scenario, recentEvaluations } = req.body;
    const ai = getGeminiClient();

    const outcomeLines = (outcomes || [])
      .map((o: { outcomeCode: string; outcomeText: string; unitName: string }) => `- [${o.outcomeCode}] (${o.unitName}): ${o.outcomeText}`)
      .join('\n');

    const evalLines = (recentEvaluations || [])
      .slice(0, 5)
      .map((e: { dateStr: string; outcomeCode: string; masteryLevel: string; difficulties?: string; nextAction?: string }) =>
        `- ${e.dateStr} (${e.outcomeCode}): Düzey=${e.masteryLevel}, Zorluk=${e.difficulties || 'Yok'}, Aksiyon=${e.nextAction || 'Yok'}`
      )
      .join('\n');

    const scenarioContext = scenario
      ? `Görev Yeri Senaryosu: ${scenario.title} (${scenario.schoolType}, ${scenario.provinceDistrict || ''}). Öğrenci Profili: ${scenario.studentProfile || 'Standart'}. Kurallar: ${scenario.scenarioRules}`
      : 'Görev Yeri Senaryosu: Standart MEB sınıf ortamı.';

    const prompt = `Sınıf: ${className} (${gradeLevel})
Ders: ${subject}
Tarih: ${dateStr}
Süre: ${durationMinutes || 40} dakika
Hedef Kazanımlar:
${outcomeLines || 'Genel tekrar ve pekiştirme'}

${scenarioContext}

Son Ders Sonu Değerlendirme Notları:
${evalLines || 'Henüz geçmiş değerlendirme kaydı yok.'}

Yukarıdaki bilgilere göre uygulanabilir, somut, dakika planlı, sınıfın seviyesine ve varsa geçmiş zorluklara dikkat eden kapsamlı ama özlü bir Türkçe günlük ders planı oluştur.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction: 'Sen deneyimli bir Türk öğretmen ve eğitim programı geliştirme uzmanısın. Planların sınıfta doğrudan uygulanabilir, somut etkinlikler, örnek sorular ve ölçme-değerlendirme adımları içermeli.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            warmUp: { type: Type.STRING, description: 'Giriş, dikkat çekme ve ön bilgi yoklama (yaklaşık 5-8 dk)' },
            exploration: { type: Type.STRING, description: 'Keşfetme, konu anlatımı ve etkileşimli işleniş (yaklaşık 15-20 dk)' },
            practice: { type: Type.STRING, description: 'Uygulama, sınıf içi etkinlik ve örnek çözümleri (yaklaşık 10-12 dk)' },
            assessment: { type: Type.STRING, description: 'Ölçme-değerlendirme, çıkış bileti ve ödev (yaklaşık 5 dk)' },
            differentiation: { type: Type.STRING, description: 'Destekleme ve zenginleştirme önerileri' },
            materials: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['title', 'warmUp', 'exploration', 'practice', 'assessment', 'differentiation', 'materials'],
        },
      },
    });

    res.json(JSON.parse((response.text ?? '{}').trim()));
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// 3. Generate Tailored End-of-Lesson Teacher Reflection Questions
app.post('/api/generate-survey-questions', async (req, res) => {
  try {
    const { className, subject, outcomeCode, outcomeText, lessonTitle } = req.body;
    const ai = getGeminiClient();

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Sınıf: ${className}, Ders: ${subject}, Plan Başlığı: ${lessonTitle || '-'}, Kazanım [${outcomeCode}]: ${outcomeText}.
Ders çıkışında öğretmenin 30 saniyede yanıtlayacağı, doğrudan bu kazanımın öğrenilme kalitesini ve kavram yanılgılarını ölçen 3 kısa öz-değerlendirme sorusu üret.`,
      config: {
        systemInstruction: 'Kısa, net ve pedagojik açıdan anlamlı 3 Türkçe soru döndür.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            questions: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['questions'],
        },
      },
    });

    res.json(JSON.parse((response.text ?? '{}').trim()));
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// 4. Generate Scenario-Aligned Question Bank
app.post('/api/generate-question-bank', async (req, res) => {
  try {
    const { gradeLevel, subject, unitScope, outcomes, scenario, evaluations, questionCount, difficultyMix, questionTypes } = req.body;
    const ai = getGeminiClient();

    const outcomeTextList = (outcomes || [])
      .map((o: { outcomeCode: string; outcomeText: string; status: string }) => `- [${o.outcomeCode}] (Durum: ${o.status}): ${o.outcomeText}`)
      .join('\n');

    const struggleSummary = (evaluations || [])
      .filter((e: { masteryLevel: string; difficulties?: string }) => e.masteryLevel !== 'full' || e.difficulties)
      .slice(0, 8)
      .map((e: { className: string; outcomeCode: string; masteryLevel: string; difficulties?: string }) =>
        `- ${e.className} [${e.outcomeCode}] (${e.masteryLevel}): ${e.difficulties || 'Kısmi anlama'}`
      )
      .join('\n');

    const prompt = `Sınıf Düzeyi: ${gradeLevel}
Ders: ${subject}
Kapsam: ${unitScope || 'Seçili ünite / müfredat sonu'}
İstenen Soru Sayısı: ${Math.min(Math.max(Number(questionCount) || 8, 3), 20)}
Zorluk Dağılımı: ${difficultyMix || 'Dengeli (Kolay, Orta, Zor, Beceri Temelli)'}
Soru Tipleri: ${(questionTypes || ['Çoktan Seçmeli', 'Açık Uçlu']).join(', ')}

Görev Yeri Senaryosu:
Başlık: ${scenario?.title || 'Genel MEB Senaryosu'}
Okul Türü / Bölge: ${scenario?.schoolType || '-'} / ${scenario?.provinceDistrict || '-'}
Sınav Formatı: ${scenario?.examFormat || 'Ortak Yazılı / Deneme'}
Öğrenci Profili: ${scenario?.studentProfile || '-'}
Senaryo Kuralları: ${scenario?.scenarioRules || 'MEB kazanım temelli ölçme ilkelerine uygun sorular hazırla.'}

Kazanımlar:
${outcomeTextList}

Ders Sonu Değerlendirmelerinden Gelen Kritik Notlar (Bu konulara özel ağırlık ver):
${struggleSummary || 'Belirgin ek zorluk kaydı girilmemiş.'}

Her soruyu bir kazanım koduna bağla, görev yeri senaryosunun bağlamına ve sınav formatına tam uyumlu üret, çoktan seçmelilerde 4 veya 5 şık (A, B, C, D) ver ve her soru için ayrıntılı çözüm açıklaması yaz.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction: 'Sen Türkiye MEB müfredatına, ortak sınav senaryolarına ve LGS/YKS soru yazım tekniklerine hakim uzman bir ölçme değerlendirme yazarısın. Bilimsel açıdan hatasız, net, Türkçe imlası kusursuz sorular üret.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  outcomeCode: { type: Type.STRING },
                  difficulty: { type: Type.STRING },
                  questionType: { type: Type.STRING },
                  stem: { type: Type.STRING },
                  options: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  correctAnswer: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                  scenarioTag: { type: Type.STRING },
                },
                required: ['id', 'outcomeCode', 'difficulty', 'questionType', 'stem', 'correctAnswer', 'explanation', 'scenarioTag'],
              },
            },
          },
          required: ['title', 'questions'],
        },
      },
    });

    res.json(JSON.parse((response.text ?? '{}').trim()));
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// 5. Analyze Mock Exam Results
app.post('/api/analyze-exam', async (req, res) => {
  try {
    const { examTitle, className, subject, dateStr, rawResultsText, base64Data, mimeType, fileName, outcomes, scenario } = req.body;
    const ai = getGeminiClient();

    const extracted = await extractTextOrMultimodalParts({
      fileName,
      mimeType,
      base64Data,
      rawText: rawResultsText,
    });

    if (!extracted.textContext && !extracted.inlinePart) {
      res.status(400).json({ error: 'Deneme analizi için sınav sonuç verisi veya dosyası yüklemelisiniz.' });
      return;
    }

    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
    if (extracted.inlinePart) {
      parts.push(extracted.inlinePart);
    }

    const outcomeLines = (outcomes || [])
      .map((o: { outcomeCode: string; outcomeText: string }) => `- [${o.outcomeCode}]: ${o.outcomeText}`)
      .join('\n');

    parts.push({
      text: `Sınav Başlığı: ${examTitle}
Sınıf: ${className}
Ders: ${subject}
Tarih: ${dateStr}
Görev Yeri Senaryosu: ${scenario ? `${scenario.title} - ${scenario.scenarioRules}` : 'Standart MEB'}

İlgili Müfredat Kazanımları:
${outcomeLines || 'Belgedeki kazanımları baz al.'}

Sınav Sonuç Verisi (${fileName || 'Manuel Veri'}):
${extracted.textContext}

Bu sınav sonuçlarını analiz et:
1. Öğrenci sayısını ve sınıf ortalama puanını (100 üzerinden veya net bazlı belirt) hesapla.
2. Her kazanım için başarı yüzdesini (0-100), yaygın hata/çeldirici örüntüsünü ve öncelik durumunu ("Kritik" < %50, "Destek" %50-%74, "Yeterli" >= %75) çıkar.
3. Öğretmen için yönetici özeti (aiSummary) ve gelecek haftalara yönelik somut telafi/etüt planı (remediationPlan) oluştur.`,
    });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: { parts },
      config: {
        systemInstruction: 'Sen eğitim veri analisti ve ölçme-değerlendirme uzmanısın. Verilen deneme/sınav sonuçlarından gerçekçi, sayısal tutarlılığa sahip kazanım bazlı analiz ve uygulanabilir telafi planı üret.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            studentCount: { type: Type.INTEGER },
            averageScore: { type: Type.NUMBER },
            outcomeBreakdown: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  outcomeCode: { type: Type.STRING },
                  outcomeText: { type: Type.STRING },
                  successRate: { type: Type.NUMBER },
                  commonMistake: { type: Type.STRING },
                  priority: { type: Type.STRING },
                },
                required: ['outcomeCode', 'outcomeText', 'successRate', 'commonMistake', 'priority'],
              },
            },
            aiSummary: { type: Type.STRING },
            remediationPlan: { type: Type.STRING },
          },
          required: ['studentCount', 'averageScore', 'outcomeBreakdown', 'aiSummary', 'remediationPlan'],
        },
      },
    });

    res.json(JSON.parse((response.text ?? '{}').trim()));
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
