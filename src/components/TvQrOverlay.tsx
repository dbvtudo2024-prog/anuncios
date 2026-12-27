import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { QrCodePosition, QrCodeScale, QrCodeTarget } from '../types';

interface TvQrOverlayProps {
  target?: QrCodeTarget;
  label?: string;
  size?: 'tv' | 'tv-compact' | 'preview';
  scale?: QrCodeScale;
}

const TV_SCALE_CLASSES: Record<
  QrCodeScale,
  { card: string; img: string; textWrap: string; title: string; hint: string }
> = {
  sm: {
    card: 'gap-1.5 rounded-xl p-2.5',
    img: 'h-24 w-24 rounded-sm lg:h-28 lg:w-28',
    textWrap: 'max-w-[116px]',
    title: 'text-xs font-semibold lg:text-sm',
    hint: 'text-[10px]',
  },
  md: {
    card: 'gap-2 rounded-2xl p-3.5',
    img: 'h-32 w-32 rounded-md lg:h-36 lg:w-36',
    textWrap: 'max-w-[152px]',
    title: 'text-sm font-semibold lg:text-base',
    hint: 'text-[11px]',
  },
  lg: {
    card: 'gap-2.5 rounded-2xl p-4',
    img: 'h-40 w-40 rounded-md lg:h-48 lg:w-48',
    textWrap: 'max-w-[196px]',
    title: 'text-base font-semibold lg:text-lg',
    hint: 'text-xs',
  },
  xl: {
    card: 'gap-3 rounded-2xl p-4.5',
    img: 'h-48 w-48 rounded-md lg:h-60 lg:w-60',
    textWrap: 'max-w-[244px]',
    title: 'text-lg font-semibold lg:text-xl',
    hint: 'text-xs',
  },
};

const COMPACT_SCALE_CLASSES: Record<
  QrCodeScale,
  { card: string; img: string; textWrap: string; title: string; hint: string }
> = {
  sm: {
    card: 'gap-1 rounded-xl p-2',
    img: 'h-20 w-20 rounded-sm xl:h-[88px] xl:w-[88px]',
    textWrap: 'max-w-[96px]',
    title: 'text-[11px] font-semibold',
    hint: 'text-[9px]',
  },
  md: {
    card: 'gap-1.5 rounded-xl p-2.5',
    img: 'h-24 w-24 rounded-sm xl:h-28 xl:w-28',
    textWrap: 'max-w-[116px]',
    title: 'text-xs font-semibold',
    hint: 'text-[10px]',
  },
  lg: {
    card: 'gap-2 rounded-xl p-3',
    img: 'h-28 w-28 rounded-sm xl:h-36 xl:w-36',
    textWrap: 'max-w-[148px]',
    title: 'text-xs font-semibold xl:text-sm',
    hint: 'text-[10px] xl:text-[11px]',
  },
  xl: {
    card: 'gap-2 rounded-2xl p-3',
    img: 'h-32 w-32 rounded-md xl:h-40 xl:w-40',
    textWrap: 'max-w-[164px]',
    title: 'text-sm font-semibold',
    hint: 'text-[11px]',
  },
};

export function getDefaultQrLabel(target: QrCodeTarget): string {
  if (target === 'enviar') return 'Enviar anúncio';
  if (target === 'mural') return 'Ver mural da semana';
  return '';
}

export function getQrOverlayPositionClasses(
  position: QrCodePosition,
  variant: 'tv' | 'preview' = 'tv'
): string {
  if (variant === 'preview') {
    switch (position) {
      case 'top-left':
        return 'top-2 left-2';
      case 'top-center':
        return 'top-2 left-1/2 -translate-x-1/2';
      case 'top-right':
        return 'top-2 right-2';
      case 'center-left':
        return 'top-1/2 left-2 -translate-y-1/2';
      case 'center':
        return 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2';
      case 'center-right':
        return 'top-1/2 right-2 -translate-y-1/2';
      case 'bottom-left':
        return 'bottom-2 left-2';
      case 'bottom-center':
        return 'bottom-2 left-1/2 -translate-x-1/2';
      case 'bottom-right':
      default:
        return 'bottom-2 right-2';
    }
  }

  switch (position) {
    case 'top-left':
      return 'top-5 left-5 lg:top-8 lg:left-8';
    case 'top-center':
      return 'top-5 left-1/2 -translate-x-1/2 lg:top-8';
    case 'top-right':
      return 'top-5 right-5 lg:top-8 lg:right-8';
    case 'center-left':
      return 'top-1/2 left-5 -translate-y-1/2 lg:left-8';
    case 'center':
      return 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2';
    case 'center-right':
      return 'top-1/2 right-5 -translate-y-1/2 lg:right-8';
    case 'bottom-left':
      return 'bottom-5 left-5 lg:bottom-8 lg:left-8';
    case 'bottom-center':
      return 'bottom-5 left-1/2 -translate-x-1/2 lg:bottom-8';
    case 'bottom-right':
    default:
      return 'bottom-5 right-5 lg:bottom-8 lg:right-8';
  }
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
  scale = 'md',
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
      width: 480,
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

  const styles =
    size === 'tv-compact'
      ? COMPACT_SCALE_CLASSES[scale] ?? COMPACT_SCALE_CLASSES.md
      : TV_SCALE_CLASSES[scale] ?? TV_SCALE_CLASSES.md;

  return (
    <div
      className={`pointer-events-none flex shrink-0 flex-col items-center bg-white text-center text-[#17191C] shadow-2xl ${styles.card}`}
    >
      <img
        src={dataUrl}
        alt={`QR Code: ${displayTitle}`}
        className={`bg-white ${styles.img}`}
      />
      <div className={styles.textWrap}>
        <p className={`leading-tight text-[#17191C] line-clamp-2 ${styles.title}`}>
          {displayTitle}
        </p>
        <p className={`mt-0.5 text-[#5A5F66] ${styles.hint}`}>Aponte a câmera</p>
      </div>
    </div>
  );
}
