import { TvCurrentSlideInfo } from '../components/TvRemoteControl';

export type TvRemoteCommandType =
  | 'prev'
  | 'next'
  | 'set_playing'
  | 'fullscreen'
  | 'exit'
  | 'refresh';

export interface TvChannelCommand {
  id: number;
  type: TvRemoteCommandType;
  value?: boolean;
}

const TV_CHANNEL_NAME = 'mural_da_igreja_tv_control';
const TV_TIMEOUT_MS = 4500;

export function isJsonResponse(res: Response): boolean {
  const contentType = res.headers.get('content-type') ?? '';
  return contentType.includes('application/json');
}

export function postTvChannelMessage(payload: Record<string, unknown>): void {
  if (typeof BroadcastChannel === 'undefined') return;
  try {
    const channel = new BroadcastChannel(TV_CHANNEL_NAME);
    channel.postMessage(payload);
    channel.close();
  } catch {
    // Ignora erro caso BroadcastChannel não esteja disponível
  }
}

export function sendLocalTvCommand(type: TvRemoteCommandType, value?: boolean): void {
  postTvChannelMessage({
    kind: 'command',
    command: {
      id: Date.now(),
      type,
      value,
    } satisfies TvChannelCommand,
  });
}

export function sendLocalTvHeartbeat(
  clientId: string,
  currentSlide: TvCurrentSlideInfo | null,
  isPlaying: boolean
): void {
  postTvChannelMessage({
    kind: 'heartbeat',
    clientId,
    currentSlide,
    isPlaying,
    at: Date.now(),
  });
}

export function sendLocalTvBye(clientId: string): void {
  postTvChannelMessage({
    kind: 'bye',
    clientId,
  });
}

export function subscribeLocalTvStatus(
  onChange: (status: {
    activeCount: number;
    isPlaying: boolean;
    currentSlide: TvCurrentSlideInfo | null;
  }) => void
): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => {};
  const screens = new Map<
    string,
    { at: number; currentSlide: TvCurrentSlideInfo | null; isPlaying: boolean }
  >();

  const emit = () => {
    const now = Date.now();
    let latest: { at: number; currentSlide: TvCurrentSlideInfo | null; isPlaying: boolean } | null =
      null;
    for (const [id, info] of screens.entries()) {
      if (now - info.at > TV_TIMEOUT_MS) {
        screens.delete(id);
      } else if (!latest || info.at > latest.at) {
        latest = info;
      }
    }
    onChange({
      activeCount: screens.size,
      isPlaying: latest ? latest.isPlaying : true,
      currentSlide: latest ? latest.currentSlide : null,
    });
  };

  let channel: BroadcastChannel | null = null;
  try {
    channel = new BroadcastChannel(TV_CHANNEL_NAME);
    channel.onmessage = (event) => {
      const data = event.data as Record<string, unknown> | undefined;
      if (!data) return;
      if (data.kind === 'heartbeat' && typeof data.clientId === 'string') {
        screens.set(data.clientId, {
          at: Date.now(),
          currentSlide: (data.currentSlide as TvCurrentSlideInfo | null) ?? null,
          isPlaying: typeof data.isPlaying === 'boolean' ? data.isPlaying : true,
        });
        emit();
      } else if (data.kind === 'bye' && typeof data.clientId === 'string') {
        screens.delete(data.clientId);
        emit();
      }
    };
  } catch {
    return () => {};
  }

  const pruneTimer = window.setInterval(emit, 1500);
  return () => {
    window.clearInterval(pruneTimer);
    channel?.close();
  };
}

export function subscribeLocalTvCommands(
  onCommand: (command: TvChannelCommand) => void
): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => {};
  let channel: BroadcastChannel | null = null;
  try {
    channel = new BroadcastChannel(TV_CHANNEL_NAME);
    channel.onmessage = (event) => {
      const data = event.data as { kind?: string; command?: TvChannelCommand } | undefined;
      if (data?.kind === 'command' && data.command?.type) {
        onCommand(data.command);
      }
    };
  } catch {
    return () => {};
  }
  return () => {
    channel?.close();
  };
}
