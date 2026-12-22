import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { LogOut, Menu, UserRound, ShieldCheck } from "lucide-react";

interface NavbarProps {
  onMenuClick: () => void;
}

interface StoredUser {
  name?: string;
  email?: string;
  role?: {
    role_name?: string;
    name?: string;
  };
}

function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);

  if (words.length === 0) return "AD";

  return words
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
}

export default function Navbar({ onMenuClick }: NavbarProps) {
  const navigate = useNavigate();

  let user: StoredUser = {};

  try {
    const userString = localStorage.getItem("user");
    user = userString ? JSON.parse(userString) : {};
  } catch {
    user = {};
  }

  const displayName = user.name || user.email || "Administrator";
  const roleName = user.role?.role_name || user.role?.name || "Admin";
  const initials = getInitials(user.name || user.email || "Admin");

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");

    toast.success("You have been logged out successfully.");
    navigate("/", { replace: true });
  };

  return (
    <header className="sticky top-0 z-30 w-full border-b border-slate-200/80 bg-white/80 shadow-sm backdrop-blur-xl">
      <div className="flex min-h-16 items-center justify-between gap-2 px-3 py-2.5 sm:gap-3 sm:px-5 lg:px-7">
        {/* Left section */}
        <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-4">
          <button
            type="button"
            onClick={onMenuClick}
            aria-label="Open navigation menu"
            aria-controls="app-sidebar"
            aria-expanded={undefined}
            className="flex h-11 w-11 shrink-0 items-center justify-center
              rounded-xl border border-slate-200 bg-gradient-to-br from-white to-slate-50 text-slate-700
              shadow-sm transition-all duration-200 hover:border-emerald-300 hover:from-emerald-50 hover:to-emerald-100
              hover:text-emerald-700 hover:shadow-md hover:scale-105 focus:outline-none
              focus-visible:ring-2 focus-visible:ring-emerald-500
              lg:hidden cursor-pointer"
          >
            <Menu size={22} />
          </button>

          <div className="min-w-0">
            <h2 className="truncate text-base font-bold tracking-tight bg-gradient-to-r from-slate-800 to-emerald-600 bg-clip-text text-transparent sm:text-lg">
              Finance Panel
            </h2>
            <p className="mt-0.5 hidden text-xs text-slate-500 sm:block">
              Jere Operasaun Finanseira sira ho fasil
            </p>
          </div>
        </div>

        {/* Right section */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          {/* Full profile on larger screens */}
          <div className="hidden min-w-0 items-center gap-3 sm:flex">
            <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-600 via-teal-600 to-green-700 text-xs font-bold text-white shadow-lg shadow-emerald-500/30 ring-2 ring-emerald-100 sm:h-11 sm:w-11">
              {initials}
              <div className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full bg-green-500 ring-2 ring-white"></div>
            </div>

            <div className="min-w-0">
              <p className="max-w-32 truncate text-sm font-semibold text-slate-800 md:max-w-48">
                {displayName}
              </p>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs capitalize text-slate-500">
                <ShieldCheck size={13} className="shrink-0 text-emerald-600" />
                <span className="truncate">{roleName}</span>
              </p>
            </div>
          </div>

          {/* Compact profile on very small screens */}
          <div
            className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full
              bg-gradient-to-br from-emerald-600 via-teal-600 to-green-700
              text-xs font-bold text-white shadow-lg shadow-emerald-500/30 ring-2 ring-emerald-100 sm:hidden"
            aria-label={`Signed in as ${displayName}`}
            title={displayName}
          >
            {initials}
            <div className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-green-500 ring-2 ring-white"></div>
          </div>

          <div className="hidden h-10 w-px bg-gradient-to-b from-transparent via-slate-300 to-transparent sm:block" />

          {/* Logout */}
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Log out"
            title="Log out"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center gap-2
              rounded-xl border border-red-100 bg-gradient-to-r from-red-50 to-pink-50 px-0
              text-sm font-semibold text-red-600 shadow-sm transition-all duration-200
              hover:border-red-200 hover:from-red-100 hover:to-pink-100 hover:text-red-700 hover:shadow-md hover:scale-105
              focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 cursor-pointer
              active:scale-[0.98] sm:w-auto sm:px-4"
          >
            <LogOut aria-hidden="true" className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </div>

      {/* User information strip on mobile - Enhanced */}
      <div className="flex min-w-0 items-center gap-2 border-t border-slate-100 bg-gradient-to-r from-slate-50 to-emerald-50/50 px-3 py-2 sm:hidden">
        <UserRound size={14} className="shrink-0 text-slate-500" />

        <span className="min-w-0 flex-1 truncate text-xs font-medium text-slate-700">
          {displayName}
        </span>

        <span className="max-w-24 shrink-0 truncate rounded-full bg-gradient-to-r from-emerald-100 to-teal-100 px-2.5 py-1 text-[10px] font-semibold capitalize text-emerald-700 ring-1 ring-emerald-200/50">
          {roleName}
        </span>
      </div>
    </header>
  );
}
