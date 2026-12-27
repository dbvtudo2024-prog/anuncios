import { useEffect, useState } from 'react';
import { Archive, Check, MessageSquareWarning, QrCode, X, Calendar, MapPin, Phone } from 'lucide-react';
import {
  Announcement,
  AnnouncementStatus,
  Department,
  getQrPosition,
  QrCodePosition,
  QrCodeTarget,
  splitQrPosition,
  TvLayoutStyle,
} from '../types';
import {
  formatEventDateLong,
  formatTimeDisplay,
  formatTimestamp,
} from '../utils/storage';
import { SmartImage } from './SmartImage';
import { StatusText } from './StatusText';
import {
  getDefaultQrLabel,
  getQrOverlayPositionClasses,
  TvQrOverlay,
} from './TvQrOverlay';

interface ReviewModalProps {
  announcement: Announcement | null;
  department?: Department;
  churchName: string;
  defaultTvLayout: TvLayoutStyle;
  qrPositionByTarget?: Partial<Record<'enviar' | 'mural', QrCodePosition>>;
  onClose: () => void;
  onDecision: (
    announcementId: string,
    status: AnnouncementStatus,
    feedback: string,
    qrOverlay?: { qrCodeTarget: QrCodeTarget; qrCodeLabel?: string }
  ) => void;
}

const QUICK_SUGGESTIONS = [
  'Por favor, confirme a data e o horário exatos.',
  'Faltou informar o local ou sala onde será realizado.',
  'Adicione um contato ou canal para inscrição.',
  'Substitua a imagem por uma foto horizontal (16:9) com melhor nitidez.',
];

