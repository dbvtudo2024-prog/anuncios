import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Copy,
  ExternalLink,
  Layers,
  Lock,
  LogOut,
  Menu,
  MonitorPlay,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Settings,
  X,
} from 'lucide-react';
import {
  Announcement,
  AnnouncementStatus,
  AppSettings,
  AppState,
  Department,
  QrCodeTarget,
  UserRole,
} from './types';
import {
  DEFAULT_APP_STATE,
  exportBackupJson,
  generateId,
  getAdminAuthHeaders,
  loadAppState,
  parseBackupJson,
  saveAppState,
  setAdminAuthToken,
  subscribeToExternalUpdates,
} from './utils/storage';
import {
  isJsonResponse,
  sendLocalTvCommand,
  subscribeLocalTvStatus,
} from './utils/tvChannel';
import { AnnouncementCard } from './components/AnnouncementCard';
import { AnnouncementRow } from './components/AnnouncementRow';
import { SubmissionModal } from './components/SubmissionModal';
import { ReviewModal } from './components/ReviewModal';
import { TvDisplayMode } from './components/TvDisplayMode';
import { DepartmentsView } from './components/DepartmentsView';
import { ConfirmDialog } from './components/ConfirmDialog';
import { SmartImage } from './components/SmartImage';
import { AdminLoginModal } from './components/AdminLoginModal';
import { QrCodesView } from './components/QrCodesView';
import { PublicMuralView } from './components/PublicMuralView';
import { PublicSubmitView } from './components/PublicSubmitView';
import {
  TvCurrentSlideInfo,
  TvRemoteControl,
} from './components/TvRemoteControl';

type NavView = 'announcements' | 'review' | 'tv_queue' | 'qr_codes' | 'departments';
type StatusFilter = 'all' | AnnouncementStatus;

