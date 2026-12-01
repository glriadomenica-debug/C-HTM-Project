import { useState, useEffect } from "react";
import CrudActions from "../../../components/CrudActions";
import { 
  Users, 
  UserCheck, 
  DollarSign, 
  FileText, 
  TrendingUp,
  Activity,
  Clock,
  Wallet,
  CreditCard,
} from "lucide-react";

export default function Dashboard() {
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setTimeout(() => setLoading(false), 800);
  }, []);

  const statistics = [
    {
      title: "Total Utilizador",
      value: "0",
      description: "System users",
      icon: Users,
      color: "text-emerald-600",
      bgColor: "from-emerald-50 to-emerald-100",
      borderColor: "border-emerald-200",
    },
    {
      title: "Total Membru",
      value: "0",
      description: "Active members",
      icon: UserCheck,
      color: "text-teal-600",
      bgColor: "from-teal-50 to-teal-100",
      borderColor: "border-teal-200",
    },
    {
      title: "Emprestimu Aktiva",
      value: "0",
      description: "Outstanding loans",
      icon: DollarSign,
      color: "text-amber-600",
      bgColor: "from-amber-50 to-amber-100",
      borderColor: "border-amber-200",
    },
    {
      title: "Pending Payments",
      value: "0",
      description: "Payments awaiting review",
      icon: FileText,
      color: "text-purple-600",
      bgColor: "from-purple-50 to-purple-100",
      borderColor: "border-purple-200",
    },
  ];

  const recentActivities = [
    { action: "Depositu foun", user: "João Silva", time: "2 minutes ago", type: "deposit", amount: "$500" },
    { action: "Emprestimu aprova", user: "Maria Santos", time: "15 minutes ago", type: "loan", amount: "$2,000" },
    { action: "Pagamentu simu", user: "Pedro Costa", time: "1 hour ago", type: "payment", amount: "$350" },
    { action: "Transaksaun kompleta", user: "Ana Ferreira", time: "2 hours ago", type: "transaction", amount: "$120" },
  ];

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <div className="mx-auto h-16 w-16 animate-spin rounded-full border-4 border-emerald-200 border-t-emerald-600"></div>
          <p className="mt-4 text-sm font-medium text-slate-600">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-emerald-50/30 to-teal-50/40 p-3 sm:p-5 lg:p-6 space-y-6">
      {/* Header Section */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-emerald-600 via-teal-600 to-green-600 p-6 sm:p-8 shadow-xl">
        <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10 blur-3xl"></div>
        <div className="absolute -bottom-10 -left-10 h-40 w-40 rounded-full bg-white/10 blur-3xl"></div>
        
        <div className="relative">
          <div className="flex items-center gap-2 text-white/90 mb-2">
            <Wallet size={20} className="animate-pulse" />
            <span className="text-sm font-semibold">Finance Dashboard</span>
          </div>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-white">
            Bemvindu mai Sistema Manajementu C-HTM
          </h1>
          <p className="mt-3 text-base text-white/80 max-w-2xl">
            Monitor financial operations, track transactions, and manage resources efficiently.
          </p>
        </div>
      </div>

      {/* Statistics Grid - Enhanced */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 sm:gap-5">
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
                    <p className="text-sm font-semibold text-slate-600">{item.title}</p>
                    <h2 className="mt-3 text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight">
                      {item.value}
                    </h2>
                  </div>

                  <div className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-xl ${item.color} bg-white/60 shadow-lg backdrop-blur-sm transition-all duration-300 group-hover:scale-110 group-hover:rotate-6`}>
                    <Icon size={28} strokeWidth={2} />
                  </div>
                </div>

                <p className="mt-3 text-xs text-slate-500 font-medium">{item.description}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Quick Actions & Recent Activity Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Quick Actions */}
        <div className="lg:col-span-1">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-lg hover:shadow-xl transition-shadow duration-300">
            <div className="flex items-center gap-2 mb-4">
              <TrendingUp size={20} className="text-emerald-600" />
              <h2 className="text-lg font-bold text-slate-900">Quick Actions</h2>
            </div>
            
            <div className="space-y-2">
              <button className="w-full flex items-center gap-3 p-3 rounded-xl bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-100 hover:from-emerald-100 hover:to-teal-100 transition-all duration-200 group">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-md group-hover:scale-110 transition-transform">
                  <Wallet size={18} />
                </div>
                <span className="text-sm font-semibold text-slate-700">Process Deposit</span>
              </button>
              
              <button className="w-full flex items-center gap-3 p-3 rounded-xl bg-gradient-to-r from-teal-50 to-green-50 border border-teal-100 hover:from-teal-100 hover:to-green-100 transition-all duration-200 group">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-600 text-white shadow-md group-hover:scale-110 transition-transform">
                  <CreditCard size={18} />
                </div>
                <span className="text-sm font-semibold text-slate-700">New Loan</span>
              </button>
              
              <button className="w-full flex items-center gap-3 p-3 rounded-xl bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-100 hover:from-amber-100 hover:to-orange-100 transition-all duration-200 group">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-600 text-white shadow-md group-hover:scale-110 transition-transform">
                  <FileText size={18} />
                </div>
                <span className="text-sm font-semibold text-slate-700">Record Payment</span>
              </button>
            </div>
          </div>
        </div>

        {/* Recent Activities */}
        <div className="lg:col-span-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-lg hover:shadow-xl transition-shadow duration-300">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Clock size={20} className="text-purple-600" />
                <h2 className="text-lg font-bold text-slate-900">Recent Activity</h2>
              </div>
              <button className="text-sm font-semibold text-emerald-600 hover:text-emerald-700 transition-colors">
                View All
              </button>
            </div>

            <div className="space-y-3">
              {recentActivities.map((activity, index) => (
                <div
                  key={index}
                  className="flex items-center gap-4 p-3 rounded-xl bg-gradient-to-r from-slate-50 to-slate-100/50 border border-slate-100 hover:border-slate-200 transition-all duration-200 hover:shadow-md"
                >
                  <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                    activity.type === "deposit" ? "bg-emerald-100 text-emerald-600" :
                    activity.type === "loan" ? "bg-teal-100 text-teal-600" :
                    activity.type === "payment" ? "bg-amber-100 text-amber-600" :
                    "bg-purple-100 text-purple-600"
                  } shadow-sm`}>
                    {activity.type === "deposit" && <Wallet size={18} />}
                    {activity.type === "loan" && <CreditCard size={18} />}
                    {activity.type === "payment" && <FileText size={18} />}
                    {activity.type === "transaction" && <Activity size={18} />}
                  </div>
                  
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-slate-800">{activity.action}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{activity.user}</p>
                  </div>
                  
                  <div className="text-right">
                    <p className="text-sm font-bold text-slate-800">{activity.amount}</p>
                    <p className="text-xs text-slate-400 whitespace-nowrap mt-0.5">
                      {activity.time}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Additional Info Section */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-lg hover:shadow-xl transition-shadow duration-300">
        <h2 className="text-lg font-bold text-slate-900 sm:text-xl mb-4">
          System Overview
        </h2>

        <p className="text-sm text-slate-600 mb-5">
          Transaksaun resente no aktividade husi sistema sei mosu iha ne'e. Monitor all financial activities efficiently.
        </p>

        <div className="rounded-xl border-2 border-dashed border-slate-300 bg-gradient-to-br from-slate-50 to-slate-100/50 p-8 text-center">
          <div className="mx-auto w-16 h-16 rounded-full bg-gradient-to-br from-emerald-100 to-teal-100 flex items-center justify-center mb-3">
            <Activity size={32} className="text-emerald-600" />
          </div>
          <p className="text-sm font-semibold text-slate-600">Seidauk iha aktividade</p>
          <p className="text-xs text-slate-500 mt-1">Recent transactions will appear here</p>
        </div>
        
        <div className="mt-5">
          <CrudActions
            canView={true}
            canCreate={true}
            canEdit={true}
            canDelete={true}
            onView={() => console.log("View data")}
            onCreate={() => console.log("Add data")}
            onEdit={() => console.log("Edit data")}
            onDelete={() => console.log("Delete data")}
          />
        </div>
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
        
        .animate-fade-in-up {
          animation: fade-in-up 0.6s ease-out forwards;
          opacity: 0;
        }
      `}</style>
    </div>
  );
}