export function ReviewModal({
  announcement,
  department,
  churchName,
  defaultTvLayout,
  qrPositionByTarget,
  onClose,
  onDecision,
}: ReviewModalProps) {
  const [feedback, setFeedback] = useState('');
  const [qrCodeTarget, setQrCodeTarget] = useState<QrCodeTarget>('none');
  const [qrCodeLabel, setQrCodeLabel] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (announcement) {
      setFeedback(announcement.adminFeedback ?? '');
      setQrCodeTarget(announcement.qrCodeTarget ?? 'none');
      setQrCodeLabel(announcement.qrCodeLabel ?? '');
      setValidationError(null);
    }
  }, [announcement]);

  useEffect(() => {
    if (!announcement) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [announcement, onClose]);

  if (!announcement) return null;

  const handleRequestRevision = () => {
    const trimmed = feedback.trim();
    if (!trimmed) {
      setValidationError(
        'Escreva o que o departamento precisa ajustar ou adicionar antes de devolver.'
      );
      return;
    }
    onDecision(announcement.id, 'revision', trimmed);
  };

  const appendSuggestion = (text: string) => {
    setValidationError(null);
    setFeedback((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
  };

  const actionLabel = (action: string) => {
    if (action === 'submitted') return 'Enviado';
    if (action === 'resubmitted') return 'Reenviado com ajustes';
    if (action === 'approved') return 'Aprovado para a TV';
    if (action === 'revision') return 'Ajustes solicitados';
    return 'Arquivado';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-2.5 backdrop-blur-[2px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="review-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[94dvh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#E4E2DC] bg-white shadow-2xl sm:max-h-[92vh]">
        <div className="flex items-center justify-between gap-2 border-b border-[#E4E2DC] px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
            <h2 id="review-modal-title" className="font-display text-lg font-semibold text-[#17191C] sm:text-xl">
              Avaliar anúncio
            </h2>
            <span className="hidden text-[#CFCBC2] sm:inline" aria-hidden="true">·</span>
            <StatusText status={announcement.status} />
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#5A5F66] transition-colors hover:bg-[#F0EFEA] hover:text-[#17191C]"
            aria-label="Fechar avaliação"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-6">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Prévia visual de como aparecerá na TV */}
            <div className="lg:col-span-7 space-y-5">
              <div>
                <p className="mb-2 text-xs font-medium text-[#5A5F66]">
                  Prévia de exibição na TV (16:9)
                </p>
                <div className="relative overflow-hidden rounded-lg border border-[#242B36] bg-[#0D131C] text-white aspect-video grid grid-cols-12">
                  {(() => {
                    const previewHasQr = qrCodeTarget !== 'none';
                    const previewPos = getQrPosition(qrPositionByTarget, qrCodeTarget);
                    const { vertical: pVert, horizontal: pHoriz } =
                      splitQrPosition(previewPos);
                    const pRight = previewHasQr && pHoriz === 'left';
                    const pCenter = previewHasQr && pHoriz === 'center';
                    const pJustify =
                      pHoriz === 'left'
                        ? 'justify-start'
                        : pHoriz === 'center'
                        ? 'justify-center'
                        : 'justify-end';

                    if (announcement.imageDataUrl && announcement.imageOnly) {
                      return (
                        <div className="relative col-span-12 h-full overflow-hidden bg-[#0D131C]">
                          <SmartImage
                            src={announcement.imageDataUrl}
                            alt={announcement.imageAlt || announcement.title}
                            title={announcement.title}
                            accentColor={department?.color}
                            className="h-full w-full object-contain"
                          />
                          {previewHasQr && (
                            <div
                              className={`pointer-events-none absolute z-20 ${getQrOverlayPositionClasses(
                                previewPos,
                                'preview'
                              )}`}
                            >
                              <TvQrOverlay
                                target={qrCodeTarget}
                                label={qrCodeLabel}
                                size="preview"
                              />
                            </div>
                          )}
                        </div>
                      );
                    }

                    if (
                      announcement.imageDataUrl &&
                      (announcement.tvLayout ?? defaultTvLayout) === 'backdrop'
                    ) {
                      return (
                        <div className="relative col-span-12 h-full overflow-hidden bg-[#0D131C]">
                          <SmartImage
                            src={announcement.imageDataUrl}
                            alt={announcement.imageAlt || announcement.title}
                            title={announcement.title}
                            accentColor={department?.color}
                            className="h-full w-full object-cover"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#0D131C]/95 via-[#0D131C]/55 to-[#0D131C]/30" />
                          <div className="absolute inset-0 flex flex-col justify-between p-5">
                            <div>
                              <p className="text-[11px] font-medium tracking-wide text-white/95">
                                {churchName}
                              </p>
                              <p className="text-[10px] text-[#A9C2DF]">
                                {department?.name ?? 'Departamento'}
                              </p>
                            </div>
                            {pCenter ? (
                              <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-1.5 text-center">
                                {pVert === 'top' && (
                                  <TvQrOverlay target={qrCodeTarget} label={qrCodeLabel} size="preview" />
                                )}
                                <div className="space-y-0.5">
                                  <h3 className="font-display text-lg font-semibold leading-tight text-white line-clamp-2 text-balance">
                                    {announcement.title}
                                  </h3>
                                  {announcement.subtitle && (
                                    <p className="text-[11px] leading-snug text-white/80 line-clamp-1">
                                      {announcement.subtitle}
                                    </p>
                                  )}
                                </div>
                                {pVert === 'center' && (
                                  <TvQrOverlay target={qrCodeTarget} label={qrCodeLabel} size="preview" />
                                )}
                                <p className="text-[10px] text-white/85 tabular-nums">
                                  <span className="capitalize">
                                    {formatEventDateLong(announcement.eventDate)}
                                    {announcement.eventTime
                                      ? ` · ${formatTimeDisplay(announcement.eventTime)}`
                                      : ''}
                                  </span>
                                  {' · '}
                                  <span>{announcement.location}</span>
                                </p>
                                {pVert === 'bottom' && (
                                  <TvQrOverlay target={qrCodeTarget} label={qrCodeLabel} size="preview" />
                                )}
                              </div>
                            ) : (
                              <div
                                className={`flex min-h-0 flex-1 items-end justify-between gap-3 pt-2 ${
                                  pRight ? 'flex-row-reverse' : 'flex-row'
                                }`}
                              >
                                <div
                                  className={`min-w-0 flex-1 space-y-1.5 ${
                                    pRight ? 'text-right' : 'text-left'
                                  }`}
                                >
                                  <h3 className="font-display text-xl font-semibold leading-tight text-white line-clamp-2 text-balance">
                                    {announcement.title}
                                  </h3>
                                  {announcement.subtitle && (
                                    <p className="text-xs leading-relaxed text-white/80 line-clamp-2">
                                      {announcement.subtitle}
                                    </p>
                                  )}
                                  <div
                                    className={`flex flex-wrap items-center gap-x-2 pt-1 text-[11px] text-white/85 tabular-nums ${
                                      pRight ? 'justify-end' : 'justify-start'
                                    }`}
                                  >
                                    <span className="capitalize">
                                      {formatEventDateLong(announcement.eventDate)}
                                      {announcement.eventTime
                                        ? ` · ${formatTimeDisplay(announcement.eventTime)}`
                                        : ''}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span>{announcement.location}</span>
                                  </div>
                                </div>
                                {previewHasQr && (
                                  <div
                                    className={
                                      pVert === 'top'
                                        ? 'self-start'
                                        : pVert === 'center'
                                        ? 'self-center'
                                        : 'self-end'
                                    }
                                  >
                                    <TvQrOverlay
                                      target={qrCodeTarget}
                                      label={qrCodeLabel}
                                      size="preview"
                                    />
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    }

                    if (announcement.imageDataUrl) {
                      return (
                        <>
                          <div className="relative col-span-6 h-full overflow-hidden">
                            <SmartImage
                              src={announcement.imageDataUrl}
                              alt={announcement.imageAlt || announcement.title}
                              title={announcement.title}
                              accentColor={department?.color}
                              className="h-full w-full object-cover"
                            />
                          </div>
                          <div className="col-span-6 flex flex-col justify-between p-4">
                            <div>
                              <p className="text-[11px] font-medium tracking-wide text-white/90">
                                {churchName}
                              </p>
                              <p className="text-[10px] text-[#A9C2DF]">
                                {department?.name ?? 'Departamento'}
                              </p>
                            </div>
                            {previewHasQr && pVert === 'top' && (
                              <div className={`flex pt-1 ${pJustify}`}>
                                <TvQrOverlay target={qrCodeTarget} label={qrCodeLabel} size="preview" />
                              </div>
                            )}
                            <div
                              className={`space-y-1 ${
                                pCenter ? 'text-center' : pRight ? 'text-right' : 'text-left'
                              }`}
                            >
                              <h3 className="font-display text-base font-semibold leading-snug text-white line-clamp-2 text-balance">
                                {announcement.title}
                              </h3>
                              {announcement.subtitle && (
                                <p className="text-[11px] leading-relaxed text-white/75 line-clamp-2">
                                  {announcement.subtitle}
                                </p>
                              )}
                            </div>
                            {previewHasQr && pVert === 'center' && (
                              <div className={`flex pb-1 ${pJustify}`}>
                                <TvQrOverlay target={qrCodeTarget} label={qrCodeLabel} size="preview" />
                              </div>
                            )}
                            <div
                              className={`flex border-t border-white/15 pt-1.5 ${
                                previewHasQr && pVert === 'bottom' && pCenter
                                  ? 'flex-col items-center gap-1 text-center'
                                  : previewHasQr && pVert === 'bottom' && pRight
                                  ? 'flex-row-reverse items-end justify-between gap-2 text-right'
                                  : 'items-end justify-between gap-2'
                              }`}
                            >
                              <div className="min-w-0 flex-1 space-y-0.5 text-[10px] text-white/80 tabular-nums">
                                <p className="truncate capitalize">
                                  {formatEventDateLong(announcement.eventDate)}
                                  {announcement.eventTime
                                    ? ` · ${formatTimeDisplay(announcement.eventTime)}`
                                    : ''}
                                </p>
                                <p className="text-white/65 truncate">
                                  {announcement.location}
                                </p>
                              </div>
                              {previewHasQr && pVert === 'bottom' && (
                                <TvQrOverlay
                                  target={qrCodeTarget}
                                  label={qrCodeLabel}
                                  size="preview"
                                />
                              )}
                            </div>
                          </div>
                        </>
                      );
                    }

                    return (
                      <div className="col-span-12 flex flex-col justify-between p-5">
                        <div>
                          <p className="text-xs font-medium text-white/90">
                            {churchName}
                          </p>
                          <p className="text-[11px] text-[#A9C2DF]">
                            {department?.name ?? 'Departamento'}
                          </p>
                        </div>
                        {pCenter ? (
                          <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 text-center">
                            {pVert === 'top' && (
                              <TvQrOverlay target={qrCodeTarget} label={qrCodeLabel} size="preview" />
                            )}
                            <div className="max-w-lg space-y-1">
                              <h3 className="font-display text-xl font-semibold leading-tight text-white text-balance">
                                {announcement.title}
                              </h3>
                              {announcement.subtitle && (
                                <p className="text-xs text-white/80 line-clamp-1">{announcement.subtitle}</p>
                              )}
                            </div>
                            {pVert === 'center' && (
                              <TvQrOverlay target={qrCodeTarget} label={qrCodeLabel} size="preview" />
                            )}
                            <p className="text-[11px] text-white/80 tabular-nums">
                              {formatEventDateLong(announcement.eventDate)}
                              {announcement.eventTime
                                ? ` · ${formatTimeDisplay(announcement.eventTime)}`
                                : ''}
                              {' · '}
                              {announcement.location}
                            </p>
                            {pVert === 'bottom' && (
                              <TvQrOverlay target={qrCodeTarget} label={qrCodeLabel} size="preview" />
                            )}
                          </div>
                        ) : (
                          <>
                            <div
                              className={`flex min-h-0 flex-1 items-center justify-between gap-4 py-2 ${
                                pRight ? 'flex-row-reverse' : 'flex-row'
                              }`}
                            >
                              <div
                                className={`min-w-0 max-w-lg flex-1 space-y-1.5 ${
                                  pRight ? 'text-right' : 'text-left'
                                }`}
                              >
                                <h3 className="font-display text-2xl font-semibold leading-tight text-white text-balance">
                                  {announcement.title}
                                </h3>
                                {announcement.subtitle && (
                                  <p className="text-sm text-white/80">{announcement.subtitle}</p>
                                )}
                              </div>
                              {previewHasQr && (
                                <div
                                  className={
                                    pVert === 'top'
                                      ? 'self-start'
                                      : pVert === 'center'
                                      ? 'self-center'
                                      : 'self-end'
                                  }
                                >
                                  <TvQrOverlay
                                    target={qrCodeTarget}
                                    label={qrCodeLabel}
                                    size="preview"
                                  />
                                </div>
                              )}
                            </div>
                            <div
                              className={`flex border-t border-white/15 pt-2.5 text-xs text-white/80 tabular-nums ${
                                pRight ? 'justify-end' : 'justify-start'
                              }`}
                            >
                              <span>
                                {formatEventDateLong(announcement.eventDate)}
                                {announcement.eventTime
                                  ? ` · ${formatTimeDisplay(announcement.eventTime)}`
                                  : ''}
                                {' · '}
                                {announcement.location}
                              </span>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </div>

              <div className="space-y-3 border-t border-[#E4E2DC] pt-4">
                <p className="text-sm leading-relaxed text-[#2C3036]">
                  {announcement.description}
                </p>

                <div className="grid grid-cols-1 gap-2 pt-1 text-xs text-[#5A5F66] sm:grid-cols-2">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-3.5 w-3.5 shrink-0" />
                    <span className="tabular-nums">
                      {formatEventDateLong(announcement.eventDate)}
                      {announcement.eventTime
                        ? ` às ${formatTimeDisplay(announcement.eventTime)}`
                        : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                    <span>{announcement.location}</span>
                  </div>
                  <div className="flex items-center gap-2 sm:col-span-2">
                    <Phone className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {announcement.contactInfo || 'Nenhum contato informado'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Coluna de parecer do Admin */}
            <div className="lg:col-span-5 flex flex-col gap-5">
              <div>
                <p className="text-xs font-medium text-[#5A5F66]">Enviado por</p>
                <p className="mt-0.5 text-sm font-medium text-[#17191C]">
                  {announcement.submittedBy}
                </p>
                <p className="text-xs text-[#5A5F66]">{department?.name}</p>
              </div>

              <div className="space-y-2.5 rounded-lg border border-[#E4E2DC] bg-[#FAF9F6] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#17191C]">
                    <QrCode className="h-3.5 w-3.5 text-[#1E3A5F]" />
                    <span>QR Code na TV</span>
                  </span>
                  <div className="flex items-center gap-0.5 rounded-md bg-[#EAE8E1] p-0.5">
                    {(
                      [
                        { id: 'none', label: 'Nenhum' },
                        { id: 'enviar', label: 'Envio' },
                        { id: 'mural', label: 'Mural' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setQrCodeTarget(opt.id);
                          if (opt.id !== 'none' && !qrCodeLabel.trim()) {
                            setQrCodeLabel(getDefaultQrLabel(opt.id));
                          }
                        }}
                        className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                          qrCodeTarget === opt.id
                            ? 'bg-white text-[#17191C] shadow-xs'
                            : 'text-[#5A5F66] hover:text-[#17191C]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                {qrCodeTarget !== 'none' && (
                  <input
                    type="text"
                    value={qrCodeLabel}
                    onChange={(e) => setQrCodeLabel(e.target.value)}
                    placeholder={getDefaultQrLabel(qrCodeTarget)}
                    maxLength={40}
                    aria-label="Título do QR Code"
                    className="h-9 w-full rounded-lg border border-[#D7D5CE] bg-white px-3 text-xs text-[#17191C] placeholder:text-[#8B9097]"
                  />
                )}
              </div>

              <div>
                <label
                  htmlFor="admin-feedback-input"
                  className="mb-1.5 block text-xs font-medium text-[#17191C]"
                >
                  Observação ou pedido de ajuste
                </label>
                <textarea
                  id="admin-feedback-input"
                  rows={4}
                  value={feedback}
                  onChange={(e) => {
                    setFeedback(e.target.value);
                    if (validationError) setValidationError(null);
                  }}
                  placeholder="Escreva um recado para o departamento caso falte algum detalhe ou ajuste."
                  className="w-full resize-none rounded-lg border border-[#D7D5CE] bg-white px-3 py-2.5 text-sm leading-relaxed text-[#17191C] placeholder:text-[#8B9097] hover:border-[#B9B6AE]"
                />
                {validationError && (
                  <p className="mt-1.5 text-xs text-[#A3262A]">{validationError}</p>
                )}

                <div className="mt-3 space-y-1.5">
                  <p className="text-[11px] font-medium text-[#5A5F66]">
                    Sugestões rápidas:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_SUGGESTIONS.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => appendSuggestion(item)}
                        className="rounded-md border border-[#E4E2DC] bg-[#FAF9F6] px-2.5 py-1 text-left text-[11px] text-[#3F444B] transition-colors hover:border-[#CFCBC2] hover:bg-[#F0EFEA]"
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Histórico */}
              <div className="border-t border-[#E4E2DC] pt-4">
                <p className="mb-2.5 text-xs font-medium text-[#5A5F66]">
                  Histórico de avaliação
                </p>
                <div className="space-y-2.5 max-h-40 overflow-y-auto pr-1">
                  {announcement.history
                    .slice()
                    .reverse()
                    .map((entry) => (
                      <div key={entry.id} className="text-xs">
                        <div className="flex items-center justify-between gap-2 text-[#17191C]">
                          <span className="font-medium">{actionLabel(entry.action)}</span>
                          <span className="text-[11px] text-[#5A5F66] tabular-nums">
                            {formatTimestamp(entry.at)}
                          </span>
                        </div>
                        <p className="text-[#5A5F66]">{entry.author}</p>
                        {entry.note && (
                          <p className="mt-0.5 text-[#3F444B]">{entry.note}</p>
                        )}
                      </div>
                    ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2.5 border-t border-[#E4E2DC] bg-[#FAF9F6] px-4 py-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3 sm:px-6 sm:py-4">
          <button
            type="button"
            onClick={() =>
              onDecision(
                announcement.id,
                'archived',
                feedback.trim() || 'Arquivado pela administração.'
              )
            }
            className="inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium text-[#5A5F66] transition-colors hover:bg-[#ECEAE4] hover:text-[#17191C] whitespace-nowrap shrink-0 sm:justify-start"
          >
            <Archive className="h-4 w-4" />
            <span>Arquivar</span>
          </button>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-2.5">
            <button
              type="button"
              onClick={handleRequestRevision}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D9B0B1] bg-white px-3 py-2 text-sm font-medium text-[#A3262A] transition-colors hover:bg-[#FDF5F5] whitespace-nowrap shrink-0 sm:px-4"
            >
              <MessageSquareWarning className="h-4 w-4 shrink-0" />
              <span>Pedir ajustes</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onDecision(announcement.id, 'approved', feedback.trim(), {
                  qrCodeTarget,
                  qrCodeLabel:
                    qrCodeTarget !== 'none'
                      ? qrCodeLabel.trim() || getDefaultQrLabel(qrCodeTarget)
                      : undefined,
                })
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#15613D] px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-[#104C2F] whitespace-nowrap shrink-0 sm:px-5"
            >
              <Check className="h-4 w-4 shrink-0" />
              <span className="sm:hidden">Aprovar</span>
              <span className="hidden sm:inline">Aprovar para a TV</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
