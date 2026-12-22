import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  Search,
  RefreshCw,
  Download,
  Printer,
  ReceiptText,
  Wallet,
  CreditCard,
  Landmark,
  CalendarDays,
} from "lucide-react";
import api from "../../../services/api";
import { calculateLoanAccrual } from "../../../services/loanAccrual";
import type { CellObject } from "xlsx-js-style";

type PaymentMethod = "Cash" | "Bank Transfer";
type BorrowerType = "Member" | "Non-Member";
type PaymentStatus = "Fully Paid" | "Outstanding" | "Unavailable";

interface Borrower {
  id: number;
  full_name: string;
  member_number?: string | null;
  non_member_number?: string | null;
}

interface Loan {
  id: number;
  member_number?: string | null;
  non_member_number?: string | null;
  loan_date: string;
  loan_amount: number | string;
  interest_rate?: number | string | null;
  interest_percentage?: number | string | null;
  interest?: number | string | null;
  interest_amount?: number | string | null;
  total_amount?: number | string | null;
  total_loan_amount?: number | string | null;
  member?: Borrower | null;
  nonmember?: Borrower | null;
  payments?: LoanPayment[];
}

interface LoanPayment {
  id: number;
  loan_id: number;
  amount: number | string;
  payment_date: string;
  payment_method?: PaymentMethod;
  method?: PaymentMethod;
  description?: string | null;
  loan?: Loan | null;
}

interface PaymentReportRow {
  payment: LoanPayment;
  loan: Loan | null;
  borrowerName: string;
  borrowerNumber: string;
  borrowerType: BorrowerType;
  loanTotal: number;
  amountDue: number;
  cumulativePaid: number;
  balanceAfterPayment: number;
  currentBalance: number;
  statusAfterPayment: PaymentStatus;
}

interface ApiError {
  message?: string;
  response?: {
    data?: {
      message?: string;
    };
  };
}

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
  const number = Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
};

const roundMoney = (value: number) =>
  Math.round((value + Number.EPSILON) * 100) / 100;

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);

