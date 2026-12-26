import {
  ChevronLeft,
  ChevronRight,
  Columns2,
  Maximize2,
  Pause,
  Play,
  X,
} from 'lucide-react';
import { AppSettings, TvLayoutStyle } from '../types';

export interface TvCurrentSlideInfo {
  index: number;
  total: number;
  title: string;
  kind: 'welcome' | 'announcement';
}

interface TvRemoteControlProps {
  settings: AppSettings;
  isPlaying: boolean;
  activeTvCount: number;
  currentSlide: TvCurrentSlideInfo | null;
  onPrev: () => void;
  onTogglePlay: () => void;
  onNext: () => void;
  onChangeDuration: (seconds: number) => void;
  onToggleLayout: (next: TvLayoutStyle) => void;
  onFullscreen: () => void;
  onExitTv: () => void;
}

const DURATION_OPTIONS = [6, 10, 15, 20];

export function TvRemoteControl({
  settings,
  isPlaying,
  activeTvCount,
  currentSlide,
  onPrev,
  onTogglePlay,
  onNext,
  onChangeDuration,
  onToggleLayout,
  onFullscreen,
  onExitTv,
}: TvRemoteControlProps) {
  const layoutOrder: TvLayoutStyle[] = ['editorial', 'alternating', 'backdrop'];
  const currentLayoutIdx = Math.max(0, layoutOrder.indexOf(settings.tvLayout));
  const nextLayout: TvLayoutStyle = layoutOrder[(currentLayoutIdx + 1) % layoutOrder.length];
  const layoutLabels: Record<TvLayoutStyle, string> = {
    editorial: 'Lado a lado',
    alternating: 'Alternado',
    backdrop: 'Fundo cheio',
  };
  const currentLayoutLabel = layoutLabels[settings.tvLayout] ?? 'Lado a lado';

  return (
    <div
      className="fixed bottom-3 left-1/2 z-40 w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 sm:bottom-4 sm:w-auto sm:max-w-fit lg:left-[calc(50%+126px)]"
      role="region"
      aria-label="Controle remoto da TV"
    >
      <div className="flex flex-col items-center gap-1.5">
        {currentSlide && (
          <p className="max-w-full truncate rounded-md bg-[#0D131C]/90 px-2.5 py-0.5 text-[11px] font-medium text-white/85 shadow-sm backdrop-blur-sm tabular-nums sm:px-3 sm:py-1">
            Na TV ({activeTvCount}):{' '}
            <span className="text-white">{currentSlide.title}</span>
          </p>
        )}

        <div className="flex w-full flex-col gap-1.5 rounded-xl border border-white/15 bg-[#121926]/95 px-2.5 py-2 text-white shadow-2xl backdrop-blur-md sm:w-auto sm:flex-row sm:items-center sm:gap-1">
          <div className="flex items-center justify-between gap-1 sm:justify-start">
            <div className="flex items-center gap-0.5 sm:gap-1">
              <button
                type="button"
                onClick={onPrev}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-white/85 transition-colors hover:bg-white/10 hover:text-white sm:h-9 sm:w-9"
                title="Anúncio anterior na TV"
                aria-label="Anúncio anterior na TV"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={onTogglePlay}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-[#0D131C] transition-colors hover:bg-white/90 sm:h-9 sm:w-9"
                title={isPlaying ? 'Pausar TV' : 'Continuar TV'}
                aria-label={isPlaying ? 'Pausar TV' : 'Continuar TV'}
              >
                {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={onNext}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-white/85 transition-colors hover:bg-white/10 hover:text-white sm:h-9 sm:w-9"
                title="Próximo anúncio na TV"
                aria-label="Próximo anúncio na TV"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-0.5 sm:hidden">
              <button
                type="button"
                onClick={() => onToggleLayout(nextLayout)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-white/85 transition-colors hover:bg-white/10 hover:text-white"
                title="Alternar estilo de exibição na TV"
                aria-label="Alternar estilo de exibição na TV"
              >
                <Columns2 className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={onFullscreen}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-white/85 transition-colors hover:bg-white/10 hover:text-white"
                title="Ativar/alternar tela cheia na TV"
                aria-label="Alternar tela cheia na TV"
              >
                <Maximize2 className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={onExitTv}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-white/85 transition-colors hover:bg-white/10 hover:text-white"
                title="Fechar tela da TV"
                aria-label="Fechar tela da TV"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="hidden mx-1 h-5 w-px bg-white/15 sm:block" aria-hidden="true" />

          <div className="flex items-center justify-center gap-1 border-t border-white/10 pt-1.5 sm:border-t-0 sm:pt-0 sm:gap-0.5">
            {DURATION_OPTIONS.map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => onChangeDuration(sec)}
                className={`rounded-md px-2.5 py-1 text-xs font-mono tabular-nums transition-colors sm:px-2 ${
                  settings.slideDurationSec === sec
                    ? 'bg-white/20 text-white'
                    : 'text-white/60 hover:bg-white/10 hover:text-white'
                }`}
                title={`Exibir cada anúncio por ${sec} segundos`}
              >
                {sec}s
              </button>
            ))}
          </div>

          <div className="hidden mx-1 h-5 w-px bg-white/15 sm:block" aria-hidden="true" />

          <div className="hidden items-center gap-0.5 sm:flex">
            <button
              type="button"
              onClick={() => onToggleLayout(nextLayout)}
              className="flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-white/85 transition-colors hover:bg-white/10 hover:text-white whitespace-nowrap shrink-0"
              title="Alternar estilo de exibição na TV"
            >
              <Columns2 className="h-3.5 w-3.5" />
              <span>{currentLayoutLabel}</span>
            </button>

            <button
              type="button"
              onClick={onFullscreen}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-white/85 transition-colors hover:bg-white/10 hover:text-white"
              title="Ativar/alternar tela cheia na TV"
              aria-label="Alternar tela cheia na TV"
            >
              <Maximize2 className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onExitTv}
              className="flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-white/85 transition-colors hover:bg-white/10 hover:text-white whitespace-nowrap shrink-0"
              title="Fechar tela da TV"
            >
              <X className="h-4 w-4" />
              <span>Sair</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
