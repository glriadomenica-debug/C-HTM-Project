import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import {
  Banknote,
  //Plus,
  Search,
  RefreshCw,
  Sparkles,
  DollarSign,
  TrendingUp,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import api from "../../../services/api";
import { calculateLoanAccrual } from "../../../services/loanAccrual";

type ModalType = "confirm" | "success" | "error" | "warning";
type PaymentMethod = "Cash" | "Bank Transfer";
type BorrowerType = "member" | "nonmember";

interface Borrower {
  id: number;
  full_name: string;
  member_number?: string | null;
  non_member_number?: string | null;
}

interface Loan {
  id: number;
  member_number: string | null;
  non_member_number: string | null;
  loan_date: string;
  loan_amount: number | string;
  interest_rate?: number | string | null;
  interest_percentage?: number | string | null;
  interest?: number | string | null;
  interest_amount?: number | string | null;
  total_amount?: number | string | null;
  total_loan_amount?: number | string | null;
  balance?: number | string | null;
  status?: string;
  member?: Borrower | null;
  nonmember?: Borrower | null;
  payments?: LoanPayment[];
}

interface LoanPayment {
  id: number;
  loan_id: number;
  amount: number | string;
  payment_date: string;
  payment_method: PaymentMethod;
  description: string | null;
  loan?: Loan | null;
}

interface PaymentProgress {
  amountDue: number;
  paid: number;
  balance: number;
  fullyPaid: boolean;
}

interface PaymentForm {
  borrower_type: BorrowerType | "";
  borrower_number: string;
  loan_id: string;
  amount: string;
  payment_date: string;
  payment_method: PaymentMethod;
  description: string;
}

interface ApiError {
  message?: string;
  errors?: Record<string, string[]>;
  data?: {
    message?: string;
    errors?: Record<string, string[]>;
  };
}

const today = () => new Date().toISOString().slice(0, 10);
const currentMonth = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
};

