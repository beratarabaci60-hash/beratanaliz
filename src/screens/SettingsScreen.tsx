import {
  ArrowLeft,
  Bell,
  BellRing,
  Database,
  Globe,
  Monitor,
  RefreshCw,
  Shield,
  Smartphone,
  Star,
  Volume2,
} from 'lucide-react';
import {useState} from 'react';
import {PWAInstallButton} from '../components/PWAControls.tsx';
import {
  getNotificationPermission,
  type LiveAlertEvent,
  requestNotificationPermission,
} from '../services/notifications.ts';
import type {AppPreferences, ViewMode} from '../types/match.ts';

function ToggleRow({
  icon: Icon,
  title,
  description,
  checked,
  onToggle,
}: {
  icon: typeof Bell;
  title: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 p-4">
      <div className="flex items-center gap-3 min-w-0">
        <Icon className="w-4 h-4 text-emerald-400 shrink-0" />
        <div className="min-w-0">
          <div className="text-sm font-medium text-white">{title}</div>
          <div className="text-xs text-zinc-400">{description}</div>
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={onToggle}
        className={`relative h-7 w-12 shrink-0 rounded-full transition ${
          checked ? 'bg-emerald-500' : 'bg-zinc-700'
        }`}
      >
        <span
          className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-transform ${
            checked ? 'left-6' : 'left-1'
          }`}
        />
      </button>
    </div>
  );
}

export function SettingsScreen({
  preferences,
  aiEnabled,
  onUpdatePreferences,
  onBack,
  onClearAllData,
  onTestAlert,
}: {
  preferences: AppPreferences;
  aiEnabled: boolean;
  onUpdatePreferences: (next: AppPreferences) => void;
  onBack: () => void;
  onClearAllData: () => void;
  onTestAlert: (event: LiveAlertEvent) => void;
}) {
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    getNotificationPermission(),
  );
  const [requesting, setRequesting] = useState(false);

  const handleRequestPermission = async () => {
    setRequesting(true);
    try {
      const result = await requestNotificationPermission();
      setPermission(result);
      if (result === 'granted') {
        onUpdatePreferences({...preferences, liveNotifications: true});
        onTestAlert({
          id: `perm-${Date.now()}`,
          title: 'Canlı Bildirimler Açıldı',
          body: 'Gol, penaltı ve kırmızı kart gelişmeleri anında bildirilecek.',
          kind: 'goal',
          timestamp: new Date().toISOString(),
        });
      }
    } finally {
      setRequesting(false);
    }
  };

  const handleSendTest = () => {
    onTestAlert({
      id: `test-${Date.now()}`,
      title: 'GOL! Test Bildirimi',
      body: 'Canlı maçlarda gol, penaltı ve kırmızı kart uyarıları bu şekilde görünür.',
      kind: 'goal',
      timestamp: new Date().toISOString(),
    });
  };

  const permissionLabel =
    permission === 'granted'
      ? 'İzin Verildi'
      : permission === 'denied'
        ? 'Engellendi'
        : permission === 'unsupported'
          ? 'Desteklenmiyor'
          : 'İzin Bekleniyor';

  const permissionColor =
    permission === 'granted'
      ? 'text-emerald-400'
      : permission === 'denied'
        ? 'text-red-400'
        : 'text-amber-400';

  return (
    <div className="space-y-5 pb-10 max-w-2xl mx-auto">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/[0.08] bg-[#0e1511] px-3 text-sm text-zinc-200 hover:border-emerald-500/35"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Geri</span>
        </button>
        <h1 className="font-display text-xl font-bold text-white">Profil ve Ayarlar</h1>
      </div>

      {/* Profile Header Card */}
      <div className="taktik-surface-accent rounded-2xl p-5 flex items-center gap-4">
        <img
          src="/pwa-192x192.png"
          alt="TaktikAnaliz"
          className="h-14 w-14 shrink-0 rounded-2xl ring-2 ring-emerald-500/40 shadow-[0_0_20px_-6px_rgba(16,185,129,0.55)]"
        />
        <div className="min-w-0">
          <div className="font-display text-lg font-bold text-white">TaktikAnaliz</div>
          <div className="text-xs text-emerald-400">Özel Uygulama Simgesi · Koyu Premium Tema</div>
        </div>
      </div>

      {/* Live Goal / Penalty / Red Card Notifications */}
      <div className="taktik-surface rounded-2xl overflow-hidden divide-y divide-white/[0.06]">
        <div className="p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <BellRing className="w-5 h-5 text-emerald-400 shrink-0" />
              <div>
                <h2 className="font-display text-base font-semibold text-white">
                  Canlı Gol & Penaltı Bildirimleri
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Gol, penaltı ve kırmızı kart anlarında telefona / tarayıcıya uyarı gönderir.
                </p>
              </div>
            </div>
            <span className={`text-[11px] font-semibold whitespace-nowrap ${permissionColor}`}>
              {permissionLabel}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {permission !== 'granted' && permission !== 'unsupported' && (
              <button
                type="button"
                disabled={requesting}
                onClick={handleRequestPermission}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-3 text-xs font-bold text-zinc-950 hover:bg-emerald-400 transition disabled:opacity-50"
              >
                <Bell className="w-4 h-4" />
                <span>{requesting ? 'İzin İsteniyor...' : 'Bildirimlere İzin Ver'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleSendTest}
              className={`inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 transition ${
                permission === 'granted' || permission === 'unsupported' ? 'sm:col-span-2' : ''
              }`}
            >
              <BellRing className="w-4 h-4" />
              <span>Test Bildirimi Gönder</span>
            </button>
          </div>

          <p className="text-[11px] text-zinc-500 leading-relaxed">
            iPhone Safari&apos;de telefon bildirimi almak için uygulamayı <strong className="text-zinc-300">Paylaş &rarr; Ana Ekrana Ekle</strong> ile kurup bildirim izni verin. Uygulama açıkken canlı bildirim bandı ve sesli uyarı her cihazda anında çalışır.
          </p>
        </div>

        <ToggleRow
          icon={Bell}
          title="Gol, Penaltı & Kırmızı Kart"
          description="Canlı maçlardaki kritik olaylarda otomatik bildirim"
          checked={preferences.liveNotifications}
          onToggle={() =>
            onUpdatePreferences({
              ...preferences,
              liveNotifications: !preferences.liveNotifications,
            })
          }
        />

        <ToggleRow
          icon={Volume2}
          title="Sesli Uyarı"
          description="Gol ve penaltı anlarında kısa bildirim sesi çal"
          checked={preferences.soundAlerts}
          onToggle={() =>
            onUpdatePreferences({
              ...preferences,
              soundAlerts: !preferences.soundAlerts,
            })
          }
        />

        <ToggleRow
          icon={Star}
          title="Sadece Favori Maçlar"
          description="Kapalıysa tüm canlı maçlardan uyarı alırsınız"
          checked={preferences.notifyOnlyFavorites}
          onToggle={() =>
            onUpdatePreferences({
              ...preferences,
              notifyOnlyFavorites: !preferences.notifyOnlyFavorites,
            })
          }
        />
      </div>

      {/* View Mode Switcher */}
      <div className="taktik-surface rounded-2xl p-5 space-y-3">
        <div>
          <h2 className="font-display text-base font-semibold text-white">Görünüm Modu</h2>
          <p className="mt-0.5 text-xs text-zinc-400">
            Uygulamayı geniş bilgisayar düzeninde veya iPhone benzeri telefon çerçevesinde kullanın.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              {mode: 'desktop', label: 'Bilgisayar Görünümü', icon: Monitor},
              {mode: 'mobile', label: 'Telefon Görünümü', icon: Smartphone},
            ] as {mode: ViewMode; label: string; icon: typeof Monitor}[]
          ).map(({mode, label, icon: Icon}) => {
            const active = preferences.viewMode === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => onUpdatePreferences({...preferences, viewMode: mode})}
                className={`flex items-center justify-center gap-2 rounded-xl border py-3 px-3 text-xs font-semibold transition ${
                  active
                    ? 'border-emerald-400 bg-emerald-500 text-zinc-950'
                    : 'border-white/[0.08] bg-[#080d0a] text-zinc-300 hover:border-emerald-500/35'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* PWA Install Card */}
      <div className="taktik-surface rounded-2xl p-5 space-y-3">
        <div className="flex items-center gap-2.5">
          <Smartphone className="w-5 h-5 text-emerald-400" />
          <h2 className="font-display text-base font-semibold text-white">
            Mobil Uygulama Kurulumu (PWA)
          </h2>
        </div>
        <p className="text-xs text-zinc-400 leading-relaxed">
          App Store gerektirmeden iPhone Safari veya Android Chrome üzerinden ana ekranınıza tam ekran uygulama olarak ekleyin.
        </p>
        <PWAInstallButton />
      </div>

      {/* General Preferences */}
      <div className="taktik-surface rounded-2xl divide-y divide-white/[0.06]">
        <ToggleRow
          icon={RefreshCw}
          title="Canlı Veri Otomatik Yenileme"
          description="Canlı maç oynanırken her 15 saniyede bir gerçek dakika ve skorları günceller"
          checked={preferences.autoRefreshLive}
          onToggle={() =>
            onUpdatePreferences({
              ...preferences,
              autoRefreshLive: !preferences.autoRefreshLive,
            })
          }
        />

        <div className="flex items-center justify-between gap-4 p-4">
          <div className="flex items-center gap-3">
            <Globe className="w-4 h-4 text-emerald-400 shrink-0" />
            <div>
              <div className="text-sm font-medium text-white">Dil</div>
              <div className="text-xs text-zinc-400">Arayüz ve analiz raporları</div>
            </div>
          </div>
          <span className="text-xs font-medium text-zinc-300">Türkçe</span>
        </div>

        <div className="flex items-center justify-between gap-4 p-4">
          <div className="flex items-center gap-3">
            <Database className="w-4 h-4 text-emerald-400 shrink-0" />
            <div>
              <div className="text-sm font-medium text-white">Analiz Motoru Durumu</div>
              <div className="text-xs text-zinc-400">
                {aiEnabled
                  ? 'Yapay zekâ destekli analiz ve Poisson motoru aktif'
                  : 'Kural tabanlı Türkçe analiz ve Poisson motoru aktif'}
              </div>
            </div>
          </div>
          <span className="text-xs font-semibold text-emerald-400">Hazır</span>
        </div>

        <div className="flex items-center justify-between gap-4 p-4">
          <div className="flex items-center gap-3">
            <Shield className="w-4 h-4 text-emerald-400 shrink-0" />
            <div>
              <div className="text-sm font-medium text-white">Veri Kaynağı</div>
              <div className="text-xs text-zinc-400">
                ESPN canlı skorboard & özet proxy (Backend üzerinden)
              </div>
            </div>
          </div>
          <span className="text-xs font-mono text-zinc-400">20 Lig</span>
        </div>
      </div>

      <button
        type="button"
        onClick={onClearAllData}
        className="w-full rounded-xl border border-red-500/30 bg-red-950/20 py-3 text-xs font-semibold text-red-300 hover:bg-red-950/40 transition"
      >
        Yerel Kayıtları ve Favorileri Temizle
      </button>

      {/* Bottom Brand Card */}
      <div className="relative overflow-hidden rounded-2xl border border-emerald-500/25 bg-[#07110c] p-5">
        <img
          src="/src/assets/images/hero_taktik_player_1797678836566.jpg"
          alt="TaktikAnaliz"
          className="absolute inset-0 h-full w-full object-cover object-right opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#060d09] via-[#060d09]/85 to-transparent" />
        <div className="relative z-10 flex items-center justify-between gap-3">
          <div>
            <div className="font-display text-lg font-bold text-white">
              Taktik<span className="text-emerald-400">Analiz</span>
            </div>
            <p className="text-xs text-zinc-300 mt-0.5">
              Daha akıllı analizler, daha güçlü istatistiksel kararlar.
            </p>
          </div>
          <img
            src="/pwa-192x192.png"
            alt="TaktikAnaliz"
            className="h-11 w-11 rounded-xl shrink-0 ring-1 ring-emerald-500/35"
          />
        </div>
      </div>
    </div>
  );
}
