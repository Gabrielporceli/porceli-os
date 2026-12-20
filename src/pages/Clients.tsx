import { useState } from "react";
import { useClients, useCreateClient, useUpdateClient, useDeleteClient } from "@/hooks/useClients";
import { PageLoader } from "@/components/ui/PageLoader";
import { usePageReady } from "@/hooks/usePageReady";
import { NewClientModal } from "@/components/Clients/NewClientModal";
import { EditClientModal } from "@/components/Clients/EditClientModal";
import { ClientFilters } from "@/components/Clients/ClientFilters";
import { DeleteClientDialog } from "@/components/Clients/DeleteClientDialog";
import { ClientsHeader } from "@/components/Clients/ClientsHeader";
import { ClientsSearch } from "@/components/Clients/ClientsSearch";
import { ClientsKPIs } from "@/components/Clients/ClientsKPIs";
import { ClientsList } from "@/components/Clients/ClientsList";
import { useClientRevenue } from "@/hooks/useClientRevenue";
import { ClientMap } from "@/components/Clients/ClientMap";
import { Tables } from "@/integrations/supabase/types";
import { useQueryClient } from "@tanstack/react-query";

type Client = Tables<'clients'>;

interface ClientData {
  company: string;
  cnpj: string;
  responsible: string;
  phone: string;
  email: string;
  grupoId?: string;
  contractEnd: string;
  paymentDay: number;
  tags: string[];
  address: string;
  plan?: string;
  startDate?: string;
  monthlyValue?: number;
}

// Interface for components that expect specific format
interface ClientForComponent {
  id: string;
  company: string;
  cnpj: string;
  responsible: string;
  phone: string;
  email: string;
  grupoId?: string;
  contractEnd: string;
  paymentDay: number;
  tags: string[];
  address: string;
  plan: string;
  startDate: string;
  planColor?: string;
  monthlyValue: string;
}