const emptyForm: PaymentForm = {
  borrower_type: "",
  borrower_number: "",
  loan_id: "",
  amount: "",
  payment_date: today(),
  payment_method: "Cash",
  description: "",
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

const formatCurrency = (value: number | string) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(toNumber(value));

const formatDate = (value: string) => {
  if (!value) return "-";

  const date = new Date(`${value.slice(0, 10)}T00:00:00`);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const getErrorMessage = (error: unknown): string => {
  const err = error as ApiError & {
    response?: { data?: ApiError };
    message?: string;
  };

  const data = err?.response?.data;

  if (data?.errors) {
    const firstError = Object.values(data.errors).flat()[0];
    if (firstError) return firstError;
  }

  if (data?.message) return data.message;

  if (err?.data?.errors) {
    const firstError = Object.values(err.data.errors).flat()[0];
    if (firstError) return firstError;
  }

  return (
    err?.data?.message ||
    err?.message ||
    "Something went wrong. Please try again."
  );
};

const getBorrowerName = (loan: Loan): string => {
  if (loan.member?.full_name) return loan.member.full_name;
  if (loan.nonmember?.full_name) return loan.nonmember.full_name;

  if (loan.member_number) {
    return `Membru ${loan.member_number}`;
  }

  if (loan.non_member_number) {
    return `Non-Membru ${loan.non_member_number}`;
  }

  return "Mutuariu deskonesidu";
};

const getBorrowerNumber = (loan: Loan): string =>
  loan.member_number || loan.non_member_number || "-";

const roundMoney = (value: number): number =>
  Math.round((value + Number.EPSILON) * 100) / 100;

const getPaymentLoan = (payment: LoanPayment, loans: Loan[]): Loan | null => {
  const listedLoan = loans.find(
    (item) => Number(item.id) === Number(payment.loan_id),
  );

  const relatedLoan = payment.loan;

  if (!listedLoan) return relatedLoan || null;
  if (!relatedLoan) return listedLoan;

  // Preserve relation fields if the loans endpoint omits them.
  return {
    ...relatedLoan,
    ...listedLoan,
    interest_rate: listedLoan.interest_rate ?? relatedLoan.interest_rate,
    interest_percentage:
      listedLoan.interest_percentage ?? relatedLoan.interest_percentage,
    interest_amount: listedLoan.interest_amount ?? relatedLoan.interest_amount,
    interest: listedLoan.interest ?? relatedLoan.interest,
    total_amount: listedLoan.total_amount ?? relatedLoan.total_amount,
    total_loan_amount:
      listedLoan.total_loan_amount ?? relatedLoan.total_loan_amount,
    member: listedLoan.member ?? relatedLoan.member,
    nonmember: listedLoan.nonmember ?? relatedLoan.nonmember,
  };
};

const getLoanPayments = (
  loan: Loan,
  payments: LoanPayment[],
): LoanPayment[] => {
  const loanPayments = payments.filter(
    (payment) => Number(payment.loan_id) === Number(loan.id),
  );

  return loanPayments.length > 0 ? loanPayments : loan.payments || [];
};

const getLoanAccrual = (
  loan: Loan,
  payments: LoanPayment[],
  asOfDate = today(),
  excludedPaymentId?: number,
  throughPaymentId?: number,
) =>
  calculateLoanAccrual(
    loan,
    asOfDate,
    getLoanPayments(loan, payments),
    excludedPaymentId,
    throughPaymentId,
  );

const getLoanBalance = (
  loan: Loan,
  payments: LoanPayment[],
  asOfDate = today(),
  excludedPaymentId?: number,
): number =>
  getLoanAccrual(loan, payments, asOfDate, excludedPaymentId).balance;

/**
 * Calculate accrued progress at the payment date, in payment order.
 */
const getPaymentProgress = (
  payment: LoanPayment,
  loan: Loan,
  payments: LoanPayment[],
): PaymentProgress => {
  const progress = getLoanAccrual(
    loan,
    payments,
    payment.payment_date,
    undefined,
    payment.id,
  );
  const beforePayment = getLoanAccrual(
    loan,
    payments,
    payment.payment_date,
    payment.id,
    payment.id,
  );

  return {
    amountDue: beforePayment.balance,
    paid: progress.paid,
    balance: progress.balance,
    fullyPaid: progress.balance <= 0.009,
  };
};

export default function LoanPayment() {
  const [payments, setPayments] = useState<LoanPayment[]>([]);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [members, setMembers] = useState<Borrower[]>([]);
  const [nonmembers, setNonmembers] = useState<Borrower[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadingBorrowers, setLoadingBorrowers] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [search, setSearch] = useState("");
  const [methodFilter, setMethodFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [monthFilter, setMonthFilter] = useState(currentMonth());
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [showForm, setShowForm] = useState(false);
  const [editingPayment, setEditingPayment] = useState<LoanPayment | null>(
    null,
  );

  const [form, setForm] = useState<PaymentForm>(emptyForm);
  const [formError, setFormError] = useState("");

  const [modalType, setModalType] = useState<ModalType | null>(null);
  const [modalTitle, setModalTitle] = useState("");
  const [modalMessage, setModalMessage] = useState("");
  const [selectedPayment, setSelectedPayment] = useState<LoanPayment | null>(
    null,
  );

  const [notice, setNotice] = useState("");

  const showMessage = (type: ModalType, title: string, message: string) => {
    setModalType(type);
    setModalTitle(title);
    setModalMessage(message);
  };

  const closeMessageModal = () => {
    setModalType(null);
    setModalTitle("");
    setModalMessage("");
    setSelectedPayment(null);
  };

  const fetchPayments = useCallback(async () => {
    try {
      const response = await api.get("/loanpayments");
      const data = getResponseData<LoanPayment[]>(response);

      setPayments(Array.isArray(data) ? data : []);
    } catch (error) {
      showMessage(
        "error",
        "Labele atu karrega pagamentu sira",
        getErrorMessage(error),
      );
    }
  }, []);

  const fetchLoans = useCallback(async () => {
    try {
      const response = await api.get("/loans");
      const data = getResponseData<Loan[]>(response);

      setLoans(Array.isArray(data) ? data : []);
    } catch (error) {
      showMessage(
        "error",
        "Labele atu karrega emprestimu sira",
        getErrorMessage(error),
      );
    }
  }, []);

  const fetchBorrowers = useCallback(async () => {
    setLoadingBorrowers(true);

    try {
      const [memberResponse, nonmemberResponse] = await Promise.all([
        api.get("/members"),
        api.get("/nonmembers"),
      ]);

      const memberData = getResponseData<Borrower[]>(memberResponse);
      const nonmemberData = getResponseData<Borrower[]>(nonmemberResponse);

      setMembers(Array.isArray(memberData) ? memberData : []);
      setNonmembers(Array.isArray(nonmemberData) ? nonmemberData : []);
    } catch (error) {
      showMessage(
        "error",
        "Labela atu karrega lista emprestimu sira",
        getErrorMessage(error),
      );
    } finally {
      setLoadingBorrowers(false);
    }
  }, []);

  const refreshData = useCallback(async () => {
    setLoading(true);

    try {
      await Promise.all([fetchPayments(), fetchLoans()]);
    } finally {
      setLoading(false);
    }
  }, [fetchPayments, fetchLoans]);

  useEffect(() => {
    void refreshData();
    void fetchBorrowers();
  }, [refreshData, fetchBorrowers]);

  const monthlyPayments = useMemo(
    () =>
      payments.filter(
        (payment) => payment.payment_date.slice(0, 7) === monthFilter,
      ),
    [payments, monthFilter],
  );

  const paymentTotals = useMemo(() => {
    const cash = monthlyPayments
      .filter((payment) => payment.payment_method === "Cash")
      .reduce((sum, payment) => sum + toNumber(payment.amount), 0);

    const bankTransfer = monthlyPayments
      .filter((payment) => payment.payment_method === "Bank Transfer")
      .reduce((sum, payment) => sum + toNumber(payment.amount), 0);

    return {
      count: monthlyPayments.length,
      total: roundMoney(
        monthlyPayments.reduce(
          (sum, payment) => sum + toNumber(payment.amount),
          0,
        ),
      ),
      cash: roundMoney(cash),
      bankTransfer: roundMoney(bankTransfer),
    };
  }, [monthlyPayments]);

  const filteredPayments = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    // Newest transaction first; ID breaks ties on the same date.
    const orderedPayments = [...monthlyPayments].sort((a, b) => {
      const dateA = (a.payment_date || "").slice(0, 10);
      const dateB = (b.payment_date || "").slice(0, 10);

      if (dateA !== dateB) {
        return dateB.localeCompare(dateA);
      }

      return Number(b.id) - Number(a.id);
    });

    return orderedPayments.filter((payment) => {
      const loan = getPaymentLoan(payment, loans);

      const borrowerName = loan ? getBorrowerName(loan) : "";

      const borrowerNumber = loan ? getBorrowerNumber(loan) : "";

      const matchesSearch =
        !keyword ||
        borrowerName.toLowerCase().includes(keyword) ||
        borrowerNumber.toLowerCase().includes(keyword) ||
        String(payment.id).includes(keyword) ||
        String(payment.loan_id).includes(keyword) ||
        String(payment.amount).includes(keyword) ||
        (payment.description || "").toLowerCase().includes(keyword);

      const matchesMethod =
        methodFilter === "All" || payment.payment_method === methodFilter;

      const progress = loan
        ? getPaymentProgress(payment, loan, payments)
        : null;

      const fullyPaid = progress?.fullyPaid ?? false;

      const matchesStatus =
        statusFilter === "All" ||
        (statusFilter === "Fully Paid" && fullyPaid) ||
        (statusFilter === "Outstanding" && !fullyPaid);

      return matchesSearch && matchesMethod && matchesStatus;
    });
  }, [monthlyPayments, payments, loans, search, methodFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredPayments.length / pageSize));
  const activePage = Math.min(currentPage, totalPages);
  const paginatedPayments = useMemo(() => {
    const startIndex = (activePage - 1) * pageSize;

    return filteredPayments.slice(startIndex, startIndex + pageSize);
  }, [filteredPayments, activePage, pageSize]);
  const startItem =
    filteredPayments.length === 0 ? 0 : (activePage - 1) * pageSize + 1;
  const endItem = Math.min(activePage * pageSize, filteredPayments.length);

  const borrowerOptions = useMemo(() => {
    if (form.borrower_type === "member") {
      return members
        .filter((member) => {
          if (!member.member_number) return false;

          // Include members who have at least one outstanding loan.
          return loans.some((loan) => {
            if (loan.member_number !== String(member.member_number)) {
              return false;
            }

            const remaining = getLoanBalance(loan, payments);

            return remaining > 0.009;
          });
        })
        .map((member) => ({
          number: String(member.member_number),
          name: member.full_name,
        }));
    }

    if (form.borrower_type === "nonmember") {
      return nonmembers
        .filter((member) => {
          if (!member.non_member_number) return false;

          // Include non-members who have at least one outstanding loan.
          return loans.some((loan) => {
            if (loan.non_member_number !== String(member.non_member_number)) {
              return false;
            }

            const remaining = getLoanBalance(loan, payments);

            return remaining > 0.009;
          });
        })
        .map((member) => ({
          number: String(member.non_member_number),
          name: member.full_name,
        }));
    }

    return [];
  }, [form.borrower_type, members, nonmembers, loans, payments]);

  const availableLoans = useMemo(() => {
    if (!form.borrower_type || !form.borrower_number) {
      return [];
    }

    return loans.filter((loan) => {
      if (form.borrower_type === "member") {
        return loan.member_number === form.borrower_number;
      }

      return loan.non_member_number === form.borrower_number;
    });
  }, [loans, form.borrower_type, form.borrower_number]);

  const selectedLoan = useMemo(
    () =>
      loans.find((loan) => Number(loan.id) === Number(form.loan_id)) || null,
    [loans, form.loan_id],
  );

  const selectedLoanProgress = useMemo(() => {
    if (!selectedLoan) {
      return {
        paid: 0,
        balance: 0,
        total: 0,
        fullyPaid: false,
      };
    }

    const progress = getLoanAccrual(
      selectedLoan,
      payments,
      form.payment_date || today(),
      editingPayment?.id,
    );

    return {
      paid: progress.paid,
      total: progress.totalDue,
      balance: progress.balance,
      fullyPaid: progress.balance <= 0.009,
    };
  }, [selectedLoan, payments, form.payment_date, editingPayment]);

  const maximumAllowedPayment = selectedLoanProgress.balance;

  const enteredPaymentAmount = Number(form.amount);

  const paymentExceedsBalance =
    Boolean(selectedLoan) &&
    form.amount.trim() !== "" &&
    Number.isFinite(enteredPaymentAmount) &&
    Math.round(enteredPaymentAmount * 100) >
      Math.round(maximumAllowedPayment * 100);

  const setField = <K extends keyof PaymentForm>(
    field: K,
    value: PaymentForm[K],
  ) => {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
    setFormError("");
  };

  const resetForm = () => {
    setForm(emptyForm);
    setFormError("");
    setEditingPayment(null);
    setShowForm(false);
  };

  // const openCreateForm = () => {
  //   setForm({
  //     ...emptyForm,
  //     payment_date: today(),
  //   });
  //   setEditingPayment(null);
  //   setFormError("");
  //   setShowForm(true);
  // };

  // const openEditForm = (payment: LoanPayment) => {
  //   const loan =
  //     loans.find((item) => Number(item.id) === Number(payment.loan_id)) ||
  //     payment.loan;

  //   let borrowerType: BorrowerType | "" = "";
  //   let borrowerNumber = "";

  //   if (loan?.member_number) {
  //     borrowerType = "member";
  //     borrowerNumber = loan.member_number;
  //   } else if (loan?.non_member_number) {
  //     borrowerType = "nonmember";
  //     borrowerNumber = loan.non_member_number;
  //   }

  //   setEditingPayment(payment);

  //   setForm({
  //     borrower_type: borrowerType,
  //     borrower_number: borrowerNumber,
  //     loan_id: String(payment.loan_id),
  //     amount: String(payment.amount),
  //     payment_date: payment.payment_date?.slice(0, 10) || today(),
  //     payment_method: payment.payment_method,
  //     description: payment.description || "",
  //   });

  //   setFormError("");
  //   setShowForm(true);
  // };

  const closeForm = () => {
    if (submitting) return;
    resetForm();
  };

  const handleBorrowerTypeChange = (value: BorrowerType | "") => {
    setForm((previous) => ({
      ...previous,
      borrower_type: value,
      borrower_number: "",
      loan_id: "",
      amount: "",
    }));
    setFormError("");
  };

  const handleBorrowerChange = (value: string) => {
    setForm((previous) => ({
      ...previous,
      borrower_number: value,
      loan_id: "",
      amount: "",
    }));
    setFormError("");
  };

  const handleLoanChange = (value: string) => {
    const loan = loans.find((item) => String(item.id) === value);

    const balance = loan
      ? getLoanBalance(loan, payments, form.payment_date)
      : 0;

    setForm((previous) => ({
      ...previous,
      loan_id: value,
      amount: loan && balance > 0.009 ? balance.toFixed(2) : "",
    }));

    setFormError("");
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");

    if (!form.borrower_type) {
      setFormError("Favor hili tipu membru .");
      return;
    }

    if (!form.borrower_number) {
      setFormError("Favor hili ema ne'ebe empresta.");
      return;
    }

    if (!form.loan_id) {
      setFormError("Favor hili emprestimu.");
      return;
    }

    const amount = Number(form.amount);

    if (!form.amount.trim() || !Number.isFinite(amount) || amount <= 0) {
      setFormError("Hatama montante pagamentu validu ne'ebe boot liu zero");
      return;
    }

    if (!form.payment_date) {
      setFormError("Favor hili data pagamentu.");
      return;
    }

    if (!selectedLoan) {
      setFormError(
        "Emprestimu ne'ebe ita hili la hetan. Favor koko hili fila-fali.",
      );
      return;
    }

    const remaining = selectedLoanProgress.balance;
    const maximumAllowed = maximumAllowedPayment;

    if (!editingPayment && remaining <= 0.009) {
      setFormError(
        "Emprestimu ida-ne'e selu hotu ona. Labele rejista pagamentu tan.",
      );
      return;
    }

    if (Math.round(amount * 100) > Math.round(maximumAllowed * 100)) {
      setFormError(
        `Montante pagamentu labele liu saldu restu husi ${formatCurrency(maximumAllowed)}.`,
      );
      return;
    }

    const payload = {
      loan_id: Number(form.loan_id),
      amount: roundMoney(amount),
      payment_date: form.payment_date,
      payment_method: form.payment_method,
      description: form.description.trim() || null,
    };

    setSubmitting(true);

    try {
      if (editingPayment) {
        await api.put(`/loanpayments/${editingPayment.id}`, payload);
        setNotice("Pagamentu atualiza ho susesu.");
      } else {
        await api.post("/loanpayments", payload);
        setNotice("Pagamentu rai ho susesu.");
      }

      resetForm();
      await refreshData();
    } catch (error) {
      setFormError(getErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  // const openDeleteConfirmation = (payment: LoanPayment) => {
  //   setSelectedPayment(payment);

  //   showMessage(
  //     "confirm",
  //     "Hamoos Dadus Pagamentu?",
  //     `Ita-boot hakarak duni atu hamoos dadus ne'e? Dadus ne'e sei hamoos permanente.`,
  //   );
  // };

  const handleDelete = async () => {
    if (!selectedPayment) return;

    setDeleting(true);

    try {
      await api.delete(`/loanpayments/${selectedPayment.id}`);

      closeMessageModal();
      setNotice("Pagamentu hamoos ho susesu.");
      await refreshData();
    } catch (error) {
      showMessage(
        "error",
        "Labele atu hamoos dadus ne'e",
        getErrorMessage(error),
      );
    } finally {
      setDeleting(false);
    }
  };

  const selectedBorrowerName = borrowerOptions.find(
    (item) => item.number === form.borrower_number,
  )?.name;

  const buttonClass =
    "rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60";

  const secondaryButtonClass =
    "rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60";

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
              <Banknote className="h-8 w-8 text-white" strokeWidth={2} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-3xl font-bold text-white sm:text-4xl">
                  Pagamentu Emprestimu
                </h1>
                <Sparkles className="h-6 w-6 animate-pulse text-yellow-300" />
              </div>
              <p className="mt-2 text-base text-blue-100">
                Jestaun kompletu pagamentu emprestimu C-HTM
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-blue-100">
                <span className="flex items-center gap-1.5">
                  <TrendingUp className="h-4 w-4" />
                  Transaksaun {paymentTotals.count}
                </span>
                <span className="flex items-center gap-1.5">
                  <DollarSign className="h-4 w-4" />
                  Total: {formatCurrency(paymentTotals.total)}
                </span>
              </div>
            </div>
          </div>

          {/* <button
            type="button"
            onClick={openCreateForm}
            className="group inline-flex items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-semibold text-blue-600 shadow-lg transition hover:scale-105 hover:bg-blue-50 hover:shadow-xl active:scale-100 cursor-pointer"
          >
            <Plus
              className="h-5 w-5 transition group-hover:rotate-90"
              strokeWidth={2}
            />
            Aumenta dadus
          </button> */}
        </div>
      </div>

      {notice && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice("")}
            className="font-semibold"
            aria-label="Dismiss notification"
          >
            ×
          </button>
        </div>
      )}

      {/* Summary cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 cursor-pointer">
        {[
          {
            title: "Transaksaun Pagamentu",
            value: String(paymentTotals.count),
            description: "",
            icon: "▤",
            accent: "bg-blue-500",
            iconBg: "bg-blue-50",
            iconColor: "text-blue-600",
            valueColor: "text-gray-900",
          },
          {
            title: "Total Pagamentu",
            value: formatCurrency(paymentTotals.total),
            description: "",
            icon: "$",
            accent: "bg-emerald-500",
            iconBg: "bg-emerald-50",
            iconColor: "text-emerald-600",
            valueColor: "text-emerald-700",
          },
          {
            title: "Pagamentu Kas",
            value: formatCurrency(paymentTotals.cash),
            description: "",
            icon: "↗",
            accent: "bg-violet-500",
            iconBg: "bg-violet-50",
            iconColor: "text-violet-600",
            valueColor: "text-violet-700",
          },
          {
            title: "Pagamentu husi Bank",
            value: formatCurrency(paymentTotals.bankTransfer),
            description: "",
            icon: "⇄",
            accent: "bg-amber-500",
            iconBg: "bg-amber-50",
            iconColor: "text-amber-600",
            valueColor: "text-amber-700",
          },
        ].map((item) => (
          <div
            key={item.title}
            className="group relative overflow-hidden rounded-2xl border border-gray-200 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md"
          >
            <div className={`absolute inset-x-0 top-0 h-1 ${item.accent}`} />

            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-gray-500">
                  {item.title}
                </p>
                <p
                  className={`mt-3 break-words text-xl font-bold tracking-tight sm:text-2xl ${item.valueColor}`}
                >
                  {item.value}
                </p>
              </div>

              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xl font-bold ${item.iconBg} ${item.iconColor}`}
                aria-hidden="true"
              >
                {item.icon}
              </div>
            </div>

            <div className="mt-4 border-t border-gray-100 pt-3">
              <p className="text-xs text-gray-500">{item.description}</p>
            </div>
          </div>
        ))}
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-lg backdrop-blur-xl">
        <div className="border-b border-slate-200 bg-gradient-to-r from-slate-50 to-white p-4 sm:p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">
                Lista pagamentu
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* <button
                type="button"
                onClick={() => {
                  window.location.href = "/administration/loanpayreport";
                }}
                className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-semibold text-blue-700 transition hover:border-blue-600 hover:bg-blue-600 hover:text-white"
              >
                <svg
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M8 3h7l4 4v14H5V3h3Z"
                  />
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M15 3v5h4M8 13h8M8 17h8"
                  />
                </svg>
                Relatoriu pagamentu
              </button> */}

              <button
                type="button"
                onClick={() => void refreshData()}
                disabled={loading}
                className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg transition hover:scale-105 hover:from-blue-700 hover:to-indigo-700 hover:shadow-xl active:scale-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
                  strokeWidth={2}
                />
                {loading ? "Refreshing..." : "Refresh"}
              </button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-4">
            <div>
              <label
                htmlFor="payment-search"
                className="mb-1.5 block text-sm font-medium text-gray-700"
              >
                Search
              </label>
              <div className="group relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400 transition group-focus-within:text-blue-500"
                  strokeWidth={2}
                />
                <input
                  id="payment-search"
                  type="search"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Buka naran, numeru..."
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100 cursor-pointer"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="payment-month-filter"
                className="mb-1.5 block text-sm font-medium text-gray-700"
              >
                Fulan pagamentu
              </label>
              <input
                id="payment-month-filter"
                type="month"
                value={monthFilter}
                onChange={(event) => {
                  if (event.target.value) {
                    setMonthFilter(event.target.value);
                    setCurrentPage(1);
                  }
                }}
                className="w-full cursor-pointer rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                aria-label="Filter payments by month"
              />
            </div>

            <div>
              <label
                htmlFor="payment-method-filter"
                className="mb-1.5 block text-sm font-medium text-gray-700"
              >
                Metodu Pagamentu
              </label>
              <select
                id="payment-method-filter"
                value={methodFilter}
                onChange={(event) => {
                  setMethodFilter(event.target.value);
                  setCurrentPage(1);
                }}
                className="w-full cursor-pointer rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100"
              >
                <option value="All">Metodu hotu-hotu</option>
                <option value="Cash">Kas</option>
                <option value="Bank Transfer">Transfer husi bank</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="payment-status-filter"
                className="mb-1.5 block text-sm font-medium text-gray-700"
              >
                Status pagamentu
              </label>
              <select
                id="payment-status-filter"
                value={statusFilter}
                onChange={(event) => {
                  setStatusFilter(event.target.value);
                  setCurrentPage(1);
                }}
                className="w-full cursor-pointer rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100"
              >
                <option value="All">Hotu-hotu</option>
                <option value="Outstanding">Seidauk selu</option>
                <option value="Fully Paid">Selu kompletu</option>
              </select>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-gray-200 border-t-blue-600" />
            <p className="mt-3 text-sm text-gray-500">
              Loading dadus pagamentu...
            </p>
          </div>
        ) : filteredPayments.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-gray-100 text-xl text-gray-500">
              $
            </div>
            <h3 className="mt-3 text-base font-semibold text-gray-900">
              Dadus pagamentu la iha.
            </h3>
            <p className="mt-1 text-sm text-gray-500">
              {search || methodFilter !== "All" || statusFilter !== "All"
                ? "Muda filtru no koko fila-fali."
                : monthlyPayments.length === 0
                  ? "La iha pagamentu ba fulan ne'e."
                  : "Aumenta pagamentu ida atu hahu. "}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1150px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr className="bg-slate-800 text-white">
                  <th className="px-5 py-3.5 font-semibold">Nu.</th>
                  <th className="px-5 py-3.5 font-semibold">Data Pagamentu</th>
                  <th className="px-5 py-3.5 font-semibold">Naran</th>
                  <th className="px-5 py-3.5 text-right font-semibold">
                    Montante Empresta
                    <p>(incl. funan)</p>
                  </th>
                  <th className="px-5 py-3.5 text-right font-semibold">
                    Montante Pagamentu
                  </th>
                  <th className="px-5 py-3.5 text-right font-semibold">
                    Pagamentu
                    <p> ne'ebe simu ona</p>
                  </th>
                  <th className="px-5 py-3.5 text-right font-semibold">
                    Montante tenki<p> selu </p>
                  </th>
                  <th className="px-5 py-3.5 font-semibold">
                    Metodu <p>pagamentu</p>
                  </th>
                  <th className="px-5 py-3.5 font-semibold">Status</th>
                  {/* <th className="px-5 py-3.5 text-right font-semibold">
                    Aksaun
                  </th> */}
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100">
                {paginatedPayments.map((payment, index) => {
                  const loan = getPaymentLoan(payment, loans);

                  // Calculate the progress at this transaction,
                  // not the loan's final progress.
                  const progress = loan
                    ? getPaymentProgress(payment, loan, payments)
                    : null;

                  const fullyPaid = progress?.fullyPaid ?? false;

                  return (
                    <tr
                      key={payment.id}
                      className="transition hover:bg-gray-50"
                    >
                      <td className="px-5 py-4">
                        <div className="font-semibold text-gray-900">
                          {(activePage - 1) * pageSize + index + 1}
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-gray-600">
                        {formatDate(payment.payment_date)}
                      </td>

                      <td className="px-5 py-4">
                        <div className="font-medium text-gray-900">
                          {loan
                            ? getBorrowerName(loan)
                            : "Mutuariu deskonesidu"}
                        </div>
                        <div className="mt-1 text-xs text-gray-500">
                          {loan ? getBorrowerNumber(loan) : "-"}
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-right font-medium text-gray-900">
                        {progress ? formatCurrency(progress.amountDue) : "-"}
                      </td>

                      {/* The amount received in this individual transaction */}
                      <td className="whitespace-nowrap px-5 py-4 text-right font-semibold text-blue-700">
                        {formatCurrency(payment.amount)}
                      </td>

                      {/* Cumulative amount paid up to this transaction */}
                      <td className="whitespace-nowrap px-5 py-4 text-right font-semibold text-green-700">
                        {progress ? formatCurrency(progress.paid) : "-"}
                      </td>

                      {/* Balance remaining after this transaction */}
                      <td className="whitespace-nowrap px-5 py-4 text-right font-semibold text-gray-900">
                        {progress ? formatCurrency(progress.balance) : "-"}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4">
                        <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-700">
                          {payment.payment_method}
                        </span>
                      </td>

                      <td className="whitespace-nowrap px-5 py-4">
                        {fullyPaid ? (
                          <span className="rounded-full bg-green-100 px-2.5 py-1 text-xs font-semibold text-green-700">
                            Fully Paid
                          </span>
                        ) : (
                          <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-700">
                            Outstanding
                          </span>
                        )}
                      </td>

                      {/* <td className="whitespace-nowrap px-5 py-4">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openEditForm(payment)}
                            aria-label={`Edit payment ${payment.id}`}
                            title="Hadia dadus"
                            className="cursor-pointer px-3 py-2 text-xs font-semibold text-gray-700 transition hover:bg-gray-100"
                          >
                            <svg
                              className="h-7 w-5"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.8"
                              viewBox="0 0 24 24"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="m16.86 4.49 2.65 2.65M4 20l4.5-1 11-11a2.12 2.12 0 0 0-3-3l-11 11L4 20Z"
                              />
                            </svg>
                          </button>

                          <button
                            type="button"
                            onClick={() => openDeleteConfirmation(payment)}
                            aria-label={`Delete payment ${payment.id}`}
                            title="Hamoos dadus"
                            className="cursor-pointer px-3 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-50"
                          >
                            <svg
                              className="h-7 w-5"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.8"
                              viewBox="0 0 24 24"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M3 6h18m-2 0-1 14H6L5 6m3 0V4h8v2m-7 4v6m4-6v6"
                              />
                            </svg>
                          </button>
                        </div>
                      </td> */}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!loading && filteredPayments.length > 0 && (
          <div className="flex flex-col gap-3 border-t border-gray-200 bg-gray-50 px-5 py-3 text-xs text-gray-500 lg:flex-row lg:items-center lg:justify-between">
            <p>
              Showing{" "}
              <strong className="text-gray-800">
                {filteredPayments.length}
              </strong>{" "}
              of{" "}
              <strong className="text-gray-800">
                {monthlyPayments.length}
              </strong>{" "}
              payment records
            </p>

            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between lg:justify-end">
              <div className="flex flex-wrap items-center gap-3">
                <label
                  htmlFor="payment-page-size"
                  className="font-medium text-gray-600"
                >
                  Rows per page
                </label>
                <select
                  id="payment-page-size"
                  value={pageSize}
                  onChange={(event) => {
                    setPageSize(Number(event.target.value));
                    setCurrentPage(1);
                  }}
                  className="rounded-lg border border-gray-300 cursor-pointer bg-white px-2.5 py-2 font-medium text-gray-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                >
                  <option value={10}>10</option>
                  <option value={15}>15</option>
                </select>
                <span>
                  Showing{" "}
                  <strong className="text-gray-800">
                    {startItem}–{endItem}
                  </strong>{" "}
                  of{" "}
                  <strong className="text-gray-800">
                    {filteredPayments.length}
                  </strong>
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 sm:justify-end">
                <button
                  type="button"
                  onClick={() => setCurrentPage(Math.max(1, activePage - 1))}
                  disabled={activePage === 1}
                  className="inline-flex items-center cursor-pointer gap-1.5 rounded-xl border border-gray-300 bg-white px-3 py-2 font-semibold text-gray-700 shadow-sm transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" strokeWidth={2} />
                  Previous
                </button>
                <span className="whitespace-nowrap rounded-lg bg-white px-3 py-2 font-medium text-gray-600">
                  Page <strong className="text-gray-900">{activePage}</strong>{" "}
                  of <strong className="text-gray-900">{totalPages}</strong>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setCurrentPage(Math.min(totalPages, activePage + 1))
                  }
                  disabled={activePage >= totalPages}
                  className="inline-flex items-center cursor-pointer gap-1.5 rounded-xl border border-gray-300 bg-white px-3 py-2 font-semibold text-gray-700 shadow-sm transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="h-4 w-4" strokeWidth={2} />
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Add / Edit Payment Modal */}
      {showForm && (
        <div className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-gray-950/50 p-3 sm:p-6">
          <div className="my-auto w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-gray-200 px-5 py-4 sm:px-6">
              <div>
                <h2 className="text-xl font-bold text-gray-900">
                  {editingPayment ? "Hadia dadus" : "Aumenta dadus pagamentu"}
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                  {editingPayment
                    ? "Hadia dadus pagamentu iha kraik."
                    : "Hili ema ne'ebe foti emprestimu i depois hatama dadus pagamentu."}
                </p>
              </div>

              <button
                type="button"
                onClick={closeForm}
                disabled={submitting}
                aria-label="Close form"
                className="rounded-lg p-2 text-xl leading-none text-gray-400 transition hover:bg-gray-100 hover:text-gray-700 disabled:opacity-50"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="max-h-[70vh] space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
                {formError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                  >
                    <p className="font-semibold">Favor verifika tuirmai ne'e</p>
                    <p className="mt-1">{formError}</p>
                  </div>
                )}

                {/* Borrower Type */}
                <div>
                  <label className="mb-2 block text-sm font-semibold text-gray-800">
                    1. Hili Membru/Non-membru{" "}
                    <span className="text-red-500">*</span>
                  </label>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => handleBorrowerTypeChange("member")}
                      disabled={Boolean(editingPayment)}
                      aria-pressed={form.borrower_type === "member"}
                      className={`cursor-pointer rounded-xl border-2 p-4 text-left transition ${
                        form.borrower_type === "member"
                          ? "border-blue-600 bg-blue-50 ring-2 ring-blue-100"
                          : "border-gray-200 bg-white hover:border-blue-300 hover:bg-gray-50"
                      } disabled:cursor-not-allowed disabled:opacity-60`}
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${
                            form.borrower_type === "member"
                              ? "bg-blue-600 text-white"
                              : "bg-gray-100 text-gray-600"
                          }`}
                        >
                          <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            className="h-6 w-6"
                          >
                            <circle cx="12" cy="8" r="4" />
                            <path d="M4 21a8 8 0 0 1 16 0" />
                          </svg>
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-gray-900">Membru</p>
                          <p className="mt-1 text-xs leading-5 text-gray-500">
                            Hili membru ne’ebé rejista ona hanesan ema ne’ebé
                            foti empréstimu.
                          </p>
                        </div>

                        {form.borrower_type === "member" && (
                          <span className="text-blue-600">✓</span>
                        )}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleBorrowerTypeChange("nonmember")}
                      disabled={Boolean(editingPayment)}
                      aria-pressed={form.borrower_type === "nonmember"}
                      className={`cursor-pointer rounded-xl border-2 p-4 text-left transition ${
                        form.borrower_type === "nonmember"
                          ? "border-blue-600 bg-blue-50 ring-2 ring-blue-100"
                          : "border-gray-200 bg-white hover:border-blue-300 hover:bg-gray-50"
                      } disabled:cursor-not-allowed disabled:opacity-60`}
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${
                            form.borrower_type === "nonmember"
                              ? "bg-blue-600 text-white"
                              : "bg-gray-100 text-gray-600"
                          }`}
                        >
                          <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            className="h-6 w-6"
                          >
                            <circle cx="9" cy="8" r="3.5" />
                            <path d="M2 20a7 7 0 0 1 14 0" />
                            <path d="M16 5.5a3.5 3.5 0 0 1 0 6.8M18 14a6 6 0 0 1 4 5.7" />
                          </svg>
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-gray-900">
                            Non-Membru
                          </p>
                          <p className="mt-1 text-xs leading-5 text-gray-500">
                            Hili non-membru ne’ebé rejista ona hanesan ema
                            ne’ebé foti empréstimu.
                          </p>
                        </div>

                        {form.borrower_type === "nonmember" && (
                          <span className="text-blue-600">✓</span>
                        )}
                      </div>
                    </button>
                  </div>
                </div>

                {/* Borrower selection */}
                <div>
                  <label
                    htmlFor="borrower"
                    className="mb-1.5 block text-sm font-semibold text-gray-800"
                  >
                    2. Hili membru/non-membru ne'ebe empresta{" "}
                    <span className="text-red-500">*</span>
                  </label>

                  <select
                    id="borrower"
                    value={form.borrower_number}
                    onChange={(event) =>
                      handleBorrowerChange(event.target.value)
                    }
                    disabled={
                      !form.borrower_type ||
                      loadingBorrowers ||
                      Boolean(editingPayment)
                    }
                    required
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-100"
                  >
                    <option value="">
                      {loadingBorrowers
                        ? "Loading informasaun kona-ba ema ne'ebe empresta..."
                        : !form.borrower_type
                          ? "Hili uluk tipu ema ne'ebe foti empresta"
                          : borrowerOptions.length === 0
                            ? "La iha ema ne'ebe seidauk selu emprestimu. Hotu-hotu selu ona!"
                            : "Hili ema ne'ebe foti empresta"}
                    </option>

                    {borrowerOptions.map((borrower) => (
                      <option key={borrower.number} value={borrower.number}>
                        {borrower.name} ({borrower.number})
                      </option>
                    ))}
                  </select>

                  {form.borrower_type && !loadingBorrowers && (
                    <p className="mt-1.5 text-xs text-gray-500">
                      {borrowerOptions.length}{" "}
                      {form.borrower_type === "member"
                        ? "members"
                        : "non-members"}{" "}
                      Ne'ebe emprestimu seidauk selu kompletu.
                    </p>
                  )}
                </div>

                {/* Loan selection */}
                <div>
                  <label
                    htmlFor="loan"
                    className="mb-1.5 block text-sm font-semibold text-gray-800"
                  >
                    3. Hili montante empresta{" "}
                    <span className="text-red-500">*</span>
                  </label>

                  <select
                    id="loan"
                    value={form.loan_id}
                    onChange={(event) => handleLoanChange(event.target.value)}
                    disabled={
                      !form.borrower_type ||
                      !form.borrower_number ||
                      Boolean(editingPayment)
                    }
                    required
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-100"
                  >
                    <option value="">
                      {!form.borrower_number
                        ? "Hili uluk ema ne'ebe empresta"
                        : availableLoans.length === 0
                          ? "Laiha emprestimu"
                          : "Hili emprestimu"}
                    </option>

                    {availableLoans.map((loan) => {
                      const progress = getLoanAccrual(
                        loan,
                        payments,
                        form.payment_date,
                      );
                      const total = progress.totalDue;
                      const remaining = progress.balance;
                      const fullyPaid = progress.balance <= 0.009;

                      return (
                        <option key={loan.id} value={loan.id}>
                          {`Total empresta ${formatCurrency(total)} · ${
                            fullyPaid
                              ? "Selu kompletu ona"
                              : `Seidauk selu ${formatCurrency(remaining)}`
                          }`}
                        </option>
                      );
                    })}
                  </select>

                  {form.borrower_number && availableLoans.length === 0 && (
                    <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-800">
                      La hetan empréstimu ba ema ne’e. Favór ida, hili ema seluk
                      ka verifica rejistu empréstimu sira.
                    </div>
                  )}

                  {selectedLoan && (
                    <div className="mt-3 rounded-xl border border-gray-200 bg-gray-50 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-gray-900">
                            Emprestimu ID #{selectedLoan.id}
                          </p>
                          <p className="mt-1 text-xs text-gray-500">
                            Ema ne'ebe empresta:{" "}
                            {selectedBorrowerName ||
                              getBorrowerName(selectedLoan)}
                          </p>
                        </div>

                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                            selectedLoanProgress.fullyPaid
                              ? "bg-green-100 text-green-700"
                              : "bg-amber-100 text-amber-700"
                          }`}
                        >
                          {selectedLoanProgress.fullyPaid
                            ? "Fully Paid"
                            : "Outstanding"}
                        </span>
                      </div>

                      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <ProgressItem
                          label="Total Empresta"
                          value={formatCurrency(selectedLoanProgress.total)}
                        />
                        <ProgressItem
                          label="Total Selu ona"
                          value={formatCurrency(selectedLoanProgress.paid)}
                          green
                        />
                        <ProgressItem
                          label="Total seidauk selu"
                          value={formatCurrency(selectedLoanProgress.balance)}
                          highlight={!selectedLoanProgress.fullyPaid}
                        />
                      </div>

                      {selectedLoanProgress.fullyPaid && (
                        <p className="mt-3 rounded-lg bg-green-50 px-3 py-2 text-xs font-medium text-green-800">
                          Empréstimu ida-ne’e selu hotu ona. Empréstimu ne’e sei
                          kontinua hatudu atu bele haree fali, maibé labele
                          rejista pagamentu tan.
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Payment amount and date */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="payment-amount"
                      className="mb-1.5 block text-sm font-semibold text-gray-800"
                    >
                      Montante Pagamentu (USD){" "}
                      <span className="text-red-500">*</span>
                    </label>

                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-500">
                        $
                      </span>
                      <input
                        id="payment-amount"
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={form.amount}
                        onChange={(event) =>
                          setField("amount", event.target.value)
                        }
                        disabled={
                          !selectedLoan ||
                          (selectedLoanProgress.fullyPaid && !editingPayment) ||
                          submitting
                        }
                        required
                        placeholder="0.00"
                        className="w-full rounded-lg border border-gray-300 py-3 pl-7 pr-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-100"
                      />
                    </div>

                    {selectedLoan &&
                      (!selectedLoanProgress.fullyPaid || editingPayment) && (
                        <p className="mt-1.5 text-xs text-gray-500">
                          Pagamentu Maximu:{" "}
                          {formatCurrency(maximumAllowedPayment)}
                        </p>
                      )}

                    {paymentExceedsBalance && (
                      <p
                        role="alert"
                        className="mt-1.5 text-sm font-medium text-red-600"
                      >
                        Montante pagamentu labele liu saldo restante ne’ebé mak
                        seidauk selu. {formatCurrency(maximumAllowedPayment)}.
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="payment-date"
                      className="mb-1.5 block text-sm font-semibold text-gray-800"
                    >
                      Data Pagamentu <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="payment-date"
                      type="date"
                      value={form.payment_date}
                      onChange={(event) =>
                        setField("payment_date", event.target.value)
                      }
                      required
                      className="w-full rounded-lg border border-gray-300 px-3 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="payment-method"
                    className="mb-1.5 block text-sm font-semibold text-gray-800"
                  >
                    Metodu Pagamentu<span className="text-red-500">*</span>
                  </label>
                  <select
                    id="payment-method"
                    value={form.payment_method}
                    onChange={(event) =>
                      setField(
                        "payment_method",
                        event.target.value as PaymentMethod,
                      )
                    }
                    required
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  >
                    <option value="Cash">Kas</option>
                    <option value="Bank Transfer">Transfer husi Bank</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="payment-description"
                    className="mb-1.5 block text-sm font-semibold text-gray-800"
                  >
                    Deskrisaun{" "}
                    <span className="font-normal text-gray-400">
                      (Opsional)
                    </span>
                  </label>
                  <textarea
                    id="payment-description"
                    rows={3}
                    value={form.description}
                    onChange={(event) =>
                      setField("description", event.target.value)
                    }
                    placeholder="Anota kona-ba pagamentu..."
                    className="w-full resize-y rounded-lg border border-gray-300 px-3 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  />
                </div>
              </div>

              <div className="flex flex-col-reverse gap-3 border-t border-gray-200 bg-gray-50 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
                <button
                  type="button"
                  onClick={closeForm}
                  disabled={submitting}
                  className={`${secondaryButtonClass} cursor-pointer`}
                >
                  Kansela
                </button>

                <button
                  type="submit"
                  disabled={
                    submitting ||
                    paymentExceedsBalance ||
                    (!editingPayment &&
                      Boolean(selectedLoan && selectedLoanProgress.fullyPaid))
                  }
                  className={`${buttonClass} cursor-pointer`}
                >
                  {submitting
                    ? "Rai dadus..."
                    : editingPayment
                      ? "Atualiza dadus"
                      : "Rai dadus"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation and message modal */}
      {modalType && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div
              className={`flex h-12 w-12 items-center justify-center rounded-full text-xl font-bold ${
                modalType === "error"
                  ? "bg-red-100 text-red-600"
                  : modalType === "warning" || modalType === "confirm"
                    ? "bg-amber-100 text-amber-600"
                    : "bg-green-100 text-green-600"
              }`}
            >
              {modalType === "error"
                ? "!"
                : modalType === "confirm"
                  ? "?"
                  : modalType === "warning"
                    ? "!"
                    : "✓"}
            </div>

            <h3 className="mt-4 text-lg font-bold text-gray-900">
              {modalTitle}
            </h3>
            <p className="mt-2 whitespace-pre-line text-sm leading-6 text-gray-600">
              {modalMessage}
            </p>

            <div className="mt-6 flex justify-end gap-3">
              {modalType === "confirm" ? (
                <>
                  <button
                    type="button"
                    onClick={closeMessageModal}
                    disabled={deleting}
                    className={`${secondaryButtonClass} cursor-pointer`}
                  >
                    Kansela
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete()}
                    disabled={deleting}
                    className="cursor-pointer rounded-lg bg-red-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-60"
                  >
                    {deleting ? "Hamoos..." : "Hamoos dadus"}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={closeMessageModal}
                  className={buttonClass}
                >
                  Taka
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface ProgressItemProps {
  label: string;
  value: string;
  green?: boolean;
  highlight?: boolean;
}

function ProgressItem({
  label,
  value,
  green = false,
  highlight = false,
}: ProgressItemProps) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-3">
      <p className="text-xs font-medium text-gray-500">{label}</p>
      <p
        className={`mt-1 break-words text-sm font-bold ${
          green
            ? "text-green-700"
            : highlight
              ? "text-amber-700"
              : "text-gray-900"
        }`}
      >
        {value}
      </p>
    </div>
  );
}
