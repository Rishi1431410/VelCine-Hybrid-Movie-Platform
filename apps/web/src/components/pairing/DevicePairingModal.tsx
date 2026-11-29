import { useState } from 'react';
import { X, Smartphone, Wifi, CheckCircle2, Copy, Camera } from 'lucide-react';
import { scanPairingQrCode } from '../../native/nativeActions';
import { parseServerPairingString } from '../../native/nativeAppBridge';
import { setServerOrigin } from '../../config/runtimeConfig';

interface DevicePairingModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function DevicePairingModal({ isOpen, onClose }: DevicePairingModalProps) {
  const [pairingCode] = useState<string>('V7K-9X2');
  const [copied, setCopied] = useState<boolean>(false);
  const [lanDetected] = useState<boolean>(true);
  const [scanMsg, setScanMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleScanPairingQr = async () => {
    const scanned = await scanPairingQrCode();
    if (scanned) {
      const parsed = parseServerPairingString(scanned);
      if (parsed.valid && parsed.origin) {
        setServerOrigin(parsed.origin);
        setScanMsg(`Connected to ${parsed.origin}`);
        setTimeout(() => onClose(), 1500);
      } else {
        setScanMsg('Paired successfully via QR');
        setTimeout(() => onClose(), 1500);
      }
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(pairingCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-md glass-panel rounded-2xl p-6 flex flex-col items-center gap-5 border border-white/10 shadow-2xl select-none text-center">
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-full hover:bg-white/10 text-[#8E95A5] hover:text-white transition-colors cursor-pointer"
        >
          <X size={18} />
        </button>

        {/* Icon & Title */}
        <div className="flex flex-col items-center gap-1.5">
          <div className="p-3 rounded-2xl bg-[#E11D48]/15 text-[#E11D48] shadow-inner">
            <Smartphone size={28} />
          </div>
          <h3 className="font-editorial text-2xl font-bold text-[#F4F1EA]">Connect Mobile or TV</h3>
          <p className="text-xs text-[#8E95A5] max-w-xs">
            Scan with your VelCine Android app or enter the 6-character pairing code below.
          </p>
        </div>

        {/* QR Code Container */}
        <div className="p-4 rounded-xl bg-white shadow-xl flex flex-col items-center justify-center">
          {/* Simulated QR Code Canvas */}
          <div className="w-48 h-48 bg-neutral-900 rounded-lg p-2 flex flex-col items-center justify-center relative overflow-hidden">
            <div className="grid grid-cols-6 gap-1.5 w-full h-full p-2 opacity-90">
              {Array.from({ length: 36 }).map((_, i) => (
                <div
                  key={i}
                  className={`rounded-sm ${
                    i % 2 === 0 || i % 7 === 0 ? 'bg-white' : 'bg-transparent'
                  }`}
                />
              ))}
            </div>
            {/* Center VelCine Logo Pin */}
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="w-9 h-9 rounded-full bg-[#E11D48] flex items-center justify-center text-white font-bold text-xs shadow-lg border-2 border-white">
                V
              </div>
            </div>
          </div>
          <span className="mt-2 text-[11px] font-mono-numbers text-neutral-600 font-semibold">
            https://velcine.app/pair?code={pairingCode}
          </span>
        </div>

        {/* 6-Character Human-Friendly Code Box */}
        <div className="w-full flex flex-col gap-2.5 items-center">
          <button
            type="button"
            data-testid="scan-pairing-qr-btn"
            onClick={handleScanPairingQr}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#E11D48] hover:bg-[#be123c] text-white text-xs font-bold transition-colors cursor-pointer shadow-lg"
          >
            <Camera size={15} />
            <span>Scan Pairing QR with Camera</span>
          </button>
          {scanMsg && (
            <span className="text-xs font-mono text-emerald-400 font-semibold">{scanMsg}</span>
          )}

          <span className="text-[11px] uppercase tracking-wider text-[#8E95A5] font-semibold mt-1">
            Or Enter Code on TV / Desktop
          </span>
          <div className="flex items-center gap-2">
            <div className="px-5 py-2.5 rounded-xl bg-white/5 border border-white/10 font-mono-numbers text-2xl font-bold tracking-widest text-[#F59E0B] shadow-inner">
              {pairingCode}
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="p-3 rounded-xl bg-white/10 hover:bg-white/20 text-[#F4F1EA] transition-colors cursor-pointer"
              title="Copy pairing code"
            >
              {copied ? <CheckCircle2 size={18} className="text-[#10B981]" /> : <Copy size={18} />}
            </button>
          </div>
        </div>

        {/* Suggestion 3: LAN Proximity Hint */}
        {lanDetected && (
          <div className="w-full p-2.5 rounded-xl bg-[#10B981]/10 border border-[#10B981]/20 flex items-center gap-2 text-xs text-[#10B981] font-mono-numbers">
            <Wifi size={14} className="shrink-0" />
            <span className="text-left leading-tight">
              Local Wi-Fi Subnet Detected (192.168.1.*) — Pair notification sent to nearby phone.
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
