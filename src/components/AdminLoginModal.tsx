import { FormEvent, useEffect, useState } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck, X } from 'lucide-react';
import { isJsonResponse } from '../utils/tvChannel';

interface AdminLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthenticated: (token: string | null, usingEnvPassword: boolean, isStaticMode: boolean) => void;
}

type AuthScreenMode = 'loading' | 'setup' | 'login' | 'static';

export function AdminLoginModal({
  isOpen,
  onClose,
  onAuthenticated,
}: AdminLoginModalProps) {
  const [mode, setMode] = useState<AuthScreenMode>('loading');
  const [usingEnvPassword, setUsingEnvPassword] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setErrorMsg(null);
    setMode('loading');

    const loadStatus = async () => {
      try {
        const res = await fetch('/api/auth/status', { cache: 'no-store' });
        if (!res.ok || !isJsonResponse(res)) {
          if (active) setMode('static');
          return;
        }
        const data = (await res.json()) as {
          configured?: boolean;
          usingEnvPassword?: boolean;
        };
        if (!active) return;
        setUsingEnvPassword(Boolean(data.usingEnvPassword));
        setMode(data.configured ? 'login' : 'setup');
      } catch {
        if (active) setMode('static');
      }
    };

    void loadStatus();
    return () => {
      active = false;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (mode === 'setup') {
      if (password.trim().length < 6) {
        setErrorMsg('Escolha uma senha com pelo menos 6 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('As senhas digitadas não coincidem.');
        return;
      }
    } else if (!password) {
      setErrorMsg('Digite a senha do administrador.');
      return;
    }

    setIsSubmitting(true);
    try {
      const endpoint = mode === 'setup' ? '/api/auth/setup' : '/api/auth/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      if (!isJsonResponse(res)) {
        setMode('static');
        return;
      }
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setErrorMsg(data.error || 'Não foi possível entrar como administrador.');
        return;
      }
      onAuthenticated(data.token, usingEnvPassword, false);
    } catch {
      setErrorMsg('Não foi possível conectar ao servidor de autenticação.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 backdrop-blur-[2px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-login-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md overflow-hidden rounded-xl border border-[#E4E2DC] bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-[#E4E2DC] px-5 py-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EEF3F8] text-[#1E3A5F]">
              {mode === 'setup' ? (
                <ShieldCheck className="h-4.5 w-4.5" />
              ) : (
                <Lock className="h-4.5 w-4.5" />
              )}
            </div>
            <div>
              <h2
                id="admin-login-title"
                className="font-display text-lg font-semibold text-[#17191C]"
              >
                {mode === 'setup'
                  ? 'Primeiro acesso do Admin'
                  : 'Área do Administrador'}
              </h2>
              <p className="mt-0.5 text-xs text-[#5A5F66]">
                {mode === 'setup'
                  ? 'Crie uma senha para proteger a avaliação de anúncios e o controle da TV.'
                  : 'Digite sua senha para acessar a fila de avaliação, TV e configurações.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#5A5F66] transition-colors hover:bg-[#F0EFEA] hover:text-[#17191C]"
            aria-label="Fechar janela de login"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-5 py-5">
          {mode === 'loading' ? (
            <p className="py-6 text-center text-sm text-[#5A5F66]">
              Verificando acesso...
            </p>
          ) : mode === 'static' ? (
            <div className="space-y-4">
              <p className="text-sm leading-relaxed text-[#2C3036]">
                Este ambiente está funcionando sem um servidor de autenticação (modo estático no navegador). Os anúncios e a TV continuam funcionando localmente nesta máquina.
              </p>
              <p className="rounded-lg border border-[#E4E2DC] bg-[#FAF9F6] px-3.5 py-2.5 text-xs leading-relaxed text-[#5A5F66]">
                Para exigir senha verificada no servidor, hospede o servidor Node com a variável <span className="font-mono text-[#17191C]">ADMIN_PASSWORD</span> configurada.
              </p>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg px-4 py-2 text-sm font-medium text-[#5A5F66] hover:bg-[#F0EFEA]"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => onAuthenticated(null, false, true)}
                  className="rounded-lg bg-[#1E3A5F] px-4 py-2 text-sm font-medium text-white hover:bg-[#162B47]"
                >
                  Entrar no modo local
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-[#17191C]">
                  {mode === 'setup' ? 'Criar senha do Admin' : 'Senha do administrador'}
                </span>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder={
                      mode === 'setup' ? 'Mínimo de 6 caracteres' : 'Digite sua senha'
                    }
                    autoFocus
                    autoComplete={mode === 'setup' ? 'new-password' : 'current-password'}
                    className="h-10 w-full rounded-lg border border-[#D7D5CE] bg-white pl-3 pr-10 text-sm text-[#17191C] placeholder:text-[#8B9097] hover:border-[#B9B6AE]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-[#5A5F66] hover:bg-[#F0EFEA] hover:text-[#17191C]"
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </label>

              {mode === 'setup' && (
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-[#17191C]">
                    Confirmar senha
                  </span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="Repita a senha criada"
                    autoComplete="new-password"
                    className="h-10 w-full rounded-lg border border-[#D7D5CE] bg-white px-3 text-sm text-[#17191C] placeholder:text-[#8B9097] hover:border-[#B9B6AE]"
                  />
                </label>
              )}

              {errorMsg && (
                <p className="rounded-lg border border-[#E8C5C6] bg-[#FDF5F5] px-3 py-2 text-xs font-medium text-[#A3262A]">
                  {errorMsg}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg px-4 py-2 text-sm font-medium text-[#5A5F66] transition-colors hover:bg-[#F0EFEA] hover:text-[#17191C]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-lg bg-[#1E3A5F] px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#162B47] disabled:opacity-60"
                >
                  {isSubmitting
                    ? 'Verificando...'
                    : mode === 'setup'
                    ? 'Salvar senha e entrar'
                    : 'Entrar'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
