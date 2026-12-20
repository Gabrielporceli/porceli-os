import { useMediaQuery } from "@/hooks/use-media-query";
import { Card } from "@/components/ui/card";
import { PageLoader } from "@/components/ui/PageLoader";
import { usePageReady } from "@/hooks/usePageReady";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { FullScreenCalendar, CalendarEvent, CalendarData } from "@/components/ui/fullscreen-calendar";
import { GitHubCalendar } from "@/components/ui/git-hub-calendar";
import { DeconstructedCard } from "@/components/ui/deconstructed-card";
import { LiquidGlassButton } from "@/components/ui/liquid-glass-button";

import { Loader2, GripVertical, Save } from 'lucide-react';
import { Add, ArrowDown2, ArrowLeft2, ArrowRight2, Book1, Calendar as CalendarIcon, Clock, Edit, ExportSquare, Lock, More2, Refresh, Repeat, Tag, TickCircle, Trash, Unlock, Warning2 } from 'iconsax-react';
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Recolhe, TrocaTexto } from "@/components/ui/troca-suave";
import { DragDropContext, Droppable, Draggable, type DropResult } from "@hello-pangea/dnd";
import { createPortal } from "react-dom";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { DatePicker } from "@/components/ui/date-picker";
import { TimePicker } from "@/components/ui/time-picker";
import { parseISO, format } from "date-fns";
import { cn } from "@/lib/utils";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";

// Padrão dos formulários em modal (o mesmo que .modal-legivel aplica no index.css):
// rótulo 11px em maiúsculas a 70%, campo com fundo 6%, borda 12%; no foco a borda só clareia.
const ROTULO_FORM = "text-[11px] font-bold uppercase tracking-widest text-white/70";
// "Nunca" é o campo sem escolha: mesma cor dos placeholders.
const VALOR_VAZIO = "[&>span]:text-white/50";
const BOTAO_CONECTAR = "flex-1 px-3 h-10 text-[11px] font-bold uppercase tracking-widest md:flex-none md:px-5 md:h-11 md:text-xs";
const CAMPO_FORM = "h-10 rounded-xl bg-white/[0.06] border-white/10 text-sm text-white placeholder:text-white/50 transition-colors focus:border-white/20";
import { Switch } from "@/components/ui/switch";
import { ChecklistTarefa, ProximoItemChecklist } from "@/components/Calendar/ChecklistTarefa";
import { carregarChecklists, definirChecklist } from "@/components/Calendar/checklistStore";
import { EditorChecklist } from "@/components/Calendar/EditorChecklist";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface GoogleEvent {
  id: string;
  title: string;
  description?: string;
  start: string;
  end: string;
  allDay: boolean;
  location?: string;
  htmlLink?: string;
  hangoutLink?: string;
  status?: string;
  colorId?: string;
}

interface NotionTask {
  id: string;
  title: string;
  status?: string;
  dueDate?: string;
  time?: string;
  clients?: string[];
  responsible?: string[];
  recurrence?: string;
  url?: string;
  lastEdited?: string;
}

const TASK_COLORS: Record<string, string> = {
  purple: "bg-primary/20 text-white",
  blue:   "bg-blue-500/20 text-white",
  green:  "bg-green-500/20 text-white",
  orange: "bg-orange-500/20 text-white",
  pink:   "bg-pink-500/20 text-white",
};

const RECURRENCE_LABELS: Record<"daily" | "weekly" | "biweekly" | "monthly", string> = {
  daily: 'Diária', weekly: 'Semanal', biweekly: 'Quinzenal', monthly: 'Mensal',
};
const RECURRENCE_LABELS_REVERSE: Record<string, "daily" | "weekly" | "biweekly" | "monthly"> = {
  'Diária': 'daily', 'Semanal': 'weekly', 'Quinzenal': 'biweekly', 'Mensal': 'monthly',
};

function nextOccurrence(date: string, type: "daily" | "weekly" | "biweekly" | "monthly"): string {
  const d = new Date(date + "T12:00:00");
  if (type === "daily") d.setDate(d.getDate() + 1);
  else if (type === "weekly") d.setDate(d.getDate() + 7);
  else if (type === "biweekly") d.setDate(d.getDate() + 14);
  else d.setMonth(d.getMonth() + 1);
  return d.toISOString().split("T")[0];
}

