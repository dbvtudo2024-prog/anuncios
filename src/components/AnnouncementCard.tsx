import {
  ArrowDown,
  ArrowUp,
  Edit3,
  Eye,
  Monitor,
  MonitorOff,
  Trash2,
} from 'lucide-react';
import { Announcement, Department, UserRole } from '../types';
import { formatEventDate, formatTimeDisplay } from '../utils/storage';
import { SmartImage } from './SmartImage';
import { StatusText } from './StatusText';

interface AnnouncementCardProps {
  announcement: Announcement;
  department?: Department;
  userRole: UserRole;
  showOrderControls?: boolean;
  isFirstInQueue?: boolean;
  isLastInQueue?: boolean;
  queuePosition?: number;
  onEdit: (ann: Announcement) => void;
  onReview: (ann: Announcement) => void;
  onToggleTv: (ann: Announcement) => void;
  onMoveOrder?: (ann: Announcement, direction: 'up' | 'down') => void;
  onDelete: (ann: Announcement) => void;
}

export function AnnouncementCard({
  announcement,
  department,
  userRole,
  showOrderControls = false,
  isFirstInQueue = false,
  isLastInQueue = false,
  queuePosition,
  onEdit,
  onReview,
  onToggleTv,
  onMoveOrder,
  onDelete,
}: AnnouncementCardProps) {
  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-[#E4E2DC] bg-white transition-colors hover:border-[#CFCBC2]">
      <div className="relative aspect-video w-full overflow-hidden bg-[#ECEAE4]">
        <SmartImage
          src={announcement.imageDataUrl}
          alt={announcement.imageAlt || announcement.title}
          title={announcement.title}
          accentColor={department?.color}
          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.02]"
        />
      </div>

      <div className="flex flex-1 flex-col p-5">
        {/* Linha de metadados limpa sem pílulas */}
        <div className="flex items-center justify-between gap-3 text-xs text-[#5A5F66]">
          <div className="flex items-center gap-1.5 truncate">
            {typeof queuePosition === 'number' && (
              <>
                <span className="font-mono font-medium text-[#17191C] tabular-nums">
                  {String(queuePosition).padStart(2, '0')}
                </span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span className="truncate font-medium text-[#3F444B]">
              {department?.name ?? 'Departamento'}
            </span>
          </div>
          <StatusText status={announcement.status} compact />
        </div>

        <h3 className="mt-2.5 font-display text-lg font-semibold leading-snug text-[#17191C] text-balance">
          {announcement.title}
        </h3>

        <p className="mt-1.5 text-sm leading-relaxed text-[#5A5F66] line-clamp-2">
          {announcement.subtitle || announcement.description}
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs tabular-nums">
          {announcement.imageOnly ? (
            <span className="text-[#5A5F66]">Apenas imagem · Tela cheia na TV</span>
          ) : (
            <>
              <span className="font-semibold text-[#1E3A5F] capitalize">
                {formatEventDate(announcement.eventDate)}
              </span>
              {announcement.eventTime && (
                <>
                  <span className="text-[#8B9097]" aria-hidden="true">·</span>
                  <span className="font-mono font-semibold text-[#1E3A5F]">
                    {formatTimeDisplay(announcement.eventTime)}
                  </span>
                </>
              )}
              <span className="text-[#8B9097]" aria-hidden="true">·</span>
              <span className="truncate text-[#5A5F66]">{announcement.location}</span>
            </>
          )}
        </div>

        {announcement.status === 'revision' && announcement.adminFeedback && (
          <div className="mt-4 rounded-lg border border-[#E8C5C6] bg-[#FDF5F5] px-3.5 py-2.5">
            <p className="text-[11px] font-semibold text-[#A3262A]">
              Ajuste solicitado
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-[#4B1D1F] line-clamp-2">
              {announcement.adminFeedback}
            </p>
          </div>
        )}

        <div className="mt-auto flex items-center justify-between gap-2 border-t border-[#EFECE6] pt-4 mt-5">
          <div className="flex items-center gap-1">
            {userRole === 'admin' ? (
              <button
                type="button"
                onClick={() => onReview(announcement)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A5F] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#162B47] whitespace-nowrap shrink-0"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>Avaliar</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onEdit(announcement)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7D5CE] bg-white px-3 py-1.5 text-xs font-medium text-[#17191C] transition-colors hover:bg-[#F7F7F5] whitespace-nowrap shrink-0"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>
                  {announcement.status === 'revision'
                    ? 'Ajustar e reenviar'
                    : 'Editar'}
                </span>
              </button>
            )}

            {userRole === 'admin' && (
              <button
                type="button"
                onClick={() => onEdit(announcement)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5A5F66] transition-colors hover:bg-[#F0EFEA] hover:text-[#17191C]"
                title="Editar anúncio"
                aria-label={`Editar ${announcement.title}`}
              >
                <Edit3 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-0.5">
            {showOrderControls && onMoveOrder && (
              <>
                <button
                  type="button"
                  disabled={isFirstInQueue}
                  onClick={() => onMoveOrder(announcement, 'up')}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5A5F66] transition-colors hover:bg-[#F0EFEA] hover:text-[#17191C] disabled:opacity-30"
                  title="Mover para antes na TV"
                  aria-label="Mover para antes na TV"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={isLastInQueue}
                  onClick={() => onMoveOrder(announcement, 'down')}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5A5F66] transition-colors hover:bg-[#F0EFEA] hover:text-[#17191C] disabled:opacity-30"
                  title="Mover para depois na TV"
                  aria-label="Mover para depois na TV"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
              </>
            )}

            {announcement.status === 'approved' && userRole === 'admin' && (
              <button
                type="button"
                onClick={() => onToggleTv(announcement)}
                className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                  announcement.includeInTv
                    ? 'text-[#15613D] hover:bg-[#EEF6F1]'
                    : 'text-[#5A5F66] hover:bg-[#F0EFEA]'
                }`}
                title={
                  announcement.includeInTv
                    ? 'Em exibição na TV (clique para pausar)'
                    : 'Pausado da TV (clique para exibir)'
                }
                aria-label={
                  announcement.includeInTv
                    ? 'Remover da exibição da TV'
                    : 'Exibir na TV'
                }
              >
                {announcement.includeInTv ? (
                  <Monitor className="h-3.5 w-3.5" />
                ) : (
                  <MonitorOff className="h-3.5 w-3.5" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => onDelete(announcement)}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5A5F66] transition-colors hover:bg-[#FDF5F5] hover:text-[#A3262A]"
              title="Excluir anúncio"
              aria-label={`Excluir ${announcement.title}`}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
