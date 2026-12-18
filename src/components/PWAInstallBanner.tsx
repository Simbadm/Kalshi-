import React, { useState } from 'react';
import { Download, WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#3a5c96] bg-[#172947] px-3 py-1.5 text-xs font-medium text-[#b9d4ff] hover:bg-[#1e355c] whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#334666] bg-[#142035] px-3 py-1.5 text-xs font-medium text-[#b9d4ff] whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Install</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Install Kalshi Intelligence on iOS"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          >
            <div className="w-full max-w-sm rounded-xl border border-[#2a3b58] bg-[#111a2a] p-5 space-y-3">
              <h3 className="text-base font-semibold text-[#eef3fc]">Install on iPhone / iPad</h3>
              <p className="text-xs leading-relaxed text-[#9fb0c9]">
                1. Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.
                <br />
                2. Scroll down and tap <strong>Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="min-h-[42px] w-full rounded-lg bg-[#527fe1] text-xs font-semibold text-white"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-16 left-4 z-50 flex items-center gap-2 rounded-lg border border-[#5c4418] bg-[#291e0b] px-3 py-2 text-xs font-medium text-[#fcd34d] shadow-lg md:bottom-4"
    >
      <WifiOff className="h-3.5 w-3.5" />
      <span>Offline — Live market APIs paused; static shell active.</span>
    </div>
  );
};
