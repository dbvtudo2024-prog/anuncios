import { AppState } from '../types';
import { isJsonResponse } from './tvChannel';

export const DEFAULT_APP_STATE: AppState = {
  settings: {
    churchName: 'Mural da Igreja',
    tvSubtitle: 'Agenda da Semana',
    slideDurationSec: 10,
    welcomeSlideDurationSec: 20,
    tvLayout: 'editorial',
    showWelcomeSlide: true,
    showTvFooter: true,
    showWeeklyServicesOnTv: true,
    welcomeMessage:
      'Sejam todos bem-vindos. Acompanhe a programação dos nossos departamentos para esta semana.',
    activeWeekLabel: 'Semana atual',
    weeklyServices: [],
  },
  departments: [
    {
      id: 'dept-geral',
      name: 'Geral',
      leaderName: 'Administração',
      color: '#1E3A5F',
      description: 'Avisos gerais da igreja.',
    },
  ],
  announcements: [],
};

const DB_NAME = 'mural_da_igreja_db';
const DB_VERSION = 1;
const STORE_NAME = 'app_state';
const STATE_KEY = 'current_state';
const FALLBACK_KEY = 'mural_da_igreja_state_v1';
const CHANNEL_NAME = 'mural_da_igreja_sync';

let lastKnownServerVersion = 0;
let serverApiAvailable: boolean | null = null;
let adminAuthToken: string | null = null;
let inFlightSaves = 0;
let saveQueue: Promise<boolean> = Promise.resolve(true);

export function setAdminAuthToken(token: string | null): void {
  adminAuthToken = token;
}

export function getAdminAuthHeaders(): Record<string, string> {
  return adminAuthToken ? { Authorization: `Bearer ${adminAuthToken}` } : {};
}

export function isServerApiAvailable(): boolean {
  return serverApiAvailable !== false;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponível'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Erro ao abrir banco interno'));
  });
}

function isValidState(value: unknown): value is AppState {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<AppState>;
  return (
    Array.isArray(candidate.announcements) &&
    Array.isArray(candidate.departments) &&
    typeof candidate.settings === 'object' &&
    candidate.settings !== null
  );
}

async function readLocalCache(): Promise<AppState | null> {
  try {
    const db = await openDatabase();
    const state = await new Promise<AppState | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(STATE_KEY);
      req.onsuccess = () => resolve(isValidState(req.result) ? req.result : null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (state) return state;
  } catch {
    // Tenta fallback em localStorage
  }

  try {
    const raw = localStorage.getItem(FALLBACK_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (isValidState(parsed)) return parsed;
    }
  } catch {
    // Ignora erro
  }
  return null;
}

async function writeLocalCache(state: AppState): Promise<boolean> {
  let savedInIndexedDb = false;

  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
      tx.objectStore(STORE_NAME).put(state, STATE_KEY);
    });
    db.close();
    savedInIndexedDb = true;
  } catch {
    savedInIndexedDb = false;
  }

  if (!savedInIndexedDb) {
    try {
      localStorage.setItem(FALLBACK_KEY, JSON.stringify(state));
      return true;
    } catch {
      return false;
    }
  }

  try {
    localStorage.setItem(`${FALLBACK_KEY}_ping`, String(Date.now()));
  } catch {
    // Opcional
  }
  return true;
}

export async function loadAppState(): Promise<AppState> {
  // 1. Tenta carregar do banco interno do servidor (/api/state), se disponível
  if (serverApiAvailable !== false) {
    try {
      const response = await fetch('/api/state', { cache: 'no-store' });
      if (response.ok && isJsonResponse(response)) {
        serverApiAvailable = true;
        const payload = (await response.json()) as {
          initialized: boolean;
          version: number;
          state: unknown;
        };
        if (payload.initialized && isValidState(payload.state)) {
          lastKnownServerVersion = payload.version;
          void writeLocalCache(payload.state);
          return payload.state;
        }
        // Servidor ainda vazio: se houver dados locais, migra para o banco interno
        const localExisting = await readLocalCache();
        const initial = localExisting ?? DEFAULT_APP_STATE;
        const initRes = await fetch('/api/state/init', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ state: initial }),
        });
        if (initRes.ok && isJsonResponse(initRes)) {
          const initPayload = (await initRes.json()) as {
            version: number;
            state: unknown;
          };
          lastKnownServerVersion = initPayload.version;
          const finalState = isValidState(initPayload.state) ? initPayload.state : initial;
          void writeLocalCache(finalState);
          return finalState;
        }
      } else {
        // Hospedagem estática (ex.: Vercel sem servidor Node)
        serverApiAvailable = false;
      }
    } catch {
      serverApiAvailable = false;
    }
  }

  // 2. Fallback local (IndexedDB / localStorage)
  const local = await readLocalCache();
  if (local) return local;

  await writeLocalCache(DEFAULT_APP_STATE);
  return DEFAULT_APP_STATE;
}

