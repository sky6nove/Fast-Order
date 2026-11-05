import React, { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { AppUser, SystemPermission, ManagerAlertSettings } from '../types';
import { ALL_SYSTEM_PERMISSIONS } from '../data/initialData';
import {
  Users,
  UserPlus,
  Shield,
  ShieldCheck,
  Key,
  CheckCircle2,
  XCircle,
  Edit2,
  Trash2,
  Search,
  Lock,
  Eye,
  EyeOff,
  Sliders,
  Check,
  AlertTriangle,
  UserCheck,
  Phone,
  MessageSquare,
  Bell,
  Send,
  Loader2,
  Pause,
  ShoppingBag,
  Banknote,
} from 'lucide-react';

export const UsersView: React.FC = () => {
  const { users, currentUser, settings, addUser, updateUser, deleteUser } = useStore();

  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);

  // Form State
  const [nome, setNome] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<'admin' | 'operador'>('operador');
  const [ativo, setAtivo] = useState(true);
  const [whatsapp, setWhatsapp] = useState('');
  const [alertasPausaTurno, setAlertasPausaTurno] = useState(false);
  const [alertasPausaProduto, setAlertasPausaProduto] = useState(false);
  const [alertasCancelamentoPedido, setAlertasCancelamentoPedido] = useState(false);
  const [alertasSangriaCaixa, setAlertasSangriaCaixa] = useState(false);
  const [testWaSending, setTestWaSending] = useState(false);
  const [testWaFeedback, setTestWaFeedback] = useState<string | null>(null);
  const [permissoes, setPermissoes] = useState<SystemPermission[]>([
    'dashboard',
    'orders',
    'pdv',
  ]);
  const [formError, setFormError] = useState('');

  // Open modal for new user
  const handleOpenNewUser = () => {
    setEditingUserId(null);
    setNome('');
    setUsername('');
    setPassword('');
    setShowPassword(false);
    setRole('operador');
    setAtivo(true);
    setWhatsapp('');
    setAlertasPausaTurno(false);
    setAlertasPausaProduto(false);
    setAlertasCancelamentoPedido(false);
    setAlertasSangriaCaixa(false);
    setTestWaFeedback(null);
    setPermissoes(['dashboard', 'orders', 'pdv']);
    setFormError('');
    setIsModalOpen(true);
  };

  // Open modal for editing user
  const handleOpenEditUser = (user: AppUser) => {
    setEditingUserId(user.id);
    setNome(user.nome);
    setUsername(user.username);
    setPassword(user.password);
    setShowPassword(false);
    setRole(user.role);
    setAtivo(user.ativo);
    setWhatsapp(user.whatsapp || '');
    setAlertasPausaTurno(!!user.alertasGerente?.pausaTurno);
    setAlertasPausaProduto(!!user.alertasGerente?.pausaProduto);
    setAlertasCancelamentoPedido(!!user.alertasGerente?.cancelamentoPedido);
    setAlertasSangriaCaixa(!!user.alertasGerente?.sangriaFechamentoCaixa);
    setTestWaFeedback(null);
    setPermissoes(user.permissoes || []);
    setFormError('');
    setIsModalOpen(true);
  };

  const handleTestWhatsApp = async () => {
    const cleanPhone = whatsapp.replace(/\D/g, '');
    if (cleanPhone.length < 8) {
      setTestWaFeedback('⚠️ Informe um número de WhatsApp válido com DDD para testar.');
      return;
    }
    setTestWaSending(true);
    setTestWaFeedback(null);
    try {
      const res = await fetch('/api/whatsapp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: cleanPhone,
          message: `🔔 *TESTE DE ALERTA DO GERENTE - ${settings.nomeLoja || 'FastOrder'}*\n\nOlá ${nome.trim() || username.trim()}! Se você recebeu esta mensagem, o seu WhatsApp está configurado com sucesso para receber alertas do sistema (Pausa de Turno, Pausa de Produto, Cancelamento de Pedido, etc.). ✅`,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setTestWaFeedback('✅ Alerta de teste enviado com sucesso via WhatsApp!');
      } else {
        setTestWaFeedback(`⚠️ ${data.error || 'Não foi possível disparar WhatsApp. Verifique se o WhatsApp está conectado nas Configurações.'}`);
      }
    } catch (e: any) {
      setTestWaFeedback('⚠️ Erro de rede ao disparar teste de mensagem.');
    } finally {
      setTestWaSending(false);
    }
  };

  // Toggle permission checkbox
  const handleTogglePermission = (permId: SystemPermission) => {
    setPermissoes((prev) =>
      prev.includes(permId) ? prev.filter((p) => p !== permId) : [...prev, permId]
    );
  };

  // Presets
  const applyPreset = (type: 'all' | 'none' | 'pdv' | 'cozinha' | 'garcom') => {
    if (type === 'all') {
      setPermissoes(ALL_SYSTEM_PERMISSIONS.map((p) => p.id));
    } else if (type === 'none') {
      setPermissoes([]);
    } else if (type === 'pdv') {
      setPermissoes(['dashboard', 'orders', 'pdv', 'painel', 'desempenho']);
    } else if (type === 'cozinha') {
      setPermissoes(['cozinha', 'painel', 'orders']);
    } else if (type === 'garcom') {
      setPermissoes(['pdv', 'orders', 'delivery']);
    }
  };

  // Submit form
  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanUsername = username.trim().toLowerCase();
    if (!cleanUsername) {
      setFormError('Informe o nome de usuário (login).');
      return;
    }

    if (!password.trim()) {
      setFormError('Informe a senha.');
      return;
    }

    // Check duplicate username
    const duplicate = users.find(
      (u) => u.username.toLowerCase() === cleanUsername && u.id !== editingUserId
    );
    if (duplicate) {
      setFormError('Já existe um usuário cadastrado com este login.');
      return;
    }

    // If role is admin, assign all permissions automatically
    const finalPermissions =
      role === 'admin'
        ? ALL_SYSTEM_PERMISSIONS.map((p) => p.id)
        : permissoes;

    const finalAlertasGerente: ManagerAlertSettings = {
      pausaTurno: alertasPausaTurno,
      pausaProduto: alertasPausaProduto,
      cancelamentoPedido: alertasCancelamentoPedido,
      sangriaFechamentoCaixa: alertasSangriaCaixa,
    };

    if (editingUserId) {
      updateUser(editingUserId, {
        nome: nome.trim() || cleanUsername,
        username: cleanUsername,
        password: password.trim(),
        role,
        ativo,
        whatsapp: whatsapp.trim(),
        alertasGerente: finalAlertasGerente,
        permissoes: finalPermissions,
      });
    } else {
      addUser({
        nome: nome.trim() || cleanUsername,
        username: cleanUsername,
        password: password.trim(),
        role,
        ativo,
        whatsapp: whatsapp.trim(),
        alertasGerente: finalAlertasGerente,
        permissoes: finalPermissions,
      });
    }

    setIsModalOpen(false);
  };

  // Delete user
  const handleDelete = (user: AppUser) => {
    if (user.username === 'admin') {
      alert('O usuário administrador principal padrão não pode ser excluído.');
      return;
    }

    if (window.confirm(`Tem certeza que deseja excluir o usuário "${user.nome || user.username}"?`)) {
      const ok = deleteUser(user.id);
      if (!ok) {
        alert('Não foi possível excluir este usuário.');
      }
    }
  };

  // Filtered users
  const filteredUsers = users.filter(
    (u) =>
      u.nome.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.username.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-8 select-none">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-200/80 pb-6">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-stone-900 text-white flex items-center justify-center shadow-xs">
              <Users size={22} className="text-[#D94B2B]" />
            </div>
            <div>
              <h1 className="text-2xl font-serif font-bold text-stone-900 tracking-tight">
                Usuários & Permissões
              </h1>
              <p className="text-xs text-stone-500 mt-0.5">
                Controle de acesso por usuário e liberação granular de módulos do sistema
              </p>
            </div>
          </div>
        </div>

        <button
          onClick={handleOpenNewUser}
          className="inline-flex items-center gap-2 bg-[#D94B2B] hover:bg-[#c43f20] text-white px-4 py-2.5 rounded-xl text-sm font-bold shadow-xs hover:shadow-md transition-all cursor-pointer"
        >
          <UserPlus size={16} />
          <span>Novo Usuário</span>
        </button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <div className="bg-white p-5 rounded-xl border border-stone-200/90 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">Total de Usuários</p>
            <p className="text-2xl font-bold font-serif text-stone-900 mt-0.5">{users.length}</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-stone-100 text-stone-700 flex items-center justify-center">
            <Users size={20} />
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-stone-200/90 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">Administradores</p>
            <p className="text-2xl font-bold font-serif text-stone-900 mt-0.5">
              {users.filter((u) => u.role === 'admin').length}
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-purple-50 text-purple-700 border border-purple-200 flex items-center justify-center">
            <ShieldCheck size={20} />
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-stone-200/90 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">Operadores Ativos</p>
            <p className="text-2xl font-bold font-serif text-stone-900 mt-0.5">
              {users.filter((u) => u.ativo).length}
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center">
            <UserCheck size={20} />
          </div>
        </div>
      </div>

      {/* Users List & Search */}
      <div className="bg-white rounded-xl border border-stone-200/90 shadow-2xs overflow-hidden">
        {/* Table Filter Toolbar */}
        <div className="p-4 border-b border-stone-200/80 bg-[#FAF8F5]/60 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-stone-400">
              <Search size={15} />
            </div>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por nome ou login..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-stone-200 rounded-lg focus:border-[#D94B2B] focus:ring-1 focus:ring-[#D94B2B] outline-none text-stone-800"
            />
          </div>

          <span className="text-xs text-stone-500 self-end sm:self-center font-medium">
            Exibindo {filteredUsers.length} de {users.length} usuários
          </span>
        </div>

        {/* Users Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-stone-200/80 bg-stone-50/50 text-[11px] font-semibold text-stone-500 uppercase tracking-wider">
                <th className="py-3 px-5">Usuário / Nome</th>
                <th className="py-3 px-4">WhatsApp & Alertas</th>
                <th className="py-3 px-4">Perfil</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Áreas Permitidas</th>
                <th className="py-3 px-4">Último Acesso</th>
                <th className="py-3 px-5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 text-sm">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-stone-400 text-xs">
                    Nenhum usuário encontrado com o termo buscado.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((user) => {
                  const isCurrent = currentUser?.id === user.id;
                  const isMainAdmin = user.username === 'admin';

                  return (
                    <tr key={user.id} className="hover:bg-stone-50/70 transition-colors">
                      {/* Name & Username */}
                      <td className="py-4 px-5">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-stone-900 text-white font-bold flex items-center justify-center text-xs shrink-0">
                            {user.nome ? user.nome.charAt(0).toUpperCase() : user.username.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-stone-900">{user.nome || user.username}</span>
                              {isCurrent && (
                                <span className="text-[10px] bg-stone-100 text-stone-600 font-semibold px-2 py-0.5 rounded-full border border-stone-200">
                                  Você
                                </span>
                              )}
                            </div>
                            <span className="text-xs text-stone-500 font-mono">@{user.username}</span>
                          </div>
                        </div>
                      </td>

                      {/* WhatsApp & Alertas do Gerente */}
                      <td className="py-4 px-4">
                        {user.whatsapp ? (
                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                              <Phone size={12} className="text-emerald-600 shrink-0" />
                              <span>{user.whatsapp}</span>
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {user.alertasGerente?.pausaTurno && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-amber-100 text-amber-900 border border-amber-200" title="Alerta de Pausa do Turno">
                                  ⏸️ Turno
                                </span>
                              )}
                              {user.alertasGerente?.pausaProduto && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-orange-100 text-orange-900 border border-orange-200" title="Alerta de Pausa de Produto">
                                  🍔 Produto
                                </span>
                              )}
                              {user.alertasGerente?.cancelamentoPedido && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-red-100 text-red-900 border border-red-200" title="Alerta de Cancelamento de Pedido">
                                  ❌ Cancelamento
                                </span>
                              )}
                              {user.alertasGerente?.sangriaFechamentoCaixa && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-emerald-100 text-emerald-900 border border-emerald-200" title="Alerta de Sangria/Caixa">
                                  💵 Caixa
                                </span>
                              )}
                              {!user.alertasGerente?.pausaTurno && !user.alertasGerente?.pausaProduto && !user.alertasGerente?.cancelamentoPedido && !user.alertasGerente?.sangriaFechamentoCaixa && (
                                <span className="text-[10px] text-stone-400 italic">Sem alertas ativos</span>
                              )}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-stone-400 italic">Sem WhatsApp</span>
                        )}
                      </td>

                      {/* Role */}
                      <td className="py-4 px-4">
                        {user.role === 'admin' ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-purple-100 text-purple-800 border border-purple-200">
                            <Shield size={12} />
                            Administrador
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-stone-100 text-stone-700 border border-stone-200">
                            <Sliders size={12} />
                            Operador
                          </span>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-4 px-4">
                        {user.ativo ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                            <CheckCircle2 size={14} />
                            Ativo
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-stone-400">
                            <XCircle size={14} />
                            Inativo
                          </span>
                        )}
                      </td>

                      {/* Permissões */}
                      <td className="py-4 px-4">
                        {user.role === 'admin' ? (
                          <span className="text-xs font-semibold text-stone-600 bg-stone-100 px-2 py-1 rounded-md border border-stone-200">
                            Acesso Completo (Todas as Áreas)
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1 max-w-xs">
                            {user.permissoes && user.permissoes.length > 0 ? (
                              user.permissoes.map((p) => {
                                const permInfo = ALL_SYSTEM_PERMISSIONS.find((sp) => sp.id === p);
                                return (
                                  <span
                                    key={p}
                                    className="text-[10px] font-semibold bg-stone-100 text-stone-700 px-1.5 py-0.5 rounded border border-stone-200"
                                  >
                                    {permInfo ? permInfo.label : p}
                                  </span>
                                );
                              })
                            ) : (
                              <span className="text-xs text-red-500 font-semibold">Nenhuma área liberada</span>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Last Access */}
                      <td className="py-4 px-4 text-xs text-stone-500">
                        {user.ultimoAcesso || 'Nunca acessou'}
                      </td>

                      {/* Actions */}
                      <td className="py-4 px-5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => handleOpenEditUser(user)}
                            className="p-1.5 text-stone-600 hover:text-stone-900 hover:bg-stone-100 rounded-lg transition-colors cursor-pointer"
                            title="Editar usuário e permissões"
                          >
                            <Edit2 size={16} />
                          </button>

                          {!isMainAdmin && (
                            <button
                              onClick={() => handleDelete(user)}
                              className="p-1.5 text-red-600 hover:text-red-800 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                              title="Excluir usuário"
                            >
                              <Trash2 size={16} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Create / Edit User */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full border border-stone-200 shadow-2xl overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="p-6 border-b border-stone-200 bg-[#FAF8F5]/80 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-serif font-bold text-stone-900">
                  {editingUserId ? 'Editar Usuário & Permissões' : 'Cadastrar Novo Usuário'}
                </h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  Defina o login, senha e selecione as áreas do sistema que estarão acessíveis.
                </p>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-stone-400 hover:text-stone-700 p-1 rounded-lg hover:bg-stone-200/60 transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSave} className="p-6 space-y-6">
              {formError && (
                <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl flex items-center gap-2 text-xs text-red-700">
                  <AlertTriangle size={16} className="shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Basic Details Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Nome Completo */}
                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    Nome Completo / Identificação
                  </label>
                  <input
                    type="text"
                    required
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    placeholder="Ex: Carlos (Balcão/Caixa)"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-200 rounded-xl focus:border-[#D94B2B] focus:ring-1 focus:ring-[#D94B2B] outline-none"
                  />
                </div>

                {/* Nome de Usuário / Login */}
                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    Nome de Usuário (Login)
                  </label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Ex: caixa1"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-200 rounded-xl focus:border-[#D94B2B] focus:ring-1 focus:ring-[#D94B2B] outline-none font-mono"
                  />
                </div>

                {/* Senha */}
                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    Senha de Acesso
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-white border border-stone-200 rounded-xl focus:border-[#D94B2B] focus:ring-1 focus:ring-[#D94B2B] outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute inset-y-0 right-0 pr-3 flex items-center text-stone-400 hover:text-stone-600 cursor-pointer"
                      tabIndex={-1}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                {/* Perfil / Role */}
                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    Tipo de Perfil
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as 'admin' | 'operador')}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-200 rounded-xl focus:border-[#D94B2B] focus:ring-1 focus:ring-[#D94B2B] outline-none"
                  >
                    <option value="operador">Operador (Acessos selecionados por Checkbox)</option>
                    <option value="admin">Administrador Geral (Acesso Total)</option>
                  </select>
                </div>
              </div>

              {/* Status Toggle */}
              <div className="flex items-center gap-3 p-3 bg-stone-50 border border-stone-200 rounded-xl">
                <input
                  type="checkbox"
                  id="user-status-active"
                  checked={ativo}
                  onChange={(e) => setAtivo(e.target.checked)}
                  className="w-4 h-4 text-[#D94B2B] rounded border-stone-300 focus:ring-[#D94B2B] cursor-pointer"
                />
                <label htmlFor="user-status-active" className="text-xs font-bold text-stone-800 cursor-pointer">
                  Usuário Ativo (Pode fazer login no sistema)
                </label>
              </div>

              {/* WhatsApp & Alertas do Gerente */}
              <div className="p-4 bg-amber-50/50 border border-amber-200/90 rounded-2xl space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-amber-200/60 pb-2.5">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                      <Phone size={16} />
                    </div>
                    <div>
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-amber-950">
                        Número de WhatsApp & Alertas do Gerente
                      </h4>
                      <p className="text-[11px] text-amber-900/80">
                        Notificações operacionais automáticas enviadas para o WhatsApp deste usuário.
                      </p>
                    </div>
                  </div>

                  {whatsapp.trim().length >= 8 && (
                    <button
                      type="button"
                      onClick={handleTestWhatsApp}
                      disabled={testWaSending}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11px] font-bold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs shrink-0"
                    >
                      {testWaSending ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />}
                      <span>{testWaSending ? 'Enviando...' : 'Testar WhatsApp'}</span>
                    </button>
                  )}
                </div>

                {testWaFeedback && (
                  <div className={`p-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                    testWaFeedback.startsWith('✅')
                      ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                      : 'bg-amber-100 text-amber-950 border border-amber-300'
                  }`}>
                    <span>{testWaFeedback}</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    Número de WhatsApp (com DDD)
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-stone-400">
                      <Phone size={14} className="text-emerald-600" />
                    </div>
                    <input
                      type="tel"
                      value={whatsapp}
                      onChange={(e) => setWhatsapp(e.target.value)}
                      placeholder="Ex: (11) 99999-9999 ou 11999999999"
                      className="w-full pl-9 pr-3.5 py-2 text-sm bg-white border border-stone-200 rounded-xl focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 outline-none text-stone-900 font-mono"
                    />
                  </div>
                  <p className="text-[10px] text-stone-500 mt-1">
                    Cadastre o telefone do gerente/administrador. Os eventos marcados abaixo serão disparados para este número.
                  </p>
                </div>

                {/* Checkboxes de Alertas */}
                <div className="space-y-2 pt-1">
                  <span className="text-xs font-bold text-stone-800 uppercase tracking-wider block">
                    Eventos para Alerta no WhatsApp:
                  </span>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {/* 1. Pausa de Turno */}
                    <label className={`p-2.5 rounded-xl border flex items-start gap-2.5 transition-all cursor-pointer ${
                      alertasPausaTurno ? 'bg-amber-100/70 border-amber-400 text-amber-950 font-medium' : 'bg-white border-stone-200 text-stone-700'
                    }`}>
                      <input
                        type="checkbox"
                        checked={alertasPausaTurno}
                        onChange={(e) => setAlertasPausaTurno(e.target.checked)}
                        className="mt-0.5 w-4 h-4 text-[#D94B2B] rounded border-stone-300 focus:ring-[#D94B2B] cursor-pointer"
                      />
                      <div className="text-xs">
                        <span className="font-bold flex items-center gap-1 text-stone-900">
                          <span>⏸️</span> Pausa de Turno
                        </span>
                        <span className="text-[10px] text-stone-500 block leading-tight mt-0.5">
                          Alerta imediato quando o turno for pausado (15m, 30m, 1h, etc.) ou reaberto no PDV.
                        </span>
                      </div>
                    </label>

                    {/* 2. Pausa de Produto */}
                    <label className={`p-2.5 rounded-xl border flex items-start gap-2.5 transition-all cursor-pointer ${
                      alertasPausaProduto ? 'bg-amber-100/70 border-amber-400 text-amber-950 font-medium' : 'bg-white border-stone-200 text-stone-700'
                    }`}>
                      <input
                        type="checkbox"
                        checked={alertasPausaProduto}
                        onChange={(e) => setAlertasPausaProduto(e.target.checked)}
                        className="mt-0.5 w-4 h-4 text-[#D94B2B] rounded border-stone-300 focus:ring-[#D94B2B] cursor-pointer"
                      />
                      <div className="text-xs">
                        <span className="font-bold flex items-center gap-1 text-stone-900">
                          <span>🍔</span> Pausa de Produto
                        </span>
                        <span className="text-[10px] text-stone-500 block leading-tight mt-0.5">
                          Alerta quando algum item for pausado/esgotado no cardápio ou reativado.
                        </span>
                      </div>
                    </label>

                    {/* 3. Cancelamento de Pedido */}
                    <label className={`p-2.5 rounded-xl border flex items-start gap-2.5 transition-all cursor-pointer ${
                      alertasCancelamentoPedido ? 'bg-red-50 border-red-300 text-red-950 font-medium' : 'bg-white border-stone-200 text-stone-700'
                    }`}>
                      <input
                        type="checkbox"
                        checked={alertasCancelamentoPedido}
                        onChange={(e) => setAlertasCancelamentoPedido(e.target.checked)}
                        className="mt-0.5 w-4 h-4 text-[#D94B2B] rounded border-stone-300 focus:ring-[#D94B2B] cursor-pointer"
                      />
                      <div className="text-xs">
                        <span className="font-bold flex items-center gap-1 text-stone-900">
                          <span>❌</span> Cancelamento de Pedido
                        </span>
                        <span className="text-[10px] text-stone-500 block leading-tight mt-0.5">
                          Alerta quando um pedido for cancelado ou recusado pela equipe.
                        </span>
                      </div>
                    </label>

                    {/* 4. Sangria / Fechamento de Caixa */}
                    <label className={`p-2.5 rounded-xl border flex items-start gap-2.5 transition-all cursor-pointer ${
                      alertasSangriaCaixa ? 'bg-emerald-50 border-emerald-300 text-emerald-950 font-medium' : 'bg-white border-stone-200 text-stone-700'
                    }`}>
                      <input
                        type="checkbox"
                        checked={alertasSangriaCaixa}
                        onChange={(e) => setAlertasSangriaCaixa(e.target.checked)}
                        className="mt-0.5 w-4 h-4 text-[#D94B2B] rounded border-stone-300 focus:ring-[#D94B2B] cursor-pointer"
                      />
                      <div className="text-xs">
                        <span className="font-bold flex items-center gap-1 text-stone-900">
                          <span>💵</span> Sangria & Fechamento
                        </span>
                        <span className="text-[10px] text-stone-500 block leading-tight mt-0.5">
                          Alerta em movimentações de dinheiro ou fechamento de turno do caixa.
                        </span>
                      </div>
                    </label>
                  </div>
                </div>
              </div>

              {/* Checkboxes de Permissões */}
              <div className="space-y-4 pt-2 border-t border-stone-200">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-serif font-bold text-stone-900">
                      Liberação de Áreas & Telas do Sistema
                    </h4>
                    <p className="text-xs text-stone-500">
                      {role === 'admin'
                        ? 'Como Administrador, este usuário possui acesso irrestrito a todas as telas.'
                        : 'Marque as caixas das telas que este operador terá permissão de visualizar e entrar.'}
                    </p>
                  </div>

                  {role !== 'admin' && (
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => applyPreset('all')}
                        className="px-2 py-1 text-[11px] font-semibold bg-stone-100 hover:bg-stone-200 text-stone-700 rounded border border-stone-200 cursor-pointer"
                      >
                        Todos
                      </button>
                      <button
                        type="button"
                        onClick={() => applyPreset('pdv')}
                        className="px-2 py-1 text-[11px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded border border-emerald-200 cursor-pointer"
                      >
                        Caixa / PDV
                      </button>
                      <button
                        type="button"
                        onClick={() => applyPreset('cozinha')}
                        className="px-2 py-1 text-[11px] font-semibold bg-orange-50 hover:bg-orange-100 text-orange-800 rounded border border-orange-200 cursor-pointer"
                      >
                        Cozinha
                      </button>
                      <button
                        type="button"
                        onClick={() => applyPreset('none')}
                        className="px-2 py-1 text-[11px] font-semibold bg-stone-100 hover:bg-stone-200 text-stone-600 rounded border border-stone-200 cursor-pointer"
                      >
                        Limpar
                      </button>
                    </div>
                  )}
                </div>

                {/* Section 1: Painel Administrativo */}
                <div className="space-y-2">
                  <p className="text-[11px] font-bold text-stone-500 uppercase tracking-wider">
                    Menu Administrativo & Gestão
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {ALL_SYSTEM_PERMISSIONS.filter((p) => p.area === 'admin').map((perm) => {
                      const isChecked = role === 'admin' || permissoes.includes(perm.id);
                      return (
                        <label
                          key={perm.id}
                          className={`flex items-start gap-2.5 p-3 rounded-xl border transition-all cursor-pointer ${
                            isChecked
                              ? 'bg-amber-50/40 border-amber-300/80 text-stone-900'
                              : 'bg-stone-50/50 border-stone-200 text-stone-600 hover:bg-stone-100/50'
                          } ${role === 'admin' ? 'opacity-75 pointer-events-none' : ''}`}
                        >
                          <input
                            type="checkbox"
                            disabled={role === 'admin'}
                            checked={isChecked}
                            onChange={() => handleTogglePermission(perm.id)}
                            className="mt-0.5 w-4 h-4 text-[#D94B2B] rounded border-stone-300 focus:ring-[#D94B2B] cursor-pointer"
                          />
                          <div>
                            <span className="block text-xs font-bold text-stone-900">{perm.label}</span>
                            <span className="block text-[11px] text-stone-500">{perm.descricao}</span>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Section 2: Telas Operacionais & Terminais */}
                <div className="space-y-2 pt-2">
                  <p className="text-[11px] font-bold text-stone-500 uppercase tracking-wider">
                    Visões Operacionais & Terminais
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {ALL_SYSTEM_PERMISSIONS.filter((p) => p.area === 'operacional').map((perm) => {
                      const isChecked = role === 'admin' || permissoes.includes(perm.id);
                      return (
                        <label
                          key={perm.id}
                          className={`flex items-start gap-2.5 p-3 rounded-xl border transition-all cursor-pointer ${
                            isChecked
                              ? 'bg-emerald-50/40 border-emerald-300/80 text-stone-900'
                              : 'bg-stone-50/50 border-stone-200 text-stone-600 hover:bg-stone-100/50'
                          } ${role === 'admin' ? 'opacity-75 pointer-events-none' : ''}`}
                        >
                          <input
                            type="checkbox"
                            disabled={role === 'admin'}
                            checked={isChecked}
                            onChange={() => handleTogglePermission(perm.id)}
                            className="mt-0.5 w-4 h-4 text-[#D94B2B] rounded border-stone-300 focus:ring-[#D94B2B] cursor-pointer"
                          />
                          <div>
                            <span className="block text-xs font-bold text-stone-900">{perm.label}</span>
                            <span className="block text-[11px] text-stone-500">{perm.descricao}</span>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Modal Actions */}
              <div className="pt-4 border-t border-stone-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 text-xs font-bold text-stone-600 hover:text-stone-900 hover:bg-stone-100 rounded-xl transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 text-xs font-bold bg-[#D94B2B] hover:bg-[#c43f20] text-white rounded-xl shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Check size={16} />
                  <span>Salvar Usuário</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