const formatDate = (value?: string | null) => {
  if (!value) return "-";

  const date = new Date(`${value.slice(0, 10)}T00:00:00`);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const getPaymentMethod = (payment: LoanPayment): PaymentMethod | "-" =>
  payment.payment_method || payment.method || "-";

const getBorrowerName = (loan: Loan | null): string => {
  if (!loan) return "Borrower unavailable";

  return (
    loan.member?.full_name ||
    loan.nonmember?.full_name ||
    (loan.member_number
      ? `Member ${loan.member_number}`
      : loan.non_member_number
        ? `Non-Member ${loan.non_member_number}`
        : "Mutuariu deskonesidu")
  );
};

const getBorrowerNumber = (loan: Loan | null): string => {
  return loan?.member_number || loan?.non_member_number || "-";
};

/**
 * Return the full loan amount, including interest, for reports and exports.
 * Prefer the total already stored by the backend. If it is not available,
 * calculate principal plus the recorded interest amount.
 */
const getLoanTotal = (loan: Loan | null): number => {
  if (!loan) return 0;

  const savedTotal = loan.total_loan_amount ?? loan.total_amount;
  if (savedTotal !== null && savedTotal !== undefined) {
    return roundMoney(toNumber(savedTotal));
  }

  const interestAmount =
    loan.interest_amount !== null && loan.interest_amount !== undefined
      ? toNumber(loan.interest_amount)
      : toNumber(loan.interest);

  return roundMoney(toNumber(loan.loan_amount) + interestAmount);
};

const getBorrowerType = (loan: Loan | null): BorrowerType => {
  return loan?.member_number ? "Member" : "Non-Member";
};

const getPaymentLoan = (
  payment: LoanPayment,
  loans: Loan[],
): Loan | null => {
  const listedLoan = loans.find(
    (loan) => Number(loan.id) === Number(payment.loan_id),
  );
  const relatedLoan = payment.loan;

  if (!listedLoan) return relatedLoan || null;
  if (!relatedLoan) return listedLoan;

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

const getPaymentProgress = (
  payment: LoanPayment,
  loan: Loan,
  payments: LoanPayment[],
) => {
  const loanPayments = getLoanPayments(loan, payments);
  const asOfDate = payment.payment_date.slice(0, 10);
  const progress = calculateLoanAccrual(
    loan,
    asOfDate,
    loanPayments,
    undefined,
    payment.id,
  );
  const beforePayment = calculateLoanAccrual(
    loan,
    asOfDate,
    loanPayments,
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

const getErrorMessage = (error: unknown) => {
  const err = error as ApiError;

  return (
    err.response?.data?.message ||
    err.message ||
    "Labele atu karrega relatoriu emprestimu."
  );
};

const getExportErrorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Labele kria ficheiru export.";

const currentYear = String(new Date().getFullYear());

const monthOptions = [
  { value: "01", label: "Janeiru" },
  { value: "02", label: "Fevereiru" },
  { value: "03", label: "Marsu" },
  { value: "04", label: "Abril" },
  { value: "05", label: "Maiu" },
  { value: "06", label: "Junu" },
  { value: "07", label: "Jullu" },
  { value: "08", label: "Agostu" },
  { value: "09", label: "Setembru" },
  { value: "10", label: "Outubru" },
  { value: "11", label: "Novembru" },
  { value: "12", label: "Dezembru" },
];

const htmlEscapes: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (character) => htmlEscapes[character] ?? character);

const buildPaymentWorksheet = (
  XLSX: typeof import("xlsx-js-style"),
  rows: PaymentReportRow[],
  metadata: {
    periodLabel: string;
    generatedDate: string;
    reportAsOfDate: string;
    filterLabel: string;
  },
) => {
  const headers = [
    "Payment ID",
    "Data Pagamentu",
    "Mutuariu",
    "Tipu Mutuariu",
    "Numeru Mutuariu",
    "ID Emprestimu",
    "Total Emprestimu",
    "Montante Pagamentu",
    "Total Pagamentu",
    "Balansu Depois Pagamentu",
    "Current Balance",
    "Metodu Pagamentu",
    "Status",
    "Deskrisaun",
  ];
  const totals = rows.reduce(
    (result, row) => {
      const amount = toNumber(row.payment.amount);
      result.collected += amount;
      if (getPaymentMethod(row.payment) === "Cash") result.cash += amount;
      if (getPaymentMethod(row.payment) === "Bank Transfer") {
        result.bankTransfer += amount;
      }
      result.loanIds.add(Number(row.payment.loan_id));
      return result;
    },
    {
      collected: 0,
      cash: 0,
      bankTransfer: 0,
      loanIds: new Set<number>(),
    },
  );
  const dataStartRow = 7;
  const bodyRows = rows.map((row) => [
    row.payment.id,
    (row.payment.payment_date || "").slice(0, 10),
    row.borrowerName,
    row.borrowerType,
    row.borrowerNumber,
    row.payment.loan_id,
    row.loan ? row.loanTotal : "",
    toNumber(row.payment.amount),
    row.cumulativePaid,
    row.loan ? row.balanceAfterPayment : "",
    row.loan ? row.currentBalance : "",
    getPaymentMethod(row.payment),
    row.loan ? row.statusAfterPayment : "Unavailable",
    row.payment.description || "-",
  ]);
  const totalRow = dataStartRow + bodyRows.length;
  const worksheet = XLSX.utils.aoa_to_sheet([
    ["C-HTM RELATORIU PAGAMENTU EMPRESTIMU"],
    [`Periodu Relatoriu: ${metadata.periodLabel}`],
    [
      `As of: ${metadata.reportAsOfDate} | Data: ${metadata.generatedDate} | ${metadata.filterLabel}`,
    ],
    [],
    [
      "Transactions",
      rows.length,
      "Selu uza Cash",
      totals.cash,
      "Selu husi Bank",
      totals.bankTransfer,
      "Total Collected",
      totals.collected,
      "Loans",
      totals.loanIds.size,
      "Data Relatoriu",
      metadata.reportAsOfDate,
      "",
      "",
    ],
    [],
    headers,
    ...bodyRows,
    ["TOTAL PAGAMENTU", "", "", "", "", "", "", totals.collected],
  ]);
  const styleRow = (rowIndex: number, style: CellObject["s"]) => {
    for (let columnIndex = 0; columnIndex < headers.length; columnIndex += 1) {
      const address = XLSX.utils.encode_cell({
        r: rowIndex,
        c: columnIndex,
      });
      const cell = worksheet[address] ?? { t: "s", v: "" };
      cell.s = style;
      worksheet[address] = cell;
    }
  };
  const titleStyle: CellObject["s"] = {
    font: {
      name: "Aptos Display",
      sz: 18,
      bold: true,
      color: { rgb: "FFFFFF" },
    },
    fill: { patternType: "solid", fgColor: { rgb: "17365D" } },
    alignment: { vertical: "center", horizontal: "left" },
  };
  const metadataStyle: CellObject["s"] = {
    font: { name: "Aptos", sz: 10, color: { rgb: "334155" } },
    fill: { patternType: "solid", fgColor: { rgb: "EAF2F8" } },
    alignment: { vertical: "center", horizontal: "left" },
  };
  const headerStyle: CellObject["s"] = {
    font: { name: "Aptos", sz: 10, bold: true, color: { rgb: "FFFFFF" } },
    fill: { patternType: "solid", fgColor: { rgb: "1F4E78" } },
    alignment: { vertical: "center", horizontal: "center", wrapText: true },
    border: { bottom: { style: "medium", color: { rgb: "17365D" } } },
  };
  const summaryLabelStyle: CellObject["s"] = {
    font: { name: "Aptos", sz: 10, bold: true, color: { rgb: "FFFFFF" } },
    fill: { patternType: "solid", fgColor: { rgb: "4472C4" } },
    alignment: { vertical: "center", horizontal: "center" },
  };
  const summaryValueStyle: CellObject["s"] = {
    font: { name: "Aptos", sz: 10, bold: true, color: { rgb: "17365D" } },
    fill: { patternType: "solid", fgColor: { rgb: "D9EAF7" } },
    alignment: { vertical: "center", horizontal: "right" },
  };
  const currencyFormat = '"$"#,##0.00;[Red]("$"#,##0.00);-';

  worksheet["!merges"] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: headers.length - 1 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: headers.length - 1 } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: headers.length - 1 } },
    { s: { r: totalRow, c: 0 }, e: { r: totalRow, c: 6 } },
  ];
  styleRow(0, titleStyle);
  styleRow(1, metadataStyle);
  styleRow(2, metadataStyle);
  styleRow(4, metadataStyle);
  styleRow(6, headerStyle);

  for (const columnIndex of [0, 2, 4, 6, 8, 10]) {
    worksheet[XLSX.utils.encode_cell({ r: 4, c: columnIndex })].s =
      summaryLabelStyle;
  }
  for (const columnIndex of [1, 3, 5, 7, 9, 11]) {
    const cell = worksheet[XLSX.utils.encode_cell({ r: 4, c: columnIndex })];
    cell.s = summaryValueStyle;
    if ([3, 5, 7].includes(columnIndex)) cell.z = currencyFormat;
  }

  for (let index = 0; index < bodyRows.length; index += 1) {
    const rowIndex = dataStartRow + index;
    const row = rows[index];
    const bodyStyle: CellObject["s"] = {
      font: { name: "Aptos", sz: 10, color: { rgb: "1F2937" } },
      fill: {
        patternType: "solid",
        fgColor: { rgb: index % 2 === 0 ? "FFFFFF" : "F2F7FC" },
      },
      alignment: { vertical: "center" },
      border: { bottom: { style: "thin", color: { rgb: "D9E2F3" } } },
    };

    styleRow(rowIndex, bodyStyle);
    for (const columnIndex of [6, 7, 8, 9, 10]) {
      const cell =
        worksheet[XLSX.utils.encode_cell({ r: rowIndex, c: columnIndex })];
      cell.z = currencyFormat;
      cell.s = {
        ...bodyStyle,
        alignment: { vertical: "center", horizontal: "right" },
      };
    }
    worksheet[XLSX.utils.encode_cell({ r: rowIndex, c: 7 })].s = {
      ...bodyStyle,
      font: { name: "Aptos", sz: 10, bold: true, color: { rgb: "16803C" } },
      alignment: { vertical: "center", horizontal: "right" },
    };
    worksheet[XLSX.utils.encode_cell({ r: rowIndex, c: 9 })].s = {
      ...bodyStyle,
      font: {
        name: "Aptos",
        sz: 10,
        color: row.loan ? { rgb: "B45309" } : { rgb: "64748B" },
      },
      alignment: { vertical: "center", horizontal: "right" },
    };
  }

  styleRow(totalRow, titleStyle);
  const totalCell = worksheet[XLSX.utils.encode_cell({ r: totalRow, c: 7 })];
  totalCell.s = {
    ...titleStyle,
    alignment: { vertical: "center", horizontal: "right" },
  };
  totalCell.z = currencyFormat;
  worksheet["!cols"] = [
    { wch: 13 },
    { wch: 16 },
    { wch: 28 },
    { wch: 16 },
    { wch: 22 },
    { wch: 12 },
    { wch: 17 },
    { wch: 18 },
    { wch: 18 },
    { wch: 22 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 40 },
  ];
  worksheet["!rows"] = [
    { hpt: 32 },
    { hpt: 22 },
    { hpt: 22 },
    { hpt: 8 },
    { hpt: 25 },
    { hpt: 8 },
    { hpt: 28 },
    ...bodyRows.map(() => ({ hpt: 21 })),
    { hpt: 25 },
  ];
  worksheet["!autofilter"] = {
    ref: XLSX.utils.encode_range({
      s: { r: 6, c: 0 },
      e: { r: dataStartRow + bodyRows.length - 1, c: headers.length - 1 },
    }),
  };
  worksheet["!margins"] = {
    left: 0.25,
    right: 0.25,
    top: 0.5,
    bottom: 0.5,
    header: 0.2,
    footer: 0.2,
  };

  return worksheet;
};