async function performSaveAppState(state: AppState, broadcast: boolean): Promise<boolean> {
  let savedOnServer = false;

  if (serverApiAvailable !== false) {
    try {
      const response = await fetch('/api/state', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...getAdminAuthHeaders(),
        },
        body: JSON.stringify({ state }),
      });
      if (response.ok && isJsonResponse(response)) {
        serverApiAvailable = true;
        const payload = (await response.json()) as { version?: number };
        if (typeof payload.version === 'number') {
          lastKnownServerVersion = Math.max(lastKnownServerVersion, payload.version);
        }
        savedOnServer = true;
      } else if (!isJsonResponse(response)) {
        serverApiAvailable = false;
      }
    } catch {
      savedOnServer = false;
    }
  }

  const savedLocally = await writeLocalCache(state);

  if (broadcast && typeof BroadcastChannel !== 'undefined') {
    try {
      const channel = new BroadcastChannel(CHANNEL_NAME);
      channel.postMessage({ type: 'state-updated', at: Date.now() });
      channel.close();
    } catch {
      // Opcional
    }
  }

  return savedOnServer || savedLocally;
}

export function saveAppState(state: AppState, broadcast = true): Promise<boolean> {
  inFlightSaves += 1;
  const run = saveQueue
    .catch(() => true)
    .then(() => performSaveAppState(state, broadcast))
    .finally(() => {
      inFlightSaves = Math.max(0, inFlightSaves - 1);
    });
  saveQueue = run;
  return run;
}

export function subscribeToExternalUpdates(onUpdate: () => void): () => void {
  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.onmessage = (event) => {
        if (event.data?.type === 'state-updated' && inFlightSaves === 0) {
          onUpdate();
        }
      };
    } catch {
      channel = null;
    }
  }

  const checkServerVersion = async () => {
    if (stopped) return;
    if (inFlightSaves > 0) return;
    if (serverApiAvailable === false) return;
    try {
      const res = await fetch('/api/state/version', { cache: 'no-store' });
      if (stopped || inFlightSaves > 0) return;
      if (!res.ok || !isJsonResponse(res)) {
        serverApiAvailable = false;
        return;
      }
      serverApiAvailable = true;
      const data = (await res.json()) as { version?: number; initialized?: boolean };
      if (
        data.initialized &&
        typeof data.version === 'number' &&
        data.version > lastKnownServerVersion
      ) {
        lastKnownServerVersion = data.version;
        onUpdate();
      }
    } catch {
      // Ignora erro de rede temporário
    }
  };

  const onStorage = (event: StorageEvent) => {
    if (event.key === `${FALLBACK_KEY}_ping` || event.key === FALLBACK_KEY) {
      if (serverApiAvailable === false) {
        onUpdate();
      } else {
        void checkServerVersion();
      }
    }
  };
  const onFocus = () => {
    void checkServerVersion();
  };
  const onVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      void checkServerVersion();
    }
  };

  window.addEventListener('storage', onStorage);
  window.addEventListener('focus', onFocus);
  document.addEventListener('visibilitychange', onVisibilityChange);

  let stopped = false;
  const pollTimer = window.setInterval(() => {
    void checkServerVersion();
  }, 2500);

  return () => {
    stopped = true;
    window.clearInterval(pollTimer);
    channel?.close();
    window.removeEventListener('storage', onStorage);
    window.removeEventListener('focus', onFocus);
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };
}

export function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const isImage =
      file.type.startsWith('image/') ||
      /\.(jpe?g|png|webp|gif|bmp)$/i.test(file.name);
    if (!isImage) {
      reject(new Error('Selecione um arquivo de imagem válido (JPG, PNG ou WebP).'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo selecionado.'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('Arquivo de imagem vazio.'));
        return;
      }
      const img = new Image();
      img.onerror = () => {
        // Fallback: mantém o dataURL original caso o navegador não decodifique no canvas
        resolve(src);
      };
      img.onload = () => {
        const MAX_WIDTH = 1920;
        const MAX_HEIGHT = 1080;
        let { width, height } = img;

        if (!width || !height) {
          resolve(src);
          return;
        }

        if (width > MAX_WIDTH || height > MAX_HEIGHT) {
          const ratio = Math.min(MAX_WIDTH / width, MAX_HEIGHT / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.fillStyle = '#0D131C';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        try {
          const outputType = file.type === 'image/png' && file.size < 2_500_000 ? 'image/png' : 'image/jpeg';
          const compressed = canvas.toDataURL(outputType, 0.88);
          resolve(compressed);
        } catch {
          resolve(src);
        }
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

export function generateId(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function formatEventDate(dateStr: string): string {
  if (!dateStr) return 'Data a confirmar';
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return new Intl.DateTimeFormat('pt-BR', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  })
    .format(date)
    .replace(/\./g, '');
}

export function formatEventDateLong(dateStr: string): string {
  if (!dateStr) return 'Data a confirmar';
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date);
}

export function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatTimeDisplay(timeStr: string): string {
  if (!timeStr) return '';
  return timeStr.replace(':', 'h');
}

export function exportBackupJson(state: AppState): void {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const today = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `mural-da-igreja-backup-${today}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function parseBackupJson(text: string): AppState {
  const parsed = JSON.parse(text);
  if (!isValidState(parsed)) {
    throw new Error('O arquivo selecionado não é um backup válido do Mural da Igreja.');
  }
  return parsed;
}
