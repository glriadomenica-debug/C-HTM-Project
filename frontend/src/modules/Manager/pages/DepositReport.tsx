import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  FileText,
} from "lucide-react";
import type { CellObject } from "xlsx-js-style";
import api from "../../../services/api";

interface Deposit {
  id: number;
  member_number: string;
  amount: number | string;
  deposit_date: string;
  deposit_type: string;
  description?: string | null;
  member?: {
    member_number?: string;
    full_name?: string;
  } | null;
}

interface Member {
  id: number;
  member_number: string;
  full_name: string;
}

type TransactionFilter = "all" | "deposit" | "withdrawal";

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

const formatMoney = (amount: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(amount);

const getRows = <T,>(response: unknown): T[] => {
  const body = (response as { data?: unknown })?.data;

  if (Array.isArray(body)) return body as T[];

  if (body && typeof body === "object") {
    const data = (body as { data?: unknown }).data;

    if (Array.isArray(data)) return data as T[];

    if (data && typeof data === "object") {
      const nested = (data as { data?: unknown }).data;
      if (Array.isArray(nested)) return nested as T[];
    }
  }

  return [];
};

const getAmount = (deposit: Deposit) => {
  const amount = Number(deposit.amount);
  return Number.isFinite(amount) ? amount : 0;
};

const isWithdrawal = (deposit: Deposit) =>
  deposit.deposit_type?.trim().toLowerCase() === "withdrawal";

const formatDate = (date: string) => {
  const [year, month, day] = (date || "").slice(0, 10).split("-").map(Number);

  if (!year || !month || !day) return date || "-";

  return new Date(year, month - 1, day).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const getMemberName = (deposit: Deposit, members: Member[]): string =>
  deposit.member?.full_name ||
  members.find(
    (member) =>
      member.member_number ===
      (deposit.member_number || deposit.member?.member_number),
  )?.full_name ||
  "Unknown member";

const escapeHtml = (value: string | number) =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const downloadBlob = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const buildDepositWorksheet = (
  XLSX: typeof import("xlsx-js-style"),
  deposits: Deposit[],
  members: Member[],
  metadata: {
    periodLabel: string;
    generatedDate: string;
    transactionType: string;
    search: string;
  },
) => {
  const headers = [
    "No.",
    "Date",
    "Member Number",
    "Member Name",
    "Transaction Type",
    "Amount",
    "Description",
  ];
  const totals = deposits.reduce(
    (result, deposit) => {
      const amount = getAmount(deposit);

      if (isWithdrawal(deposit)) {
        result.withdrawals += amount;
      } else {
        result.deposits += amount;
      }

      return result;
    },
    { deposits: 0, withdrawals: 0 },
  );
  const dataStartRow = 7;
  const rows = deposits.map((deposit, index) => [
    index + 1,
    (deposit.deposit_date || "").slice(0, 10),
    deposit.member_number || deposit.member?.member_number || "-",
    getMemberName(deposit, members),
    deposit.deposit_type || "Deposit",
    isWithdrawal(deposit) ? -getAmount(deposit) : getAmount(deposit),
    deposit.description || "-",
  ]);
  const totalRow = dataStartRow + rows.length;
  const worksheet = XLSX.utils.aoa_to_sheet([
    ["C-HTM DEPOSIT REPORT"],
    [`Periodu Relatoriu: ${metadata.periodLabel}`],
    [
      `Data: ${metadata.generatedDate} | Type: ${metadata.transactionType} | Search: ${metadata.search || "All transactions"}`,
    ],
    [],
    [
      "Total Depositu",
      totals.deposits,
      "Total Levantamentu",
      totals.withdrawals,
      "Net Total",
      totals.deposits - totals.withdrawals,
      "",
    ],
    [],
    headers,
    ...rows,
    ["NET TOTAL", "", "", "", "", totals.deposits - totals.withdrawals, ""],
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
    border: {
      bottom: { style: "medium", color: { rgb: "17365D" } },
    },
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
  const numberFormat = '"$"#,##0.00;[Red]("$"#,##0.00);-';

  worksheet["!merges"] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: headers.length - 1 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: headers.length - 1 } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: headers.length - 1 } },
    { s: { r: totalRow, c: 0 }, e: { r: totalRow, c: 4 } },
  ];
  styleRow(0, titleStyle);
  styleRow(1, metadataStyle);
  styleRow(2, metadataStyle);
  styleRow(6, headerStyle);

  for (let index = 0; index < rows.length; index += 1) {
    const rowIndex = dataStartRow + index;
    const withdrawal = isWithdrawal(deposits[index]);
    const bodyStyle: CellObject["s"] = {
      font: {
        name: "Aptos",
        sz: 10,
        color: withdrawal ? { rgb: "B42318" } : { rgb: "1F2937" },
      },
      fill: {
        patternType: "solid",
        fgColor: { rgb: index % 2 === 0 ? "FFFFFF" : "F2F7FC" },
      },
      alignment: { vertical: "center" },
      border: {
        bottom: { style: "thin", color: { rgb: "D9E2F3" } },
      },
    };

    styleRow(rowIndex, bodyStyle);
    const amountCell = worksheet[XLSX.utils.encode_cell({ r: rowIndex, c: 5 })];
    amountCell.s = {
      ...bodyStyle,
      font: {
        name: "Aptos",
        sz: 10,
        bold: true,
        color: withdrawal ? { rgb: "B42318" } : { rgb: "16803C" },
      },
      alignment: { horizontal: "right", vertical: "center" },
    };
    amountCell.z = numberFormat;
  }

  styleRow(4, metadataStyle);
  for (const columnIndex of [0, 2, 4]) {
    worksheet[XLSX.utils.encode_cell({ r: 4, c: columnIndex })].s =
      summaryLabelStyle;
  }
  for (const columnIndex of [1, 3, 5]) {
    const cell = worksheet[XLSX.utils.encode_cell({ r: 4, c: columnIndex })];
    cell.s = summaryValueStyle;
    cell.z = numberFormat;
  }

  styleRow(totalRow, titleStyle);
  const totalCell = worksheet[XLSX.utils.encode_cell({ r: totalRow, c: 5 })];
  totalCell.s = {
    ...titleStyle,
    alignment: { horizontal: "right", vertical: "center" },
  };
  totalCell.z = numberFormat;

  worksheet["!cols"] = [
    { wch: 8 },
    { wch: 15 },
    { wch: 20 },
    { wch: 30 },
    { wch: 22 },
    { wch: 18 },
    { wch: 42 },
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

function Icon({
  name,
}: {
  name: "document" | "calendar" | "search" | "back" | "print" | "empty";
}) {
  const common = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className: "h-5 w-5",
    "aria-hidden": true as const,
  };

  switch (name) {
    case "document":
      return (
        <svg {...common}>
          <path d="M7 3.75h7l4 4v12.5H7a2 2 0 0 1-2-2V5.75a2 2 0 0 1 2-2Z" />
          <path d="M14 3.75v4h4M8.5 12h7M8.5 16h7" />
        </svg>
      );

    case "calendar":
      return (
        <svg {...common}>
          <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
          <path d="M7.5 3v4M16.5 3v4M3.5 9.5h17" />
        </svg>
      );

    case "search":
      return (
        <svg {...common}>
          <circle cx="10.8" cy="10.8" r="6.8" />
          <path d="m16 16 4.2 4.2" />
        </svg>
      );

    case "back":
      return (
        <svg {...common}>
          <path d="m15 18-6-6 6-6M9 12h12" />
        </svg>
      );

    case "print":
      return (
        <svg {...common}>
          <path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
          <path d="M6 14h12v7H6z" />
        </svg>
      );

    default:
      return (
        <svg {...common}>
          <path d="M7 3.75h7l4 4v12.5H7a2 2 0 0 1-2-2V5.75a2 2 0 0 1 2-2Z" />
          <path d="M14 3.75v4h4M8.5 12h7M8.5 16h5" />
        </svg>
      );
  }
}

export default function DepositReport() {
  const today = new Date();

  const [deposits, setDeposits] = useState<Deposit[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [selectedMonth, setSelectedMonth] = useState(
    String(today.getMonth() + 1).padStart(2, "0"),
  );
  const [selectedYear, setSelectedYear] = useState(String(today.getFullYear()));
  const [search, setSearch] = useState("");
  const [transactionFilter, setTransactionFilter] =
    useState<TransactionFilter>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [depositResponse, memberResponse] = await Promise.all([
        api.get("/deposits"),
        api.get("/members"),
      ]);

      setDeposits(getRows<Deposit>(depositResponse));
      setMembers(getRows<Member>(memberResponse));
    } catch (err: unknown) {
      const errorResponse = err as {
        response?: { data?: { message?: string } };
        message?: string;
      };

      setError(
        errorResponse?.response?.data?.message ||
          errorResponse?.message ||
          "Labele karrega relatoriu depositu nian. Favor koko fila-fali",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const years = useMemo(() => {
    const result = new Set<string>([String(today.getFullYear())]);

    deposits.forEach((deposit) => {
      const year = deposit.deposit_date?.slice(0, 4);
      if (year && /^\d{4}$/.test(year)) result.add(year);
    });

    return Array.from(result).sort((a, b) => Number(b) - Number(a));
  }, [deposits, today]);

  const monthlyDeposits = useMemo(
    () =>
      deposits
        .filter((deposit) => {
          const date = deposit.deposit_date?.slice(0, 10) || "";

          return (
            date.slice(0, 4) === selectedYear &&
            (selectedMonth === "all" || date.slice(5, 7) === selectedMonth)
          );
        })
        .sort((a, b) => {
          const dateCompare = (b.deposit_date || "").localeCompare(
            a.deposit_date || "",
          );

          return dateCompare || b.id - a.id;
        }),
    [deposits, selectedMonth, selectedYear],
  );

  const summary = useMemo(
    () =>
      monthlyDeposits.reduce(
        (result, deposit) => {
          const amount = getAmount(deposit);

          if (isWithdrawal(deposit)) {
            result.withdrawals += amount;
            result.withdrawalCount += 1;
          } else {
            result.deposits += amount;
            result.depositCount += 1;
          }

          return result;
        },
        {
          deposits: 0,
          withdrawals: 0,
          depositCount: 0,
          withdrawalCount: 0,
        },
      ),
    [monthlyDeposits],
  );

  const netAmount = summary.deposits - summary.withdrawals;

  const monthLabel =
    selectedMonth === "all"
      ? "All Months"
      : MONTHS.find((month) => month.value === selectedMonth)?.label || "";
  const reportFilenamePeriod =
    selectedMonth === "all"
      ? `${selectedYear}_All_Months`
      : `${selectedYear}-${selectedMonth}`;
  const transactionFilterLabel = {
    all: "All transactions",
    deposit: "Deposits",
    withdrawal: "Withdrawals",
  }[transactionFilter];

  const filteredDeposits = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return monthlyDeposits.filter((deposit) => {
      const withdrawal = isWithdrawal(deposit);

      const matchesType =
        transactionFilter === "all" ||
        (transactionFilter === "withdrawal" && withdrawal) ||
        (transactionFilter === "deposit" && !withdrawal);

      const memberNumber =
        deposit.member_number || deposit.member?.member_number || "";
      const memberName = getMemberName(deposit, members);

      const matchesSearch =
        !keyword ||
        memberNumber.toLowerCase().includes(keyword) ||
        memberName.toLowerCase().includes(keyword) ||
        (deposit.description || "").toLowerCase().includes(keyword) ||
        (deposit.deposit_type || "").toLowerCase().includes(keyword);

      return matchesType && matchesSearch;
    });
  }, [monthlyDeposits, search, transactionFilter, members]);

  const totalPages = Math.max(1, Math.ceil(filteredDeposits.length / pageSize));
  const activePage = Math.min(currentPage, totalPages);
  const paginatedDeposits = useMemo(() => {
    const startIndex = (activePage - 1) * pageSize;

    return filteredDeposits.slice(startIndex, startIndex + pageSize);
  }, [filteredDeposits, activePage, pageSize]);
  const startItem =
    filteredDeposits.length === 0 ? 0 : (activePage - 1) * pageSize + 1;
  const endItem = Math.min(activePage * pageSize, filteredDeposits.length);

  const reportDeposits = useMemo(
    () =>
      [...filteredDeposits].sort((a, b) => {
        const dateCompare = (a.deposit_date || "").localeCompare(
          b.deposit_date || "",
        );

        return dateCompare || a.id - b.id;
      }),
    [filteredDeposits],
  );

  const reportTotals = useMemo(
    () =>
      reportDeposits.reduce(
        (result, deposit) => {
          const amount = getAmount(deposit);

          if (isWithdrawal(deposit)) {
            result.withdrawals += amount;
          } else {
            result.deposits += amount;
          }

          return result;
        },
        { deposits: 0, withdrawals: 0 },
      ),
    [reportDeposits],
  );

  const exportExcel = async () => {
    if (reportDeposits.length === 0) return;

    const XLSX = await import("xlsx-js-style");
    if (selectedMonth === "all") {
      const workbook = XLSX.utils.book_new();
      const generatedDate = new Date().toLocaleDateString("en-CA");

      for (const month of MONTHS) {
        const monthDeposits = reportDeposits.filter(
          (deposit) => (deposit.deposit_date || "").slice(5, 7) === month.value,
        );
        const worksheet = buildDepositWorksheet(XLSX, monthDeposits, members, {
          periodLabel: `${month.label} ${selectedYear}`,
          generatedDate,
          transactionType: transactionFilterLabel,
          search: search.trim(),
        });

        XLSX.utils.book_append_sheet(
          workbook,
          worksheet,
          `${month.value} ${month.label}`,
        );
      }

      XLSX.writeFile(
        workbook,
        `CHTM_Deposit_Report_${reportFilenamePeriod}.xlsx`,
      );
      return;
    }

    const headers = [
      "No.",
      "Date",
      "Member Number",
      "Member Name",
      "Transaction Type",
      "Amount",
      "Description",
    ];
    const generatedDate = new Date().toLocaleDateString("en-CA");
    const dataStartRow = 7;
    const rows = reportDeposits.map((deposit, index) => [
      index + 1,
      (deposit.deposit_date || "").slice(0, 10),
      deposit.member_number || deposit.member?.member_number || "-",
      getMemberName(deposit, members),
      deposit.deposit_type || "Deposit",
      isWithdrawal(deposit) ? -getAmount(deposit) : getAmount(deposit),
      deposit.description || "-",
    ]);
    const totalRow = dataStartRow + rows.length;
    const worksheet = XLSX.utils.aoa_to_sheet([
      ["C-HTM DEPOSIT REPORT"],
      [`Periodu Relatoriu: ${monthLabel} ${selectedYear}`],
      [
        `Data: ${generatedDate} | Type: ${transactionFilterLabel} | Search: ${search.trim() || "All transactions"}`,
      ],
      [],
      [
        "Total Depositu",
        reportTotals.deposits,
        "Total Levantamentu",
        reportTotals.withdrawals,
        "Net Total",
        reportTotals.deposits - reportTotals.withdrawals,
        "",
      ],
      [],
      headers,
      ...rows,
      [
        "NET TOTAL",
        "",
        "",
        "",
        "",
        reportTotals.deposits - reportTotals.withdrawals,
        "",
      ],
    ]);

    const styleRow = (rowIndex: number, style: CellObject["s"]) => {
      for (
        let columnIndex = 0;
        columnIndex < headers.length;
        columnIndex += 1
      ) {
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
      border: {
        bottom: { style: "medium", color: { rgb: "17365D" } },
      },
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
    const numberFormat = '"$"#,##0.00;[Red]("$"#,##0.00);-';

    worksheet["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: headers.length - 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: headers.length - 1 } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: headers.length - 1 } },
      { s: { r: totalRow, c: 0 }, e: { r: totalRow, c: 4 } },
    ];
    styleRow(0, titleStyle);
    styleRow(1, metadataStyle);
    styleRow(2, metadataStyle);
    styleRow(6, headerStyle);

    for (let index = 0; index < rows.length; index += 1) {
      const rowIndex = dataStartRow + index;
      const withdrawal = isWithdrawal(reportDeposits[index]);
      const bodyStyle: CellObject["s"] = {
        font: {
          name: "Aptos",
          sz: 10,
          color: withdrawal ? { rgb: "B42318" } : { rgb: "1F2937" },
        },
        fill: {
          patternType: "solid",
          fgColor: { rgb: index % 2 === 0 ? "FFFFFF" : "F2F7FC" },
        },
        alignment: { vertical: "center" },
        border: {
          bottom: { style: "thin", color: { rgb: "D9E2F3" } },
        },
      };

      styleRow(rowIndex, bodyStyle);
      const amountCell =
        worksheet[XLSX.utils.encode_cell({ r: rowIndex, c: 5 })];
      amountCell.s = {
        ...bodyStyle,
        font: {
          name: "Aptos",
          sz: 10,
          bold: true,
          color: withdrawal ? { rgb: "B42318" } : { rgb: "16803C" },
        },
        alignment: { horizontal: "right", vertical: "center" },
      };
      amountCell.z = numberFormat;
    }

    styleRow(4, metadataStyle);
    for (const columnIndex of [0, 2, 4]) {
      worksheet[XLSX.utils.encode_cell({ r: 4, c: columnIndex })].s =
        summaryLabelStyle;
    }
    for (const columnIndex of [1, 3, 5]) {
      const cell = worksheet[XLSX.utils.encode_cell({ r: 4, c: columnIndex })];
      cell.s = summaryValueStyle;
      cell.z = numberFormat;
    }

    styleRow(totalRow, titleStyle);
    const totalCell = worksheet[XLSX.utils.encode_cell({ r: totalRow, c: 5 })];
    totalCell.s = {
      ...titleStyle,
      alignment: { horizontal: "right", vertical: "center" },
    };
    totalCell.z = numberFormat;

    worksheet["!cols"] = [
      { wch: 8 },
      { wch: 15 },
      { wch: 20 },
      { wch: 30 },
      { wch: 22 },
      { wch: 18 },
      { wch: 42 },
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

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Deposit Report");
    XLSX.writeFile(
      workbook,
      `CHTM_Deposit_Report_${reportFilenamePeriod}.xlsx`,
    );
  };

  const exportCSV = async () => {
    if (reportDeposits.length === 0) return;

    const XLSX = await import("xlsx-js-style");
    const headers = [
      "No.",
      "Date",
      "Member Number",
      "Member Name",
      "Transaction Type",
      "Amount",
      "Description",
    ];
    const rows = reportDeposits.map((deposit, index) => [
      index + 1,
      (deposit.deposit_date || "").slice(0, 10),
      deposit.member_number || deposit.member?.member_number || "-",
      getMemberName(deposit, members),
      deposit.deposit_type || "Deposit",
      isWithdrawal(deposit) ? -getAmount(deposit) : getAmount(deposit),
      deposit.description || "-",
    ]);
    const worksheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    const csv = XLSX.utils.sheet_to_csv(worksheet);

    downloadBlob(
      new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" }),
      `CHTM_Deposit_Report_${reportFilenamePeriod}.csv`,
    );
  };

  const exportWord = () => {
    if (reportDeposits.length === 0) return;

    const generatedDate = new Date().toLocaleDateString("en-CA");
    const tableRows = reportDeposits
      .map((deposit, index) => {
        const amount = isWithdrawal(deposit)
          ? -getAmount(deposit)
          : getAmount(deposit);
        const amountColor = isWithdrawal(deposit) ? "#b42318" : "#16803c";

        return `
          <tr>
            <td>${index + 1}</td>
            <td>${escapeHtml((deposit.deposit_date || "").slice(0, 10))}</td>
            <td>${escapeHtml(deposit.member_number || deposit.member?.member_number || "-")}</td>
            <td>${escapeHtml(getMemberName(deposit, members))}</td>
            <td>${escapeHtml(deposit.deposit_type || "Deposit")}</td>
            <td class="amount" style="color:${amountColor}">${escapeHtml(formatMoney(amount))}</td>
            <td>${escapeHtml(deposit.description || "-")}</td>
          </tr>
        `;
      })
      .join("");
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>C-HTM Deposit Report - ${escapeHtml(monthLabel)} ${selectedYear}</title>
        <style>
          body { font-family: Arial, sans-serif; color: #1e293b; }
          h1 { margin-bottom: 5px; color: #17365d; }
          .meta { margin: 4px 0; color: #475569; font-size: 9pt; }
          .summary { margin: 16px 0; border-collapse: separate; border-spacing: 8px 0; }
          .summary td { padding: 10px 14px; background: #eaf2f8; border: 0; font-weight: bold; }
          .summary .label { color: #1f4e78; }
          .summary .value { text-align: right; white-space: nowrap; }
          table.report { width: 100%; border-collapse: collapse; font-size: 9pt; }
          .report th, .report td { border: 1px solid #cbd5e1; padding: 7px; text-align: left; }
          .report th { background: #1f4e78; color: white; }
          .report tbody tr:nth-child(even) { background: #f2f7fc; }
          .report .amount { text-align: right; white-space: nowrap; font-weight: bold; }
          .report tfoot { background: #17365d; color: white; font-weight: bold; }
          .report tfoot td { border-color: #17365d; }
          thead { display: table-header-group; }
          tr { page-break-inside: avoid; }
          @page { size: landscape; margin: 1.2cm; }
        </style>
      </head>
      <body>
        <h1>C-HTM Deposit Report</h1>
        <p class="meta">Periodu Relatoriu: ${escapeHtml(monthLabel)} ${escapeHtml(selectedYear)}</p>
        <p class="meta">Data: ${escapeHtml(generatedDate)} | Type: ${escapeHtml(transactionFilterLabel)} | Search: ${escapeHtml(search.trim() || "All transactions")}</p>
        <p class="meta">Transactions included: ${reportDeposits.length}</p>
        <table class="summary">
          <tbody>
            <tr>
              <td class="label">Total Depositu</td>
              <td class="value">${escapeHtml(formatMoney(reportTotals.deposits))}</td>
              <td class="label">Total Levantamentu</td>
              <td class="value">${escapeHtml(formatMoney(reportTotals.withdrawals))}</td>
              <td class="label">Net Total</td>
              <td class="value">${escapeHtml(formatMoney(reportTotals.deposits - reportTotals.withdrawals))}</td>
            </tr>
          </tbody>
        </table>
        <table class="report">
          <thead>
            <tr>
              <th>No.</th>
              <th>Data</th>
              <th>Numeru Membru</th>
              <th>Membru Naran</th>
              <th>Tipu Transaksaun</th>
              <th class="amount">Montante</th>
              <th>Deskrisaun</th>
            </tr>
          </thead>
          <tbody>${tableRows}</tbody>
          <tfoot>
            <tr>
              <td colspan="5">NET TOTAL (${reportDeposits.length} transactions)</td>
              <td class="amount">${escapeHtml(formatMoney(reportTotals.deposits - reportTotals.withdrawals))}</td>
              <td></td>
            </tr>
          </tfoot>
        </table>
      </body>
      </html>
    `;

    downloadBlob(
      new Blob(["\uFEFF", html], { type: "application/msword;charset=utf-8;" }),
      `CHTM_Deposit_Report_${reportFilenamePeriod}.doc`,
    );
  };

  const clearFilters = () => {
    setSearch("");
    setTransactionFilter("all");
    setCurrentPage(1);
  };

  const hasActiveFilters = search.trim() !== "" || transactionFilter !== "all";

  return (
    <div className="deposit-report-print min-h-full space-y-6 bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/40 p-3 sm:space-y-6 sm:p-5 lg:p-6">
      {/* Page heading */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
            <Icon name="document" />
          </div>

          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-700">
              Relatoriu / Depositu
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Relatoriu Depositu {selectedMonth === "all" ? "Tinan" : "Mensal"}
            </h1>
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <button
            type="button"
            onClick={exportExcel}
            disabled={loading || Boolean(error) || reportDeposits.length === 0}
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus:outline-none focus:ring-4 focus:ring-emerald-200 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Excel
          </button>

          <button
            type="button"
            onClick={exportWord}
            disabled={loading || Boolean(error) || reportDeposits.length === 0}
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-200 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FileText className="h-4 w-4" />
            Word
          </button>

          <button
            type="button"
            onClick={exportCSV}
            disabled={loading || Boolean(error) || reportDeposits.length === 0}
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-700 focus:outline-none focus:ring-4 focus:ring-violet-200 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FileText className="h-4 w-4" />
            CSV
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            disabled={loading || Boolean(error)}
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition cursor-pointer hover:bg-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-200 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Icon name="print" />
            Print Relatoriu
          </button>
        </div>
      </header>

      {/* Error message */}
      {error && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 sm:flex-row sm:items-center sm:justify-between print:hidden"
        >
          <div>
            <p className="font-semibold text-red-800">
              Labele karrega relatoriu
            </p>
            <p className="mt-1 text-sm text-red-700">{error}</p>
          </div>

          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="rounded-xl border border-red-200 bg-white px-4 py-2.5 text-sm font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
          >
            Koko fila-fali
          </button>
        </div>
      )}

      {/* Month and year filters */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 print:hidden">
        <div className="mb-4 flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
            <Icon name="calendar" />
          </div>

          <div>
            <h2 className="font-semibold text-slate-900">Periodu Relatoriu</h2>
            <p className="mt-1 text-sm text-slate-500">
              Hili fulan no tinan ne'ebe ita hakarak atu halo relatoriu.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto] lg:items-end">
          <div>
            <label
              htmlFor="report-month"
              className="mb-1.5 block text-sm font-semibold text-slate-700"
            >
              Fulan
            </label>
            <select
              id="report-month"
              value={selectedMonth}
              onChange={(event) => {
                setSelectedMonth(event.target.value);
                setCurrentPage(1);
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition cursor-pointer focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
            >
              <option value="all">Fulan hotu-hotu</option>
              {MONTHS.map((month) => (
                <option key={month.value} value={month.value}>
                  {month.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="report-year"
              className="mb-1.5 block text-sm font-semibold text-slate-700"
            >
              Tinan
            </label>
            <select
              id="report-year"
              value={selectedYear}
              onChange={(event) => {
                setSelectedYear(event.target.value);
                setCurrentPage(1);
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100 cursor-pointer"
            >
              {years.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => {
              setSelectedMonth(String(today.getMonth() + 1).padStart(2, "0"));
              setSelectedYear(String(today.getFullYear()));
              setCurrentPage(1);
              clearFilters();
            }}
            className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-700 cursor-pointer transition hover:bg-slate-100 focus:outline-none focus:ring-4 focus:ring-slate-100"
          >
            Fila ba inisiu
          </button>
        </div>
      </section>

      {/* Summary cards — styled like Non-Member cards */}
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900 sm:text-lg">
            Sumariu {monthLabel} {selectedYear}
          </h2>

          <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700 ring-1 ring-inset ring-blue-100">
            {summary.depositCount + summary.withdrawalCount} transaksaun
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <SummaryCard
            title="Total Depositu"
            amount={formatMoney(summary.deposits)}
            color="green"
            icon="plus"
          />

          <SummaryCard
            title="Total Levantamentu"
            amount={formatMoney(summary.withdrawals)}
            color="red"
            icon="minus"
          />

          <SummaryCard
            title={`Montante Likidu ${selectedMonth === "all" ? "Tinan" : "Mensal"}`}
            amount={formatMoney(netAmount)}
            color={netAmount < 0 ? "red" : "blue"}
            icon="wallet"
          />
        </div>
      </section>

      {/* Transaction table */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 bg-white p-4 sm:p-5 print:hidden">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-slate-900">
                Transaksaun Depositu
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {monthLabel} {selectedYear}
              </p>
            </div>

            <span className="w-fit rounded-full bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 ring-1 ring-inset ring-blue-100">
              {filteredDeposits.length} of {monthlyDeposits.length} shown
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_220px_auto]">
            <div className="relative">
              <label htmlFor="deposit-search" className="sr-only">
                Search transaksaun
              </label>
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                <Icon name="search" />
              </span>
              <input
                id="deposit-search"
                type="search"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search membru, numeru, deskrisaun..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pl-10 pr-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100"
              />
            </div>

            <div>
              <label htmlFor="transaction-type" className="sr-only">
                Tipu transaksaun
              </label>
              <select
                id="transaction-type"
                value={transactionFilter}
                onChange={(event) => {
                  setTransactionFilter(event.target.value as TransactionFilter);
                  setCurrentPage(1);
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition cursor-pointer focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
              >
                <option value="all">Hili tipu transaksaun</option>
                <option value="deposit">Depositu</option>
                <option value="withdrawal">Levantamentu</option>
              </select>
            </div>

            <button
              type="button"
              onClick={clearFilters}
              disabled={!hasActiveFilters}
              className="rounded-xl border border-slate-200 cursor-pointer bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Fila ba inisiu
            </button>
          </div>
        </div>

        {/* Print heading */}
        <div className="hidden px-5 py-4 print:block">
          <h1 className="text-xl font-bold text-slate-900">
            C-HTM Relatoriu Depositu{" "}
            {selectedMonth === "all" ? "Tinan" : "Mensal"}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Periodu relatoriu: {monthLabel} {selectedYear}
          </p>
          <p className="mt-1 text-sm text-slate-600">
            Total depositu: {formatMoney(summary.deposits)} · Total
            levantamentu: {formatMoney(summary.withdrawals)} · Total Montante:{" "}
            {formatMoney(netAmount)}
          </p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center px-4 py-16 text-center">
            <span className="h-9 w-9 animate-spin rounded-full border-4 border-blue-100 border-t-blue-600" />
            <p className="mt-3 text-sm font-semibold text-slate-700">
              Loading dadus depositu...
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Favor hein oituan, sei generaliza ita-nia relatoriu.
            </p>
          </div>
        ) : error ? (
          <div className="px-4 py-10 text-center">
            <p className="text-sm text-slate-500">
              Labele hatudu transaksaun sira to'o relatóriu karrega ho susesu.
            </p>
          </div>
        ) : filteredDeposits.length === 0 ? (
          <div className="px-4 py-14 text-center sm:px-6">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
              <Icon name="empty" />
            </div>
            <h3 className="mt-4 font-semibold text-slate-900">
              {monthlyDeposits.length === 0
                ? "La iha dadus depositu ba fulan ne'e"
                : "La iha dadus ne'ebe korresponde"}
            </h3>
            <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-slate-500">
              {monthlyDeposits.length === 0
                ? `La iha dadus depositu ka levantamentu ba ${monthLabel} ${selectedYear}. Koko fila fulan ka tinan seluk.`
                : "Koko termu peskiza seluk ka hamoos filtru transasaun sira."}
            </p>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="mt-4 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 cursor-pointer"
              >
                Hamoos filtru
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="divide-y divide-slate-100 md:hidden print:hidden">
              {paginatedDeposits.map((deposit, index) => {
                const withdrawal = isWithdrawal(deposit);
                const memberNumber =
                  deposit.member_number || deposit.member?.member_number || "-";
                const rowNumber = (activePage - 1) * pageSize + index + 1;

                return (
                  <article
                    key={deposit.id}
                    className="p-4 transition hover:bg-blue-50/40"
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-lg font-bold ${
                          withdrawal
                            ? "bg-red-100 text-red-700"
                            : "bg-green-100 text-green-700"
                        }`}
                      >
                        {withdrawal ? "−" : "+"}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs text-slate-400">
                              Nu. {rowNumber}
                            </p>
                            <h3 className="mt-1 break-words font-semibold text-slate-900">
                              {getMemberName(deposit, members)}
                            </h3>
                            <p className="mt-1 text-xs font-medium text-blue-700">
                              {memberNumber}
                            </p>
                          </div>

                          <p
                            className={`break-words text-right text-sm font-bold ${
                              withdrawal ? "text-red-600" : "text-green-700"
                            }`}
                          >
                            {withdrawal ? "−" : "+"}
                            {formatMoney(getAmount(deposit))}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl bg-slate-50 p-3">
                      <MobileField
                        label="Data Depositu"
                        value={formatDate(deposit.deposit_date)}
                      />
                      <MobileField
                        label="Tipu Transaksaun"
                        value={deposit.deposit_type || "Deposit"}
                      />
                      <MobileField
                        label="Montante"
                        value={formatMoney(getAmount(deposit))}
                        color={withdrawal ? "red" : "green"}
                      />
                      <MobileField
                        label="Deskrisaun"
                        value={deposit.description || "-"}
                      />
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="screen-pagination-table hidden w-full overflow-x-auto md:block">
              <table className="w-full min-w-[850px] border-collapse text-left text-sm">
                <thead className="bg-slate-800 text-xs uppercase tracking-wider text-slate-100">
                  <tr>
                    <th className="w-16 whitespace-nowrap px-4 py-4 text-center font-semibold">
                      Nu.
                    </th>
                    <th className="whitespace-nowrap px-4 py-4 font-semibold">
                      Data
                    </th>
                    <th className="whitespace-nowrap px-4 py-4 font-semibold">
                      Numeru Membru
                    </th>
                    <th className="min-w-48 px-4 py-4 font-semibold">Naran</th>
                    <th className="whitespace-nowrap px-4 py-4 font-semibold">
                      Tipu depositu
                    </th>
                    <th className="whitespace-nowrap px-4 py-4 text-right font-semibold">
                      Montante
                    </th>
                    <th className="min-w-48 px-4 py-4 font-semibold">
                      Deskrisaun
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {paginatedDeposits.map((deposit, index) => {
                    const withdrawal = isWithdrawal(deposit);
                    const rowNumber = (activePage - 1) * pageSize + index + 1;

                    return (
                      <tr
                        key={deposit.id}
                        className="transition-colors odd:bg-white even:bg-slate-50/70 hover:bg-blue-50"
                      >
                        <td className="px-4 py-4 text-center tabular-nums text-slate-400">
                          {rowNumber}
                        </td>

                        <td className="whitespace-nowrap px-4 py-4 text-slate-600">
                          {formatDate(deposit.deposit_date)}
                        </td>

                        <td className="whitespace-nowrap px-4 py-4">
                          <span className="inline-flex rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-bold text-blue-800 ring-1 ring-inset ring-blue-100">
                            {deposit.member_number ||
                              deposit.member?.member_number ||
                              "-"}
                          </span>
                        </td>

                        <td className="px-4 py-4 font-semibold text-slate-900">
                          {getMemberName(deposit, members)}
                        </td>

                        <td className="px-4 py-4">
                          <span
                            className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${
                              withdrawal
                                ? "bg-red-50 text-red-700"
                                : "bg-green-50 text-green-700"
                            }`}
                          >
                            {deposit.deposit_type || "Deposit"}
                          </span>
                        </td>

                        <td
                          className={`whitespace-nowrap px-4 py-4 text-right font-bold tabular-nums ${
                            withdrawal ? "text-red-600" : "text-green-700"
                          }`}
                        >
                          {withdrawal ? "−" : "+"}
                          {formatMoney(getAmount(deposit))}
                        </td>

                        <td className="max-w-xs whitespace-normal break-words px-4 py-4 text-slate-500">
                          {deposit.description || "-"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="print-report-table hidden">
              <table className="w-full min-w-[850px] border-collapse text-left text-sm">
                <thead className="bg-slate-800 text-xs uppercase tracking-wider text-slate-100">
                  <tr>
                    <th className="w-16 whitespace-nowrap px-4 py-4 text-center font-semibold">
                      Nu.
                    </th>
                    <th className="whitespace-nowrap px-4 py-4 font-semibold">
                      Data
                    </th>
                    <th className="whitespace-nowrap px-4 py-4 font-semibold">
                      Numeru Membru
                    </th>
                    <th className="min-w-48 px-4 py-4 font-semibold">Naran</th>
                    <th className="whitespace-nowrap px-4 py-4 font-semibold">
                      Tipu depositu
                    </th>
                    <th className="whitespace-nowrap px-4 py-4 text-right font-semibold">
                      Montante
                    </th>
                    <th className="min-w-48 px-4 py-4 font-semibold">
                      Deskrisaun
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredDeposits.map((deposit, index) => {
                    const withdrawal = isWithdrawal(deposit);

                    return (
                      <tr key={deposit.id}>
                        <td className="px-4 py-2 text-center">{index + 1}</td>
                        <td className="whitespace-nowrap px-4 py-2">
                          {formatDate(deposit.deposit_date)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2">
                          {deposit.member_number ||
                            deposit.member?.member_number ||
                            "-"}
                        </td>
                        <td className="px-4 py-2">
                          {getMemberName(deposit, members)}
                        </td>
                        <td className="px-4 py-2">
                          {deposit.deposit_type || "Deposit"}
                        </td>
                        <td
                          className={`whitespace-nowrap px-4 py-2 text-right ${
                            withdrawal ? "text-red-600" : "text-green-700"
                          }`}
                        >
                          {withdrawal ? "−" : "+"}
                          {formatMoney(getAmount(deposit))}
                        </td>
                        <td className="px-4 py-2">
                          {deposit.description || "-"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        <footer className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3.5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between print:hidden">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <p>
              Showing{" "}
              <strong className="text-slate-800">
                {startItem}-{endItem}
              </strong>{" "}
              of{" "}
              <strong className="text-slate-800">
                {filteredDeposits.length}
              </strong>{" "}
              filtered / {monthlyDeposits.length} transactions
            </p>

            {filteredDeposits.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="deposit-page-size" className="font-medium">
                  Rows per page
                </label>
                <select
                  id="deposit-page-size"
                  value={pageSize}
                  onChange={(event) => {
                    setPageSize(Number(event.target.value));
                    setCurrentPage(1);
                  }}
                  className="rounded-lg cursor-pointer border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                >
                  <option value={10}>10</option>
                  <option value={15}>15</option>
                </select>

                <button
                  type="button"
                  onClick={() => setCurrentPage(activePage - 1)}
                  disabled={activePage <= 1}
                  aria-label="Previous page"
                  className="inline-flex cursor-pointer h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="min-w-20 text-center font-semibold text-slate-700">
                  Page {activePage} of {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setCurrentPage(activePage + 1)}
                  disabled={activePage >= totalPages}
                  aria-label="Next page"
                  className="inline-flex cursor-pointer h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex cursor-pointer items-center justify-center gap-2 self-start rounded-lg border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-700 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-50 sm:self-auto"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              aria-hidden="true"
            >
              <path d="M20 7v5h-5M4 17v-5h5" />
              <path d="M5.6 9A7 7 0 0 1 18 6l2 6M4 12l2 6a7 7 0 0 0 12.4-3" />
            </svg>
            Refresh relatoriu
          </button>
        </footer>
      </section>

      <p className="text-center text-xs text-slate-400 print:hidden">
        C-HTM · Relatoriu Depositu · {monthLabel} {selectedYear}
      </p>

      <style>{`
        @media print {
          @page {
            size: landscape;
            margin: 12mm;
          }

          body {
            background: #fff !important;
            color: #111827 !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }

          body * {
            visibility: hidden !important;
          }

          .deposit-report-print,
          .deposit-report-print * {
            visibility: visible !important;
          }

          .deposit-report-print {
            position: absolute !important;
            inset: 0 auto auto 0 !important;
            width: 100% !important;
            min-height: 0 !important;
            padding: 0 !important;
            margin: 0 !important;
            background: #fff !important;
          }

          .deposit-report-print .print\\:hidden {
            display: none !important;
          }

          .deposit-report-print .print\\:block {
            display: block !important;
          }

          .deposit-report-print .md\\:hidden {
            display: none !important;
          }

          .deposit-report-print .screen-pagination-table {
            display: none !important;
          }

          .deposit-report-print .print-report-table {
            display: block !important;
          }

          .deposit-report-print .overflow-hidden,
          .deposit-report-print .overflow-x-auto {
            overflow: visible !important;
          }

          .deposit-report-print section {
            break-inside: auto;
            box-shadow: none !important;
          }

          .deposit-report-print table {
            width: 100% !important;
            min-width: 0 !important;
            table-layout: auto !important;
            font-size: 8pt !important;
          }

          .deposit-report-print th,
          .deposit-report-print td {
            padding: 5px !important;
            overflow-wrap: anywhere !important;
          }

          .deposit-report-print thead {
            display: table-header-group;
          }

          .deposit-report-print tr {
            break-inside: avoid;
          }

          .deposit-report-print .rounded-2xl {
            border-radius: 0 !important;
          }
        }
      `}</style>
    </div>
  );
}

interface SummaryCardProps {
  title: string;
  amount: string;
  color: "green" | "red" | "blue";
  icon: "plus" | "minus" | "wallet";
}

function SummaryCard({ title, amount, color, icon }: SummaryCardProps) {
  const styles = {
    green: {
      iconBox: "bg-green-100 text-green-700",
      amount: "text-green-700",
      border: "border-green-100",
      accent: "bg-green-500",
    },
    red: {
      iconBox: "bg-red-100 text-red-700",
      amount: "text-red-600",
      border: "border-red-100",
      accent: "bg-red-500",
    },
    blue: {
      iconBox: "bg-blue-100 text-blue-700",
      amount: "text-blue-700",
      border: "border-blue-100",
      accent: "bg-blue-500",
    },
  }[color];

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border ${styles.border} bg-white p-4 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md sm:p-5`}
    >
      <div className={`absolute inset-x-0 top-0 h-1 ${styles.accent}`} />

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-slate-500">{title}</p>
          <p
            className={`mt-2 break-words text-2xl font-bold tracking-tight sm:text-3xl ${styles.amount}`}
          >
            {amount}
          </p>
        </div>

        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${styles.iconBox}`}
        >
          {icon === "plus" && (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="h-5 w-5"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 5v14M5 12h14"
              />
            </svg>
          )}

          {icon === "minus" && (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="h-5 w-5"
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14" />
            </svg>
          )}

          {icon === "wallet" && (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              className="h-5 w-5"
              aria-hidden="true"
            >
              <rect x="3" y="5" width="18" height="15" rx="2.5" />
              <path d="M3 9h18M16 14h.01" />
            </svg>
          )}
        </div>
      </div>
    </div>
  );
}

function MobileField({
  label,
  value,
  color = "default",
}: {
  label: string;
  value?: string | null;
  color?: "default" | "green" | "red";
}) {
  const valueColor = {
    default: "text-slate-800",
    green: "text-green-700",
    red: "text-red-600",
  }[color];

  return (
    <div className="min-w-0">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`mt-0.5 break-words text-sm font-semibold ${valueColor}`}>
        {value || "-"}
      </p>
    </div>
  );
}