export default function LoanPayReport() {
  const [payments, setPayments] = useState<LoanPayment[]>([]);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [loanWarning, setLoanWarning] = useState("");
  const [exportErrorMessage, setExportErrorMessage] = useState("");

  const [search, setSearch] = useState("");
  const [selectedMonth, setSelectedMonth] = useState("All");
  const [selectedYear, setSelectedYear] = useState("All");
  const [methodFilter, setMethodFilter] = useState("All");
  const [borrowerFilter, setBorrowerFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");
    setLoanWarning("");

    try {
      // Payment records are the primary data for this report.
      // Loans are only supplementary borrower/loan information.
      const [paymentResult, loanResult] = await Promise.allSettled([
        api.get("/loanpayments"),
        api.get("/loans"),
      ]);

      if (paymentResult.status === "rejected") {
        throw paymentResult.reason;
      }

      const paymentData = getResponseData<LoanPayment[]>(paymentResult.value);

      setPayments(Array.isArray(paymentData) ? paymentData : []);

      if (loanResult.status === "fulfilled") {
        const loanData = getResponseData<Loan[]>(loanResult.value);
        setLoans(Array.isArray(loanData) ? loanData : []);
      } else {
        // Payment records remain visible if supplementary loan data fails.
        setLoans([]);
        setLoanWarning(
          "Detallu emprestimu nian labele karrega. Naran emprestimu balu ka total emprestimu nian bele la disponivel.",
        );
      }
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
      setPayments([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchReport();
  }, [fetchReport]);

  const loanById = useMemo(() => {
    const result = new Map<number, Loan>();

    loans.forEach((loan) => {
      result.set(Number(loan.id), loan);
    });

    return result;
  }, [loans]);

  /**
   * Resolve each payment to its loan.
   * Calculate cumulative paid in payment-date order so the report
   * shows the balance after each individual payment.
   */
  const allPaymentRows = useMemo(() => {
    const currentDate = new Date().toISOString().slice(0, 10);
    const orderedPayments = [...payments].sort((a, b) => {
      const dateCompare = (a.payment_date || "").localeCompare(
        b.payment_date || "",
      );

      if (dateCompare !== 0) return dateCompare;

      return Number(a.id) - Number(b.id);
    });

    const rows: PaymentReportRow[] = [];

    for (const payment of orderedPayments) {
      const loan = getPaymentLoan(payment, [...loanById.values()]);
      const progress = loan
        ? getPaymentProgress(payment, loan, payments)
        : null;

      rows.push({
        payment,
        loan,
        borrowerName: getBorrowerName(loan),
        borrowerNumber: getBorrowerNumber(loan),
        borrowerType: getBorrowerType(loan),
        loanTotal: getLoanTotal(loan),
        amountDue: progress?.amountDue ?? 0,
        cumulativePaid: progress?.paid ?? 0,
        balanceAfterPayment: progress?.balance ?? 0,
        currentBalance: 0,
        statusAfterPayment: !progress
          ? "Unavailable"
          : progress.fullyPaid
            ? "Fully Paid"
            : "Outstanding",
      });
    }

    const currentBalanceByLoan = new Map<number, number>();

    rows.forEach(({ loan }) => {
      if (!loan || currentBalanceByLoan.has(Number(loan.id))) return;

      currentBalanceByLoan.set(
        Number(loan.id),
        calculateLoanAccrual(
          loan,
          currentDate,
          getLoanPayments(loan, payments),
        ).balance,
      );
    });

    return rows
      .map((row) => ({
        ...row,
        currentBalance:
          currentBalanceByLoan.get(Number(row.payment.loan_id)) ?? 0,
      }))
      .reverse();
  }, [payments, loanById]);

  const availableYears = useMemo(() => {
    const years = new Set(
      payments
        .map((payment) => payment.payment_date?.slice(0, 4))
        .filter((year): year is string => Boolean(year)),
    );

    years.add(currentYear);

    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [payments]);

  const filteredRows = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return allPaymentRows.filter((row) => {
      const payment = row.payment;
      const paymentDate = payment.payment_date || "";
      const paymentMonth = paymentDate.slice(5, 7);
      const paymentYear = paymentDate.slice(0, 4);
      const method = getPaymentMethod(payment);

      const matchesSearch =
        !keyword ||
        row.borrowerName.toLowerCase().includes(keyword) ||
        row.borrowerNumber.toLowerCase().includes(keyword) ||
        String(payment.id).includes(keyword) ||
        String(payment.loan_id).includes(keyword) ||
        String(payment.amount).includes(keyword) ||
        (payment.description || "").toLowerCase().includes(keyword);

      const matchesMonth =
        selectedMonth === "All" || paymentMonth === selectedMonth;

      const matchesYear =
        selectedYear === "All" || paymentYear === selectedYear;

      const matchesMethod = methodFilter === "All" || method === methodFilter;

      const matchesBorrower =
        borrowerFilter === "All" || row.borrowerType === borrowerFilter;

      const matchesStatus =
        statusFilter === "All" || row.statusAfterPayment === statusFilter;

      return (
        matchesSearch &&
        matchesMonth &&
        matchesYear &&
        matchesMethod &&
        matchesBorrower &&
        matchesStatus
      );
    });
  }, [
    allPaymentRows,
    search,
    selectedMonth,
    selectedYear,
    methodFilter,
    borrowerFilter,
    statusFilter,
  ]);

  const reportRows = useMemo(
    () =>
      [...filteredRows].sort((a, b) => {
        const dateCompare = (a.payment.payment_date || "").localeCompare(
          b.payment.payment_date || "",
        );
        return dateCompare || Number(a.payment.id) - Number(b.payment.id);
      }),
    [filteredRows],
  );
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const activePage = Math.min(currentPage, totalPages);
  const paginatedRows = useMemo(() => {
    const startIndex = (activePage - 1) * pageSize;
    return filteredRows.slice(startIndex, startIndex + pageSize);
  }, [filteredRows, activePage, pageSize]);
  const startItem =
    filteredRows.length === 0 ? 0 : (activePage - 1) * pageSize + 1;
  const endItem = Math.min(activePage * pageSize, filteredRows.length);

  const summary = useMemo(() => {
    const cash = filteredRows.reduce(
      (sum, row) =>
        sum +
        (getPaymentMethod(row.payment) === "Cash"
          ? toNumber(row.payment.amount)
          : 0),
      0,
    );

    const bankTransfer = filteredRows.reduce(
      (sum, row) =>
        sum +
        (getPaymentMethod(row.payment) === "Bank Transfer"
          ? toNumber(row.payment.amount)
          : 0),
      0,
    );

    return {
      transactionCount: filteredRows.length,
      totalCollected: roundMoney(
        filteredRows.reduce(
          (sum, row) => sum + toNumber(row.payment.amount),
          0,
        ),
      ),
      cash: roundMoney(cash),
      bankTransfer: roundMoney(bankTransfer),
      loanCount: new Set(filteredRows.map((row) => Number(row.payment.loan_id)))
        .size,
    };
  }, [filteredRows]);

  const selectedMonthLabel =
    selectedMonth === "All"
      ? "All Months"
      : (monthOptions.find((month) => month.value === selectedMonth)?.label ??
        "All Months");
  const reportPeriod =
    selectedMonth === "All" && selectedYear === "All"
      ? "All periods"
      : `${selectedMonthLabel} ${selectedYear === "All" ? "(all years)" : selectedYear}`.trim();
  const reportFilenamePeriod = `${selectedYear === "All" ? "all-years" : selectedYear}-${selectedMonth === "All" ? "all-months" : selectedMonth}`;
  const reportFilterLabel = [
    `Method: ${methodFilter}`,
    `Borrower: ${borrowerFilter}`,
    `Status: ${statusFilter}`,
    `Search: ${search.trim() || "All records"}`,
  ].join(" | ");

  const exportCsv = () => {
    const headers = [
      "ID Pagamentu",
      "Data Pagamentu",
      "Naran Mutuariu",
      "Tipu Mutuariu",
      "Numeru Mutuariu",
      "ID Empresta",
      "Total Empresta (inc. funan)",
      "Montante Pagamentu",
      "Pagamentu ne'ebe simu ona",
      "Montante tenki selu",
      "Current Balance",
      "Metodu Pagamentu",
      "Status",
      "Deskrisaun",
    ];

    const csvRows = reportRows.map((row) => [
      row.payment.id,
      row.payment.payment_date,
      row.borrowerName,
      row.borrowerType,
      row.borrowerNumber,
      row.payment.loan_id,
      row.loan ? row.loanTotal.toFixed(2) : "",
      toNumber(row.payment.amount).toFixed(2),
      row.cumulativePaid.toFixed(2),
      row.loan ? row.balanceAfterPayment.toFixed(2) : "",
      row.loan ? row.currentBalance.toFixed(2) : "",
      getPaymentMethod(row.payment),
      row.loan ? row.statusAfterPayment : "Dadus  emprestimu la disponivel",
      row.payment.description || "",
    ]);

    const escapeCsv = (value: string | number) =>
      `"${String(value).replace(/"/g, '""')}"`;

    const csv = [headers, ...csvRows]
      .map((row) => row.map(escapeCsv).join(","))
      .join("\r\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `CHTM_Loan_Payment_Report_${reportFilenamePeriod}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const exportExcel = async () => {
    if (reportRows.length === 0) return;

    setExportErrorMessage("");
    try {
      const XLSX = await import("xlsx-js-style");
      const workbook = XLSX.utils.book_new();
      const generatedDate = new Date().toLocaleDateString("en-CA");
      const monthReports =
        selectedMonth === "All"
          ? monthOptions.map((month) => ({
              ...month,
              rows: reportRows.filter(
                (row) =>
                  (row.payment.payment_date || "").slice(5, 7) === month.value,
              ),
            }))
          : [
              {
                value: selectedMonth,
                label: selectedMonthLabel,
                rows: reportRows,
              },
            ];

      for (const month of monthReports) {
        const periodLabel =
          selectedMonth === "All"
            ? `${month.label} ${selectedYear === "All" ? "(all years)" : selectedYear}`
            : reportPeriod;
        const worksheet = buildPaymentWorksheet(XLSX, month.rows, {
          periodLabel,
          generatedDate,
          reportAsOfDate: new Date().toISOString().slice(0, 10),
          filterLabel: reportFilterLabel,
        });

        XLSX.utils.book_append_sheet(
          workbook,
          worksheet,
          selectedMonth === "All"
            ? `${month.value} ${month.label}`
            : "Payment Report",
        );
      }

      XLSX.writeFile(
        workbook,
        `CHTM_Loan_Payment_Report_${reportFilenamePeriod}.xlsx`,
      );
    } catch (error) {
      setExportErrorMessage(getExportErrorMessage(error));
    }
  };

  const exportWord = () => {
    if (reportRows.length === 0) return;

    const generatedDate = new Date().toLocaleDateString("en-CA");
    const paymentRows = reportRows
      .map((row, index) => {
        const method = getPaymentMethod(row.payment);
        const status = row.loan
          ? row.statusAfterPayment
          : "Dadus emprestimu la disponivel";

        return `
          <tr>
            <td>${index + 1}</td>
            <td>${escapeHtml((row.payment.payment_date || "").slice(0, 10))}</td>
            <td>${escapeHtml(row.borrowerName)}<br><small>${escapeHtml(row.borrowerType)} · ${escapeHtml(row.borrowerNumber)}</small></td>
            <td>${row.payment.loan_id}</td>
            <td class="amount">${row.loan ? escapeHtml(formatCurrency(row.loanTotal)) : "-"}</td>
            <td class="amount paid">${escapeHtml(formatCurrency(toNumber(row.payment.amount)))}</td>
            <td class="amount">${escapeHtml(formatCurrency(row.cumulativePaid))}</td>
            <td class="amount balance">${row.loan ? escapeHtml(formatCurrency(row.balanceAfterPayment)) : "-"}</td>
            <td class="amount">${row.loan ? escapeHtml(formatCurrency(row.currentBalance)) : "-"}</td>
            <td>${escapeHtml(method)}</td>
            <td>${escapeHtml(status)}</td>
            <td>${escapeHtml(row.payment.description || "-")}</td>
          </tr>
        `;
      })
      .join("");
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>C-HTM Relatoriu Pagamentu Emprestimu - ${escapeHtml(reportPeriod)}</title>
        <style>
          body { font-family: Aptos, Arial, sans-serif; color: #1e293b; }
          h1 { margin-bottom: 5px; color: #17365d; }
          .meta { margin: 4px 0; color: #475569; font-size: 9pt; }
          .summary { width: 100%; margin: 16px 0; border-collapse: collapse; }
          .summary th { padding: 8px; background: #1f4e78; color: white; text-align: left; }
          .summary td { padding: 9px; background: #eaf2f8; font-weight: bold; }
          table.report { width: 100%; border-collapse: collapse; font-size: 8pt; }
          .report th, .report td { border: 1px solid #cbd5e1; padding: 6px; text-align: left; }
          .report th { background: #1f4e78; color: white; }
          .report tbody tr:nth-child(even) { background: #f2f7fc; }
          .report .amount { text-align: right; white-space: nowrap; }
          .report .paid { color: #16803c; font-weight: bold; }
          .report .balance { color: #b45309; }
          small { color: #64748b; }
          thead { display: table-header-group; }
          tr { page-break-inside: avoid; }
          @page { size: landscape; margin: 1.2cm; }
        </style>
      </head>
      <body>
        <h1>C-HTM Relatoriu Pagamentu Emprestimu</h1>
        <p class="meta">Periodu Relatoriu: ${escapeHtml(reportPeriod)}</p>
        <p class="meta">Data: ${escapeHtml(generatedDate)} | ${escapeHtml(reportFilterLabel)}</p>
        <p class="meta">Transactions included: ${reportRows.length}</p>
        <table class="summary">
          <thead><tr><th>Total Collected</th><th>Cash</th><th>Bank Transfer</th><th>Transactions</th><th>Loans</th></tr></thead>
          <tbody><tr>
            <td>${escapeHtml(formatCurrency(summary.totalCollected))}</td>
            <td>${escapeHtml(formatCurrency(summary.cash))}</td>
            <td>${escapeHtml(formatCurrency(summary.bankTransfer))}</td>
            <td>${summary.transactionCount}</td>
            <td>${summary.loanCount}</td>
          </tr></tbody>
        </table>
        <table class="report">
          <thead><tr>
            <th>No.</th><th>Data Pagamentu</th><th>Mutuariu</th><th>Loan ID</th>
            <th>Total Emprestimu</th><th>Payment</th><th>Cumulative Paid</th>
            <th>Balansu depois pagamentu</th><th>Current Balance</th><th>Metodu Pagamentu</th>
            <th>Status</th><th>Deskrisaun</th>
          </tr></thead>
          <tbody>${paymentRows}</tbody>
          <tfoot><tr>
            <td colspan="5"><strong>TOTAL PAGAMENTU (${reportRows.length} payments)</strong></td>
            <td class="amount paid"><strong>${escapeHtml(formatCurrency(summary.totalCollected))}</strong></td>
            <td colspan="6"></td>
          </tr></tfoot>
        </table>
      </body>
      </html>
    `;
    const blob = new Blob(["\uFEFF", html], {
      type: "application/msword;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `CHTM_Loan_Payment_Report_${reportFilenamePeriod}.doc`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const inputClass =
    "w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100";

  const resetFilters = () => {
    setSearch("");
    setSelectedMonth("All");
    setSelectedYear("All");
    setMethodFilter("All");
    setBorrowerFilter("All");
    setStatusFilter("All");
    setCurrentPage(1);
  };

  return (
    <div className="min-h-full space-y-6 bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/40 p-3 sm:space-y-6 sm:p-5 lg:p-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-700">
            Relatoriu / Emprestimu / Pagamentu
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Relatóriu Pagamentu Emprestimu
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {reportPeriod} · {filteredRows.length} transaksaun
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <button
            type="button"
            onClick={() => void fetchReport()}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>

          <button
            type="button"
            onClick={exportExcel}
            disabled={loading || filteredRows.length === 0}
            className="inline-flex items-center cursor-pointer justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus:outline-none focus:ring-4 focus:ring-emerald-200 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FileSpreadsheet size={16} />
            Excel
          </button>

          <button
            type="button"
            onClick={exportWord}
            disabled={loading || filteredRows.length === 0}
            className="inline-flex items-center cursor-pointer justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-200 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FileText size={16} />
            Word
          </button>

          <button
            type="button"
            onClick={exportCsv}
            disabled={loading || filteredRows.length === 0}
            className="inline-flex items-center cursor-pointer justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-700 focus:outline-none focus:ring-4 focus:ring-violet-200 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download size={16} />
            CSV
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center cursor-pointer justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-200"
          >
            <Printer size={16} />
            Print
          </button>
        </div>
      </header>

      {loanWarning && (
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
        >
          {loanWarning}
        </div>
      )}

      {exportErrorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          Labele exporta relatoriu: {exportErrorMessage}
        </div>
      )}

      <div className="hidden print:block">
        <h1 className="text-2xl font-bold text-slate-900">
          C-HTM Relatóriu Pagamentu Emprestimu
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Periodu relatoriu: {reportPeriod}
        </p>
      </div>

      {/* Payment-focused summary cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          title="Transaksaun pagamentu"
          value={String(summary.transactionCount)}
          icon={<ReceiptText size={21} />}
          color="blue"
        />

        <SummaryCard
          title="Total Pagamentu"
          value={formatCurrency(summary.totalCollected)}
          icon={<Wallet size={21} />}
          color="green"
        />

        <SummaryCard
          title="Pagamentu Kas"
          value={formatCurrency(summary.cash)}
          icon={<CreditCard size={21} />}
          color="violet"
        />

        <SummaryCard
          title="Pagamentu husi Bank"
          value={formatCurrency(summary.bankTransfer)}
          icon={<Landmark size={21} />}
          color="amber"
        />
      </div>

      {/* Filters */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 p-4 sm:p-5 print:hidden">
          <div className="flex flex-col gap-1">
            <h2 className="text-base font-bold text-slate-900">
              Lista Pagamentu
            </h2>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-6">
            <div className="sm:col-span-2 xl:col-span-2">
              <label
                htmlFor="payment-report-search"
                className="mb-1.5 block text-xs font-semibold text-slate-600"
              >
                Search
              </label>
              <div className="relative">
                <Search
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  id="payment-report-search"
                  type="search"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Buka naran, numeru emprestimu ka pagamentu..."
                  className={`${inputClass} pl-9 cursor-pointer`}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="payment-report-month"
                className="mb-1.5 block text-xs font-semibold text-slate-600"
              >
                Fulan Pagamentu
              </label>
              <select
                id="payment-report-month"
                value={selectedMonth}
                onChange={(event) => {
                  setSelectedMonth(event.target.value);
                  setCurrentPage(1);
                }}
                className={`${inputClass} pl-9 cursor-pointer`}
              >
                <option value="All">Fulan hotu-hotu</option>
                {monthOptions.map((month) => (
                  <option key={month.value} value={month.value}>
                    {month.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="payment-report-year"
                className="mb-1.5 block text-xs font-semibold text-slate-600"
              >
                Tinan Pagamentu
              </label>
              <select
                id="payment-report-year"
                value={selectedYear}
                onChange={(event) => {
                  setSelectedYear(event.target.value);
                  setCurrentPage(1);
                }}
                className={`${inputClass} pl-9 cursor-pointer`}
              >
                <option value="All">Tinan hotu-hotu</option>
                {availableYears.map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="payment-report-method"
                className="mb-1.5 block text-xs font-semibold text-slate-600"
              >
                Metodu Pagamentu
              </label>
              <select
                id="payment-report-method"
                value={methodFilter}
                onChange={(event) => {
                  setMethodFilter(event.target.value);
                  setCurrentPage(1);
                }}
                className={`${inputClass} pl-9 cursor-pointer`}
              >
                <option value="All">Metodu Pagamentu Hotu-hotu</option>
                <option value="Cash">Kas</option>
                <option value="Bank Transfer">Transfer husi Bank</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="payment-report-borrower"
                className="mb-1.5 block text-xs font-semibold text-slate-600"
              >
                Tipu empresta
              </label>
              <select
                id="payment-report-borrower"
                value={borrowerFilter}
                onChange={(event) => {
                  setBorrowerFilter(event.target.value);
                  setCurrentPage(1);
                }}
                className={`${inputClass} pl-9 cursor-pointer`}
              >
                <option value="All">Hili</option>
                <option value="Member">Membru</option>
                <option value="Non-Member">Non-Membru</option>
              </select>
            </div>

            <div className="sm:col-span-2 xl:col-span-1">
              <label
                htmlFor="payment-report-status"
                className="mb-1.5 block text-xs font-semibold text-slate-600"
              >
                Status pagamentu
              </label>
              <select
                id="payment-report-status"
                value={statusFilter}
                onChange={(event) => {
                  setStatusFilter(event.target.value);
                  setCurrentPage(1);
                }}
                className={`${inputClass} pl-9 cursor-pointer`}
              >
                <option value="All">Hili status</option>
                <option value="Outstanding">Seidauk selu</option>
                <option value="Fully Paid">Selu kompletu</option>
              </select>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-semibold text-blue-700 hover:text-blue-900 cursor-pointer"
            >
              Fila ba inisiu
            </button>
          </div>
        </div>

        {/* Loading */}
        {loading ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <RefreshCw size={28} className="animate-spin text-blue-600" />
            <p className="mt-3 text-sm font-medium text-slate-700">
              Loading transaksaun pagamentu...
            </p>
          </div>
        ) : errorMessage ? (
          <div
            role="alert"
            className="flex flex-col items-center gap-3 px-6 py-12 text-center"
          >
            <p className="text-sm text-red-700">{errorMessage}</p>
            <button
              type="button"
              onClick={() => void fetchReport()}
              disabled={loading}
              className="rounded-xl border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-50"
            >
              Koko fila-fali
            </button>
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
              <CalendarDays size={22} />
            </div>
            <h3 className="mt-3 font-semibold text-slate-900">
              La iha dadus pagamentu.
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Koko fila-fali filtru seluk
            </p>
          </div>
        ) : (
          <>
            {/* Mobile transaction cards */}
            <div className="space-y-3 p-3 md:hidden print:hidden">
              {paginatedRows.map((row, index) => (
                <article
                  key={row.payment.id}
                  className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                >
                  <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-slate-50/70 p-3">
                    <div className="min-w-0">
                      <p className="text-[11px] text-slate-400">
                        Nu. {(activePage - 1) * pageSize + index + 1}
                      </p>
                      <p className="truncate text-sm font-bold text-slate-900">
                        {row.borrowerName}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {row.borrowerType} · {row.borrowerNumber}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Pagamentu #{row.payment.id} · Emprestimu #
                        {row.payment.loan_id}
                      </p>
                    </div>

                    <span
                      className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold ${
                        row.statusAfterPayment === "Fully Paid"
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-amber-100 text-amber-700"
                      }`}
                    >
                      {row.statusAfterPayment}
                    </span>
                  </div>

                  <div className="space-y-3 p-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs text-slate-500">
                        Data Pagamentu
                      </span>
                      <span className="text-sm font-medium text-slate-800">
                        {formatDate(row.payment.payment_date)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs text-slate-500">
                        Total Emprestimu incl. funan
                      </span>
                      <span className="text-sm font-semibold text-slate-800">
                        {row.loan ? formatCurrency(row.loanTotal) : "-"}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-3 rounded-lg bg-emerald-50 px-3 py-2.5">
                      <span className="text-xs font-medium text-emerald-800">
                        Montante Pagamentu
                      </span>
                      <span className="text-base font-bold text-emerald-700">
                        {formatCurrency(toNumber(row.payment.amount))}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-lg bg-slate-50 p-2.5">
                        <p className="text-[11px] text-slate-500">
                          Pagamentu ne'ebe simu ona
                        </p>
                        <p className="mt-1 break-words text-sm font-semibold text-slate-800">
                          {formatCurrency(row.cumulativePaid)}
                        </p>
                      </div>

                      <div className="rounded-lg bg-amber-50 p-2.5">
                        <p className="text-[11px] text-amber-700">
                          Balansu depoisde pagamentu
                        </p>
                        <p className="mt-1 break-words text-sm font-semibold text-amber-800">
                          {row.loan
                            ? formatCurrency(row.balanceAfterPayment)
                            : "-"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                          getPaymentMethod(row.payment) === "Cash"
                            ? "bg-violet-50 text-violet-700"
                            : "bg-blue-50 text-blue-700"
                        }`}
                      >
                        {getPaymentMethod(row.payment)}
                      </span>

                      <span className="max-w-[60%] truncate text-right text-xs text-slate-500">
                        {row.payment.description || "No description"}
                      </span>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            {/* Desktop/tablet transaction table */}
            <div className="screen-payment-table hidden overflow-x-auto md:block">
              <table className="w-full min-w-[1450px] text-left text-sm">
                <thead className="bg-slate-800 text-xs uppercase tracking-wide text-white">
                  <tr>
                    <th className="px-4 py-3.5">Nu.</th>
                    <th className="px-4 py-3.5">Data Pagamentu</th>
                    <th className="px-4 py-3.5">Naran</th>
                    <th className="px-4 py-3.5 text-right">
                      Total Emprestimu
                      <span className="mt-1 block text-[10px] font-normal normal-case text-slate-300">
                        Incl. funan
                      </span>
                    </th>
                    <th className="px-4 py-3.5 text-right">
                      Montante Pagamentu
                    </th>
                    <th className="px-4 py-3.5 text-right">
                      Pagamentu ne'ebe simu ona
                    </th>
                    <th className="px-4 py-3.5 text-right">
                      Montante tenki selu
                    </th>
                    <th className="px-4 py-3.5">Metodu Pagamentu</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5">Deskrisaun</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {paginatedRows.map((row, index) => (
                    <tr
                      key={row.payment.id}
                      className="transition hover:bg-blue-50/40"
                    >
                      <td className="px-4 py-4 text-slate-500">
                        {(activePage - 1) * pageSize + index + 1}
                      </td>

                      <td className="whitespace-nowrap px-4 py-4 text-slate-700">
                        {formatDate(row.payment.payment_date)}
                      </td>

                      <td className="px-4 py-4">
                        <p className="font-semibold text-slate-900">
                          {row.borrowerName}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {row.borrowerType} · {row.borrowerNumber}
                        </p>
                      </td>

                      <td className="whitespace-nowrap px-4 py-4 text-right font-medium text-slate-800">
                        {row.loan ? formatCurrency(row.loanTotal) : "-"}
                      </td>

                      <td className="whitespace-nowrap px-4 py-4 text-right font-bold text-emerald-700">
                        {formatCurrency(toNumber(row.payment.amount))}
                      </td>

                      <td className="whitespace-nowrap px-4 py-4 text-right text-slate-700">
                        {formatCurrency(row.cumulativePaid)}
                      </td>

                      <td className="whitespace-nowrap px-4 py-4 text-right font-semibold text-amber-700">
                        {row.loan
                          ? formatCurrency(row.balanceAfterPayment)
                          : "-"}
                      </td>

                      <td className="whitespace-nowrap px-4 py-4">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                            getPaymentMethod(row.payment) === "Cash"
                              ? "bg-violet-50 text-violet-700"
                              : "bg-blue-50 text-blue-700"
                          }`}
                        >
                          {getPaymentMethod(row.payment)}
                        </span>
                      </td>

                      <td className="whitespace-nowrap px-4 py-4">
                        {row.loan ? (
                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                              row.statusAfterPayment === "Fully Paid"
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-amber-100 text-amber-700"
                            }`}
                          >
                            {row.statusAfterPayment}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">
                            Dadus emprestimu la disponivel
                          </span>
                        )}
                      </td>

                      <td className="max-w-56 px-4 py-4 text-slate-600">
                        <span className="block truncate">
                          {row.payment.description || "-"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>

                <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-900">
                  <tr>
                    <td colSpan={4} className="px-4 py-4">
                      TOTAL BAZEIA BA FILTER PAGAMENTU
                    </td>
                    <td className="whitespace-nowrap px-4 py-4 text-right text-emerald-700">
                      {formatCurrency(summary.totalCollected)}
                    </td>
                    <td
                      colSpan={5}
                      className="px-4 py-4 text-xs font-medium text-slate-500"
                    >
                      {summary.transactionCount} Transaksaun pagamentu
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="payment-print-table hidden">
              <table className="w-full min-w-[1450px] text-left text-sm">
                <thead className="bg-slate-800 text-xs uppercase tracking-wide text-white">
                  <tr>
                    <th className="px-3 py-2">Nu.</th>
                    <th className="px-3 py-2">Data Pagamentu</th>
                    <th className="px-3 py-2">Naran</th>
                    <th className="px-3 py-2 text-right">Total Emprestimu</th>
                    <th className="px-3 py-2 text-right">Montante Pagamentu</th>
                    <th className="px-3 py-2 text-right">Pagamentu simu</th>
                    <th className="px-3 py-2 text-right">Balansu depoisde</th>
                    <th className="px-3 py-2">Metodu</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Deskrisaun</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRows.map((row, index) => (
                    <tr key={row.payment.id}>
                      <td className="px-3 py-2">{index + 1}</td>
                      <td className="whitespace-nowrap px-3 py-2">
                        {formatDate(row.payment.payment_date)}
                      </td>
                      <td className="px-3 py-2">
                        {row.borrowerName}
                        <br />
                        {row.borrowerType} · {row.borrowerNumber}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-right">
                        {row.loan ? formatCurrency(row.loanTotal) : "-"}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-right">
                        {formatCurrency(toNumber(row.payment.amount))}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-right">
                        {formatCurrency(row.cumulativePaid)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-right">
                        {row.loan
                          ? formatCurrency(row.balanceAfterPayment)
                          : "-"}
                      </td>
                      <td className="px-3 py-2">
                        {getPaymentMethod(row.payment)}
                      </td>
                      <td className="px-3 py-2">
                        {row.loan ? row.statusAfterPayment : "Unavailable"}
                      </td>
                      <td className="px-3 py-2">
                        {row.payment.description || "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-900">
                  <tr>
                    <td colSpan={4} className="px-3 py-2">
                      TOTAL COLLECTED
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right text-emerald-700">
                      {formatCurrency(summary.totalCollected)}
                    </td>
                    <td colSpan={5} />
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="flex flex-col gap-3 border-t border-slate-100 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
              <p className="text-xs text-slate-500">
                Showing {startItem}-{endItem} of {filteredRows.length} payments
              </p>
              <div className="flex items-center justify-between gap-3 sm:justify-end">
                <label className="flex items-center gap-2 text-xs text-slate-600">
                  Rows
                  <select
                    value={pageSize}
                    onChange={(event) => {
                      setPageSize(Number(event.target.value));
                      setCurrentPage(1);
                    }}
                    className="rounded-lg border border-slate-200 cursor-pointer bg-white px-2 py-1.5 text-xs"
                    aria-label="Rows per page"
                  >
                    {[10, 25, 50].map((size) => (
                      <option key={size} value={size}>
                        {size}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setCurrentPage((page) => Math.max(1, page - 1))
                    }
                    disabled={activePage <= 1}
                    aria-label="Previous page"
                    className="rounded-lg border border-slate-200 cursor-pointer p-1.5 text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <span className="min-w-16 text-center text-xs text-slate-600">
                    Page {activePage} of {totalPages}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setCurrentPage((page) => Math.min(totalPages, page + 1))
                    }
                    disabled={activePage >= totalPages}
                    aria-label="Next page"
                    className="rounded-lg border border-slate-200 cursor-pointer p-1.5 text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            </div>

            <div className="border-t border-slate-100 bg-slate-50 px-4 py-3 text-xs text-slate-500 sm:px-5">
              Showing {filteredRows.length} of {payments.length} payment
              transactions.
            </div>
          </>
        )}
      </section>

      <style>{`
        @media print {
          @page {
            size: landscape;
            margin: 10mm;
          }

          body {
            background: white !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }

          .print\\\\:hidden {
            display: none !important;
          }

          section {
            box-shadow: none !important;
            overflow: visible !important;
          }

          table {
            font-size: 9px !important;
          }

          thead {
            display: table-header-group;
          }

          tr {
            break-inside: avoid;
          }

          .md\\\\:hidden {
            display: none !important;
          }

          .md\\\\:block {
            display: block !important;
          }
        }
      `}</style>
    </div>
  );
}

interface SummaryCardProps {
  title: string;
  value: string;
  subtitle?: string;
  icon: React.ReactNode;
  color: "blue" | "green" | "violet" | "amber";
}

function SummaryCard({
  title,
  value,
  subtitle,
  icon,
  color,
}: SummaryCardProps) {
  const colors = {
    blue: {
      accent: "bg-blue-500",
      icon: "bg-blue-50 text-blue-600",
      value: "text-slate-900",
    },
    green: {
      accent: "bg-emerald-500",
      icon: "bg-emerald-50 text-emerald-600",
      value: "text-emerald-700",
    },
    violet: {
      accent: "bg-violet-500",
      icon: "bg-violet-50 text-violet-600",
      value: "text-violet-700",
    },
    amber: {
      accent: "bg-amber-500",
      icon: "bg-amber-50 text-amber-600",
      value: "text-amber-700",
    },
  };

  const style = colors[color];

  return (
    <article className="relative min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:shadow-md sm:p-5">
      <div className={`absolute inset-x-0 top-0 h-1 ${style.accent}`} />

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-slate-500">{title}</p>
          <p
            className={`mt-3 break-words text-xl font-bold tracking-tight sm:text-2xl ${style.value}`}
          >
            {value}
          </p>
        </div>

        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${style.icon}`}
        >
          {icon}
        </div>
      </div>

      {subtitle && (
        <p className="mt-4 border-t border-slate-100 pt-3 text-xs leading-5 text-slate-500">
          {subtitle}
        </p>
      )}
    </article>
  );
}
