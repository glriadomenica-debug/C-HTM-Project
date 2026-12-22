import { useCallback, useEffect, useMemo, useState } from "react";

import {
  Wallet,
  Search,
  RefreshCw,
  Sparkles,
  DollarSign,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import api from "../../../services/api";

type DepositType = "Initial" | "Regular" | "Additional" | "Withdrawal";
type ModalType = "success" | "error" | "confirm";

interface Member {
  id: number;
  member_number: string;
  full_name: string;
  membership_status?: "Active" | "Inactive";
}

interface Deposit {
  id: number;
  member_number: string;
  amount: number | string;
  deposit_date: string;
  deposit_type: DepositType;
  description: string | null;
  member?: Member;
}

function getErrorMessage(error: unknown): string {
  const err = error as {
    response?: {
      data?: {
        message?: string;
        errors?: Record<string, unknown>;
        data?: Record<string, unknown>;
      };
    };
    message?: string;
  };

  const response = err?.response?.data;
  const errors = response?.errors ?? response?.data;

  if (errors && typeof errors === "object" && !Array.isArray(errors)) {
    for (const value of Object.values(errors)) {
      const first = Array.isArray(value) ? value[0] : value;
      if (typeof first === "string") return first;
    }
  }

  return (
    response?.message ||
    err?.message ||
    "An unexpected error occurred. Please try again."
  );
}

function getResponseData<T>(response: unknown): T[] | null {
  const payload = (response as { data?: unknown })?.data;

  if (Array.isArray(payload)) return payload as T[];

  if (payload && typeof payload === "object") {
    const data = (payload as { data?: unknown }).data;

    if (Array.isArray(data)) return data as T[];

    if (data && typeof data === "object") {
      const nested = (data as { data?: unknown }).data;
      if (Array.isArray(nested)) return nested as T[];
    }
  }

  return null;
}

function formatAmount(amount: number | string): string {
  const value = Number(amount);

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);
}

function formatDate(date: string): string {
  if (!date) return "-";

  const parsed = new Date(`${date.slice(0, 10)}T00:00:00`);

  if (Number.isNaN(parsed.getTime())) return date;

  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getMemberName(deposit: Deposit, members: Member[]): string {
  const member = members.find(
    (item) => item.member_number === deposit.member_number,
  );

  return deposit.member?.full_name || member?.full_name || "Unknown member";
}

function getDepositAmount(deposit: Deposit): number {
  const amount = Number(deposit.amount);
  return Number.isFinite(amount) ? amount : 0;
}

function isWithdrawal(deposit: Deposit): boolean {
  return deposit.deposit_type === "Withdrawal";
}

function SummaryCard({
  title,
  value,
  color,
  icon,
}: {
  title: string;
  value: string | number;
  color: "blue" | "green" | "red" | "gray";
  icon: "deposit" | "withdrawal" | "transactions" | "balance";
}) {
  const colors = {
    blue: {
      iconBox: "bg-blue-100 text-blue-700",
      number: "text-blue-700",
      border: "border-blue-100",
      accent: "bg-blue-500",
    },
    green: {
      iconBox: "bg-green-100 text-green-700",
      number: "text-green-700",
      border: "border-green-100",
      accent: "bg-green-500",
    },
    red: {
      iconBox: "bg-red-100 text-red-700",
      number: "text-red-700",
      border: "border-red-100",
      accent: "bg-red-500",
    },
    gray: {
      iconBox: "bg-slate-100 text-slate-600",
      number: "text-slate-800",
      border: "border-slate-200",
      accent: "bg-slate-400",
    },
  }[color];

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border ${colors.border} bg-white p-4 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md sm:p-5`}
    >
      <div className={`absolute inset-x-0 top-0 h-1 ${colors.accent}`} />

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-slate-500">{title}</p>

          <p
            className={`mt-2 break-words text-2xl font-bold tracking-tight sm:text-3xl ${colors.number}`}
          >
            {value}
          </p>
        </div>

        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${colors.iconBox}`}
        >
          <DepositIcon name={icon} />
        </div>
      </div>
    </div>
  );
}

