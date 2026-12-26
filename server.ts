import crypto from 'crypto';
import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, 'data');
const DATA_FILE = path.resolve(DATA_DIR, 'mural.json');
const AUTH_FILE = path.resolve(DATA_DIR, 'admin-auth.json');
const PORT = Number(process.env.PORT) || 3000;
const TV_TIMEOUT_MS = 8000;
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 horas
const LOGIN_WINDOW_MS = 5 * 60 * 1000; // 5 minutos
const MAX_LOGIN_ATTEMPTS = 12;

interface TvCommand {
  id: number;
  type: 'prev' | 'next' | 'set_playing' | 'fullscreen' | 'exit' | 'refresh';
  value?: boolean;
}

interface TvSlideInfo {
  index: number;
  total: number;
  title: string;
  kind: 'welcome' | 'announcement';
}

interface StoredAuthRecord {
  salt: string;
  hash: string;
  updatedAt: string;
}

interface StoredAnnouncement {
  id?: string;
  status?: string;
  includeInTv?: boolean;
  tvOrder?: number;
  [key: string]: unknown;
}

interface StoredStateShape {
  announcements: StoredAnnouncement[];
  departments: unknown[];
  settings: Record<string, unknown>;
}

interface StoredPayload {
  version: number;
  updatedAt: string;
  state: StoredStateShape;
}

// Sessões e rate limiting em memória (nunca expostos ao cliente)
const adminSessions = new Map<string, number>();
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

// Registro leve em memória das telas da TV abertas e controle remoto
const activeTvScreens = new Map<string, number>();
let tvReloadToken = 0;
let tvCommandId = 0;
let lastTvCommand: TvCommand | null = null;
let tvIsPlaying = true;
let tvCurrentSlide: TvSlideInfo | null = null;

function pruneTvScreens(): number {
  const now = Date.now();
  for (const [id, lastSeen] of activeTvScreens.entries()) {
    if (now - lastSeen > TV_TIMEOUT_MS) {
      activeTvScreens.delete(id);
    }
  }
  if (activeTvScreens.size === 0) {
    tvCurrentSlide = null;
  }
  return activeTvScreens.size;
}

function pruneSessions(): void {
  const now = Date.now();
  for (const [token, expiresAt] of adminSessions.entries()) {
    if (now >= expiresAt) {
      adminSessions.delete(token);
    }
  }
}

