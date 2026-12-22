import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../../services/api";
import {
  Users,
  UserCheck,
  UserX,
  DollarSign,
  FileText,
  TrendingUp,
  Activity,
  Clock,
  Sparkles,
} from "lucide-react";

interface User {
  id: number;
}

interface Member {
  id: number;
}

interface LoanPayment {
  id: number;
  amount: number | string;
  payment_date?: string;
  payment_method?: string;
  created_at?: string;
}

interface Borrower {
  full_name?: string | null;
}

interface Loan {
  id: number;
  member_number?: string | null;
  non_member_number?: string | null;
  loan_date?: string;
  loan_amount: number | string;
  interest_rate?: number | string | null;
  interest_amount?: number | string | null;
  total_amount?: number | string | null;
  created_at?: string;
  member?: Borrower | null;
  nonmember?: Borrower | null;
  payments?: LoanPayment[];
}

interface ActivityItem {
  id: string;
  type: "loan" | "payment";
  title: string;
  borrower: string;
  detail: string;
  amount: number;
  date?: string;
}

interface DashboardCounts {
  users: number;
  members: number;
  nonmembers: number;
  activeLoans: number;
  outstandingBalance: number;
}

const emptyCounts: DashboardCounts = {
  users: 0,
  members: 0,
  nonmembers: 0,
  activeLoans: 0,
  outstandingBalance: 0,
};

const getResponseData = <T,>(response: unknown): T => {
  const result = response as {
    data?: {
      data?: T;
    } & T;
  };
  const body = result?.data;

  if (body && typeof body === "object" && "data" in body) {
    return body.data as T;
  }

  return body as T;
};

const toNumber = (value: number | string | null | undefined): number => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
};

const roundMoney = (value: number): number =>
  Math.round((value + Number.EPSILON) * 100) / 100;

const getLoanTotal = (loan: Loan): number => {
  const principal = toNumber(loan.loan_amount);
  const storedTotal = toNumber(loan.total_amount);

  if (storedTotal > principal) {
    return roundMoney(storedTotal);
  }

  let rate = toNumber(loan.interest_rate);
  if (rate <= 0) {
    const isMember = Boolean(loan.member_number);
    if (isMember) {
      if (principal < 1000) rate = 4;
      else if (principal < 3000) rate = 3.5;
      else if (principal < 5000) rate = 2.75;
      else if (principal < 7500) rate = 2;
      else if (principal < 10000) rate = 1.5;
      else rate = 1;
    } else if (principal < 5000) {
      rate = 5;
    } else if (principal < 10000) {
      rate = 4;
    } else {
      rate = 3.5;
    }
  }

  const savedInterest = toNumber(loan.interest_amount);
  const interest =
    savedInterest > 0 ? savedInterest : roundMoney((principal * rate) / 100);
  return roundMoney(principal + interest);
};

const formatCurrency = (value: number): string =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);

const getBorrowerName = (loan: Loan): string => {
  if (loan.member?.full_name) return loan.member.full_name;
  if (loan.nonmember?.full_name) return loan.nonmember.full_name;
  if (loan.member_number) return `Member ${loan.member_number}`;
  if (loan.non_member_number) return `Non-member ${loan.non_member_number}`;
  return "Unknown borrower";
};

const getRecentActivities = (loans: Loan[]): ActivityItem[] =>
  loans
    .flatMap((loan) => {
      const borrower = getBorrowerName(loan);
      const loanActivity: ActivityItem = {
        id: `loan-${loan.id}`,
        type: "loan",
        title: "Rejistu Emprestimu",
        borrower,
        detail: `Loan #${loan.id}`,
        amount: toNumber(loan.loan_amount),
        date: loan.created_at || loan.loan_date,
      };
      const paymentActivities = (loan.payments ?? []).map((payment) => ({
        id: `payment-${payment.id}`,
        type: "payment" as const,
        title: "Simu Pagamentu",
        borrower,
        detail: [`Loan #${loan.id}`, payment.payment_method]
          .filter(Boolean)
          .join(" · "),
        amount: toNumber(payment.amount),
        date: payment.created_at || payment.payment_date,
      }));

      return [loanActivity, ...paymentActivities];
    })
    .sort((a, b) => {
      const dateA = a.date ? new Date(a.date).getTime() : 0;
      const dateB = b.date ? new Date(b.date).getTime() : 0;
      return dateB - dateA;
    })
    .slice(0, 6);

const formatActivityDate = (value?: string): string => {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
};

const getErrorMessage = (error: unknown): string => {
  const err = error as {
    response?: { data?: { message?: string } };
    message?: string;
  };
  return (
    err.response?.data?.message ||
    err.message ||
    "Labela atu karrega estatístika dashboard."
  );
};

