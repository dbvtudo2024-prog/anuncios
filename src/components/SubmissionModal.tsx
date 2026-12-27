import { FormEvent, DragEvent, useEffect, useRef, useState } from 'react';
import { Columns2, ImagePlus, QrCode, Trash2, X, MessageSquareWarning } from 'lucide-react';
import {
  Announcement,
  Department,
  getQrPosition,
  QrCodePosition,
  QrCodeTarget,
  splitQrPosition,
  TvLayoutStyle,
  UserRole,
} from '../types';
import {
  compressImageFile,
  formatEventDateLong,
  formatTimeDisplay,
  generateId,
} from '../utils/storage';
import {
  getDefaultQrLabel,
  getQrOverlayPositionClasses,
  TvQrOverlay,
} from './TvQrOverlay';

interface SubmissionModalProps {
  isOpen: boolean;
  editing: Announcement | null;
  departments: Department[];
  churchName: string;
  activeWeekLabel: string;
  defaultTvLayout: TvLayoutStyle;
  qrPositionByTarget?: Partial<Record<'enviar' | 'mural', QrCodePosition>>;
  userRole: UserRole;
  onClose: () => void;
  onSave: (announcement: Announcement, isResubmit: boolean) => void;
}

export function SubmissionModal({
  isOpen,
  editing,
  departments,
  churchName,
  activeWeekLabel,
  defaultTvLayout,
  qrPositionByTarget,
  userRole,
  onClose,
  onSave,
}: SubmissionModalProps) {
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [submittedBy, setSubmittedBy] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [eventTime, setEventTime] = useState('');
  const [location, setLocation] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [includeInTv, setIncludeInTv] = useState(true);
  const [imageOnly, setImageOnly] = useState(false);
  const [tvLayout, setTvLayout] = useState<TvLayoutStyle>(defaultTvLayout);
  const [qrCodeTarget, setQrCodeTarget] = useState<QrCodeTarget>('none');
  const [qrCodeLabel, setQrCodeLabel] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState<string | undefined>(undefined);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const wasOpenRef = useRef(false);
  const editingIdRef = useRef<string | null>(null);
  const fileInputId = 'announcement-image-upload-input';

  // Inicializa o formulário SOMENTE quando o modal abre ou troca de anúncio em edição
  // (nunca reseta quando o polling/foco atualiza a lista de departamentos em segundo plano!)
  useEffect(() => {
    const nextEditingId = editing?.id ?? null;
    const shouldInit =
      isOpen && (!wasOpenRef.current || editingIdRef.current !== nextEditingId);

    wasOpenRef.current = isOpen;
    editingIdRef.current = isOpen ? nextEditingId : null;

    if (!shouldInit) return;

    setErrorMsg(null);
    setIsProcessingImage(false);
    if (editing) {
      setTitle(editing.title);
      setSubtitle(editing.subtitle);
      setDescription(editing.description);
      setDepartmentId(editing.departmentId || departments[0]?.id || '');
      setSubmittedBy(editing.submittedBy);
      setEventDate(editing.eventDate);
      setEventTime(editing.eventTime);
      setLocation(editing.location);
      setContactInfo(editing.contactInfo);
      setIncludeInTv(editing.includeInTv);
      setImageOnly(Boolean(editing.imageOnly));
      setTvLayout(editing.tvLayout ?? defaultTvLayout);
      setQrCodeTarget(editing.qrCodeTarget ?? 'none');
      setQrCodeLabel(editing.qrCodeLabel ?? '');
      setImageDataUrl(editing.imageDataUrl);
    } else {
      const firstDept = departments[0];
      setTitle('');
      setSubtitle('');
      setDescription('');
      setDepartmentId(firstDept?.id ?? '');
      setSubmittedBy(firstDept?.leaderName ?? '');
      setEventDate(new Date().toISOString().slice(0, 10));
      setEventTime('19:30');
      setLocation('Templo Principal');
      setContactInfo('');
      setIncludeInTv(true);
      setImageOnly(false);
      setTvLayout(defaultTvLayout);
      setQrCodeTarget('none');
      setQrCodeLabel('');
      setImageDataUrl(undefined);
    }
  }, [isOpen, editing, departments, defaultTvLayout]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleDeptChange = (nextDeptId: string) => {
    setDepartmentId(nextDeptId);
    if (!editing) {
      const dept = departments.find((d) => d.id === nextDeptId);
      if (dept) setSubmittedBy(dept.leaderName);
    }
  };

  const processFile = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    setIsProcessingImage(true);
    try {
      const dataUrl = await compressImageFile(file);
      setImageDataUrl(dataUrl);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao processar imagem.');
    } finally {
      setIsProcessingImage(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    void processFile(file);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (isProcessingImage) {
      setErrorMsg('Aguarde a imagem terminar de carregar.');
      return;
    }

    const effectiveDeptId = departmentId || departments[0]?.id || '';
    if (!effectiveDeptId) {
      setErrorMsg('Selecione o departamento responsável.');
      return;
    }

    const cleanTitle = title.trim();
    const cleanDesc = description.trim();
    const cleanAuthor = submittedBy.trim();

    if (imageOnly) {
      if (!imageDataUrl) {
        setErrorMsg('Envie uma imagem para usar a opção "Usar apenas a imagem".');
        return;
      }
    } else {
      if (!cleanTitle) {
        setErrorMsg('Informe um título para o anúncio.');
        return;
      }
      if (!cleanDesc) {
        setErrorMsg('Escreva os detalhes principais do anúncio.');
        return;
      }
    }

    const finalTitle = cleanTitle || 'Anúncio em imagem';
    const finalDesc = imageOnly
      ? cleanDesc || 'Arte exibida em tela cheia na TV.'
      : cleanDesc;

    const now = new Date().toISOString();
    const isResubmit = Boolean(editing && editing.status === 'revision');
    const nextStatus =
      userRole === 'admin' && !editing
        ? 'approved'
        : editing
        ? editing.status === 'revision'
          ? 'pending'
          : editing.status
        : 'pending';

    const historyEntry = editing
      ? {
          id: generateId('hist'),
          at: now,
          author: cleanAuthor || 'Departamento',
          action: isResubmit ? ('resubmitted' as const) : ('submitted' as const),
          note: isResubmit
            ? 'Anúncio atualizado conforme solicitação da administração.'
            : 'Detalhes do anúncio atualizados.',
        }
      : {
          id: generateId('hist'),
          at: now,
          author: cleanAuthor || 'Departamento',
          action: userRole === 'admin' ? ('approved' as const) : ('submitted' as const),
          note:
            userRole === 'admin'
              ? 'Publicado diretamente pela administração.'
              : 'Enviado para avaliação da administração.',
        };

    const result: Announcement = {
      id: editing?.id ?? generateId('ann'),
      title: finalTitle,
      subtitle: imageOnly ? '' : subtitle.trim(),
      description: finalDesc,
      departmentId: effectiveDeptId,
      submittedBy: cleanAuthor || 'Equipe do departamento',
      eventDate: eventDate || new Date().toISOString().slice(0, 10),
      eventTime: imageOnly ? eventTime : eventTime,
      location: location.trim() || (imageOnly ? 'TV da Igreja' : 'A confirmar'),
      contactInfo: contactInfo.trim(),
      imageDataUrl,
      imageAlt: `Imagem do anúncio ${finalTitle}`,
      imageOnly: Boolean(imageOnly && imageDataUrl),
      tvLayout: imageDataUrl && !imageOnly ? tvLayout : editing?.tvLayout,
      qrCodeTarget: userRole === 'admin' ? qrCodeTarget : editing?.qrCodeTarget,
      qrCodeLabel:
        userRole === 'admin'
          ? qrCodeTarget !== 'none'
            ? qrCodeLabel.trim() || getDefaultQrLabel(qrCodeTarget)
            : undefined
          : editing?.qrCodeLabel,
      status: nextStatus,
      adminFeedback: isResubmit ? undefined : editing?.adminFeedback,
      includeInTv,
      tvOrder: editing?.tvOrder ?? 99,
      weekLabel: editing?.weekLabel ?? activeWeekLabel,
      createdAt: editing?.createdAt ?? now,
      updatedAt: now,
      history: [...(editing?.history ?? []), historyEntry],
    };

    onSave(result, isResubmit);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-2.5 backdrop-blur-[2px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="submission-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[94dvh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#E4E2DC] bg-white shadow-2xl sm:max-h-[92vh]">
        <div className="flex items-center justify-between gap-3 border-b border-[#E4E2DC] px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <h2
              id="submission-modal-title"
              className="font-display text-lg font-semibold text-[#17191C] sm:text-xl"
            >
              {editing
                ? editing.status === 'revision'
                  ? 'Ajustar e reenviar anúncio'
                  : 'Editar anúncio'
                : 'Enviar anúncio da semana'}
            </h2>
            <p className="mt-0.5 text-xs text-[#5A5F66]">
              {userRole === 'admin' && !editing
                ? 'Como administrador, o anúncio já será publicado e liberado para a TV.'
                : 'Após o envio, a administração avalia e libera para exibição na TV.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#5A5F66] transition-colors hover:bg-[#F0EFEA] hover:text-[#17191C]"
            aria-label="Fechar janela"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
            {editing?.status === 'revision' && editing.adminFeedback && (
              <div className="rounded-lg border border-[#E8C5C6] bg-[#FDF5F5] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#A3262A]">
                  <MessageSquareWarning className="h-4 w-4 shrink-0" />
                  <span>Pedido de ajuste da administração</span>
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-[#4B1D1F]">
                  {editing.adminFeedback}
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-[#17191C]">
                  Departamento *
                </span>
                <select
                  value={departmentId}
                  onChange={(e) => handleDeptChange(e.target.value)}
                  className="h-10 w-full rounded-lg border border-[#D7D5CE] bg-white px-3 text-sm text-[#17191C] transition-colors hover:border-[#B9B6AE]"
                >
                  {departments.map((dept) => (
                    <option key={dept.id} value={dept.id}>
                      {dept.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-[#17191C]">
                  Enviado por
                </span>
                <input
                  type="text"
                  value={submittedBy}
                  onChange={(e) => setSubmittedBy(e.target.value)}
                  placeholder="Nome do responsável"
                  maxLength={80}
                  className="h-10 w-full rounded-lg border border-[#D7D5CE] bg-white px-3 text-sm text-[#17191C] transition-colors placeholder:text-[#8B9097] hover:border-[#B9B6AE]"
                />
              </label>
            </div>

            {/* Upload da imagem + opção "Usar apenas a imagem" */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#17191C]">
                  Imagem do anúncio {imageOnly ? '*' : '(opcional — ideal em 16:9)'}
                </span>

                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#1E3A5F]">
                  <input
                    type="checkbox"
                    checked={imageOnly}
                    onChange={(e) => {
                      setImageOnly(e.target.checked);
                      setErrorMsg(null);
                    }}
                    className="h-4 w-4 rounded border-[#CFCBC2] accent-[#1E3A5F]"
                  />
                  <span>Usar apenas a imagem</span>
                </label>
              </div>

              <input
                id={fileInputId}
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  void processFile(file);
                  e.target.value = '';
                }}
              />

              {imageDataUrl ? (
                <div className="space-y-3">
                  {/* Seletor de layout na TV (quando não for "Usar apenas a imagem") */}
                  {!imageOnly && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E4E2DC] bg-[#FAF9F6] px-3 py-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#17191C]">
                        <Columns2 className="h-3.5 w-3.5 text-[#5A5F66]" />
                        <span>Estilo de exibição na TV</span>
                      </span>
                      <div className="flex items-center gap-1 rounded-md bg-[#EAE8E1] p-0.5">
                        <button
                          type="button"
                          onClick={() => setTvLayout('editorial')}
                          className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                            tvLayout !== 'backdrop'
                              ? 'bg-white text-[#17191C] shadow-xs'
                              : 'text-[#5A5F66] hover:text-[#17191C]'
                          }`}
                        >
                          Lado a lado
                        </button>
                        <button
                          type="button"
                          onClick={() => setTvLayout('backdrop')}
                          className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                            tvLayout === 'backdrop'
                              ? 'bg-white text-[#17191C] shadow-xs'
                              : 'text-[#5A5F66] hover:text-[#17191C]'
                          }`}
                        >
                          Fundo cheio
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Preview fiel em 16:9 de como ficará na TV antes de salvar */}
                  <div className="relative overflow-hidden rounded-lg border border-[#E4E2DC] bg-[#0D131C]">
                    <div className="aspect-video w-full overflow-hidden text-white">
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

                        if (imageOnly) {
                          return (
                            <div className="relative h-full w-full overflow-hidden bg-[#0D131C]">
                              <img
                                src={imageDataUrl}
                                alt=""
                                aria-hidden="true"
                                className="absolute inset-0 h-full w-full scale-110 object-cover opacity-25 blur-xl"
                              />
                              <img
                                src={imageDataUrl}
                                alt="Prévia da imagem em tela cheia na TV"
                                className="relative z-10 h-full w-full object-contain"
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

                        if (tvLayout === 'backdrop') {
                          return (
                            <div className="relative h-full w-full overflow-hidden">
                              <img
                                src={imageDataUrl}
                                alt="Prévia do anúncio em fundo cheio na TV"
                                className="h-full w-full object-cover"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-[#0D131C]/95 via-[#0D131C]/55 to-[#0D131C]/30" />
                              <div className="absolute inset-0 flex flex-col justify-between p-4 sm:p-5">
                                <div>
                                  <p className="text-[11px] font-medium text-white/95">
                                    {churchName}
                                  </p>
                                  <p className="text-[10px] text-[#A9C2DF]">
                                    {departments.find((d) => d.id === departmentId)?.name ??
                                      'Departamento'}
                                  </p>
                                </div>
                                {pCenter ? (
                                  <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-1.5 text-center">
                                    {pVert === 'top' && (
                                      <TvQrOverlay target={qrCodeTarget} label={qrCodeLabel} size="preview" />
                                    )}
                                    <div className="space-y-0.5">
                                      <h4 className="font-display text-base font-semibold leading-tight text-white line-clamp-2 sm:text-lg text-balance">
                                        {title.trim() || 'Título do seu anúncio'}
                                      </h4>
                                      <p className="text-[10px] leading-snug text-white/80 line-clamp-1">
                                        {subtitle.trim() ||
                                          description.trim() ||
                                          'Os detalhes que você digitar aparecerão aqui.'}
                                      </p>
                                    </div>
                                    {pVert === 'center' && (
                                      <TvQrOverlay target={qrCodeTarget} label={qrCodeLabel} size="preview" />
                                    )}
                                    <p className="text-[9px] text-white/85 tabular-nums">
                                      <span className="capitalize">
                                        {formatEventDateLong(eventDate)}
                                        {eventTime ? ` · ${formatTimeDisplay(eventTime)}` : ''}
                                      </span>
                                      {' · '}
                                      <span>{location.trim() || 'Local'}</span>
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
                                      className={`min-w-0 flex-1 space-y-1 ${
                                        pRight ? 'text-right' : 'text-left'
                                      }`}
                                    >
                                      <h4 className="font-display text-lg font-semibold leading-tight text-white line-clamp-2 sm:text-xl text-balance">
                                        {title.trim() || 'Título do seu anúncio'}
                                      </h4>
                                      <p className="text-xs leading-snug text-white/80 line-clamp-2">
                                        {subtitle.trim() ||
                                          description.trim() ||
                                          'Os detalhes que você digitar aparecerão aqui.'}
                                      </p>
                                      <div
                                        className={`flex flex-wrap items-center gap-x-2 pt-1 text-[10px] text-white/85 tabular-nums ${
                                          pRight ? 'justify-end' : 'justify-start'
                                        }`}
                                      >
                                        <span className="capitalize">
                                          {formatEventDateLong(eventDate)}
                                          {eventTime ? ` · ${formatTimeDisplay(eventTime)}` : ''}
                                        </span>
                                        <span aria-hidden="true">·</span>
                                        <span>{location.trim() || 'Local'}</span>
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

                        return (
                          <div className="grid h-full w-full grid-cols-12">
                            <div className="relative col-span-6 h-full overflow-hidden bg-[#151D29]">
                              <img
                                src={imageDataUrl}
                                alt="Prévia do anúncio lado a lado na TV"
                                className="h-full w-full object-cover"
                              />
                            </div>
                            <div className="col-span-6 flex flex-col justify-between bg-[#0D131C] p-3.5 sm:p-4">
                              <div>
                                <p className="text-[10px] font-medium text-white/90">
                                  {churchName}
                                </p>
                                <p className="text-[9px] text-[#A9C2DF]">
                                  {departments.find((d) => d.id === departmentId)?.name ??
                                    'Departamento'}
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
                                <h4 className="font-display text-sm font-semibold leading-snug text-white line-clamp-2 sm:text-base text-balance">
                                  {title.trim() || 'Título do seu anúncio'}
                                </h4>
                                <p className="text-[10px] leading-snug text-white/75 line-clamp-2">
                                  {subtitle.trim() ||
                                    description.trim() ||
                                    'Os detalhes que você digitar aparecerão aqui.'}
                                </p>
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
                                <div className="min-w-0 flex-1 space-y-0.5 text-[9.5px] text-white/80 tabular-nums">
                                  <p className="capitalize truncate">
                                    {formatEventDateLong(eventDate)}
                                    {eventTime ? ` · ${formatTimeDisplay(eventTime)}` : ''}
                                  </p>
                                  <p className="text-white/60 truncate">
                                    {location.trim() || 'Local'}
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
                          </div>
                        );
                      })()}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E2DC] bg-white px-3 py-2">
                      <span className="text-xs text-[#5A5F66]">
                        {imageOnly
                          ? 'Prévia TV: apenas imagem em tela cheia'
                          : tvLayout === 'backdrop'
                          ? 'Prévia TV: fundo cheio com texto sobreposto'
                          : 'Prévia TV: imagem e texto lado a lado'}
                      </span>
                      <div className="flex items-center gap-2">
                        <label
                          htmlFor={fileInputId}
                          className="cursor-pointer rounded-md px-2.5 py-1.5 text-xs font-medium text-[#17191C] transition-colors hover:bg-[#F0EFEA] whitespace-nowrap shrink-0"
                        >
                          Trocar imagem
                        </label>
                        <button
                          type="button"
                          onClick={() => setImageDataUrl(undefined)}
                          className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-[#A3262A] transition-colors hover:bg-[#FDF5F5] whitespace-nowrap shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Remover</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <label
                  htmlFor={fileInputId}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-6 py-8 text-center transition-colors ${
                    isDragging
                      ? 'border-[#1E3A5F] bg-[#EEF3F8]'
                      : 'border-[#CFCBC2] bg-[#FAF9F6] hover:border-[#9E998E] hover:bg-[#F2F1EC]'
                  }`}
                >
                  <ImagePlus className="h-6 w-6 text-[#5A5F66]" aria-hidden="true" />
                  <p className="mt-2.5 text-sm font-medium text-[#17191C]">
                    {isProcessingImage
                      ? 'Processando imagem...'
                      : 'Clique para selecionar ou arraste uma imagem aqui'}
                  </p>
                  <p className="mt-1 text-xs text-[#5A5F66]">
                    {imageOnly
                      ? 'A imagem selecionada aparecerá inteira e em tela cheia na TV, sem texto por cima.'
                      : 'JPG, PNG ou WebP. Você também pode marcar "Usar apenas a imagem".'}
                  </p>
                </label>
              )}
            </div>

            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-[#17191C]">
                {imageOnly
                  ? 'Identificação do anúncio no painel (opcional)'
                  : 'Título do anúncio *'}
              </span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  imageOnly
                    ? 'Ex.: Banner Culto de Domingo (não aparece na TV)'
                    : 'Ex.: Culto de Jovens, Mutirão de Oração, Café de Casais'
                }
                maxLength={80}
                className="h-10 w-full rounded-lg border border-[#D7D5CE] bg-white px-3 text-sm text-[#17191C] transition-colors placeholder:text-[#8B9097] hover:border-[#B9B6AE]"
              />
            </label>

            {!imageOnly && (
              <>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-[#17191C]">
                    Chamada curta (destaque na TV)
                  </span>
                  <input
                    type="text"
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    placeholder="Uma frase breve que aparece logo abaixo do título"
                    maxLength={120}
                    className="h-10 w-full rounded-lg border border-[#D7D5CE] bg-white px-3 text-sm text-[#17191C] transition-colors placeholder:text-[#8B9097] hover:border-[#B9B6AE]"
                  />
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-[#17191C]">
                    Descrição e detalhes *
                  </span>
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    rows={4}
                    maxLength={600}
                    placeholder="Inclua o que acontecerá, público-alvo, itens necessários ou instruções de inscrição."
                    className="w-full resize-none rounded-lg border border-[#D7D5CE] bg-white px-3 py-2.5 text-sm leading-relaxed text-[#17191C] transition-colors placeholder:text-[#8B9097] hover:border-[#B9B6AE]"
                  />
                  <span className="mt-1 block text-right text-[11px] text-[#5A5F66] tabular-nums">
                    {description.length}/600
                  </span>
                </label>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-medium text-[#17191C]">
                      Data
                    </span>
                    <input
                      type="date"
                      value={eventDate}
                      onChange={(e) => setEventDate(e.target.value)}
                      className="h-10 w-full rounded-lg border border-[#D7D5CE] bg-white px-3 text-sm text-[#17191C] tabular-nums hover:border-[#B9B6AE]"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1.5 block text-xs font-medium text-[#17191C]">
                      Horário
                    </span>
                    <input
                      type="time"
                      value={eventTime}
                      onChange={(e) => setEventTime(e.target.value)}
                      className="h-10 w-full rounded-lg border border-[#D7D5CE] bg-white px-3 text-sm text-[#17191C] tabular-nums hover:border-[#B9B6AE]"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1.5 block text-xs font-medium text-[#17191C]">
                      Local
                    </span>
                    <input
                      type="text"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="Ex.: Templo Principal"
                      maxLength={70}
                      className="h-10 w-full rounded-lg border border-[#D7D5CE] bg-white px-3 text-sm text-[#17191C] placeholder:text-[#8B9097] hover:border-[#B9B6AE]"
                    />
                  </label>
                </div>

                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-[#17191C]">
                    Contato ou inscrição (opcional)
                  </span>
                  <input
                    type="text"
                    value={contactInfo}
                    onChange={(e) => setContactInfo(e.target.value)}
                    placeholder="Ex.: Maria (11) 99999-0000 · Inscrições na secretaria"
                    maxLength={100}
                    className="h-10 w-full rounded-lg border border-[#D7D5CE] bg-white px-3 text-sm text-[#17191C] placeholder:text-[#8B9097] hover:border-[#B9B6AE]"
                  />
                </label>
              </>
            )}

            {userRole === 'admin' && (
              <div className="space-y-3 rounded-lg border border-[#E4E2DC] bg-[#FAF9F6] p-3.5 sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#17191C]">
                    <QrCode className="h-4 w-4 text-[#1E3A5F]" />
                    <span>QR Code sobre o anúncio na TV</span>
                  </span>
                  <div className="flex items-center gap-1 rounded-md bg-[#EAE8E1] p-0.5">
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
                        className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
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
                  <label className="block">
                    <span className="mb-1 block text-xs font-medium text-[#5A5F66]">
                      Título exibido junto ao QR Code
                    </span>
                    <input
                      type="text"
                      value={qrCodeLabel}
                      onChange={(e) => setQrCodeLabel(e.target.value)}
                      placeholder={getDefaultQrLabel(qrCodeTarget)}
                      maxLength={40}
                      className="h-9 w-full rounded-lg border border-[#D7D5CE] bg-white px-3 text-sm text-[#17191C] placeholder:text-[#8B9097]"
                    />
                  </label>
                )}
              </div>
            )}

            <label className="flex cursor-pointer items-center gap-2.5 pt-1 text-sm text-[#17191C]">
              <input
                type="checkbox"
                checked={includeInTv}
                onChange={(e) => setIncludeInTv(e.target.checked)}
                className="h-4 w-4 rounded border-[#CFCBC2] accent-[#1E3A5F]"
              />
              <span>Incluir na rotação da TV assim que for aprovado</span>
            </label>
          </div>

          <div className="space-y-2.5 border-t border-[#E4E2DC] bg-[#FAF9F6] px-4 py-3.5 sm:px-6 sm:py-4">
            {errorMsg && (
              <p className="rounded-lg border border-[#E8C5C6] bg-[#FDF5F5] px-3 py-2 text-xs font-medium text-[#A3262A]">
                {errorMsg}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-3">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg px-3.5 py-2 text-sm font-medium text-[#5A5F66] transition-colors hover:bg-[#ECEAE4] hover:text-[#17191C] whitespace-nowrap shrink-0 sm:px-4"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isProcessingImage}
                className="rounded-lg bg-[#1E3A5F] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#162B47] disabled:opacity-60 whitespace-nowrap shrink-0 sm:px-5"
              >
                {editing?.status === 'revision'
                  ? 'Reenviar para avaliação'
                  : editing
                  ? 'Salvar alterações'
                  : userRole === 'admin'
                  ? 'Publicar anúncio'
                  : 'Enviar para avaliação'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
