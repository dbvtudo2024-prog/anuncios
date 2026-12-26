import {
  ArrowDown,
  ArrowUp,
  Edit3,
  Eye,
  Monitor,
  MonitorOff,
  Trash2,
} from 'lucide-react';
import { Announcement, Department } from '../types';
import { SmartImage } from './SmartImage';
import { StatusText } from './StatusText';

interface AnnouncementRowProps {
  announcement: Announcement;
  department?: Department;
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

export function AnnouncementRow({
  announcement,
  department,
  showOrderControls = false,
  isFirstInQueue = false,
  isLastInQueue = false,
  queuePosition,
  onEdit,
  onReview,
  onToggleTv,
  onMoveOrder,
  onDelete,
}: AnnouncementRowProps) {
  return (
    <div className="flex flex-col gap-2.5 px-3.5 py-3 transition-colors hover:bg-[#FAF9F6] sm:flex-row sm:items-center sm:gap-4 sm:px-5">
      <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3.5">
        {typeof queuePosition === 'number' && (
          <span className="w-5 shrink-0 font-mono text-xs font-medium text-[#5A5F66] tabular-nums sm:w-6">
            {String(queuePosition).padStart(2, '0')}
          </span>
        )}

        <div className="h-12 w-20 shrink-0 overflow-hidden rounded-md bg-[#ECEAE4] sm:h-14 sm:w-24">
          <SmartImage
            src={announcement.imageDataUrl}
            alt={announcement.imageAlt || announcement.title}
            title={announcement.title}
            accentColor={department?.color}
            className="h-full w-full object-cover"
          />
        </div>

        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-[#17191C] sm:truncate">
            {announcement.title}
          </h3>
          <div className="mt-0.5 flex items-center gap-2 text-xs text-[#5A5F66] sm:mt-1">
            <StatusText status={announcement.status} compact />
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-[#F2EFE9] pt-2 shrink-0 sm:justify-end sm:gap-1 sm:border-t-0 sm:pt-0">
        {showOrderControls && onMoveOrder ? (
          <div className="flex items-center gap-0.5 sm:gap-1">
            <button
              type="button"
              disabled={isFirstInQueue}
              onClick={() => onMoveOrder(announcement, 'up')}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5A5F66] transition-colors hover:bg-[#ECEAE4] hover:text-[#17191C] disabled:opacity-30"
              title="Mover para antes na TV"
              aria-label="Mover para antes na TV"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={isLastInQueue}
              onClick={() => onMoveOrder(announcement, 'down')}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5A5F66] transition-colors hover:bg-[#ECEAE4] hover:text-[#17191C] disabled:opacity-30"
              title="Mover para depois na TV"
              aria-label="Mover para depois na TV"
            >
              <ArrowDown className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <div className="sm:hidden" aria-hidden="true" />
        )}

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onReview(announcement)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#1E3A5F] px-3 text-xs font-medium text-white transition-colors hover:bg-[#162B47] whitespace-nowrap shrink-0"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Avaliar</span>
          </button>

          <button
            type="button"
            onClick={() => onEdit(announcement)}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5A5F66] transition-colors hover:bg-[#ECEAE4] hover:text-[#17191C]"
            title="Editar anúncio"
            aria-label={`Editar ${announcement.title}`}
          >
            <Edit3 className="h-4 w-4" />
          </button>

          {announcement.status === 'approved' && (
            <button
              type="button"
              onClick={() => onToggleTv(announcement)}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                announcement.includeInTv
                  ? 'text-[#15613D] hover:bg-[#EEF6F1]'
                  : 'text-[#5A5F66] hover:bg-[#ECEAE4]'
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
                <Monitor className="h-4 w-4" />
              ) : (
                <MonitorOff className="h-4 w-4" />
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
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
