import { FormEvent, useState } from 'react';
import { CheckCircle2, Columns2, ImagePlus, Megaphone, Trash2 } from 'lucide-react';
import { Announcement, AppSettings, Department, TvLayoutStyle } from '../types';
import {
  compressImageFile,
  formatEventDateLong,
  formatTimeDisplay,
  generateId,
} from '../utils/storage';

interface PublicSubmitViewProps {
  departments: Department[];
  settings: AppSettings;
  muralUrl: string;
  onSubmit: (announcement: Announcement) => Promise<void>;
}

export function PublicSubmitView({
  departments,
  settings,
  muralUrl,
  onSubmit,
}: PublicSubmitViewProps) {
  const firstDept = departments[0];
  const [departmentId, setDepartmentId] = useState(firstDept?.id ?? '');
  const [submittedBy, setSubmittedBy] = useState('');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [eventDate, setEventDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [eventTime, setEventTime] = useState('19:30');
  const [location, setLocation] = useState('Templo Principal');
  const [contactInfo, setContactInfo] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState<string | undefined>(undefined);
  const [imageOnly, setImageOnly] = useState(false);
  const [tvLayout, setTvLayout] = useState<TvLayoutStyle>(settings.tvLayout);
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedSuccess, setSubmittedSuccess] = useState(false);
  const fileInputId = 'public-announcement-image-input';

  const effectiveDeptId = departmentId || departments[0]?.id || '';

  const resetForm = () => {
    setTitle('');
    setSubtitle('');
    setDescription('');
    setEventDate(new Date().toISOString().slice(0, 10));
    setEventTime('19:30');
    setLocation('Templo Principal');
    setContactInfo('');
    setImageDataUrl(undefined);
    setImageOnly(false);
    setTvLayout(settings.tvLayout);
    setErrorMsg(null);
    setSubmittedSuccess(false);
  };

  const handleFileChange = async (file: File | undefined) => {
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

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (isProcessingImage) {
      setErrorMsg('Aguarde a imagem terminar de carregar.');
      return;
    }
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

    const now = new Date().toISOString();
    const finalTitle = cleanTitle || 'Anúncio em imagem';
    const finalDesc = imageOnly
      ? cleanDesc || 'Arte exibida em tela cheia na TV.'
      : cleanDesc;

    const newAnnouncement: Announcement = {
      id: generateId('ann'),
      title: finalTitle,
      subtitle: imageOnly ? '' : subtitle.trim(),
      description: finalDesc,
      departmentId: effectiveDeptId,
      submittedBy: cleanAuthor || 'Equipe do departamento',
      eventDate: eventDate || now.slice(0, 10),
      eventTime,
      location: location.trim() || (imageOnly ? 'TV da Igreja' : 'A confirmar'),
      contactInfo: contactInfo.trim(),
      imageDataUrl,
      imageAlt: `Imagem do anúncio ${finalTitle}`,
      imageOnly: Boolean(imageOnly && imageDataUrl),
      tvLayout: imageDataUrl && !imageOnly ? tvLayout : undefined,
      status: 'pending',
      includeInTv: true,
      tvOrder: 99,
      weekLabel: settings.activeWeekLabel,
      createdAt: now,
      updatedAt: now,
      history: [
        {
          id: generateId('hist'),
          at: now,
          author: cleanAuthor || 'Departamento',
          action: 'submitted',
          note: 'Enviado pelo link/QR Code de envio de anúncios.',
        },
      ],
    };

    setIsSaving(true);
    try {
      await onSubmit(newAnnouncement);
      setSubmittedSuccess(true);
    } catch {
      setErrorMsg('Não foi possível enviar o anúncio. Tente novamente.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F7F5] text-[#17191C]">
      <header className="sticky top-0 z-20 border-b border-[#E4E2DC] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="min-w-0">
            <p className="truncate font-display text-lg font-semibold text-[#17191C]">
              {settings.churchName || 'Mural da Igreja'}
            </p>
            <p className="text-xs text-[#5A5F66]">Envio de anúncio da semana</p>
          </div>
          <a
            href={muralUrl}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[#D7D5CE] bg-white px-3 text-xs font-medium text-[#17191C] hover:bg-[#F7F7F5] whitespace-nowrap"
          >
            <Megaphone className="h-3.5 w-3.5 shrink-0" />
            <span>Ver mural</span>
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-6 sm:px-6 sm:py-8">
        {submittedSuccess ? (
          <div className="rounded-xl border border-[#E4E2DC] bg-white px-6 py-12 text-center shadow-xs">
            <CheckCircle2 className="mx-auto h-10 w-10 text-[#15613D]" />
            <h1 className="mt-4 font-display text-2xl font-semibold text-[#17191C]">
              Anúncio enviado!
            </h1>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#5A5F66]">
              Obrigado! Seu anúncio foi encaminhado para avaliação da administração e aparecerá no mural e na TV assim que for aprovado.
            </p>
            <div className="mt-6 flex flex-col justify-center gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={resetForm}
                className="rounded-lg bg-[#1E3A5F] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#162B47]"
              >
                Enviar outro anúncio
              </button>
              <a
                href={muralUrl}
                className="rounded-lg border border-[#D7D5CE] bg-white px-5 py-2.5 text-sm font-medium text-[#17191C] hover:bg-[#F7F7F5]"
              >
                Ver mural da semana
              </a>
            </div>
          </div>
        ) : (
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="space-y-5 rounded-xl border border-[#E4E2DC] bg-white p-5 shadow-xs sm:p-6"
          >
            <div className="border-b border-[#EFECE6] pb-3.5">
              <h1 className="font-display text-xl font-semibold text-[#17191C]">
                Enviar novo anúncio
              </h1>
              <p className="mt-1 text-xs text-[#5A5F66]">
                Preencha os dados abaixo. Após o envio, a administração revisa e libera para a TV.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-[#17191C]">
                  Departamento *
                </span>
                <select
                  value={effectiveDeptId}
                  onChange={(e) => setDepartmentId(e.target.value)}
                  className="h-10 w-full rounded-lg border border-[#D7D5CE] bg-white px-3 text-sm text-[#17191C]"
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
                  Seu nome
                </span>
                <input
                  type="text"
                  value={submittedBy}
                  onChange={(e) => setSubmittedBy(e.target.value)}
                  placeholder="Nome do responsável"
                  maxLength={80}
                  className="h-10 w-full rounded-lg border border-[#D7D5CE] bg-white px-3 text-sm text-[#17191C] placeholder:text-[#8B9097]"
                />
              </label>
            </div>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#17191C]">
                  Imagem {imageOnly ? '*' : '(opcional — ideal 16:9)'}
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
                  void handleFileChange(file);
                  e.target.value = '';
                }}
              />

              {imageDataUrl ? (
                <div className="space-y-3">
                  {!imageOnly && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E4E2DC] bg-[#FAF9F6] px-3 py-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#17191C]">
                        <Columns2 className="h-3.5 w-3.5 text-[#5A5F66]" />
                        <span>Estilo na TV</span>
                      </span>
                      <div className="flex items-center gap-1 rounded-md bg-[#EAE8E1] p-0.5">
                        <button
                          type="button"
                          onClick={() => setTvLayout('editorial')}
                          className={`rounded px-2.5 py-1 text-xs font-medium ${
                            tvLayout !== 'backdrop'
                              ? 'bg-white text-[#17191C] shadow-xs'
                              : 'text-[#5A5F66]'
                          }`}
                        >
                          Lado a lado
                        </button>
                        <button
                          type="button"
                          onClick={() => setTvLayout('backdrop')}
                          className={`rounded px-2.5 py-1 text-xs font-medium ${
                            tvLayout === 'backdrop'
                              ? 'bg-white text-[#17191C] shadow-xs'
                              : 'text-[#5A5F66]'
                          }`}
                        >
                          Fundo cheio
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="overflow-hidden rounded-lg border border-[#E4E2DC] bg-[#0D131C]">
                    <div className="aspect-video w-full overflow-hidden text-white">
                      {imageOnly ? (
                        <div className="relative h-full w-full">
                          <img
                            src={imageDataUrl}
                            alt=""
                            aria-hidden="true"
                            className="absolute inset-0 h-full w-full scale-110 object-cover opacity-25 blur-xl"
                          />
                          <img
                            src={imageDataUrl}
                            alt="Prévia da imagem na TV"
                            className="relative z-10 h-full w-full object-contain"
                          />
                        </div>
                      ) : tvLayout === 'backdrop' ? (
                        <div className="relative h-full w-full">
                          <img
                            src={imageDataUrl}
                            alt="Prévia em fundo cheio"
                            className="h-full w-full object-cover"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#0D131C]/95 via-[#0D131C]/45 to-transparent" />
                          <div className="absolute inset-x-0 bottom-0 p-4">
                            <h3 className="font-display text-lg font-semibold leading-tight line-clamp-2">
                              {title.trim() || 'Título do seu anúncio'}
                            </h3>
                            <p className="mt-0.5 text-[11px] text-white/80 capitalize">
                              {formatEventDateLong(eventDate)}
                              {eventTime ? ` · ${formatTimeDisplay(eventTime)}` : ''} ·{' '}
                              {location.trim() || 'Local'}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="grid h-full w-full grid-cols-12">
                          <div className="col-span-6 h-full overflow-hidden">
                            <img
                              src={imageDataUrl}
                              alt="Prévia lado a lado"
                              className="h-full w-full object-cover"
                            />
                          </div>
                          <div className="col-span-6 flex flex-col justify-center bg-[#0D131C] p-3.5">
                            <h3 className="font-display text-sm font-semibold leading-snug line-clamp-2 sm:text-base">
                              {title.trim() || 'Título do seu anúncio'}
                            </h3>
                            <p className="mt-1 text-[10px] text-white/75 line-clamp-2">
                              {subtitle.trim() ||
                                description.trim() ||
                                'Detalhes aparecerão aqui.'}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center justify-end gap-2 border-t border-[#E4E2DC] bg-white px-3 py-2">
                      <label
                        htmlFor={fileInputId}
                        className="cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium text-[#17191C] hover:bg-[#F0EFEA]"
                      >
                        Trocar
                      </label>
                      <button
                        type="button"
                        onClick={() => setImageDataUrl(undefined)}
                        className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-[#A3262A] hover:bg-[#FDF5F5]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remover</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <label
                  htmlFor={fileInputId}
                  className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-[#CFCBC2] bg-[#FAF9F6] px-5 py-7 text-center transition-colors hover:border-[#9E998E]"
                >
                  <ImagePlus className="h-6 w-6 text-[#5A5F66]" />
                  <p className="mt-2 text-sm font-medium text-[#17191C]">
                    {isProcessingImage
                      ? 'Carregando imagem...'
                      : 'Toque para selecionar uma imagem'}
                  </p>
                  <p className="mt-1 text-xs text-[#5A5F66]">JPG, PNG ou WebP</p>
                </label>
              )}
            </div>

            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-[#17191C]">
                {imageOnly ? 'Identificação do anúncio (opcional)' : 'Título do anúncio *'}
              </span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  imageOnly
                    ? 'Ex.: Banner Culto de Domingo'
                    : 'Ex.: Encontro de Jovens'
                }
                maxLength={80}
                className="h-10 w-full rounded-lg border border-[#D7D5CE] bg-white px-3 text-sm text-[#17191C] placeholder:text-[#8B9097]"
              />
            </label>

            {!imageOnly && (
              <>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-[#17191C]">
                    Chamada curta (opcional)
                  </span>
                  <input
                    type="text"
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    placeholder="Uma frase breve de destaque"
                    maxLength={120}
                    className="h-10 w-full rounded-lg border border-[#D7D5CE] bg-white px-3 text-sm text-[#17191C] placeholder:text-[#8B9097]"
                  />
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-[#17191C]">
                    Descrição e detalhes *
                  </span>
                  <textarea
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Conte o que vai acontecer, público-alvo e orientações."
                    maxLength={600}
                    className="w-full resize-none rounded-lg border border-[#D7D5CE] bg-white px-3 py-2.5 text-sm leading-relaxed text-[#17191C] placeholder:text-[#8B9097]"
                  />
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
                      className="h-10 w-full rounded-lg border border-[#D7D5CE] bg-white px-3 text-sm text-[#17191C] tabular-nums"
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
                      className="h-10 w-full rounded-lg border border-[#D7D5CE] bg-white px-3 text-sm text-[#17191C] tabular-nums"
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
                      className="h-10 w-full rounded-lg border border-[#D7D5CE] bg-white px-3 text-sm text-[#17191C]"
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
                    placeholder="Ex.: Maria (11) 99999-0000"
                    maxLength={100}
                    className="h-10 w-full rounded-lg border border-[#D7D5CE] bg-white px-3 text-sm text-[#17191C]"
                  />
                </label>
              </>
            )}

            {errorMsg && (
              <p className="rounded-lg border border-[#E8C5C6] bg-[#FDF5F5] px-3 py-2 text-xs font-medium text-[#A3262A]">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={isSaving || isProcessingImage}
              className="flex h-11 w-full items-center justify-center rounded-lg bg-[#1E3A5F] px-5 text-sm font-medium text-white transition-colors hover:bg-[#162B47] disabled:opacity-60"
            >
              {isSaving ? 'Enviando...' : 'Enviar anúncio para avaliação'}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
