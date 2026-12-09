import React, { useState } from 'react';
import {
  auth,
  googleProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  updateProfile,
} from '../firebase';
import { BookOpenCheck, Lock, Mail, User, ArrowRight, AlertCircle } from 'lucide-react';

export function AuthScreen() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const mapAuthError = (err: unknown): string => {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/operation-not-allowed') {
      return 'E-posta/Şifre girişi Firebase Console > Authentication > Sign-in method bölümünden henüz etkinleştirilmemiş. Hemen kullanmak için "Google ile Giriş Yap" seçeneğini kullanabilirsiniz.';
    }
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      return 'E-posta veya şifre hatalı. Lütfen bilgilerinizi kontrol edin.';
    }
    if (code === 'auth/email-already-in-use') {
      return 'Bu e-posta adresi ile daha önce hesap oluşturulmuş. Giriş yapmayı deneyin.';
    }
    if (code === 'auth/weak-password') {
      return 'Şifreniz en az 6 karakter uzunluğunda olmalıdır.';
    }
    if (code === 'auth/invalid-email') {
      return 'Lütfen geçerli bir e-posta adresi girin.';
    }
    if (code === 'auth/popup-closed-by-user') {
      return 'Google giriş penceresi kapatıldı.';
    }
    return err instanceof Error ? err.message : 'Giriş sırasında bir hata oluştu.';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      if (mode === 'register') {
        if (!username.trim()) {
          throw new Error('Lütfen bir kullanıcı adı (ad soyad) girin.');
        }
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: username.trim() });
        await sendEmailVerification(cred.user);
        setInfo('Hesabınız oluşturuldu ve doğrulama bağlantısı e-postanıza gönderildi.');
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-center py-10 px-4 sm:px-8">
      <div className="max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-8 sm:p-10 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5 text-blue-700 mb-6">
              <BookOpenCheck className="w-6 h-6" />
              <span className="font-display font-bold text-lg tracking-tight text-slate-900">
                DersPusula
              </span>
            </div>

            <h1 className="text-3xl sm:text-4xl font-semibold text-slate-900 tracking-tight leading-tight text-balance mb-4">
              Sınıfa Girdiğiniz Anda Günün Kazanımları ve Planınız Hazır
            </h1>
            <p className="text-base text-slate-600 leading-relaxed mb-8">
              Haftalık ders programınızı ve yıllık planınızı bir kez yükleyin; DersPusula hangi sınıfa girdiğinizde o günün kazanımlarını listelesin, günlük planınızı hazırlasın ve dönem sonunda görev yeri senaryonuza uygun soru bankası ile deneme analizi üretsin.
            </p>

            <div className="space-y-4 border-t border-slate-200 pt-6">
              <h2 className="text-sm font-semibold text-slate-900">
                Başlamak İçin Yükleyebileceğiniz 4 Temel Belge
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="font-medium text-slate-900 mb-1">01. Haftalık Ders Programı</div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    e-Okul veya idare programı (PDF, Excel, Word veya fotoğraf)
                  </p>
                </div>
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="font-medium text-slate-900 mb-1">02. Yıllık Plan / Müfredat</div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    MEB / zümre yıllık planı (.docx, .xlsx, .pdf veya metin)
                  </p>
                </div>
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="font-medium text-slate-900 mb-1">03. Görev Yeri Senaryoları</div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    İl/ilçe ortak sınav senaryosu, okul ve öğrenci profili
                  </p>
                </div>
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="font-medium text-slate-900 mb-1">04. Deneme / Sınav Sonuçları</div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Ünite sonu optik veya e-Okul sonuç çizelgesi (isteğe bağlı)
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-4 border-t border-slate-100 text-xs text-slate-500">
            Verileriniz yalnızca kendi öğretmen hesabınıza özel olarak bulutta saklanır.
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-8 flex flex-col justify-center">
          <div className="mb-6">
            <h2 className="text-xl font-semibold text-slate-900 mb-1">
              {mode === 'login' ? 'Öğretmen Girişi' : 'Yeni Öğretmen Hesabı'}
            </h2>
            <p className="text-sm text-slate-500">
              {mode === 'login'
                ? 'Kullanıcı bilgileriniz veya Google hesabınız ile devam edin.'
                : 'Kullanıcı adınızı ve şifrenizi belirleyerek hesabınızı oluşturun.'}
            </p>
          </div>

          <div className="flex p-1 bg-slate-100 rounded-lg mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Giriş Yap
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Kullanıcı Oluştur
            </button>
          </div>

          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2.5 text-xs text-red-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {info && (
            <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800">
              {info}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Kullanıcı Adı (Ad Soyad)
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Örn. Ayşe Yılmaz"
                    className="w-full pl-9 pr-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                E-posta Adresi
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ogretmen@okul.edu.tr"
                  className="w-full pl-9 pr-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Şifre
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="En az 6 karakter"
                  className="w-full pl-9 pr-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800 transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-2"
            >
              {loading
                ? 'İşleniyor...'
                : mode === 'login'
                  ? 'Şifre ile Giriş Yap'
                  : 'Hesabı Oluştur'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-200" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="bg-white px-3 text-slate-400">veya</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="w-full py-2.5 px-4 bg-white border border-slate-300 text-slate-800 text-sm font-medium rounded-lg hover:bg-slate-50 transition-colors disabled:opacity-50"
          >
            Google ile Hızlı Giriş Yap
          </button>
        </div>
      </div>
    </div>
  );
}
