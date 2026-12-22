import { useCallback, useEffect, useMemo, useState } from "react";
import {
  HandCoins,
  Search,
  RefreshCw,
  Sparkles,
  TrendingUp,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import api from "../../../services/api";
import { calculateLoanAccrual } from "../../../services/loanAccrual";

type ModalType = "confirm" | "success" | "error" | "warning";
type OwnerType = "member" | "nonmember";

interface Member {
  id: number;
  member_number: string;
  full_name: string;
  membership_status?: string;
}

interface NonMember {
  id: number;
  non_member_number: string;
  full_name: string;
}

interface LoanPayment {
  id: number;
  amount: number | string;
  payment_date: string;
  payment_method?: string;
}

interface Loan {
  id: number;
  member_number: string | null;
  non_member_number: string | null;
  loan_date: string;
  loan_amount: number | string;
  interest_rate?: number | string | null;
  interest_amount?: number | string | null;
  total_amount?: number | string | null;
  member?: Member | null;
  nonmember?: NonMember | null;
  payments?: LoanPayment[];
}

interface ApiError {
  message?: string;
  errors?: Record<string, string[]>;
  data?: {
    message?: string;
    errors?: Record<string, string[]>;
  };
}

const monthNames = [
  "Janeiru",
  "Fevereiru",
  "Marsu",
  "Abril",
  "Maiu",
  "Juñu",
  "Jullu",
  "Agustu",
  "Setembru",
  "Outubru",
  "Novembru",
  "Dezembru",
];

const toNumber = (value: number | string | null | undefined): number => {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
};

const roundMoney = (value: number): number =>
  Math.round((value + Number.EPSILON) * 100) / 100;

const formatCurrency = (value: number | string) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(toNumber(value));

const formatDate = (value?: string) => {
  if (!value) return "-";

  const date = new Date(`${value.slice(0, 10)}T00:00:00`);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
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

const getErrorMessage = (error: unknown): string => {
  const err = error as {
    response?: {
      status?: number;
      data?: ApiError;
    };
    message?: string;
  };

  const responseData = err.response?.data;

  if (responseData?.errors) {
    return Object.values(responseData.errors).flat().join("\n");
  }

  if (responseData?.data?.errors) {
    return Object.values(responseData.data.errors).flat().join("\n");
  }

  if (responseData?.data?.message) {
    return responseData.data.message;
  }

  if (responseData?.message) {
    return responseData.message;
  }

  if (err.response?.status === 409) {
    return "Empréstimu ida-ne'e labele hamoos tanba iha pagamentu sira ne'ebé eziste ona.";
  }

  return err.message || "Akontese Erru ruma. Koko fila-fali!";
};

/**
 * Preview rate based on borrower type and principal.
 * Laravel remains responsible for calculating and saving the rate.
 */
const calculateInterestRate = (
  amount: number,
  ownerType: OwnerType,
): number => {
  if (amount < 1) return 0;

  if (ownerType === "member") {
    if (amount < 1000) return 4.0;
    if (amount < 3000) return 3.5;
    if (amount < 5000) return 2.75;
    if (amount < 7500) return 2.0;
    if (amount < 10000) return 1.5;
    return 1.0;
  }

  if (amount < 5000) return 5.0;
  if (amount < 10000) return 4.0;
  return 3.5;
};

/**
 * Determine the effective interest rate for a loan.
 */
const getLoanRate = (loan: Loan): number => {
  if (loan.interest_rate !== undefined && loan.interest_rate !== null) {
    return toNumber(loan.interest_rate);
  }

  return calculateInterestRate(
    toNumber(loan.loan_amount),
    loan.member_number ? "member" : "nonmember",
  );
};

/**
 * Calculate interest from principal and rate.
 */
const getLoanInterest = (loan: Loan): number => {
  const principal = toNumber(loan.loan_amount);
  const rate = getLoanRate(loan);
  const calculatedInterest = roundMoney((principal * rate) / 100);
  const savedInterest = toNumber(loan.interest_amount);

  if (
    loan.interest_amount === undefined ||
    loan.interest_amount === null ||
    Math.abs(savedInterest - calculatedInterest) >= 0.01
  ) {
    return calculatedInterest;
  }

  return roundMoney(savedInterest);
};

/**
 * Total loan = principal + interest.
 */
const getLoanTotal = (loan: Loan): number =>
  roundMoney(toNumber(loan.loan_amount) + getLoanInterest(loan));

export default function Loan() {
  const [loans, setLoans] = useState<Loan[]>([]);
  const [_members, setMembers] = useState<Member[]>([]);
  const [_nonmembers, setNonmembers] = useState<NonMember[]>([]);

  const [loading, setLoading] = useState(true);
  const [_loadingOwners, setLoadingOwners] = useState(true);

  const [search, setSearch] = useState("");
  const [ownerFilter, setOwnerFilter] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const currentDate = new Date();
  const [selectedMonth, setSelectedMonth] = useState(
    currentDate.getMonth() + 1,
  );
  const [selectedYear, setSelectedYear] = useState(currentDate.getFullYear());

  const [_modalType, setModalType] = useState<ModalType>("confirm");
  const [_modalMessage, setModalMessage] = useState("");
  const [_modalTitle, setModalTitle] = useState("");
  const [_selectedLoan, setSelectedLoan] = useState<Loan | null>(null);

  const fetchLoans = useCallback(async () => {
    setLoading(true);

    try {
      const response = await api.get("/loans");
      const data = getResponseData<Loan[]>(response);

      setLoans(Array.isArray(data) ? data : []);
    } catch (error) {
      setLoans([]);
      setModalType("error");
      setModalTitle("Labele atu karrega emprestimu sira");
      setModalMessage(getErrorMessage(error));
      setSelectedLoan(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchOwners = useCallback(async () => {
    setLoadingOwners(true);

    try {
      const [membersResponse, nonmembersResponse] = await Promise.all([
        api.get("/members"),
        api.get("/nonmembers"),
      ]);

      const membersData = getResponseData<Member[]>(membersResponse);
      const nonmembersData = getResponseData<NonMember[]>(nonmembersResponse);

      setMembers(Array.isArray(membersData) ? membersData : []);
      setNonmembers(Array.isArray(nonmembersData) ? nonmembersData : []);
    } catch (error) {
      setMembers([]);
      setNonmembers([]);
      setModalType("error");
      setModalTitle("Labela atu karrega lista emprestimu sira");
      setModalMessage(getErrorMessage(error));
      setSelectedLoan(null);
    } finally {
      setLoadingOwners(false);
    }
  }, []);

  useEffect(() => {
    void fetchLoans();
    void fetchOwners();
  }, [fetchLoans, fetchOwners]);

  const selectedMonthKey = `${selectedYear}-${String(selectedMonth).padStart(2, "0")}`;
  const selectedMonthEnd = `${selectedMonthKey}-${new Date(
    selectedYear,
    selectedMonth,
    0,
  )
    .getDate()
    .toString()
    .padStart(2, "0")}`;

  const monthlyLoans = useMemo(
    () =>
      loans.filter((loan) => loan.loan_date.slice(0, 7) <= selectedMonthKey),
    [loans, selectedMonthKey],
  );

  const monthlySnapshots = useMemo(
    () =>
      new Map(
        monthlyLoans.map((loan) => [
          loan.id,
          calculateLoanAccrual(loan, selectedMonthEnd, loan.payments || []),
        ]),
      ),
    [monthlyLoans, selectedMonthEnd],
  );

  const selectableYears = useMemo(() => {
    const loanYears = loans
      .map((loan) => Number(loan.loan_date.slice(0, 4)))
      .filter((year) => Number.isInteger(year));
    const minimumYear = Math.min(
      currentDate.getFullYear() - 5,
      selectedYear,
      ...loanYears,
    );
    const maximumYear = Math.max(
      currentDate.getFullYear() + 4,
      selectedYear,
      ...loanYears,
    );

    return Array.from(
      { length: maximumYear - minimumYear + 1 },
      (_, index) => minimumYear + index,
    );
  }, [loans, selectedYear]);

  const totalPrincipal = useMemo(
    () =>
      roundMoney(
        monthlyLoans.reduce((sum, loan) => sum + toNumber(loan.loan_amount), 0),
      ),
    [monthlyLoans],
  );

  const totalInterest = useMemo(
    () =>
      roundMoney(
        monthlyLoans.reduce(
          (sum, loan) =>
            sum +
            (monthlySnapshots.get(loan.id)?.totalDue ??
              toNumber(loan.loan_amount)) -
            toNumber(loan.loan_amount),
          0,
        ),
      ),
    [monthlyLoans, monthlySnapshots],
  );

  const totalLoanAmount = useMemo(
    () =>
      roundMoney(
        monthlyLoans.reduce(
          (sum, loan) =>
            sum +
            (monthlySnapshots.get(loan.id)?.totalDue ??
              toNumber(loan.loan_amount)),
          0,
        ),
      ),
    [monthlyLoans, monthlySnapshots],
  );

  const totalPaid = useMemo(
    () =>
      roundMoney(
        monthlyLoans.reduce(
          (sum, loan) => sum + (monthlySnapshots.get(loan.id)?.paid ?? 0),
          0,
        ),
      ),
    [monthlyLoans, monthlySnapshots],
  );

  const totalBalance = useMemo(
    () =>
      roundMoney(
        monthlyLoans.reduce(
          (sum, loan) => sum + (monthlySnapshots.get(loan.id)?.balance ?? 0),
          0,
        ),
      ),
    [monthlyLoans, monthlySnapshots],
  );

  const totalMonthlyInterest = useMemo(
    () =>
      roundMoney(
        monthlyLoans.reduce(
          (sum, loan) =>
            sum + (monthlySnapshots.get(loan.id)?.monthlyInterest ?? 0),
          0,
        ),
      ),
    [monthlyLoans, monthlySnapshots],
  );

  const totalMonthlyDue = useMemo(
    () =>
      roundMoney(
        monthlyLoans.reduce(
          (sum, loan) => sum + (monthlySnapshots.get(loan.id)?.amountDue ?? 0),
          0,
        ),
      ),
    [monthlyLoans, monthlySnapshots],
  );

  const activeLoansCount = useMemo(
    () =>
      monthlyLoans.filter(
        (loan) => (monthlySnapshots.get(loan.id)?.amountDue ?? 0) > 0.009,
      ).length,
    [monthlyLoans, monthlySnapshots],
  );

  const filteredLoans = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return monthlyLoans.filter((loan) => {
      const hasOutstandingBalance =
        (monthlySnapshots.get(loan.id)?.balance ?? 0) > 0.009;
      const wasRegisteredThisMonth =
        loan.loan_date.slice(0, 7) === selectedMonthKey;

      if (!hasOutstandingBalance && !wasRegisteredThisMonth) return false;

      const borrowerName =
        loan.member?.full_name || loan.nonmember?.full_name || "";

      const borrowerNumber = loan.member_number || loan.non_member_number || "";

      const matchesSearch =
        borrowerName.toLowerCase().includes(keyword) ||
        borrowerNumber.toLowerCase().includes(keyword) ||
        String(loan.id).includes(keyword) ||
        String(loan.loan_amount).includes(keyword) ||
        String(
          monthlySnapshots.get(loan.id)?.totalDue ?? getLoanTotal(loan),
        ).includes(keyword);

      const matchesOwner =
        ownerFilter === "all" ||
        (ownerFilter === "member" && Boolean(loan.member_number)) ||
        (ownerFilter === "nonmember" && Boolean(loan.non_member_number));

      return matchesSearch && matchesOwner;
    });
  }, [monthlyLoans, monthlySnapshots, search, ownerFilter, selectedMonthKey]);

  const totalPages = Math.max(1, Math.ceil(filteredLoans.length / pageSize));
  const activePage = Math.min(currentPage, totalPages);
  const paginatedLoans = useMemo(() => {
    const startIndex = (activePage - 1) * pageSize;

    return filteredLoans.slice(startIndex, startIndex + pageSize);
  }, [filteredLoans, activePage, pageSize]);
  const startItem =
    filteredLoans.length === 0 ? 0 : (activePage - 1) * pageSize + 1;
  const endItem = Math.min(activePage * pageSize, filteredLoans.length);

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
              <HandCoins className="h-8 w-8 text-white" strokeWidth={2} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-3xl font-bold text-white sm:text-4xl">
                  Emprestimu
                </h1>
                <Sparkles className="h-6 w-6 animate-pulse text-yellow-300" />
              </div>
              <p className="mt-2 text-base text-blue-100">
                Jestaun kompletu emprestimu membru no non-membru C-HTM
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-blue-100">
                <span className="flex items-center gap-1.5">
                  <TrendingUp className="h-4 w-4" />
                  {monthlyLoans.length} Emprestimu
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl space-y-6">
        {/* Summary Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {/* Total Loans */}
          <div className="group relative overflow-hidden cursor-pointer rounded-2xl border border-blue-100 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md">
            <div className="absolute inset-x-0 top-0 h-1 bg-blue-500" />

            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-gray-500">
                  Total Emprestimu
                </p>
                <p className="mt-3 text-3xl font-bold tracking-tight text-gray-900">
                  {monthlyLoans.length}
                </p>
              </div>

              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 transition group-hover:bg-blue-600 group-hover:text-white">
                <svg
                  className="h-6 w-6"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M7 3.75h7l4.25 4.5v12H7a2 2 0 0 1-2-2v-12a2.5 2.5 0 0 1 2-2.5Z"
                  />
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M14 4v5h4M8.5 13h6M8.5 16.5h6"
                  />
                </svg>
              </div>
            </div>
          </div>

          {/* Total Principal */}
          <div className="group relative overflow-hidden cursor-pointer rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md">
            <div className="absolute inset-x-0 top-0 h-1 bg-emerald-500" />

            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-gray-500">
                  Total Montante Emprestimu
                  <p>(exc. funan)</p>
                </p>
                <p className="mt-3 break-words text-2xl font-bold tracking-tight text-emerald-700">
                  {formatCurrency(totalPrincipal)}
                </p>
              </div>

              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 transition group-hover:bg-emerald-600 group-hover:text-white">
                <svg
                  className="h-6 w-6"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 3v18m5-14H9.5a3 3 0 0 0 0 6h5a3 3 0 0 1 0 6H6"
                  />
                </svg>
              </div>
            </div>
          </div>

          <div className="group relative overflow-hidden cursor-pointer rounded-2xl border border-amber-100 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md">
            <div className="absolute inset-x-0 top-0 h-1 bg-amber-500" />

            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-gray-500">Total funan</p>
                <p className="mt-3 break-words text-2xl font-bold tracking-tight text-amber-700">
                  {formatCurrency(totalInterest)}
                </p>
              </div>

              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 transition group-hover:bg-amber-500 group-hover:text-white">
                <svg
                  className="h-6 w-6"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M7 17 17 7M8 7h.01M16 17h.01"
                  />
                  <circle cx="8" cy="7" r="2" />
                  <circle cx="16" cy="17" r="2" />
                </svg>
              </div>
            </div>
          </div>

          {/* Total Loan Amount */}
          <div className="group relative overflow-hidden cursor-pointer rounded-2xl border border-violet-100 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md">
            <div className="absolute inset-x-0 top-0 h-1 bg-violet-500" />

            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-gray-500">
                  Total Montante Emprestimu
                  <p>(inc. funan) </p>
                </p>
                <p className="mt-3 break-words text-2xl font-bold tracking-tight text-violet-700">
                  {formatCurrency(totalLoanAmount)}
                </p>
              </div>

              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600 transition group-hover:bg-violet-600 group-hover:text-white">
                <svg
                  className="h-6 w-6"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  aria-hidden="true"
                >
                  <rect x="3" y="5" width="18" height="14" rx="2" />
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M3 10h18M7 15h3"
                  />
                </svg>
              </div>
            </div>
          </div>
        </div>

        {/* Payments Summary Cards */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Payments Received */}
          <div className="group relative overflow-hidden cursor-pointer rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md">
            <div className="absolute inset-x-0 top-0 h-1 bg-emerald-500" />

            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-gray-500">
                  Total Pagamentu
                </p>
                <p className="mt-3 break-words text-2xl font-bold tracking-tight text-emerald-700">
                  {formatCurrency(totalPaid)}
                </p>
              </div>

              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 transition group-hover:bg-emerald-600 group-hover:text-white">
                <svg
                  className="h-6 w-6"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="m5 12 4 4L19 6"
                  />
                  <circle cx="12" cy="12" r="9" />
                </svg>
              </div>
            </div>
          </div>

          {/* Balansu Outstading */}
          <div className="group relative overflow-hidden cursor-pointer rounded-2xl border border-rose-100 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md">
            <div className="absolute inset-x-0 top-0 h-1 bg-rose-500" />

            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-gray-500">
                  Total seidauk selu
                </p>
                <p className="mt-3 break-words text-2xl font-bold tracking-tight text-rose-700">
                  {formatCurrency(totalBalance)}
                </p>
              </div>

              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 transition group-hover:bg-rose-600 group-hover:text-white">
                <svg
                  className="h-6 w-6"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="9" />
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 7v5l3 2"
                  />
                </svg>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="relative overflow-hidden rounded-2xl border border-purple-100 bg-white p-5 shadow-sm">
            <div className="absolute inset-x-0 top-0 h-1 bg-purple-500" />
            <p className="text-sm font-medium text-gray-500">
              Funan ba fulan ne'e
            </p>
            <p className="mt-1 text-xs text-gray-400">
              {monthNames[selectedMonth - 1]} {selectedYear} ({activeLoansCount}{" "}
              emprestimu ativu)
            </p>
            <p className="mt-2 text-2xl font-bold tracking-tight text-purple-700">
              {formatCurrency(totalMonthlyInterest)}
            </p>
          </div>

          <div className="relative overflow-hidden rounded-2xl border border-indigo-100 bg-white p-5 shadow-sm">
            <div className="absolute inset-x-0 top-0 h-1 bg-indigo-500" />
            <p className="text-sm font-medium text-gray-500">
              Total atu selu iha fulan ne'e
            </p>
            <p className="mt-1 text-xs text-gray-400">
              Saldu iha fulan ne'e inklui funan mensal
            </p>
            <p className="mt-2 text-2xl font-bold tracking-tight text-indigo-700">
              {formatCurrency(totalMonthlyDue)}
            </p>
          </div>
        </div>

        {/* Search and Filters */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-lg backdrop-blur-xl">
          <div className="flex flex-col gap-3 md:flex-row md:flex-wrap">
            <div className="group relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400 transition group-focus-within:text-blue-500"
                strokeWidth={2}
              />

              <input
                type="text"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Buka naran, numeru, id ou montante empresta..."
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100 cursor-pointer"
              />
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-indigo-200 bg-gradient-to-r from-indigo-50 to-blue-50 px-3 py-2 md:w-auto">
              <Calendar className="h-5 w-5 text-indigo-600" strokeWidth={2} />
              <select
                value={selectedMonth}
                onChange={(event) => {
                  setSelectedMonth(Number(event.target.value));
                  setCurrentPage(1);
                }}
                className="cursor-pointer rounded-lg border-0 bg-transparent px-2 py-1 text-sm font-semibold text-indigo-900 outline-none transition focus:bg-white focus:ring-2 focus:ring-indigo-300"
                aria-label="Filter by month"
              >
                {monthNames.map((month, index) => (
                  <option key={month} value={index + 1}>
                    {month}
                  </option>
                ))}
              </select>
              <ChevronDown className="h-4 w-4 text-indigo-600" />
              <select
                value={selectedYear}
                onChange={(event) => {
                  setSelectedYear(Number(event.target.value));
                  setCurrentPage(1);
                }}
                className="cursor-pointer rounded-lg border-0 bg-transparent px-2 py-1 text-sm font-semibold text-indigo-900 outline-none transition focus:bg-white focus:ring-2 focus:ring-indigo-300"
                aria-label="Filter by year"
              >
                {selectableYears.map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>
            </div>

            <select
              value={ownerFilter}
              onChange={(event) => {
                setOwnerFilter(event.target.value);
                setCurrentPage(1);
              }}
              className="cursor-pointer rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100 md:w-52"
              aria-label="Filter by borrower type"
            >
              <option value="all">Ema hotu</option>
              <option value="member">Membru</option>
              <option value="nonmember">Non-Membru</option>
            </select>

            <button
              type="button"
              onClick={fetchLoans}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg transition hover:scale-105 hover:from-blue-700 hover:to-indigo-700 hover:shadow-xl active:scale-100 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
                strokeWidth={2}
              />
              {loading ? "Halo refresh..." : "Refresh"}
            </button>

            <button
              type="button"
              onClick={() => {
                setSearch("");
                setOwnerFilter("all");
                setCurrentPage(1);
                setSelectedMonth(currentDate.getMonth() + 1);
                setSelectedYear(currentDate.getFullYear());
                void fetchLoans();
              }}
              className="cursor-pointer rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              Fila ba inisiu
            </button>
          </div>
        </div>

        {/* Lista Emprestimu Table */}
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-lg backdrop-blur-xl">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-200 bg-white px-5 py-5 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-lg font-bold text-slate-800">
                Lista emprestimu
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void fetchLoans()}
                disabled={loading}
                className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:scale-105 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
                  strokeWidth={2}
                />
                {loading ? "Refreshing..." : "Refresh"}
              </button>
            </div>
          </div>

          {loading ? (
            <div className="flex flex-col items-center justify-center px-4 py-16">
              <div className="h-9 w-9 animate-spin rounded-full border-4 border-blue-100 border-t-blue-600" />
              <p className="mt-4 text-sm font-medium text-slate-600">
                Loading ...
              </p>
              <p className="mt-1 text-xs text-slate-400">Favor hein oituan.</p>
            </div>
          ) : filteredLoans.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-4 py-16 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                <svg
                  className="h-8 w-8"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M7 3.75h7l4.25 4.5v12H7a2 2 0 0 1-2-2v-12a2.5 2.5 0 0 1 2-2.5Z"
                  />
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M14 4v5h4M8.5 13h6M8.5 16.5h6"
                  />
                </svg>
              </div>

              <h3 className="mt-4 text-base font-bold text-slate-800">
                {monthlyLoans.length === 0
                  ? "La iha emprestimu iha fulan ne'e."
                  : search || ownerFilter !== "all"
                    ? "Dadus Emprestimu la iha."
                    : "La iha emprestimu ne'ebé seidauk selu."}
              </h3>

              <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">
                {monthlyLoans.length === 0
                  ? "Hili fulan seluk atu haree emprestimu sira ne'ebe iha ona."
                  : search || ownerFilter !== "all"
                    ? "La hetan dadus emprestimu ne'ebe hanesan ho ita buka ka filtru. Koko muda kriteria buka nian."
                    : "Emprestimu hotu selu ona no la iha rejistu foun iha fulan ne'e."}
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1650px] border-collapse text-left">
                  <thead>
                    <tr className="bg-slate-800 text-white">
                      {[
                        "Nu.",
                        "Data Empresta",
                        "Naran",
                        "Montante Empresta",
                        "Funan %",
                        "Funan iha $",
                        "Total Empresta (inc. funan)",
                        "Funan fulan ne'e",
                        "Total selu iha fulan ne'e",
                        "Pagamentu",
                        "Montante seidauk selu",
                      ].map((heading) => (
                        <th
                          key={heading}
                          className={`whitespace-nowrap px-4 py-4 text-xs font-semibold uppercase tracking-wider ${
                            heading === "Actions" ? "text-center" : ""
                          }`}
                        >
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {paginatedLoans.map((loan, index) => {
                      const isMember = Boolean(loan.member_number);

                      const borrowerName =
                        loan.member?.full_name ||
                        loan.nonmember?.full_name ||
                        "Name unavailable";

                      const borrowerNumber =
                        loan.member_number || loan.non_member_number || "-";

                      const snapshot = monthlySnapshots.get(loan.id);
                      const paymentRecords = loan.payments || [];
                      const paymentCount = paymentRecords.filter(
                        (payment) =>
                          payment.payment_date.slice(0, 7) <= selectedMonthKey,
                      ).length;
                      const paidAmount = snapshot?.paid ?? 0;
                      const principal = toNumber(loan.loan_amount);
                      const rate = getLoanRate(loan);
                      const interest =
                        (snapshot?.totalDue ?? principal) - principal;
                      const accruedTotal = snapshot?.totalDue ?? principal;
                      const monthlyInterest = snapshot?.monthlyInterest ?? 0;
                      const amountDue = snapshot?.amountDue ?? 0;
                      const balance = snapshot?.balance ?? 0;

                      const isPaid = balance <= 0 && accruedTotal > 0;
                      const hasPayments = paymentCount > 0;

                      return (
                        <tr
                          key={loan.id}
                          className={`transition-colors duration-150 hover:bg-blue-50/70 ${
                            index % 2 === 0 ? "bg-white" : "bg-slate-50/70"
                          }`}
                        >
                          <td className="whitespace-nowrap px-4 py-4">
                            <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-lg bg-slate-100 px-2 text-sm font-semibold text-slate-600">
                              {(activePage - 1) * pageSize + index + 1}
                            </span>
                          </td>

                          <td className="whitespace-nowrap px-4 py-4">
                            <div className="text-sm font-medium text-slate-700">
                              {formatDate(loan.loan_date)}
                            </div>
                          </td>

                          <td className="px-4 py-4">
                            <div className="flex min-w-[190px] items-center gap-3">
                              <div
                                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold ${
                                  isMember
                                    ? "bg-blue-100 text-blue-700"
                                    : "bg-violet-100 text-violet-700"
                                }`}
                              >
                                {borrowerName
                                  .split(/\s+/)
                                  .filter(Boolean)
                                  .slice(0, 2)
                                  .map((part) => part[0])
                                  .join("")
                                  .toUpperCase()}
                              </div>

                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-slate-800">
                                  {borrowerName}
                                </p>
                                <p className="mt-1 text-xs text-slate-500">
                                  {borrowerNumber}
                                </p>
                                <span
                                  className={`mt-1.5 inline-flex rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                                    isMember
                                      ? "bg-blue-100 text-blue-700"
                                      : "bg-violet-100 text-violet-700"
                                  }`}
                                >
                                  {isMember ? "MEMBER" : "NON-MEMBER"}
                                </span>
                              </div>
                            </div>
                          </td>

                          <td className="whitespace-nowrap px-4 py-4">
                            <span className="text-sm font-semibold tabular-nums text-slate-800">
                              {formatCurrency(principal)}
                            </span>
                          </td>

                          <td className="whitespace-nowrap px-4 py-4">
                            <span className="inline-flex rounded-lg bg-amber-50 px-2.5 py-1.5 text-sm font-semibold text-amber-700">
                              {rate.toFixed(2)}%
                            </span>
                          </td>

                          <td className="whitespace-nowrap px-4 py-4">
                            <span className="text-sm font-medium tabular-nums text-amber-700">
                              {formatCurrency(interest)}
                            </span>
                          </td>

                          <td className="whitespace-nowrap px-4 py-4">
                            <span className="text-sm font-bold tabular-nums text-blue-700">
                              {formatCurrency(accruedTotal)}
                            </span>
                          </td>

                          <td className="whitespace-nowrap px-4 py-4">
                            <span className="text-sm font-semibold tabular-nums text-purple-700">
                              {formatCurrency(monthlyInterest)}
                            </span>
                          </td>

                          <td className="whitespace-nowrap px-4 py-4">
                            <span className="text-sm font-bold tabular-nums text-indigo-700">
                              {formatCurrency(amountDue)}
                            </span>
                          </td>

                          {/* Payment Information */}
                          <td className="whitespace-nowrap px-4 py-4">
                            <div className="flex flex-col items-start gap-1.5">
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                                  hasPayments
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-slate-100 text-slate-500"
                                }`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    hasPayments
                                      ? "bg-emerald-500"
                                      : "bg-slate-400"
                                  }`}
                                />
                                {paymentCount}{" "}
                                {paymentCount === 1 ? "payment" : "payments"}
                              </span>

                              <span className="text-xs font-medium tabular-nums text-emerald-700">
                                Paid: {formatCurrency(paidAmount)}
                              </span>
                            </div>
                          </td>

                          {/* Montante seidauk selu */}
                          <td className="whitespace-nowrap px-4 py-4">
                            <div className="flex flex-col items-start gap-1.5">
                              <span
                                className={`text-sm font-bold tabular-nums ${
                                  isPaid
                                    ? "text-emerald-700"
                                    : balance > 0
                                      ? "text-rose-600"
                                      : "text-slate-500"
                                }`}
                              >
                                {formatCurrency(balance)}
                              </span>

                              <span
                                className={`inline-flex rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                                  isPaid
                                    ? "bg-emerald-100 text-emerald-700"
                                    : "bg-rose-50 text-rose-600"
                                }`}
                              >
                                {isPaid ? "Paid" : "Outstanding"}
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-4 lg:flex-row lg:items-center">
                <p className="text-sm text-slate-500">
                  Showing{" "}
                  <span className="font-semibold text-slate-700">
                    {filteredLoans.length}
                  </span>{" "}
                  {filteredLoans.length === 1 ? "record" : "records"}
                </p>

                <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between lg:justify-end">
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    <label
                      htmlFor="superadmin-loan-page-size"
                      className="font-medium text-slate-600"
                    >
                      Rows per page
                    </label>
                    <select
                      id="superadmin-loan-page-size"
                      value={pageSize}
                      onChange={(event) => {
                        setPageSize(Number(event.target.value));
                        setCurrentPage(1);
                      }}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    >
                      <option value={10}>10</option>
                      <option value={15}>15</option>
                    </select>
                    <span>
                      Showing{" "}
                      <strong className="text-slate-800">
                        {startItem}–{endItem}
                      </strong>{" "}
                      of{" "}
                      <strong className="text-slate-800">
                        {filteredLoans.length}
                      </strong>
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 sm:justify-end">
                    <button
                      type="button"
                      onClick={() =>
                        setCurrentPage(Math.max(1, activePage - 1))
                      }
                      disabled={activePage === 1}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ChevronLeft className="h-4 w-4" strokeWidth={2} />
                      Previous
                    </button>
                    <span className="whitespace-nowrap rounded-lg bg-white px-3 py-2 text-xs font-medium text-slate-600">
                      Page{" "}
                      <strong className="text-slate-900">{activePage}</strong>{" "}
                      of{" "}
                      <strong className="text-slate-900">{totalPages}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setCurrentPage(Math.min(totalPages, activePage + 1))
                      }
                      disabled={activePage >= totalPages}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Next
                      <ChevronRight className="h-4 w-4" strokeWidth={2} />
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