function getEnvAdminPassword(): string {
  return (process.env.ADMIN_PASSWORD ?? '').trim();
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readAuthRecord(): StoredAuthRecord | null {
  try {
    if (!fs.existsSync(AUTH_FILE)) return null;
    const raw = fs.readFileSync(AUTH_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<StoredAuthRecord>;
    if (typeof parsed?.salt === 'string' && typeof parsed?.hash === 'string') {
      return {
        salt: parsed.salt,
        hash: parsed.hash,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
      };
    }
    return null;
  } catch {
    return null;
  }
}

function writeAuthRecord(password: string): void {
  ensureDataDir();
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  const record: StoredAuthRecord = {
    salt,
    hash,
    updatedAt: new Date().toISOString(),
  };
  const tmpFile = `${AUTH_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(record), 'utf-8');
  fs.renameSync(tmpFile, AUTH_FILE);
}

function verifyPasswordAgainstRecord(password: string, record: StoredAuthRecord): boolean {
  try {
    const derived = crypto.scryptSync(password, record.salt, 64);
    const stored = Buffer.from(record.hash, 'hex');
    if (derived.length !== stored.length) return false;
    return crypto.timingSafeEqual(derived, stored);
  } catch {
    return false;
  }
}

function verifyPasswordConstantTime(input: string, expected: string): boolean {
  const inputHash = crypto.createHash('sha256').update(input, 'utf-8').digest();
  const expectedHash = crypto.createHash('sha256').update(expected, 'utf-8').digest();
  return crypto.timingSafeEqual(inputHash, expectedHash);
}

function verifyAdminPassword(password: string): boolean {
  const envPass = getEnvAdminPassword();
  if (envPass.length > 0) {
    return verifyPasswordConstantTime(password, envPass);
  }
  const record = readAuthRecord();
  if (!record) return false;
  return verifyPasswordAgainstRecord(password, record);
}

function issueSessionToken(): string {
  pruneSessions();
  const token = crypto.randomBytes(32).toString('base64url');
  adminSessions.set(token, Date.now() + SESSION_TTL_MS);
  return token;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

function isAdminAuthenticated(req: Request): boolean {
  pruneSessions();
  const token = extractBearerToken(req);
  if (!token) return false;
  const expiresAt = adminSessions.get(token);
  if (!expiresAt) return false;
  if (Date.now() >= expiresAt) {
    adminSessions.delete(token);
    return false;
  }
  return true;
}

function requireAdmin(req: Request, res: Response): boolean {
  if (!isAdminAuthenticated(req)) {
    res.status(401).json({ error: 'Acesso restrito ao administrador.' });
    return false;
  }
  return true;
}

function checkLoginRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now >= entry.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
    return true;
  }
  if (entry.count >= MAX_LOGIN_ATTEMPTS) {
    return false;
  }
  entry.count += 1;
  return true;
}

function clearLoginRateLimit(ip: string): void {
  loginAttempts.delete(ip);
}

function isValidStateObject(value: unknown): value is StoredStateShape {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    Array.isArray(candidate.announcements) &&
    Array.isArray(candidate.departments) &&
    typeof candidate.settings === 'object' &&
    candidate.settings !== null
  );
}

function readStored(): StoredPayload | null {
  try {
    if (!fs.existsSync(DATA_FILE)) return null;
    const raw = fs.readFileSync(DATA_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as StoredPayload;
    if (!parsed || !isValidStateObject(parsed.state)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeStored(state: StoredStateShape): StoredPayload {
  ensureDataDir();
  const prev = readStored();
  const next: StoredPayload = {
    version: (prev?.version ?? 0) + 1,
    updatedAt: new Date().toISOString(),
    state,
  };
  const tmpFile = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(next), 'utf-8');
  fs.renameSync(tmpFile, DATA_FILE);
  return next;
}

function mergeLeaderSubmission(
  existing: StoredStateShape,
  incoming: StoredStateShape
): StoredStateShape {
  const existingMap = new Map<string, StoredAnnouncement>();
  for (const item of existing.announcements) {
    if (item && typeof item.id === 'string') {
      existingMap.set(item.id, item);
    }
  }

  const nextAnnouncements = existing.announcements.slice();

  for (const item of incoming.announcements) {
    if (!item || typeof item.id !== 'string') continue;
    const prev = existingMap.get(item.id);
    if (!prev) {
      // Líder criando novo anúncio: sempre entra aguardando avaliação
      nextAnnouncements.unshift({
        ...item,
        status: 'pending',
        adminFeedback: undefined,
      });
    } else if (prev.status === 'pending' || prev.status === 'revision') {
      // Líder editando ou reenviando anúncio ainda não aprovado
      nextAnnouncements.splice(
        nextAnnouncements.findIndex((a) => a.id === item.id),
        1,
        {
          ...item,
          status: 'pending',
          adminFeedback: prev.status === 'revision' ? undefined : prev.adminFeedback,
          tvOrder: prev.tvOrder,
        }
      );
    }
  }

  return {
    announcements: nextAnnouncements,
    departments: existing.departments,
    settings: existing.settings,
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '25mb' }));

  // Estado da autenticação administrativa
  app.get('/api/auth/status', (req, res) => {
    const envPass = getEnvAdminPassword();
    const usingEnvPassword = envPass.length > 0;
    const configured = usingEnvPassword || Boolean(readAuthRecord());
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      configured,
      usingEnvPassword,
      authenticated: isAdminAuthenticated(req),
    });
  });

  // Configuração inicial da senha (primeiro acesso, bloqueada após configurada)
  app.post('/api/auth/setup', (req, res) => {
    if (getEnvAdminPassword().length > 0 || readAuthRecord()) {
      res.status(409).json({
        error: 'A senha do administrador já foi configurada.',
      });
      return;
    }
    const body = req.body as { password?: unknown };
    const password = typeof body?.password === 'string' ? body.password : '';
    if (password.trim().length < 6) {
      res.status(400).json({
        error: 'Escolha uma senha com pelo menos 6 caracteres.',
      });
      return;
    }
    if (password.length > 128) {
      res.status(400).json({ error: 'Senha muito longa.' });
      return;
    }
    try {
      writeAuthRecord(password);
      const token = issueSessionToken();
      res.json({ ok: true, token });
    } catch (err) {
      console.error('Erro ao salvar credencial do administrador:', err);
      res.status(500).json({ error: 'Não foi possível salvar a senha do administrador.' });
    }
  });

  // Login do administrador
  app.post('/api/auth/login', (req, res) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkLoginRateLimit(ip)) {
      res.status(429).json({
        error: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.',
      });
      return;
    }
    const envPass = getEnvAdminPassword();
    const configured = envPass.length > 0 || Boolean(readAuthRecord());
    if (!configured) {
      res.status(400).json({
        error: 'Configure a senha do administrador no primeiro acesso.',
      });
      return;
    }
    const body = req.body as { password?: unknown };
    const password = typeof body?.password === 'string' ? body.password : '';
    if (!password || !verifyAdminPassword(password)) {
      res.status(401).json({ error: 'Senha incorreta.' });
      return;
    }
    clearLoginRateLimit(ip);
    const token = issueSessionToken();
    res.json({ ok: true, token });
  });

  // Logout do administrador
  app.post('/api/auth/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) {
      adminSessions.delete(token);
    }
    res.json({ ok: true });
  });

  // Alteração de senha do administrador autenticado
  app.post('/api/auth/change-password', (req, res) => {
    if (!requireAdmin(req, res)) return;
    if (getEnvAdminPassword().length > 0) {
      res.status(400).json({
        error:
          'A senha é gerenciada pela variável ADMIN_PASSWORD do servidor. Altere-a nas configurações do ambiente.',
      });
      return;
    }
    const body = req.body as { currentPassword?: unknown; newPassword?: unknown };
    const currentPassword =
      typeof body?.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword =
      typeof body?.newPassword === 'string' ? body.newPassword : '';

    if (!verifyAdminPassword(currentPassword)) {
      res.status(401).json({ error: 'Senha atual incorreta.' });
      return;
    }
    if (newPassword.trim().length < 6) {
      res.status(400).json({
        error: 'A nova senha precisa ter pelo menos 6 caracteres.',
      });
      return;
    }
    if (newPassword.length > 128) {
      res.status(400).json({ error: 'Nova senha muito longa.' });
      return;
    }
    try {
      writeAuthRecord(newPassword);
      res.json({ ok: true });
    } catch (err) {
      console.error('Erro ao atualizar senha do administrador:', err);
      res.status(500).json({ error: 'Não foi possível atualizar a senha.' });
    }
  });

  // Endpoint leve para a TV detectar alterações sem baixar imagens de novo
  app.get('/api/state/version', (_req, res) => {
    const stored = readStored();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      version: stored?.version ?? 0,
      updatedAt: stored?.updatedAt ?? null,
      initialized: Boolean(stored),
    });
  });

  // Lê o estado completo do banco interno em arquivo
  app.get('/api/state', (_req, res) => {
    const stored = readStored();
    res.setHeader('Cache-Control', 'no-store');
    if (!stored) {
      res.json({ initialized: false, version: 0, state: null });
      return;
    }
    res.json({
      initialized: true,
      version: stored.version,
      updatedAt: stored.updatedAt,
      state: stored.state,
    });
  });

  // Salva o estado completo (Admin) ou apenas envios/ajustes pendentes (Líder)
  app.put('/api/state', (req, res) => {
    const body = req.body as { state?: unknown };
    if (!body || !isValidStateObject(body.state)) {
      res.status(400).json({ error: 'Dados inválidos para salvar no banco interno.' });
      return;
    }
    try {
      const existing = readStored();
      const isAdmin = isAdminAuthenticated(req);
      const stateToSave =
        !isAdmin && existing
          ? mergeLeaderSubmission(existing.state, body.state)
          : !isAdmin
          ? {
              ...body.state,
              announcements: body.state.announcements.map((item) => ({
                ...item,
                status: 'pending',
              })),
            }
          : body.state;

      const saved = writeStored(stateToSave);
      res.json({
        ok: true,
        version: saved.version,
        updatedAt: saved.updatedAt,
      });
    } catch (err) {
      console.error('Erro ao gravar banco interno:', err);
      res.status(500).json({ error: 'Não foi possível gravar o banco interno.' });
    }
  });

  // Inicializa o banco interno apenas se ainda não existir
  app.post('/api/state/init', (req, res) => {
    const existing = readStored();
    if (existing) {
      res.json({
        initialized: true,
        version: existing.version,
        updatedAt: existing.updatedAt,
        state: existing.state,
      });
      return;
    }
    const body = req.body as { state?: unknown };
    if (!body || !isValidStateObject(body.state)) {
      res.status(400).json({ error: 'Estado inicial inválido.' });
      return;
    }
    try {
      const saved = writeStored(body.state);
      res.json({
        initialized: true,
        version: saved.version,
        updatedAt: saved.updatedAt,
        state: saved.state,
      });
    } catch (err) {
      console.error('Erro ao inicializar banco interno:', err);
      res.status(500).json({ error: 'Não foi possível inicializar o banco interno.' });
    }
  });

  // Heartbeat enviado por cada aba da TV aberta
  app.post('/api/tv/heartbeat', (req, res) => {
    const body = req.body as {
      clientId?: unknown;
      currentSlide?: TvSlideInfo | null;
      isPlaying?: boolean;
    };
    const clientId =
      typeof body?.clientId === 'string' &&
      body.clientId.length > 0 &&
      body.clientId.length <= 100
        ? body.clientId
        : null;
    if (clientId) {
      activeTvScreens.set(clientId, Date.now());
    }
    if (body?.currentSlide && typeof body.currentSlide === 'object') {
      tvCurrentSlide = body.currentSlide;
    }
    const activeCount = pruneTvScreens();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      activeCount,
      hasActiveTv: activeCount > 0,
      reloadToken: tvReloadToken,
      command: lastTvCommand,
      isPlaying: tvIsPlaying,
    });
  });

  // Remove a tela da TV imediatamente ao fechar a aba
  app.post('/api/tv/bye', (req, res) => {
    const body = req.body as { clientId?: unknown };
    if (typeof body?.clientId === 'string') {
      activeTvScreens.delete(body.clientId);
    }
    const activeCount = pruneTvScreens();
    res.json({ ok: true, activeCount });
  });

  // Consulta usada pela central do Admin para saber se já existe TV aberta
  app.get('/api/tv/status', (req, res) => {
    if (!requireAdmin(req, res)) return;
    const activeCount = pruneTvScreens();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      activeCount,
      hasActiveTv: activeCount > 0,
      reloadToken: tvReloadToken,
      isPlaying: tvIsPlaying,
      currentSlide: tvCurrentSlide,
    });
  });

  // Controle remoto enviado pelo painel Admin autenticado para a(s) tela(s) da TV aberta(s)
  app.post('/api/tv/command', (req, res) => {
    if (!requireAdmin(req, res)) return;
    const body = req.body as { type?: TvCommand['type']; value?: boolean };
    const allowed: TvCommand['type'][] = [
      'prev',
      'next',
      'set_playing',
      'fullscreen',
      'exit',
      'refresh',
    ];
    if (!body?.type || !allowed.includes(body.type)) {
      res.status(400).json({ error: 'Comando inválido.' });
      return;
    }
    tvCommandId += 1;
    if (body.type === 'set_playing') {
      tvIsPlaying = Boolean(body.value);
    } else if (body.type === 'refresh') {
      tvReloadToken += 1;
      tvIsPlaying = true;
    }
    lastTvCommand = {
      id: tvCommandId,
      type: body.type,
      value: body.value,
    };
    if (body.type === 'exit') {
      activeTvScreens.clear();
      tvCurrentSlide = null;
    }
    const activeCount = pruneTvScreens();
    res.json({
      ok: true,
      activeCount,
      isPlaying: tvIsPlaying,
      command: lastTvCommand,
    });
  });

  // Admin autenticado solicita atualização imediata em todas as telas da TV abertas
  app.post('/api/tv/refresh', (req, res) => {
    if (!requireAdmin(req, res)) return;
    tvReloadToken += 1;
    tvCommandId += 1;
    tvIsPlaying = true;
    lastTvCommand = { id: tvCommandId, type: 'refresh' };
    const activeCount = pruneTvScreens();
    res.json({
      ok: true,
      activeCount,
      reloadToken: tvReloadToken,
      isPlaying: tvIsPlaying,
    });
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (isProd) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Mural da Igreja rodando em http://localhost:${PORT}`);
  });
}

void startServer();
