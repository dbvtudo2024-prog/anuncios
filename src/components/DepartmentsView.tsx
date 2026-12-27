import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Download,
  KeyRound,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  Announcement,
  AppSettings,
  DAY_OF_WEEK_OPTIONS,
  DayOfWeek,
  Department,
  TvLayoutStyle,
  UserRole,
  getDayLabel,
  sortWeeklyServices,
} from '../types';
import { formatTimeDisplay, generateId, getAdminAuthHeaders } from '../utils/storage';
import { isJsonResponse } from '../utils/tvChannel';

interface DepartmentsViewProps {
  departments: Department[];
  announcements: Announcement[];
  settings: AppSettings;
  userRole: UserRole;
  canChangeAdminPassword?: boolean;
  adminUsingEnvPassword?: boolean;
  onAddDepartment: (dept: Department) => void;
  onDeleteDepartment: (deptId: string) => void;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onRequestResetDemo: () => void;
  onPasswordChanged?: () => void;
}

const COLOR_PRESETS = ['#1E3A5F', '#2B5B6C', '#3D5A3C', '#7A542E', '#4F4260', '#4B5563'];

export function DepartmentsView({
  departments,
  announcements,
  settings,
  userRole,
  canChangeAdminPassword = false,
  adminUsingEnvPassword = false,
  onAddDepartment,
  onDeleteDepartment,
  onUpdateSettings,
  onExportBackup,
  onImportBackup,
  onRequestResetDemo,
  onPasswordChanged,
}: DepartmentsViewProps) {
  const [name, setName] = useState('');
  const [leaderName, setLeaderName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState(COLOR_PRESETS[0]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordMsg, setPasswordMsg] = useState<string | null>(null);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [churchNameDraft, setChurchNameDraft] = useState(settings.churchName);
  const [weekLabelDraft, setWeekLabelDraft] = useState(settings.activeWeekLabel);
  const [welcomeMsgDraft, setWelcomeMsgDraft] = useState(settings.welcomeMessage);
  const [serviceDay, setServiceDay] = useState<DayOfWeek>('sabado');
  const [serviceTime, setServiceTime] = useState('09:00');
  const [serviceLabel, setServiceLabel] = useState('');
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [serviceError, setServiceError] = useState<string | null>(null);
  const focusedFieldRef = useRef<'churchName' | 'activeWeekLabel' | 'welcomeMessage' | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const sortedServices = sortWeeklyServices(settings.weeklyServices);

  const resetServiceForm = () => {
    setEditingServiceId(null);
    setServiceDay('sabado');
    setServiceTime('09:00');
    setServiceLabel('');
    setServiceError(null);
  };

  const handleStartEditWeeklyService = (service: {
    id: string;
    dayOfWeek: DayOfWeek;
    startTime: string;
    label?: string;
  }) => {
    setEditingServiceId(service.id);
    setServiceDay(service.dayOfWeek);
    setServiceTime(service.startTime);
    setServiceLabel(service.label ?? '');
    setServiceError(null);
  };

  const handleSaveWeeklyService = () => {
    if (!serviceTime.trim()) {
      setServiceError('Informe o horário de início.');
      return;
    }
    setServiceError(null);
    const current = settings.weeklyServices ?? [];
    const next = editingServiceId
      ? sortWeeklyServices(
          current.map((item) =>
            item.id === editingServiceId
              ? {
                  ...item,
                  dayOfWeek: serviceDay,
                  startTime: serviceTime,
                  label: serviceLabel.trim() || undefined,
                }
              : item
          )
        )
      : sortWeeklyServices([
          ...current,
          {
            id: generateId('culto'),
            dayOfWeek: serviceDay,
            startTime: serviceTime,
            label: serviceLabel.trim() || undefined,
          },
        ]);

    onUpdateSettings({
      weeklyServices: next,
      showWeeklyServicesOnTv:
        settings.showWeeklyServicesOnTv === undefined ? true : settings.showWeeklyServicesOnTv,
    });
    if (editingServiceId) {
      resetServiceForm();
    } else {
      setServiceLabel('');
    }
  };

  const handleRemoveWeeklyService = (id: string) => {
    const next = (settings.weeklyServices ?? []).filter((item) => item.id !== id);
    onUpdateSettings({ weeklyServices: next });
    if (editingServiceId === id) {
      resetServiceForm();
    }
  };

  useEffect(() => {
    if (focusedFieldRef.current !== 'churchName') {
      setChurchNameDraft(settings.churchName);
    }
  }, [settings.churchName]);

  useEffect(() => {
    if (focusedFieldRef.current !== 'activeWeekLabel') {
      setWeekLabelDraft(settings.activeWeekLabel);
    }
  }, [settings.activeWeekLabel]);

  useEffect(() => {
    if (focusedFieldRef.current !== 'welcomeMessage') {
      setWelcomeMsgDraft(settings.welcomeMessage);
    }
  }, [settings.welcomeMessage]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  const scheduleSettingsSave = (partial: Partial<AppSettings>) => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      onUpdateSettings(partial);
    }, 600);
  };

  const flushSettingsField = (
    field: 'churchName' | 'activeWeekLabel' | 'welcomeMessage',
    value: string
  ) => {
    focusedFieldRef.current = null;
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (settings[field] !== value) {
      onUpdateSettings({ [field]: value });
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPasswordMsg(null);
    if (!currentPassword || newPassword.trim().length < 6) {
      setPasswordMsg('Informe a senha atual e uma nova senha com pelo menos 6 caracteres.');
      return;
    }
    setIsChangingPassword(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAdminAuthHeaders(),
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (!isJsonResponse(res)) {
        setPasswordMsg('Servidor de autenticação indisponível neste ambiente.');
        return;
      }
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setPasswordMsg(data.error || 'Não foi possível alterar a senha.');
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      onPasswordChanged?.();
    } catch {
      setPasswordMsg('Erro de conexão ao alterar a senha.');
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setErrorMsg('Informe o nome do departamento.');
      return;
    }
    if (departments.some((d) => d.name.toLowerCase() === cleanName.toLowerCase())) {
      setErrorMsg('Já existe um departamento com esse nome.');
      return;
    }
    setErrorMsg(null);
    onAddDepartment({
      id: generateId('dept'),
      name: cleanName,
      leaderName: leaderName.trim() || 'A definir',
      color,
      description: description.trim() || 'Ministério da igreja.',
    });
    setName('');
    setLeaderName('');
    setDescription('');
  };

  return (
    <div className="space-y-10">
      {/* Seção de Departamentos */}
      <section className="space-y-5">
        <div className="border-b border-[#E4E2DC] pb-4">
          <h2 className="font-display text-2xl font-semibold text-[#17191C]">
            Departamentos
          </h2>
          <p className="mt-1 text-sm text-[#5A5F66]">
            Cada ministério pode enviar seus próprios anúncios semanais e acompanhar o retorno da administração.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {departments.map((dept) => {
            const total = announcements.filter((a) => a.departmentId === dept.id).length;
            const approved = announcements.filter(
              (a) => a.departmentId === dept.id && a.status === 'approved'
            ).length;
            const pending = announcements.filter(
              (a) => a.departmentId === dept.id && a.status === 'pending'
            ).length;

            return (
              <div
                key={dept.id}
                className="flex flex-col rounded-xl border border-[#E4E2DC] bg-white p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-[#17191C]">
                      {dept.name}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#5A5F66]">
                      Responsável: {dept.leaderName}
                    </p>
                  </div>
                  {userRole === 'admin' && departments.length > 1 && total === 0 && (
                    <button
                      type="button"
                      onClick={() => onDeleteDepartment(dept.id)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5A5F66] transition-colors hover:bg-[#FDF5F5] hover:text-[#A3262A]"
                      title="Remover departamento sem anúncios"
                      aria-label={`Remover ${dept.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <p className="mt-3 text-sm leading-relaxed text-[#5A5F66]">
                  {dept.description}
                </p>

                <div className="mt-auto pt-4 text-xs text-[#5A5F66] tabular-nums">
                  <span>{total} {total === 1 ? 'anúncio' : 'anúncios'}</span>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span>{approved} {approved === 1 ? 'aprovado' : 'aprovados'}</span>
                  {pending > 0 && (
                    <>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className="text-[#9A5B06]">{pending} aguardando</span>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {userRole === 'admin' && (
          <form
            onSubmit={handleAdd}
            className="rounded-xl border border-[#E4E2DC] bg-white p-6"
          >
            <h3 className="text-sm font-semibold text-[#17191C]">
              Cadastrar novo departamento
            </h3>
            {errorMsg && (
              <p className="mt-2 text-xs text-[#A3262A]">{errorMsg}</p>
            )}
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nome do departamento"
                maxLength={50}
                className="h-10 rounded-lg border border-[#D7D5CE] bg-white px-3 text-sm text-[#17191C] placeholder:text-[#8B9097]"
              />
              <input
                type="text"
                value={leaderName}
                onChange={(e) => setLeaderName(e.target.value)}
                placeholder="Nome do líder"
                maxLength={60}
                className="h-10 rounded-lg border border-[#D7D5CE] bg-white px-3 text-sm text-[#17191C] placeholder:text-[#8B9097]"
              />
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Breve descrição"
                maxLength={120}
                className="h-10 rounded-lg border border-[#D7D5CE] bg-white px-3 text-sm text-[#17191C] placeholder:text-[#8B9097]"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5">
                  {COLOR_PRESETS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      className={`h-6 w-6 rounded-full border-2 transition-transform ${
                        color === c ? 'scale-110 border-[#17191C]' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: c }}
                      aria-label={`Cor ${c}`}
                    />
                  ))}
                </div>
                <button
                  type="submit"
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[#1E3A5F] px-4 text-sm font-medium text-white transition-colors hover:bg-[#162B47] whitespace-nowrap shrink-0 sm:ml-auto"
                >
                  <Plus className="h-4 w-4" />
                  <span>Adicionar</span>
                </button>
              </div>
            </div>
          </form>
        )}
      </section>

      {/* Configurações da TV e Banco Interno (apenas Admin) */}
      {userRole === 'admin' && (
      <section className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-4">
          <div className="border-b border-[#E4E2DC] pb-3">
            <h2 className="font-display text-xl font-semibold text-[#17191C]">
              Configurações da TV e da semana
            </h2>
          </div>

          <div className="rounded-xl border border-[#E4E2DC] bg-white p-6 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-[#17191C]">
                  Nome da igreja na TV
                </span>
                <input
                  type="text"
                  value={churchNameDraft}
                  onFocus={() => {
                    focusedFieldRef.current = 'churchName';
                  }}
                  onChange={(e) => {
                    const value = e.target.value;
                    setChurchNameDraft(value);
                    scheduleSettingsSave({ churchName: value });
                  }}
                  onBlur={(e) => flushSettingsField('churchName', e.target.value)}
                  maxLength={60}
                  className="h-10 w-full rounded-lg border border-[#D7D5CE] bg-white px-3 text-sm text-[#17191C]"
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-[#17191C]">
                  Semana exibida
                </span>
                <input
                  type="text"
                  value={weekLabelDraft}
                  onFocus={() => {
                    focusedFieldRef.current = 'activeWeekLabel';
                  }}
                  onChange={(e) => {
                    const value = e.target.value;
                    setWeekLabelDraft(value);
                    scheduleSettingsSave({ activeWeekLabel: value });
                  }}
                  onBlur={(e) => flushSettingsField('activeWeekLabel', e.target.value)}
                  maxLength={50}
                  className="h-10 w-full rounded-lg border border-[#D7D5CE] bg-white px-3 text-sm text-[#17191C]"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-[#17191C]">
                  Tempo por anúncio na TV
                </span>
                <select
                  value={settings.slideDurationSec}
                  onChange={(e) =>
                    onUpdateSettings({ slideDurationSec: Number(e.target.value) })
                  }
                  className="h-10 w-full rounded-lg border border-[#D7D5CE] bg-white px-3 text-sm text-[#17191C] tabular-nums"
                >
                  <option value={6}>6 segundos</option>
                  <option value={10}>10 segundos</option>
                  <option value={15}>15 segundos</option>
                  <option value={20}>20 segundos</option>
                </select>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-[#17191C]">
                  Tempo na tela de boas-vindas
                </span>
                <select
                  value={settings.welcomeSlideDurationSec ?? 0}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    onUpdateSettings({
                      welcomeSlideDurationSec: val > 0 ? val : undefined,
                    });
                  }}
                  className="h-10 w-full rounded-lg border border-[#D7D5CE] bg-white px-3 text-sm text-[#17191C] tabular-nums"
                >
                  <option value={0}>Igual aos anúncios</option>
                  <option value={10}>10 segundos</option>
                  <option value={15}>15 segundos</option>
                  <option value={20}>20 segundos</option>
                  <option value={30}>30 segundos</option>
                  <option value={45}>45 segundos</option>
                  <option value={60}>60 segundos</option>
                </select>
              </label>
            </div>

            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-[#17191C]">
                Estilo de exibição padrão
              </span>
              <select
                value={settings.tvLayout}
                onChange={(e) =>
                  onUpdateSettings({
                    tvLayout: e.target.value as TvLayoutStyle,
                  })
                }
                className="h-10 w-full rounded-lg border border-[#D7D5CE] bg-white px-3 text-sm text-[#17191C]"
              >
                <option value="editorial">Lado a lado</option>
                <option value="alternating">Alternado (esq. / dir.)</option>
                <option value="backdrop">Fundo cheio</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-[#17191C]">
                Mensagem de abertura na TV
              </span>
              <textarea
                rows={2}
                value={welcomeMsgDraft}
                onFocus={() => {
                  focusedFieldRef.current = 'welcomeMessage';
                }}
                onChange={(e) => {
                  const value = e.target.value;
                  setWelcomeMsgDraft(value);
                  scheduleSettingsSave({ welcomeMessage: value });
                }}
                onBlur={(e) => flushSettingsField('welcomeMessage', e.target.value)}
                maxLength={220}
                className="w-full resize-none rounded-lg border border-[#D7D5CE] bg-white px-3 py-2 text-sm text-[#17191C]"
              />
            </label>

            <div className="space-y-3 border-t border-[#EFECE6] pt-4">
              <div>
                <h3 className="flex items-center gap-1.5 text-xs font-semibold text-[#17191C]">
                  <Clock className="h-3.5 w-3.5 text-[#1E3A5F]" aria-hidden="true" />
                  <span>Dias de cultos semanais</span>
                </h3>
                <p className="mt-0.5 text-xs text-[#5A5F66]">
                  Informe os dias e horários de início exibidos na tela de boas-vindas da TV e no mural público.
                </p>
              </div>

              {sortedServices.length > 0 && (
                <ul className="divide-y divide-[#EFECE6] rounded-lg border border-[#E4E2DC] bg-[#FAF9F6]">
                  {sortedServices.map((service) => {
                    const isEditing = editingServiceId === service.id;
                    return (
                      <li
                        key={service.id}
                        className={`flex items-center justify-between gap-2 px-3 py-2 text-sm transition-colors ${
                          isEditing ? 'bg-[#EEF3F8]' : ''
                        }`}
                      >
                        <div className="min-w-0 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <span className="font-medium text-[#17191C]">
                            {getDayLabel(service.dayOfWeek)}
                          </span>
                          <span className="font-mono text-xs font-medium text-[#1E3A5F] tabular-nums">
                            {formatTimeDisplay(service.startTime)}
                          </span>
                          {service.label && (
                            <span className="text-xs text-[#5A5F66]">
                              · {service.label}
                            </span>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => handleStartEditWeeklyService(service)}
                            className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                              isEditing
                                ? 'bg-[#1E3A5F] text-white'
                                : 'text-[#5A5F66] hover:bg-[#ECEAE4] hover:text-[#17191C]'
                            }`}
                            title="Editar horário de culto"
                            aria-label={`Editar culto de ${getDayLabel(service.dayOfWeek)} às ${service.startTime}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveWeeklyService(service.id)}
                            className="flex h-7 w-7 items-center justify-center rounded-md text-[#5A5F66] transition-colors hover:bg-[#FDF5F5] hover:text-[#A3262A]"
                            title="Remover horário de culto"
                            aria-label={`Remover culto de ${getDayLabel(service.dayOfWeek)} às ${service.startTime}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              <div className="space-y-2">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <select
                    aria-label="Dia da semana do culto"
                    value={serviceDay}
                    onChange={(e) => setServiceDay(e.target.value as DayOfWeek)}
                    className="h-9 rounded-lg border border-[#D7D5CE] bg-white px-2.5 text-sm text-[#17191C]"
                  >
                    {DAY_OF_WEEK_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>

                  <input
                    type="time"
                    aria-label="Horário de início do culto"
                    value={serviceTime}
                    onChange={(e) => setServiceTime(e.target.value)}
                    className="h-9 rounded-lg border border-[#D7D5CE] bg-white px-2.5 font-mono text-sm text-[#17191C] tabular-nums"
                  />
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    aria-label="Nome do culto (opcional)"
                    value={serviceLabel}
                    onChange={(e) => setServiceLabel(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSaveWeeklyService();
                      } else if (e.key === 'Escape' && editingServiceId) {
                        resetServiceForm();
                      }
                    }}
                    placeholder="Nome do culto, ex.: Culto Divino (opcional)"
                    maxLength={40}
                    className="h-9 min-w-0 flex-1 rounded-lg border border-[#D7D5CE] bg-white px-3 text-sm text-[#17191C] placeholder:text-[#8B9097]"
                  />

                  <div className="flex shrink-0 items-center gap-2">
                    {editingServiceId && (
                      <button
                        type="button"
                        onClick={resetServiceForm}
                        className="inline-flex h-9 items-center justify-center rounded-lg border border-[#D7D5CE] bg-white px-3 text-xs font-medium text-[#5A5F66] transition-colors hover:bg-[#F7F7F5] hover:text-[#17191C] whitespace-nowrap"
                      >
                        Cancelar
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleSaveWeeklyService}
                      className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#1E3A5F] px-4 text-xs font-medium text-white transition-colors hover:bg-[#162B47] whitespace-nowrap sm:flex-none"
                    >
                      {editingServiceId ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>Salvar</span>
                        </>
                      ) : (
                        <>
                          <Plus className="h-3.5 w-3.5" />
                          <span>Adicionar</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
              {serviceError && (
                <p className="text-xs text-[#A3262A]">{serviceError}</p>
              )}
            </div>

            <div className="space-y-2.5 border-t border-[#EFECE6] pt-4">
              <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[#17191C]">
                <input
                  type="checkbox"
                  checked={settings.showWelcomeSlide}
                  onChange={(e) =>
                    onUpdateSettings({ showWelcomeSlide: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-[#CFCBC2] accent-[#1E3A5F]"
                />
                <span>Exibir tela de boas-vindas no início de cada rodada na TV</span>
              </label>

              <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[#17191C]">
                <input
                  type="checkbox"
                  checked={settings.showWeeklyServicesOnTv !== false}
                  onChange={(e) =>
                    onUpdateSettings({ showWeeklyServicesOnTv: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-[#CFCBC2] accent-[#1E3A5F]"
                />
                <span>Exibir horários dos cultos semanais na tela de boas-vindas da TV</span>
              </label>

              <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[#17191C]">
                <input
                  type="checkbox"
                  checked={settings.showTvFooter !== false}
                  onChange={(e) =>
                    onUpdateSettings({ showTvFooter: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-[#CFCBC2] accent-[#1E3A5F]"
                />
                <span>Exibir barra inferior na TV (progresso, contador e próximo anúncio)</span>
              </label>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-4">
          <div className="border-b border-[#E4E2DC] pb-3">
            <h2 className="font-display text-xl font-semibold text-[#17191C]">
              Banco interno e cópia de segurança
            </h2>
          </div>

          <div className="rounded-xl border border-[#E4E2DC] bg-white p-6 space-y-4">
            <p className="text-sm leading-relaxed text-[#5A5F66]">
              Todos os anúncios, imagens e avaliações ficam salvos no banco interno do próprio app, compartilhado entre a central e a aba da TV. Você também pode exportar um arquivo de backup.
            </p>

            <div className="flex flex-col gap-2.5 pt-1">
              <button
                type="button"
                onClick={onExportBackup}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[#D7D5CE] bg-white px-4 text-sm font-medium text-[#17191C] transition-colors hover:bg-[#F7F7F5]"
              >
                <Download className="h-4 w-4" />
                <span>Exportar backup (.json)</span>
              </button>

              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onImportBackup(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[#D7D5CE] bg-white px-4 text-sm font-medium text-[#17191C] transition-colors hover:bg-[#F7F7F5]"
              >
                <Upload className="h-4 w-4" />
                <span>Importar backup (.json)</span>
              </button>

              <button
                type="button"
                onClick={onRequestResetDemo}
                className="mt-2 inline-flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-xs font-medium text-[#5A5F66] transition-colors hover:bg-[#FDF5F5] hover:text-[#A3262A]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Restaurar padrão inicial</span>
              </button>
            </div>
          </div>

          {(canChangeAdminPassword || adminUsingEnvPassword) && (
            <div className="rounded-xl border border-[#E4E2DC] bg-white p-5 space-y-3 sm:p-6">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#17191C]">
                <KeyRound className="h-4 w-4 text-[#1E3A5F]" />
                <span>Acesso do administrador</span>
              </div>

              {adminUsingEnvPassword ? (
                <p className="text-xs leading-relaxed text-[#5A5F66]">
                  A senha do administrador está configurada pela variável{' '}
                  <span className="font-mono text-[#17191C]">ADMIN_PASSWORD</span> no servidor.
                </p>
              ) : (
                <form onSubmit={(e) => void handleChangePassword(e)} className="space-y-3">
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Senha atual"
                    autoComplete="current-password"
                    className="h-10 w-full rounded-lg border border-[#D7D5CE] bg-white px-3 text-sm text-[#17191C]"
                  />
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Nova senha (mínimo 6 caracteres)"
                    autoComplete="new-password"
                    className="h-10 w-full rounded-lg border border-[#D7D5CE] bg-white px-3 text-sm text-[#17191C]"
                  />
                  {passwordMsg && (
                    <p className="text-xs text-[#A3262A]">{passwordMsg}</p>
                  )}
                  <button
                    type="submit"
                    disabled={isChangingPassword}
                    className="inline-flex h-9 items-center justify-center rounded-lg bg-[#1E3A5F] px-4 text-xs font-medium text-white transition-colors hover:bg-[#162B47] disabled:opacity-60"
                  >
                    {isChangingPassword ? 'Atualizando...' : 'Atualizar senha'}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </section>
      )}
    </div>
  );
}
