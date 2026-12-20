import { ArrowRight2, Calendar, Category, Chart2, Clock, DocumentText, DollarCircle, Filter, Flash, Hierarchy, Logout, MessageSquare, Profile2User } from 'iconsax-react';
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { motion } from "framer-motion";

const menuItems = [
  { title: "Dashboard", url: "/dashboard", icon: Category },
  { title: "Calendário", url: "/calendar", icon: Calendar },
  { title: "Funil", url: "/leads", icon: Filter },
  { title: "Mapas de Funil", url: "/funnel-maps", icon: Hierarchy },
  { title: "Contratos", url: "/contracts", icon: DocumentText },
  { title: "Financeiro", url: "/financial", icon: DollarCircle },

  { title: "Clientes", url: "/clients", icon: Profile2User },
  { title: "Automações",  url: "/automations",        icon: Flash   },
  { title: "Agendamentos", url: "/scheduled-messages", icon: Clock },
];

export function AppSidebar() {
  const location = useLocation();
  const { logout } = useAuth();

  const handleLogout = () => {
    logout();
  };

  return (
    <div className="w-64 h-screen flex flex-col sidebar-glass border-r border-white/[0.06] relative z-50">
      {/* Logo Section */}
      <div className="p-8 flex items-center justify-center">
        <img src="/logo.png" alt="Porceli" className="w-12 h-12 object-contain" />
      </div>


      {/* Navigation Items */}
      <nav className="flex-1 px-4 py-4 flex flex-col gap-2">
        {menuItems.map((item) => {
          const isActive = location.pathname === item.url;
          const Icon = item.icon;

          return (
            <Link key={item.title} to={item.url}>
              <motion.div
                whileHover={{ x: 4 }}
                whileTap={{ scale: 0.98 }}
                className={`
                  group flex items-center gap-4 px-4 py-3 rounded-2xl transition-all duration-300
                  ${isActive 
                    ? "active-item-pill" 
                    : "hover:bg-white/[0.06]"
                  }
                `}
              >
                {/* Icon Container */}
                <div className={`
                  w-10 h-10 rounded-full flex items-center justify-center transition-all duration-300
                  ${isActive 
                    ? "icon-glow-cyan" 
                    : "bg-white/[0.06] text-white/50 group-hover:bg-white/10 group-hover:text-white"
                  }
                `}>

                  <Icon className="w-5 h-5" />
                </div>

                {/* Title */}
                <span className={`
                  font-medium transition-colors duration-300
                  ${isActive ? "text-white" : "text-white/50 group-hover:text-white"}
                `}>
                  {item.title}
                </span>

                {/* Active Indicator Arrow */}
                {isActive && (
                  <motion.div 
                    layoutId="active-indicator"
                    className="ml-auto"
                  >
                    <ArrowRight2 className="w-4 h-4 text-white/20" />
                  </motion.div>
                )}
              </motion.div>
            </Link>
          );
        })}
      </nav>

      {/* Footer Section */}
      <div className="p-6 mt-auto">
        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-4 px-4 py-3 rounded-2xl text-white/50 hover:text-red-400 hover:bg-red-400/10 transition-all duration-300 group"
        >
          <div className="w-10 h-10 rounded-full bg-white/[0.06] flex items-center justify-center group-hover:bg-red-400/20">
            <Logout className="w-5 h-5" />
          </div>
          <span className="font-medium">Sair</span>
        </button>
      </div>
    </div>
  );
}
