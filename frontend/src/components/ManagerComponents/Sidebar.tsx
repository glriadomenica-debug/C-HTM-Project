import { NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  Users,
  ShieldCheck,
  Settings,
  UserRound,
  UserRoundX,
  Wallet,
  CreditCard,
  ReceiptText,
  ArrowLeftRight,
  X,
  Building2,
  ChevronRight,
  Sparkles,
} from "lucide-react";

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

interface Menu {
  name: string;
  path: string;
  icon: typeof LayoutDashboard;
  badge?: string;
}

const menuGroups = [
  {
    title: "Menu Prinsipal",
    menus: [
      {
        name: "Dashboard",
        path: "/manager/dashboard",
        icon: LayoutDashboard,
        badge: "New",
      },
    ],
  },
  {
    title: "Jestaun Membru",
    menus: [
      { name: "Membru", path: "/manager/members", icon: UserRound },
      { name: "Non-Membru", path: "/manager/nonmembers", icon: UserRoundX },
    ],
  },
  {
    title: "Jestaun Finanseira",
    menus: [
      { name: "Depositu", path: "/manager/deposits", icon: Wallet },
      { name: "Emprestimu", path: "/manager/loans", icon: CreditCard },
      {
        name: "Pagamentu",
        path: "/manager/loanpayments",
        icon: ReceiptText,
      },
      {
        name: "Konta Transkasaun",
        path: "/manager/transactions",
        icon: ArrowLeftRight,
      },
    ],
  },
  {
    title: "Jestaun Utilizador",
    menus: [
      { name: "Utilizador", path: "/manager/users", icon: Users },
      {
        name: "Role",
        path: "/manager/roles",
        icon: ShieldCheck,
      },
      { name: "Settings", path: "/manager/settings", icon: Settings },
    ],
  },
];

export default function Sidebar({ isOpen, onClose }: SidebarProps) {
  return (
    <>
      {/* Mobile/tablet backdrop */}
      <button
        type="button"
        aria-label="Close navigation menu"
        onClick={onClose}
        tabIndex={isOpen ? 0 : -1}
        className={`fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px]
          transition-opacity duration-200 lg:hidden
          ${
            isOpen
              ? "visible opacity-100"
              : "invisible pointer-events-none opacity-0"
          }`}
      />

      <aside
        id="app-sidebar"
        aria-label="Main navigation"
        className={`fixed inset-y-0 left-0 z-50 flex
          w-[min(280px,85vw)] flex-col overflow-hidden
          border-r border-white/10
          bg-gradient-to-br from-slate-950 via-purple-950 to-indigo-950
          text-white shadow-2xl transition-transform duration-300 ease-in-out
          lg:w-64 lg:translate-x-0 lg:shadow-none
          ${isOpen ? "translate-x-0" : "-translate-x-full"}`}
      >
        {/* Brand - Enhanced with animation */}
        <div className="flex shrink-0 items-center justify-between border-b border-white/10 bg-gradient-to-r from-purple-600/10 to-indigo-600/10 px-4 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-purple-500 to-indigo-600 shadow-lg shadow-purple-500/30 ring-2 ring-purple-300/30 transition-transform duration-300 hover:scale-110">
              <Building2 size={22} className="text-white" />
              <div className="absolute -right-1 -top-1">
                <Sparkles size={12} className="text-yellow-300 animate-pulse" />
              </div>
            </div>

            <div className="min-w-0">
              <h1 className="text-xl font-extrabold leading-5 tracking-wide bg-gradient-to-r from-white to-purple-200 bg-clip-text text-transparent">
                C-HTM
              </h1>
              <p className="mt-1 text-[11px] font-medium text-purple-200/80">
                Sistema Jestaun
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close sidebar"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl
              text-purple-100 transition-all duration-200 hover:bg-white/10 hover:text-white hover:rotate-90
              focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-300
              lg:hidden"
          >
            <X size={20} />
          </button>
        </div>

        {/* Scrollable navigation */}
        <nav
          aria-label="Sidebar navigation"
          className="min-h-0 flex-1 space-y-3 overflow-x-hidden overflow-y-auto
            overscroll-contain px-2.5 py-3
            [scrollbar-width:thin]
            [scrollbar-color:rgba(147,197,253,0.35)_transparent]"
        >
          {menuGroups.map((group) => (
            <section key={group.title}>
              <h2 className="mb-1.5 px-2.5 text-[10px] font-bold uppercase tracking-[0.12em] text-purple-300/70 sm:text-[11px]">
                {group.title}
              </h2>

              <div className="space-y-0.5">
                {group.menus.map((menu: Menu) => {
                  const Icon = menu.icon;

                  return (
                    <NavLink
                      key={menu.path}
                      to={menu.path}
                      onClick={onClose}
                      className={({ isActive }) =>
                        `group relative flex min-h-10 items-center gap-3
                        rounded-xl px-3 py-2 text-[13.5px] font-medium
                        transition-all duration-200 transform
                        focus:outline-none focus-visible:ring-2
                        focus-visible:ring-inset focus-visible:ring-purple-300
                        ${
                          isActive
                            ? "bg-gradient-to-r from-purple-500/30 to-indigo-500/30 text-white shadow-lg shadow-purple-500/20 scale-[1.02] ring-1 ring-inset ring-purple-400/40"
                            : "text-purple-100/85 hover:bg-white/[0.08] hover:text-white hover:scale-[1.01]"
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && (
                            <span className="absolute bottom-2 left-0 top-2 w-1 rounded-r-full bg-gradient-to-b from-purple-300 to-indigo-400 shadow-lg shadow-purple-300/50" />
                          )}

                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-all duration-200 ${
                              isActive
                                ? "bg-gradient-to-br from-purple-400/30 to-indigo-400/30 text-purple-100 shadow-md"
                                : "text-purple-200/85 group-hover:bg-white/15 group-hover:text-white"
                            }`}
                          >
                            <Icon size={18} strokeWidth={isActive ? 2.2 : 1.9} />
                          </span>

                          <span className="min-w-0 flex-1 leading-5 tracking-wide">
                            {menu.name}
                          </span>

                          {menu.badge && !isActive && (
                            <span className="shrink-0 rounded-full bg-yellow-400/20 px-2 py-0.5 text-[10px] font-bold text-yellow-300 ring-1 ring-yellow-400/30">
                              {menu.badge}
                            </span>
                          )}

                          {isActive && (
                            <ChevronRight
                              size={15}
                              className="shrink-0 text-purple-200 animate-pulse"
                              strokeWidth={2.5}
                            />
                          )}
                        </>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </section>
          ))}
        </nav>

        {/* Fixed footer - Enhanced */}
        <div className="shrink-0 border-t border-white/10 bg-gradient-to-r from-slate-900/50 to-purple-900/30 p-3">
          <div className="flex items-center gap-3 rounded-xl bg-gradient-to-r from-purple-500/10 to-indigo-500/10 px-3 py-2.5 ring-1 ring-white/10 transition-all duration-200 hover:ring-white/20">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-purple-500 to-indigo-600 text-sm font-bold text-white shadow-lg shadow-purple-500/30 ring-2 ring-white/20">
              MG
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-white">Manager</p>
              <p className="truncate text-[10px] font-medium text-purple-200/80">
                C-HTM Workspace
              </p>
            </div>

            <div className="h-2 w-2 shrink-0 rounded-full bg-green-400 shadow-lg shadow-green-400/50 animate-pulse"></div>
          </div>
        </div>
      </aside>
    </>
  );
}