const toDateKey = (y: number, m: number, d: number) =>
  `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

const EVENT_COLORS: Record<string, string> = {
  "1": "bg-blue-500/20 text-white",
  "2": "bg-green-500/20 text-white",
  "3": "bg-purple-500/20 text-white",
  "4": "bg-pink-500/20 text-white",
  "5": "bg-yellow-500/20 text-white",
  "6": "bg-orange-500/20 text-white",
  "7": "bg-cyan-500/20 text-white",
  default: "bg-primary/20 text-white",
};

const MONTHS = [
  "Janeiro","Fevereiro","Março","Abril","Maio","Junho",
  "Julho","Agosto","Setembro","Outubro","Novembro","Dezembro",
];
const DAYS_OF_WEEK = ["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"];

export default function Calendar() {
  const isReady = usePageReady();

  const [currentDate, setCurrentDate] = useState(new Date());
  const [googleEvents, setGoogleEvents] = useState<GoogleEvent[]>([]);
  const [notionTasks, setNotionTasks] = useState<NotionTask[]>([]);
  const [recurringTasks, setRecurringTasks] = useState<RecurringTask[]>([]);
  // null = ainda não sabe; false = a conexão caiu ou a busca falhou.
  const [googleConnected, setGoogleConnected] = useState<boolean | null>(null);
  const [notionConnected, setNotionConnected] = useState<boolean | null>(null);
  const [notionDatabaseId, setNotionDatabaseId] = useState("");
  const [showNotionInput, setShowNotionInput] = useState(false);
  const [connectingGoogle, setConnectingGoogle] = useState(false);
  const [connectingNotion, setConnectingNotion] = useState(false);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [panelDate, setPanelDate] = useState(new Date()); // dia exibido no painel lateral
  // Até 1023px o calendário é compacto e as atividades do dia vêm embaixo (sem modal).
  const compacto = !useMediaQuery("(min-width: 1024px)");

  // Fade do topo/base de listas de atividade roláveis (modal do dia +
  // painel lateral "Atividades de Hoje"): só mostra o fade de um lado se
  // ainda tem conteúdo escondido pra esse lado — senão ele apaga o
  // primeiro/último card à toa, sem ter nada ali pra esconder.
  const dayModalListRef = useRef<HTMLDivElement>(null);
  const [dayModalFade, setDayModalFade] = useState({ top: false, bottom: false });
  const updateDayModalFade = useCallback(() => {
    const el = dayModalListRef.current;
    if (!el) return;
    setDayModalFade({
      top: el.scrollTop > 4,
      bottom: el.scrollTop + el.clientHeight < el.scrollHeight - 4,
    });
  }, []);
  // Recalcula ao abrir o modal — o onScroll não dispara sozinho no
  // primeiro render, e é só aí que sabemos a altura real do conteúdo.
  useEffect(() => {
    if (selectedDay === null) return;
    const raf = requestAnimationFrame(updateDayModalFade);
    return () => cancelAnimationFrame(raf);
  }, [selectedDay, updateDayModalFade]);

  const todayListRef = useRef<HTMLDivElement>(null);
  const [todayListFade, setTodayListFade] = useState({ top: false, bottom: false });
  const updateTodayListFade = useCallback(() => {
    const el = todayListRef.current;
    if (!el) return;
    setTodayListFade({
      top: el.scrollTop > 4,
      bottom: el.scrollTop + el.clientHeight < el.scrollHeight - 4,
    });
  }, []);
  // Só a base tem fade (dinâmico, liga quando ainda sobra conteúdo pra
  // baixo) — o topo ficou sempre sólido por pedido do usuário: o fade de
  // cima estava apagando o primeiro card sempre que a lista abria.
  const edgeFadeStyle = (fade: { top: boolean; bottom: boolean }) => ({
    maskImage: `linear-gradient(to bottom, black calc(100% - ${fade.bottom ? '20px' : '0px'}), transparent 100%)`,
    WebkitMaskImage: `linear-gradient(to bottom, black calc(100% - ${fade.bottom ? '20px' : '0px'}), transparent 100%)`,
  });
  const [currentTime, setCurrentTime] = useState(new Date());

  // ── Ordem customizada das atividades por dia (persistida em localStorage) ──
  const ORDER_STORAGE_KEY = "calendar_activity_order";
  const [activityOrder, setActivityOrder] = useState<Record<string, string[]>>(() => {
    try {
      const raw = localStorage.getItem(ORDER_STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  const dayKey = (day: number) =>
    `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

  const saveActivityOrder = (key: string, ids: string[]) => {
    setActivityOrder(prev => {
      const next = { ...prev, [key]: ids };
      try { localStorage.setItem(ORDER_STORAGE_KEY, JSON.stringify(next)); } catch { /* noop */ }
      return next;
    });
  };

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 30000); // atualiza a cada 30 seg
    return () => clearInterval(timer);
  }, []);

  const isOngoing = useCallback((item: any) => {
    // Apenas reuniões do Google Calendar devem ser consideradas em andamento por horário
    if (item.type === 'notion') return false;

    // Para google events o start_time foi mapeado para "start" ou "time" dependendo de onde renderiza
    let timeStr = item.time || item.start;
    let endStr = item.end;

    if (!timeStr) return false;

    // Google provides "all day" flag
    if (item.isAllDay) return false;

    const start = new Date(timeStr);
    if (isNaN(start.getTime())) return false;

    // Se não tiver fim definido (ex: Notion - embora agora retorne false acima), assume 1 h
    const end = endStr ? new Date(endStr) : new Date(start.getTime() + 60 * 60 * 1000);

    return currentTime >= start && currentTime <= end;
  }, [currentTime]);

  // Reunião/meeting que já passou do horário de início → aparece como "realizada" (borda verde)
  const isPastMeeting = useCallback((item: any) => {
    // Só aplica a eventos com horário definido (não all-day) e que sejam meetings
    if (item.isAllDay) return false;
    // Não sobrescreve status explícito do Notion
    if (item.status === 'Realizado' || item.status === 'done') return false;

    const isMeeting = item.isGoogleMeet || item.type === 'google';
    if (!isMeeting) return false;

    const timeStr = item.time || item.start;
    if (!timeStr) return false;

    const start = new Date(timeStr);
    if (isNaN(start.getTime())) return false;

    // Verde quando passou do início da reunião
    return currentTime >= start;
  }, [currentTime]);

  // States para novo evento
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newEventTitle, setNewEventTitle] = useState("");
  const [newEventTime, setNewEventTime] = useState("");
  const [newEventDate, setNewEventDate] = useState("");
  const [createMeetLink, setCreateMeetLink] = useState(false);
  // Modal do dia: lista de concluídas aberta ou recolhida.
  const [mostrarConcluidas, setMostrarConcluidas] = useState(true);
  const [creatingEvent, setCreatingEvent] = useState(false);
  const [newEventClient, setNewEventClient] = useState("");
  // Checklist da tarefa nova, item a item (vira "to-do" dentro da tarefa do Notion).
  const [newEventChecklist, setNewEventChecklist] = useState<string[]>([]);
  const [recurrenceType, setRecurrenceType] = useState<"" | "single" | "daily" | "weekly" | "biweekly" | "monthly">("");
  const [taskColor, setTaskColor] = useState("purple");
  const [createAsCRMTask, setCreateAsCRMTask] = useState(false);

  const { toast } = useToast();

  const [isEditActivityModalOpen, setIsEditActivityModalOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<{ id: string; type: 'google' | 'notion' | 'crm'; title: string; time?: string; status?: string; recurrence_type?: string; recurrence?: string; client?: string; clients?: string[]; color?: string; description?: string; due_date?: string; due_time?: string } | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDate, setEditDate] = useState<Date | undefined>(undefined);
  const [editTime, setEditTime] = useState("");
  const [editClient, setEditClient] = useState("");
  const [editRecurrence, setEditRecurrence] = useState<"" | "daily" | "weekly" | "biweekly" | "monthly">("");
  const [lockedDays, setLockedDays] = useState<string[]>(() => {
    const saved = localStorage.getItem('locked_days');
    return saved ? JSON.parse(saved) : [];
  });

  useEffect(() => {
    localStorage.setItem('locked_days', JSON.stringify(lockedDays));
  }, [lockedDays]);

  const isDayLocked = (day: number) => {
    const dateStr = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return lockedDays.includes(dateStr);
  };

  const toggleLockDay = (day: number) => {
    const dateStr = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    if (lockedDays.includes(dateStr)) {
      setLockedDays(lockedDays.filter(d => d !== dateStr));
    } else {
      setLockedDays([...lockedDays, dateStr]);
    }
  };

  useEffect(() => {
    if (editingItem) {
      setEditTitle(editingItem.title);
      if (editingItem.time && /^\d{2}:\d{2}$/.test(editingItem.time)) {
        // Handle "HH:mm" time from Notion
        setEditDate(editingItem.due_date ? new Date(editingItem.due_date.includes('T') ? editingItem.due_date : editingItem.due_date + "T12:00:00") : new Date());
        setEditTime(editingItem.time);
      } else if (editingItem.time) {
        // Handle full ISO date string
        const d = new Date(editingItem.time);
        setEditDate(!isNaN(d.getTime()) ? d : undefined);
        setEditTime(!isNaN(d.getTime()) ? format(d, "HH:mm") : "");
      } else {
        setEditDate(undefined);
        setEditTime("");
      }
      setEditClient(editingItem.clients?.[0] ?? editingItem.client ?? "");
      setEditRecurrence(editingItem.recurrence ? (RECURRENCE_LABELS_REVERSE[editingItem.recurrence] ?? "") : "");
    }
  }, [editingItem]);

  const CARD = "surface-flat";

  // Verificar params de retorno do OAuth (Google e Notion)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("connected") === "google") {
      toast({ title: "✅ Google Calendar conectado!" });
      window.history.replaceState({}, "", window.location.pathname);
      fetchGoogleEvents();
    }
    if (params.get("connected") === "notion") {
      toast({ title: "✅ Notion conectado!" });
      window.history.replaceState({}, "", window.location.pathname);
      fetchNotionTasks();
    }
    if (params.get("error")) {
      toast({ title: "Erro ao conectar", description: params.get("error") ?? "", variant: "destructive" });
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  const fetchGoogleEvents = useCallback(async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      // Busca as 6 semanas que a grade mostra, para os dias dos meses vizinhos
      // também trazerem a contagem certa.
      const inicio = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
      inicio.setDate(1 - inicio.getDay());
      const fim = new Date(inicio);
      fim.setDate(fim.getDate() + 42);
      const timeMin = inicio.toISOString();
      const timeMax = fim.toISOString();

      const { data, error } = await supabase.functions.invoke("google-calendar-events", {
        headers: { Authorization: `Bearer ${session.access_token}` },
        body: { action: "FETCH", timeMin, timeMax },
      });

      if (error) throw error;

      if (data?.connected) {
        setGoogleConnected(true);
        setGoogleEvents(data.events ?? []);
      } else {
        setGoogleConnected(false);
      }
    } catch (err: any) {
      console.error("Erro ao buscar eventos:", err);
      setGoogleConnected(false);
    }
  }, [currentDate]);

  const checkConflicts = (start: string, currentEventId?: string) => {
    const newStart = new Date(start);
    const newEnd = new Date(newStart.getTime() + 60 * 60 * 1000); // 1h duration

    return googleEvents.some(event => {
      if (event.id === currentEventId) return false;
      const eventStart = new Date(event.start);
      const eventEnd = new Date(event.end);
      return newStart < eventEnd && newEnd > eventStart;
    });
  };

  const handleSaveEdit = async () => {
    if (!editingItem) return;

    if (editingItem.type === 'google' && !editTime) {
      toast({ title: "Selecione um horário", description: "Eventos do Google Calendar precisam de um horário.", variant: "destructive" });
      return;
    }

    const newStart = editDate ? new Date(editDate) : new Date();
    if (editTime) {
      const [h, m] = editTime.split(':');
      newStart.setHours(parseInt(h), parseInt(m));
    }

    if (editingItem.type === 'google') {
      await handleUpdateGoogleEvent(editingItem.id, {
        title: editTitle,
        start: newStart.toISOString(),
      });
    } else if (editingItem.type === 'notion') {
      await handleUpdateNotionTask(editingItem.id, {
        title: editTitle,
        dueDate: editTime ? `${format(newStart, "yyyy-MM-dd")}T${editTime}:00-03:00` : format(newStart, "yyyy-MM-dd"),
        client: editClient,
        recurrence: editRecurrence ? RECURRENCE_LABELS[editRecurrence] : '',
      });
    }

    setIsEditActivityModalOpen(false);
    setEditingItem(null);
  };

  const handleDeleteActivity = async () => {
    if (!editingItem) return;
    setIsDeleteDialogOpen(true);
  };



  const confirmDeleteActivity = async () => {
    if (!editingItem) return;

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      
      const itemToDelete = editingItem;

      // Optimistic state updates e Fechamento imediato
      setIsEditActivityModalOpen(false);
      setIsDeleteDialogOpen(false);
      setEditingItem(null);

      if (itemToDelete.type === 'google') {
        setGoogleEvents(prev => prev.filter(e => e.id !== itemToDelete.id));
        const { error } = await supabase.functions.invoke("google-calendar-events", {
          headers: { Authorization: `Bearer ${session.access_token}` },
          body: {
            action: 'DELETE_EVENT',
            eventId: itemToDelete.id,
          },
        });
        if (error) throw error;
        toast({ title: "Evento excluído com sucesso!" });
      } else if (itemToDelete.type === 'notion') {
        setNotionTasks(prev => prev.filter(t => t.id !== itemToDelete.id));
        const { error } = await supabase.functions.invoke("notion-tasks", {
          headers: { Authorization: `Bearer ${session.access_token}` },
          body: {
            action: "DELETE_TASK",
            task_id: itemToDelete.id,
          },
        });
        if (error) throw error;
        toast({ title: "Tarefa excluída do Notion!" });
      }
    } catch (error: any) {
      console.error(error);
      toast({
        title: "Erro",
        description: "Não foi possível excluir.",
        variant: "destructive",
      });
      // Em caso de erro do servidor volta o estado verdadeiro
      fetchGoogleEvents();
      fetchNotionTasks();
    }
  };

  const handleUpdateGoogleEvent = async (eventId: string, updates: { title?: string; start?: string }) => {
    if (updates.start && checkConflicts(updates.start, eventId)) {
      if (!confirm("Já existe um compromisso neste horário. Deseja continuar mesmo assim?")) {
        return;
      }
    }
    
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const { error } = await supabase.functions.invoke("google-calendar-events", {
        headers: { Authorization: `Bearer ${session.access_token}` },
        body: {
          action: 'UPDATE_EVENT',
          eventId,
          ...updates,
        },
      });

      if (error) throw error;

      toast({
        title: "Sucesso",
        description: "Evento reagendado com sucesso!",
      });
      fetchGoogleEvents();
    } catch (error) {
      console.error(error);
      toast({
        title: "Erro",
        description: "Não foi possível atualizar o evento.",
        variant: "destructive",
      });
    }
  };

  const handleCreateActivity = async (isGlobal: boolean = false) => {
    console.log("handleCreateActivity disparado!", { isGlobal, selectedDay, newEventTitle, createAsCRMTask });

    if (!isGlobal && selectedDay === null) {
      toast({ title: "Erro de Seleção", description: "Selecione um dia no calendário primeiro.", variant: "destructive" });
      return;
    }
    
    if (isGlobal && !newEventDate) {
      toast({ title: "Data obrigatória", description: "Por favor, selecione uma data.", variant: "destructive" });
      return;
    }

    if (!newEventTitle.trim()) {
      toast({ title: "Título obrigatório", description: "Dê um nome para sua atividade.", variant: "destructive" });
      return;
    }

    const dateToCheck = isGlobal ? newEventDate : `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}-${String(selectedDay).padStart(2, '0')}`;
    if (lockedDays.includes(dateToCheck)) {
      toast({ title: "Dia trancado", description: "Este dia está trancado para novas atividades.", variant: "destructive" });
      return;
    }
    
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Sessão expirada. Faça login novamente.");

      let year, month, day;
      if (isGlobal) {
        if (!newEventDate) throw new Error("Data é obrigatória.");
        [year, month, day] = newEventDate.split('-').map(Number);
      } else {
        if (selectedDay === null) throw new Error("Dia não selecionado.");
        year = currentDate.getFullYear();
        month = currentDate.getMonth() + 1;
        day = selectedDay!;
      }

      const dateStr = `${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
      const timeStr = newEventTime || "12:00";
      const startDateTime = `${dateStr}T${timeStr}:00-03:00`;

      // Calcula o fim como start + 1 hora (evita hardcode que quebrava horários após 13:00)
      const [startHour, startMin] = timeStr.split(':').map(Number);
      const endHour = startHour + 1 >= 24 ? 23 : startHour + 1;
      const endTimeStr = `${String(endHour).padStart(2, '0')}:${String(startMin).padStart(2, '0')}`;
      const endDateTime = `${dateStr}T${endTimeStr}:00-03:00`;

      let meetingLink = "";
      if (createMeetLink) {
        toast({ title: "Gerando link Google Meet..." });
        const googleTask = supabase.functions.invoke("google-calendar-events", {
          headers: { Authorization: `Bearer ${session.access_token}` },
          body: {
            action: "CREATE_EVENT",
            title: newEventTitle,
            start: startDateTime,
            end: endDateTime,
            createMeetLink: true
          },
        });

        const googleResponse = await Promise.race([
          googleTask,
          new Promise((_, reject) => setTimeout(() => reject(new Error("Timeout Google")), 15000))
        ]) as any;

        if (googleResponse.error) throw new Error(`Google: ${googleResponse.error.message}`);
        meetingLink = googleResponse.data?.event?.hangoutLink || "";
        toast({ title: "Evento criado no Google Calendar!" });
        fetchGoogleEvents();
      } else {
        const recLabel = recurrenceType && recurrenceType !== 'none' ? RECURRENCE_LABELS[recurrenceType as keyof typeof RECURRENCE_LABELS] : undefined;
        const combinedDueDate = dateStr + (newEventTime ? `T${newEventTime}:00-03:00` : "");

        // Criação rápida - UI Otmista
        const idProvisorio = `temp_${Date.now()}`;
        const itensChecklist = newEventChecklist.map((l) => l.trim()).filter(Boolean);
        setNotionTasks(prev => [{
          id: idProvisorio,
          title: newEventTitle,
          dueDate: combinedDueDate,
          time: newEventTime || undefined,
          status: 'Pendente',
          recurrence: recLabel,
          clients: newEventClient ? [newEventClient] : []
        }, ...prev]);

        toast({ title: "Sincronizando com Notion..." });
        
        const { data: criada, error: notionError } = await supabase.functions.invoke("notion-tasks", {
          headers: { Authorization: `Bearer ${session.access_token}` },
          body: {
            action: "CREATE_TASK",
            title: newEventTitle,
            dueDate: combinedDueDate,
            client: newEventClient,
            recurrence: recLabel,
            checklist: itensChecklist,
          },
        });

        if (notionError) throw notionError;
        // Troca o id provisório pelo da página do Notion: assim a tarefa já abre
        // com checklist, sem esperar a lista recarregar.
        if (criada?.id) {
          setNotionTasks(prev => prev.map(t => t.id === idProvisorio ? { ...t, id: criada.id } : t));
          if (itensChecklist.length) carregarChecklists([criada.id], true);
          else definirChecklist(criada.id, []);
        }

        toast({ title: "Tarefa criada no Notion!" });
        fetchNotionTasks();
      }

      setNewEventTitle("");
      setNewEventTime("");
      setNewEventClient("");
      setNewEventChecklist([]);
      setCreateMeetLink(false);
      setCreateAsCRMTask(false);
      setRecurrenceType("");
      if (isGlobal) {
        setNewEventDate("");
        setIsCreateModalOpen(false);
      }
    } catch (err: any) {
      console.error("Erro na criação:", err);
      toast({ title: "Erro na criação", description: err.message, variant: "destructive" });
    } finally {
      setCreatingEvent(false);
    }
  };

  const fetchNotionTasks = useCallback(async (databaseId?: string) => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const { data, error } = await supabase.functions.invoke("notion-tasks", {
        headers: { Authorization: `Bearer ${session.access_token}` },
        method: databaseId ? "POST" : "GET",
        body: databaseId ? { database_id: databaseId } : null,
      });

      if (error) throw error;

      if (data?.connected) {
        setNotionConnected(true);
        setNotionTasks(data.tasks ?? []);
        if (data.message === 'database_id não configurado' && !databaseId) {
          setShowNotionInput(true);
        }
      } else {
        setNotionConnected(false);
      }
    } catch (err: any) {
      console.error("Erro Notion:", err);
      setNotionConnected(false);
    }
  }, []);

  const handleConnectNotion = async () => {
    setConnectingNotion(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { toast({ title: "Faça login primeiro", variant: "destructive" }); return; }

      const { data, error } = await supabase.functions.invoke("notion-auth", {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });

      if (error) throw error;
      if (data?.url) window.location.href = data.url;
    } catch (err: any) {
      toast({ title: "Erro ao conectar Notion", description: err.message, variant: "destructive" });
    } finally {
      setConnectingNotion(false);
    }
  };

  const handleUpdateNotionTask = async (taskId: string, updates: { title?: string; status?: string; dueDate?: string; client?: string; recurrence?: string }) => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      // Optimistic Update so it turns green/updates immediately!
      const { client, ...restUpdates } = updates;
      setNotionTasks(prev => prev.map(t => {
        if (t.id === taskId) {
          return { ...t, ...restUpdates, ...(client !== undefined ? { clients: [client] } : {}) };
        }
        return t;
      }));

      const { data, error } = await supabase.functions.invoke("notion-tasks", {
        headers: { Authorization: `Bearer ${session.access_token}` },
        body: {
          action: "UPDATE_TASK",
          task_id: taskId,
          ...updates
        },
      });

      if (error) throw error;

      toast({ title: "Tarefa atualizada no Notion!" });

      // Se a tarefa foi marcada como Realizado e tem recorrência, cria a próxima
      if (updates.status === 'Realizado' || updates.status === 'done') {
        const task = notionTasks.find(t => t.id === taskId);
        if (task && task.recurrence && task.dueDate) {
          const recType = RECURRENCE_LABELS_REVERSE[task.recurrence] ?? null;
          
          if (recType) {
            const nextDate = nextOccurrence(task.dueDate.split('T')[0], recType);
            const clientsStr = task.clients && task.clients.length > 0 ? task.clients[0] : "";
            
            await supabase.functions.invoke("notion-tasks", {
              headers: { Authorization: `Bearer ${session.access_token}` },
              body: {
                action: "CREATE_TASK",
                title: task.title,
                dueDate: nextDate + (task.time ? `T${task.time}:00-03:00` : ""),
                client: clientsStr,
                recurrence: task.recurrence,
                copiar_checklist_de: task.id
              },
            });
            toast({ title: "Próxima ocorrência criada!", description: `Agendada para ${format(parseISO(nextDate), 'dd/MM/yyyy')}` });
          }
        }
      }

      fetchNotionTasks();
    } catch (err: any) {
      toast({ title: "Erro ao atualizar tarefa", description: err.message, variant: "destructive" });
    }
  };

  useEffect(() => {
    fetchNotionTasks();
  }, [fetchNotionTasks]);

  // Ao abrir e a cada troca de mês (fetchGoogleEvents muda com currentDate).
  useEffect(() => {
    fetchGoogleEvents();
  }, [fetchGoogleEvents]);

  // Voltou para a aba depois de um tempo: relê os dois, para aparecer o que
  // mudou direto no Google ou no Notion. Com uma janela aberta, espera.
  const janelaAberta = isCreateModalOpen || !!editingItem;
  const ultimaLeitura = useRef(Date.now());
  useEffect(() => {
    const voltou = () => {
      if (document.hidden || janelaAberta || Date.now() - ultimaLeitura.current < 2 * 60_000) return;
      ultimaLeitura.current = Date.now();
      fetchGoogleEvents();
      fetchNotionTasks();
    };
    document.addEventListener("visibilitychange", voltou);
    return () => document.removeEventListener("visibilitychange", voltou);
  }, [janelaAberta, fetchGoogleEvents, fetchNotionTasks]);

  // Checklists do mês buscados assim que as tarefas chegam, antes de alguém
  // abrir o dia: ler no Notion leva segundos, e esperar a abertura do modal
  // deixava as etapas aparecendo bem depois do resto do card. Hoje primeiro,
  // depois os dias mais próximos.
  useEffect(() => {
    const mes = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, "0")}`;
    const hoje = Date.now();
    const ids = notionTasks
      .filter((t) => t.dueDate?.startsWith(mes) && !/realizad|conclu|done/i.test(t.status ?? ""))
      .sort((a, b) => Math.abs(Date.parse(a.dueDate!) - hoje) - Math.abs(Date.parse(b.dueDate!) - hoje))
      .map((t) => t.id);
    if (ids.length) carregarChecklists(ids);
  }, [notionTasks, currentDate]);

  const handleConnectGoogle = async () => {
    setConnectingGoogle(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { toast({ title: "Faça login primeiro", variant: "destructive" }); return; }

      const { data, error } = await supabase.functions.invoke("google-calendar-auth", {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });

      if (error) throw error;
      if (data?.url) window.location.href = data.url;
    } catch (err: any) {
      toast({ title: "Erro ao iniciar autenticação", description: err.message, variant: "destructive" });
    } finally {
      setConnectingGoogle(false);
    }
  };

  const handleSaveNotionDatabase = async () => {
    if (!notionDatabaseId.trim()) {
      toast({ title: "Cole o ID do banco do Notion", variant: "destructive" });
      return;
    }
    // Limpar ID (pode vir como URL completa)
    const cleanId = notionDatabaseId
      .replace("https://www.notion.so/", "")
      .replace("https://notion.so/", "")
      .split("?")[0]
      .split("#")[0]
      .replace(/-/g, "")
      .slice(-32);

    const formattedId = cleanId.length === 32
      ? `${cleanId.slice(0,8)}-${cleanId.slice(8,12)}-${cleanId.slice(12,16)}-${cleanId.slice(16,20)}-${cleanId.slice(20)}`
      : notionDatabaseId;

    await fetchNotionTasks(formattedId);
    setShowNotionInput(false);
  };

  // Helpers do calendário
  const getDaysInMonth = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
  const getFirstDay = (y: number, m: number) => new Date(y, m, 1).getDay();

  const daysInMonth = getDaysInMonth(currentDate.getFullYear(), currentDate.getMonth());
  const firstDay = getFirstDay(currentDate.getFullYear(), currentDate.getMonth());

  const days: (number | null)[] = [];
  for (let i = 0; i < firstDay; i++) days.push(null);
  for (let i = 1; i <= daysInMonth; i++) days.push(i);

  const formatTime = (isoString?: string) => {
    if (!isoString) return "";
    try {
      // Se for apenas HH:mm
      if (/^([01]\d|2[0-3]):[0-5]\d$/.test(isoString)) {
        return isoString === '00:00' ? "" : isoString;
      }
      
      const date = new Date(isoString);
      if (isNaN(date.getTime())) return "";
      const formatted = format(date, "HH:mm");
      return formatted === '00:00' ? "" : formatted;
    } catch (e) {
      return "";
    }
  };

  const googleEventsByDay = useMemo(() => {
    const map = new Map<number, typeof googleEvents>();
    const currentMonth = currentDate.getMonth();
    const currentYear = currentDate.getFullYear();
    
    for (const e of googleEvents) {
      const d = new Date(e.start);
      if (d.getMonth() === currentMonth && d.getFullYear() === currentYear) {
         const day = d.getDate();
         if (!map.has(day)) map.set(day, []);
         map.get(day)!.push(e);
      }
    }
    return map;
  }, [googleEvents, currentDate]);

  const notionTasksByDay = useMemo(() => {
    const map = new Map<number, typeof notionTasks>();
    const currentMonth = currentDate.getMonth();
    const currentYear = currentDate.getFullYear();

    for (const t of notionTasks) {
      if (!t.dueDate) continue;

      let day: number;
      let month: number;
      let year: number;

      // Extrai a data diretamente da string sem conversão de timezone
      // Formato pode ser: "2026-04-15", "2026-04-15T10:00:00-03:00", "2026-04-15T13:00:00Z"
      const datePart = t.dueDate.split('T')[0]; // sempre pega só a parte da data
      if (!datePart || !datePart.includes('-')) continue;

      const parts = datePart.split('-').map(Number);
      if (parts.length !== 3) continue;
      [year, month, day] = parts;
      month = month - 1; // JS months são 0-based

      if (isNaN(year) || isNaN(month) || isNaN(day)) continue;

      if (month === currentMonth && year === currentYear) {
         if (!map.has(day)) map.set(day, []);
         map.get(day)!.push(t);
      }
    }
    return map;
  }, [notionTasks, currentDate]);

  const getEventsForDay = (day: number) => googleEventsByDay.get(day) || [];
  const getNotionTasksForDay = (day: number) => notionTasksByDay.get(day) || [];


  const getEventColor = (colorId?: string) =>
    EVENT_COLORS[colorId ?? "default"] ?? EVENT_COLORS.default;

  const isSameDay = (d1: Date, d2: Date) => 
    d1.getDate() === d2.getDate() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getFullYear() === d2.getFullYear();

  // Helper para extrair data local de uma string sem problema de timezone
  const extractLocalDateParts = (dateStr: string): { year: number; month: number; day: number } | null => {
    const datePart = dateStr.split('T')[0];
    if (!datePart || !datePart.includes('-')) return null;
    const parts = datePart.split('-').map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return null;
    return { year: parts[0], month: parts[1] - 1, day: parts[2] };
  };

  const isSameDayLocal = (dateStr: string, ref: Date): boolean => {
    const parts = extractLocalDateParts(dateStr);
    if (!parts) return false;
    return parts.year === ref.getFullYear() && parts.month === ref.getMonth() && parts.day === ref.getDate();
  };

  const calendarData = useMemo(() => {
    const dataMap = new Map<string, CalendarEvent[]>();

    // "00:00" na prática nunca é um horário real de reunião/tarefa — é o
    // Notion/Google preenchendo meia-noite quando nenhum horário específico
    // foi escolhido. Tratar como "sem horário" (undefined) pra cair no
    // fallback "Dia todo" em vez de mostrar um 00:00 enganoso.
    const extractTimeOrAllDay = (iso: string): string | undefined => {
      if (!iso.includes('T')) return undefined;
      const hhmm = format(new Date(iso), "HH:mm");
      return hhmm === "00:00" ? undefined : hhmm;
    };

    googleEvents.forEach(e => {
      const parts = extractLocalDateParts(e.start);
      if (!parts) return;
      const dateKey = `${parts.year}-${String(parts.month + 1).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
      if (!dataMap.has(dateKey)) dataMap.set(dateKey, []);
      dataMap.get(dateKey)!.push({
        id: e.id,
        name: e.title,
        time: extractTimeOrAllDay(e.start),
        datetime: e.start,
        type: 'google',
        status: e.status
      });
    });

    notionTasks.forEach(t => {
      if (!t.dueDate) return;
      const parts = extractLocalDateParts(t.dueDate);
      if (!parts) return;
      const dateKey = `${parts.year}-${String(parts.month + 1).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
      if (!dataMap.has(dateKey)) dataMap.set(dateKey, []);
      dataMap.get(dateKey)!.push({
        id: t.id,
        name: t.title,
        time: extractTimeOrAllDay(t.dueDate),
        datetime: t.dueDate,
        type: 'notion',
        status: t.status,
        clients: t.clients
      });
    });

    return Array.from(dataMap.entries()).map(([dateStr, events]) => ({
      day: new Date(dateStr + 'T12:00:00'),
      events
    })) as CalendarData[];
  }, [googleEvents, notionTasks]);
  const contributionData = useMemo(() => {
    const counts: Record<string, number> = {};

    // Google Calendar — pega só a parte da data (antes do T) para evitar timezone shift
    googleEvents.forEach(event => {
      const datePart = event.start?.split('T')[0];
      if (datePart) counts[datePart] = (counts[datePart] || 0) + 1;
    });

    // Notion tasks — mesma abordagem
    notionTasks.forEach(task => {
      if (!task.dueDate) return;
      const datePart = task.dueDate.split('T')[0];
      if (datePart) counts[datePart] = (counts[datePart] || 0) + 1;
    });

    return Object.entries(counts).map(([date, count]) => ({ date, count }));
  }, [googleEvents, notionTasks]);

  // Atividades do dia exibido no painel lateral, ordenadas por horário
  const todayItems = useMemo(() => {
    const match = calendarData.find(d =>
      d.day.getFullYear() === panelDate.getFullYear() &&
      d.day.getMonth() === panelDate.getMonth() &&
      d.day.getDate() === panelDate.getDate()
    );
    return (match?.events ?? []).slice().sort((a, b) => {
      if (a.time && b.time) return a.time.localeCompare(b.time);
      if (a.time) return -1;
      if (b.time) return 1;
      return 0;
    });
  }, [calendarData, panelDate]);

  // Recalcula o fade do painel lateral quando a lista muda de tamanho
  // (troca de dia, itens carregando) — mesmo motivo do modal: onScroll
  // não dispara sozinho no primeiro render.
  useEffect(() => {
    const raf = requestAnimationFrame(updateTodayListFade);
    return () => cancelAnimationFrame(raf);
  }, [todayItems, updateTodayListFade]);

  // Rótulo relativo do painel (Hoje / Amanhã / Ontem / data)
  const panelLabel = (() => {
    const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const diff = Math.round((startOfDay(panelDate) - startOfDay(new Date())) / 86400000);
    if (diff === 0) return 'Atividades de Hoje';
    if (diff === 1) return 'Atividades de Amanhã';
    if (diff === -1) return 'Atividades de Ontem';
    return 'Atividades';
  })();

  const shiftPanelDay = (delta: number) => {
    setPanelDate(prev => {
      const d = new Date(prev);
      d.setDate(d.getDate() + delta);
      return d;
    });
  };

  // Abre o modal de edição a partir de um evento do calendário/painel
  const handleEventClick = (event: CalendarEvent) => {
    const googleItem = googleEvents.find(i => i.id === event.id);
    const notionItem = notionTasks.find(i => i.id === event.id);
    if (googleItem) {
      setEditingItem({ ...googleItem, type: 'google' as const });
      setEditTitle(googleItem.title);
      setEditDate(new Date(googleItem.start));
      setEditTime(googleItem.start.includes('T') ? format(new Date(googleItem.start), "HH:mm") : "12:00");
      setIsEditActivityModalOpen(true);
    } else if (notionItem) {
      setEditingItem({ ...notionItem, type: 'notion' as const });
      setEditTitle(notionItem.title);
      const dateStr = notionItem.dueDate!;
      setEditDate(new Date(dateStr));
      setEditTime(dateStr.includes('T') ? format(new Date(dateStr), "HH:mm") : "12:00");
      setIsEditActivityModalOpen(true);
    }
  };

  // Status visual de um evento do painel
  const eventVisualStatus = (event: CalendarEvent): 'done' | 'ongoing' | 'pending' => {
    if (['Realizado', 'REALIZADO', 'done'].includes(event.status ?? '')
      || (event.type === 'google' && event.datetime?.includes('T') && new Date() >= new Date(event.datetime))) return 'done';
    if (['Em andamento', 'EM ANDAMENTO'].includes(event.status ?? '')) return 'ongoing';
    return 'pending';
  };

  if (!isReady) return <PageLoader />;

  return (
    <div className="space-y-6 md:space-y-8 animate-fade-in relative pb-10">
      {/* O Histórico de Produtividade fica ABAIXO do calendário de propósito —
          não é decisão de layout, é contorno de um bug de renderização.

          O header é `position: fixed` e tem `backdrop-filter`. Sempre que algo
          dentro dele repinta (hover num item do menu, por exemplo), o Chrome
          recalcula o backdrop do header e arrasta junto o primeiro card de
          vidro logo abaixo, "acendendo" uma tarja clara nele e nos elementos
          ao redor. Isolado por eliminação no navegador: só some tirando o
          `backdrop-filter` do header, ou tirando o card daquela posição.

          Como o Histórico era o primeiro elemento da página, era ele que
          levava a tarja. Descendo ele, a posição do topo fica com o cabeçalho
          do calendário (que não é vidro) e o defeito não tem onde aparecer.

          ATENÇÃO: isto esconde o sintoma, não corrige a causa. Se algum dia um
          card com `.liquid-glass` voltar para o topo desta tela, a tarja
          volta junto. A correção de verdade é o header sem `backdrop-filter`
          (avaliado e recusado por custo visual). */}
      {/* Até 1023px: o calendário e, logo abaixo, as atividades do dia escolhido.
          A partir de lg: lado a lado, com a altura da tela, como sempre foi. */}
      <div className="flex flex-col gap-4 lg:h-[calc(100dvh-3rem)] lg:min-h-[620px] lg:flex-row">
      {/* Sem overflow-hidden: clipava a sombra externa do card de vidro do
          calendário, criando "pontas" escuras nos cantos. */}
      <div className="flex-1 min-w-0 flex">
        <FullScreenCalendar
          data={calendarData}
          onDaySelect={(date: Date) => (compacto ? setPanelDate(date) : setSelectedDay(date.getDate()))}
          onToggleLock={(date: Date) => toggleLockDay(date.getDate())}
          isDayLocked={(date: Date) => lockedDays.includes(format(date, "yyyy-MM-dd"))}
          rightActions={
            // A agenda se atualiza sozinha (ao abrir, ao trocar de mês e ao voltar
            // para a aba). Botão só quando a conexão caiu e é preciso refazê-la.
            <div className="contents">
              {googleConnected === false && (
                <LiquidGlassButton onClick={handleConnectGoogle} disabled={connectingGoogle} className={BOTAO_CONECTAR}>
                  {connectingGoogle ? <Loader2 className="w-4 h-4 animate-spin" /> : <Refresh className="w-4 h-4" />}
                  Conectar Google
                </LiquidGlassButton>
              )}
              {notionConnected === false && (
                <LiquidGlassButton onClick={handleConnectNotion} disabled={connectingNotion} className={BOTAO_CONECTAR}>
                  {connectingNotion ? <Loader2 className="w-4 h-4 animate-spin" /> : <Refresh className="w-4 h-4" />}
                  Conectar Notion
                </LiquidGlassButton>
              )}
            </div>
          }
          onAddEvent={(day) => {
            setNewEventDate(format(day, "yyyy-MM-dd"));
            setIsCreateModalOpen(true);
          }}
          onEventClick={handleEventClick}
          onDateChange={(date) => setCurrentDate(date)}
        />
      </div>

      {/* Painel lateral — Atividades do dia (navegável) */}
      <aside className="flex w-full shrink-0 flex-col overflow-hidden rounded-3xl surface-flat lg:w-[340px]">
        <div className="p-5 border-b border-white/[0.06] shrink-0 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-lg font-semibold text-white tracking-tight">{panelLabel}</h3>
            <p className="text-white/70 text-xs mt-0.5 truncate first-letter:uppercase">
              {panelDate.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {/* Trancar o dia (o modal do dia, que tinha isto, só existe a partir de lg). */}
            {compacto && panelDate.getMonth() === currentDate.getMonth() && panelDate.getFullYear() === currentDate.getFullYear() && (
              <button
                onClick={() => toggleLockDay(panelDate.getDate())}
                title={isDayLocked(panelDate.getDate()) ? "Destrancar dia" : "Trancar dia"}
                className={cn(
                  "w-8 h-8 rounded-lg flex items-center justify-center transition-colors",
                  isDayLocked(panelDate.getDate()) ? "bg-red-500/20 text-red-300" : "text-white/70 hover:text-white hover:bg-white/10",
                )}
              >
                {isDayLocked(panelDate.getDate()) ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
              </button>
            )}
            <button
              onClick={() => shiftPanelDay(-1)}
              title="Dia anterior"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 transition-colors"
            >
              <ArrowLeft2 className="w-4 h-4" />
            </button>
            <button
              onClick={() => setPanelDate(new Date())}
              title="Hoje"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 transition-colors"
            >
              <CalendarIcon className="w-4 h-4" />
            </button>
            <button
              onClick={() => shiftPanelDay(1)}
              title="Próximo dia"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 transition-colors"
            >
              <ArrowRight2 className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div
          ref={todayListRef}
          onScroll={updateTodayListFade}
          className="px-4 pt-4 pb-6 space-y-3 custom-scrollbar scrollbar-hide lista-4 lg:flex-1 lg:min-h-0 lg:overflow-y-auto lg:pb-8"
          style={edgeFadeStyle(todayListFade)}
        >
          {todayItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 gap-3 opacity-60 lg:py-16">
              <CalendarIcon className="w-10 h-10" />
              <p className="text-sm text-white text-center">Nenhuma atividade<br />neste dia</p>
            </div>
          ) : (
            todayItems.map((event) => {
              const st = eventVisualStatus(event);
              return (
                <div
                  key={event.id}
                  onClick={() => handleEventClick(event)}
                  className="status-card rounded-2xl p-4 cursor-pointer transition-all hover:brightness-110"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-white font-semibold text-sm leading-snug line-clamp-2">{event.name}</h4>
                    {st !== 'pending' && (
                      <span className={cn(
                        "shrink-0 text-[11px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full",
                        st === 'done' ? "bg-green-500/20 text-white" : "bg-blue-500/20 text-white"
                      )}>
                        {st === 'done' ? 'Concluído' : 'Andamento'}
                      </span>
                    )}
                  </div>
                  {event.clients && event.clients.length > 0 && (
                    <p className="text-white/70 text-xs mt-1 truncate">{event.clients[0]}</p>
                  )}
                  {/* Sem horário (dia todo) não mostra nada; com horário, relógio no
                      mesmo tom do texto (o roxo escuro sumia no fundo). */}
                  {event.time && (
                    <div className="flex items-center gap-1.5 mt-3 text-white/70">
                      <Clock className="w-3.5 h-3.5" />
                      <span className="text-xs font-bold">{event.time}</span>
                    </div>
                  )}
                  <div className="mt-3 h-1 rounded-full bg-white/10 overflow-hidden">
                    <div className={cn(
                      "h-full rounded-full",
                      st === 'done' ? "w-full bg-green-400" : st === 'ongoing' ? "w-1/2 bg-blue-400" : "w-1/4 bg-white/20"
                    )} />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>
      </div>

      <GitHubCalendar data={contributionData} />


      {/* Modal do Dia Selecionado */}
      <Dialog open={selectedDay !== null} onOpenChange={(open) => !open && setSelectedDay(null)}>
        <DialogContent
          className="sm:max-w-[880px] h-[85vh] text-white !overflow-hidden"
          chip={
            <DialogTitle className="truncate font-semibold tracking-tight">
              {selectedDay} de {MONTHS[currentDate.getMonth()]}
            </DialogTitle>
          }
        >
          {/* Body — 2 colunas (empilha em telas pequenas). No celular as duas
              partes (lista e formulário) NÃO rolam cada uma no seu quadradinho:
              o corpo todo rola junto, uma coluna só. A rolagem própria de cada
              lado só vale a partir de md. */}
          <div className="flex flex-col md:flex-row flex-1 min-h-0 overflow-y-auto md:overflow-hidden border-t border-white/[0.06]">
            <style>{`
              .custom-scrollbar::-webkit-scrollbar {
                width: 6px;
              }
              .custom-scrollbar::-webkit-scrollbar-track {
                background: transparent;
              }
              .custom-scrollbar::-webkit-scrollbar-thumb {
                background: rgba(104, 41, 192, 0.2);
                border-radius: 10px;
              }
              .custom-scrollbar::-webkit-scrollbar-thumb:hover {
                background: rgba(104, 41, 192, 0.4);
              }
            `}</style>

            {/* Esquerda: lista de atividades.
                mask-image: fade suave no topo/base da área de scroll — sem
                isso, ao rolar, o card mais próximo da borda fica "colado"
                nela (corta em linha reta contra o header/canto arredondado
                do modal). O fade dá a sensação de que o conteúdo desliza
                PARA DENTRO de um viewport contido, em vez de ser cortado.

                Só liga o fade de cada lado quando `dayModalFade` diz que
                ainda tem conteúdo escondido pra esse lado (ver
                updateDayModalFade) — fixo nos dois lados sempre, o primeiro
                card (sem nada acima pra esconder) ficava apagado à toa. */}
            <div
              ref={dayModalListRef}
              onScroll={updateDayModalFade}
              className="shrink-0 md:shrink md:flex-1 md:min-h-0 md:overflow-y-auto custom-scrollbar scrollbar-hide p-4 md:p-5 border-b md:border-b-0 md:border-r border-white/[0.06]"
              style={edgeFadeStyle(dayModalFade)}
            >
              <div>
            {selectedDay && (() => {
              const dayEvents = getEventsForDay(selectedDay);
              const dayTasks = getNotionTasksForDay(selectedDay);
              const idsAbertos = dayTasks
                .filter((t) => !/realizad|conclu|done/i.test(t.status ?? ""))
                .map((t) => t.id);
              if (idsAbertos.length) queueMicrotask(() => carregarChecklists(idsAbertos));

              const allItems = [
                ...dayEvents.map(e => {
                   let clientName = undefined;
                   if (e.title && e.title.includes(' - ')) {
                       const parts = e.title.split(' - ');
                       clientName = parts[parts.length - 1].trim();
                   }
                   return { 
                     type: 'google' as const, 
                     id: e.id, 
                     title: e.title, 
                     time: e.start, 
                     end: e.end,
                     isAllDay: e.allDay,
                     color: getEventColor(e.colorId).split(' ')[0] || 'bg-primary/20', 
                     meetLink: e.hangoutLink,
                     status: undefined,
                     client: clientName
                   };
                }),
                ...dayTasks.map(t => {
                   let time = t.dueDate;
                   let isAllDay = !t.time || t.time === '00:00';
                   
                   if (t.dueDate && t.dueDate.includes('T')) {
                     // Se o dueDate já vier com T, ele já tem a hora
                     time = t.dueDate;
                     const parts = t.dueDate.split('T');
                     if (parts[1] && parts[1] !== '00:00' && parts[1] !== '00:00:00' && !parts[1].startsWith('00:00')) {
                       isAllDay = false;
                     }
                   } else if (t.dueDate) {
                     time = t.time ? `${t.dueDate}T${t.time}` : `${t.dueDate}T00:00`;
                   }

                   return { 
                    type: 'notion' as const, 
                    id: t.id, 
                    title: t.title, 
                    time: time, 
                    isAllDay: isAllDay,
                    color: 'bg-white/10', 
                    meetLink: undefined,
                    status: t.status,
                    clients: t.clients,
                    client: t.clients?.[0],
                    recurrence: t.recurrence
                   };
                })
              ];

              // Ordenação padrão: com hora primeiro, sem hora por último
              const defaultSorted = [...allItems].sort((a, b) => {
                const hasTimeA = a.time && !(a as any).isAllDay;
                const hasTimeB = b.time && !(b as any).isAllDay;

                if (hasTimeA && hasTimeB) {
                  return new Date(a.time!).getTime() - new Date(b.time!).getTime();
                }
                if (hasTimeA) return -1;
                if (hasTimeB) return 1;
                return 0;
              });

              // Aplica ordem customizada salva (se existir), mantendo novos itens no fim
              const key = dayKey(selectedDay);
              const savedOrder = activityOrder[key];
              let sortedItems = defaultSorted;
              if (savedOrder && savedOrder.length > 0) {
                const indexOf = (id: string) => {
                  const i = savedOrder.indexOf(id);
                  return i === -1 ? Number.MAX_SAFE_INTEGER : i;
                };
                sortedItems = [...allItems].sort((a, b) => {
                  const ia = indexOf(a.id), ib = indexOf(b.id);
                  if (ia === ib) {
                    // ambos novos (não salvos): usa ordem padrão por tempo
                    return defaultSorted.indexOf(a) - defaultSorted.indexOf(b);
                  }
                  return ia - ib;
                });
              }

              if (sortedItems.length === 0) {
                return <p className="text-sm text-white/50 text-center py-4">Nenhum evento neste dia.</p>;
              }

              // A fazer em cima (cards, arrastáveis); concluídas embaixo, em linhas compactas.
              const statusDe = (item: any): 'done' | 'ongoing' | 'pending' =>
                item.status === 'Realizado' || item.status === 'done' || isPastMeeting(item)
                  ? 'done'
                  : item.status === 'Em andamento' || isOngoing(item) ? 'ongoing' : 'pending';
              const pendentes = sortedItems.filter((i) => statusDe(i) !== 'done');
              const concluidos = sortedItems.filter((i) => statusDe(i) === 'done');

              const handleDragEnd = (result: DropResult) => {
                if (!result.destination) return;
                const reordered = [...pendentes];
                const [moved] = reordered.splice(result.source.index, 1);
                reordered.splice(result.destination.index, 0, moved);
                saveActivityOrder(key, [...reordered, ...concluidos].map(i => i.id));
              };

              return (
                <>
                <p className="mb-3 px-1 text-[11px] font-bold uppercase tracking-widest text-white/50">
                  A fazer · {pendentes.length}
                </p>
                {pendentes.length === 0 && (
                  <p className="mb-2 flex items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.03] px-4 py-3 text-sm text-white/50">
                    <TickCircle size={16} variant="Bold" className="text-green-400" /> Tudo feito por hoje.
                  </p>
                )}
                <DragDropContext onDragEnd={handleDragEnd}>
                  <Droppable droppableId="day-activities">
                    {(provided) => (
                      <div ref={provided.innerRef} {...provided.droppableProps} className="space-y-3">
                        {pendentes.map((item, index) => (
                          <Draggable key={item.id} draggableId={item.id} index={index}>
                            {(prov, snapshot) => {
                              const cardStatus: 'done' | 'ongoing' | 'pending' =
                                item.status === 'Realizado' || item.status === 'done' || isPastMeeting(item)
                                  ? 'done'
                                  : item.status === 'Em andamento' || isOngoing(item)
                                  ? 'ongoing'
                                  : 'pending';
                              const abrirEdicao = () => {
                                setEditingItem(item);
                                setIsEditActivityModalOpen(true);
                              };
                              const nomeCliente: string | undefined =
                                (item as any).clients?.length > 0
                                  ? (item as any).clients.join(', ')
                                  : (item as any).client;
                              // Mesmo card desconstruído dos números do Dashboard
                              // (MRR…): o chip leva o status e o arrasto, e o
                              // círculo encaixado no recorte é o botão de editar.
                              // O Draggable precisa de um elemento com ref — o
                              // DeconstructedCard não repassa ref, então ele mora
                              // dentro deste wrapper.
                              const cardEl = (
                <div
                  ref={prov.innerRef}
                  {...prov.draggableProps}
                  onClick={abrirEdicao}
                  className={cn(
                    "group cursor-pointer transition-[filter] hover:brightness-110",
                    snapshot.isDragging && "drop-shadow-2xl"
                  )}
                >
                  <DeconstructedCard
                    className={snapshot.isDragging ? "dc-voando" : undefined}
                    circle={
                      <button
                        type="button"
                        title="Editar atividade"
                        onClick={(e) => { e.stopPropagation(); abrirEdicao(); }}
                        className="liquid-glass flex h-full w-full items-center justify-center !rounded-full transition-transform hover:scale-105 active:scale-95"
                      >
                        <Edit className="relative z-10 w-[18px] h-[18px] text-white" />
                      </button>
                    }
                    chip={
                      <div className="flex min-w-0 items-center gap-2">
                        <div
                          {...prov.dragHandleProps}
                          onClick={(e) => e.stopPropagation()}
                          className="-ml-1 flex shrink-0 items-center text-white/50 outline-none hover:text-white/70 focus-visible:text-white focus-visible:ring-0 cursor-grab active:cursor-grabbing transition-colors"
                          title="Arraste para reordenar"
                        >
                          <GripVertical className="w-4 h-4" />
                        </div>
                        <span
                          className={cn(
                            "h-2 w-2 shrink-0 rounded-full",
                            cardStatus === 'done' ? "bg-green-400" : cardStatus === 'ongoing' ? "bg-blue-400" : "bg-white/20"
                          )}
                        />
                        <span className="truncate text-[11px] font-black uppercase tracking-widest text-white/70">
                          {cardStatus === 'done' ? 'Concluído' : cardStatus === 'ongoing' ? 'Em andamento' : 'Pendente'}
                        </span>
                      </div>
                    }
                  >
                    <div className="flex items-center gap-2 -mt-2">
                      <h4 className="text-sm font-semibold text-white tracking-tight leading-snug">
                        {item.title}
                      </h4>
                      {item.meetLink && (
                        <motion.a
                          href={item.meetLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          title="Abrir reunião"
                          className="text-white/50 hover:text-white transition-colors flex-shrink-0 flex items-center"
                        >
                          <ExportSquare className="w-4 h-4" />
                        </motion.a>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5">
                      {/* Hora só em atividade com horário; tarefa do dia não mostra nada. */}
                      {item.time && !item.isAllDay && (
                        <div className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-white/50" />
                          <span className="text-xs font-bold text-white/70">{formatTime(item.time)}</span>
                        </div>
                      )}
                      {nomeCliente && (
                        <div className="flex min-w-0 items-center gap-1.5">
                          <Tag className="w-3.5 h-3.5 flex-shrink-0 text-white/50" />
                          <span className="truncate max-w-[220px] text-xs font-semibold text-white/70">{nomeCliente}</span>
                        </div>
                      )}
                    </div>
                    {item.type === 'notion' && cardStatus !== 'done' && <ProximoItemChecklist taskId={item.id} />}
                  </DeconstructedCard>
                </div>
                              );
                              return snapshot.isDragging ? createPortal(cardEl, document.body) : cardEl;
                            }}
                          </Draggable>
                        ))}
                        {provided.placeholder}
                      </div>
                    )}
                  </Droppable>
                </DragDropContext>
                {concluidos.length > 0 && (
                  <div className="mt-6">
                    <button
                      type="button"
                      onClick={() => setMostrarConcluidas((v) => !v)}
                      className="flex w-full items-center gap-1.5 px-1 text-[11px] font-bold uppercase tracking-widest text-white/50 transition-colors hover:text-white/70"
                    >
                      Concluídas · {concluidos.length}
                      <ArrowDown2 size={12} className={cn("transition-transform duration-300", !mostrarConcluidas && "-rotate-90")} />
                    </button>
                    <AnimatePresence initial={false}>
                    {mostrarConcluidas && (
                      <motion.div
                        key="concluidas"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                        className="overflow-hidden"
                      >
                      <div className="space-y-1.5 pt-2.5">
                        {concluidos.map((item, n) => {
                          const cliente = (item as any).clients?.length > 0 ? (item as any).clients.join(', ') : (item as any).client;
                          return (
                            <motion.button
                              type="button"
                              key={item.id}
                              initial={{ opacity: 0, y: -6 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ duration: 0.25, ease: "easeOut", delay: 0.05 + n * 0.045 }}
                              onClick={() => { setEditingItem(item); setIsEditActivityModalOpen(true); }}
                              className="flex w-full items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.03] px-3.5 py-2.5 text-left transition-colors hover:bg-white/[0.06]"
                            >
                              <TickCircle size={16} variant="Bold" className="shrink-0 text-green-400/80" />
                              <span className="min-w-0 flex-1 truncate text-sm text-white/50 line-through decoration-white/20">{item.title}</span>
                              {item.time && !(item as any).isAllDay && (
                                <span className="shrink-0 text-[11px] font-semibold text-white/50">{formatTime(item.time)}</span>
                              )}
                              {cliente && <span className="max-w-[130px] shrink-0 truncate text-[11px] font-semibold text-white/50">{cliente}</span>}
                            </motion.button>
                          );
                        })}
                      </div>
                      </motion.div>
                    )}
                    </AnimatePresence>
                  </div>
                )}
                </>
              );
            })()}
            </div>
            </div>

            {/* Direita: formulário (rótulo em cima de cada campo, sem caixas dentro de caixas) */}
            <div className="w-full md:w-[380px] shrink-0 md:overflow-y-auto overflow-x-hidden scrollbar-hide p-4 md:p-5 flex flex-col gap-5">
              <div className="flex items-center justify-between gap-3">
                <p className="whitespace-nowrap text-sm font-semibold text-white">
                  <TrocaTexto>{createMeetLink ? "Novo evento no Google" : "Nova atividade"}</TrocaTexto>
                </p>
                <label
                  className={cn(
                    "flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border py-1 pl-2.5 pr-1 text-[11px] font-bold uppercase tracking-widest transition-[color,background-color,border-color] duration-300",
                    selectedDay && isDayLocked(selectedDay)
                      ? "border-red-500/30 bg-red-500/10 text-red-400"
                      : "border-white/10 text-white/50 hover:text-white/70"
                  )}
                  title="Trancar o dia bloqueia novas atividades"
                >
                  Trancar dia
                  <Switch
                    checked={selectedDay ? isDayLocked(selectedDay) : false}
                    onCheckedChange={() => selectedDay && toggleLockDay(selectedDay)}
                    altura={18}
                  />
                </label>
              </div>

              <div className={`flex flex-col gap-4 transition-[opacity,filter] duration-500 ${selectedDay && isDayLocked(selectedDay) ? 'opacity-40 pointer-events-none grayscale' : ''}`}>
                <div className="space-y-1.5">
                  <Label className={ROTULO_FORM}>Título</Label>
                  <Input
                    type="text"
                    placeholder="O que precisa ser feito"
                    className={CAMPO_FORM}
                    value={newEventTitle}
                    onChange={(e) => setNewEventTitle(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleCreateActivity(false)}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className={ROTULO_FORM}>Horário</Label>
                    <TimePicker value={newEventTime} onChange={(time) => setNewEventTime(time)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className={ROTULO_FORM}>Repetir</Label>
                    <Select value={recurrenceType || "none"} onValueChange={(val) => setRecurrenceType(val === "none" ? "" as any : val as any)}>
                      <SelectTrigger className={cn("w-full h-10 rounded-xl bg-white/[0.06] border-white/10 text-sm text-white transition-colors focus:border-white/20 data-[state=open]:border-white/20", !recurrenceType && VALOR_VAZIO)}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Nunca</SelectItem>
                        <SelectItem value="daily">Diária</SelectItem>
                        <SelectItem value="weekly">Semanal</SelectItem>
                        <SelectItem value="biweekly">Quinzenal</SelectItem>
                        <SelectItem value="monthly">Mensal</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className={ROTULO_FORM}>Cliente</Label>
                  <Input
                    type="text"
                    placeholder="Opcional"
                    className={CAMPO_FORM}
                    value={newEventClient}
                    onChange={(e) => setNewEventClient(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleCreateActivity(false)}
                  />
                </div>

                <Recolhe aberto={!createMeetLink} margem={[-16, 0]}>
                  <div className="space-y-1.5">
                    <Label className={ROTULO_FORM}>Checklist</Label>
                    <EditorChecklist itens={newEventChecklist} onChange={setNewEventChecklist} />
                  </div>
                </Recolhe>

                <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-white/10 pt-4">
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-white">Reunião no Google Meet</span>
                    <TrocaTexto className="text-xs text-white/50">{createMeetLink ? "Cria o evento com link no Google Agenda" : "Desligado: salva como tarefa no Notion"}</TrocaTexto>
                  </span>
                  <Switch checked={createMeetLink} onCheckedChange={setCreateMeetLink} />
                </label>

                <LiquidGlassButton
                  tint="primary"
                  disabled={creatingEvent || !newEventTitle.trim()}
                  onClick={() => handleCreateActivity(false)}
                  className="w-full h-11 text-xs font-bold uppercase tracking-widest"
                >
                  {creatingEvent ? <Loader2 className="w-4 h-4 animate-spin" /> : "Adicionar"}
                </LiquidGlassButton>
              </div>
            </div>

          </div>{/* fim body */}
        </DialogContent>
      </Dialog>

      <Dialog open={isCreateModalOpen} onOpenChange={(open) => !open && setIsCreateModalOpen(false)}>
        <DialogContent
          className="sm:max-w-[450px] max-h-[90vh] text-white"
          chip={
            <DialogTitle className="font-semibold tracking-tight">
              <TrocaTexto>{createMeetLink ? "Novo Evento no Google" : "Nova Tarefa no Notion"}</TrocaTexto>
            </DialogTitle>
          }
        >
          <DialogDescription className="px-5 pt-1 text-white/70">
            Preencha os detalhes da nova atividade
          </DialogDescription>
          <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden scrollbar-hide p-5 space-y-3">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-white/50 uppercase tracking-widest">Título</label>
              <input 
                type="text"
                placeholder="Ex: Reunião com Cliente"
                value={newEventTitle}
                onChange={(e) => setNewEventTitle(e.target.value)}
                className="w-full bg-white/[0.03] border border-white/[0.06] focus:border-white/40 text-white placeholder:text-white/50 h-10 rounded-xl px-4 transition-all outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-white/50 uppercase tracking-widest">Cliente</label>
              <input 
                type="text"
                placeholder="Nome do cliente"
                value={newEventClient}
                onChange={(e) => setNewEventClient(e.target.value)}
                className="w-full bg-white/[0.03] border border-white/[0.06] focus:border-white/40 text-white placeholder:text-white/50 h-10 rounded-xl px-4 transition-all outline-none"
              />
            </div>

            <Recolhe aberto={!createMeetLink} margem={[0, 12]}>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-white/50 uppercase tracking-widest">Checklist (opcional)</label>
                <EditorChecklist itens={newEventChecklist} onChange={setNewEventChecklist} />
              </div>
            </Recolhe>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-white/50 uppercase tracking-widest">Data</label>
                <DatePicker curto className="h-10" 
                  date={newEventDate ? new Date(newEventDate + 'T12:00:00') : undefined}
                  setDate={(date) => setNewEventDate(date ? format(date, "yyyy-MM-dd") : "")}
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-white/50 uppercase tracking-widest">Horário</label>
                <TimePicker 
                  value={newEventTime}
                  onChange={setNewEventTime}
                />
              </div>
            </div>

            <div className="space-y-1 p-3 bg-white/[0.03] rounded-xl mt-1">
               <label className="text-[11px] font-bold text-white/50 uppercase tracking-widest">Recorrencia</label>
               <Select
                 value={recurrenceType || "none"}
                 onValueChange={(val) => {
                   const type = val === "none" ? "" : val;
                   setRecurrenceType(type as any);
                 }}
               >
                 <SelectTrigger className={cn("w-full bg-white/[0.03] border-white/[0.06] text-white/70 h-9", !recurrenceType && VALOR_VAZIO)}>
                   <SelectValue placeholder="Selecione a recorrência" />
                 </SelectTrigger>
                 <SelectContent>
                   <SelectItem value="none">Nunca</SelectItem>
                   <SelectItem value="daily">Diária</SelectItem>
                   <SelectItem value="weekly">Semanal</SelectItem>
                   <SelectItem value="biweekly">Quinzenal</SelectItem>
                   <SelectItem value="monthly">Mensal</SelectItem>
                 </SelectContent>
               </Select>
            </div>

            <div className="flex items-center justify-between p-3 bg-white/[0.03] border border-white/[0.06] rounded-xl mt-1">
              <div className="space-y-0.5">
                <Label className="text-xs font-bold text-white/50 uppercase tracking-widest cursor-pointer" onClick={() => setCreateMeetLink(!createMeetLink)}>Google Meet / Call</Label>
                <p className="text-white/50 text-[11px] text-balance mt-0.5">
                  <TrocaTexto>{createMeetLink ? "Será criado um evento com Call no Meet." : "Será criada uma linha no Notion."}</TrocaTexto>
                </p>
              </div>
              <Switch
                checked={createMeetLink}
                onCheckedChange={(checked) => setCreateMeetLink(checked)}
              />
            </div>

          </div>
          <div className="flex items-center justify-end gap-6 px-5 py-4 border-t border-white/[0.06] shrink-0">
              <motion.div 
              >
                <button type="button" onClick={() => setIsCreateModalOpen(false)} className="acao-texto">Cancelar</button>
              </motion.div>
              <motion.div
                className="flex-[2]"
                transition={{ type: "spring", stiffness: 400, damping: 17 }}
              >
                <LiquidGlassButton
                  tint="primary"
                  disabled={creatingEvent || !newEventTitle.trim() || !newEventDate || (createMeetLink && !newEventTime)}
                  onClick={() => handleCreateActivity(true)}
                  className="h-11 px-8 text-xs font-bold uppercase tracking-widest"
                >
                   {creatingEvent ? <Loader2 className="w-4 h-4 animate-spin" /> : (
                     <>
                       <Save className="w-4 h-4" />
                       Salvar
                     </>
                   )}
                </LiquidGlassButton>
              </motion.div>
            </div>
        </DialogContent>
      </Dialog>

      {/* Modal de Edição de Atividade */}
      <Dialog open={isEditActivityModalOpen} onOpenChange={(open) => !open && setIsEditActivityModalOpen(false)}>
        <DialogContent
          className="sm:max-w-[450px] text-white"
          chip={
            <DialogTitle className="truncate font-semibold tracking-tight">
              Editar {editingItem?.type === 'google' ? 'Evento' : editingItem?.type === 'notion' ? 'Tarefa Notion' : 'Atividade Recorrente'}
            </DialogTitle>
          }
        >
          <DialogDescription className="px-5 pt-1 text-white/70">
            Altere os detalhes desta atividade
          </DialogDescription>
          
          <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden scrollbar-hide p-5 space-y-3">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-white/50 uppercase tracking-widest">Título</label>
              <input 
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full bg-white/[0.03] border border-white/[0.06] focus:border-white/40 text-white placeholder:text-white/50 h-10 rounded-xl px-4 transition-all outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-white/50 uppercase tracking-widest">Data</label>
                <DatePicker curto className="h-10" 
                  date={editDate}
                  setDate={setEditDate}
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-white/50 uppercase tracking-widest">Horário</label>
                <TimePicker
                  value={editTime}
                  onChange={setEditTime}
                />
              </div>
            </div>

            {editingItem?.type === 'notion' && (
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-white/50 uppercase tracking-widest">Cliente</label>
                  <input
                    type="text"
                    value={editClient}
                    onChange={(e) => setEditClient(e.target.value)}
                    placeholder="Nome do cliente"
                    className="w-full bg-white/[0.03] border border-white/[0.06] focus:border-white/40 text-white placeholder:text-white/50 h-10 rounded-xl px-4 transition-all outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-white/50 uppercase tracking-widest">Recorrência</label>
                  <Select value={editRecurrence || "none"} onValueChange={(val) => setEditRecurrence(val === "none" ? "" : val as any)}>
                    <SelectTrigger className={cn("w-full bg-white/[0.03] border-white/[0.06] text-white/70 h-10 text-sm", !editRecurrence && VALOR_VAZIO)}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Nunca</SelectItem>
                      <SelectItem value="daily">Diária</SelectItem>
                      <SelectItem value="weekly">Semanal</SelectItem>
                      <SelectItem value="biweekly">Quinzenal</SelectItem>
                      <SelectItem value="monthly">Mensal</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            {editingItem?.type === 'notion' && <ChecklistTarefa taskId={editingItem.id} />}

            {(editingItem?.type === 'notion' || editingItem?.type === 'crm') && (
               <div className="space-y-2 pt-1">
                 <label className="text-[11px] font-bold text-white/50 uppercase tracking-widest">Status da Atividade</label>
                 <div className="grid grid-cols-2 gap-3 w-full">
                   <motion.div
                     className="w-full"
                   >
                     <button 
                       onClick={() => {
                         if (editingItem?.type === 'notion') {
                           handleUpdateNotionTask(editingItem.id, { status: "Realizado" });
                         }
                         setIsEditActivityModalOpen(false);
                       }}
                       className="acao-vidro !h-10 w-full justify-center"
                     >
                       <TickCircle className="w-4 h-4 text-emerald-300" />
                       Realizado
                     </button>
                   </motion.div>
                   
                   <motion.div
                     className="w-full"
                   >
                     <button 
                       onClick={() => {
                         if (editingItem?.type === 'notion') {
                           handleUpdateNotionTask(editingItem.id, { status: "Em andamento" });
                         }
                         setIsEditActivityModalOpen(false);
                       }}
                       className="acao-vidro !h-10 w-full justify-center"
                     >
                       <Clock className="w-4 h-4 text-blue-300" />
                       Andamento
                     </button>
                   </motion.div>
                 </div>
               </div>
            )}

          </div>
          <div className="flex items-center justify-between gap-6 px-5 py-4 border-t border-white/[0.06] shrink-0">
              <button
                type="button"
                onClick={handleDeleteActivity}
                title="Excluir Atividade"
                aria-label="Excluir Atividade"
                className="acao-vidro so-icone perigo"
              >
                <Trash className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-6">
                <button type="button" onClick={() => setIsEditActivityModalOpen(false)} className="acao-texto">Cancelar</button>
                <LiquidGlassButton tint="primary" onClick={handleSaveEdit} className="h-11 px-8 text-xs font-bold uppercase tracking-widest">
                  <Save className="w-4 h-4" />
                  Salvar
                </LiquidGlassButton>
              </div>
            </div>
        </DialogContent>
      </Dialog>

      <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <DialogContent
          className="text-white max-w-sm !overflow-hidden"
          chip={
            <DialogTitle className="flex items-center gap-2 font-semibold tracking-tight">
              <Warning2 className="w-5 h-5 text-red-500" />
              Confirmar Exclusão
            </DialogTitle>
          }
        >
          <div className="p-6 space-y-6">
            <DialogDescription className="text-white/70 text-sm leading-relaxed">
              Tem certeza que deseja excluir esta {editingItem?.type === 'google' ? 'atividade' : 'tarefa'}?
              {editingItem?.type === 'google' ? ' Esta ação também removerá o evento do Google Calendar.' : ' Esta ação removerá permanentemente do Notion.'}
            </DialogDescription>
            <motion.div
              className="flex justify-end"
            >
              <LiquidGlassButton
                tint="danger"
                onClick={confirmDeleteActivity}
                className="h-11 px-8 text-xs font-bold uppercase tracking-widest"
              >
                Excluir
              </LiquidGlassButton>
            </motion.div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
