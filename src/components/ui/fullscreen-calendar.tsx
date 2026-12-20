"use client"

import * as React from "react"
import {
  add,
  eachDayOfInterval,
  endOfWeek,
  format,
  getDay,
  isEqual,
  isSameDay,
  isSameMonth,
  isToday,
  parse,
  startOfToday,
  startOfWeek,
} from "date-fns"
import { ptBR } from "date-fns/locale"
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  PlusIcon,
  SearchIcon,
  Calendar as CalendarIcon,
  LockIcon,
  LockOpenIcon,
} from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { LiquidGlassButton } from "@/components/ui/liquid-glass-button"
import { Separator } from "@/components/ui/separator"
import { useMediaQuery } from "@/hooks/use-media-query"
import { PillTabs } from "@/components/ui/pill-tabs"

export interface CalendarEvent {
  id: string
  name: string
  time?: string
  datetime: string
  type: 'google' | 'notion' | 'crm'
  color?: string
  status?: string
  clients?: string[]
}

export interface CalendarData {
  day: Date
  events: CalendarEvent[]
}

interface FullScreenCalendarProps {
  data: CalendarData[]
  onAddEvent?: (day: Date) => void
  onEventClick?: (event: CalendarEvent) => void
  onDaySelect?: (day: Date) => void
  onDateChange?: (date: Date) => void
  onToggleLock?: (day: Date) => void
  isDayLocked?: (day: Date) => boolean
  leftActions?: React.ReactNode
  rightActions?: React.ReactNode
}

const BOTAO_DIA = "flex h-6 w-6 items-center justify-center rounded-full transition-[opacity,background-color,color] duration-200"

const colStartClasses = [
  "",
  "col-start-2",
  "col-start-3",
  "col-start-4",
  "col-start-5",
  "col-start-6",
  "col-start-7",
]

