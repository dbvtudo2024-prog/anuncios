import { useMemo, useState } from 'react';
import { Calendar, Clock, MapPin, Phone, Send, X } from 'lucide-react';
import {
  Announcement,
  AppSettings,
  Department,
  getDayLabel,
  sortWeeklyServices,
} from '../types';
import { formatEventDate, formatEventDateLong, formatTimeDisplay } from '../utils/storage';
import { SmartImage } from './SmartImage';

interface PublicMuralViewProps {
  announcements: Announcement[];
  departments: Department[];
  settings: AppSettings;
  submitUrl: string;
}

export function PublicMuralView({
  announcements,
  departments,
  settings,
  submitUrl,
}: PublicMuralViewProps) {
  const [selectedDept, setSelectedDept] = useState<string>('all');
  const [selectedAnnouncement, setSelectedAnnouncement] = useState<Announcement | null>(null);

  const visibleAnnouncements = useMemo(() => {
    return announcements
      .filter((a) => a.status === 'approved')
      .filter((a) => selectedDept === 'all' || a.departmentId === selectedDept)
      .slice()
      .sort((a, b) => a.tvOrder - b.tvOrder || b.updatedAt.localeCompare(a.updatedAt));
  }, [announcements, selectedDept]);

  const activeDepartments = useMemo(() => {
    const ids = new Set(
      announcements.filter((a) => a.status === 'approved').map((a) => a.departmentId)
    );
    return departments.filter((d) => ids.has(d.id));
  }, [announcements, departments]);

  return (
    <div className="min-h-screen bg-[#F7F7F5] text-[#17191C]">
      <header className="sticky top-0 z-20 border-b border-[#E4E2DC] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="min-w-0">
            <p className="truncate font-display text-lg font-semibold text-[#17191C] sm:text-xl">
              {settings.churchName || 'Mural da Igreja'}
            </p>
            <p className="text-xs text-[#5A5F66] tabular-nums">
              {settings.activeWeekLabel}
            </p>
          </div>
          <a
            href={submitUrl}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#1E3A5F] px-3 text-xs font-medium text-white transition-colors hover:bg-[#162B47] whitespace-nowrap sm:px-3.5"
          >
            <Send className="h-3.5 w-3.5 shrink-0" />
            <span>Enviar anúncio</span>
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
        {settings.weeklyServices && settings.weeklyServices.length > 0 && (
          <section className="mb-5 rounded-xl border border-[#E4E2DC] bg-white px-4 py-3.5 sm:px-5">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-[#1E3A5F] whitespace-nowrap shrink-0">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Cultos semanais</span>
              </p>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs tabular-nums sm:text-sm">
                {sortWeeklyServices(settings.weeklyServices).map((service) => (
                  <span key={service.id} className="inline-flex items-baseline gap-1.5">
                    <span className="font-medium text-[#17191C]">
                      {getDayLabel(service.dayOfWeek)}
                    </span>
                    <span className="font-mono text-xs font-medium text-[#1E3A5F]">
                      {formatTimeDisplay(service.startTime)}
                    </span>
                    {service.label && (
                      <span className="text-xs text-[#5A5F66]">
                        · {service.label}
                      </span>
                    )}
                  </span>
                ))}
              </div>
            </div>
          </section>
        )}

        {activeDepartments.length > 1 && (
          <div className="mb-5 flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedDept('all')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                selectedDept === 'all'
                  ? 'bg-[#17191C] text-white'
                  : 'border border-[#E4E2DC] bg-white text-[#5A5F66] hover:text-[#17191C]'
              }`}
            >
              Todos
            </button>
            {activeDepartments.map((dept) => (
              <button
                key={dept.id}
                type="button"
                onClick={() => setSelectedDept(dept.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  selectedDept === dept.id
                    ? 'bg-[#17191C] text-white'
                    : 'border border-[#E4E2DC] bg-white text-[#5A5F66] hover:text-[#17191C]'
                }`}
              >
                {dept.name}
              </button>
            ))}
          </div>
        )}

        {visibleAnnouncements.length === 0 ? (
          <div className="rounded-xl border border-[#E4E2DC] bg-white px-6 py-16 text-center">
            <p className="font-display text-lg font-semibold text-[#17191C]">
              Nenhum anúncio publicado esta semana
            </p>
            <p className="mt-1.5 text-sm text-[#5A5F66]">
              Assim que a administração aprovar os anúncios, eles aparecerão aqui.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {visibleAnnouncements.map((ann) => {
              const dept = departments.find((d) => d.id === ann.departmentId);
              if (ann.imageOnly && ann.imageDataUrl) {
                return (
                  <button
                    key={ann.id}
                    type="button"
                    onClick={() => setSelectedAnnouncement(ann)}
                    className="group overflow-hidden rounded-xl border border-[#E4E2DC] bg-[#0D131C] text-left transition-shadow hover:shadow-md"
                  >
                    <div className="relative aspect-video w-full overflow-hidden">
                      <img
                        src={ann.imageDataUrl}
                        alt=""
                        aria-hidden="true"
                        className="absolute inset-0 h-full w-full scale-110 object-cover opacity-25 blur-xl"
                      />
                      <img
                        src={ann.imageDataUrl}
                        alt={ann.imageAlt || ann.title}
                        className="relative z-10 h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.02]"
                      />
                    </div>
                  </button>
                );
              }

              return (
                <article
                  key={ann.id}
                  className="flex flex-col overflow-hidden rounded-xl border border-[#E4E2DC] bg-white transition-shadow hover:shadow-md"
                >
                  {ann.imageDataUrl && (
                    <button
                      type="button"
                      onClick={() => setSelectedAnnouncement(ann)}
                      className="block aspect-video w-full overflow-hidden bg-[#ECEAE4]"
                    >
                      <SmartImage
                        src={ann.imageDataUrl}
                        alt={ann.imageAlt || ann.title}
                        title={ann.title}
                        accentColor={dept?.color}
                        className="h-full w-full object-cover"
                      />
                    </button>
                  )}

                  <div className="flex flex-1 flex-col p-4 sm:p-5">
                    <p className="text-[11px] font-medium text-[#1E3A5F]">
                      {dept?.name ?? 'Igreja'}
                    </p>
                    <h2 className="mt-1 font-display text-lg font-semibold leading-snug text-[#17191C]">
                      {ann.title}
                    </h2>
                    {ann.subtitle && (
                      <p className="mt-1 text-xs leading-relaxed text-[#5A5F66]">
                        {ann.subtitle}
                      </p>
                    )}
                    <p className="mt-2.5 text-sm leading-relaxed text-[#2C3036] line-clamp-3">
                      {ann.description}
                    </p>

                    <div className="mt-auto space-y-2 border-t border-[#F0EFEA] pt-3.5">
                      <div className="flex items-center gap-2 rounded-r-md border-l-[3px] border-[#1E3A5F] bg-[#F4F7FA] px-2.5 py-1.5 text-sm font-semibold text-[#1E3A5F] tabular-nums">
                        <Calendar className="h-4 w-4 shrink-0" />
                        <span className="capitalize">
                          {formatEventDate(ann.eventDate)}
                        </span>
                        {ann.eventTime && (
                          <span className="font-mono text-xs font-semibold text-[#17191C]">
                            · {formatTimeDisplay(ann.eventTime)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-xs text-[#5A5F66]">
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{ann.location}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedAnnouncement(ann)}
                      className="mt-3 text-left text-xs font-medium text-[#1E3A5F] hover:underline"
                    >
                      Ver detalhes completos
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {selectedAnnouncement && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-[2px] sm:p-5"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedAnnouncement(null);
          }}
        >
          <div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-[#E4E2DC] bg-white px-4 py-3 sm:px-5">
              <p className="truncate text-xs font-medium text-[#1E3A5F]">
                {departments.find((d) => d.id === selectedAnnouncement.departmentId)
                  ?.name ?? 'Anúncio'}
              </p>
              <button
                type="button"
                onClick={() => setSelectedAnnouncement(null)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#5A5F66] hover:bg-[#F0EFEA]"
                aria-label="Fechar detalhes"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {selectedAnnouncement.imageDataUrl && (
              <div className="relative bg-[#0D131C]">
                <img
                  src={selectedAnnouncement.imageDataUrl}
                  alt={selectedAnnouncement.imageAlt || selectedAnnouncement.title}
                  className={`mx-auto max-h-[65vh] w-full ${
                    selectedAnnouncement.imageOnly ? 'object-contain' : 'object-cover'
                  }`}
                />
              </div>
            )}

            {!selectedAnnouncement.imageOnly && (
              <div className="space-y-4 p-5 sm:p-6">
                <div>
                  <h2 className="font-display text-2xl font-semibold leading-tight text-[#17191C]">
                    {selectedAnnouncement.title}
                  </h2>
                  {selectedAnnouncement.subtitle && (
                    <p className="mt-1.5 text-sm text-[#5A5F66]">
                      {selectedAnnouncement.subtitle}
                    </p>
                  )}
                </div>

                <p className="whitespace-pre-line text-sm leading-relaxed text-[#2C3036]">
                  {selectedAnnouncement.description}
                </p>

                <div className="space-y-2 border-t border-[#E4E2DC] pt-4 text-xs text-[#5A5F66]">
                  <div className="flex items-center gap-2 tabular-nums">
                    <Calendar className="h-4 w-4 shrink-0" />
                    <span className="capitalize">
                      {formatEventDateLong(selectedAnnouncement.eventDate)}
                      {selectedAnnouncement.eventTime
                        ? ` às ${formatTimeDisplay(selectedAnnouncement.eventTime)}`
                        : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 shrink-0" />
                    <span>{selectedAnnouncement.location}</span>
                  </div>
                  {selectedAnnouncement.contactInfo && (
                    <div className="flex items-center gap-2">
                      <Phone className="h-4 w-4 shrink-0" />
                      <span>{selectedAnnouncement.contactInfo}</span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
