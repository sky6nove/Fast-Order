import React from 'react';
import { useStore } from '../context/StoreContext';
import { 
  CheckCircle2, 
  Clock, 
  ChefHat, 
  Bike, 
  Package, 
  XCircle, 
  ShoppingBag, 
  MapPin, 
  Phone, 
  Store, 
  ArrowRight,
  AlertCircle
} from 'lucide-react';

interface CustomerTrackingViewProps {
  token: string;
}

export const CustomerTrackingView: React.FC<CustomerTrackingViewProps> = ({ token }) => {
  const { orders, settings } = useStore();

  const order = orders.find((o) => o.trackingToken === token || o.id === token);

  const getStatusStep = (status: string) => {
    switch (status) {
      case 'Aguardando Pagamento':
      case 'Pago':
        return 1;
      case 'Preparando':
        return 2;
      case 'Pronto':
      case 'Saiu para Entrega':
        return 3;
      case 'Entregue':
        return 4;
      case 'Cancelado':
        return -1;
      default:
        return 1;
    }
  };

  const currentStep = order ? getStatusStep(order.status) : 0;

  return (
    <div className="min-h-screen bg-[#F8F7F5] text-stone-900 flex flex-col font-sans antialiased">
      {/* Header Banner */}
      <div className="relative bg-stone-900 text-white py-8 px-4 shadow-md overflow-hidden">
        {settings.bannerUrl && (
          <div className="absolute inset-0 z-0">
            <img 
              src={settings.bannerUrl} 
              alt={settings.nomeLoja} 
              className="w-full h-full object-cover opacity-25 filter blur-xs"
            />
          </div>
        )}
        <div className="relative z-10 max-w-2xl mx-auto flex items-center gap-4">
          {settings.logoUrl ? (
            <img src={settings.logoUrl} alt={settings.nomeLoja} className="w-14 h-14 rounded-full object-cover border-2 border-white/20 shadow-lg bg-white" />
          ) : (
            <div className="w-14 h-14 rounded-full bg-[#D94B2B] text-white flex items-center justify-center font-serif font-bold text-xl shadow-lg">
              {settings.nomeLoja.charAt(0)}
            </div>
          )}
          <div>
            <h1 className="text-xl font-serif font-bold tracking-tight text-white">{settings.nomeLoja}</h1>
            <p className="text-xs text-stone-300 flex items-center gap-1.5 mt-0.5">
              <Store size={13} className="text-[#D94B2B]" />
              <span>Acompanhamento em Tempo Real</span>
            </p>
          </div>
        </div>
      </div>

      {/* Main Content Container */}
      <div className="flex-1 max-w-2xl w-full mx-auto p-4 sm:p-6 -mt-4 z-20 space-y-6">
        {!order ? (
          <div className="bg-white rounded-2xl p-8 shadow-sm border border-stone-200 text-center space-y-4">
            <div className="w-16 h-16 bg-amber-500/10 text-amber-600 rounded-full flex items-center justify-center mx-auto border border-amber-500/20">
              <AlertCircle size={32} />
            </div>
            <h2 className="text-lg font-serif font-bold text-stone-900">Pedido não encontrado</h2>
            <p className="text-xs text-stone-600 max-w-sm mx-auto leading-relaxed">
              O link de acompanhamento pode ter expirado ou o código do pedido é inválido. Verifique o link enviado no seu WhatsApp.
            </p>
            <a 
              href={window.location.origin}
              className="inline-flex items-center gap-2 bg-[#D94B2B] hover:bg-[#b83b1e] text-white px-5 py-2.5 rounded-xl text-xs font-bold transition-all shadow-md"
            >
              <span>Voltar ao Início</span>
              <ArrowRight size={14} />
            </a>
          </div>
        ) : (
          <>
            {/* Status Card */}
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-stone-200 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-4">
                <div>
                  <span className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider">Número do Pedido</span>
                  <h2 className="text-2xl font-serif font-bold text-stone-900">#{order.senha}</h2>
                </div>
                <div className="text-right">
                  <span className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider block">Status Atual</span>
                  <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold mt-1 ${
                    order.status === 'Cancelado' ? 'bg-red-50 text-red-700 border border-red-200' :
                    order.status === 'Entregue' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                    order.status === 'Aguardando Pagamento' ? 'bg-amber-50 text-amber-800 border border-amber-300' :
                    order.status === 'Pronto' || order.status === 'Saiu para Entrega' ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                    'bg-stone-100 text-stone-700 border border-stone-200'
                  }`}>
                    {order.status === 'Cancelado' && <XCircle size={13} />}
                    {order.status === 'Entregue' && <CheckCircle2 size={13} />}
                    {order.status === 'Aguardando Pagamento' && <Clock size={13} className="text-amber-600" />}
                    {order.status === 'Pronto' && <ChefHat size={13} />}
                    {order.status === 'Saiu para Entrega' && <Bike size={13} />}
                    {order.status === 'Preparando' && <Clock size={13} />}
                    <span>{order.status}</span>
                  </span>
                </div>
              </div>

              {order.status === 'Aguardando Pagamento' && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-amber-900 text-xs flex items-center gap-2.5">
                  <Clock size={18} className="text-amber-600 shrink-0 animate-pulse" />
                  <div>
                    <span className="font-bold block">Aguardando Confirmação do Pagamento</span>
                    <span className="text-[11px] text-amber-800">
                      O pedido entrará em preparo assim que o pagamento ({order.formaPagamentoDetalhe || order.metodoPagamento}) for confirmado.
                    </span>
                  </div>
                </div>
              )}

              {order.status === 'Cancelado' ? (
                <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-center text-red-800 text-xs space-y-1">
                  <p className="font-bold">Este pedido foi cancelado.</p>
                  {order.motivoCancelamento && <p>Motivo: {order.motivoCancelamento}</p>}
                </div>
              ) : (
                /* Timeline Progress */
                <div className="py-2">
                  <div className="grid grid-cols-4 gap-2 relative">
                    <div className="absolute top-4 left-6 right-6 h-1 bg-stone-200 z-0">
                      <div 
                        className="h-full bg-emerald-500 transition-all duration-500" 
                        style={{ width: `${Math.max(0, (currentStep - 1) / 3 * 100)}%` }}
                      ></div>
                    </div>

                    {/* Step 1 */}
                    <div className="relative z-10 flex flex-col items-center text-center">
                      <div className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shadow-xs transition-colors ${
                        currentStep >= 1 ? 'bg-emerald-600 text-white ring-4 ring-emerald-100' : 'bg-stone-200 text-stone-500'
                      }`}>
                        <CheckCircle2 size={16} />
                      </div>
                      <span className="text-[11px] font-semibold text-stone-700 mt-2">Recebido</span>
                    </div>

                    {/* Step 2 */}
                    <div className="relative z-10 flex flex-col items-center text-center">
                      <div className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shadow-xs transition-colors ${
                        currentStep >= 2 ? 'bg-emerald-600 text-white ring-4 ring-emerald-100' : 'bg-stone-200 text-stone-500'
                      }`}>
                        <ChefHat size={16} />
                      </div>
                      <span className="text-[11px] font-semibold text-stone-700 mt-2">Em Preparo</span>
                    </div>

                    {/* Step 3 */}
                    <div className="relative z-10 flex flex-col items-center text-center">
                      <div className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shadow-xs transition-colors ${
                        currentStep >= 3 ? 'bg-emerald-600 text-white ring-4 ring-emerald-100' : 'bg-stone-200 text-stone-500'
                      }`}>
                        {order.tipoPedido === 'delivery' ? <Bike size={16} /> : <Package size={16} />}
                      </div>
                      <span className="text-[11px] font-semibold text-stone-700 mt-2">
                        {order.tipoPedido === 'delivery' ? 'Saiu p/ Entrega' : 'Pronto'}
                      </span>
                    </div>

                    {/* Step 4 */}
                    <div className="relative z-10 flex flex-col items-center text-center">
                      <div className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shadow-xs transition-colors ${
                        currentStep >= 4 ? 'bg-emerald-600 text-white ring-4 ring-emerald-100' : 'bg-stone-200 text-stone-500'
                      }`}>
                        <CheckCircle2 size={16} />
                      </div>
                      <span className="text-[11px] font-semibold text-stone-700 mt-2">Concluído</span>
                    </div>
                  </div>
                </div>
              )}

              <div className="bg-stone-50 rounded-xl p-3.5 text-xs text-stone-600 space-y-1.5 border border-stone-200/60">
                <div className="flex justify-between">
                  <span className="font-semibold text-stone-500">Cliente:</span>
                  <span className="font-bold text-stone-800">{order.cliente}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-semibold text-stone-500">Tipo de Pedido:</span>
                  <span className="font-medium capitalize">{order.tipoPedido === 'delivery' ? 'Entrega em Casa' : order.tipoPedido === 'retirada' ? 'Retirada na Loja' : 'Consumo no Balcão'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-semibold text-stone-500">Horário:</span>
                  <span>{order.dataCriacao}</span>
                </div>
              </div>
            </div>

            {/* Items Summary Card */}
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-stone-200 space-y-4">
              <h3 className="text-xs font-serif font-bold text-stone-900 uppercase tracking-wider flex items-center gap-2">
                <ShoppingBag size={15} className="text-[#D94B2B]" />
                <span>Itens do Pedido</span>
              </h3>

              <div className="divide-y divide-stone-100">
                {order.itens.map((item, idx) => {
                  const compSum = item.complementosSelecionados
                    ? item.complementosSelecionados.reduce((s, c) => s + c.preco, 0)
                    : 0;
                  const itemTotal = (item.precoUnitario + compSum) * item.quantidade;

                  return (
                    <div key={idx} className="py-3 first:pt-0 last:pb-0 space-y-1">
                      <div className="flex justify-between items-start text-xs font-semibold text-stone-900">
                        <span>{item.quantidade}x {item.nomeProduto}</span>
                        <span>R$ {itemTotal.toFixed(2).replace('.', ',')}</span>
                      </div>
                      {item.observacao && (
                        <p className="text-[11px] text-stone-500 italic">Obs: {item.observacao}</p>
                      )}
                      {item.complementosSelecionados && item.complementosSelecionados.length > 0 && (
                        <div className="pl-3 text-[11px] text-stone-500 space-y-0.5">
                          {item.complementosSelecionados.map((c, cIdx) => (
                            <div key={cIdx} className="flex justify-between">
                              <span>+ {c.ingredienteNome}</span>
                              {c.preco > 0 && <span>+ R$ {c.preco.toFixed(2).replace('.', ',')}</span>}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {order.complementosPedido && order.complementosPedido.length > 0 && (
                <div className="border-t border-stone-100 pt-3 space-y-1">
                  <span className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider block">Adicionais da Sacola</span>
                  {order.complementosPedido.map((cp, cpIdx) => (
                    <div key={cpIdx} className="flex justify-between text-xs text-stone-600">
                      <span>• {cp.ingredienteNome}</span>
                      <span>R$ {cp.preco.toFixed(2).replace('.', ',')}</span>
                    </div>
                  ))}
                </div>
              )}

              {order.enderecoEntrega && (
                <div className="border-t border-stone-100 pt-3 space-y-1 text-xs text-stone-600">
                  <span className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider block flex items-center gap-1">
                    <MapPin size={13} className="text-[#D94B2B]" />
                    <span>Endereço de Entrega</span>
                  </span>
                  <p className="font-medium text-stone-800">
                    {order.enderecoEntrega.rua}, {order.enderecoEntrega.numero} - {order.enderecoEntrega.bairro}
                    {order.enderecoEntrega.cidade ? `, ${order.enderecoEntrega.cidade}` : ''}
                    {order.enderecoEntrega.complemento ? ` (${order.enderecoEntrega.complemento})` : ''}
                  </p>
                  <p className="text-[11px] text-stone-500">Taxa de Entrega: R$ {order.enderecoEntrega.taxaEntrega.toFixed(2).replace('.', ',')}</p>
                </div>
              )}

              <div className="border-t border-stone-200 pt-4 space-y-2">
                <div className="flex justify-between text-xs text-stone-600">
                  <span>Forma de Pagamento:</span>
                  <span className="font-medium">{order.formaPagamentoDetalhe || order.metodoPagamento}</span>
                </div>
                <div className="flex justify-between items-center text-sm font-bold text-stone-900 pt-1 border-t border-stone-100">
                  <span>Valor Total:</span>
                  <span className="text-base text-[#D94B2B]">R$ {order.total.toFixed(2).replace('.', ',')}</span>
                </div>
              </div>
            </div>

            {/* Footer Support Info */}
            <div className="text-center pb-8 space-y-2">
              <p className="text-xs text-stone-500">Em caso de dúvidas sobre o seu pedido, entre em contato com a loja.</p>
              {settings.telefoneLoja && (
                <p className="text-xs font-bold text-stone-700 flex items-center justify-center gap-1.5">
                  <Phone size={13} className="text-[#D94B2B]" />
                  <span>{settings.telefoneLoja}</span>
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