function DepositIcon({
  name,
}: {
  name: "deposit" | "withdrawal" | "transactions" | "balance";
}) {
  const common = {
    className: "h-5 w-5",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    viewBox: "0 0 24 24",
    "aria-hidden": true as const,
  };

  switch (name) {
    case "deposit":
      return (
        <svg {...common}>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4"
          />
        </svg>
      );

    case "withdrawal":
      return (
        <svg {...common}>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 4v12m-5-5 5 5 5-5M4 20h16"
          />
        </svg>
      );

    case "transactions":
      return (
        <svg {...common}>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"
          />
        </svg>
      );

    case "balance":
      return (
        <svg {...common}>
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M3 10h18M7 15h4"
          />
        </svg>
      );
  }
}

export default function Deposit() {
  const [deposits, setDeposits] = useState<Deposit[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMembers, setLoadingMembers] = useState(false);

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"All" | DepositType>("All");
  const [monthFilter, setMonthFilter] = useState("All");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [_modal, setModal] = useState<ModalType | null>(null);
  const [_message, setMessage] = useState("");

  const fetchDeposits = useCallback(async () => {
    setLoading(true);

    try {
      const response = await api.get("/deposits");
      const rows = getResponseData<Deposit>(response);

      if (!rows) {
        throw new Error("Invalid deposit data received from the server.");
      }

      setDeposits(rows);
    } catch (error) {
      setMessage(getErrorMessage(error));
      setModal("error");
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchMembers = useCallback(async () => {
    setLoadingMembers(true);

    try {
      const response = await api.get("/members");
      const rows = getResponseData<Member>(response);

      if (!rows) {
        throw new Error("Dadus membru ne'ebe simu husi servidor la loos");
      }

      setMembers(rows);
    } catch (error) {
      setMessage(getErrorMessage(error));
      setModal("error");
    } finally {
      setLoadingMembers(false);
    }
  }, []);

  useEffect(() => {
    void fetchDeposits();
    void fetchMembers();
  }, [fetchDeposits, fetchMembers]);

  const monthOptions = useMemo(() => {
    const months = deposits
      .map((deposit) => deposit.deposit_date.slice(0, 7))
      .filter((month) => /^\d{4}-\d{2}$/.test(month));

    if (monthFilter !== "All") months.push(monthFilter);

    return Array.from(new Set(months)).sort((a, b) => b.localeCompare(a));
  }, [deposits, monthFilter]);

  const monthlyDeposits = useMemo(
    () =>
      deposits.filter(
        (deposit) =>
          monthFilter === "All" ||
          deposit.deposit_date.slice(0, 7) === monthFilter,
      ),
    [deposits, monthFilter],
  );

  const filteredDeposits = useMemo(() => {
    const keyword = search.toLowerCase().trim();

    return [...monthlyDeposits]
      .filter((deposit) => {
        const matchesType =
          typeFilter === "All" || deposit.deposit_type === typeFilter;

        const matchesSearch =
          !keyword ||
          [
            deposit.member_number,
            getMemberName(deposit, members),
            deposit.deposit_type,
            deposit.deposit_date,
            deposit.description,
            deposit.amount,
          ].some((value) =>
            String(value ?? "")
              .toLowerCase()
              .includes(keyword),
          );

        return matchesType && matchesSearch;
      })
      .sort((a, b) => {
        const dateDifference =
          new Date(b.deposit_date).getTime() -
          new Date(a.deposit_date).getTime();

        return dateDifference || b.id - a.id;
      });
  }, [members, monthlyDeposits, search, typeFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredDeposits.length / pageSize));
  const activePage = Math.min(currentPage, totalPages);
  const paginatedDeposits = useMemo(() => {
    const startIndex = (activePage - 1) * pageSize;

    return filteredDeposits.slice(startIndex, startIndex + pageSize);
  }, [filteredDeposits, activePage, pageSize]);
  const startItem =
    filteredDeposits.length === 0 ? 0 : (activePage - 1) * pageSize + 1;
  const endItem = Math.min(activePage * pageSize, filteredDeposits.length);

  const totalDeposits = useMemo(
    () =>
      monthlyDeposits.reduce(
        (total, deposit) =>
          total + (isWithdrawal(deposit) ? 0 : getDepositAmount(deposit)),
        0,
      ),
    [monthlyDeposits],
  );

  const totalWithdrawals = useMemo(
    () =>
      monthlyDeposits.reduce(
        (total, deposit) =>
          total + (isWithdrawal(deposit) ? getDepositAmount(deposit) : 0),
        0,
      ),
    [monthlyDeposits],
  );

  const totalNet = totalDeposits - totalWithdrawals;

  return (
    <div className="min-h-full space-y-6 bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/40 p-3 sm:space-y-6 sm:p-5 lg:p-6">
      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-600 p-6 shadow-xl print:hidden sm:p-8">
        {/* Animated background blobs */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -right-16 -top-16 h-64 w-64 animate-blob rounded-full bg-blue-400/30 mix-blend-overlay blur-3xl" />
          <div className="animation-delay-2000 absolute -left-20 top-20 h-64 w-64 animate-blob rounded-full bg-indigo-400/30 mix-blend-overlay blur-3xl" />
          <div className="animation-delay-4000 absolute -bottom-16 left-1/2 h-64 w-64 animate-blob rounded-full bg-purple-400/30 mix-blend-overlay blur-3xl" />
        </div>

        <div className="relative z-10 flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-xl ring-1 ring-white/30">
              <Wallet className="h-8 w-8 text-white" strokeWidth={2} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-3xl font-bold text-white sm:text-4xl">
                  Depositu
                </h1>
                <Sparkles className="h-6 w-6 animate-pulse text-yellow-300" />
              </div>
              <p className="mt-2 text-base text-blue-100">
                Jestaun kompletu depositu membru kooperativa C-HTM
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-blue-100">
                <span className="flex items-center gap-1.5">
                  <DollarSign className="h-4 w-4" />
                  {monthlyDeposits.length} Transasaun
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          title="Total Transaksaun"
          value={monthlyDeposits.length.toLocaleString()}
          color="blue"
          icon="transactions"
        />

        <SummaryCard
          title="Total Depositu"
          value={formatAmount(totalDeposits)}
          color="green"
          icon="deposit"
        />

        <SummaryCard
          title="Total Levantamentu"
          value={formatAmount(totalWithdrawals)}
          color="red"
          icon="withdrawal"
        />

        <SummaryCard
          title="Montante Likidasaun"
          value={formatAmount(totalNet)}
          color="gray"
          icon="balance"
        />
      </div>

      {/* <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ReportLink
          title="Relatoriu Mensal"
          description="Halo relatoriu ba transaksaun depositu mensal"
          href="/superadmin/depositreport"
          icon="transactions"
        />

        <ReportLink
          title="Lista Membru saving"
          description="Haree total osan akumulada ba membru ida-idak"
          href="/superadmin/membersaving"
          icon="balance"
        />
      </div> */}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold tracking-tight text-slate-900">
                  Transaksaun Depositu
                </h2>
                <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700 ring-1 ring-inset ring-blue-100">
                  {filteredDeposits.length}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <div className="relative w-full sm:w-64">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
                  <Search className="h-5 w-5" strokeWidth={2} />
                </span>

                <input
                  type="search"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Buka transaksaun..."
                  aria-label="Search deposit transactions"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pl-10 pr-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100 cursor-pointer"
                />
              </div>

              <select
                value={monthFilter}
                onChange={(event) => {
                  setMonthFilter(event.target.value);
                  setCurrentPage(1);
                }}
                aria-label="Filter by month"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100 sm:w-48 cursor-pointer"
              >
                <option value="All">Fulan hotu</option>
                {monthOptions.map((month) => (
                  <option key={month} value={month}>
                    {new Date(`${month}-01T00:00:00`).toLocaleDateString(
                      "en-US",
                      { month: "long", year: "numeric" },
                    )}
                  </option>
                ))}
              </select>

              <select
                value={typeFilter}
                onChange={(event) => {
                  setTypeFilter(event.target.value as "All" | DepositType);
                  setCurrentPage(1);
                }}
                aria-label="Filter by transaction type"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100 sm:w-48 cursor-pointer"
              >
                <option value="All">Hili tipu depositu</option>
                <option value="Initial">Inisial</option>
                <option value="Regular">Regular</option>
                <option value="Additional">Adisional</option>
                <option value="Withdrawal">Levantamentu</option>
              </select>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
            <span className="inline-flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-green-500" />
              Depositu:{" "}
              <strong className="text-slate-800">
                {formatAmount(totalDeposits)}
              </strong>
            </span>

            <span className="inline-flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-red-500" />
              Levantamentu:{" "}
              <strong className="text-slate-800">
                {formatAmount(totalWithdrawals)}
              </strong>
            </span>

            <span className="inline-flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-blue-500" />
              Fo sai dadus:{" "}
              <strong className="text-slate-800">
                {filteredDeposits.length}
              </strong>{" "}
              husi {monthlyDeposits.length}
            </span>
          </div>
        </div>

        {/* Loading and empty states */}
        {loading ? (
          <div className="flex flex-col items-center justify-center px-4 py-16 text-center">
            <span className="h-9 w-9 animate-spin rounded-full border-4 border-blue-100 border-t-blue-600" />
            <p className="mt-3 text-sm font-medium text-slate-700">
              Loading transaksaun depositu...
            </p>
          </div>
        ) : filteredDeposits.length === 0 ? (
          <div className="px-4 py-16 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
              <DepositIcon name="transactions" />
            </div>

            <h3 className="mt-4 font-semibold text-slate-900">
              {search.trim() || typeFilter !== "All"
                ? "La iha transaksaun ne'ebe korresponde"
                : monthFilter !== "All"
                  ? "La iha transaksaun iha fulan ne'e"
                  : "Seidauk iha transaksaun depositu"}
            </h3>

            <p className="mx-auto mt-1 max-w-sm text-sm leading-6 text-slate-500">
              {search.trim() || typeFilter !== "All"
                ? "Koko muda filtru fulan ka tipu transaksaun."
                : monthFilter !== "All"
                  ? "Hili fulan seluk ka haree fulan hotu."
                  : "Aumenta transaksaun ida atu hahu rejistu depositu membru nian."}
            </p>

            {(search.trim() ||
              typeFilter !== "All" ||
              monthFilter !== "All") && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setTypeFilter("All");
                  setMonthFilter("All");
                }}
                className="mt-4 rounded-lg px-3 py-2 text-sm font-semibold text-blue-700 transition hover:bg-blue-50"
              >
                Fila ba inisiu
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile transaction cards */}
            <div className="divide-y divide-slate-100 md:hidden">
              {paginatedDeposits.map((deposit, index) => {
                const withdrawal = isWithdrawal(deposit);

                return (
                  <article
                    key={deposit.id}
                    className="p-4 transition hover:bg-blue-50/40"
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${withdrawal ? "bg-red-100 text-red-700" : "bg-blue-100 text-blue-700"}`}
                      >
                        <DepositIcon
                          name={withdrawal ? "withdrawal" : "deposit"}
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="mb-1 text-xs text-slate-400">
                              Nu. {(activePage - 1) * pageSize + index + 1}
                            </p>

                            <h3 className="break-words font-semibold text-slate-900">
                              {getMemberName(deposit, members)}
                            </h3>

                            <p className="mt-1 text-xs font-medium text-blue-700">
                              {deposit.member_number || "-"}
                            </p>
                          </div>

                          <span
                            className={`rounded-lg px-2.5 py-1.5 text-xs font-bold ${
                              withdrawal
                                ? "bg-red-50 text-red-700"
                                : "bg-green-50 text-green-700"
                            }`}
                          >
                            {deposit.deposit_type}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4 rounded-xl bg-slate-50 p-3">
                      <MobileField
                        label="Data depositu"
                        value={formatDate(deposit.deposit_date)}
                      />

                      <MobileField
                        label="Montante"
                        value={`${withdrawal ? "−" : "+"}${formatAmount(
                          getDepositAmount(deposit),
                        )}`}
                        valueClassName={
                          withdrawal ? "text-red-600" : "text-green-700"
                        }
                      />

                      <div className="col-span-2 min-w-0">
                        <MobileField
                          label="Deskrisaun"
                          value={deposit.description || "-"}
                        />
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Desktop data table */}
            <div className="hidden w-full overflow-x-auto md:block">
              <table className="w-full min-w-[1050px] border-collapse text-left text-sm">
                <thead className="bg-slate-800 text-xs uppercase tracking-wider text-slate-100">
                  <tr>
                    <th className="w-16 whitespace-nowrap px-4 py-4 text-center font-semibold">
                      Nu.
                    </th>

                    <th className="whitespace-nowrap px-4 py-4 font-semibold">
                      Data
                    </th>

                    <th className="min-w-52 px-4 py-4 font-semibold">Naran</th>

                    <th className="whitespace-nowrap px-4 py-4 font-semibold">
                      Tipu Depositu
                    </th>

                    <th className="whitespace-nowrap px-4 py-4 text-right font-semibold">
                      Montante
                    </th>

                    <th className="min-w-48 px-4 py-4 font-semibold">
                      Deskrisaun
                    </th>

                    <th className="sticky right-0 z-10 whitespace-nowrap bg-slate-800 px-4 py-4 text-center font-semibold">
                      Aksaun
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {paginatedDeposits.map((deposit, index) => {
                    const withdrawal = isWithdrawal(deposit);

                    return (
                      <tr
                        key={deposit.id}
                        className="group transition-colors odd:bg-white even:bg-slate-50/70 hover:bg-blue-50"
                      >
                        <td className="px-4 py-4 text-center tabular-nums text-slate-400">
                          {index + 1}
                        </td>

                        <td className="whitespace-nowrap px-4 py-4 text-slate-600">
                          {formatDate(deposit.deposit_date)}
                        </td>

                        <td className="px-4 py-4">
                          <div className="flex min-w-0 items-center gap-3">
                            <div
                              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-bold ${
                                withdrawal
                                  ? "bg-red-100 text-red-700"
                                  : "bg-slate-100 text-slate-600 group-hover:bg-blue-100 group-hover:text-blue-700"
                              }`}
                            >
                              {getMemberName(deposit, members)
                                .trim()
                                .charAt(0)
                                .toUpperCase() || "M"}
                            </div>

                            <div className="min-w-0">
                              <p className="break-words font-semibold text-slate-900">
                                {getMemberName(deposit, members)}
                              </p>

                              <p className="mt-1 text-xs font-medium text-blue-700">
                                {deposit.member_number || "-"}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="whitespace-nowrap px-4 py-4">
                          <span
                            className={`inline-flex rounded-lg px-2.5 py-1.5 text-xs font-bold ${
                              withdrawal
                                ? "bg-red-50 text-red-700"
                                : deposit.deposit_type === "Initial"
                                  ? "bg-purple-50 text-purple-700"
                                  : deposit.deposit_type === "Additional"
                                    ? "bg-blue-50 text-blue-700"
                                    : "bg-green-50 text-green-700"
                            }`}
                          >
                            {deposit.deposit_type}
                          </span>
                        </td>

                        <td
                          className={`whitespace-nowrap px-4 py-4 text-right font-bold tabular-nums ${
                            withdrawal ? "text-red-600" : "text-green-700"
                          }`}
                        >
                          {withdrawal ? "−" : "+"}
                          {formatAmount(getDepositAmount(deposit))}
                        </td>

                        <td className="max-w-64 whitespace-normal break-words px-4 py-4 text-slate-600">
                          {deposit.description || (
                            <span className="text-slate-400">
                              Deskrisaun la iha
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>

                <tfoot>
                  <tr className="border-t border-slate-200 bg-slate-50">
                    <td
                      colSpan={4}
                      className="px-4 py-4 text-right font-semibold text-slate-700"
                    >
                      Montante depositu husi transaksaun hotu-hotu
                    </td>

                    <td
                      className={`whitespace-nowrap px-4 py-4 text-right font-bold tabular-nums ${
                        totalNet < 0 ? "text-red-600" : "text-slate-900"
                      }`}
                    >
                      {formatAmount(totalNet)}
                    </td>

                    <td colSpan={2} />
                  </tr>
                </tfoot>
              </table>
            </div>
          </>
        )}

        {/* Table footer */}
        <footer className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3.5 text-xs text-slate-500 lg:flex-row lg:items-center lg:justify-between">
          <p>
            Showing{" "}
            <strong className="text-slate-800">
              {filteredDeposits.length}
            </strong>{" "}
            of{" "}
            <strong className="text-slate-800">{monthlyDeposits.length}</strong>{" "}
            transactions
          </p>

          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between lg:justify-end">
            <div className="flex flex-wrap items-center gap-3">
              {/* Pagination controls can be added here */}
              <label
                htmlFor="deposit-page-size"
                className="font-medium text-slate-600 cursor-pointer"
              >
                Rows per page
              </label>

              <select
                id="deposit-page-size"
                value={pageSize}
                onChange={(event) => {
                  setPageSize(Number(event.target.value));
                  setCurrentPage(1);
                }}
                className="rounded-lg border border-slate-300 cursor-pointer bg-white px-2.5 py-2 font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              >
                <option value="{10}">10</option>
                <option value="{15}">15</option>
              </select>
              <span>
                Showing{" "}
                <strong className="text-slate-800">
                  {startItem} - {endItem}
                </strong>{" "}
                of{" "}
                <strong className="text-slate-800">
                  {filteredDeposits.length}
                </strong>
              </span>
            </div>

            <div>
              <button
                type="button"
                onClick={() => setCurrentPage(Math.max(1, activePage - 1))}
                disabled={activePage === 1 || loading}
                className="inline-flex items-center gap-1.5 cursor-pointer rounded-xl border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-700 shadow-sm transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" strokeWidth={2} />
                Previous
              </button>
              <span className="whitespace-nowrap rounded-lg bg-slate-100 px-3 py-2 font-medium text-slate-600">
                Page <strong className="text-slate-900">{activePage}</strong>
                of <strong className="text-slate-900">{totalPages}</strong>
              </span>

              <button
                type="button"
                onClick={() =>
                  setCurrentPage(Math.min(totalPages, activePage + 1))
                }
                disabled={activePage >= totalPages || loading}
                className="inline-flex items-center cursor-pointer gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-700 shadow-sm transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
                <ChevronRight className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                void fetchDeposits();
                void fetchMembers();
              }}
              disabled={loading || loadingMembers}
              className="inline-flex items-center justify-center gap-2 self-start rounded-lg border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-700 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-50 sm:self-auto cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" strokeWidth={2} />
              Refresh lista
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}

function MobileField({
  label,
  value,
  valueClassName = "",
}: {
  label: string;
  value?: string | null;
  valueClassName?: string;
}) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p
        className={`mt-0.5 break-words text-sm font-medium text-slate-800 ${valueClassName}`}
      >
        {value || "-"}
      </p>
    </div>
  );
}