export default function Dashboard() {
  const navigate = useNavigate();
  const [counts, setCounts] = useState(emptyCounts);
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    const loadDashboard = async () => {
      try {
        const [
          usersResponse,
          membersResponse,
          nonmembersResponse,
          loansResponse,
        ] = await Promise.all([
          api.get("/users"),
          api.get("/members"),
          api.get("/nonmembers"),
          api.get("/loans"),
        ]);

        const users = getResponseData<User[]>(usersResponse);
        const members = getResponseData<Member[]>(membersResponse);
        const nonmembers = getResponseData<Member[]>(nonmembersResponse);
        const loans = getResponseData<Loan[]>(loansResponse);

        if (
          !Array.isArray(users) ||
          !Array.isArray(members) ||
          !Array.isArray(nonmembers) ||
          !Array.isArray(loans)
        ) {
          throw new Error("Invalid dashboard data received from the server.");
        }

        let activeLoans = 0;
        let outstandingCents = 0;

        loans.forEach((loan) => {
          const paid = (loan.payments ?? []).reduce(
            (sum, payment) => sum + toNumber(payment.amount),
            0,
          );
          const balanceCents = Math.max(
            0,
            Math.round((getLoanTotal(loan) - paid) * 100),
          );

          if (balanceCents > 0) {
            activeLoans += 1;
            outstandingCents += balanceCents;
          }
        });

        setCounts({
          users: users.length,
          members: members.length,
          nonmembers: nonmembers.length,
          activeLoans,
          outstandingBalance: outstandingCents / 100,
        });
        setActivities(getRecentActivities(loans));
      } catch (error) {
        setErrorMessage(getErrorMessage(error));
      } finally {
        setLoading(false);
      }
    };

    void loadDashboard();
  }, []);

  const statistics = [
    {
      title: "Total Utilizador",
      value: counts.users.toLocaleString(),
      icon: Users,
      color: "text-blue-600",
      bgColor: "from-blue-50 to-blue-100",
      borderColor: "border-blue-200",
    },
    {
      title: "Total Membru",
      value: counts.members.toLocaleString(),
      icon: UserCheck,
      color: "text-emerald-600",
      bgColor: "from-emerald-50 to-emerald-100",
      borderColor: "border-emerald-200",
    },
    {
      title: "Total Non-Members",
      value: counts.nonmembers.toLocaleString(),
      icon: UserX,
      color: "text-slate-600",
      bgColor: "from-slate-50 to-slate-100",
      borderColor: "border-slate-200",
    },
    {
      title: "Emprestimu Aktiva",
      value: counts.activeLoans.toLocaleString(),
      icon: DollarSign,
      color: "text-amber-600",
      bgColor: "from-amber-50 to-amber-100",
      borderColor: "border-amber-200",
    },
    {
      title: "Outstanding Payments",
      value: formatCurrency(counts.outstandingBalance),
      description: `Husi emprestimu aktivu ${counts.activeLoans.toLocaleString()}`,
      icon: FileText,
      color: "text-purple-600",
      bgColor: "from-purple-50 to-purple-100",
      borderColor: "border-purple-200",
    },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/40 p-3 sm:p-5 lg:p-6 space-y-6">
      {/* Header Section */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 p-6 sm:p-8 shadow-xl">
        <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10 blur-3xl"></div>
        <div className="absolute -bottom-10 -left-10 h-40 w-40 rounded-full bg-white/10 blur-3xl"></div>

        <div className="relative">
          <div className="flex items-center gap-2 text-white/90 mb-2">
            <Activity size={20} className="animate-pulse" />
            <span className="text-sm font-semibold">Dashboard Accountant</span>
          </div>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-white">
            Bemvindu mai Sistema Manajementu C-HTM
          </h1>
          <p className="mt-3 text-base text-white/80 max-w-2xl">
            Monitoriza operasaun sira, akompaña dezempeñu no jere knaar
            administrativu sira ho efisiente.
          </p>
        </div>
      </div>

      {/* Error Message */}
      {errorMessage && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 shadow-sm animate-fade-in">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-100 text-red-600">
              <Activity size={20} />
            </div>
            <div className="flex-1">
              <h3 className="font-semibold text-red-800">
                Unable to load dashboard
              </h3>
              <p className="mt-1 text-sm text-red-700">{errorMessage}</p>
            </div>
          </div>
        </div>
      )}

      {/* Statistics Grid - Enhanced */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5 sm:gap-5">
        {statistics.map((item, index) => {
          const Icon = item.icon;
          return (
            <div
              key={item.title}
              className={`group relative overflow-hidden rounded-2xl border ${item.borderColor} bg-gradient-to-br ${item.bgColor} p-5 shadow-lg transition-all duration-300 hover:-translate-y-1 hover:shadow-xl animate-fade-in-up`}
              style={{ animationDelay: `${index * 100}ms` }}
            >
              <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-white/40 blur-2xl transition-all duration-300 group-hover:scale-150"></div>

              <div className="relative">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-slate-600">
                      {item.title}
                    </p>
                    <h2 className="mt-3 text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight">
                      {loading ? "…" : errorMessage ? "—" : item.value}
                    </h2>
                  </div>

                  <div
                    className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-xl ${item.color} bg-white/60 shadow-lg backdrop-blur-sm transition-all duration-300 group-hover:scale-110 group-hover:rotate-6`}
                  >
                    <Icon size={28} strokeWidth={2} />
                  </div>
                </div>

                <p className="mt-3 text-xs text-slate-500 font-medium">
                  {errorMessage ? "Unavailable" : item.description}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Recent Activities Section - Enhanced */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-lg hover:shadow-xl transition-shadow duration-300">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Clock size={20} className="text-purple-600" />
              <h2 className="text-lg font-bold text-slate-900">
                Aktividade resente
              </h2>
            </div>
            <p className="text-sm text-slate-600">
              Aktividade resente husi rejistu emprestimu no pagamentu.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => navigate("/administration/loan")}
              className="inline-flex items-center gap-2 cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition-all hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 hover:shadow-md"
            >
              <TrendingUp size={16} />
              Haree Emprestimu
            </button>
            <button
              type="button"
              onClick={() => navigate("/administration/loanpayment")}
              className="inline-flex items-center gap-2 cursor-pointer rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg transition-all hover:from-blue-700 hover:to-indigo-700 hover:shadow-xl hover:scale-105"
            >
              <Sparkles size={16} />
              Haree Pagamentu
            </button>
          </div>
        </div>

        {loading ? (
          <div className="mt-5 flex flex-col items-center justify-center rounded-xl bg-gradient-to-br from-slate-50 to-slate-100 p-8">
            <div className="h-12 w-12 animate-spin rounded-full border-4 border-blue-200 border-t-blue-600"></div>
            <p className="mt-4 text-sm font-medium text-slate-600">
              Loading aktividade resente...
            </p>
          </div>
        ) : errorMessage ? (
          <div className="mt-5 rounded-xl border-2 border-dashed border-red-300 bg-red-50/50 p-8 text-center">
            <div className="mx-auto w-16 h-16 rounded-full bg-red-100 flex items-center justify-center mb-3">
              <Activity size={32} className="text-red-600" />
            </div>
            <p className="text-sm font-semibold text-red-700">
              Aktividade resente la hetan
            </p>
          </div>
        ) : activities.length === 0 ? (
          <div className="mt-5 rounded-xl border-2 border-dashed border-slate-300 bg-gradient-to-br from-slate-50 to-slate-100/50 p-8 text-center">
            <div className="mx-auto w-16 h-16 rounded-full bg-gradient-to-br from-blue-100 to-indigo-100 flex items-center justify-center mb-3">
              <Activity size={32} className="text-blue-600" />
            </div>
            <p className="text-sm font-semibold text-slate-600">
              Seidauk iha aktividade
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Recent transactions will appear here
            </p>
          </div>
        ) : (
          <ul className="mt-5 space-y-3">
            {activities.map((activity) => (
              <li
                key={activity.id}
                className="flex flex-col gap-3 p-4 rounded-xl bg-gradient-to-r from-slate-50 to-slate-100/50 border border-slate-100 hover:border-slate-200 transition-all duration-200 hover:shadow-md sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div
                    className={`mt-0.5 flex h-12 w-12 shrink-0 items-center justify-center rounded-xl shadow-sm ${
                      activity.type === "payment"
                        ? "bg-emerald-100 text-emerald-600"
                        : "bg-blue-100 text-blue-600"
                    }`}
                  >
                    {activity.type === "payment" ? (
                      <FileText size={20} />
                    ) : (
                      <DollarSign size={20} />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-900">
                      {activity.title}
                    </p>
                    <p className="truncate text-sm text-slate-600 mt-1">
                      {activity.borrower}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      {activity.detail}
                    </p>
                  </div>
                </div>
                <div className="pl-[60px] sm:pl-0 sm:text-right">
                  <p className="text-lg font-bold text-slate-900">
                    {formatCurrency(activity.amount)}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {formatActivityDate(activity.date)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <style>{`
        @keyframes fade-in-up {
          from {
            opacity: 0;
            transform: translateY(20px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        
        @keyframes fade-in {
          from {
            opacity: 0;
          }
          to {
            opacity: 1;
          }
        }
        
        .animate-fade-in-up {
          animation: fade-in-up 0.6s ease-out forwards;
          opacity: 0;
        }

        .animate-fade-in {
          animation: fade-in 0.4s ease-out forwards;
        }
      `}</style>
    </div>
  );
}
