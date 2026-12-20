import * as React from "react";
import { Clock } from "lucide-react";
import { cn } from "@/lib/utils";
import { useEsmaecer } from "./esmaecer";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";

interface TimePickerProps {
  value?: string; // Format "HH:mm"
  onChange: (time: string) => void;
  className?: string;
  placeholder?: string;
}

export function TimePicker({ value, onChange, className, placeholder = "00:00" }: TimePickerProps) {
  const [open, setOpen] = React.useState(false);
  const horasRef = useEsmaecer();
  const minutosRef = useEsmaecer();
  const listaRef = React.useRef<HTMLDivElement>(null);

  const hours = Array.from({ length: 24 }, (_, i) => i.toString().padStart(2, "0"));
  const minutes = Array.from({ length: 60 }, (_, i) => i.toString().padStart(2, "0"));

  const selectedHour = value?.split(":")[0] || "00";
  const selectedMinute = value?.split(":")[1] || "00";

  const handleHourSelect = (hour: string) => {
    onChange(`${hour}:${selectedMinute}`);
  };

  // Ao abrir, centraliza a hora e o minuto escolhidos em cada coluna.
  React.useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => {
      listaRef.current?.querySelectorAll<HTMLElement>("[data-sel='1']").forEach((el) =>
        el.scrollIntoView({ block: "center" }));
    });
    return () => cancelAnimationFrame(id);
  }, [open]);

  const handleMinuteSelect = (minute: string) => {
    onChange(`${selectedHour}:${minute}`);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className={cn(
            // data-[state=open] sobrescreve pra não pegar o bg-accent cinza
            // que o variant="outline" aplica por padrão quando o popover abre
            // — o botão deve ficar igual, aberto ou fechado.
            "campo-vidro w-full justify-start text-left font-medium bg-white/[0.06] border-white/[0.12] text-white hover:bg-white/[0.06] hover:border-white/25 hover:text-white data-[state=open]:bg-white/[0.06] data-[state=open]:border-white/25 data-[state=open]:text-white transition-colors rounded-xl h-10 px-3.5",
            !value && "text-white/40",
            className
          )}
        >
          <Clock className="mr-2 h-4 w-4 text-white/40" />
          <span>{value || placeholder}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="surface-menu w-52 p-0 z-[9999999] overflow-hidden pointer-events-auto"
        align="center"
        onWheel={(e) => e.stopPropagation()}
      >
        <div ref={listaRef} className="flex h-72 divide-x divide-white/[0.06]">
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="shrink-0 pb-1.5 pt-3 text-[11px] uppercase tracking-widest text-white/50 font-bold text-center">Hora</div>
            <div
              ref={horasRef}
              className="esmaecer min-h-0 flex-1 overflow-y-auto overscroll-contain scrollbar-hide"
              onWheel={(e) => e.stopPropagation()}
            >
            <div className="flex flex-col p-1 gap-0.5">
              {hours.map((hour) => (
                <Button
                  key={hour}
                  variant="ghost"
                  data-sel={selectedHour === hour ? "1" : undefined}
                  className={cn(
                    "h-9 shrink-0 px-2 text-sm font-medium text-white/70 hover:bg-white/[0.06] hover:text-white/70 transition-colors rounded-xl",
                    selectedHour === hour && "bg-white/[0.09] hover:bg-white/[0.09]"
                  )}
                  onClick={() => handleHourSelect(hour)}
                >
                  {hour}
                </Button>
              ))}
            </div>
            </div>
          </div>
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="shrink-0 pb-1.5 pt-3 text-[11px] uppercase tracking-widest text-white/50 font-bold text-center">Minutos</div>
            <div
              ref={minutosRef}
              className="esmaecer min-h-0 flex-1 overflow-y-auto overscroll-contain scrollbar-hide"
              onWheel={(e) => e.stopPropagation()}
            >
            <div className="flex flex-col p-1 gap-0.5">
              {minutes.map((minute) => (
                <Button
                  key={minute}
                  variant="ghost"
                  data-sel={selectedMinute === minute ? "1" : undefined}
                  className={cn(
                    "h-9 shrink-0 px-2 text-sm font-medium text-white/70 hover:bg-white/[0.06] hover:text-white/70 transition-colors rounded-xl",
                    selectedMinute === minute && "bg-white/[0.09] hover:bg-white/[0.09]"
                  )}
                  onClick={() => handleMinuteSelect(minute)}
                >
                  {minute}
                </Button>
              ))}
            </div>
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