export function FullScreenCalendar({ data, onAddEvent, onEventClick, onDaySelect, onDateChange, onToggleLock, isDayLocked, leftActions, rightActions }: FullScreenCalendarProps) {
  const today = startOfToday()
  const [selectedDay, setSelectedDay] = React.useState(today)
  const [currentMonth, setCurrentMonth] = React.useState(
    format(today, "MMM-yyyy"),
  )
  const firstDayCurrentMonth = parse(currentMonth, "MMM-yyyy", new Date())
  // Telas até 1023px (celular e tablet em pé) usam a visão compacta, no estilo
  // do app Calendário do iPhone: o mês vira uma grade enxuta (número e pontos)
  // e as atividades do dia escolhido aparecem logo abaixo, sem abrir modal.
  const compacto = !useMediaQuery("(min-width: 1024px)")
  // Só no compacto: mês inteiro ou só a semana do dia escolhido.
  const [visao, setVisao] = React.useState<"mes" | "semana">("mes")
  const semana = compacto && visao === "semana"

  const days = semana
    ? eachDayOfInterval({ start: startOfWeek(selectedDay), end: endOfWeek(selectedDay) })
    : // Sempre 6 semanas: a grade tem o mesmo tamanho em todos os meses.
      eachDayOfInterval({
        start: startOfWeek(firstDayCurrentMonth),
        end: add(startOfWeek(firstDayCurrentMonth), { days: 41 }),
      })

  /** Escolhe um dia e avisa a página (ela mostra as atividades dele). */
  function escolherDia(dia: Date) {
    setSelectedDay(dia)
    onDaySelect?.(dia)
  }

  // Na visão por semana as setas andam de 7 em 7 dias; na do mês, de mês em mês.
  function previousMonth() {
    if (semana) {
      const d = add(selectedDay, { days: -7 })
      setCurrentMonth(format(d, "MMM-yyyy"))
      onDateChange?.(d)
      escolherDia(d)
      return
    }
    const firstDayNextMonth = add(firstDayCurrentMonth, { months: -1 })
    setCurrentMonth(format(firstDayNextMonth, "MMM-yyyy"))
    onDateChange?.(firstDayNextMonth)
  }

  function nextMonth() {
    if (semana) {
      const d = add(selectedDay, { days: 7 })
      setCurrentMonth(format(d, "MMM-yyyy"))
      onDateChange?.(d)
      escolherDia(d)
      return
    }
    const firstDayNextMonth = add(firstDayCurrentMonth, { months: 1 })
    setCurrentMonth(format(firstDayNextMonth, "MMM-yyyy"))
    onDateChange?.(firstDayNextMonth)
  }

  function goToToday() {
    setCurrentMonth(format(today, "MMM-yyyy"))
    onDateChange?.(today)
    // Compacto: "Hoje" também leva o dia escolhido (e a lista de baixo) pra hoje.
    if (compacto) escolherDia(today)
  }

  // No computador o cabeçalho mora dentro do card, na mesma altura do cabeçalho do
  // painel "Atividades" ao lado: mês à esquerda, navegação e "Novo evento" à
  // direita. No compacto fica acima do card.
  const cabecalho = (
    <div className="flex flex-col space-y-4 p-4 md:flex-row md:items-center md:justify-between md:space-y-0 lg:h-[88px] lg:shrink-0 lg:gap-4 lg:border-b lg:border-white/[0.06] lg:px-5 lg:py-0">
      {/* Celular: a cápsula de navegação fica à esquerda e o mês à direita,
          na mesma linha (o mês nem aparecia: era `hidden sm:block`). */}
      <div className="flex items-center justify-between gap-3 md:justify-start md:gap-4 lg:min-w-0 lg:flex-1 lg:flex-row-reverse lg:justify-between">
        {leftActions}
        {/* Cápsula de navegação do mês — mesma lente de vidro líquido
            (refração SVG + bevel) dos outros botões */}
        <div className="relative isolate inline-flex items-center rounded-full p-1">
          <span className="lqg-lens absolute inset-0 -z-10 rounded-[inherit] pointer-events-none" />
          <Button
            onClick={previousMonth}
            className="rounded-full shadow-none hover:bg-white/[0.06] text-white/70 border-none h-10 w-10 flex items-center justify-center"
            variant="ghost"
            size="icon"
          >
            <ChevronLeftIcon size={18} strokeWidth={2.5} />
          </Button>
          <Button
            onClick={goToToday}
            // pl compensa o espaço que o letter-spacing deixa DEPOIS da última letra
            // (sem isso o texto fica 1px deslocado pra esquerda).
            className="px-6 pl-[calc(1.5rem+0.2em)] rounded-full shadow-none hover:bg-white/[0.06] text-white border-none h-10 font-bold text-[11px] uppercase tracking-widest"
            variant="ghost"
          >
            Hoje
          </Button>
          <Button
            onClick={nextMonth}
            className="rounded-full shadow-none hover:bg-white/[0.06] text-white/70 border-none h-10 w-10 flex items-center justify-center"
            variant="ghost"
            size="icon"
          >
            <ChevronRightIcon size={18} strokeWidth={2.5} />
          </Button>
        </div>

        <h2 className="text-lg font-semibold text-white tracking-tight leading-none capitalize sm:ml-2 lg:ml-0 lg:truncate lg:text-2xl lg:leading-tight">
          {format(firstDayCurrentMonth, compacto ? "MMMM, yyyy" : "MMMM yyyy", { locale: ptBR })}
        </h2>
      </div>

      <div className="flex flex-wrap items-center gap-2 md:gap-3">
        {rightActions}
        <LiquidGlassButton
          tint="primary"
          onClick={() => onAddEvent?.(selectedDay)}
          className="h-10 w-full px-5 text-[11px] font-bold uppercase tracking-widest md:h-11 md:w-auto md:px-6 md:text-xs"
        >
          Novo Evento
        </LiquidGlassButton>
      </div>
    </div>
  )

  return (
    <div className="flex flex-1 flex-col">
      {compacto && cabecalho}

      {/* Calendar Grid — SEM overflow-hidden aqui: um clip quadrado neste
          wrapper cortava a sombra externa do card de vidro em linha reta,
          deixando "pontas" escuras nos 4 cantos (o recorte entre a curva do
          card e o canto quadrado do clip). O card interno já se auto-clipa. */}
      <div className="lg:flex lg:flex-auto lg:flex-col min-h-0">
        {/* Curvas concêntricas: raio do quadro (24px) = raio da célula + respiro
              (18 + 6 no desktop, 10 + 14 no celular). Senão sobra um trecho reto no canto. */}
        <div className="surface-flat no-elevation rounded-3xl overflow-hidden flex flex-col h-full isolate">
          {!compacto && cabecalho}
          {/* Compacto: alterna entre o mês inteiro e só a semana do dia escolhido. */}
          {compacto && (
            <div className="flex justify-center px-3.5 pt-3.5">
              <PillTabs
                items={[
                  { value: "mes", label: "Mês" },
                  { value: "semana", label: "Semana" },
                ]}
                value={visao}
                onChange={(v) => setVisao(v as "mes" | "semana")}
              />
            </div>
          )}
          {/* Week Days Header */}
          <div className="grid grid-cols-7 text-center text-[11px] font-black uppercase tracking-widest text-white/50 px-1.5 pt-3 pb-1 max-lg:px-3.5 max-lg:text-white/70 lg:gap-1.5 lg:text-left lg:[&>div]:pl-3.5">
            <div>Dom</div>
            <div>Seg</div>
            <div>Ter</div>
            <div>Qua</div>
            <div>Qui</div>
            <div>Sex</div>
            <div>Sáb</div>
          </div>

          {/* Calendar Days — cada dia é um card roxo flutuante, cor por quantidade */}
          <div className="flex text-xs leading-6 flex-auto min-h-0">
            <div className="grid w-full grid-cols-7 auto-rows-fr gap-1.5 p-1.5 max-lg:gap-1 max-lg:p-3.5 max-lg:pt-1">
              {days.map((day) => {
                const dayEvents = data
                  .filter((item) => isSameDay(item.day, day))
                  .flatMap((item) => item.events);
                const count = dayEvents.length;
                const selected = isEqual(day, selectedDay);
                const today = isToday(day);
                const trancado = !!isDayLocked?.(day);
                // Na visão por semana nenhum dia é "de fora": a semana pode cruzar o mês.
                const outside = !semana && !isSameMonth(day, firstDayCurrentMonth);

                // Cor chapada por nível (como um mapa de calor): mais atividades, roxo
                // mais forte. Tons sólidos tirados do roxo da marca (#6829c0).
                const bg =
                  count === 0 ? "rgba(255,255,255,0.05)" :
                  count === 1 ? "#33284a" :
                  count <= 3  ? "#432c6e" :
                  count <= 6  ? "#552b96" :
                                "#6829c0";
                return (
                  <div key={day.toISOString()} className={cn(compacto ? (semana ? "min-h-[88px]" : "min-h-[54px]") : "", outside && "opacity-30 pointer-events-none")}>
                    <div
                      onClick={() => escolherDia(day)}
                      className={cn(
                        "relative h-full rounded-[18px] max-lg:rounded-[10px] flex flex-col cursor-pointer transition-[background-color,filter] duration-300 overflow-hidden hover:brightness-125 group",
                        compacto && "items-center justify-center gap-1",
                        // Sem contorno nem cor extra em nenhum dia: hoje leva só a palavra.
                      )}
                      style={{ background: bg }}
                    >
                      <div className={cn("relative z-[1] flex h-full flex-col", compacto && "items-center justify-center gap-1")}>
                      {compacto ? (
                        <>
                          <span className={cn("text-sm font-semibold tabular-nums leading-none", count > 0 || selected || today ? "text-white" : "text-white/70")}>
                            <span className={cn(
                            "inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 tabular-nums transition-colors duration-300",
                          )}>{format(day, "d")}</span>
                          </span>
                          {isDayLocked?.(day) && (
                            <LockIcon size={8} className="absolute right-1 top-1 text-red-300" />
                          )}
                        </>
                      ) : (
                      <>
                        {/* Tudo num eixo só à esquerda: número em cima, quantidade embaixo.
                            Trancar e adicionar aparecem ao passar o mouse, em qualquer dia. */}
                        <div className="flex h-full min-h-0 flex-col justify-between px-3.5 py-3">
                          <div className="flex h-6 items-center gap-2">
                            <span className={cn("text-lg font-semibold tabular-nums leading-none", count > 0 || today ? "text-white" : "text-white/70")}>
                              {format(day, "d")}
                            </span>
                            {today && (
                              <span className="text-[11px] font-bold uppercase leading-none tracking-widest text-white transition-opacity duration-200 group-focus-within:opacity-0 group-hover:opacity-0">
                                Hoje
                              </span>
                            )}
                          </div>
                          {count > 0 && (
                            <span className="truncate text-[11px] font-medium leading-none text-white/70">
                              {count} {count === 1 ? "atividade" : "atividades"}
                            </span>
                          )}
                        </div>
                        <div className="absolute right-2.5 top-3 flex items-center gap-1">
                          {!trancado && (
                            <button
                              type="button"
                              title="Novo evento neste dia"
                              aria-label="Novo evento neste dia"
                              className={cn(BOTAO_DIA, "bg-white/10 text-white/70 opacity-0 hover:bg-white/20 hover:text-white focus-visible:opacity-100 group-hover:opacity-100")}
                              onClick={(e) => { e.stopPropagation(); onAddEvent?.(day); }}
                            >
                              <PlusIcon size={13} strokeWidth={2.5} />
                            </button>
                          )}
                          <button
                            type="button"
                            title={trancado ? "Destrancar dia" : "Trancar dia"}
                            aria-label={trancado ? "Destrancar dia" : "Trancar dia"}
                            className={cn(
                              BOTAO_DIA,
                              trancado
                                ? "bg-red-500/25 text-red-300 hover:bg-red-500/40"
                                : "bg-white/10 text-white/70 opacity-0 hover:bg-white/20 hover:text-white focus-visible:opacity-100 group-hover:opacity-100",
                            )}
                            onClick={(e) => { e.stopPropagation(); onToggleLock?.(day); }}
                          >
                            {trancado ? <LockIcon size={11} /> : <LockOpenIcon size={11} />}
                          </button>
                        </div>
                      </>
                      )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
