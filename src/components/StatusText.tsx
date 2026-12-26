import { Archive, Check, Clock, MessageSquareWarning } from 'lucide-react';
import { AnnouncementStatus, STATUS_LABELS } from '../types';

interface StatusTextProps {
  status: AnnouncementStatus;
  compact?: boolean;
}

const STATUS_STYLE: Record<AnnouncementStatus, string> = {
  approved: 'text-[#15613D]',
  pending: 'text-[#9A5B06]',
  revision: 'text-[#A3262A]',
  archived: 'text-[#5A5F66]',
};

export function StatusText({ status, compact = false }: StatusTextProps) {
  const Icon =
    status === 'approved'
      ? Check
      : status === 'pending'
      ? Clock
      : status === 'revision'
      ? MessageSquareWarning
      : Archive;

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-medium whitespace-nowrap shrink-0 ${
        compact ? 'text-xs' : 'text-[13px]'
      } ${STATUS_STYLE[status]}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{STATUS_LABELS[status]}</span>
    </span>
  );
}