export default function App() {
  const [state, setState] = useState<AppState | null>(null);
  const stateRef = useRef<AppState | null>(null);
  const [activeView, setActiveView] = useState<NavView>('announcements');
  const [userRole, setUserRole] = useState<UserRole>('leader');
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminLoginOpen, setAdminLoginOpen] = useState(false);
  const [adminUsingEnvPassword, setAdminUsingEnvPassword] = useState(false);
  const [isStaticHost, setIsStaticHost] = useState(false);
  const [urlMode] = useState<'app' | 'tv' | 'enviar' | 'mural'>(() => {
    const mode = new URLSearchParams(window.location.search).get('modo');
    if (mode === 'tv' || mode === 'enviar' || mode === 'mural') return mode;
    return 'app';
  });
  const [isTvMode, setIsTvMode] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('modo') === 'tv';
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeTvCount, setActiveTvCount] = useState(0);
  const [tvIsPlaying, setTvIsPlaying] = useState(true);
  const [tvCurrentSlide, setTvCurrentSlide] = useState<TvCurrentSlideInfo | null>(
    null
  );
  const [isRefreshingTv, setIsRefreshingTv] = useState(false);

  // Mantém URLs prontas para TV, Envio e Mural
  const tvUrl = useMemo(() => {
    const url = new URL(window.location.href);
    url.search = '';
    url.hash = '';
    url.searchParams.set('modo', 'tv');
    return url.toString();
  }, []);

  const submitUrl = useMemo(() => {
    const url = new URL(window.location.href);
    url.search = '';
    url.hash = '';
    url.searchParams.set('modo', 'enviar');
    return url.toString();
  }, []);

  const muralUrl = useMemo(() => {
    const url = new URL(window.location.href);
    url.search = '';
    url.hash = '';
    url.searchParams.set('modo', 'mural');
    return url.toString();
  }, []);

  // Se sair do modo Admin enquanto estiver em abas restritas, volta para Anúncios
  useEffect(() => {
    if (userRole !== 'admin' && (activeView === 'tv_queue' || activeView === 'qr_codes')) {
      setActiveView('announcements');
    }
  }, [userRole, activeView]);

  // Filtros
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');

  // Modais
  const [submissionOpen, setSubmissionOpen] = useState(false);
  const [editingAnnouncement, setEditingAnnouncement] =
    useState<Announcement | null>(null);
  const [reviewingAnnouncement, setReviewingAnnouncement] =
    useState<Announcement | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Announcement | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  // Notificação discreta (toast)
  const [toast, setToast] = useState<{
    message: string;
    tone: 'neutral' | 'error';
  } | null>(null);

  const showToast = useCallback(
    (message: string, tone: 'neutral' | 'error' = 'neutral') => {
      setToast({ message, tone });
    },
    []
  );

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Carrega dados do banco interno (IndexedDB)
  const refreshFromDb = useCallback(async () => {
    const loaded = await loadAppState();
    stateRef.current = loaded;
    setState(loaded);
  }, []);

  useEffect(() => {
    void refreshFromDb();
    return subscribeToExternalUpdates(() => {
      void refreshFromDb();
    });
  }, [refreshFromDb]);

  const handleAdminAuthenticated = (
    token: string | null,
    usingEnvPassword: boolean,
    staticMode: boolean
  ) => {
    setAdminAuthToken(token);
    setAdminToken(token);
    setAdminUsingEnvPassword(usingEnvPassword);
    setIsStaticHost(staticMode);
    setUserRole('admin');
    setAdminLoginOpen(false);
    setMobileMenuOpen(false);
    showToast(
      staticMode
        ? 'Modo local de gerenciamento ativado.'
        : 'Acesso de administrador liberado.'
    );
  };

  const handleAdminLogout = async () => {
    const currentToken = adminToken;
    if (currentToken) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${currentToken}` },
        });
      } catch {
        // Ignora erro de rede ao sair
      }
    }
    setAdminAuthToken(null);
    setAdminToken(null);
    setAdminUsingEnvPassword(false);
    setUserRole('leader');
    setActiveTvCount(0);
    setTvCurrentSlide(null);
    setMobileMenuOpen(false);
    showToast('Você saiu da área administrativa.');
  };

  // Detecta se há alguma aba/tela da TV aberta e acompanha o estado atual (apenas Admin)
  useEffect(() => {
    if (isTvMode || userRole !== 'admin') return;
    let active = true;
    let useServerStatus = !isStaticHost;

    const unsubscribeLocal = subscribeLocalTvStatus((status) => {
      if (!active) return;
      if (!useServerStatus || status.activeCount > 0) {
        setActiveTvCount(status.activeCount);
        setTvIsPlaying(status.isPlaying);
        setTvCurrentSlide(status.currentSlide);
      }
    });

    const checkTvStatus = async () => {
      if (!useServerStatus || !adminToken) return;
      try {
        const res = await fetch('/api/tv/status', {
          cache: 'no-store',
          headers: { ...getAdminAuthHeaders() },
        });
        if (!active) return;
        if (res.status === 401) {
          setAdminAuthToken(null);
          setAdminToken(null);
          setUserRole('leader');
          showToast('Sessão administrativa expirada. Entre novamente.', 'error');
          return;
        }
        if (!res.ok || !isJsonResponse(res)) {
          useServerStatus = false;
          return;
        }
        const data = (await res.json()) as {
          activeCount?: number;
          isPlaying?: boolean;
          currentSlide?: TvCurrentSlideInfo | null;
        };
        if (!active) return;
        if (typeof data.activeCount === 'number') {
          setActiveTvCount(data.activeCount);
        }
        if (typeof data.isPlaying === 'boolean') {
          setTvIsPlaying(data.isPlaying);
        }
        setTvCurrentSlide(data.currentSlide ?? null);
      } catch {
        // Ignora erro temporário
      }
    };

    void checkTvStatus();
    const timer = window.setInterval(() => {
      void checkTvStatus();
    }, 1500);

    return () => {
      active = false;
      unsubscribeLocal();
      window.clearInterval(timer);
    };
  }, [isTvMode, userRole, adminToken, isStaticHost, showToast]);

  const sendTvCommand = async (
    type: 'prev' | 'next' | 'set_playing' | 'fullscreen' | 'exit' | 'refresh',
    value?: boolean
  ) => {
    // Sempre envia pelo canal local para resposta instantânea em abas do mesmo navegador
    sendLocalTvCommand(type, value);
    if (type === 'set_playing') {
      setTvIsPlaying(Boolean(value));
    } else if (type === 'exit') {
      setActiveTvCount(0);
      setTvCurrentSlide(null);
      showToast('Sinal enviado para fechar a tela da TV.');
    } else if (type === 'fullscreen') {
      showToast('Solicitação de tela cheia enviada à TV.');
    }

    if (isStaticHost || !adminToken) return;
    try {
      const res = await fetch('/api/tv/command', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAdminAuthHeaders(),
        },
        body: JSON.stringify({ type, value }),
      });
      if (!res.ok || !isJsonResponse(res)) return;
      const data = (await res.json()) as {
        activeCount?: number;
        isPlaying?: boolean;
      };
      if (typeof data.activeCount === 'number') {
        setActiveTvCount(data.activeCount);
      }
      if (typeof data.isPlaying === 'boolean') {
        setTvIsPlaying(data.isPlaying);
      }
    } catch {
      // Comando local já foi enviado
    }
  };

  const handleRefreshTvScreens = async () => {
    setIsRefreshingTv(true);
    try {
      const current = stateRef.current;
      if (current) {
        await saveAppState(current, true);
      }
      sendLocalTvCommand('refresh');

      if (!isStaticHost && adminToken) {
        const res = await fetch('/api/tv/refresh', {
          method: 'POST',
          headers: { ...getAdminAuthHeaders() },
        });
        if (res.ok && isJsonResponse(res)) {
          const data = (await res.json()) as {
            activeCount?: number;
            isPlaying?: boolean;
          };
          if (typeof data.activeCount === 'number') {
            setActiveTvCount(data.activeCount);
          }
          if (typeof data.isPlaying === 'boolean') {
            setTvIsPlaying(data.isPlaying);
          }
          showToast(
            (data.activeCount ?? 0) > 1
              ? `Sinal de atualização enviado para ${data.activeCount} telas da TV.`
              : 'Tela da TV atualizada.'
          );
          return;
        }
      }
      showToast('Tela da TV atualizada.');
    } catch {
      showToast('Não foi possível enviar a atualização para a TV.', 'error');
    } finally {
      window.setTimeout(() => setIsRefreshingTv(false), 450);
    }
  };

  // Persiste no banco interno imediatamente a cada alteração
  const commitState = useCallback(
    async (updater: (prev: AppState) => AppState) => {
      const current = stateRef.current;
      if (!current) return;
      const nextState = updater(current);
      stateRef.current = nextState;
      setState(nextState);
      const ok = await saveAppState(nextState, true);
      if (!ok) {
        showToast(
          'Espaço do banco interno quase cheio. Remova imagens antigas ou exporte um backup.',
          'error'
        );
      }
    },
    [showToast]
  );

  const announcements = state?.announcements ?? [];
  const departments = state?.departments ?? [];
  const settings = state?.settings ?? DEFAULT_APP_STATE.settings;

  const stats = useMemo(() => {
    const approvedTv = announcements.filter(
      (a) => a.status === 'approved' && a.includeInTv
    ).length;
    const pending = announcements.filter((a) => a.status === 'pending').length;
    const revision = announcements.filter((a) => a.status === 'revision').length;
    return {
      total: announcements.length,
      approvedTv,
      pending,
      revision,
    };
  }, [announcements]);

  const tvQueue = useMemo(() => {
    return announcements
      .filter((a) => a.status === 'approved' && a.includeInTv)
      .slice()
      .sort(
        (a, b) => a.tvOrder - b.tvOrder || a.createdAt.localeCompare(b.createdAt)
      );
  }, [announcements]);

  const pausedApprovedCount = useMemo(
    () =>
      announcements.filter((a) => a.status === 'approved' && !a.includeInTv)
        .length,
    [announcements]
  );

  const handleEnableAllApprovedForTv = () => {
    const now = new Date().toISOString();
    void commitState((prev) => ({
      ...prev,
      announcements: prev.announcements.map((a) =>
        a.status === 'approved' && !a.includeInTv
          ? { ...a, includeInTv: true, updatedAt: now }
          : a
      ),
    }));
    showToast('Todos os anúncios aprovados foram incluídos na TV.');
  };

  const reviewQueue = useMemo(() => {
    const priority: Record<AnnouncementStatus, number> = {
      pending: 0,
      revision: 1,
      approved: 2,
      archived: 3,
    };
    return announcements
      .filter((a) =>
        userRole === 'admin'
          ? a.status === 'pending' || a.status === 'revision'
          : a.status === 'revision' || a.status === 'pending'
      )
      .slice()
      .sort(
        (a, b) =>
          priority[a.status] - priority[b.status] ||
          b.updatedAt.localeCompare(a.updatedAt)
      );
  }, [announcements, userRole]);

  const filteredAnnouncements = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return announcements
      .filter((a) => {
        if (statusFilter !== 'all' && a.status !== statusFilter) return false;
        if (departmentFilter !== 'all' && a.departmentId !== departmentFilter)
          return false;
        if (q) {
          const deptName =
            departments.find((d) => d.id === a.departmentId)?.name ?? '';
          const haystack =
            `${a.title} ${a.subtitle} ${a.description} ${a.location} ${a.submittedBy} ${deptName}`.toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      })
      .slice()
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [announcements, departments, searchQuery, statusFilter, departmentFilter]);

  // Ações
  const openCreateModal = () => {
    setEditingAnnouncement(null);
    setSubmissionOpen(true);
  };

  const openEditModal = (ann: Announcement) => {
    setEditingAnnouncement(ann);
    setSubmissionOpen(true);
  };

  const handleSaveAnnouncement = (saved: Announcement, isResubmit: boolean) => {
    const exists = announcements.some((a) => a.id === saved.id);
    void commitState((prev) => {
      if (exists) {
        return {
          ...prev,
          announcements: prev.announcements.map((a) =>
            a.id === saved.id ? saved : a
          ),
        };
      }
      const maxOrder = prev.announcements.reduce(
        (max, item) => Math.max(max, item.tvOrder),
        0
      );
      return {
        ...prev,
        announcements: [
          { ...saved, tvOrder: maxOrder + 1 },
          ...prev.announcements,
        ],
      };
    });
    setSubmissionOpen(false);
    setEditingAnnouncement(null);
    if (isResubmit) {
      showToast('Anúncio reenviado para nova avaliação.');
    } else if (exists) {
      showToast('Alterações salvas.');
    } else if (userRole === 'admin') {
      showToast(
        saved.includeInTv
          ? 'Anúncio publicado e incluído na rotação da TV.'
          : 'Anúncio publicado (pausado da rotação da TV).'
      );
    } else {
      showToast('Anúncio enviado para avaliação da administração.');
    }
  };

  const handleReviewDecision = (
    announcementId: string,
    status: AnnouncementStatus,
    feedback: string,
    qrOverlay?: { qrCodeTarget: QrCodeTarget; qrCodeLabel?: string }
  ) => {
    const now = new Date().toISOString();
    void commitState((prev) => ({
      ...prev,
      announcements: prev.announcements.map((a) => {
        if (a.id !== announcementId) return a;
        return {
          ...a,
          status,
          adminFeedback: status === 'revision' ? feedback : status === 'approved' ? undefined : feedback,
          includeInTv: status === 'approved' ? true : a.includeInTv,
          ...(qrOverlay
            ? {
                qrCodeTarget: qrOverlay.qrCodeTarget,
                qrCodeLabel: qrOverlay.qrCodeLabel,
              }
            : {}),
          updatedAt: now,
          history: [
            ...a.history,
            {
              id: generateId('hist'),
              at: now,
              author: 'Administração',
              action:
                status === 'approved'
                  ? 'approved'
                  : status === 'revision'
                  ? 'revision'
                  : 'archived',
              note: feedback || undefined,
            },
          ],
        };
      }),
    }));
    setReviewingAnnouncement(null);
    if (status === 'approved') {
      showToast('Anúncio aprovado e incluído na TV.');
    } else if (status === 'revision') {
      showToast('Pedido de ajuste enviado ao departamento.');
    } else {
      showToast('Anúncio arquivado.');
    }
  };

  const handleToggleTv = (ann: Announcement) => {
    void commitState((prev) => ({
      ...prev,
      announcements: prev.announcements.map((a) =>
        a.id === ann.id
          ? { ...a, includeInTv: !a.includeInTv, updatedAt: new Date().toISOString() }
          : a
      ),
    }));
    showToast(
      ann.includeInTv
        ? 'Anúncio pausado da rotação da TV.'
        : 'Anúncio recolocado na rotação da TV.'
    );
  };

  const handleMoveTvOrder = (ann: Announcement, direction: 'up' | 'down') => {
    const idx = tvQueue.findIndex((item) => item.id === ann.id);
    if (idx === -1) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= tvQueue.length) return;

    const reordered = tvQueue.slice();
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(swapIdx, 0, moved);

    const orderMap = new Map<string, number>();
    reordered.forEach((item, index) => orderMap.set(item.id, index + 1));

    void commitState((prev) => ({
      ...prev,
      announcements: prev.announcements.map((a) =>
        orderMap.has(a.id) ? { ...a, tvOrder: orderMap.get(a.id)! } : a
      ),
    }));
  };

  const confirmDeleteAnnouncement = () => {
    if (!pendingDelete) return;
    const targetId = pendingDelete.id;
    void commitState((prev) => ({
      ...prev,
      announcements: prev.announcements.filter((a) => a.id !== targetId),
    }));
    setPendingDelete(null);
    showToast('Anúncio excluído.');
  };

  const handleUpdateSettings = (partial: Partial<AppSettings>) => {
    void commitState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...partial },
    }));
  };

  const handleAddDepartment = (dept: Department) => {
    void commitState((prev) => ({
      ...prev,
      departments: [...prev.departments, dept],
    }));
    showToast(`Departamento "${dept.name}" cadastrado.`);
  };

  const handleDeleteDepartment = (deptId: string) => {
    void commitState((prev) => ({
      ...prev,
      departments: prev.departments.filter((d) => d.id !== deptId),
    }));
    showToast('Departamento removido.');
  };

  const handleImportBackup = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseBackupJson(text);
      stateRef.current = parsed;
      setState(parsed);
      await saveAppState(parsed, true);
      showToast('Backup restaurado no banco interno.');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Não foi possível importar o arquivo.',
        'error'
      );
    }
  };

  const handleResetDemo = () => {
    stateRef.current = DEFAULT_APP_STATE;
    setState(DEFAULT_APP_STATE);
    void saveAppState(DEFAULT_APP_STATE, true);
    setConfirmResetOpen(false);
    showToast('Configurações restauradas para o padrão inicial.');
  };

  const exitTvMode = () => {
    // Fecha a aba da TV se o navegador permitir; caso contrário, retorna à central
    window.close();
    setIsTvMode(false);
    const url = new URL(window.location.href);
    url.searchParams.delete('modo');
    window.history.replaceState({}, '', url.toString());
  };

  const copyTvLink = async () => {
    const url = new URL(window.location.href);
    url.searchParams.set('modo', 'tv');
    try {
      await navigator.clipboard.writeText(url.toString());
      showToast('Link direto da TV copiado.');
    } catch {
      showToast('Não foi possível copiar automaticamente.', 'error');
    }
  };

  // Tela de carregamento inicial
  if (!state) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F7F5] px-6">
        <div className="space-y-2 text-center">
          <p className="font-display text-2xl font-semibold text-[#17191C]">
            Mural da Igreja
          </p>
          <p className="text-sm text-[#5A5F66]">Carregando banco interno...</p>
        </div>
      </div>
    );
  }

  // Modo TV em tela cheia
  if (isTvMode) {
    return (
      <TvDisplayMode
        announcements={tvQueue}
        departments={departments}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        onForceRefresh={() => void refreshFromDb()}
        onExit={exitTvMode}
      />
    );
  }

  // Modo público: apenas anúncios aprovados (acessado via QR Code)
  if (urlMode === 'mural') {
    return (
      <PublicMuralView
        announcements={announcements}
        departments={departments}
        settings={settings}
        submitUrl={submitUrl}
      />
    );
  }

  // Modo público: envio rápido de anúncios pelo celular (acessado via QR Code)
  if (urlMode === 'enviar') {
    return (
      <PublicSubmitView
        departments={departments}
        settings={settings}
        muralUrl={muralUrl}
        onSubmit={async (newAnnouncement) => {
          await commitState((prev) => {
            const maxOrder = prev.announcements.reduce(
              (max, item) => Math.max(max, item.tvOrder),
              0
            );
            return {
              ...prev,
              announcements: [
                { ...newAnnouncement, tvOrder: maxOrder + 1 },
                ...prev.announcements,
              ],
            };
          });
        }}
      />
    );
  }

  const navItems: {
    id: NavView;
    label: string;
    icon: typeof Layers;
    count?: number;
  }[] = [
    {
      id: 'announcements',
      label: 'Anúncios da semana',
      icon: Layers,
    },
    {
      id: 'review',
      label: userRole === 'admin' ? 'Fila de avaliação' : 'Aguardando ajuste',
      icon: ClipboardCheck,
      count: userRole === 'admin' ? stats.pending : stats.revision,
    },
    ...(userRole === 'admin'
      ? [
          {
            id: 'tv_queue' as NavView,
            label: 'Fila da TV',
            icon: MonitorPlay,
            count: stats.approvedTv,
          },
          {
            id: 'qr_codes' as NavView,
            label: 'QR Codes',
            icon: QrCode,
          },
        ]
      : []),
    {
      id: 'departments',
      label: 'Departamentos',
      icon: Settings,
    },
  ];

  const pageTitle =
    activeView === 'announcements'
      ? 'Anúncios da semana'
      : activeView === 'review'
      ? userRole === 'admin'
        ? 'Fila de avaliação'
        : 'Retorno da administração'
      : activeView === 'tv_queue'
      ? 'Programação da TV'
      : activeView === 'qr_codes'
      ? 'QR Codes'
      : userRole === 'admin'
      ? 'Departamentos e TV'
      : 'Departamentos';

  const statusTabs: { id: StatusFilter; label: string }[] = [
    { id: 'all', label: 'Todos' },
    { id: 'approved', label: 'Aprovados' },
    { id: 'pending', label: 'Aguardando' },
    { id: 'revision', label: 'Ajustes' },
    { id: 'archived', label: 'Arquivados' },
  ];

  return (
    <div className="flex min-h-screen bg-[#F7F7F5] text-[#17191C]">
      {/* Fundo do drawer mobile */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 lg:hidden print:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Barra lateral */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[260px] max-w-[82vw] flex-col border-r border-[#E4E2DC] bg-white transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:w-[252px] lg:translate-x-0 print:hidden ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-[#E4E2DC] px-6">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveView('announcements');
              setMobileMenuOpen(false);
            }}
            className="font-display text-lg font-semibold tracking-tight text-[#17191C] whitespace-nowrap shrink-0"
          >
            Mural da Igreja
          </a>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5A5F66] hover:bg-[#F0EFEA] lg:hidden"
            aria-label="Fechar menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4 sm:py-5" aria-label="Navegação principal">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveView(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#F0EFEA] text-[#17191C]'
                    : 'text-[#5A5F66] hover:bg-[#F7F7F5] hover:text-[#17191C]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? 'text-[#1E3A5F]' : 'text-[#5A5F66]'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.count === 'number' && item.count > 0 && (
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      item.id === 'review' && item.count > 0
                        ? userRole === 'admin'
                          ? 'font-semibold text-[#9A5B06]'
                          : 'font-semibold text-[#A3262A]'
                        : 'text-[#5A5F66]'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Botão de TV (apenas Admin) e alternância de perfil */}
        <div className="space-y-4 border-t border-[#E4E2DC] p-4">
          {userRole === 'admin' && (
            <div className="space-y-1.5">
              {activeTvCount > 0 ? (
                <button
                  type="button"
                  onClick={() => void handleRefreshTvScreens()}
                  disabled={isRefreshingTv}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#15613D] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#104C2F] disabled:opacity-75 whitespace-nowrap shrink-0"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${isRefreshingTv ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>Atualizar Modo TV</span>
                </button>
              ) : (
                <a
                  href={tvUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0D131C] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#1B2534] whitespace-nowrap shrink-0"
                >
                  <MonitorPlay className="h-4 w-4" aria-hidden="true" />
                  <span>Abrir Modo TV</span>
                  <ExternalLink className="h-3.5 w-3.5 text-white/65" aria-hidden="true" />
                </a>
              )}
              {activeTvCount > 0 && (
                <p className="text-center text-[11px] text-[#5A5F66] tabular-nums">
                  {activeTvCount}{' '}
                  {activeTvCount === 1
                    ? 'tela da TV aberta'
                    : 'telas da TV abertas'}
                </p>
              )}
            </div>
          )}

          <div>
            {userRole === 'admin' ? (
              <div className="space-y-2">
                <p className="text-center text-[11px] font-medium text-[#15613D]">
                  Admin conectado
                </p>
                <button
                  type="button"
                  onClick={() => void handleAdminLogout()}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#D7D5CE] bg-white px-3 py-2 text-xs font-medium text-[#17191C] transition-colors hover:bg-[#F7F7F5]"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sair do modo Admin</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setAdminLoginOpen(true);
                }}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#D7D5CE] bg-[#FAF9F6] px-3 py-2.5 text-xs font-medium text-[#17191C] transition-colors hover:bg-[#F0EFEA]"
              >
                <Lock className="h-3.5 w-3.5 text-[#1E3A5F]" aria-hidden="true" />
                <span>Entrar como Admin</span>
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Conteúdo principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar Contract (3 zonas) */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-2 border-b border-[#E4E2DC] bg-[#F7F7F5]/95 px-3.5 backdrop-blur-sm sm:h-16 sm:gap-6 sm:px-8 print:hidden">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#5A5F66] hover:bg-[#ECEAE4] lg:hidden"
              aria-label="Abrir menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="truncate font-display text-base font-semibold leading-tight text-[#17191C] sm:text-xl">
              {pageTitle}
            </h1>
          </div>

          <p className="hidden text-xs text-[#5A5F66] md:block whitespace-nowrap shrink-0 tabular-nums">
            {settings.activeWeekLabel}
          </p>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1E3A5F] px-3 text-sm font-medium text-white transition-colors hover:bg-[#162B47] whitespace-nowrap shrink-0 sm:px-4"
            aria-label="Novo anúncio"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">Novo</span>
            <span className="hidden sm:inline">Novo anúncio</span>
          </button>
        </header>

        <main
          className={`mx-auto w-full max-w-6xl flex-1 px-4 py-5 sm:px-8 sm:py-8 ${
            userRole === 'admin' && activeTvCount > 0 ? 'pb-40 sm:pb-28' : 'pb-8'
          }`}
        >
          {/* Resumo editorial compacto */}
          {activeView !== 'departments' && activeView !== 'qr_codes' && (
            <section
              aria-label="Resumo da semana"
              className="mb-5 grid grid-cols-2 gap-x-4 gap-y-3 border-b border-[#E4E2DC] pb-4 sm:grid-cols-4 sm:gap-x-6"
            >
              <div>
                <p className="text-[11px] leading-tight text-[#5A5F66] sm:text-xs">Total enviado</p>
                <p className="mt-0.5 font-display text-xl font-semibold text-[#17191C] tabular-nums sm:text-2xl">
                  {stats.total}
                </p>
              </div>
              <div>
                <p className="text-[11px] leading-tight text-[#5A5F66] sm:text-xs">Na rotação da TV</p>
                <p className="mt-0.5 font-display text-xl font-semibold text-[#15613D] tabular-nums sm:text-2xl">
                  {stats.approvedTv}
                </p>
              </div>
              <div>
                <p className="text-[11px] leading-tight text-[#5A5F66] sm:text-xs">Aguardando avaliação</p>
                <p className="mt-0.5 font-display text-xl font-semibold text-[#9A5B06] tabular-nums sm:text-2xl">
                  {stats.pending}
                </p>
              </div>
              <div>
                <p className="text-[11px] leading-tight text-[#5A5F66] sm:text-xs">Ajustes solicitados</p>
                <p className="mt-0.5 font-display text-xl font-semibold text-[#A3262A] tabular-nums sm:text-2xl">
                  {stats.revision}
                </p>
              </div>
            </section>
          )}

          {/* VISÃO 1: Todos os anúncios */}
          {activeView === 'announcements' && (
            <div className="space-y-6">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div
                  className="flex items-center gap-1 overflow-x-auto rounded-lg bg-[#ECEAE4] p-1"
                  role="tablist"
                  aria-label="Filtrar por situação"
                >
                  {statusTabs.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={statusFilter === tab.id}
                      onClick={() => setStatusFilter(tab.id)}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        statusFilter === tab.id
                          ? 'bg-white text-[#17191C] shadow-xs'
                          : 'text-[#5A5F66] hover:text-[#17191C]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                  <div className="relative flex-1 sm:w-56">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5A5F66]"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Buscar anúncio..."
                      className="h-9 w-full rounded-lg border border-[#D7D5CE] bg-white pl-9 pr-3 text-sm text-[#17191C] placeholder:text-[#8B9097] hover:border-[#B9B6AE]"
                    />
                  </div>

                  <select
                    value={departmentFilter}
                    onChange={(e) => setDepartmentFilter(e.target.value)}
                    aria-label="Filtrar por departamento"
                    className="h-9 rounded-lg border border-[#D7D5CE] bg-white px-3 text-sm text-[#17191C] hover:border-[#B9B6AE]"
                  >
                    <option value="all">Todos os departamentos</option>
                    {departments.map((dept) => (
                      <option key={dept.id} value={dept.id}>
                        {dept.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {filteredAnnouncements.length === 0 ? (
                <div className="rounded-xl border border-[#E4E2DC] bg-white px-6 py-14 text-center">
                  <p className="font-display text-lg font-semibold text-[#17191C]">
                    Nenhum anúncio encontrado
                  </p>
                  <p className="mt-1.5 text-sm text-[#5A5F66]">
                    Ajuste os filtros ou envie um novo anúncio para a programação desta semana.
                  </p>
                  <button
                    type="button"
                    onClick={openCreateModal}
                    className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A5F] px-4 py-2 text-sm font-medium text-white hover:bg-[#162B47]"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Enviar anúncio</span>
                  </button>
                </div>
              ) : userRole === 'admin' ? (
                <div className="overflow-hidden rounded-xl border border-[#E4E2DC] bg-white divide-y divide-[#EFECE6]">
                  {filteredAnnouncements.map((ann) => (
                    <AnnouncementRow
                      key={ann.id}
                      announcement={ann}
                      department={departments.find((d) => d.id === ann.departmentId)}
                      onEdit={openEditModal}
                      onReview={setReviewingAnnouncement}
                      onToggleTv={handleToggleTv}
                      onDelete={setPendingDelete}
                    />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
                  {filteredAnnouncements.map((ann) => (
                    <AnnouncementCard
                      key={ann.id}
                      announcement={ann}
                      department={departments.find((d) => d.id === ann.departmentId)}
                      userRole={userRole}
                      onEdit={openEditModal}
                      onReview={setReviewingAnnouncement}
                      onToggleTv={handleToggleTv}
                      onDelete={setPendingDelete}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* VISÃO 2: Fila de avaliação / ajustes */}
          {activeView === 'review' && (
            <div className="space-y-6">
              <div className="max-w-2xl">
                <p className="text-sm leading-relaxed text-[#5A5F66]">
                  {userRole === 'admin'
                    ? 'Revise os anúncios enviados pelos departamentos. Você pode aprovar diretamente para a TV ou pedir ajustes especificando o que falta.'
                    : 'Acompanhe aqui os anúncios que ainda aguardam aprovação ou receberam pedido de ajuste da administração.'}
                </p>
              </div>

              {reviewQueue.length === 0 ? (
                <div className="rounded-xl border border-[#E4E2DC] bg-white px-6 py-14 text-center">
                  <CheckCircle2
                    className="mx-auto h-8 w-8 text-[#15613D]"
                    aria-hidden="true"
                  />
                  <p className="mt-3 font-display text-lg font-semibold text-[#17191C]">
                    Tudo em dia por aqui
                  </p>
                  <p className="mt-1 text-sm text-[#5A5F66]">
                    Não há anúncios pendentes de avaliação ou ajuste neste momento.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
                  {reviewQueue.map((ann) => (
                    <AnnouncementCard
                      key={ann.id}
                      announcement={ann}
                      department={departments.find((d) => d.id === ann.departmentId)}
                      userRole={userRole}
                      onEdit={openEditModal}
                      onReview={setReviewingAnnouncement}
                      onToggleTv={handleToggleTv}
                      onDelete={setPendingDelete}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* VISÃO 3: Fila da TV & Prévia (apenas Admin) */}
          {activeView === 'tv_queue' && userRole === 'admin' && (
            <div className="space-y-5">
              <section className="flex flex-col gap-4 rounded-xl border border-[#1E2633] bg-[#0D131C] px-4 py-3.5 text-white sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className="hidden h-14 w-24 shrink-0 overflow-hidden rounded-md bg-[#141D2B] sm:block">
                    {tvQueue[0] ? (
                      <SmartImage
                        src={tvQueue[0].imageDataUrl}
                        alt={tvQueue[0].imageAlt || tvQueue[0].title}
                        title={tvQueue[0].title}
                        accentColor={
                          departments.find((d) => d.id === tvQueue[0].departmentId)
                            ?.color
                        }
                        className="h-full w-full object-cover"
                      />
                    ) : null}
                  </div>
                  <div className="min-w-0 space-y-1.5 sm:space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <h2 className="font-display text-base font-semibold text-white">
                        Exibição para TV
                      </h2>
                      <span className="text-white/35" aria-hidden="true">·</span>
                      <span className="text-xs text-white/70 tabular-nums">
                        {settings.slideDurationSec}s por slide
                      </span>
                    </div>
                    {activeTvCount > 0 && (
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <span className="text-[#9FB8D6] tabular-nums">
                          {activeTvCount}{' '}
                          {activeTvCount === 1
                            ? 'tela aberta'
                            : 'telas abertas'}
                        </span>
                        <span className="text-white/35" aria-hidden="true">·</span>
                        <a
                          href={tvUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-white/80 underline underline-offset-2 hover:text-white"
                        >
                          Abrir outra tela
                        </a>
                      </div>
                    )}
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-white/70">
                      <input
                        type="checkbox"
                        checked={settings.showTvFooter === false}
                        onChange={(e) =>
                          handleUpdateSettings({ showTvFooter: !e.target.checked })
                        }
                        className="h-3.5 w-3.5 rounded border-white/30 accent-[#6FA1D9]"
                      />
                      <span>Ocultar barra inferior da TV</span>
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 shrink-0 sm:flex sm:flex-wrap sm:items-center">
                  {activeTvCount > 0 ? (
                    <button
                      type="button"
                      onClick={() => void handleRefreshTvScreens()}
                      disabled={isRefreshingTv}
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#15613D] px-3 text-xs font-medium text-white transition-colors hover:bg-[#104C2F] disabled:opacity-75 whitespace-nowrap shrink-0 sm:px-3.5"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 shrink-0 ${isRefreshingTv ? 'animate-spin' : ''}`}
                      />
                      <span className="sm:hidden">Atualizar TV</span>
                      <span className="hidden sm:inline">Atualizar Modo TV</span>
                    </button>
                  ) : (
                    <a
                      href={tvUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-white px-3 text-xs font-medium text-[#0D131C] transition-colors hover:bg-white/90 whitespace-nowrap shrink-0 sm:px-3.5"
                    >
                      <MonitorPlay className="h-3.5 w-3.5 shrink-0" />
                      <span>Abrir TV</span>
                      <ExternalLink className="h-3 w-3 text-[#5A5F66]" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => void copyTvLink()}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-white/20 px-3 text-xs font-medium text-white/90 transition-colors hover:bg-white/10 whitespace-nowrap shrink-0"
                  >
                    <Copy className="h-3.5 w-3.5 shrink-0" />
                    <span>Copiar link</span>
                  </button>
                </div>
              </section>

              <section className="space-y-3">
                <div className="flex flex-col gap-2 border-b border-[#E4E2DC] pb-2.5 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-[#17191C]">
                      Ordem de exibição
                    </h3>
                    <p className="text-xs text-[#5A5F66]">
                      Use as setas para definir a sequência que passará na TV.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end sm:gap-3">
                    {pausedApprovedCount > 0 && (
                      <button
                        type="button"
                        onClick={handleEnableAllApprovedForTv}
                        className="rounded-lg border border-[#D7D5CE] bg-white px-3 py-1.5 text-xs font-medium text-[#17191C] transition-colors hover:bg-[#F7F7F5] whitespace-nowrap shrink-0"
                      >
                        Incluir {pausedApprovedCount}{' '}
                        {pausedApprovedCount === 1
                          ? 'aprovado pausado'
                          : 'aprovados pausados'}
                      </button>
                    )}
                    <span className="text-xs text-[#5A5F66] tabular-nums whitespace-nowrap shrink-0">
                      {tvQueue.length}{' '}
                      {tvQueue.length === 1 ? 'anúncio' : 'anúncios'}
                    </span>
                  </div>
                </div>

                {tvQueue.length === 0 ? (
                  <div className="rounded-xl border border-[#E4E2DC] bg-white px-6 py-12 text-center text-sm text-[#5A5F66]">
                    Nenhum anúncio aprovado está ativo para a TV no momento.
                  </div>
                ) : (
                  <div className="overflow-hidden rounded-xl border border-[#E4E2DC] bg-white divide-y divide-[#EFECE6]">
                    {tvQueue.map((ann, idx) => (
                      <AnnouncementRow
                        key={ann.id}
                        announcement={ann}
                        department={departments.find(
                          (d) => d.id === ann.departmentId
                        )}
                        showOrderControls
                        queuePosition={idx + 1}
                        isFirstInQueue={idx === 0}
                        isLastInQueue={idx === tvQueue.length - 1}
                        onEdit={openEditModal}
                        onReview={setReviewingAnnouncement}
                        onToggleTv={handleToggleTv}
                        onMoveOrder={handleMoveTvOrder}
                        onDelete={setPendingDelete}
                      />
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* VISÃO 3.5: QR Codes de acesso rápido (apenas Admin) */}
          {activeView === 'qr_codes' && userRole === 'admin' && (
            <QrCodesView
              settings={settings}
              onUpdateSettings={handleUpdateSettings}
              onNotify={showToast}
            />
          )}

          {/* VISÃO 4: Departamentos e configurações */}
          {activeView === 'departments' && (
            <DepartmentsView
              departments={departments}
              announcements={announcements}
              settings={settings}
              userRole={userRole}
              canChangeAdminPassword={Boolean(adminToken && !isStaticHost && !adminUsingEnvPassword)}
              adminUsingEnvPassword={adminUsingEnvPassword}
              onAddDepartment={handleAddDepartment}
              onDeleteDepartment={handleDeleteDepartment}
              onUpdateSettings={handleUpdateSettings}
              onExportBackup={() => {
                exportBackupJson(state);
                showToast('Backup baixado com sucesso.');
              }}
              onImportBackup={(file) => void handleImportBackup(file)}
              onRequestResetDemo={() => setConfirmResetOpen(true)}
              onPasswordChanged={() => showToast('Senha do administrador atualizada.')}
            />
          )}
        </main>
      </div>

      {/* Login Admin */}
      <AdminLoginModal
        isOpen={adminLoginOpen}
        onClose={() => setAdminLoginOpen(false)}
        onAuthenticated={handleAdminAuthenticated}
      />

      {/* Modais */}
      <SubmissionModal
        isOpen={submissionOpen}
        editing={editingAnnouncement}
        departments={departments}
        churchName={settings.churchName}
        activeWeekLabel={settings.activeWeekLabel}
        defaultTvLayout={settings.tvLayout}
        qrPositionByTarget={settings.qrPositionByTarget}
        userRole={userRole}
        onClose={() => {
          setSubmissionOpen(false);
          setEditingAnnouncement(null);
        }}
        onSave={handleSaveAnnouncement}
      />

      <ReviewModal
        announcement={reviewingAnnouncement}
        department={
          reviewingAnnouncement
            ? departments.find((d) => d.id === reviewingAnnouncement.departmentId)
            : undefined
        }
        churchName={settings.churchName}
        defaultTvLayout={settings.tvLayout}
        qrPositionByTarget={settings.qrPositionByTarget}
        onClose={() => setReviewingAnnouncement(null)}
        onDecision={handleReviewDecision}
      />

      <ConfirmDialog
        isOpen={Boolean(pendingDelete)}
        title="Excluir anúncio"
        description={
          pendingDelete
            ? `Tem certeza que deseja excluir "${pendingDelete.title}"? Esta ação remove o anúncio do banco interno e da TV.`
            : ''
        }
        confirmLabel="Excluir"
        destructive
        onConfirm={confirmDeleteAnnouncement}
        onCancel={() => setPendingDelete(null)}
      />

      <ConfirmDialog
        isOpen={confirmResetOpen}
        title="Restaurar padrão inicial"
        description="Isso removerá os anúncios atuais e restaurará as configurações iniciais do aplicativo. Recomendamos exportar um backup antes."
        confirmLabel="Restaurar padrão"
        destructive
        onConfirm={handleResetDemo}
        onCancel={() => setConfirmResetOpen(false)}
      />

      {/* Controle remoto da TV exibido no painel Admin quando o Modo TV estiver aberto */}
      {userRole === 'admin' && activeTvCount > 0 && (
        <TvRemoteControl
          settings={settings}
          isPlaying={tvIsPlaying}
          activeTvCount={activeTvCount}
          currentSlide={tvCurrentSlide}
          onPrev={() => void sendTvCommand('prev')}
          onTogglePlay={() => void sendTvCommand('set_playing', !tvIsPlaying)}
          onNext={() => void sendTvCommand('next')}
          onChangeDuration={(sec) =>
            handleUpdateSettings({ slideDurationSec: sec })
          }
          onToggleLayout={(next) => handleUpdateSettings({ tvLayout: next })}
          onFullscreen={() => void sendTvCommand('fullscreen')}
          onExitTv={() => void sendTvCommand('exit')}
        />
      )}

      {/* Toast discreto */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed left-4 right-4 z-50 rounded-lg px-4 py-3 text-center text-sm font-medium text-white shadow-lg sm:left-auto sm:right-5 sm:max-w-sm sm:text-left ${
            userRole === 'admin' && activeTvCount > 0
              ? 'bottom-36 sm:bottom-24'
              : 'bottom-5'
          } ${
            toast.tone === 'error' ? 'bg-[#A3262A]' : 'bg-[#17191C]'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
