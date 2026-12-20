import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { LiquidGlassButton } from "@/components/ui/liquid-glass-button";
import { appBackgroundStyle } from "@/lib/appBackground";

const NotFound = () => {
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    console.error("404: rota que não existe:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen items-center justify-center px-4 text-white" style={appBackgroundStyle}>
      <div className="surface-flat w-full max-w-sm rounded-3xl p-8 text-center">
        <img src="/logo.png" alt="Porceli" className="mx-auto mb-5 h-12 w-12 object-contain" />
        <h1 className="text-lg font-bold">Página não encontrada</h1>
        <p className="mb-6 mt-1 text-sm text-white/50">O endereço está errado ou a página mudou de lugar.</p>
        <LiquidGlassButton
          tint="primary"
          onClick={() => navigate("/")}
          className="h-12 w-full text-xs font-bold uppercase tracking-widest"
        >
          Voltar ao início
        </LiquidGlassButton>
      </div>
    </div>
  );
};

export default NotFound;
