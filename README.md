# DersPusula — Akıllı Kazanım, Müfredat ve Değerlendirme Asistanı

**DersPusula**, öğretmenlerin sınıfa girdikleri anda ders programlarına göre o günün ve o sınıfın kazanımlarını görebilmeleri, günlük ders planlarını hızlıca hazırlayabilmeleri, müfredat takibi yapabilmeleri, ders sonu değerlendirme anketi doldurabilmeleri ve görev yeri senaryolarına göre soru bankası ile deneme analizi üretebilmeleri için geliştirilmiş tam kapsamlı bir eğitim asistanıdır.

---

## Temel Özellikler

- **Sınıfa Giriş ve Günün Kazanımları:** Haftalık ders programına ve seçili müfredat haftasına göre o günkü dersleri ve ilgili sınıfın kazanımlarını otomatik listeler; önceki haftalardan eksik veya telafi bekleyen kazanımları devir olarak gösterir.
- **Müfredat ve Kazanım Takibi:** Sınıf, ders ve durum (`Planlandı`, `İşleniyor`, `Tamamlandı`, `Telafi Gerekli`) bazında tüm yıllık kazanımları takip eder, öğretmen notlarını kaydeder.
- **Günlük Ders Planı Hazırlama:** Seçili sınıfın kazanımları, görev yeri senaryosu ve son ders sonu değerlendirme notları dikkate alınarak MEB uyumlu (Giriş, Keşfetme, Uygulama, Ölçme-Değerlendirme, Farklılaştırma ve Materyaller) günlük ders planı üretir, düzenler ve PDF olarak yazdırır.
- **Ders Sonu Öğretmen Değerlendirme Anketi:** Ders çıkışında kavrama düzeyi, sınıf katılımı, süre yönetimi ve zorlanılan kavram yanılgılarını kaydeder; kazanımın müfredat takip durumunu otomatik günceller.
- **Görev Yeri Senaryolu Soru Bankası ve Deneme Analizi:**
  - İl/ilçe zümre ortak sınav senaryolarına ve ders sonu geri bildirimlerine göre çoktan seçmeli, açık uçlu, boşluk doldurma veya doğru/yanlış soruları ile çözüm anahtarı üretir.
  - Yüklenen deneme/yazılı sonuçlarını kazanım başarı yüzdeleri, yaygın hata örüntüleri ve telafi/etüt planı ile analiz eder.

---

## Sisteme Yüklenmesi Gereken Belgeler

Uygulama içindeki **Belgelerim** sekmesinden aşağıdaki belgeleri **PDF, Word (`.docx`), Excel (`.xlsx`/`.xls`), `.csv`, `.txt` veya fotoğraf (`.jpg`/`.png`)** formatında yükleyebilir ya da metin olarak yapıştırabilirsiniz:

1. **Haftalık Ders Programı:** e-Okul veya okul idaresinden alınan gün, ders saati, sınıf ve ders bilgilerini içeren çizelge.
2. **Yıllık Plan / Müfredat Kazanım Listesi:** Hafta, ünite, kazanım kodu ve kazanım metinlerini içeren MEB veya zümre yıllık planı.
3. **Görev Yeri ve Sınav Senaryosu:** İl/ilçe ortak sınav senaryoları, konu-soru dağılım tabloları ve okul/öğrenci profili notları.
4. **Deneme / Sınav Sonuç Listesi (İsteğe Bağlı):** Ünite veya dönem sonu analizi için optik okuyucu çıktısı veya sınıf kazanım başarı çizelgesi.

> İlk kurulumda belge yüklemeden denemek için **Belgelerim** sayfasındaki **"Örnek Okul Verisi ile Hemen Dene"** butonunu kullanabilirsiniz.

---

## Kullanılan Teknolojiler

- **Arayüz:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons
- **Sunucu ve Yapay Zeka Entegrasyonu:** Node.js, Express, `@google/genai`, `mammoth` (`.docx`), `xlsx` (`.xlsx`/`.xls`)
- **Kimlik Doğrulama ve Veritabanı:** Firebase Authentication (Google & E-posta/Şifre) ve Cloud Firestore (`firestore.rules` ile kullanıcı bazlı erişim kontrolü)

---

## Kurulum ve Çalıştırma

### 1. Bağımlılıkları Yükleyin

```bash
npm install
```

### 2. Ortam Değişkenlerini Ayarlayın

