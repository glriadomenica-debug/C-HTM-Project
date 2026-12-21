import { NavLink } from "react-router-dom";
import {
  ShieldCheck,
  X,
  Building2,
  ChevronRight,
  Sparkles,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { FcMoneyTransfer } from "react-icons/fc";
import { GiReceiveMoney } from "react-icons/gi";
import { FaPiggyBank, FaUserEdit } from "react-icons/fa";
import { FaUsers } from "react-icons/fa6";
import { IoMdSettings } from "react-icons/io";
import { RxDashboard } from "react-icons/rx";
import { FaDollarSign } from "react-icons/fa6";
import { TbReportMoneyFilled } from "react-icons/tb";
// import { BiSolidReport } from "react-icons/bi";
import { MdPayment } from "react-icons/md";

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

interface Menu {
  name: string;
  path: string;
  icon?: LucideIcon;
  iconElement?: React.ReactNode;
  badge?: string;
}

interface MenuGroup {
  title: string;
  menus: Menu[];
}

const menuGroups: MenuGroup[] = [
  {
    title: "Menu Prinsipal",
    menus: [
      {
        name: "Dashboard",
        path: "/superadmin/dashboard",
        iconElement: <RxDashboard />,
        badge: "New",
      },
    ],
  },
  {
    title: "Jestaun Utilizador",
    menus: [
      {
        name: "Utilizador",
        path: "/superadmin/users",
        iconElement: <FaUserEdit />,
      },
      {
        name: "Role",
        path: "/superadmin/roles",
        icon: ShieldCheck,
      },
      {
        name: "Settings",
        path: "/superadmin/settings",
        iconElement: <IoMdSettings />,
      },
    ],
  },
  {
    title: "Jestaun Membru",
    menus: [
      {
        name: "Membru",
        path: "/superadmin/members",
        iconElement: <FaUsers />,
      },
      {
        name: "Non-Membru",
        path: "/superadmin/nonmembers",
        iconElement: <FaUsers />,
      },
    ],
  },
  {
    title: "Jestaun Finanseiru",
    menus: [
      {
        name: "Depositu",
        path: "/superadmin/deposits",
        iconElement: <FaPiggyBank />,
      },
      {
        name: "Membru Saving",
        path: "/superadmin/membersaving",
        iconElement: <FaDollarSign />,
      },
      {
        name: "Emprestimu",
        path: "/superadmin/loans",
        iconElement: <GiReceiveMoney />,
      },
      {
        name: "Pagamentu",
        path: "/superadmin/loanpayments",
        iconElement: <MdPayment />,
      },
      {
        name: "Konta Transaksaun",
        path: "/superadmin/transactions",
        iconElement: <FcMoneyTransfer />,
      },
    ],
  },
  {
    title: "Relatoriu",
    menus: [
      {
        name: "Relatoriu Depositu",
        path: "/superadmin/depositreport",
        iconElement: <TbReportMoneyFilled />,
      },
      {
        name: "Relatoriu Emprestimu",
        path: "/superadmin/loanreport",
        iconElement: <TbReportMoneyFilled />,
      },
      {
        name: "Relatoriu Pagamentu",
        path: "/superadmin/loanpayreport",
        iconElement: <TbReportMoneyFilled />,
      },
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
          bg-gradient-to-br from-slate-950 via-blue-950 to-indigo-950
          text-white shadow-2xl transition-transform duration-300 ease-in-out
          lg:w-64 lg:translate-x-0 lg:shadow-none
          ${isOpen ? "translate-x-0" : "-translate-x-full"}`}
      >
        {/* Brand */}
        <div className="flex shrink-0 items-center justify-between border-b border-white/10 bg-gradient-to-r from-blue-600/10 to-indigo-600/10 px-4 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 shadow-lg shadow-blue-500/30 ring-2 ring-blue-300/30 transition-transform duration-300 hover:scale-110">
              <Building2 size={22} className="text-white" />

              <div className="absolute -right-1 -top-1">
                <Sparkles size={12} className="animate-pulse text-yellow-300" />
              </div>
            </div>

            <div className="min-w-0">
              <h1 className="bg-gradient-to-r from-white to-blue-200 bg-clip-text text-xl font-extrabold leading-5 tracking-wide text-transparent">
                C-HTM
              </h1>

              <p className="mt-1 text-[11px] font-medium text-blue-200/80">
                Sistema Jestaun
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close sidebar"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl
              text-blue-100 transition-all duration-200 hover:rotate-90
              hover:bg-white/10 hover:text-white
              focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300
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
              <h2 className="mb-1.5 px-2.5 text-[10px] font-bold uppercase tracking-[0.12em] text-blue-300/70 sm:text-[11px]">
                {group.title}
              </h2>

              <div className="space-y-0.5">
                {group.menus.map((menu) => {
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
                        focus-visible:ring-inset focus-visible:ring-blue-300
                        ${
                          isActive
                            ? "scale-[1.02] bg-gradient-to-r from-blue-500/30 to-indigo-500/30 text-white shadow-lg shadow-blue-500/20 ring-1 ring-inset ring-blue-400/40"
                            : "text-blue-100/85 hover:scale-[1.01] hover:bg-white/[0.08] hover:text-white"
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {/* Active indicator */}
                          {isActive && (
                            <span className="absolute bottom-2 left-0 top-2 w-1 rounded-r-full bg-gradient-to-b from-sky-300 to-blue-400 shadow-lg shadow-sky-300/50" />
                          )}

                          {/* Menu icon */}
                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-all duration-200 ${
                              isActive
                                ? "bg-gradient-to-br from-blue-400/30 to-indigo-400/30 text-sky-100 shadow-md"
                                : "text-blue-200/85 group-hover:bg-white/15 group-hover:text-white"
                            }`}
                          >
                            {Icon ? (
                              <Icon
                                size={18}
                                strokeWidth={isActive ? 2.2 : 1.9}
                              />
                            ) : (
                              menu.iconElement
                            )}
                          </span>

                          {/* Menu label */}
                          <span className="min-w-0 flex-1 leading-5 tracking-wide">
                            {menu.name}
                          </span>

                          {/* Optional badge */}
                          {menu.badge && !isActive && (
                            <span className="shrink-0 rounded-full bg-yellow-400/20 px-2 py-0.5 text-[10px] font-bold text-yellow-300 ring-1 ring-yellow-400/30">
                              {menu.badge}
                            </span>
                          )}

                          {/* Active arrow */}
                          {isActive && (
                            <ChevronRight
                              size={15}
                              className="shrink-0 animate-pulse text-sky-200"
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

        {/* Fixed footer */}
        <div className="shrink-0 border-t border-white/10 px-3 py-2">
          <div className="flex items-center gap-2.5 rounded-lg bg-white/[0.06] px-2.5 py-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold">Super Admin</p>

              <p className="truncate text-[10px] text-blue-200/70">
                C-HTM Workspace
              </p>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
