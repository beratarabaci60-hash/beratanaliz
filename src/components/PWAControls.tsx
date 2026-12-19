import {Download, Share2, WifiOff, X} from 'lucide-react';
import {useState} from 'react';
import {useOnlineStatus, usePWAInstall} from '../hooks/usePWAInstall.ts';

export function PWAInstallButton({compact = false}: {compact?: boolean}) {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`flex items-center justify-center gap-2 rounded-xl bg-emerald-500 text-zinc-950 font-semibold transition hover:bg-emerald-400 active:scale-[0.98] whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-2 text-xs' : 'w-full px-4 py-3 text-sm'
        }`}
      >
        <Download className="w-4 h-4" />
        <span>Uygulamayı Yükle</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowIOSGuide(true)}
        className={`flex items-center justify-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 text-emerald-300 font-medium transition hover:bg-emerald-500/20 whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-2 text-xs' : 'w-full px-4 py-3 text-sm'
        }`}
      >
        <Share2 className="w-4 h-4" />
        <span>{isIOS ? 'iPhone Ana Ekrana Ekle' : 'Ana Ekrana Ekle'}</span>
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-emerald-500/25 bg-[#0d1411] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-white">
                Ana Ekrana Uygulama Olarak Ekle
              </h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-400 hover:bg-white/5 hover:text-white"
                aria-label="Kapat"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-sm leading-relaxed text-zinc-300">
              <p>
                <strong className="text-emerald-400">iPhone / Safari:</strong> Alt araç çubuğundaki{' '}
                <strong className="text-white">Paylaş</strong> simgesine dokunun, ardından{' '}
                <strong className="text-white">Ana Ekrana Ekle</strong> seçeneğini seçip onaylayın.
              </p>
              <p>
                <strong className="text-emerald-400">Android / Chrome:</strong> Sağ üst menüden{' '}
                <strong className="text-white">Ana ekrana ekle</strong> veya{' '}
                <strong className="text-white">Uygulamayı yükle</strong> seçeneğini kullanın.
              </p>
              <p className="text-xs text-zinc-400">
                Kurulum için App Store gerekmez; uygulama HTTPS üzerinden tam ekran (standalone) çalışır.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 w-full rounded-xl bg-emerald-500 py-3 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 transition"
            >
              Anladım
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineBanner() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;
  return (
    <div className="fixed bottom-20 left-4 right-4 lg:bottom-4 lg:left-auto lg:right-4 z-50 flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-950/90 px-4 py-2.5 text-xs font-medium text-amber-200 backdrop-blur-md shadow-xl">
      <WifiOff className="w-4 h-4 shrink-0 text-amber-400" />
      <span>Çevrimdışı mod: Önbelleğe alınmış son veriler gösteriliyor.</span>
    </div>
  );
}
