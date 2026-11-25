import { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff } from 'lucide-react';

interface QrScannerBoxProps {
  onScan: (code: string) => void;
  label?: string;
}

export function QrScannerBox({ onScan, label = 'Scanare cod QR cu camera' }: QrScannerBoxProps) {
  const scannerId = useId().replace(/:/g, '');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);

  useEffect(() => {
    if (!cameraActive) return;

    let cancelled = false;
    const html5Qr = new Html5Qrcode(scannerId);
    scannerRef.current = html5Qr;

    html5Qr
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          if (cancelled) return;
          onScan(decodedText.trim());
          setCameraActive(false);
        },
        () => {
          // Ignore per-frame decode misses
        }
      )
      .catch((err) => {
        if (!cancelled) {
          setCameraError(
            `Camera nu este disponibilă (${err instanceof Error ? err.message : 'permisiune refuzată'}).`
          );
          setCameraActive(false);
        }
      });

    return () => {
      cancelled = true;
      if (html5Qr.isScanning) {
        html5Qr.stop().catch(() => undefined);
      }
      scannerRef.current = null;
    };
  }, [cameraActive, scannerId, onScan]);

  return (
    <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium">{label}</span>
        <button
          type="button"
          onClick={() => {
            setCameraError(null);
            setCameraActive((prev) => !prev);
          }}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-sm)] bg-[var(--color-brand)] px-3 py-2 text-sm font-medium text-[var(--color-brand-fg)] hover:bg-[var(--color-brand-hover)] focus:outline-2 focus:outline-offset-2 focus:outline-[var(--color-brand)]"
        >
          {cameraActive ? <CameraOff className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
          {cameraActive ? 'Oprește camera' : 'Pornește camera QR'}
        </button>
      </div>

      {cameraActive && (
        <div className="mt-3 overflow-hidden rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-black">
          <div id={scannerId} className="w-full" />
        </div>
      )}

      {cameraError && (
        <p className="mt-2 text-xs text-[var(--color-danger-text)]">{cameraError}</p>
      )}
    </div>
  );
}
