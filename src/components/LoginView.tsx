import React, { useState, useEffect } from 'react';
import { useStore } from '../context/StoreContext';
import { Lock, User, KeyRound, ArrowRight, ShieldCheck, AlertCircle, Eye, EyeOff, Building2 } from 'lucide-react';

export const LoginView: React.FC<{ onLoginSuccess?: () => void }> = ({ onLoginSuccess }) => {
  const { login, settings, activeTenantSlug, switchTenant } = useStore();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [availableTenants, setAvailableTenants] = useState<Array<{ slug: string; nome: string; ativo: boolean }>>([]);

  useEffect(() => {
    fetch('/api/tenants/public-list')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.success && Array.isArray(d.tenants)) {
          setAvailableTenants(d.tenants);
        }
      })
      .catch(() => {});
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setIsLoading(true);

    setTimeout(() => {
      const result = login(username, password);
      if (!result.success) {
        setErrorMessage(result.message || 'Erro ao realizar login.');
        setIsLoading(false);
      } else {
        onLoginSuccess?.();
      }
    }, 200);
  };

  const handleQuickAdminLogin = () => {
    setUsername('admin');
    setPassword('admin');
    setErrorMessage('');
    const result = login('admin', 'admin');
    if (!result.success) {
      setErrorMessage(result.message || 'Erro ao realizar login.');
    } else {
      onLoginSuccess?.();
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#18181B] flex flex-col justify-center items-center px-4 py-10 relative overflow-hidden select-none">
      {/* Subtle Ambient Background */}
      <div className="absolute inset-0 opacity-10 pointer-events-none bg-[radial-gradient(#D94B2B_1px,transparent_1px)] [background-size:24px_24px]" />

      <div className="w-full max-w-md relative z-10">
        {/* Brand Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#D94B2B] text-white shadow-lg shadow-[#D94B2B]/20 mb-4">
            <ShieldCheck size={32} />
          </div>
          <h1 className="text-3xl font-serif font-bold text-white tracking-tight">
            {settings.nomeLoja || 'FastOrder'}
          </h1>
          <p className="text-xs font-semibold text-stone-400 uppercase tracking-widest mt-1">
            Acesso Restrito & Controle de Permissões
          </p>

          {(availableTenants.length > 1 || activeTenantSlug !== 'default') && (
            <div className="mt-4 inline-flex items-center gap-2 bg-[#232326] border border-stone-700/80 px-3.5 py-1.5 rounded-xl text-xs text-stone-300">
              <Building2 size={14} className="text-[#D94B2B] shrink-0" />
              <span className="text-stone-400 font-semibold">Empresa:</span>
              <select
                value={activeTenantSlug}
                onChange={(e) => switchTenant(e.target.value)}
                className="bg-transparent text-white font-bold outline-none cursor-pointer"
              >
                {availableTenants.map((t) => (
                  <option key={t.slug} value={t.slug} className="bg-stone-900 text-white">
                    {t.nome} ({t.slug === 'default' ? 'Matriz' : t.slug})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Login Card */}
        <div className="bg-[#232326] border border-stone-800/80 rounded-2xl p-7 shadow-2xl">
          <div className="mb-6">
            <h2 className="text-lg font-bold text-stone-100">Identificação de Usuário</h2>
            <p className="text-xs text-stone-400 mt-0.5">
              Entre com suas credenciais para acessar os módulos liberados.
            </p>
          </div>

          {errorMessage && (
            <div className="mb-5 p-3.5 bg-red-950/50 border border-red-800/60 rounded-xl flex items-start gap-2.5 text-red-200 text-xs">
              <AlertCircle size={16} className="text-red-400 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Username Input */}
            <div>
              <label className="block text-xs font-semibold text-stone-300 uppercase tracking-wider mb-1.5">
                Usuário / Login
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-stone-500">
                  <User size={16} />
                </div>
                <input
                  type="text"
                  required
                  autoFocus
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Ex: admin ou operador"
                  className="w-full bg-[#18181B] border border-stone-700/80 focus:border-[#D94B2B] focus:ring-1 focus:ring-[#D94B2B] text-stone-100 pl-10 pr-3.5 py-2.5 rounded-xl text-sm outline-none transition-all placeholder:text-stone-600"
                />
              </div>
            </div>

            {/* Password Input */}
            <div>
              <label className="block text-xs font-semibold text-stone-300 uppercase tracking-wider mb-1.5">
                Senha de Acesso
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-stone-500">
                  <KeyRound size={16} />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-[#18181B] border border-stone-700/80 focus:border-[#D94B2B] focus:ring-1 focus:ring-[#D94B2B] text-stone-100 pl-10 pr-10 py-2.5 rounded-xl text-sm outline-none transition-all placeholder:text-stone-600"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-stone-500 hover:text-stone-300 transition-colors cursor-pointer"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full mt-2 bg-[#D94B2B] hover:bg-[#c43f20] active:bg-[#b0371a] text-white font-bold py-3 px-4 rounded-xl text-sm transition-all duration-150 flex items-center justify-center gap-2 shadow-lg shadow-[#D94B2B]/20 cursor-pointer disabled:opacity-50"
            >
              {isLoading ? (
                <span>Validando acesso...</span>
              ) : (
                <>
                  <span>Entrar no Sistema</span>
                  <ArrowRight size={16} />
                </>
              )}
            </button>
          </form>

          {/* Helper / Default Credentials Notice */}
          <div className="mt-6 pt-5 border-t border-stone-800 flex flex-col items-center gap-3 text-center">
            <div className="text-xs text-stone-400 flex items-center gap-1.5">
              <Lock size={12} className="text-stone-500" />
              <span>Acesso padrão inicial: <strong>admin</strong> / <strong>admin</strong></span>
            </div>

            <button
              type="button"
              onClick={handleQuickAdminLogin}
              className="text-xs font-semibold text-[#D94B2B] hover:text-[#f06848] hover:underline cursor-pointer transition-colors"
            >
              Preencher e Entrar como Admin →
            </button>
          </div>
        </div>

        {/* Security Footer */}
        <p className="text-center text-[11px] text-stone-500 mt-6">
          © {new Date().getFullYear()} FastOrder • Acessos e permissões configurados pelo Administrador
        </p>
      </div>
    </div>
  );
};
