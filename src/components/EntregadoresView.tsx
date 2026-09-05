import React, { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { DeliveryDriver } from '../types';
import { getOperationalUrl } from '../utils/securityTokens';
import { Bike, Plus, Copy, Check, MessageSquare, Trash2, Edit2, Shield, Phone, User, QrCode, ExternalLink, RefreshCw } from 'lucide-react';

export const EntregadoresView: React.FC = () => {
  const { settings, updateSettings } = useStore();
  const drivers = settings.deliveryDrivers || [];

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDriver, setEditingDriver] = useState<DeliveryDriver | null>(null);
  const [nome, setNome] = useState('');
  const [telefone, setTelefone] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const globalEntregadorUrl = getOperationalUrl(
    'entregador',
    settings.entregadoresToken || 'ent_5b8c3a1f4e2d7f9a0c6b3e1f4d8'
  );

  const handleOpenAddModal = () => {
    setEditingDriver(null);
    setNome('');
    setTelefone('');
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (driver: DeliveryDriver) => {
    setEditingDriver(driver);
    setNome(driver.nome);
    setTelefone(driver.telefone);
    setIsModalOpen(true);
  };

  const handleSaveDriver = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim()) return;

    const currentDrivers = settings.deliveryDrivers || [];

    if (editingDriver) {
      const updated = currentDrivers.map((d) =>
        d.id === editingDriver.id ? { ...d, nome: nome.trim(), telefone: telefone.trim() } : d
      );
      updateSettings({ deliveryDrivers: updated });
    } else {
      const newDriver: DeliveryDriver = {
        id: `drv-${Date.now()}`,
        nome: nome.trim(),
        telefone: telefone.trim(),
        token: `drv_${Math.random().toString(36).substring(2, 12)}`,
        ativo: true,
      };
      updateSettings({ deliveryDrivers: [...currentDrivers, newDriver] });
    }

    setIsModalOpen(false);
  };

  const handleDeleteDriver = (id: string) => {
    if (window.confirm('Tem certeza que deseja excluir este entregador?')) {
      const updated = (settings.deliveryDrivers || []).filter((d) => d.id !== id);
      updateSettings({ deliveryDrivers: updated });
    }
  };

  const handleToggleActive = (driver: DeliveryDriver) => {
    const updated = (settings.deliveryDrivers || []).map((d) =>
      d.id === driver.id ? { ...d, ativo: !d.ativo } : d
    );
    updateSettings({ deliveryDrivers: updated });
  };

  const handleCopyLink = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleSendWhatsApp = (driver: DeliveryDriver) => {
    const link = getOperationalUrl('entregador', settings.entregadoresToken || 'ent_5b8c3a1f4e2d7f9a0c6b3e1f4d8');
    const cleanPhone = driver.telefone.replace(/\D/g, '');
    const message = encodeURIComponent(
      `Olá ${driver.nome}! 🛵💨\nAqui está o seu link seguro de acesso direto (sem senha) para o Portal de Entregas da ${settings.nomeLoja || 'Loja'}:\n\n${link}\n\nAbra este link no celular para gerenciar suas entregas, escanear QR codes e conferir rotas.`
    );
    const waUrl = cleanPhone
      ? `https://api.whatsapp.com/send?phone=55${cleanPhone}&text=${message}`
      : `https://api.whatsapp.com/send?text=${message}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  const handleRegenerateGlobalToken = () => {
    const newToken = `ent_${Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')}`;
    updateSettings({ entregadoresToken: newToken });
  };

  return (
    <div className="p-6 md:p-8 max-w-7xl mx-auto space-y-8 select-none">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-stone-200/80 shadow-2xs">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-50 text-amber-700 text-xs font-bold mb-2 border border-amber-200">
            <Bike size={14} />
            <span>Módulo Operacional de Entregas</span>
          </div>
          <h1 className="text-2xl font-serif font-bold text-stone-900 tracking-tight">Área do Entregador</h1>
          <p className="text-xs text-stone-500 mt-1 max-w-2xl">
            Cadastre os entregadores da loja, gere links seguros de acesso direto sem senha, envie o acesso para o WhatsApp e acompanhe a roteirização e confirmação de entregas em tempo real.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <a
            href={globalEntregadorUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-xl text-xs font-bold transition-all border border-stone-300"
          >
            <ExternalLink size={15} />
            <span>Abrir Portal Geral</span>
          </a>
          <button
            onClick={handleOpenAddModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#D94B2B] hover:bg-[#b83b1e] text-white rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer"
          >
            <Plus size={16} />
            <span>Novo Entregador</span>
          </button>
        </div>
      </div>

      {/* Global Portal Link Card */}
      <div className="bg-stone-900 text-stone-100 p-6 rounded-2xl shadow-md space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center border border-amber-500/30">
              <Shield size={18} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Link Seguro Global do Portal de Entregadores</h3>
              <p className="text-xs text-stone-400">Qualquer entregador autenticado com este link pode acessar o portal de entregas.</p>
            </div>
          </div>
          <button
            onClick={handleRegenerateGlobalToken}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-stone-800 hover:bg-stone-700 text-stone-300 rounded-lg text-xs font-semibold transition-colors border border-stone-700 cursor-pointer"
            title="Gerar novo token de segurança"
          >
            <RefreshCw size={13} />
            <span>Regenerar Token</span>
          </button>
        </div>
        <div className="flex items-center gap-2 bg-stone-950 p-3 rounded-xl border border-stone-800">
          <input
            type="text"
            readOnly
            value={globalEntregadorUrl}
            className="w-full bg-transparent text-xs font-mono text-amber-300 outline-none select-all"
          />
          <button
            onClick={() => handleCopyLink(globalEntregadorUrl, 'global')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-bold transition-colors shrink-0 cursor-pointer"
          >
            {copiedKey === 'global' ? <Check size={14} /> : <Copy size={14} />}
            <span>{copiedKey === 'global' ? 'Copiado!' : 'Copiar'}</span>
          </button>
        </div>
      </div>

      {/* Drivers List */}
      <div className="bg-white rounded-2xl border border-stone-200/80 shadow-2xs overflow-hidden">
        <div className="p-5 border-b border-stone-200 flex items-center justify-between">
          <h2 className="text-sm font-bold text-stone-900 flex items-center gap-2">
            <User size={16} className="text-[#D94B2B]" />
            <span>Entregadores Cadastrados ({drivers.length})</span>
          </h2>
        </div>

        {drivers.length === 0 ? (
          <div className="p-12 text-center">
            <Bike size={40} className="mx-auto text-stone-300 mb-3" />
            <p className="text-sm font-semibold text-stone-700">Nenhum entregador cadastrado</p>
            <p className="text-xs text-stone-400 mt-1 mb-4">Cadastre o primeiro entregador para gerar links diretos para o WhatsApp.</p>
            <button
              onClick={handleOpenAddModal}
              className="inline-flex items-center gap-2 px-4 py-2 bg-stone-900 text-white rounded-xl text-xs font-bold hover:bg-stone-800 transition-colors cursor-pointer"
            >
              <Plus size={15} />
              <span>Cadastrar Entregador</span>
            </button>
          </div>
        ) : (
          <div className="divide-y divide-stone-100">
            {drivers.map((driver) => {
              const driverLink = getOperationalUrl('entregador', settings.entregadoresToken || 'ent_5b8c3a1f4e2d7f9a0c6b3e1f4d8');
              return (
                <div key={driver.id} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-stone-50/60 transition-colors">
                  <div className="flex items-start gap-3.5">
                    <div className={`w-11 h-11 rounded-2xl flex items-center justify-center font-bold text-sm shrink-0 ${driver.ativo ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-stone-100 text-stone-400 border border-stone-200'}`}>
                      {driver.nome.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-bold text-stone-900">{driver.nome}</h4>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${driver.ativo ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-200 text-stone-600'}`}>
                          {driver.ativo ? 'Ativo' : 'Inativo'}
                        </span>
                      </div>
                      <p className="text-xs text-stone-500 flex items-center gap-1.5 mt-1">
                        <Phone size={12} className="text-stone-400" />
                        <span>{driver.telefone || 'Sem telefone cadastrado'}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => handleSendWhatsApp(driver)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-colors shadow-2xs cursor-pointer"
                      title="Enviar link seguro via WhatsApp"
                    >
                      <MessageSquare size={14} />
                      <span>WhatsApp</span>
                    </button>
                    <button
                      onClick={() => handleCopyLink(driverLink, driver.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-xl text-xs font-bold transition-colors border border-stone-300 cursor-pointer"
                    >
                      {copiedKey === driver.id ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                      <span>{copiedKey === driver.id ? 'Copiado!' : 'Copiar Link'}</span>
                    </button>
                    <button
                      onClick={() => handleToggleActive(driver)}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold transition-colors border cursor-pointer ${driver.ativo ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200' : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'}`}
                    >
                      {driver.ativo ? 'Desativar' : 'Ativar'}
                    </button>
                    <button
                      onClick={() => handleOpenEditModal(driver)}
                      className="p-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl transition-colors cursor-pointer"
                      title="Editar Entregador"
                    >
                      <Edit2 size={15} />
                    </button>
                    <button
                      onClick={() => handleDeleteDriver(driver.id)}
                      className="p-2 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl transition-colors cursor-pointer"
                      title="Excluir Entregador"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal Add / Edit Driver */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-stone-200 animate-in fade-in zoom-in-95 duration-200">
            <h3 className="text-lg font-serif font-bold text-stone-900 mb-1">
              {editingDriver ? 'Editar Entregador' : 'Cadastrar Novo Entregador'}
            </h3>
            <p className="text-xs text-stone-500 mb-5">
              Insira o nome e número de WhatsApp do entregador para gerar o link de acesso direto.
            </p>

            <form onSubmit={handleSaveDriver} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Nome Completo *</label>
                <input
                  type="text"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Ex: Carlos Silva"
                  className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-stone-300 focus:outline-hidden focus:border-[#D94B2B] text-stone-900 bg-stone-50 focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Número do WhatsApp (com DDD)</label>
                <input
                  type="text"
                  value={telefone}
                  onChange={(e) => setTelefone(e.target.value)}
                  placeholder="Ex: 11999887766"
                  className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-stone-300 focus:outline-hidden focus:border-[#D94B2B] text-stone-900 bg-stone-50 focus:bg-white"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-[#D94B2B] hover:bg-[#b83b1e] text-white rounded-xl text-xs font-bold transition-colors shadow-md cursor-pointer"
                >
                  {editingDriver ? 'Salvar Alterações' : 'Cadastrar Entregador'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