`.env.example` dosyasını kopyalayarak `.env` dosyasını oluşturun ve kendi anahtarınızı girin:

```bash
cp .env.example .env
```

`.env` içeriği:

```env
GEMINI_API_KEY="KENDI_GEMINI_API_ANAHTARINIZ"
APP_URL="http://localhost:3000"
```

### 3. Firebase Kimlik Doğrulama Ayarı

Proje varsayılan olarak Google ile girişi ve e-posta/şifre kaydını destekler. E-posta/şifre ile giriş özelliğinin aktif olması için Firebase Console üzerinden **Authentication > Sign-in method > Email/Password** sağlayıcısını etkinleştirin ve güvenlik kurallarını (`firestore.rules`) dağıtın.

### 4. Geliştirme Sunucusunu Başlatın

```bash
npm run dev
```

Uygulama varsayılan olarak `http://localhost:3000` adresinde çalışır.

### 5. Üretim Derlemesi (Production Build)

```bash
npm run build
npm start
```

### 6. GitHub Pages Üzerinde HTML (`index.html`) Olarak Yayınlama

GitHub Pages statik HTML barındırdığı için repo kökündeki `index.html` yerine derlenmiş HTML çıktısının yayınlanması gerekir (aksi halde tarayıcı `.tsx` dosyasını çalıştıramadığı için beyaz sayfa görünür):

- **Yöntem 1 — Hazır `docs/index.html` Klasörü ile (En Kolay):**
  1. GitHub deponuzda **Settings > Pages** bölümüne girin.
  2. **Source:** `Deploy from a branch` seçin.
  3. **Branch:** `main`, **Folder:** `/docs` seçip **Save** butonuna basın.
  4. Kodda değişiklik yaptıktan sonra `npm run build:pages` komutu ile `docs/` klasörünü güncelleyebilirsiniz.
- **Yöntem 2 — Otomatik GitHub Actions ile:**
  - **Settings > Pages > Source** alanından **GitHub Actions** seçin; `.github/workflows/deploy.yml` her `main` push işleminde `dist/index.html` çıktısını otomatik yayınlar.
- **Firebase Yetkili Alan Adı Notu:** Google ile giriş özelliğinin GitHub Pages adresinizde çalışması için Firebase Console > **Authentication > Settings > Authorized domains** listesine `<kullanici-adiniz>.github.io` alan adını ekleyin.
- *Not:* Statik HTML (GitHub Pages) modunda ders programı, kazanım takibi, günlük plan düzenleme/yazdırma, ders sonu anketi ve örnek veri özellikleri doğrudan çalışır; yapay zeka ile otomatik belge ayrıştırma ve soru üretimi için tam sunucu (`npm start` veya bulut yayın bağlantısı) gerekir.

---

## Proje Dizini

```text
├── server.ts                     # Express sunucusu ve belge ayrıştırma / plan / soru API uçları
├── firestore.rules               # Cloud Firestore güvenlik kuralları
├── firebase-blueprint.json       # Veri modeli şeması
├── src/
│   ├── App.tsx                   # Ana çalışma alanı, kimlik doğrulama ve navigasyon
│   ├── firebase.ts               # Firebase istemci yapılandırması ve hata yönetimi
│   ├── types.ts                  # Ortak TypeScript arayüzleri
│   ├── services/
│   │   ├── apiService.ts         # Sunucu API istemci fonksiyonları
│   │   └── firestoreService.ts   # Firestore okuma/yazma servisleri
│   └── components/
│       ├── AuthScreen.tsx
│       ├── ClassroomTodayView.tsx
│       ├── CurriculumTrackerView.tsx
│       ├── LessonPlanView.tsx
│       ├── LessonSurveyView.tsx
│       ├── AssessmentHubView.tsx
│       ├── DocumentsCenterView.tsx
│       └── ErrorBoundary.tsx
└── .env.example                  # Örnek ortam değişkenleri
```

---

## Güvenlik Notu

- `GEMINI_API_KEY` yalnızca sunucu tarafında (`server.ts`) kullanılır ve tarayıcıya gönderilmez.
- `.env*` dosyaları `.gitignore` ile GitHub gönderiminden hariç tutulmuştur.
- Firestore verileri yalnızca doğrulanan oturum sahibinin kendi kayıtlarına (`ownerId == request.auth.uid`) erişebileceği şekilde korunur.
