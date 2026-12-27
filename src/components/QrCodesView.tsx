import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Megaphone,
  Minus,
  MonitorPlay,
  Plus,
  Printer,
  Send,
  X,
} from 'lucide-react';
import {
  AppSettings,
  QR_POSITION_OPTIONS,
  QR_SCALE_OPTIONS,
  QrCodePosition,
  QrCodeScale,
  resolveTvQrSettings,
} from '../types';
import { getDefaultQrLabel } from './TvQrOverlay';

interface QrCodesViewProps {
  settings: AppSettings;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onNotify: (message: string, tone?: 'neutral' | 'error') => void;
}

interface QrCardItem {
  id: 'enviar' | 'mural';
  title: string;
  audience: string;
  description: string;
  url: string;
  filename: string;
  icon: typeof Send;
}

async function generatePrintableQrPng(
  qrDataUrl: string,
  churchName: string,
  cardTitle: string,
  subtitle: string
): Promise<string> {
  const width = 900;
  const height = 1120;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return qrDataUrl;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = '#E4E2DC';
  ctx.lineWidth = 4;
  ctx.strokeRect(28, 28, width - 56, height - 56);

  ctx.fillStyle = '#1E3A5F';
  ctx.font = '600 28px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(churchName || 'Mural da Igreja', width / 2, 110);

  ctx.fillStyle = '#17191C';
  ctx.font = '700 44px "Fraunces", Georgia, serif';
  ctx.fillText(cardTitle, width / 2, 175);

  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Falha ao montar imagem do QR Code.'));
    img.src = qrDataUrl;
  });

  const qrSize = 620;
  const qrX = (width - qrSize) / 2;
  const qrY = 230;
  ctx.drawImage(img, qrX, qrY, qrSize, qrSize);

  ctx.fillStyle = '#5A5F66';
  ctx.font = '500 26px "Plus Jakarta Sans", system-ui, sans-serif';
  const words = subtitle.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (test.length > 42) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);

  lines.slice(0, 2).forEach((line, idx) => {
    ctx.fillText(line, width / 2, 920 + idx * 40);
  });

  ctx.fillStyle = '#8B9097';
  ctx.font = '500 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Aponte a câmera do celular para acessar', width / 2, 1035);

  return canvas.toDataURL('image/png');
}

