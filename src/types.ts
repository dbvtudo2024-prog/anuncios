export type AnnouncementStatus =
  | 'pending'
  | 'revision'
  | 'approved'
  | 'archived';

export type UserRole = 'leader' | 'admin';

export type ActiveView = 'announcements' | 'review' | 'departments' | 'tv_preview';

export type TvLayoutStyle = 'editorial' | 'alternating' | 'backdrop';

export type QrCodeTarget = 'none' | 'enviar' | 'mural';

export type QrCodeScale = 'sm' | 'md' | 'lg' | 'xl';

export const QR_SCALE_OPTIONS: Array<{
  value: QrCodeScale;
  label: string;
  shortLabel: string;
}> = [
  { value: 'sm', label: 'Pequeno', shortLabel: 'P' },
  { value: 'md', label: 'Médio', shortLabel: 'M' },
  { value: 'lg', label: 'Grande', shortLabel: 'G' },
  { value: 'xl', label: 'Extra grande', shortLabel: 'GG' },
];

export type QrCodePosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'center-left'
  | 'center'
  | 'center-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export const QR_POSITION_OPTIONS: Array<{
  value: QrCodePosition;
  label: string;
  shortLabel: string;
}> = [
  { value: 'top-left', label: 'Topo · Esquerda', shortLabel: 'TE' },
  { value: 'top-center', label: 'Topo', shortLabel: 'T' },
  { value: 'top-right', label: 'Topo · Direita', shortLabel: 'TD' },
  { value: 'center-left', label: 'Esquerda', shortLabel: 'E' },
  { value: 'center', label: 'Centro', shortLabel: 'C' },
  { value: 'center-right', label: 'Direita', shortLabel: 'D' },
  { value: 'bottom-left', label: 'Baixo · Esquerda', shortLabel: 'BE' },
  { value: 'bottom-center', label: 'Baixo', shortLabel: 'B' },
  { value: 'bottom-right', label: 'Baixo · Direita', shortLabel: 'BD' },
];

export function splitQrPosition(pos: QrCodePosition): {
  vertical: 'top' | 'center' | 'bottom';
  horizontal: 'left' | 'center' | 'right';
} {
  if (pos === 'center') return { vertical: 'center', horizontal: 'center' };
  const [vertical, horizontal] = pos.split('-') as [
    'top' | 'center' | 'bottom',
    'left' | 'center' | 'right',
  ];
  return { vertical, horizontal };
}

export function getQrPosition(
  qrPositionByTarget: Partial<Record<'enviar' | 'mural', QrCodePosition>> | undefined,
  target?: QrCodeTarget
): QrCodePosition {
  if (target === 'enviar' || target === 'mural') {
    return qrPositionByTarget?.[target] ?? 'bottom-right';
  }
  return 'bottom-right';
}

export interface Department {
  id: string;
  name: string;
  leaderName: string;
  color: string;
  description: string;
}

export interface ReviewEntry {
  id: string;
  at: string;
  author: string;
  action: 'submitted' | 'resubmitted' | 'approved' | 'revision' | 'archived';
  note?: string;
}

export interface Announcement {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  departmentId: string;
  submittedBy: string;
  eventDate: string; // YYYY-MM-DD or free short text fallback
  eventTime: string; // HH:mm
  location: string;
  contactInfo: string;
  imageDataUrl?: string;
  imageAlt?: string;
  imageOnly?: boolean;
  tvLayout?: TvLayoutStyle;
  qrCodeTarget?: QrCodeTarget;
  qrCodeLabel?: string;
  status: AnnouncementStatus;
  adminFeedback?: string;
  includeInTv: boolean;
  tvOrder: number;
  weekLabel: string;
  createdAt: string;
  updatedAt: string;
  history: ReviewEntry[];
}

export type DayOfWeek =
  | 'domingo'
  | 'segunda'
  | 'terca'
  | 'quarta'
  | 'quinta'
  | 'sexta'
  | 'sabado';

export interface WeeklyService {
  id: string;
  dayOfWeek: DayOfWeek;
  startTime: string; // HH:mm
  label?: string;
}

