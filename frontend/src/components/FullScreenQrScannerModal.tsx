import { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, X, Zap, ZapOff } from 'lucide-react';

interface FullScreenQrScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onScan: (decodedText: string) => void;
  title?: string;
}

export function FullScreenQrScannerModal({
  isOpen,
  onClose,
  onScan,
  title = 'Scanează codul QR al oaspetelui',
}: FullScreenQrScannerModalProps) {
  const scannerId = useId().replace(/:/g, '');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [torchOn, setTorchOn] = useState(false);
  const [hasTorch, setHasTorch] = useState(false);
  const scannerRef = useRef<Html5Qrcode | null>(null);

  useEffect(() => {
    if (!isOpen) {
      if (scannerRef.current && scannerRef.current.isScanning) {
        scannerRef.current.stop().catch(() => undefined);
      }
      scannerRef.current = null;
      return;
    }

    let cancelled = false;
    setCameraError(null);

    // Short timeout to allow modal DOM rendering
    const timer = setTimeout(() => {
      if (cancelled) return;
      const html5Qr = new Html5Qrcode(scannerId);
      scannerRef.current = html5Qr;

      html5Qr
        .start(
          { facingMode: 'environment' },
          {
            fps: 15,
            qrbox: { width: 260, height: 260 },
            aspectRatio: 1.0,
          },
          (decodedText) => {
            if (cancelled) return;
            const cleanText = decodedText.trim();
            if (cleanText) {
              // Sound or subtle vibration feedback if supported
              if (navigator.vibrate) {
                try {
                  navigator.vibrate(80);
                } catch {
                  // Ignore
                }
              }
              onScan(cleanText);
            }
          },
          () => {
            // Ignore misses
          }
        )
        .then(() => {
          // Check for torch capability
          try {
            const capabilities = html5Qr.getRunningTrackCapabilities();
            if (capabilities && 'torch' in capabilities) {
              setHasTorch(true);
            }
          } catch {
            setHasTorch(false);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setCameraError(
              `Camera nu a putut fi pornită (${err instanceof Error ? err.message : 'permisiune refuzată'}). Poți folosi căutarea manuală.`
            );
          }
        });
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (scannerRef.current && scannerRef.current.isScanning) {
        scannerRef.current.stop().catch(() => undefined);
      }
      scannerRef.current = null;
    };
  }, [isOpen, scannerId, onScan]);

  async function toggleTorch() {
    if (!scannerRef.current || !hasTorch) return;
    try {
      await scannerRef.current.applyVideoConstraints({
        advanced: [{ torch: !torchOn } as MediaTrackConstraintSet],
      });
      setTorchOn(!torchOn);
    } catch {
      // Torch not supported on some platforms
    }
  }

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-between bg-black text-white">
      {/* Top Bar with Big X */}
      <div className="flex items-center justify-between p-4 sm:p-6 bg-gradient-to-b from-black/80 to-transparent">
        <div className="flex items-center gap-2">
          <Camera className="h-5 w-5 text-emerald-400" />
          <span className="font-semibold text-sm sm:text-base">{title}</span>
        </div>

        <div className="flex items-center gap-3">
          {hasTorch && (
            <button
              type="button"
              onClick={toggleTorch}
              className="flex h-12 w-12 items-center justify-center rounded-full bg-neutral-800/80 text-white hover:bg-neutral-700 active:scale-95"
              aria-label="Lanternă"
            >
              {torchOn ? <Zap className="h-6 w-6 text-yellow-400" /> : <ZapOff className="h-6 w-6" />}
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="flex h-12 w-12 items-center justify-center rounded-full bg-neutral-800/90 text-white hover:bg-neutral-700 active:scale-95 shadow-lg border border-neutral-700"
            aria-label="Închide scannerul"
          >
            <X className="h-7 w-7" />
          </button>
        </div>
      </div>

      {/* Viewfinder Center */}
      <div className="relative flex flex-1 flex-col items-center justify-center px-4">
        <div className="relative w-full max-w-xs sm:max-w-sm aspect-square overflow-hidden rounded-2xl border border-emerald-500/40 bg-black/60 shadow-[0_0_50px_rgba(16,185,129,0.2)]">
          {/* HTML5 QR Code Mount */}
          <div id={scannerId} className="h-full w-full object-cover" />

          {/* Reticle Overlay corners */}
          <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-4">
            <div className="flex justify-between">
              <div className="h-8 w-8 border-t-4 border-l-4 border-emerald-400 rounded-tl" />
              <div className="h-8 w-8 border-t-4 border-r-4 border-emerald-400 rounded-tr" />
            </div>
            <div className="flex justify-between">
              <div className="h-8 w-8 border-b-4 border-l-4 border-emerald-400 rounded-bl" />
              <div className="h-8 w-8 border-b-4 border-r-4 border-emerald-400 rounded-br" />
            </div>
          </div>

          {/* Animated Laser Scan Line */}
          <div className="pointer-events-none absolute inset-x-4 top-1/2 h-0.5 -translate-y-1/2 bg-gradient-to-r from-transparent via-emerald-400 to-transparent shadow-[0_0_8px_#10b981] animate-pulse" />
        </div>

        <p className="mt-6 text-center text-sm font-medium text-neutral-300">
          Îndreaptă camera către codul QR de pe ecranul clientului
        </p>

        {cameraError && (
          <div className="mt-4 max-w-sm rounded-lg bg-red-950/80 border border-red-500/50 p-3 text-xs text-red-200 text-center">
            {cameraError}
          </div>
        )}
      </div>

      {/* Bottom Action Bar with big cancel button */}
      <div className="p-6 pb-8 bg-gradient-to-t from-black/90 to-transparent flex justify-center">
        <button
          type="button"
          onClick={onClose}
          className="flex min-h-[48px] items-center gap-2 rounded-full bg-neutral-800/90 px-8 py-3 text-sm font-semibold text-white hover:bg-neutral-700 active:scale-95 border border-neutral-700"
        >
          <X className="h-5 w-5" />
          <span>Închide camera</span>
        </button>
      </div>
    </div>
  );
}