export default function Clients() {
  const { data: clients = [], isLoading, error } = useClients();
  const createClientMutation = useCreateClient();
  const updateClientMutation = useUpdateClient();
  const deleteClientMutation = useDeleteClient();
  const { data: revenueByClient } = useClientRevenue();

  const queryClient = useQueryClient();

  const [isNewClientModalOpen, setIsNewClientModalOpen] = useState(false);
  const [isFiltersOpen, setIsFiltersOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [deletingClient, setDeletingClient] = useState<ClientForComponent | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeFilters, setActiveFilters] = useState({
    status: [] as string[],
    plan: [] as string[],
    contractPeriod: { start: "", end: "" },
    location: ""
  });

  const [planColors, setPlanColors] = useState<Record<string, string>>({});

  const isReady = usePageReady(isLoading);
  if (!isReady) return <PageLoader />;

  const handleEditClient = async (clientData: ClientData) => {
    if (editingClient) {
      try {
        // Convert empty strings to null for date fields and ensure proper date format
        const formatDateForDatabase = (dateString: string) => {
          if (!dateString || dateString.trim() === '') return null;
          // Ensure the date is in YYYY-MM-DD format
          const date = new Date(dateString);
          if (isNaN(date.getTime())) return null;
          return date.toISOString().split('T')[0];
        };
        
        const contractEnd = formatDateForDatabase(clientData.contractEnd);
        const startDate = formatDateForDatabase(clientData.startDate);
        
        console.log('DEBUG - Dados recebidos do modal de edição:', clientData);
        console.log('DEBUG - Datas formatadas:', { contractEnd, startDate });
        
        await updateClientMutation.mutateAsync({
          id: editingClient.id,
          company: clientData.company,
          cnpj: clientData.cnpj,
          responsible: clientData.responsible,
          phone: clientData.phone,
          email: clientData.email,
          group_id: clientData.grupoId || null,
          contract_end: contractEnd,
          payment_day: clientData.paymentDay,
          tags: clientData.tags,
          address: clientData.address || null,
          plan: clientData.plan || null,
          start_date: startDate,
          monthly_value: clientData.monthlyValue || 0,
        });
        queryClient.invalidateQueries({ queryKey: ['clients'] });
        queryClient.invalidateQueries({ queryKey: ['contracts'] });
        setEditingClient(null);
      } catch (error) {
        console.error('Error updating client:', error);
      }
    }
  };

  const handleDeleteClient = async () => {
    if (deletingClient) {
      try {
        await deleteClientMutation.mutateAsync(deletingClient.id);
        queryClient.invalidateQueries({ queryKey: ['clients'] });
        queryClient.invalidateQueries({ queryKey: ['contracts'] });
        setDeletingClient(null);
      } catch (error) {
        console.error('Error deleting client:', error);
      }
    }
  };

  const handlePlanColorChange = (planName: string, color: string) => {
    setPlanColors(prev => ({ ...prev, [planName]: color }));
  };

  // Transform Supabase clients to component format
  const transformedClients: ClientForComponent[] = clients.map(client => {
    // Convert monthly_value from number to Brazilian currency format
    const formatCurrency = (value: number | null) => {
      if (value === null || value === undefined) return '0,00';
      return value.toFixed(2).replace('.', ',');
    };

    return {
      id: client.id,
      company: client.company,
      cnpj: client.cnpj,
      responsible: client.responsible,
      phone: client.phone,
      email: client.email,
      grupoId: client.group_id || '',
      contractEnd: client.contract_end || '',
      paymentDay: client.payment_day || 1,
      tags: client.tags || [],
      address: client.address || '',
      plan: client.plan || '',
      startDate: client.start_date || '',
      planColor: planColors[client.plan || ''] || undefined,
      monthlyValue: formatCurrency(client.monthly_value),
    };
  });

  // Transform for KPIs - same structure but simplified
  const clientsForKPIs = transformedClients.map(client => ({
    id: client.id,
    company: client.company,
    cnpj: client.cnpj,
    responsible: client.responsible,
    phone: client.phone,
    email: client.email,
    contractEnd: client.contractEnd,
    paymentDay: client.paymentDay,
    tags: client.tags,
    address: client.address,
    plan: client.plan,
    startDate: client.startDate,
  }));

  const filteredClients = transformedClients.filter(client => {
    const matchesSearch = client.company.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         client.responsible.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesStatus = activeFilters.status.length === 0 || 
                         client.tags.some(tag => activeFilters.status.includes(tag));

    const matchesPlan = activeFilters.plan.length === 0 || 
                       (client.plan && activeFilters.plan.includes(client.plan));

    const matchesLocation = !activeFilters.location || 
                           client.address.toLowerCase().includes(activeFilters.location.toLowerCase());

    const matchesPeriod = (!activeFilters.contractPeriod.start || client.contractEnd >= activeFilters.contractPeriod.start) &&
                         (!activeFilters.contractPeriod.end || client.contractEnd <= activeFilters.contractPeriod.end);

    return matchesSearch && matchesStatus && matchesPlan && matchesLocation && matchesPeriod;
  });

  if (isLoading) {
    return (
      <div className="space-y-6 md:space-y-8 animate-fade-in">
        <div className="h-8 bg-white/[0.06] rounded animate-pulse" />
        <div className="h-12 bg-white/[0.06] rounded animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-24 bg-white/[0.06] rounded animate-pulse" />
          ))}
        </div>
        <div className="space-y-4">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="h-20 bg-white/[0.06] rounded animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6 md:space-y-8 animate-fade-in">
        <div className="text-center py-12">
          <p className="text-red-400">Erro ao carregar clientes: {error.message}</p>
        </div>
      </div>
    );
  }

  return (
    // flex-col + order (e não space-y): no celular a lista de clientes vem
    // ANTES do mapa, que é só consulta e ocupava a primeira tela inteira.
    <div className="flex flex-col gap-6 md:gap-8 animate-fade-in">
      <ClientsSearch
        searchTerm={searchTerm}
        onSearchChange={setSearchTerm}
        status={activeFilters.status}
        onStatusChange={(status) => setActiveFilters((f) => ({ ...f, status }))}
        plan={activeFilters.plan}
        onPlanChange={(plan) => setActiveFilters((f) => ({ ...f, plan }))}
        onFiltersOpen={() => setIsFiltersOpen(true)}
        onNewClient={() => setIsNewClientModalOpen(true)}
      />

      <ClientsKPIs clients={clientsForKPIs} />

      {/* Celular: sem o mapa. É só consulta, ocupava a tela e a lista de
          clientes é o que se usa por lá (escolha do Gabriel, 17/11/2026). */}
      <div className="surface-flat order-last hidden p-5 md:order-none md:block">
        <div className="flex items-center gap-2 mb-3">
          <span className="text-white font-semibold text-sm">Mapa de Clientes</span>
          <span className="text-xs text-white/50 bg-white/[0.06] px-2 py-0.5 rounded-full">
            {clients.filter((c: any) => c.latitude && c.longitude).length} no mapa
          </span>
        </div>
        <ClientMap
          markers={clients
            .filter((c: any) => c.latitude && c.longitude)
            .map((c: any) => ({ id: c.id, company: c.company, lat: c.latitude, lng: c.longitude, address: c.address ?? '' }))}
        />
      </div>

      <ClientsList 
        clients={filteredClients}
        revenueByClient={revenueByClient}
        onEditClient={(client) => {
          const supabaseClient = clients.find(c => c.id === client.id);
          if (supabaseClient) {
            setEditingClient(supabaseClient);
          }
        }}
        onDeleteClient={(client) => {
          const { id, company, cnpj, responsible, phone, email, contractEnd, paymentDay, tags, address, plan, startDate, monthlyValue } = client;
          setDeletingClient({
            id,
            company,
            cnpj,
            responsible,
            phone,
            email,
            contractEnd,
            paymentDay,
            tags,
            address,
            plan,
            startDate,
            monthlyValue,
          });
        }}
        planColors={planColors}
      />

      <NewClientModal 
        isOpen={isNewClientModalOpen}
        onClose={() => setIsNewClientModalOpen(false)}
        onSave={async (clientData: {
          company: string;
          cnpj: string;
          responsible: string;
          phone: string;
          email: string;
          grupo_id?: string;
          plan: string;
          contract_end: string | null;
          start_date: string | null;
          payment_day: number;
          monthly_value: number;
          address: string;
          tags: string[];
        }) => {
          try {
            console.log('DEBUG - Dados recebidos do modal:', clientData);
            
            await createClientMutation.mutateAsync({
              company: clientData.company,
              cnpj: clientData.cnpj,
              responsible: clientData.responsible,
              phone: clientData.phone,
              email: clientData.email,
              contract_end: clientData.contract_end,
              payment_day: clientData.payment_day,
              tags: clientData.tags,
              address: clientData.address || null,
              plan: clientData.plan || null,
              start_date: clientData.start_date,
              monthly_value: clientData.monthly_value || 0,
            });
            queryClient.invalidateQueries({ queryKey: ['clients'] });
            queryClient.invalidateQueries({ queryKey: ['contracts'] });
            setIsNewClientModalOpen(false);
          } catch (error) {
            console.error('Error creating client:', error);
          }
        }}
        onPlanColorChange={handlePlanColorChange}
        planColors={planColors}
      />

      <EditClientModal 
        isOpen={!!editingClient}
        client={editingClient ? {
          id: editingClient.id,
          company: editingClient.company,
          cnpj: editingClient.cnpj,
          responsible: editingClient.responsible,
          phone: editingClient.phone,
          email: editingClient.email,
          grupoId: editingClient.group_id || '',
          contractEnd: editingClient.contract_end || '',
          paymentDay: editingClient.payment_day || 1,
          tags: editingClient.tags || [],
          address: editingClient.address || '',
          plan: editingClient.plan || '',
          startDate: editingClient.start_date || '',
          monthlyValue: editingClient.monthly_value ? editingClient.monthly_value.toFixed(2).replace('.', ',') : '0,00',
        } : null}
        onClose={() => setEditingClient(null)}
        onSave={handleEditClient}
        onPlanColorChange={handlePlanColorChange}
        planColors={planColors}
      />

      <ClientFilters
        isOpen={isFiltersOpen}
        onClose={() => setIsFiltersOpen(false)}
        filters={activeFilters}
        onFiltersChange={setActiveFilters}
      />

      <DeleteClientDialog
        isOpen={!!deletingClient}
        client={deletingClient}
        onClose={() => setDeletingClient(null)}
        onConfirm={handleDeleteClient}
      />
    </div>
  );
}
