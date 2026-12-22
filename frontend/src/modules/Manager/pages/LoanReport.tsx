import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  FileSpreadsheet,
  Search,
  RefreshCw,
  Sparkles,
  TrendingUp,
  Download,
  Printer,
} from "lucide-react";
import api from "../../../services/api";
import {
  calculateLoanAccrual,
  type LoanAccrualSnapshot,
} from "../../../services/loanAccrual";
import type { CellObject } from "xlsx-js-style";

interface Payment {
  id: number;
  loan_id?: number;
  amount: number | string;
  payment_date: string;
  method?: string;
  payment_method?: string;
  description?: string;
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
  member?: { full_name: string } | null;
  nonmember?: { full_name: string } | null;
  payments?: Payment[];
}

const number = (value: number | string | null | undefined) => {
  const result = Number(value ?? 0);
  return Number.isFinite(result) ? result : 0;
};

const money = (value: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(value);

const date = (value?: string) => {
  if (!value) return "-";

  const parsed = new Date(`${value.slice(0, 10)}T00:00:00`);

  return Number.isNaN(parsed.getTime())
    ? value
    : parsed.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
};

const round = (value: number) =>
  Math.round((value + Number.EPSILON) * 100) / 100;

const getRate = (loan: Loan) => {
  if (loan.interest_rate != null) {
    return number(loan.interest_rate);
  }

  const amount = number(loan.loan_amount);

  if (loan.member_number) {
    if (amount < 1000) return 4;
    if (amount < 3000) return 3.5;
    if (amount < 5000) return 2.75;
    if (amount < 7500) return 2;
    if (amount < 10000) return 1.5;
    return 1;
  }

  if (amount < 5000) return 5;
  if (amount < 10000) return 4;
  return 3.5;
};

const getSnapshot = (loan: Loan, asOfDate: string) =>
  calculateLoanAccrual(loan, asOfDate, loan.payments ?? []);

const getPaymentsThroughDate = (loan: Loan, asOfDate: string) =>
  (loan.payments ?? []).filter(
    (payment) => payment.payment_date.slice(0, 10) <= asOfDate,
  );

const getInterest = (loan: Loan, totalDue: number) =>
  round(totalDue - number(loan.loan_amount));

const MONTHS = [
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

const buildLoanWorksheet = (
  XLSX: typeof import("xlsx-js-style"),
  loans: Loan[],
  snapshots: Map<number, LoanAccrualSnapshot>,
  reportAsOfDate: string,
  periodLabel: string,
  filterLabel: string,
) => {
  const headers = [
    "Loan ID",
    "Borrower",
    "Borrower Type",
    "Member Number",
    "Loan Date",
    "Principal",
    "Interest Rate",
    "Interest",
    "Total Due",
    "Paid to Date",
    "Outstanding",
    "Status",
  ];
  const totals = loans.reduce(
    (result, loan) => {
      const snapshot = snapshots.get(loan.id)!;
      result.principal += number(loan.loan_amount);
      result.interest += getInterest(loan, snapshot.totalDue);
      result.total += snapshot.totalDue;
      result.paid += snapshot.paid;
      result.balance += snapshot.balance;
      return result;
    },
    { principal: 0, interest: 0, total: 0, paid: 0, balance: 0 },
  );
  const dataStartRow = 7;
  const rows = loans.map((loan) => {
    const snapshot = snapshots.get(loan.id)!;
    const paid = snapshot.paid;
    const fullyPaid = snapshot.totalDue > 0 && snapshot.balance <= 0;
    const status = fullyPaid ? "Paid" : paid > 0 ? "Partial" : "Unpaid";

    return [
      loan.id,
      loan.member?.full_name ??
        loan.nonmember?.full_name ??
        "Mutuariu deskonesidu",
      loan.member_number ? "Member" : "Non-member",
      loan.member_number ?? loan.non_member_number ?? "-",
      (loan.loan_date || "").slice(0, 10),
      number(loan.loan_amount),
      getRate(loan),
      getInterest(loan, snapshot.totalDue),
      snapshot.totalDue,
      snapshot.paid,
      snapshot.balance,
      status,
    ];
  });
  const totalRow = dataStartRow + rows.length;
  const worksheet = XLSX.utils.aoa_to_sheet([
    ["C-HTM RELATORIU EMPRESTIMU"],
    [`Periodu Relatoriu: ${periodLabel}`],
    [`As of: ${reportAsOfDate} | ${filterLabel}`],
    [],
    [
      "Ema ne'ebe empresta",
      loans.length,
      "Total Montante Emprestimu (exc.funan)",
      totals.principal,
      "Total Funan",
      totals.interest,
      "Total Emprestimu (inc.funan)",
      totals.total,
      "Total Pagamentu",
      totals.paid,
      "Balansu Outstanding",
      totals.balance,
    ],
    [],
    headers,
    ...rows,
    [
      "TOTAL",
      "",
      "",
      "",
      "",
      totals.principal,
      "",
      totals.interest,
      totals.total,
      totals.paid,
      totals.balance,
      "",
    ],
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
    { s: { r: totalRow, c: 0 }, e: { r: totalRow, c: 4 } },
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
    if (columnIndex !== 1) cell.z = currencyFormat;
  }

  for (let index = 0; index < rows.length; index += 1) {
    const rowIndex = dataStartRow + index;
    const loan = loans[index];
    const snapshot = snapshots.get(loan.id)!;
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
    for (const columnIndex of [5, 7, 8, 9, 10]) {
      const cell =
        worksheet[XLSX.utils.encode_cell({ r: rowIndex, c: columnIndex })];
      cell.z = currencyFormat;
      cell.s = {
        ...bodyStyle,
        alignment: { vertical: "center", horizontal: "right" },
      };
    }
    worksheet[XLSX.utils.encode_cell({ r: rowIndex, c: 10 })].s = {
      ...bodyStyle,
      font: {
        name: "Aptos",
        sz: 10,
        bold: true,
        color: snapshot.balance > 0 ? { rgb: "B42318" } : { rgb: "16803C" },
      },
      alignment: { vertical: "center", horizontal: "right" },
    };
    worksheet[XLSX.utils.encode_cell({ r: rowIndex, c: 6 })].z = "0.00%";
    worksheet[XLSX.utils.encode_cell({ r: rowIndex, c: 6 })].v =
      number(getRate(loan)) / 100;
  }

  styleRow(totalRow, titleStyle);
  for (const columnIndex of [5, 7, 8, 9, 10]) {
    const cell =
      worksheet[XLSX.utils.encode_cell({ r: totalRow, c: columnIndex })];
    cell.z = currencyFormat;
    cell.s = {
      ...titleStyle,
      alignment: { vertical: "center", horizontal: "right" },
    };
  }
  worksheet["!cols"] = [
    { wch: 11 },
    { wch: 28 },
    { wch: 16 },
    { wch: 22 },
    { wch: 15 },
    { wch: 17 },
    { wch: 15 },
    { wch: 17 },
    { wch: 17 },
    { wch: 17 },
    { wch: 18 },
    { wch: 14 },
  ];
  worksheet["!rows"] = [
    { hpt: 32 },
    { hpt: 22 },
    { hpt: 22 },
    { hpt: 8 },
    { hpt: 25 },
    { hpt: 8 },
    { hpt: 28 },
    ...rows.map(() => ({ hpt: 21 })),
    { hpt: 25 },
  ];
  worksheet["!autofilter"] = {
    ref: XLSX.utils.encode_range({
      s: { r: 6, c: 0 },
      e: { r: dataStartRow + rows.length - 1, c: headers.length - 1 },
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

export default function LoanReport() {
  const currentYear = new Date().getFullYear();

  const [loans, setLoans] = useState<Loan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [owner, setOwner] = useState("all");

  const [selectedMonth, setSelectedMonth] = useState(
    String(new Date().getMonth() + 1).padStart(2, "0"),
  );
  const [selectedYear, setSelectedYear] = useState(String(currentYear));

  const [expanded, setExpanded] = useState<number[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const fetchLoans = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await api.get("/loans");
      const body = response.data;
      const data = body?.data ?? body;

      if (!Array.isArray(data)) {
        throw new Error("Data invalidu");
      }

      setLoans(data as Loan[]);
    } catch {
      setError(
        "Labele atu karrega relatóriu empréstimu nian. Favor ida koko fali",
      );
      setLoans([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchLoans();
  }, [fetchLoans]);

  const reportAsOfDate = useMemo(() => {
    if (selectedYear === "all") {
      return new Date().toISOString().slice(0, 10);
    }

    const year = Number(selectedYear);
    const month = selectedMonth === "all" ? 12 : Number(selectedMonth);
    const lastDay = new Date(year, month, 0).getDate();

    return `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
  }, [selectedMonth, selectedYear]);

  const snapshots = useMemo(
    () =>
      new Map(
        loans.map((loan) => [loan.id, getSnapshot(loan, reportAsOfDate)]),
      ),
    [loans, reportAsOfDate],
  );

  const availableYears = useMemo(() => {
    const years = loans
      .map((loan) => Number(loan.loan_date?.slice(0, 4)))
      .filter((year) => Number.isFinite(year) && year > 0);

    return [...new Set([currentYear, ...years])].sort((a, b) => b - a);
  }, [loans, currentYear]);

  const filteredLoans = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return loans.filter((loan) => {
      const name =
        loan.member?.full_name ??
        loan.nonmember?.full_name ??
        "Mutuariu deskonesidu";

      const borrowerNumber = loan.member_number ?? loan.non_member_number ?? "";

      const isMember = Boolean(loan.member_number);
      const snapshot = snapshots.get(loan.id)!;
      const paid = snapshot.paid;
      const balance = snapshot.balance;
      const total = snapshot.totalDue;

      const loanDate = loan.loan_date?.slice(0, 10) ?? "";
      const [loanYear, loanMonth] = loanDate.split("-");

      const matchesReportMonth =
        selectedMonth === "all" || loanMonth === selectedMonth;
      const matchesReportYear =
        selectedYear === "all" || loanYear === selectedYear;
      const isWithinReportPeriod = loanDate <= reportAsOfDate;
      const isRelevantToReport =
        balance > 0.009 || (matchesReportMonth && matchesReportYear);

      const matchesSearch =
        name.toLowerCase().includes(keyword) ||
        borrowerNumber.toLowerCase().includes(keyword) ||
        String(loan.id).includes(keyword);

      const matchesOwner =
        owner === "all" ||
        (owner === "member" && isMember) ||
        (owner === "nonmember" && !isMember);

      const matchesStatus =
        status === "all" ||
        (status === "paid" && total > 0 && balance <= 0) ||
        (status === "partial" && paid > 0 && balance > 0) ||
        (status === "unpaid" && paid <= 0 && balance > 0);

      return (
        isWithinReportPeriod &&
        isRelevantToReport &&
        matchesSearch &&
        matchesOwner &&
        matchesStatus
      );
    });
  }, [
    loans,
    snapshots,
    search,
    owner,
    status,
    selectedMonth,
    selectedYear,
    reportAsOfDate,
  ]);

  const orderedLoans = useMemo(
    () =>
      [...filteredLoans].sort((a, b) => {
        const dateCompare = (b.loan_date || "").localeCompare(
          a.loan_date || "",
        );
        return dateCompare || b.id - a.id;
      }),
    [filteredLoans],
  );
  const reportLoans = useMemo(
    () =>
      [...filteredLoans].sort((a, b) => {
        const dateCompare = (a.loan_date || "").localeCompare(
          b.loan_date || "",
        );
        return dateCompare || a.id - b.id;
      }),
    [filteredLoans],
  );
  const totalPages = Math.max(1, Math.ceil(filteredLoans.length / pageSize));
  const activePage = Math.min(currentPage, totalPages);
  const paginatedLoans = useMemo(() => {
    const startIndex = (activePage - 1) * pageSize;
    return orderedLoans.slice(startIndex, startIndex + pageSize);
  }, [orderedLoans, activePage, pageSize]);
  const startItem =
    filteredLoans.length === 0 ? 0 : (activePage - 1) * pageSize + 1;
  const endItem = Math.min(activePage * pageSize, filteredLoans.length);

  const summary = useMemo(
    () =>
      filteredLoans.reduce(
        (result, loan) => {
          const snapshot = snapshots.get(loan.id)!;
          result.principal += number(loan.loan_amount);
          result.interest += getInterest(loan, snapshot.totalDue);
          result.total += snapshot.totalDue;
          result.paid += snapshot.paid;
          result.balance += snapshot.balance;
          result.payments += getPaymentsThroughDate(
            loan,
            reportAsOfDate,
          ).length;

          return result;
        },
        {
          principal: 0,
          interest: 0,
          total: 0,
          paid: 0,
          balance: 0,
          payments: 0,
        },
      ),
    [filteredLoans, snapshots, reportAsOfDate],
  );

  const selectedMonthLabel =
    selectedMonth === "all"
      ? "Fulan hotu-hotu"
      : (MONTHS.find((month) => month.value === selectedMonth)?.label ??
        "Fulan hotu-hotu");

  const reportPeriod =
    selectedMonth === "all" && selectedYear === "all"
      ? "All periods"
      : `${selectedMonthLabel} ${selectedYear === "all" ? "(all years)" : selectedYear}`.trim();
  const reportFilenamePeriod = `${selectedYear === "all" ? "all-years" : selectedYear}-${selectedMonth === "all" ? "all-months" : selectedMonth}`;
  const reportFilterLabel = [
    `Borrowers: ${owner === "member" ? "Members" : owner === "nonmember" ? "Non-members" : "All"}`,
    `Status: ${status === "all" ? "All" : status}`,
    `Search: ${search.trim() || "All records"}`,
  ].join(" | ");

  const toggleExpanded = (id: number) => {
    setExpanded((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
  };

  const resetFilters = () => {
    setSearch("");
    setSelectedMonth("all");
    setSelectedYear("all");
    setOwner("all");
    setStatus("all");
    setCurrentPage(1);
  };

  const exportCSV = () => {
    const rows: (string | number)[][] = [
      [
        "ID Emprestimu",
        "Naran Mutuariu",
        "Numeru Membru/Non-Membru",
        "Data Empresta",
        "Montante Empresta",
        "Funan (%)",
        "Funan iha $",
        "Total Empresta (inc. funan)",
        "Total Pagamentu",
        "Outstanding",
        "Data Pagamentu",
        "Montante Pagamentu",
        "Metodu Pagamentu",
        "Deskrisaun Pagamentu",
      ],
    ];

    reportLoans.forEach((loan) => {
      const name =
        loan.member?.full_name ??
        loan.nonmember?.full_name ??
        "Mutuariu deskonesidu";

      const borrowerNumber = loan.member_number ?? loan.non_member_number ?? "";

      const snapshot = snapshots.get(loan.id)!;
      const interest = getInterest(loan, snapshot.totalDue);
      const payments = getPaymentsThroughDate(loan, reportAsOfDate)
        .slice()
        .sort((a, b) =>
          (a.payment_date || "").localeCompare(b.payment_date || ""),
        );

      if (payments.length === 0) {
        rows.push([
          loan.id,
          name,
          borrowerNumber,
          loan.loan_date,
          number(loan.loan_amount),
          getRate(loan),
          interest,
          snapshot.totalDue,
          snapshot.paid,
          snapshot.balance,
          "",
          "",
          "",
          "",
        ]);
      } else {
        payments.forEach((payment) => {
          rows.push([
            loan.id,
            name,
            borrowerNumber,
            loan.loan_date,
            number(loan.loan_amount),
            getRate(loan),
            interest,
            snapshot.totalDue,
            snapshot.paid,
            snapshot.balance,
            payment.payment_date,
            number(payment.amount),
            payment.method ?? payment.payment_method ?? "",
            payment.description ?? "",
          ]);
        });
      }
    });

    const csv = rows
      .map((row) =>
        row
          .map((value) => {
            const text = String(value ?? "");
            return `"${text.replace(/"/g, '""')}"`;
          })
          .join(","),
      )
      .join("\r\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `CHTM_Loan_Report_${reportFilenamePeriod}.csv`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const exportExcel = async () => {
    if (reportLoans.length === 0) return;

    const XLSX = await import("xlsx-js-style");
    const workbook = XLSX.utils.book_new();
    const generatedDate = new Date().toLocaleDateString("en-CA");
    const monthReports =
      selectedMonth === "all"
        ? MONTHS.map((month) => ({
            ...month,
            loans: reportLoans.filter(
              (loan) => (loan.loan_date || "").slice(5, 7) === month.value,
            ),
          }))
        : [
            {
              value: selectedMonth,
              label: selectedMonthLabel,
              loans: reportLoans,
            },
          ];

    for (const month of monthReports) {
      const periodLabel =
        selectedMonth === "all"
          ? `${month.label} ${selectedYear === "all" ? "(all years)" : selectedYear}`
          : reportPeriod;
      const worksheet = buildLoanWorksheet(
        XLSX,
        month.loans,
        snapshots,
        reportAsOfDate,
        periodLabel,
        `${reportFilterLabel} | Data: ${generatedDate}`,
      );
      XLSX.utils.book_append_sheet(
        workbook,
        worksheet,
        selectedMonth === "all"
          ? `${month.value} ${month.label}`
          : "Relatoriu Emprestimu",
      );
    }

    XLSX.writeFile(workbook, `CHTM_Loan_Report_${reportFilenamePeriod}.xlsx`);
  };

  const exportWord = () => {
    if (reportLoans.length === 0) return;

    const generatedDate = new Date().toLocaleDateString("en-CA");
    const loanRows = reportLoans
      .map((loan) => {
        const name =
          loan.member?.full_name ??
          loan.nonmember?.full_name ??
          "Mutuariu deskonesidu";
        const snapshot = snapshots.get(loan.id)!;
        const interest = getInterest(loan, snapshot.totalDue);
        const paid = snapshot.paid;
        const fullyPaid = snapshot.totalDue > 0 && snapshot.balance <= 0;
        const loanStatus = fullyPaid ? "Paid" : paid > 0 ? "Partial" : "Unpaid";

        return `
          <tr>
            <td>${loan.id}</td>
            <td>${escapeHtml(name)}<br><small>${escapeHtml(loan.member_number ?? loan.non_member_number ?? "-")}</small></td>
            <td>${loan.member_number ? "Member" : "Non-member"}</td>
            <td>${escapeHtml((loan.loan_date || "").slice(0, 10))}</td>
            <td class="amount">${escapeHtml(money(number(loan.loan_amount)))}</td>
            <td class="amount">${escapeHtml(money(interest))}<br><small>${getRate(loan).toFixed(2)}%</small></td>
            <td class="amount">${escapeHtml(money(snapshot.totalDue))}</td>
            <td class="amount paid">${escapeHtml(money(snapshot.paid))}</td>
            <td class="amount balance">${escapeHtml(money(snapshot.balance))}</td>
            <td>${loanStatus}</td>
          </tr>
        `;
      })
      .join("");
    const paymentRows = reportLoans
      .flatMap((loan) => {
        const name =
          loan.member?.full_name ??
          loan.nonmember?.full_name ??
          "Mutuariu deskonesidu";
        return getPaymentsThroughDate(loan, reportAsOfDate)
          .slice()
          .sort((a, b) =>
            (a.payment_date || "").localeCompare(b.payment_date || ""),
          )
          .map(
            (payment) => `
              <tr>
                <td>${loan.id}</td>
                <td>${escapeHtml(name)}</td>
                <td>${escapeHtml((payment.payment_date || "").slice(0, 10))}</td>
                <td>${escapeHtml(payment.method ?? payment.payment_method ?? "-")}</td>
                <td class="amount paid">${escapeHtml(money(number(payment.amount)))}</td>
                <td>${escapeHtml(payment.description || "-")}</td>
              </tr>
            `,
          );
      })
      .join("");
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>C-HTM Relatoriu Emprestimu - ${escapeHtml(reportPeriod)}</title>
        <style>
          body { font-family: Aptos, Arial, sans-serif; color: #1e293b; }
          h1, h2 { color: #17365d; }
          h1 { margin-bottom: 5px; }
          h2 { margin: 24px 0 8px; font-size: 13pt; }
          .meta { margin: 4px 0; color: #475569; font-size: 9pt; }
          .summary { width: 100%; margin: 16px 0; border-collapse: collapse; }
          .summary th { padding: 8px; background: #1f4e78; color: white; text-align: left; }
          .summary td { padding: 9px; background: #eaf2f8; font-weight: bold; }
          table.report { width: 100%; border-collapse: collapse; font-size: 8pt; }
          .report th, .report td { border: 1px solid #cbd5e1; padding: 6px; text-align: left; }
          .report th { background: #1f4e78; color: white; }
          .report tbody tr:nth-child(even) { background: #f2f7fc; }
          .report .amount { text-align: right; white-space: nowrap; }
          .report .paid { color: #16803c; }
          .report .balance { color: #b42318; font-weight: bold; }
          small { color: #64748b; }
          thead { display: table-header-group; }
          tr { page-break-inside: avoid; }
          @page { size: landscape; margin: 1.2cm; }
        </style>
      </head>
      <body>
        <h1>C-HTM Relatoriu Emprestimu</h1>
        <p class="meta">Periodu relatoriu: ${escapeHtml(reportPeriod)} | As of: ${escapeHtml(reportAsOfDate)}</p>
        <p class="meta">Data: ${escapeHtml(generatedDate)} | ${escapeHtml(reportFilterLabel)}</p>
        <p class="meta">Loans included: ${reportLoans.length} | Payments included: ${summary.payments}</p>
        <table class="summary">
          <thead><tr><th>Principal</th><th>Interest</th><th>Total due</th><th>Paid</th><th>Outstanding</th></tr></thead>
          <tbody><tr>
            <td>${escapeHtml(money(summary.principal))}</td>
            <td>${escapeHtml(money(summary.interest))}</td>
            <td>${escapeHtml(money(summary.total))}</td>
            <td>${escapeHtml(money(summary.paid))}</td>
            <td>${escapeHtml(money(summary.balance))}</td>
          </tr></tbody>
        </table>
        <h2>Loan Summary</h2>
        <table class="report">
          <thead><tr>
            <th>Loan ID</th><th>Borrower / Number</th><th>Type</th><th>Loan date</th>
            <th>Principal</th><th>Interest</th><th>Total due</th><th>Paid</th>
            <th>Outstanding</th><th>Status</th>
          </tr></thead>
          <tbody>${loanRows}</tbody>
        </table>
        <h2>Payment Details</h2>
        <table class="report">
          <thead><tr>
            <th>Loan ID</th><th>Borrower</th><th>Payment date</th><th>Method</th>
            <th>Amount</th><th>Description</th>
          </tr></thead>
          <tbody>${paymentRows || `<tr><td colspan="6">No payments in this report period.</td></tr>`}</tbody>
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
    link.download = `CHTM_Loan_Report_${reportFilenamePeriod}.doc`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const summaryCards = [
    {
      label: "Lista Emprestimu",
      value: String(filteredLoans.length),
      description: "",
      icon: "▤",
      accent: "bg-blue-500",
      iconBg: "bg-blue-50",
      iconColor: "text-blue-600",
      valueColor: "text-gray-900",
    },
    {
      label: "Total Montante Emprestimu (exc. funan)",
      value: money(summary.principal),
      description: "",
      icon: "$",
      accent: "bg-emerald-500",
      iconBg: "bg-emerald-50",
      iconColor: "text-emerald-600",
      valueColor: "text-emerald-700",
    },
    {
      label: "Total Montante Emprestimu (incl. funan)",
      value: money(summary.total),
      description: "",
      icon: "↗",
      accent: "bg-blue-600",
      iconBg: "bg-blue-50",
      iconColor: "text-blue-700",
      valueColor: "text-blue-700",
    },
    {
      label: "Total Pagamentu",
      value: money(summary.paid),
      description: "",
      icon: "✓",
      accent: "bg-violet-500",
      iconBg: "bg-violet-50",
      iconColor: "text-violet-600",
      valueColor: "text-violet-700",
    },
    {
      label: "Balansu Outstading",
      value: money(summary.balance),
      description: "",
      icon: "!",
      accent: "bg-rose-500",
      iconBg: "bg-rose-50",
      iconColor: "text-rose-600",
      valueColor: "text-rose-600",
    },
  ];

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
              <FileText className="h-8 w-8 text-white" strokeWidth={2} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-3xl font-bold text-white sm:text-4xl">
                  Relatóriu Emprestimu
                </h1>
                <Sparkles className="h-6 w-6 animate-pulse text-yellow-300" />
              </div>
              <p className="mt-2 text-base text-blue-100">
                Relatóriu kompletu emprestimu membru no non-membru C-HTM
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-blue-100">
                <span className="flex items-center gap-1.5">
                  <TrendingUp className="h-4 w-4" />
                  Relatoriu iha {reportPeriod}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void fetchLoans()}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-white/20 backdrop-blur-xl px-4 py-2.5 text-sm font-semibold text-white ring-1 ring-white/30 transition hover:bg-white/30 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? "animate-spin" : ""} `}
                strokeWidth={2}
              />
              {loading ? "Refreshing..." : "Refresh"}
            </button>

            <button
              type="button"
              onClick={exportCSV}
              disabled={loading || filteredLoans.length === 0}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-blue-600 shadow-lg transition hover:scale-105 hover:bg-blue-50 hover:shadow-xl active:scale-100 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Download className="h-4 w-4" strokeWidth={2} />
              Export CSV
            </button>

            <button
              type="button"
              onClick={() => void exportExcel()}
              disabled={loading || filteredLoans.length === 0}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-emerald-700 shadow-lg transition hover:bg-emerald-50 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
            >
              <FileSpreadsheet className="h-4 w-4" strokeWidth={2} />
              Export Excel
            </button>

            <button
              type="button"
              onClick={exportWord}
              disabled={loading || filteredLoans.length === 0}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-indigo-700 shadow-lg transition hover:bg-indigo-50 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
            >
              <FileText className="h-4 w-4" strokeWidth={2} />
              Export Word
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              disabled={loading || filteredLoans.length === 0}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-blue-600 shadow-lg transition hover:scale-105 hover:bg-blue-50 hover:shadow-xl active:scale-100 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Printer className="h-4 w-4" strokeWidth={2} />
              Print Relatoriu
            </button>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1600px] space-y-6">
        {/* Print Heading */}
        <div className="hidden print:block">
          <h1 className="text-2xl font-bold text-gray-900">
            C-HTM Relatoriu Emprestimu
          </h1>
          <p className="mt-1 text-sm text-gray-600">
            Peridu Relatoriu: {reportPeriod}
          </p>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {summaryCards.map((item) => (
            <div
              key={item.label}
              className="group relative overflow-hidden rounded-2xl border border-gray-200 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md"
            >
              <div className={`absolute inset-x-0 top-0 h-1 ${item.accent}`} />

              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-gray-500">
                    {item.label}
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

        {/* Filters */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-lg backdrop-blur-xl print:hidden">
          <div className="mb-3">
            <h2 className="font-semibold text-gray-800">Filtru relatoriu</h2>
          </div>

          <div className="flex flex-col gap-3 md:flex-row md:flex-wrap">
            <div className="group relative flex-1 min-w-0">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400 transition group-focus-within:text-blue-500"
                strokeWidth={2}
              />
              <input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Buka ema nebe empresta, numeru..."
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100 cursor-pointer"
              />
            </div>

            <select
              aria-label="Filter by month"
              value={selectedMonth}
              onChange={(event) => {
                setSelectedMonth(event.target.value);
                setCurrentPage(1);
              }}
              className="rounded-lg cursor-pointer border border-gray-300 bg-white px-3 py-2.5 text-sm"
            >
              <option value="all">Fulan hotu-hotu</option>
              {MONTHS.map((month) => (
                <option key={month.value} value={month.value}>
                  {month.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by year"
              value={selectedYear}
              onChange={(event) => {
                setSelectedYear(event.target.value);
                setCurrentPage(1);
              }}
              className="rounded-lg cursor-pointer border border-gray-300 bg-white px-3 py-2.5 text-sm"
            >
              <option value="all">Tinan hotu-hotu</option>
              {availableYears.map((year) => (
                <option key={year} value={String(year)}>
                  {year}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by borrower type"
              value={owner}
              onChange={(event) => {
                setOwner(event.target.value);
                setCurrentPage(1);
              }}
              className="rounded-lg cursor-pointer border border-gray-300 bg-white px-3 py-2.5 text-sm"
            >
              <option value="all">Tipu membru</option>
              <option value="member">Membru</option>
              <option value="nonmember">Non-Membru</option>
            </select>

            <select
              aria-label="Filter by payment status"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setCurrentPage(1);
              }}
              className="rounded-lg cursor-pointer border border-gray-300 bg-white px-3 py-2.5 text-sm"
            >
              <option value="all">Status hotu-hotu</option>
              <option value="paid">Selu kompletu</option>
              <option value="partial">Selu sorin</option>
              <option value="unpaid">Seidauk selu</option>
            </select>

            <button
              type="button"
              onClick={resetFilters}
              className="cursor-pointer rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-50"
            >
              Fila ba inisiu
            </button>
          </div>
        </div>

        {/* Report Table */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {loading ? (
            <div className="py-16 text-center text-sm text-gray-500">
              Loading relatoriu emprestimu...
            </div>
          ) : error ? (
            <div className="p-6 text-sm text-rose-700">
              <p>{error}</p>
              <button
                type="button"
                onClick={() => void fetchLoans()}
                className="mt-3 rounded-lg bg-rose-600 px-4 py-2 text-white hover:bg-rose-700"
              >
                Koko fila-fali!
              </button>
            </div>
          ) : filteredLoans.length === 0 ? (
            <div className="p-12 text-center">
              <h3 className="font-semibold text-gray-800">
                Dadus Emprestimu la iha.
              </h3>
              <p className="mt-2 text-sm text-gray-500">
                La hetan dadus emprestimu ba {reportPeriod} ne'ebe hanesan ho
                filtru atual.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 print:hidden"
              >
                Fila ba inisiu
              </button>
            </div>
          ) : (
            <>
              <div className="screen-loan-table overflow-x-auto">
                <table className="w-full min-w-[1150px] text-left">
                  <thead>
                    <tr className="bg-slate-800 text-xs uppercase tracking-wide text-white">
                      {[
                        "",
                        "Nu.",
                        "Data Empresta",
                        "Naran",
                        "Montante Empresta",
                        "Funan",
                        "Total Empresta (inc. interest)",
                        "Total selu ona",
                        "Montante seidauk selu",
                        "Status",
                      ].map((heading, index) => (
                        <th
                          key={`${heading}-${index}`}
                          className="whitespace-nowrap px-4 py-4"
                        >
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {paginatedLoans.map((loan, index) => {
                      const name =
                        loan.member?.full_name ??
                        loan.nonmember?.full_name ??
                        "Mutuariu deskonesidu";

                      const borrowerNumber =
                        loan.member_number ?? loan.non_member_number ?? "-";

                      const snapshot = snapshots.get(loan.id)!;
                      const paid = snapshot.paid;
                      const total = snapshot.totalDue;
                      const balance = snapshot.balance;
                      const isExpanded = expanded.includes(loan.id);
                      const fullyPaid = total > 0 && balance <= 0;
                      const rowNumber = (activePage - 1) * pageSize + index + 1;
                      const payments = getPaymentsThroughDate(
                        loan,
                        reportAsOfDate,
                      );

                      return (
                        <Fragment key={loan.id}>
                          <tr className="transition-colors hover:bg-blue-50/60">
                            <td className="px-4 py-4">
                              <button
                                type="button"
                                onClick={() => toggleExpanded(loan.id)}
                                aria-expanded={isExpanded}
                                aria-label={
                                  isExpanded
                                    ? `Hide payments for ${name}`
                                    : `Show payments for ${name}`
                                }
                                className="rounded-lg border border-gray-200 cursor-pointer px-2.5 py-1.5 text-sm font-bold text-blue-700 hover:bg-blue-50 print:hidden"
                              >
                                {isExpanded ? "−" : "+"}
                              </button>
                            </td>

                            <td className="px-4 py-4 text-sm text-gray-500">
                              {rowNumber}
                            </td>

                            <td className="whitespace-nowrap px-4 py-4 text-sm text-gray-700">
                              {date(loan.loan_date)}
                            </td>

                            <td className="px-4 py-4">
                              <p className="font-semibold text-gray-800">
                                {name}
                              </p>
                              <p className="mt-1 text-xs text-gray-500">
                                {borrowerNumber}
                              </p>
                              <span className="mt-1 inline-block rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                                {loan.member_number ? "MEMBER" : "NON-MEMBER"}
                              </span>
                            </td>

                            <td className="whitespace-nowrap px-4 py-4 text-sm tabular-nums">
                              {money(number(loan.loan_amount))}
                            </td>

                            <td className="whitespace-nowrap px-4 py-4 text-sm tabular-nums text-amber-700">
                              {money(getInterest(loan, total))}
                              <p className="mt-1 text-xs text-gray-500">
                                {getRate(loan).toFixed(2)}%
                              </p>
                            </td>

                            <td className="whitespace-nowrap px-4 py-4 text-sm font-bold tabular-nums text-blue-700">
                              {money(total)}
                            </td>

                            <td className="whitespace-nowrap px-4 py-4 text-sm font-semibold tabular-nums text-emerald-700">
                              {money(paid)}
                            </td>

                            <td className="whitespace-nowrap px-4 py-4 text-sm font-bold tabular-nums text-rose-600">
                              {money(balance)}
                            </td>

                            <td className="px-4 py-4">
                              <span
                                className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${
                                  fullyPaid
                                    ? "bg-emerald-50 text-emerald-700"
                                    : paid > 0
                                      ? "bg-blue-50 text-blue-700"
                                      : "bg-amber-50 text-amber-700"
                                }`}
                              >
                                {fullyPaid
                                  ? "Paid"
                                  : paid > 0
                                    ? "Partial"
                                    : "Unpaid"}
                              </span>
                            </td>
                          </tr>

                          {isExpanded && (
                            <tr>
                              <td
                                colSpan={10}
                                className="bg-slate-50 px-5 py-5"
                              >
                                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                                  <div className="border-b border-slate-200 px-4 py-3">
                                    <h3 className="font-semibold text-slate-800">
                                      Istoria Pagamentu — {name}
                                    </h3>
                                    <p className="mt-1 text-xs text-slate-500">
                                      {payments.length} Transaksaun pagamentu
                                    </p>
                                  </div>

                                  {payments.length === 0 ? (
                                    <p className="p-5 text-sm text-gray-500">
                                      Seidauk iha dadus pagamentu ba empréstimu
                                      ida-ne’e.
                                    </p>
                                  ) : (
                                    <div className="overflow-x-auto">
                                      <table className="w-full min-w-[650px] text-left">
                                        <thead>
                                          <tr className="bg-slate-100 text-xs uppercase text-slate-600">
                                            <th className="px-4 py-3">Nu.</th>
                                            <th className="px-4 py-3">
                                              Data pagamentu
                                            </th>
                                            <th className="px-4 py-3">
                                              Metodu pagamentu
                                            </th>
                                            <th className="px-4 py-3 text-right">
                                              Montante
                                            </th>
                                            <th className="px-4 py-3">
                                              Deskrisaun
                                            </th>
                                          </tr>
                                        </thead>

                                        <tbody className="divide-y divide-slate-100">
                                          {[...payments]
                                            .sort((a, b) =>
                                              (
                                                a.payment_date ?? ""
                                              ).localeCompare(
                                                b.payment_date ?? "",
                                              ),
                                            )
                                            .map((payment, paymentIndex) => (
                                              <tr key={payment.id}>
                                                <td className="px-4 py-3 text-sm text-gray-500">
                                                  {paymentIndex + 1}
                                                </td>
                                                <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-700">
                                                  {date(payment.payment_date)}
                                                </td>
                                                <td className="px-4 py-3 text-sm text-gray-700">
                                                  {payment.method ??
                                                    payment.payment_method ??
                                                    "-"}
                                                </td>
                                                <td className="whitespace-nowrap px-4 py-3 text-right text-sm font-semibold tabular-nums text-emerald-700">
                                                  {money(
                                                    number(payment.amount),
                                                  )}
                                                </td>
                                                <td className="px-4 py-3 text-sm text-gray-600">
                                                  {payment.description || "-"}
                                                </td>
                                              </tr>
                                            ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="loan-print-table hidden">
                <table className="w-full min-w-[1150px] text-left">
                  <thead>
                    <tr className="bg-slate-800 text-xs uppercase tracking-wide text-white">
                      {[
                        "Nu.",
                        "Data Empresta",
                        "Naran / Numeru",
                        "Montante Empresta",
                        "Funan",
                        "Total Empresta",
                        "Total selu ona",
                        "Montante seidauk selu",
                        "Status",
                      ].map((heading) => (
                        <th
                          key={heading}
                          className="whitespace-nowrap px-4 py-3"
                        >
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {orderedLoans.map((loan, index) => {
                      const snapshot = snapshots.get(loan.id)!;
                      const fullyPaid =
                        snapshot.totalDue > 0 && snapshot.balance <= 0;

                      return (
                        <tr key={loan.id}>
                          <td className="px-4 py-2">{index + 1}</td>
                          <td className="whitespace-nowrap px-4 py-2">
                            {date(loan.loan_date)}
                          </td>
                          <td className="px-4 py-2">
                            {loan.member?.full_name ??
                              loan.nonmember?.full_name ??
                              "Mutuariu deskonesidu"}
                            <br />
                            {loan.member_number ??
                              loan.non_member_number ??
                              "-"}
                          </td>
                          <td className="whitespace-nowrap px-4 py-2 text-right">
                            {money(number(loan.loan_amount))}
                          </td>
                          <td className="whitespace-nowrap px-4 py-2 text-right">
                            {money(getInterest(loan, snapshot.totalDue))} (
                            {getRate(loan).toFixed(2)}%)
                          </td>
                          <td className="whitespace-nowrap px-4 py-2 text-right">
                            {money(snapshot.totalDue)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-2 text-right">
                            {money(snapshot.paid)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-2 text-right">
                            {money(snapshot.balance)}
                          </td>
                          <td className="px-4 py-2">
                            {fullyPaid
                              ? "Paid"
                              : snapshot.paid > 0
                                ? "Partial"
                                : "Unpaid"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* Table Footer */}
          <div className="flex flex-col justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-4 sm:flex-row sm:items-center print:hidden">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
              <p className="text-sm text-slate-500">
                Showing{" "}
                <span className="font-semibold text-slate-700">
                  {startItem}-{endItem}
                </span>{" "}
                of{" "}
                <span className="font-semibold text-slate-700">
                  {filteredLoans.length}
                </span>{" "}
                loan records
              </p>
              {filteredLoans.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  <label htmlFor="loan-page-size">Rows per page</label>
                  <select
                    id="loan-page-size"
                    value={pageSize}
                    onChange={(event) => {
                      setPageSize(Number(event.target.value));
                      setCurrentPage(1);
                    }}
                    className="rounded-lg cursor-pointer border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-700"
                  >
                    <option value={10}>10</option>
                    <option value={15}>15</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setCurrentPage(activePage - 1)}
                    disabled={activePage <= 1}
                    aria-label="Previous page"
                    className="inline-flex cursor-pointer h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="min-w-20 text-center font-semibold">
                    Page {activePage} of {totalPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCurrentPage(activePage + 1)}
                    disabled={activePage >= totalPages}
                    aria-label="Next page"
                    className="inline-flex cursor-pointer h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
            <p className="text-xs text-slate-400">{reportPeriod}</p>
          </div>
        </div>
      </div>

      <style>{`
        @media print {
          body {
            background: white !important;
          }

          button,
          input,
          select {
            display: none !important;
          }

          .min-h-screen {
            min-height: auto !important;
          }

          .shadow-sm {
            box-shadow: none !important;
          }

          .screen-loan-table {
            display: none !important;
          }

          .loan-print-table {
            display: block !important;
          }

          .overflow-hidden,
          .overflow-x-auto {
            overflow: visible !important;
          }

          table {
            width: 100% !important;
            min-width: 0 !important;
          }

          th,
          td {
            padding: 6px !important;
            font-size: 10px !important;
          }

          tr {
            break-inside: avoid;
          }

          thead {
            display: table-header-group;
          }
        }
      `}</style>
    </div>
  );
}