export const DAY_OF_WEEK_OPTIONS: Array<{
  value: DayOfWeek;
  label: string;
  shortLabel: string;
  order: number;
}> = [
  { value: 'domingo', label: 'Domingo', shortLabel: 'Dom', order: 0 },
  { value: 'segunda', label: 'Segunda-feira', shortLabel: 'Seg', order: 1 },
  { value: 'terca', label: 'Terça-feira', shortLabel: 'Ter', order: 2 },
  { value: 'quarta', label: 'Quarta-feira', shortLabel: 'Qua', order: 3 },
  { value: 'quinta', label: 'Quinta-feira', shortLabel: 'Qui', order: 4 },
  { value: 'sexta', label: 'Sexta-feira', shortLabel: 'Sex', order: 5 },
  { value: 'sabado', label: 'Sábado', shortLabel: 'Sáb', order: 6 },
];

export function sortWeeklyServices(items: WeeklyService[] = []): WeeklyService[] {
  const orderMap = new Map(DAY_OF_WEEK_OPTIONS.map((d) => [d.value, d.order]));
  return items.slice().sort((a, b) => {
    const dayDiff = (orderMap.get(a.dayOfWeek) ?? 99) - (orderMap.get(b.dayOfWeek) ?? 99);
    if (dayDiff !== 0) return dayDiff;
    return a.startTime.localeCompare(b.startTime);
  });
}

export function getDayLabel(day: DayOfWeek): string {
  return DAY_OF_WEEK_OPTIONS.find((d) => d.value === day)?.label ?? day;
}

export interface AppSettings {
  churchName: string;
  tvSubtitle: string;
  slideDurationSec: number;
  welcomeSlideDurationSec?: number;
  tvLayout: TvLayoutStyle;
  showWelcomeSlide: boolean;
  showTvFooter?: boolean;
  weeklyServices?: WeeklyService[];
  showWeeklyServicesOnTv?: boolean;
  globalQrTarget?: QrCodeTarget;
  globalQrLabel?: string;
  globalQrScope?: 'all' | 'welcome';
  allSlidesQrTarget?: QrCodeTarget;
  allSlidesQrLabel?: string;
  welcomeQrTarget?: QrCodeTarget;
  welcomeQrLabel?: string;
  qrScaleByTarget?: Partial<Record<'enviar' | 'mural', QrCodeScale>>;
  qrPositionByTarget?: Partial<Record<'enviar' | 'mural', QrCodePosition>>;
  welcomeMessage: string;
  activeWeekLabel: string;
}

export function resolveTvQrSettings(settings: AppSettings): {
  allTarget: QrCodeTarget;
  allLabel?: string;
  welcomeTarget: QrCodeTarget;
  welcomeLabel?: string;
} {
  const hasNewFields =
    settings.allSlidesQrTarget !== undefined ||
    settings.welcomeQrTarget !== undefined;

  if (hasNewFields) {
    return {
      allTarget: settings.allSlidesQrTarget ?? 'none',
      allLabel: settings.allSlidesQrLabel,
      welcomeTarget: settings.welcomeQrTarget ?? 'none',
      welcomeLabel: settings.welcomeQrLabel,
    };
  }

  // Fallback para configurações antigas salvas antes dos slots independentes
  const legacyTarget = settings.globalQrTarget ?? 'none';
  if (legacyTarget === 'none') {
    return { allTarget: 'none', welcomeTarget: 'none' };
  }
  if (settings.globalQrScope === 'welcome') {
    return {
      allTarget: 'none',
      welcomeTarget: legacyTarget,
      welcomeLabel: settings.globalQrLabel,
    };
  }
  return {
    allTarget: legacyTarget,
    allLabel: settings.globalQrLabel,
    welcomeTarget: 'none',
  };
}

export interface AppState {
  announcements: Announcement[];
  departments: Department[];
  settings: AppSettings;
}

export const STATUS_LABELS: Record<AnnouncementStatus, string> = {
  pending: 'Aguardando avaliação',
  revision: 'Ajustes solicitados',
  approved: 'Aprovado',
  archived: 'Arquivado',
};
