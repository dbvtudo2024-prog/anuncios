import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { QrCodeTarget } from '../types';

interface TvQrOverlayProps {
  target?: QrCodeTarget;
  label?: string;
  size?: 'tv' | 'tv-compact' | 'preview';
}

export function getDefaultQrLabel(target: QrCodeTarget): string {
  if (target === 'enviar') return 'Enviar anúncio';
  if (target === 'mural') return 'Ver mural da semana';
  return '';
}

function buildModeUrl(mode: 'enviar' | 'mural'): string {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('modo', mode);
  return url.toString();
}

const qrCache = new Map<string, string>();

export function TvQrOverlay({
  target = 'none',
  label,
  size = 'tv',
}: TvQrOverlayProps) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    if (target === 'none') {
      setDataUrl(null);
      return;
    }
    const url = buildModeUrl(target);
    const cached = qrCache.get(url);
    if (cached) {
      setDataUrl(cached);
      return;
    }

    let active = true;
    void QRCode.toDataURL(url, {
      width: 320,
      margin: 1,
      color: { dark: '#17191C', light: '#FFFFFF' },
    })
      .then((png) => {
        qrCache.set(url, png);
        if (active) setDataUrl(png);
      })
      .catch(() => {
        if (active) setDataUrl(null);
      });

    return () => {
      active = false;
    };
  }, [target]);

  if (target === 'none' || !dataUrl) return null;

  const displayTitle = label?.trim() || getDefaultQrLabel(target);

  if (size === 'preview') {
    return (
      <div className="pointer-events-none flex shrink-0 flex-col items-center gap-0.5 rounded-md bg-white p-1 text-center text-[#17191C] shadow-md">
        <img
          src={dataUrl}
          alt={displayTitle}
          className="h-10 w-10 shrink-0 rounded-[2px] bg-white"
        />
        <p className="max-w-[54px] text-[6.5px] font-semibold leading-tight text-[#17191C] line-clamp-2">
          {displayTitle}
        </p>
      </div>
    );
  }

  if (size === 'tv-compact') {
    return (
      <div className="pointer-events-none flex shrink-0 flex-col items-center gap-1.5 rounded-xl bg-white p-2.5 text-center text-[#17191C] shadow-xl">
        <img
          src={dataUrl}
          alt={`QR Code: ${displayTitle}`}
          className="h-24 w-24 rounded-sm bg-white xl:h-28 xl:w-28"
        />
        <div className="max-w-[116px]">
          <p className="text-xs font-semibold leading-tight text-[#17191C] line-clamp-2">
            {displayTitle}
          </p>
          <p className="mt-0.5 text-[10px] text-[#5A5F66]">Aponte a câmera</p>
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none flex shrink-0 flex-col items-center gap-2 rounded-2xl bg-white p-3.5 text-center text-[#17191C] shadow-2xl">
      <img
        src={dataUrl}
        alt={`QR Code: ${displayTitle}`}
        className="h-32 w-32 rounded-md bg-white lg:h-36 lg:w-36"
      />
      <div className="max-w-[152px]">
        <p className="text-sm font-semibold leading-tight text-[#17191C] line-clamp-2 lg:text-base">
          {displayTitle}
        </p>
        <p className="mt-0.5 text-[11px] text-[#5A5F66]">Aponte a câmera</p>
      </div>
    </div>
  );
}
