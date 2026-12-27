import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Monitor } from 'lucide-react';
import {
  Announcement,
  AppSettings,
  Department,
  getDayLabel,
  resolveTvQrSettings,
  sortWeeklyServices,
} from '../types';
import { formatEventDateLong, formatTimeDisplay } from '../utils/storage';
import { SmartImage } from './SmartImage';
import {
  isJsonResponse,
  sendLocalTvBye,
  sendLocalTvHeartbeat,
  subscribeLocalTvCommands,
} from '../utils/tvChannel';
import { TvQrOverlay } from './TvQrOverlay';

interface TvDisplayModeProps {
  announcements: Announcement[];
  departments: Department[];
  settings: AppSettings;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onForceRefresh?: () => void;
  onExit: () => void;
}

type TvSlide =
  | { kind: 'welcome' }
  | { kind: 'announcement'; item: Announcement };

interface RemoteCommand {
  id: number;
  type: 'prev' | 'next' | 'set_playing' | 'fullscreen' | 'exit' | 'refresh';
  value?: boolean;
}

export function TvDisplayMode({
  announcements,
  departments,
  settings,
  onForceRefresh,
  onExit,
}: TvDisplayModeProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const clientIdRef = useRef<string>(
    `tv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
  );
  const lastReloadTokenRef = useRef<number | null>(null);
  const lastCommandIdRef = useRef<number | null>(null);
  const onForceRefreshRef = useRef(onForceRefresh);
  onForceRefreshRef.current = onForceRefresh;
  const onExitRef = useRef(onExit);
  onExitRef.current = onExit;

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [now, setNow] = useState(() => new Date());

  const slides = useMemo<TvSlide[]>(() => {
    const queue: TvSlide[] = announcements
      .slice()
      .sort((a, b) => a.tvOrder - b.tvOrder || a.createdAt.localeCompare(b.createdAt))
      .map((item) => ({ kind: 'announcement' as const, item }));

    if (queue.length === 0) {
      return [{ kind: 'welcome' }];
    }
    if (settings.showWelcomeSlide) {
      return [{ kind: 'welcome' }, ...queue];
    }
    return queue;
  }, [announcements, settings.showWelcomeSlide]);

  // Calcula paridade apenas entre anúncios com imagem em modo lado a lado/alternado
  const alternatingSideMap = useMemo(() => {
    const map = new Map<string, boolean>();
    let count = 0;
    for (const slide of slides) {
      if (slide.kind !== 'announcement') continue;
      const ann = slide.item;
      if (!ann.imageDataUrl || ann.imageOnly) continue;
      const effective =
        settings.tvLayout === 'alternating'
          ? ann.tvLayout === 'backdrop'
            ? 'backdrop'
            : 'alternating'
          : ann.tvLayout ?? settings.tvLayout;
      if (effective !== 'backdrop') {
        map.set(ann.id, count % 2 === 1);
        count += 1;
      }
    }
    return map;
  }, [slides, settings.tvLayout]);

  useEffect(() => {
    if (currentIndex >= slides.length && slides.length > 0) {
      setCurrentIndex(0);
    }
  }, [slides.length, currentIndex]);

  const currentSlide = slides[currentIndex];
  const currentSlideInfoRef = useRef<{
    index: number;
    total: number;
    title: string;
    kind: 'welcome' | 'announcement';
  } | null>(null);

  currentSlideInfoRef.current = currentSlide
    ? {
        index: currentIndex,
        total: slides.length,
        title:
          currentSlide.kind === 'welcome'
            ? settings.tvSubtitle
            : currentSlide.item.title,
        kind: currentSlide.kind,
      }
    : null;

  // Relógio em tempo real no cabeçalho da TV
  useEffect(() => {
    const interval = window.setInterval(() => {
      setNow(new Date());
    }, 10000);
    return () => window.clearInterval(interval);
  }, []);

  const nextSlide = useCallback(() => {
    setCurrentIndex((prev) => (slides.length <= 1 ? 0 : (prev + 1) % slides.length));
  }, [slides.length]);

  const prevSlide = useCallback(() => {
    setCurrentIndex((prev) =>
      slides.length <= 1 ? 0 : (prev - 1 + slides.length) % slides.length
    );
  }, [slides.length]);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await (containerRef.current ?? document.documentElement).requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Alguns navegadores bloqueiam Fullscreen API sem interação direta
    }
  }, []);

  const slidesLenRef = useRef(slides.length);
  slidesLenRef.current = slides.length;

  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  // Heartbeat + escuta de comandos remotos do painel Admin (servidor + canal local para Vercel estático)
  useEffect(() => {
    const clientId = clientIdRef.current;
    let active = true;
    let useServerTvApi = true;

    const executeCommand = (cmd: RemoteCommand) => {
      const len = slidesLenRef.current;
      if (cmd.type === 'next' && len > 1) {
        setCurrentIndex((prev) => (prev + 1) % len);
      } else if (cmd.type === 'prev' && len > 1) {
        setCurrentIndex((prev) => (prev - 1 + len) % len);
      } else if (cmd.type === 'set_playing') {
        setIsPlaying(Boolean(cmd.value));
      } else if (cmd.type === 'fullscreen') {
        void toggleFullscreen();
      } else if (cmd.type === 'exit') {
        onExitRef.current();
      } else if (cmd.type === 'refresh') {
        onForceRefreshRef.current?.();
        setCurrentIndex(0);
        setIsPlaying(true);
      }
    };

    const unsubscribeLocal = subscribeLocalTvCommands((cmd) => {
      if (!active) return;
      executeCommand(cmd);
    });

    const sendHeartbeat = async () => {
      if (!active) return;
      sendLocalTvHeartbeat(clientId, currentSlideInfoRef.current, isPlayingRef.current);

      if (!useServerTvApi) return;
      try {
        const res = await fetch('/api/tv/heartbeat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            clientId,
            currentSlide: currentSlideInfoRef.current,
          }),
          cache: 'no-store',
        });
        if (!res.ok || !isJsonResponse(res)) {
          useServerTvApi = false;
          return;
        }
        const data = (await res.json()) as {
          reloadToken?: number;
          command?: RemoteCommand | null;
          isPlaying?: boolean;
        };

        if (typeof data.isPlaying === 'boolean') {
          setIsPlaying(data.isPlaying);
        }

        if (typeof data.reloadToken === 'number') {
          if (lastReloadTokenRef.current === null) {
            lastReloadTokenRef.current = data.reloadToken;
          } else if (data.reloadToken !== lastReloadTokenRef.current) {
            lastReloadTokenRef.current = data.reloadToken;
            onForceRefreshRef.current?.();
            setCurrentIndex(0);
          }
        }

        const cmd = data.command;
        if (cmd && typeof cmd.id === 'number') {
          if (lastCommandIdRef.current === null) {
            lastCommandIdRef.current = cmd.id;
          } else if (cmd.id !== lastCommandIdRef.current) {
            lastCommandIdRef.current = cmd.id;
            executeCommand(cmd);
          }
        }
      } catch {
        // Ignora erro de rede temporário
      }
    };

    const sendBye = () => {
      sendLocalTvBye(clientId);
      if (!useServerTvApi) return;
      try {
        const payload = JSON.stringify({ clientId });
        if (navigator.sendBeacon) {
          const blob = new Blob([payload], { type: 'application/json' });
          navigator.sendBeacon('/api/tv/bye', blob);
        } else {
          void fetch('/api/tv/bye', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: payload,
            keepalive: true,
          });
        }
      } catch {
        // Ignora erro no fechamento
      }
    };

    void sendHeartbeat();
    const timer = window.setInterval(() => {
      void sendHeartbeat();
    }, 1000);

    window.addEventListener('beforeunload', sendBye);
    window.addEventListener('pagehide', sendBye);

    return () => {
      active = false;
      unsubscribeLocal();
      window.clearInterval(timer);
      window.removeEventListener('beforeunload', sendBye);
      window.removeEventListener('pagehide', sendBye);
      sendBye();
    };
  }, [toggleFullscreen]);

  const activeSlideDurationSec =
    currentSlide?.kind === 'welcome' &&
    settings.welcomeSlideDurationSec &&
    settings.welcomeSlideDurationSec > 0
      ? settings.welcomeSlideDurationSec
      : settings.slideDurationSec;

  // Rotação automática dos anúncios
  useEffect(() => {
    if (!isPlaying || slides.length <= 1) return;
    const ms = Math.max(4, activeSlideDurationSec) * 1000;
    const timer = window.setTimeout(nextSlide, ms);
    return () => window.clearTimeout(timer);
  }, [isPlaying, currentIndex, slides.length, activeSlideDurationSec, nextSlide]);

  // Atalhos de teclado opcionais direto na TV
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') nextSlide();
      else if (e.key === 'ArrowLeft') prevSlide();
      else if (e.key === ' ') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key === 'Escape') {
        if (!document.fullscreenElement) onExit();
      } else if (e.key.toLowerCase() === 'f') {
        void toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [nextSlide, prevSlide, onExit, toggleFullscreen]);

  const upcomingSlide = slides.length > 1 ? slides[(currentIndex + 1) % slides.length] : null;
  const formattedClock = new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(now);
  const formattedToday = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(now);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#0D131C] text-white select-none"
    >
      {/* Conteúdo principal do slide — tela limpa sem controles flutuantes */}
      <div className="relative flex-1 overflow-hidden">
        {!currentSlide ? (
          <div className="flex h-full flex-col items-center justify-center px-8 text-center">
            <Monitor className="h-10 w-10 text-white/40" aria-hidden="true" />
            <h1 className="mt-5 font-display text-3xl font-semibold text-white">
              Nenhum anúncio aprovado para a TV ainda
            </h1>
            <p className="mt-3 max-w-md text-base text-white/65">
              Assim que a administração aprovar os anúncios da semana, eles aparecerão aqui em rotação automática.
            </p>
          </div>
        ) : currentSlide.kind === 'welcome' ? (
          (() => {
            const tvQr = resolveTvQrSettings(settings);
            const showWelcomeQr = tvQr.welcomeTarget !== 'none';

            return (
              <div
                key="slide-welcome"
                className="animate-tv-fade-in relative flex h-full flex-col justify-between px-10 py-8 sm:px-14 sm:py-10 lg:px-20 lg:py-12"
                style={{
                  background:
                    'radial-gradient(ellipse at 75% 20%, rgba(30, 58, 95, 0.55) 0%, #0D131C 62%)',
                }}
              >
                <header className="flex shrink-0 items-start justify-between gap-6 border-b border-white/12 pb-5">
                  <div>
                    <p className="font-display text-xl font-semibold tracking-tight text-white">
                      {settings.churchName}
                    </p>
                    <p className="mt-0.5 text-sm text-white/60">
                      {settings.activeWeekLabel}
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <p className="font-mono text-2xl font-medium text-white sm:text-3xl">
                      {formattedClock}
                    </p>
                    <p className="text-xs capitalize text-white/60 sm:text-sm">
                      {formattedToday}
                    </p>
                  </div>
                </header>

                <div className="flex min-h-0 flex-1 items-center justify-between gap-10 py-6">
                  <div className="min-w-0 max-w-3xl flex-1">
                    <p className="text-sm font-medium tracking-wide text-[#9FB8D6] sm:text-base">
                      {settings.tvSubtitle}
                    </p>
                    <h1 className="mt-3 font-display text-4xl font-semibold leading-[1.08] text-white sm:text-5xl xl:text-6xl text-balance">
                      Programação dos departamentos
                    </h1>
                    <p className="mt-4 max-w-2xl text-base leading-relaxed text-white/75 sm:text-lg xl:text-xl">
                      {settings.welcomeMessage}
                    </p>

                    {settings.showWeeklyServicesOnTv !== false &&
                      settings.weeklyServices &&
                      settings.weeklyServices.length > 0 && (
                        <div className="mt-8 border-t border-white/15 pt-6">
                          <p className="text-sm font-semibold tracking-wide text-[#9EC7F5] sm:text-base">
                            Cultos semanais
                          </p>
                          <div className="mt-4 flex flex-wrap gap-4 tabular-nums">
                            {sortWeeklyServices(settings.weeklyServices).map((service) => (
                              <div
                                key={service.id}
                                className="min-w-[168px] rounded-r-lg border-l-[3px] border-[#6FA1D9] bg-white/[0.05] px-4 py-3"
                              >
                                <p className="text-lg font-semibold leading-tight text-white sm:text-xl xl:text-2xl">
                                  {getDayLabel(service.dayOfWeek)}
                                </p>
                                <p className="mt-1 font-mono text-lg font-semibold leading-tight text-[#9EC7F5] sm:text-xl xl:text-2xl">
                                  {formatTimeDisplay(service.startTime)}
                                </p>
                                {service.label && (
                                  <p className="mt-1 text-sm text-white/75">
                                    {service.label}
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                  </div>

                  {showWelcomeQr && (
                    <TvQrOverlay
                      target={tvQr.welcomeTarget}
                      label={tvQr.welcomeLabel}
                      size="tv"
                      scale={
                        tvQr.welcomeTarget === 'enviar' || tvQr.welcomeTarget === 'mural'
                          ? settings.qrScaleByTarget?.[tvQr.welcomeTarget]
                          : 'md'
                      }
                    />
                  )}
                </div>
              </div>
            );
          })()
        ) : (
          (() => {
            const ann = currentSlide.item;
            const dept = departments.find((d) => d.id === ann.departmentId);
            const hasImage = Boolean(ann.imageDataUrl);
            const tvQr = resolveTvQrSettings(settings);
            const useGlobalQr = tvQr.allTarget !== 'none';
            const qrTarget = useGlobalQr ? tvQr.allTarget : ann.qrCodeTarget;
            const showQr = Boolean(qrTarget && qrTarget !== 'none');
            const qrLabel = useGlobalQr ? tvQr.allLabel : ann.qrCodeLabel;

            if (hasImage && ann.imageOnly) {
              return (
                <div
                  key={`slide-imgonly-${ann.id}`}
                  className="animate-tv-fade-in flex h-full w-full overflow-hidden bg-[#0D131C]"
                >
                  <div className="relative h-full min-w-0 flex-1 overflow-hidden">
                    <img
                      src={ann.imageDataUrl}
                      alt=""
                      aria-hidden="true"
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 h-full w-full scale-110 object-cover opacity-25 blur-2xl"
                    />
                    <SmartImage
                      src={ann.imageDataUrl}
                      alt={ann.imageAlt || ann.title}
                      title={ann.title}
                      accentColor={dept?.color}
                      className="relative z-10 h-full w-full object-contain"
                    />
                  </div>
                  {showQr && (
                    <aside className="flex shrink-0 flex-col items-center justify-center border-l border-white/12 bg-[#0D131C] px-6 lg:px-10">
                      <TvQrOverlay
                        target={qrTarget}
                        label={qrLabel}
                        size="tv"
                        scale={
                          qrTarget === 'enviar' || qrTarget === 'mural'
                            ? settings.qrScaleByTarget?.[qrTarget]
                            : 'md'
                        }
                      />
                    </aside>
                  )}
                </div>
              );
            }

            const slideLayout =
              settings.tvLayout === 'alternating'
                ? ann.tvLayout === 'backdrop'
                  ? 'backdrop'
                  : 'alternating'
                : ann.tvLayout ?? settings.tvLayout;
            if (hasImage && slideLayout === 'backdrop') {
              return (
                <div key={`slide-bg-${ann.id}`} className="relative h-full w-full overflow-hidden">
                  <SmartImage
                    src={ann.imageDataUrl}
                    alt={ann.imageAlt || ann.title}
                    title={ann.title}
                    accentColor={dept?.color}
                    className="animate-tv-ken-burns h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0D131C]/95 via-[#0D131C]/55 to-[#0D131C]/35" />
                  <div className="absolute inset-0 bg-gradient-to-r from-[#0D131C]/85 via-[#0D131C]/35 to-transparent" />

                  <div className="animate-tv-fade-in absolute inset-0 flex flex-col justify-between px-10 py-10 sm:px-16 sm:py-12 lg:px-20 lg:py-14">
                    <header className="flex items-start justify-between gap-6 border-b border-white/15 pb-5">
                      <div>
                        <p className="font-display text-xl font-semibold tracking-tight text-white sm:text-2xl">
                          {settings.churchName}
                        </p>
                        <p className="mt-0.5 text-xs text-white/70 sm:text-sm">
                          {settings.activeWeekLabel}
                        </p>
                      </div>
                      <div className="text-right tabular-nums">
                        <p className="font-mono text-2xl font-medium text-white sm:text-3xl">
                          {formattedClock}
                        </p>
                        <p className="text-xs capitalize text-white/70 sm:text-sm">
                          {formattedToday}
                        </p>
                      </div>
                    </header>

                    <div className="flex items-end justify-between gap-8 lg:gap-12">
                      <div className="min-w-0 max-w-4xl flex-1 space-y-4">
                        <p className="text-sm font-medium tracking-wide text-[#9FB8D6] sm:text-base">
                          {dept?.name ?? 'Departamento'}
                        </p>
                        <h1 className="font-display text-4xl font-semibold leading-[1.08] text-white sm:text-6xl lg:text-7xl text-balance">
                          {ann.title}
                        </h1>
                        {(ann.subtitle || ann.description) && (
                          <p className="max-w-2xl text-lg leading-relaxed text-white/85 sm:text-2xl">
                            {ann.subtitle || ann.description}
                          </p>
                        )}
                        {ann.subtitle && ann.description && (
                          <p className="max-w-2xl text-base leading-relaxed text-white/70 line-clamp-2 sm:text-lg">
                            {ann.description}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-white/20 pt-4">
                          <div className="border-l-[3px] border-[#6FA1D9] pl-4 tabular-nums">
                            <p className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 leading-tight">
                              <span className="text-xl font-semibold text-white capitalize sm:text-2xl xl:text-3xl">
                                {formatEventDateLong(ann.eventDate)}
                              </span>
                              {ann.eventTime && (
                                <span className="font-mono text-xl font-semibold text-[#9EC7F5] sm:text-2xl xl:text-3xl">
                                  {formatTimeDisplay(ann.eventTime)}
                                </span>
                              )}
                            </p>
                            <p className="mt-1 text-sm font-medium text-white/80 sm:text-base">
                              {ann.location}
                              {ann.contactInfo ? ` · ${ann.contactInfo}` : ''}
                            </p>
                          </div>
                        </div>
                      </div>

                      {showQr && (
                        <TvQrOverlay
                          target={qrTarget}
                          label={qrLabel}
                          size="tv"
                          scale={
                            qrTarget === 'enviar' || qrTarget === 'mural'
                              ? settings.qrScaleByTarget?.[qrTarget]
                              : 'md'
                          }
                        />
                      )}
                    </div>
                  </div>
                </div>
              );
            }

            if (hasImage) {
              const imageOnRight =
                slideLayout === 'alternating' &&
                Boolean(alternatingSideMap.get(ann.id));

              return (
                <div
                  key={`slide-ed-${ann.id}`}
                  className="grid h-full w-full grid-cols-1 lg:grid-cols-12"
                >
                  <div
                    className={`relative h-[44vh] overflow-hidden bg-[#151D29] lg:col-span-7 lg:h-full ${
                      imageOnRight ? 'lg:order-2' : 'lg:order-1'
                    }`}
                  >
                    <SmartImage
                      src={ann.imageDataUrl}
                      alt={ann.imageAlt || ann.title}
                      title={ann.title}
                      accentColor={dept?.color}
                      className="animate-tv-ken-burns h-full w-full object-cover"
                    />
                    <div
                      className={`absolute inset-0 bg-gradient-to-t from-[#0D131C]/50 via-transparent to-transparent ${
                        imageOnRight
                          ? 'lg:bg-gradient-to-l lg:from-transparent lg:via-transparent lg:to-[#0D131C]/60'
                          : 'lg:bg-gradient-to-r lg:from-transparent lg:via-transparent lg:to-[#0D131C]/60'
                      }`}
                    />
                  </div>

                  <div
                    className={`animate-tv-fade-in flex flex-1 flex-col justify-between bg-[#0D131C] px-8 py-8 sm:px-12 sm:py-10 lg:col-span-5 ${
                      imageOnRight ? 'lg:order-1' : 'lg:order-2'
                    } ${
                      showQr ? 'lg:px-10 lg:py-10 xl:px-12 xl:py-12' : 'lg:px-14 lg:py-14'
                    }`}
                  >
                    <header className="flex items-start justify-between gap-4 border-b border-white/12 pb-5">
                      <div className="min-w-0">
                        <p className="truncate font-display text-xl font-semibold tracking-tight text-white">
                          {settings.churchName}
                        </p>
                        <p className="mt-0.5 text-xs text-white/60 sm:text-sm">
                          {settings.activeWeekLabel}
                        </p>
                      </div>
                      <div className="shrink-0 text-right tabular-nums">
                        <p className="font-mono text-xl font-medium text-white sm:text-2xl">
                          {formattedClock}
                        </p>
                        <p className="text-[11px] capitalize text-white/60 sm:text-xs">
                          {formattedToday}
                        </p>
                      </div>
                    </header>

                    <div className="my-auto space-y-4 py-5">
                      <p className="text-sm font-medium tracking-wide text-[#9FB8D6]">
                        {dept?.name ?? 'Departamento'}
                      </p>
                      <h1 className="font-display text-3xl font-semibold leading-[1.12] text-white sm:text-4xl xl:text-5xl text-balance">
                        {ann.title}
                      </h1>
                      {ann.subtitle && (
                        <p className="text-lg font-medium leading-snug text-white/85 sm:text-xl">
                          {ann.subtitle}
                        </p>
                      )}
                      <p className="text-base leading-relaxed text-white/70 line-clamp-4 sm:text-lg">
                        {ann.description}
                      </p>
                    </div>

                    <footer className="flex items-end justify-between gap-5 border-t border-white/12 pt-4">
                      <div className="min-w-0 flex-1 border-l-[3px] border-[#6FA1D9] pl-3.5 tabular-nums">
                        <p className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 leading-tight">
                          <span
                            className={`font-semibold text-white capitalize ${
                              showQr ? 'text-lg xl:text-xl' : 'text-xl sm:text-2xl'
                            }`}
                          >
                            {formatEventDateLong(ann.eventDate)}
                          </span>
                          {ann.eventTime && (
                            <span
                              className={`font-mono font-semibold text-[#9EC7F5] ${
                                showQr ? 'text-lg xl:text-xl' : 'text-xl sm:text-2xl'
                              }`}
                            >
                              {formatTimeDisplay(ann.eventTime)}
                            </span>
                          )}
                        </p>
                        <p className="mt-1 text-sm font-medium text-white/80 sm:text-base">
                          {ann.location}
                        </p>
                        {ann.contactInfo && (
                          <p className="mt-0.5 text-xs text-[#A9C2DF] sm:text-sm">
                            {ann.contactInfo}
                          </p>
                        )}
                      </div>
                      {showQr && (
                        <TvQrOverlay
                          target={qrTarget}
                          label={qrLabel}
                          size="tv-compact"
                          scale={
                            qrTarget === 'enviar' || qrTarget === 'mural'
                              ? settings.qrScaleByTarget?.[qrTarget]
                              : 'md'
                          }
                        />
                      )}
                    </footer>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={`slide-txt-${ann.id}`}
                className="animate-tv-fade-in flex h-full flex-col justify-between px-10 py-8 sm:px-14 sm:py-10 lg:px-20 lg:py-12"
                style={{
                  background: `radial-gradient(ellipse at 20% 80%, ${dept?.color ?? '#1E3A5F'}55 0%, #0D131C 62%)`,
                }}
              >
                <header className="flex shrink-0 items-start justify-between gap-6 border-b border-white/12 pb-4">
                  <div>
                    <p className="font-display text-xl font-semibold tracking-tight text-white">
                      {settings.churchName}
                    </p>
                    <p className="mt-0.5 text-sm text-white/60">
                      {settings.activeWeekLabel}
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <p className="font-mono text-2xl font-medium text-white sm:text-3xl">
                      {formattedClock}
                    </p>
                    <p className="text-xs capitalize text-white/60 sm:text-sm">
                      {formattedToday}
                    </p>
                  </div>
                </header>

                <div className="my-auto min-h-0 max-w-4xl space-y-3 py-4 xl:space-y-4">
                  <p className="text-sm font-medium tracking-wide text-[#9FB8D6] sm:text-base">
                    {dept?.name ?? 'Departamento'}
                  </p>
                  <h1 className="font-display text-3xl font-semibold leading-[1.08] text-white sm:text-5xl xl:text-6xl text-balance">
                    {ann.title}
                  </h1>
                  {ann.subtitle && (
                    <p className="text-lg font-medium text-white/85 sm:text-xl xl:text-2xl">
                      {ann.subtitle}
                    </p>
                  )}
                  <p className="max-w-3xl text-base leading-relaxed text-white/72 line-clamp-4 sm:text-lg xl:text-xl">
                    {ann.description}
                  </p>
                </div>

                <footer className="flex shrink-0 items-end justify-between gap-8 border-t border-white/12 pt-4">
                  <div className="min-w-0 flex-1 border-l-[3px] border-[#6FA1D9] pl-4 tabular-nums">
                    <p className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 leading-tight">
                      <span className="text-xl font-semibold text-white capitalize sm:text-2xl xl:text-3xl">
                        {formatEventDateLong(ann.eventDate)}
                      </span>
                      {ann.eventTime && (
                        <span className="font-mono text-xl font-semibold text-[#9EC7F5] sm:text-2xl xl:text-3xl">
                          {formatTimeDisplay(ann.eventTime)}
                        </span>
                      )}
                    </p>
                    <p className="mt-1 text-sm font-medium text-white/80 sm:text-base xl:text-lg">
                      {ann.location}
                      {ann.contactInfo ? ` · ${ann.contactInfo}` : ''}
                    </p>
                  </div>
                  {showQr && (
                    <TvQrOverlay
                      target={qrTarget}
                      label={qrLabel}
                      size="tv-compact"
                      scale={
                        qrTarget === 'enviar' || qrTarget === 'mural'
                          ? settings.qrScaleByTarget?.[qrTarget]
                          : 'md'
                      }
                    />
                  )}
                </footer>
              </div>
            );
          })()
        )}
      </div>

      {/* Barra inferior opcional controlada pelo Admin */}
      {settings.showTvFooter !== false && (
        <div className="relative bg-[#0A0F17] px-6 py-3 sm:px-10">
          {slides.length > 1 && isPlaying && (
            <div className="absolute inset-x-0 top-0 h-[3px] bg-white/10">
              <div
                key={`${currentIndex}-${activeSlideDurationSec}-${isPlaying}`}
                className="animate-tv-progress h-full w-full bg-[#6FA1D9]"
                style={{ animationDuration: `${activeSlideDurationSec}s` }}
              />
            </div>
          )}

          <div className="flex items-center justify-between gap-4 text-xs text-white/60">
            <div className="flex items-center gap-3 min-w-0">
              <span className="font-mono text-white/85 tabular-nums whitespace-nowrap shrink-0">
                {currentSlide?.kind === 'welcome'
                  ? `Boas-vindas · ${announcements.length} ${
                      announcements.length === 1 ? 'anúncio' : 'anúncios'
                    }`
                  : announcements.length > 0
                  ? `Anúncio ${String(
                      Math.max(
                        1,
                        settings.showWelcomeSlide ? currentIndex : currentIndex + 1
                      )
                    ).padStart(2, '0')} / ${String(announcements.length).padStart(2, '0')}`
                  : '00 / 00'}
              </span>
              {upcomingSlide && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">
                    A seguir:{' '}
                    <strong className="font-medium text-white/85">
                      {upcomingSlide.kind === 'welcome'
                        ? settings.tvSubtitle
                        : upcomingSlide.item.title}
                    </strong>
                  </span>
                </>
              )}
            </div>

            <span className="hidden sm:inline whitespace-nowrap shrink-0">
              {announcements.length === 0
                ? 'Aguardando anúncios aprovados'
                : isPlaying
                ? currentSlide?.kind === 'welcome'
                  ? `Boas-vindas por ${activeSlideDurationSec}s`
                  : `Troca automática a cada ${activeSlideDurationSec}s`
                : 'Apresentação pausada'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
