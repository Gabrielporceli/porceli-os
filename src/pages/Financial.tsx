import { Card } from "@/components/ui/card";
import { LiquidGlassButton } from "@/components/ui/liquid-glass-button";
import { Badge } from "@/components/ui/badge";
import { Add as Plus, ArrowDown2, ArrowRight2, DollarCircle, TrendDown, TrendUp, Warning2, Trash} from 'iconsax-react';
import { FinancialKPIs } from "@/components/Financial/FinancialKPIs";
import { FinancialHeader } from "@/components/Financial/FinancialHeader";
import { ExpenseModal } from "@/components/Financial/ExpenseModal";
import { ProjectionChart } from "@/components/Financial/ProjectionChart";
import { useClients } from "@/hooks/useClients";
import { useContracts } from "@/hooks/useContracts";
import { useExpenses } from "@/hooks/useExpenses";
import { useFinancialEntries } from "@/hooks/useFinancialEntries";
import { DeleteExpenseDialog } from "@/components/Financial/DeleteExpenseDialog";
import { RenegotiationModal } from "@/components/Financial/RenegotiationModal";
import { useState, useMemo, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { PageLoader } from "@/components/ui/PageLoader";
import { usePageReady } from "@/hooks/usePageReady";
import { motion } from "framer-motion";
import { PillTabs } from "@/components/ui/pill-tabs";
import { useIsMobile } from "@/hooks/use-mobile";

export default function Financial() {
  const isMobile = useIsMobile();
  const { data: clients = [] } = useClients();
  const { data: contracts = [], refetch } = useContracts();
  const { expenses, createExpense, payExpense, deleteExpense, isLoading: expensesLoading, isPaying, isDeleting } = useExpenses();
  const { financialEntries, financialEntriesLoading, markAsPaid, isMarkingAsPaid, generateMissingEntries, isGeneratingEntries } = useFinancialEntries();

  // Add state for the delete confirmation modal
  const [deleteExpenseDialog, setDeleteExpenseDialog] = useState<{
    open: boolean;
    expenseId: string;
    expenseDescription: string;
  }>({
    open: false,
    expenseId: "",
    expenseDescription: ""
  });

  // Filtros de status — padrão "Mês Atual" ao abrir a página.
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'paid' | 'currentMonth'>('currentMonth');

  // Filtro de despesas
  const [expenseFilter, setExpenseFilter] = useState<'all' | 'currentMonth'>('currentMonth');

  const queryClient = useQueryClient();
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [expandedOverdueClients, setExpandedOverdueClients] = useState<string[]>([]);
  const [renegotiating, setRenegotiating] = useState<{ clientName: string; clientId: string; entries: any[] } | null>(null);

  const toggleOverdueClient = (clientName: string) => {
    setExpandedOverdueClients(prev =>
      prev.includes(clientName) ? prev.filter(n => n !== clientName) : [...prev, clientName]
    );
  };

  useEffect(() => {
    const onFocus = () => {
      refetch();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refetch]);

  const isReady = usePageReady(expensesLoading || financialEntriesLoading);
  if (!isReady) return <PageLoader />;

  // Calculate monthly revenue from active contracts
  const monthlyRevenue = contracts
    .filter(contract => contract.status === 'active')
    .reduce((total, contract) => total + (contract.monthly_value || 0), 0);

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL'
    }).format(value);
  };

  // Função para formatar data sem problemas de timezone
  const formatDateBR = (dateString: string) => {
    // Para datas no formato 'YYYY-MM-DD', formate diretamente sem conversão de timezone
    const dateParts = dateString.split('-');
    const day = dateParts[2];
    const month = dateParts[1];
    const year = dateParts[0];

    return `${day}/${month}/${year}`;
  };

  // Função para criar data local a partir de string YYYY-MM-DD sem problemas de timezone
  const parseLocalDate = (dateString: string) => {
    const dateParts = dateString.split('-');
    const year = parseInt(dateParts[0]);
    const month = parseInt(dateParts[1]) - 1; // JavaScript months are 0-indexed
    const day = parseInt(dateParts[2]);

    return new Date(year, month, day);
  };

  // Filtro correto para contratos e clientes elegíveis para o gráfico
  const contratosElegiveis = contracts.filter(contract => {
    // Contrato deve ser 'active' ou 'expiring'
    const statusContrato = contract.status;
    if (statusContrato !== 'active' && statusContrato !== 'expiring') return false;
    // Cliente deve existir e estar 'Ativo' ou 'A vencer'
    const cliente = contract.client;
    if (!cliente) return false;
    const tags = (cliente.tags || []);
    // Normaliza para evitar problemas de maiúsculas/minúsculas
    const tagsLower = tags.map(t => t.toLowerCase());
    if (!tagsLower.includes('ativo'.toLowerCase()) && !tagsLower.includes('a vencer'.toLowerCase())) return false;
    // Precisa ter valores essenciais
    return contract.monthly_value && contract.start_date && contract.end_date && cliente.payment_day;
  });

  // Nova lógica de projeção mensal
  const contractProjections = contratosElegiveis.map(contract => {
    const start = parseLocalDate(contract.start_date);
    const end = parseLocalDate(contract.end_date);
    const paymentDay = Number(contract.client.payment_day);
    // Lógica do primeiro pagamento
    let firstPaymentDate = new Date(start);
    if (start.getDate() >= paymentDay) {
      // Se começou depois ou no dia do pagamento, só paga no mês seguinte
      firstPaymentDate.setMonth(firstPaymentDate.getMonth() + 1);
    }
    firstPaymentDate.setDate(paymentDay);
    // Corrige se o dia não existe no mês
    if (firstPaymentDate.getDate() !== paymentDay) {
      // Ex: pagamento dia 31 em fevereiro
      firstPaymentDate.setDate(0); // último dia do mês
    }
    // Calcula todos os meses de pagamento dentro da vigência
    let durationInMonths = 0;
    let paymentDate = new Date(firstPaymentDate);
    while (paymentDate <= end) {
      if (paymentDate >= firstPaymentDate && paymentDate <= end) {
        durationInMonths++;
      }
      paymentDate = new Date(paymentDate.getFullYear(), paymentDate.getMonth() + 1, paymentDay);
      // Corrige se o dia não existe no mês
      if (paymentDate.getDate() !== paymentDay) {
        paymentDate.setDate(0);
      }
    }
    return {
      clientName: contract.client.company || 'Cliente não encontrado',
      monthlyValue: Number(contract.monthly_value),
      durationInMonths,
      startMonth: `${firstPaymentDate.getFullYear()}-${String(firstPaymentDate.getMonth() + 1).padStart(2, '0')}`,
    };
  });

  // Número correto de contratos ativos (status active ou expiring e com data de fim ainda vigente)
  const todayForContracts = new Date();
  todayForContracts.setHours(0, 0, 0, 0);
  const thisYear = todayForContracts.getFullYear();
  const activeContractsCount = contracts.filter(c => {
    if (c.status !== 'active' && c.status !== 'expiring') return false;
    if (!c.end_date) return false;
    const end = parseLocalDate(c.end_date);
    return end >= todayForContracts;
  }).length;

  // Total do ano corrente usando os financial_entries reais (para alinhar com o dashboard)
  const total2026FromEntries = financialEntries
    .filter((entry: any) => {
      if (!entry?.due_date) return false;
      if (entry?.status !== 'paid' && entry?.status !== 'pending') return false;
      const d = parseLocalDate(entry.due_date);
      return d.getFullYear() === thisYear;
    })
    .reduce((sum: number, entry: any) => sum + (Number(entry.amount) || 0), 0);

  // Totais mensais reais (a partir das faturas) — fonte da verdade para o gráfico,
  // garantindo que a curva bata exatamente com os lançamentos financeiros.
  const monthlyData2026 = (() => {
    const totals = Array(12).fill(0);
    for (const entry of financialEntries as any[]) {
      if (!entry?.due_date) continue;
      if (entry?.status !== 'paid' && entry?.status !== 'pending') continue;
      const d = parseLocalDate(entry.due_date);
      if (d.getFullYear() !== thisYear) continue;
      totals[d.getMonth()] += Number(entry.amount) || 0;
    }
    return totals.map((value, i) => {
      const name = new Date(thisYear, i, 1).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
      return { period: name.charAt(0).toUpperCase() + name.slice(1), value };
    });
  })();

  const handleAddExpense = (expenseData: any) => {
    console.log('DEBUG - Dados recebidos para despesa:', expenseData);

    if (!expenseData.description || !expenseData.amount || isNaN(expenseData.amount) || expenseData.amount <= 0 || !expenseData.category || !expenseData.date) {
      console.error('Dados inválidos para despesa:', expenseData);
      return;
    }

    const expense = {
      description: expenseData.description,
      amount: expenseData.amount,
      category: expenseData.category,
      date: expenseData.date,
      status: 'pending',
      type: 'expense',
      is_recurring: expenseData.is_recurring || false,
      recurrence_type: expenseData.recurrence_type
    };

    console.log('DEBUG - Criando despesa:', expense);
    createExpense(expense);
  };

  const handleMarkAsPaid = async (entryId: string) => {
    await markAsPaid(entryId);
  };

  const handlePayExpense = (expenseId: string) => {
    console.log('DEBUG - Pagando despesa:', expenseId);
    payExpense(expenseId);
  };



  const handleDeleteExpense = (expenseId: string, expenseDescription: string) => {
    setDeleteExpenseDialog({
      open: true,
      expenseId,
      expenseDescription
    });
  };

  const confirmDeleteExpense = () => {
    console.log('DEBUG - Excluindo despesa:', deleteExpenseDialog.expenseId);
    deleteExpense(deleteExpenseDialog.expenseId);
    setDeleteExpenseDialog({
      open: false,
      expenseId: "",
      expenseDescription: ""
    });
  };



  // Filtrar lançamentos financeiros conforme status
  const now = new Date();
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();

  // Função para determinar status visual
  const getStatusTag = (entry: any) => {
    if (entry.status === 'paid') {
      return { label: 'Pago', color: 'bg-green-600' };
    }
    // Se está pendente e a data de vencimento é anterior ao dia atual, está em atraso
    const dueDate = parseLocalDate(entry.due_date);
    const today = new Date();
    today.setHours(0, 0, 0, 0); // Reset time for comparison
    dueDate.setHours(0, 0, 0, 0);

    if (entry.status === 'pending' && dueDate < today) {
      return { label: 'Em atraso', color: 'bg-red-600' };
    }
    return { label: 'Em aberto', color: 'bg-yellow-600' };
  };

  // Separar lançamentos em atraso dos demais (sem esconder lançamentos legítimos do banco)
  const overdueEntries = financialEntries.filter((entry: any) => getStatusTag(entry).label === 'Em atraso');

  const normalEntries = financialEntries.filter((entry: any) => getStatusTag(entry).label !== 'Em atraso').filter((entry: any) => {
    if (statusFilter === 'all') return true;
    if (statusFilter === 'currentMonth') {
      const d = parseLocalDate(entry.due_date);
      return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
    }
    return entry.status === statusFilter;
  });

  // Cálculo dos KPIs

  // Previsão do Mês: TODOS os boletos (pagos + pendentes) com vencimento no
  // mês atual — quanto o mês inteiro vale, não só o que já entrou.
  const previsaoMes = financialEntries
    .filter(entry => {
      const d = parseLocalDate(entry.due_date);
      return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
    })
    .reduce((sum, entry) => sum + Number(entry.amount), 0);

  const receitasMes = financialEntries
    .filter(entry => {
      const d = parseLocalDate(entry.due_date);
      return entry.status === 'paid' && d.getMonth() === currentMonth && d.getFullYear() === currentYear;
    })
    .reduce((sum, entry) => sum + Number(entry.amount), 0);

  const despesasMes = expenses
    .filter(e => {
      const d = parseLocalDate(e.date);
      return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
    })
    .reduce((sum, e) => sum + Number(e.amount), 0);

  const lucroMes = receitasMes - despesasMes;



  return (
    <div className="space-y-6 md:space-y-8 animate-fade-in">
      <FinancialHeader
        onNewTransaction={() => setIsExpenseModalOpen(true)}
        onSync={() => generateMissingEntries()}
        isSyncing={isGeneratingEntries}
      />

      <ExpenseModal
        onAddExpense={handleAddExpense}
        open={isExpenseModalOpen}
        onOpenChange={setIsExpenseModalOpen}
      />

      <FinancialKPIs
        previsaoMes={previsaoMes}
        receitasMes={receitasMes}
        despesasMes={despesasMes}
        lucroMes={lucroMes}
      />

      {/* Pagamentos em Atraso */}
      {overdueEntries.length > 0 && (
        <Card className="surface-flat overflow-hidden">
          <div className="p-4 sm:p-6 border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-semibold text-white tracking-tight">Pagamentos em Atraso</h3>
              <p className="text-white/50 text-sm mt-0.5">{overdueEntries.length} {overdueEntries.length === 1 ? 'fatura' : 'faturas'}</p>
            </div>
            <span className="text-red-500 font-semibold text-lg sm:text-2xl">
              {formatCurrency(overdueEntries.reduce((sum: number, e: any) => sum + Number(e.amount), 0))}
            </span>
          </div>

          <div className="divide-y divide-white/[0.06]">
            {(() => {
              const groups = overdueEntries.reduce((acc: Record<string, typeof overdueEntries>, entry: any) => {
                const key = entry.name;
                if (!acc[key]) acc[key] = [];
                acc[key].push(entry);
                return acc;
              }, {});

              return Object.entries(groups).map(([clientName, entries]: [string, any[]]) => {
                const totalAmount = entries.reduce((sum: number, e: any) => sum + Number(e.amount), 0);
                const isExpanded = expandedOverdueClients.includes(clientName);
                return (
                  <div key={clientName} className="hover:bg-white/[0.03] transition-all duration-300 group">
                    {/* Linha do cliente — clicável */}
                    <div
                      className="p-4 sm:p-6 cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      onClick={() => toggleOverdueClient(clientName)}
                    >
                      <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                        <div className="flex-shrink-0">
                          {isExpanded
                            ? <ArrowDown2 className="w-5 h-5 text-white/50 group-hover:text-primary transition-colors" />
                            : <ArrowRight2 className="w-5 h-5 text-white/50 group-hover:text-primary transition-colors" />
                          }
                        </div>
                        <h4 className="text-white font-semibold text-sm truncate">{clientName}</h4>
                        <span className="text-xs text-white/50 bg-white/[0.06] px-2 py-0.5 rounded-full shrink-0">
                          {entries.length} {entries.length === 1 ? 'fatura' : 'faturas'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between sm:flex-col sm:items-end gap-1 pl-8 sm:pl-0">
                        <motion.div>
                          <button type="button" onClick={(e) => { e.stopPropagation(); const clientId = entries[0]?.client_id ?? ""; setRenegotiating({ clientName, clientId, entries }); }} className="acao-vidro">Renegociar</button>
                        </motion.div>
                        <span className="text-red-500 font-semibold text-sm">{formatCurrency(totalAmount)}</span>
                      </div>
                    </div>

                    {/* Faturas individuais — visíveis só quando expandido */}
                    {isExpanded && (
                      <div className="px-2 sm:px-6 pb-6 pt-0">
                        <div className="bg-white/[0.03] border border-white/[0.06] rounded-2xl overflow-hidden">
                          {entries.map((entry: any, i: number) => (
                            <div
                              key={entry.id}
                              className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 sm:px-6 py-4 hover:bg-white/[0.03] transition-all duration-300 ${i > 0 ? 'border-t border-white/[0.06]' : ''}`}
                            >
                              <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
                                <div>
                                  <p className="text-white/50 text-[11px] uppercase font-black tracking-widest mb-1">Referência</p>
                                  <p className="text-sm font-medium text-white/70">{entry.reference}</p>
                                </div>
                                <div>
                                  <p className="text-white/50 text-[11px] uppercase font-black tracking-widest mb-1">Vencimento</p>
                                  <p className="text-sm font-medium text-white/70">{formatDateBR(entry.due_date)}</p>
                                </div>
                                <div>
                                  <p className="text-white/50 text-[11px] uppercase font-black tracking-widest mb-1">Valor</p>
                                  <p className="text-sm font-semibold text-white">{formatCurrency(Number(entry.amount))}</p>
                                </div>
                              </div>
                              <motion.div>
                                <button type="button" onClick={() => handleMarkAsPaid(entry.id)} disabled={isMarkingAsPaid} className="acao-vidro">Confirmar</button>
                              </motion.div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              });
            })()}
          </div>
        </Card>
      )}

      {/* Lançamentos Financeiros */}
      <Card className="surface-flat overflow-hidden">
        <div className="p-6 border-b border-white/[0.06] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h3 className="text-lg font-semibold text-white tracking-tight">Lançamentos Financeiros</h3>
            <p className="text-white/50 text-sm mt-1">Todos os lançamentos do sistema</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <PillTabs
              fill={isMobile}
              className={isMobile ? "w-full" : undefined}
              items={[
                { value: 'all', label: 'Todos' },
                { value: 'pending', label: 'Em Aberto' },
                { value: 'paid', label: 'Pagos' },
                { value: 'currentMonth', label: 'Mês Atual' },
              ]}
              value={statusFilter}
              onChange={(v) => setStatusFilter(v as any)}
            />
          </div>
        </div>
          {financialEntriesLoading ? (
            <div className="text-center py-8">
              <img src="/logo.png" alt="Carregando" className="logo-respirando mx-auto mb-4 h-12 w-12 object-contain" />
              <p className="text-white/50">Carregando lançamentos...</p>
            </div>
          ) : normalEntries.length === 0 ? (
            <div className="text-center py-8">
              <TrendDown className="w-16 h-16 text-white/50 mx-auto mb-4" />
              <p className="text-white/50">Nenhum lançamento encontrado</p>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06] lista-limitada">
              {normalEntries.map((entry) => {
                const statusTag = getStatusTag(entry);
                return (
                  <div key={entry.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 sm:gap-8 p-4 sm:p-6 hover:bg-white/[0.03] transition-all duration-300 group">
                    <h4 className="text-white font-semibold text-sm w-full sm:w-1/3 min-w-0 truncate shrink-0">{entry.name}</h4>
                    {/* Celular: Valor e Vencimento lado a lado, Referência
                        embaixo; antes cada campo ocupava uma linha inteira. */}
                    <div className="grid flex-1 grid-cols-2 gap-x-4 gap-y-3 sm:flex sm:flex-wrap sm:items-center sm:gap-x-8">
                      <div className="order-1">
                        <p className="text-white/50 text-[11px] uppercase font-black tracking-widest mb-1">Valor</p>
                        <p className="text-sm font-semibold text-white">{formatCurrency(Number(entry.amount))}</p>
                      </div>
                      <div className="order-3 col-span-2 min-w-0 sm:order-none sm:col-span-1">
                        <p className="text-white/50 text-[11px] uppercase font-black tracking-widest mb-1">Referência</p>
                        <p className="text-sm font-medium text-white/70">{entry.reference}</p>
                      </div>
                      <div className="order-2 sm:order-none">
                        <p className="text-white/50 text-[11px] uppercase font-black tracking-widest mb-1">Vencimento</p>
                        <p className="text-sm font-medium text-white/70">{formatDateBR(entry.due_date)}</p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      {entry.status === 'pending' ? (
                        <motion.div className="w-full sm:w-auto">
                          <button type="button" onClick={() => handleMarkAsPaid(entry.id)} disabled={isMarkingAsPaid} className="acao-vidro">Confirmar</button>
                        </motion.div>
                      ) : (
                        <span className="text-green-500/50 font-semibold text-sm tracking-tight">Pago</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
      </Card>

      {/* Despesas Section */}
      <Card className="surface-flat overflow-hidden">
        <div className="p-6 border-b border-white/[0.06] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h3 className="text-lg font-semibold text-white tracking-tight">Despesas</h3>
            <p className="text-white/50 text-sm mt-1">Todas as despesas do sistema</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <PillTabs
              fill={isMobile}
              className={isMobile ? "w-full" : undefined}
              items={[
                { value: 'all', label: 'Todos' },
                { value: 'currentMonth', label: 'Mês Atual' },
              ]}
              value={expenseFilter}
              onChange={(v) => setExpenseFilter(v as any)}
            />
          </div>
        </div>
          {expensesLoading ? (
            <div className="text-center py-8">
              <img src="/logo.png" alt="Carregando" className="logo-respirando mx-auto mb-4 h-12 w-12 object-contain" />
              <p className="text-white/50">Carregando despesas...</p>
            </div>
          ) : (() => {
            const filteredExpenses = expenses.filter((expense) => {
              if (expenseFilter === 'all') return true;
              if (expenseFilter === 'currentMonth') {
                const d = parseLocalDate(expense.date);
                return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
              }
              return true;
            });

            if (filteredExpenses.length === 0) {
              return (
                <div className="text-center py-8">
                  <TrendDown className="w-16 h-16 text-white/50 mx-auto mb-4" />
                  <p className="text-white/50">Nenhuma despesa encontrada</p>
                </div>
              );
            }

            return (
              <div className="divide-y divide-white/[0.06] lista-limitada">
                {filteredExpenses.map((expense) => (
                  <div key={expense.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-6 hover:bg-white/[0.03] transition-all duration-300 group">
                    <div className="w-full sm:w-1/3 min-w-0 sm:pr-6">
                      <h4 className="text-white font-semibold text-sm truncate">{expense.description}</h4>
                      {expense.category && (
                        <p className="text-white/50 text-[11px] font-black uppercase tracking-widest mt-0.5">{expense.category}</p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-8 gap-y-3 flex-1">
                      <div>
                        <p className="text-white/50 text-[11px] uppercase font-black tracking-widest mb-1">Data</p>
                        <p className="text-sm font-medium text-white/70">{formatDateBR(expense.date)}</p>
                      </div>
                      {expense.is_recurring && (
                        <div>
                          <p className="text-white/50 text-[11px] uppercase font-black tracking-widest mb-1">Recorrência</p>
                          <Badge className="bg-white/[0.06] text-white/70 border border-white/10 rounded-lg py-0.5 px-2 text-xs">
                            {expense.recurrence_type === 'monthly' && 'Mensal'}
                            {expense.recurrence_type === 'yearly' && 'Anual'}
                            {expense.recurrence_type === 'quarterly' && 'Trimestral'}
                            {expense.recurrence_type === 'semesterly' && 'Semestral'}
                            {!['monthly', 'yearly', 'quarterly', 'semesterly'].includes(expense.recurrence_type) && expense.recurrence_type?.charAt(0).toUpperCase() + expense.recurrence_type?.slice(1)}
                          </Badge>
                        </div>
                      )}
                      <div>
                        <p className="text-white/50 text-[11px] uppercase font-black tracking-widest mb-1">Valor</p>
                        <p className="text-sm font-semibold text-white">{formatCurrency(Number(expense.amount))}</p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      {expense.status === 'pending' ? (
                        <motion.div className="flex-1 sm:flex-none">
                          <button type="button" onClick={() => handlePayExpense(expense.id)} disabled={isPaying} className="acao-vidro">Pagar</button>
                        </motion.div>
                      ) : (
                        <span className="text-green-500/50 font-semibold text-sm tracking-tight">Pago</span>
                      )}
                      <motion.div className="flex-1 sm:flex-none">
                        <button type="button" onClick={() => handleDeleteExpense(expense.id, expense.description)} disabled={isDeleting} title="Excluir" aria-label="Excluir" className="acao-vidro so-icone perigo"><Trash size={14} /></button>
                      </motion.div>
                    </div>
                  </div>
                ))}
                <div className="flex justify-between items-center p-4 sm:p-6 gap-3">
                  <span className="text-white/50 font-bold uppercase tracking-widest text-xs">Total de Despesas Pendentes</span>
                  <span className="text-white font-semibold text-lg sm:text-2xl tracking-tighter shrink-0">{formatCurrency(filteredExpenses.filter(e => e.status === 'pending').reduce((acc, e) => acc + Number(e.amount), 0))}</span>
                </div>
              </div>
            );
          })()}
      </Card>

      <ProjectionChart
        contracts={contractProjections}
        activeContractsCount={activeContractsCount}
        financialEntriesTotal2026={total2026FromEntries}
        monthlyData={monthlyData2026}
      />

      <DeleteExpenseDialog
        open={deleteExpenseDialog.open}
        onOpenChange={(open) => setDeleteExpenseDialog(prev => ({ ...prev, open }))}
        onConfirm={confirmDeleteExpense}
        expenseDescription={deleteExpenseDialog.expenseDescription}
      />

      {renegotiating && (
        <RenegotiationModal
          clientName={renegotiating.clientName}
          clientId={renegotiating.clientId}
          overdueEntries={renegotiating.entries}
          onClose={() => setRenegotiating(null)}
          onSuccess={() => queryClient.invalidateQueries({ queryKey: ["financial-entries"] })}
        />
      )}
    </div>
  );
}