export function QrCodesView({
  settings,
  onUpdateSettings,
  onNotify,
}: QrCodesViewProps) {
  const tvQr = resolveTvQrSettings(settings);
  const [qrImages, setQrImages] = useState<Record<string, string>>({});
  const [tvLabels, setTvLabels] = useState<Record<'enviar' | 'mural', string>>({
    enviar:
      tvQr.allTarget === 'enviar' && tvQr.allLabel
        ? tvQr.allLabel
        : tvQr.welcomeTarget === 'enviar' && tvQr.welcomeLabel
        ? tvQr.welcomeLabel
        : getDefaultQrLabel('enviar'),
    mural:
      tvQr.welcomeTarget === 'mural' && tvQr.welcomeLabel
        ? tvQr.welcomeLabel
        : tvQr.allTarget === 'mural' && tvQr.allLabel
        ? tvQr.allLabel
        : getDefaultQrLabel('mural'),
  });

  const buildUrl = (mode: 'enviar' | 'mural') => {
    const url = new URL(window.location.href);
    url.search = '';
    url.hash = '';
    url.searchParams.set('modo', mode);
    return url.toString();
  };

  const cards: QrCardItem[] = [
    {
      id: 'enviar',
      title: 'Enviar anúncio',
      audience: 'Para líderes e departamentos',
      description:
        'Quem escanear cai direto no formulário pelo celular para enviar texto ou imagem. O anúncio entra na fila de avaliação do Admin.',
      url: buildUrl('enviar'),
      filename: 'qrcode-enviar-anuncio.png',
      icon: Send,
    },
    {
      id: 'mural',
      title: 'Mural da semana',
      audience: 'Para membros e visitantes',
      description:
        'Abre uma página limpa contendo apenas os anúncios aprovados da semana, sem botões administrativos nem área de edição.',
      url: buildUrl('mural'),
      filename: 'qrcode-mural-anuncios.png',
      icon: Megaphone,
    },
  ];

  const enviarUrl = cards[0].url;
  const muralUrl = cards[1].url;

  useEffect(() => {
    let active = true;
    const generateAll = async () => {
      try {
        const [enviarPng, muralPng] = await Promise.all([
          QRCode.toDataURL(enviarUrl, {
            width: 512,
            margin: 2,
            color: { dark: '#17191C', light: '#FFFFFF' },
          }),
          QRCode.toDataURL(muralUrl, {
            width: 512,
            margin: 2,
            color: { dark: '#17191C', light: '#FFFFFF' },
          }),
        ]);
        if (active) {
          setQrImages({ enviar: enviarPng, mural: muralPng });
        }
      } catch {
        onNotify('Não foi possível gerar os QR Codes.', 'error');
      }
    };
    void generateAll();
    return () => {
      active = false;
    };
  }, [enviarUrl, muralUrl, onNotify]);

  const handleCopy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      onNotify('Link copiado.');
    } catch {
      onNotify('Não foi possível copiar automaticamente.', 'error');
    }
  };

  const handleDownload = async (item: QrCardItem) => {
    const raw = qrImages[item.id];
    if (!raw) return;
    try {
      const printable = await generatePrintableQrPng(
        raw,
        settings.churchName,
        item.title,
        item.audience
      );
      const link = document.createElement('a');
      link.href = printable;
      link.download = item.filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      onNotify(`QR Code "${item.title}" baixado em PNG.`);
    } catch {
      onNotify('Não foi possível baixar o QR Code.', 'error');
    }
  };

  const handleEnableSlot = (id: 'enviar' | 'mural', scope: 'all' | 'welcome') => {
    const label = tvLabels[id].trim() || getDefaultQrLabel(id);
    if (scope === 'welcome') {
      onUpdateSettings({
        welcomeQrTarget: id,
        welcomeQrLabel: label,
        allSlidesQrTarget: tvQr.allTarget,
        allSlidesQrLabel: tvQr.allLabel,
      });
      onNotify(`QR Code "${label}" ativado na tela de boas-vindas da TV.`);
    } else {
      onUpdateSettings({
        allSlidesQrTarget: id,
        allSlidesQrLabel: label,
        welcomeQrTarget: tvQr.welcomeTarget,
        welcomeQrLabel: tvQr.welcomeLabel,
      });
      onNotify(`QR Code "${label}" ativado sobre todos os anúncios da TV.`);
    }
  };

  const handleDisableSlot = (scope: 'all' | 'welcome') => {
    if (scope === 'welcome') {
      onUpdateSettings({
        welcomeQrTarget: 'none',
        welcomeQrLabel: undefined,
        allSlidesQrTarget: tvQr.allTarget,
        allSlidesQrLabel: tvQr.allLabel,
      });
      onNotify('QR Code removido da tela de boas-vindas.');
    } else {
      onUpdateSettings({
        allSlidesQrTarget: 'none',
        allSlidesQrLabel: undefined,
        welcomeQrTarget: tvQr.welcomeTarget,
        welcomeQrLabel: tvQr.welcomeLabel,
      });
      onNotify('QR Code removido dos anúncios da TV.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 border-b border-[#E4E2DC] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <h2 className="font-display text-xl font-semibold text-[#17191C] sm:text-2xl">
            QR Codes de acesso rápido
          </h2>
          <p className="mt-1 text-sm text-[#5A5F66]">
            Compartilhe, baixe em PNG ou ative cada QR Code de forma independente nos anúncios e na tela de boas-vindas da TV.
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-[#D7D5CE] bg-white px-3.5 text-xs font-medium text-[#17191C] transition-colors hover:bg-[#F7F7F5] print:hidden whitespace-nowrap shrink-0"
        >
          <Printer className="h-4 w-4" />
          <span>Imprimir QR Codes</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {cards.map((item) => {
          const Icon = item.icon;
          const imgSrc = qrImages[item.id];
          const isActiveOnAll = tvQr.allTarget === item.id;
          const isActiveOnWelcome = tvQr.welcomeTarget === item.id;
          const isActiveOnTv = isActiveOnAll || isActiveOnWelcome;
          const statusText =
            isActiveOnAll && isActiveOnWelcome
              ? 'Na TV · Ambos'
              : isActiveOnWelcome
              ? 'Na TV · Boas-vindas'
              : 'Na TV · Anúncios';

          return (
            <section
              key={item.id}
              className={`flex flex-col rounded-xl border bg-white p-5 sm:p-6 ${
                isActiveOnTv ? 'border-[#15613D]' : 'border-[#E4E2DC]'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#EEF3F8] text-[#1E3A5F]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display text-lg font-semibold text-[#17191C]">
                      {item.title}
                    </h3>
                    <p className="text-xs font-medium text-[#1E3A5F]">
                      {item.audience}
                    </p>
                  </div>
                </div>
                {isActiveOnTv && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[#15613D] whitespace-nowrap shrink-0">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>{statusText}</span>
                  </span>
                )}
              </div>

              <p className="mt-3 text-sm leading-relaxed text-[#5A5F66]">
                {item.description}
              </p>

              <div className="my-5 flex items-center justify-center rounded-xl border border-[#EFECE6] bg-[#FAF9F6] p-5">
                {imgSrc ? (
                  <img
                    src={imgSrc}
                    alt={`QR Code para ${item.title}`}
                    className="h-44 w-44 rounded-lg bg-white p-2 shadow-xs sm:h-48 sm:w-48"
                  />
                ) : (
                  <div className="flex h-44 w-44 items-center justify-center rounded-lg bg-white text-xs text-[#5A5F66]">
                    Gerando QR Code...
                  </div>
                )}
              </div>

              {/* Enviar para a TV */}
              <div className="mb-4 space-y-2.5 rounded-lg border border-[#E4E2DC] bg-[#FAF9F6] p-3.5 print:hidden">
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-[#17191C]">
                    Título exibido na TV junto ao QR Code
                  </span>
                  <input
                    type="text"
                    value={tvLabels[item.id]}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTvLabels((prev) => ({ ...prev, [item.id]: val }));
                    }}
                    onBlur={() => {
                      if (!isActiveOnTv) return;
                      const clean =
                        tvLabels[item.id].trim() || getDefaultQrLabel(item.id);
                      const patch: Partial<AppSettings> = {};
                      if (isActiveOnAll && clean !== tvQr.allLabel) {
                        patch.allSlidesQrLabel = clean;
                        patch.allSlidesQrTarget = tvQr.allTarget;
                      }
                      if (isActiveOnWelcome && clean !== tvQr.welcomeLabel) {
                        patch.welcomeQrLabel = clean;
                        patch.welcomeQrTarget = tvQr.welcomeTarget;
                      }
                      if (Object.keys(patch).length > 0) {
                        onUpdateSettings(patch);
                      }
                    }}
                    placeholder={getDefaultQrLabel(item.id)}
                    maxLength={40}
                    className="h-9 w-full rounded-lg border border-[#D7D5CE] bg-white px-3 text-sm text-[#17191C]"
                  />
                </label>

                {(() => {
                  const currentScale: QrCodeScale =
                    settings.qrScaleByTarget?.[item.id] ?? 'md';
                  const currentIdx = Math.max(
                    0,
                    QR_SCALE_OPTIONS.findIndex((o) => o.value === currentScale)
                  );
                  const currentLabel = QR_SCALE_OPTIONS[currentIdx]?.label ?? 'Médio';
                  const updateScale = (next: QrCodeScale) => {
                    onUpdateSettings({
                      qrScaleByTarget: {
                        ...(settings.qrScaleByTarget ?? {}),
                        [item.id]: next,
                      },
                    });
                  };

                  return (
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-xs font-medium text-[#17191C]">
                        Tamanho na TV
                      </span>
                      <div className="flex items-center gap-1 rounded-lg border border-[#D7D5CE] bg-white p-0.5">
                        <button
                          type="button"
                          disabled={currentIdx <= 0}
                          onClick={() =>
                            updateScale(QR_SCALE_OPTIONS[currentIdx - 1].value)
                          }
                          className="flex h-7 w-7 items-center justify-center rounded-md text-[#17191C] transition-colors hover:bg-[#F0EFEA] disabled:cursor-not-allowed disabled:opacity-35"
                          title="Diminuir tamanho na TV"
                          aria-label={`Diminuir tamanho do QR Code ${item.title} na TV`}
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="min-w-[82px] px-1 text-center text-xs font-medium text-[#1E3A5F]">
                          {currentLabel}
                        </span>
                        <button
                          type="button"
                          disabled={currentIdx >= QR_SCALE_OPTIONS.length - 1}
                          onClick={() =>
                            updateScale(QR_SCALE_OPTIONS[currentIdx + 1].value)
                          }
                          className="flex h-7 w-7 items-center justify-center rounded-md text-[#17191C] transition-colors hover:bg-[#F0EFEA] disabled:cursor-not-allowed disabled:opacity-35"
                          title="Aumentar tamanho na TV"
                          aria-label={`Aumentar tamanho do QR Code ${item.title} na TV`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {(() => {
                  const currentPos: QrCodePosition =
                    settings.qrPositionByTarget?.[item.id] ?? 'bottom-right';
                  const currentPosLabel =
                    QR_POSITION_OPTIONS.find((o) => o.value === currentPos)?.label ??
                    'Baixo · Direita';
                  const updatePosition = (next: QrCodePosition) => {
                    onUpdateSettings({
                      qrPositionByTarget: {
                        ...(settings.qrPositionByTarget ?? {}),
                        [item.id]: next,
                      },
                    });
                  };

                  return (
                    <div className="flex items-center justify-between gap-3 pt-1">
                      <div className="min-w-0">
                        <span className="block text-xs font-medium text-[#17191C]">
                          Posição na TV
                        </span>
                        <span className="block text-[11px] font-medium text-[#1E3A5F]">
                          {currentPosLabel}
                        </span>
                      </div>

                      <div
                        className="grid h-[54px] w-[96px] shrink-0 grid-cols-3 grid-rows-3 gap-1 rounded-lg border border-[#D7D5CE] bg-[#0D131C] p-1"
                        role="group"
                        aria-label={`Posição do QR Code ${item.title} na TV`}
                      >
                        {QR_POSITION_OPTIONS.map((option) => {
                          const selected = currentPos === option.value;
                          return (
                            <button
                              key={option.value}
                              type="button"
                              onClick={() => updatePosition(option.value)}
                              title={option.label}
                              aria-label={`${item.title}: ${option.label}`}
                              aria-pressed={selected}
                              className={`flex items-center justify-center rounded-[3px] transition-colors ${
                                selected
                                  ? 'bg-[#6FA1D9] text-[#0D131C]'
                                  : 'bg-white/10 text-white/50 hover:bg-white/25'
                              }`}
                            >
                              <span
                                className={`block rounded-full ${
                                  selected ? 'h-2 w-2 bg-white' : 'h-1.5 w-1.5 bg-white/40'
                                }`}
                              />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                <div className="space-y-2">
                  {isActiveOnAll ? (
                    <button
                      type="button"
                      onClick={() => handleDisableSlot('all')}
                      className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-[#D9B0B1] bg-white px-3 text-xs font-medium text-[#A3262A] transition-colors hover:bg-[#FDF5F5]"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Remover dos anúncios da TV</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleEnableSlot(item.id, 'all')}
                      className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[#15613D] px-3 text-xs font-medium text-white transition-colors hover:bg-[#104C2F]"
                    >
                      <MonitorPlay className="h-3.5 w-3.5" />
                      <span>Exibir sobre todos os anúncios na TV</span>
                    </button>
                  )}

                  {isActiveOnWelcome ? (
                    <button
                      type="button"
                      onClick={() => handleDisableSlot('welcome')}
                      className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-[#D9B0B1] bg-white px-3 text-xs font-medium text-[#A3262A] transition-colors hover:bg-[#FDF5F5]"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Remover da tela de boas-vindas</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleEnableSlot(item.id, 'welcome')}
                      className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-[#15613D] bg-white px-3 text-xs font-medium text-[#15613D] transition-colors hover:bg-[#F1F7F4]"
                    >
                      <MonitorPlay className="h-3.5 w-3.5" />
                      <span>Exibir apenas na tela de boas-vindas</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-auto space-y-3 print:hidden">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={item.url}
                    aria-label={`Link para ${item.title}`}
                    className="h-9 min-w-0 flex-1 rounded-lg border border-[#D7D5CE] bg-[#FAF9F6] px-3 font-mono text-[11px] text-[#5A5F66]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopy(item.url)}
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[#D7D5CE] bg-white px-3 text-xs font-medium text-[#17191C] transition-colors hover:bg-[#F7F7F5]"
                    title="Copiar link"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copiar</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!imgSrc}
                    onClick={() => void handleDownload(item)}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#1E3A5F] px-3 text-xs font-medium text-white transition-colors hover:bg-[#162B47] disabled:opacity-60 whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5 shrink-0" />
                    <span>Baixar PNG</span>
                  </button>

                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[#D7D5CE] bg-white px-3 text-xs font-medium text-[#17191C] transition-colors hover:bg-[#F7F7F5] whitespace-nowrap"
                  >
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                    <span>Abrir página</span>
                  </a>
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
