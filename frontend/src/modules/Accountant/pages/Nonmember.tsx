import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  //type FormEvent,
  type ReactNode,
} from "react";
import * as XLSX from "xlsx";
import {
  Users,
  //UserPlus,
  Search,
  Download,
  ChevronDown,
  RefreshCw,
  //Edit2,
  //Trash2,
  CheckCircle,
  FileText,
  Printer,
  FileSpreadsheet,
  FileBarChart,
  UserMinus,
  Sparkles,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import api from "../../../services/api";

type Gender = "Male" | "Female";
type ModalType = "success" | "error" | "confirm";

interface NonMember {
  id: number;
  non_member_number: string;
  full_name: string;
  gender: Gender;
  id_card_number: string;
  phone_number: string;
  address: string;
  employer: string;
  work_location: string;
  loans_count?: number;
  loans?: unknown[];
}

interface Loan {
  non_member_number?: string | null;
}

// interface NonMemberForm {
//   non_member_number: string;
//   full_name: string;
//   gender: Gender;
//   id_card_number: string;
//   phone_number: string;
//   address: string;
//   employer: string;
//   work_location: string;
// }

// const emptyForm: NonMemberForm = {
//   non_member_number: "",
//   full_name: "",
//   gender: "Male",
//   id_card_number: "",
//   phone_number: "",
//   address: "",
//   employer: "",
//   work_location: "",
// };

// const inputClass =
//   "mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-100";

//const labelClass = "block text-sm font-semibold text-slate-700";

const reportHeaders = [
  "No.",
  "Non-Member Number",
  "Full Name",
  "Gender",
  "ID Card Number",
  "Phone Number",
  "Address",
  "Employer",
  "Work Location",
  "Total Loans",
] as const;

type ReportHeader = (typeof reportHeaders)[number];

interface ReportRow {
  "No.": number;
  "Non-Member Number": string;
  "Full Name": string;
  Gender: string;
  "ID Card Number": string;
  "Phone Number": string;
  Address: string;
  Employer: string;
  "Work Location": string;
  "Total Loans": number;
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

function dateStamp(): string {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function getLoanCount(nonMember: NonMember): number {
  return nonMember.loans_count ?? nonMember.loans?.length ?? 0;
}

function reportRows(nonMembers: NonMember[]): ReportRow[] {
  return nonMembers.map((nonMember, index) => ({
    "No.": index + 1,
    "Non-Member Number": nonMember.non_member_number || "",
    "Full Name": nonMember.full_name || "",
    Gender: nonMember.gender || "",
    "ID Card Number": nonMember.id_card_number || "",
    "Phone Number": nonMember.phone_number || "",
    Address: nonMember.address || "",
    Employer: nonMember.employer || "",
    "Work Location": nonMember.work_location || "",
    "Total Loans": getLoanCount(nonMember),
  }));
}

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();

  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function NonMember() {
  const [nonMembers, setNonMembers] = useState<NonMember[]>([]);
  const [loading, setLoading] = useState(true);
  // const [saving, setSaving] = useState(false);
  // const [deleting, setDeleting] = useState(false);

  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  // const [showForm, setShowForm] = useState(false);
  // const [editingNonMember, setEditingNonMember] = useState<NonMember | null>(
  //   null,
  // );
  //const [form, setForm] = useState<NonMemberForm>({ ...emptyForm });

  const [modal, setModal] = useState<ModalType | null>(null);
  const [message, setMessage] = useState("");
  // const [selectedNonMember, setSelectedNonMember] = useState<NonMember | null>(
  //   null,
  // );
  const [exportOpen, setExportOpen] = useState(false);

  const fetchNonMembers = useCallback(async () => {
    setLoading(true);

    try {
      const [nonMembersResponse, loansResponse] = await Promise.all([
        api.get("/nonmembers"),
        api.get("/loans"),
      ]);
      const rows = getResponseData<NonMember>(nonMembersResponse);
      const loans = getResponseData<Loan>(loansResponse);

      if (!rows || !loans) {
        throw new Error(
          "Invalid non-member or loan data received from the server.",
        );
      }

      const loanCounts = new Map<string, number>();
      loans.forEach((loan) => {
        const borrowerNumber = loan.non_member_number?.trim();
        if (borrowerNumber) {
          loanCounts.set(
            borrowerNumber,
            (loanCounts.get(borrowerNumber) ?? 0) + 1,
          );
        }
      });

      setNonMembers(
        rows.map((nonMember) => ({
          ...nonMember,
          loans_count: loanCounts.get(nonMember.non_member_number.trim()) ?? 0,
        })),
      );
    } catch (error) {
      setMessage(getErrorMessage(error));
      setModal("error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchNonMembers();
  }, [fetchNonMembers]);

  const filteredNonMembers = useMemo(() => {
    const keyword = search.toLowerCase().trim();

    if (!keyword) return nonMembers;

    return nonMembers.filter((nonMember) =>
      [
        nonMember.non_member_number,
        nonMember.full_name,
        nonMember.gender,
        nonMember.id_card_number,
        nonMember.phone_number,
        nonMember.employer,
        nonMember.work_location,
        nonMember.address,
      ].some((value) =>
        String(value ?? "")
          .toLowerCase()
          .includes(keyword),
      ),
    );
  }, [nonMembers, search]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredNonMembers.length / pageSize),
  );
  const activePage = Math.min(currentPage, totalPages);
  const paginatedNonMembers = useMemo(() => {
    const startIndex = (activePage - 1) * pageSize;

    return filteredNonMembers.slice(startIndex, startIndex + pageSize);
  }, [filteredNonMembers, activePage, pageSize]);
  const startItem =
    filteredNonMembers.length === 0 ? 0 : (activePage - 1) * pageSize + 1;
  const endItem = Math.min(activePage * pageSize, filteredNonMembers.length);

  const nonMembersWithLoans = useMemo(
    () => nonMembers.filter((nonMember) => getLoanCount(nonMember) > 0).length,
    [nonMembers],
  );

  const nonMembersWithoutLoans = nonMembers.length - nonMembersWithLoans;

  // const openCreateForm = () => {
  //   setEditingNonMember(null);
  //   setForm({ ...emptyForm });
  //   setShowForm(true);
  // };

  // const openEditForm = (nonMember: NonMember) => {
  //   setEditingNonMember(nonMember);

  //   setForm({
  //     non_member_number: nonMember.non_member_number ?? "",
  //     full_name: nonMember.full_name ?? "",
  //     gender: nonMember.gender ?? "Male",
  //     id_card_number: nonMember.id_card_number ?? "",
  //     phone_number: nonMember.phone_number ?? "",
  //     address: nonMember.address ?? "",
  //     employer: nonMember.employer ?? "",
  //     work_location: nonMember.work_location ?? "",
  //   });

  //   setShowForm(true);
  // };

  // const closeForm = () => {
  //   if (saving) return;

  //   setShowForm(false);
  //   setEditingNonMember(null);
  //   setForm({ ...emptyForm });
  // };

  // const updateField = <K extends keyof NonMemberForm>(
  //   field: K,
  //   value: NonMemberForm[K],
  // ) => {
  //   setForm((previous) => ({
  //     ...previous,
  //     [field]: value,
  //   }));
  // };

  // const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
  //   event.preventDefault();
  //   if (saving) return;

  //   setSaving(true);

  //   try {
  //     const response = editingNonMember
  //       ? await api.put(`/nonmembers/${editingNonMember.id}`, form)
  //       : await api.post("/nonmembers", form);

  //     setMessage(
  //       response.data?.message ||
  //         (editingNonMember
  //           ? "Dadus hadia ho susesu."
  //           : "Dadus aumenta ho susesu."),
  //     );

  //     setShowForm(false);
  //     setEditingNonMember(null);
  //     setForm({ ...emptyForm });
  //     setModal("success");

  //     await fetchNonMembers();
  //   } catch (error) {
  //     setMessage(getErrorMessage(error));
  //     setModal("error");
  //   } finally {
  //     setSaving(false);
  //   }
  // };

  // const confirmDelete = (nonMember: NonMember) => {
  //   setSelectedNonMember(nonMember);
  //   setMessage(
  //     `Ita-boot hakarak duni atu hamoos dadus "${nonMember.full_name}"? Dadus ne'e sei hamoos permanente.`,
  //   );
  //   setModal("confirm");
  // };

  // const handleDelete = async () => {
  //   if (!selectedNonMember || deleting) return;

  //   setDeleting(true);

  //   try {
  //     const response = await api.delete(`/nonmembers/${selectedNonMember.id}`);

  //     setMessage(response.data?.message || "Non-member deleted successfully.");
  //     setModal("success");
  //     setSelectedNonMember(null);

  //     await fetchNonMembers();
  //   } catch (error) {
  //     setMessage(getErrorMessage(error));
  //     setModal("error");
  //     setSelectedNonMember(null);
  //   } finally {
  //     setDeleting(false);
  //   }
  // };

  // const closeModal = () => {
  //   if (deleting) return;

  //   setModal(null);
  //   setMessage("");
  //   setSelectedNonMember(null);
  // };

  const closeExportMenu = () => setExportOpen(false);

  const exportExcel = () => {
    if (!filteredNonMembers.length) return;

    const worksheet = XLSX.utils.json_to_sheet(reportRows(filteredNonMembers));

    worksheet["!cols"] = [
      { wch: 7 },
      { wch: 20 },
      { wch: 28 },
      { wch: 12 },
      { wch: 20 },
      { wch: 18 },
      { wch: 32 },
      { wch: 24 },
      { wch: 24 },
      { wch: 12 },
    ];

    worksheet["!autofilter"] = {
      ref: XLSX.utils.encode_range({
        s: { r: 0, c: 0 },
        e: { r: filteredNonMembers.length, c: reportHeaders.length - 1 },
      }),
    };

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Non-Members");
    XLSX.writeFile(workbook, `CHTM_NonMember_Report_${dateStamp()}.xlsx`);

    closeExportMenu();
  };

  const exportCSV = () => {
    if (!filteredNonMembers.length) return;

    const worksheet = XLSX.utils.json_to_sheet(reportRows(filteredNonMembers));
    const csv = XLSX.utils.sheet_to_csv(worksheet);

    downloadBlob(
      new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" }),
      `CHTM_NonMember_Report_${dateStamp()}.csv`,
    );

    closeExportMenu();
  };

  const exportWord = () => {
    if (!filteredNonMembers.length) return;

    const rows = reportRows(filteredNonMembers);

    const tableHeader = reportHeaders
      .map((header) => `<th>${escapeHtml(header)}</th>`)
      .join("");

    const tableRows = rows
      .map(
        (row) =>
          `<tr>${reportHeaders
            .map(
              (header: ReportHeader) => `<td>${escapeHtml(row[header])}</td>`,
            )
            .join("")}</tr>`,
      )
      .join("");

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>CHTM Non-Member Report</title>
        <style>
          body { font-family: Arial, sans-serif; color: #1e293b; }
          h1 { color: #1e3a8a; margin-bottom: 5px; }
          p { color: #64748b; font-size: 10pt; }
          table { width: 100%; border-collapse: collapse; font-size: 8pt; }
          th { background: #1e293b; color: white; }
          th, td { border: 1px solid #cbd5e1; padding: 6px; text-align: left; }
          tr:nth-child(even) { background: #f1f5f9; }
          @page { size: landscape; margin: 1.2cm; }
        </style>
      </head>
      <body>
        <h1>Relatoriu Non-Membru</h1>
        <p>Generaliza iha: ${escapeHtml(dateStamp())}</p>
        <p>Total non-membru iha relatoriu: ${filteredNonMembers.length}</p>
        <table>
          <thead><tr>${tableHeader}</tr></thead>
          <tbody>${tableRows}</tbody>
        </table>
      </body>
      </html>
    `;

    downloadBlob(
      new Blob(["\uFEFF", html], {
        type: "application/msword;charset=utf-8;",
      }),
      `CHTM_NonMember_Report_${dateStamp()}.doc`,
    );

    closeExportMenu();
  };

  const printReport = () => {
    closeExportMenu();
    window.print();
  };

  return (
    <div className="nonmember-report-print min-h-full space-y-6 bg-gradient-to-br from-slate-50 via-orange-50/30 to-amber-50/40 p-3 sm:p-5 lg:p-6">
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
              <UserMinus className="h-8 w-8 text-white" strokeWidth={2} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-3xl font-bold text-white sm:text-4xl">
                  Non-Membru
                </h1>
                <Sparkles className="h-6 w-6 animate-pulse text-yellow-300" />
              </div>
              <p className="mt-2 text-base text-blue-100">
                Jestaun kompletu non-membru kooperativa C-HTM
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-blue-100">
                <span className="flex items-center gap-1.5">
                  <div className="h-2 w-2 animate-pulse rounded-full bg-green-400" />
                  {nonMembersWithLoans} Ho emprestimu
                </span>
                <span className="text-blue-200">•</span>
                <span>{nonMembersWithoutLoans} La empresta</span>
                <span className="text-blue-200">•</span>
                <span>{nonMembers.length} Total</span>
              </div>
            </div>
          </div>

          {/* <button
            type="button"
            onClick={openCreateForm}
            className="group inline-flex items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-semibold text-blue-600 shadow-lg transition hover:scale-105 hover:bg-blue-50 hover:shadow-xl active:scale-100 cursor-pointer"
          >
            <UserPlus
              className="h-5 w-5 transition group-hover:rotate-12"
              strokeWidth={2}
            />
            Aumenta Non-Membru Foun
          </button> */}
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 print:hidden">
        <SummaryCard
          title="Total Non-Membru"
          value={nonMembers.length}
          color="blue"
          icon={<Users className="h-6 w-6" strokeWidth={2} />}
          delay="0"
        />
        <SummaryCard
          title="Total non-membru ne'ebe empresta"
          value={nonMembersWithLoans}
          color="green"
          icon={<CheckCircle className="h-6 w-6" strokeWidth={2} />}
          delay="100"
        />
        <SummaryCard
          title="Total non-membru la empresta"
          value={nonMembersWithoutLoans}
          color="gray"
          icon={<UserMinus className="h-6 w-6" strokeWidth={2} />}
          delay="200"
        />
      </div>

      {/* Registry table */}
      <section
        className="animate-fade-in-up overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-lg backdrop-blur-xl transition-all duration-300 hover:shadow-xl"
        style={{ animationDelay: "300ms" }}
      >
        <div className="border-b border-slate-200 bg-gradient-to-r from-white to-blue-50/50 p-4 sm:p-5 print:hidden">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold tracking-tight text-slate-900">
                  Lista Non-Membru
                </h2>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-blue-500 to-indigo-500 px-3 py-1 text-xs font-bold text-white shadow-sm">
                  <Users className="h-3 w-3" strokeWidth={2} />
                  {filteredNonMembers.length}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="group relative w-full sm:w-72">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400 transition group-focus-within:text-blue-500">
                  <Search className="h-5 w-5" strokeWidth={2} />
                </span>
                <input
                  type="search"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Buka non-membru..."
                  aria-label="Search non-members"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pl-10 pr-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100 cursor-text"
                />
              </div>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setExportOpen((open) => !open)}
                  disabled={loading || filteredNonMembers.length === 0}
                  aria-expanded={exportOpen}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-200 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto cursor-pointer"
                >
                  <Download className="h-5 w-5" strokeWidth={2} />
                  Export
                  <ChevronDown
                    className={`h-4 w-4 transition ${exportOpen ? "rotate-180" : ""}`}
                    strokeWidth={2}
                  />
                </button>

                {exportOpen && (
                  <>
                    <button
                      type="button"
                      aria-label="Close export menu"
                      className="fixed inset-0 z-10 cursor-default"
                      onClick={closeExportMenu}
                    />
                    <div className="absolute right-0 z-20 mt-2 w-64 overflow-hidden rounded-2xl border border-slate-200 bg-white/95 p-2 shadow-2xl backdrop-blur-xl">
                      <ExportOption
                        icon={<Printer className="h-5 w-5" strokeWidth={2} />}
                        title="Print"
                        description="Print-ready report"
                        color="slate"
                        onClick={printReport}
                      />
                      <ExportOption
                        icon={
                          <FileSpreadsheet
                            className="h-5 w-5"
                            strokeWidth={2}
                          />
                        }
                        title="Excel"
                        description="Download .xlsx file"
                        color="green"
                        onClick={exportExcel}
                      />
                      <ExportOption
                        icon={<FileText className="h-5 w-5" strokeWidth={2} />}
                        title="Word"
                        description="Download .doc file"
                        color="blue"
                        onClick={exportWord}
                      />
                      <ExportOption
                        icon={
                          <FileBarChart className="h-5 w-5" strokeWidth={2} />
                        }
                        title="CSV"
                        description="Download .csv file"
                        color="purple"
                        onClick={exportCSV}
                      />
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
            <span className="inline-flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-green-500" />
              Ema ne'ebe empresta:{" "}
              <strong className="text-slate-800">{nonMembersWithLoans}</strong>
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-slate-400" />
              La empresta:{" "}
              <strong className="text-slate-800">
                {nonMembersWithoutLoans}
              </strong>
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-blue-500" />
              Fo sai dadus:{" "}
              <strong className="text-slate-800">
                {filteredNonMembers.length}
              </strong>{" "}
              husi {nonMembers.length}
            </span>
          </div>
        </div>

        {/* Print heading */}
        <div className="hidden px-5 py-4 print:block">
          <h1 className="text-xl font-bold text-slate-900">
            C-HTM Relatoriu Non-Membru
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Generaliza iha {dateStamp()} · {filteredNonMembers.length}{" "}
            non-members
          </p>
          {search.trim() && (
            <p className="mt-1 text-sm text-slate-600">
              Search filter: {search}
            </p>
          )}
        </div>

        {/* Loading and empty states */}
        {loading ? (
          <div className="flex flex-col items-center justify-center px-4 py-16 text-center">
            <span className="h-9 w-9 animate-spin rounded-full border-4 border-blue-100 border-t-blue-600" />
            <p className="mt-3 text-sm font-medium text-slate-700">
              Loading non-membru
            </p>
          </div>
        ) : filteredNonMembers.length === 0 ? (
          <div className="px-4 py-16 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
              <Users className="h-10 w-10" strokeWidth={1.5} />
            </div>
            <h3 className="mt-4 font-semibold text-slate-900">
              {search.trim()
                ? "Laiha dadus non-membru ne'ebe korresponde"
                : "Laiha non-membru ne'ebe rejista"}
            </h3>
            {/* <p className="mx-auto mt-1 max-w-sm text-sm leading-6 text-slate-500">
              {search.trim()
                ? "La iha dadus non-membru ne'ebe korresponde ba ita-nia buka. Koko naran, numeru telfone..."
                : "Aumenta non-membru ida atu hahu jere ita nia dadus."}
            </p> */}
            {search.trim() && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setCurrentPage(1);
                }}
                className="mt-4 rounded-lg px-3 py-2 text-sm font-semibold text-blue-700 transition hover:bg-blue-50"
              >
                Hamoos Search Filter
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile cards */}
            <div className="divide-y divide-slate-100 md:hidden print:hidden">
              {paginatedNonMembers.map((nonMember, index) => (
                <article
                  key={nonMember.id}
                  className="p-4 transition hover:bg-blue-50/40"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-base font-bold text-blue-700">
                      {nonMember.full_name?.trim().charAt(0).toUpperCase() ||
                        "N"}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="mb-1 text-xs text-slate-400">
                            Nu. {(activePage - 1) * pageSize + index + 1}
                          </p>
                          <h3 className="break-words font-semibold text-slate-900">
                            {nonMember.full_name || "-"}
                          </h3>
                          <p className="mt-1 text-xs font-medium text-blue-700">
                            {nonMember.non_member_number || "-"}
                          </p>
                        </div>
                        <span className="rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-bold text-blue-700">
                          Empresta: {getLoanCount(nonMember)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4 rounded-xl bg-slate-50 p-3">
                    <MobileField
                      label="Numeru telfone"
                      value={nonMember.phone_number}
                    />
                    <MobileField label="Jeneru" value={nonMember.gender} />
                    <MobileField
                      label="BI / ELEITORAL"
                      value={nonMember.id_card_number}
                    />
                    <MobileField
                      label="Instituisaun"
                      value={nonMember.employer}
                    />
                    <MobileField
                      label="Fatin servisu"
                      value={nonMember.work_location}
                    />
                    <MobileField label="Hela-fatin" value={nonMember.address} />
                  </div>

                  {/* <div className="mt-3 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => openEditForm(nonMember)}
                      aria-label={`Edit ${nonMember.full_name}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-50 cursor-pointer"
                    >
                      <Edit2 className="h-4 w-4" strokeWidth={2} />
                      Hadia
                    </button>
                    <button
                      type="button"
                      onClick={() => confirmDelete(nonMember)}
                      aria-label={`Delete ${nonMember.full_name}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={2} />
                      Hamoos
                    </button>
                  </div> */}
                </article>
              ))}
            </div>

            {/* Desktop table */}
            <div className="hidden w-full overflow-x-auto md:block">
              <table className="w-full min-w-[1150px] border-collapse text-left text-sm">
                <thead className="bg-slate-800 text-xs uppercase tracking-wider text-slate-100">
                  <tr>
                    <th className="w-16 whitespace-nowrap px-4 py-4 text-center font-semibold">
                      Nu.
                    </th>
                    <th className="whitespace-nowrap px-4 py-4 font-semibold">
                      Numeru Non-Membru
                    </th>
                    <th className="min-w-52 px-4 py-4 font-semibold">
                      Naran Kompletu
                    </th>
                    <th className="whitespace-nowrap px-4 py-4 font-semibold">
                      BI / ELEITORAL
                    </th>
                    <th className="whitespace-nowrap px-4 py-4 font-semibold">
                      Numeru telfone
                    </th>
                    <th className="min-w-40 px-4 py-4 font-semibold">
                      Hela-fatin
                    </th>
                    <th className="min-w-36 px-4 py-4 font-semibold">
                      Instituisaun
                    </th>
                    <th className="min-w-36 px-4 py-4 font-semibold">
                      Fatin servisu
                    </th>
                    <th className="whitespace-nowrap px-4 py-4 text-center font-semibold">
                      Emprestimu
                    </th>
                    {/* <th className="sticky right-0 z-10 whitespace-nowrap bg-slate-800 px-4 py-4 text-center font-semibold print:hidden">
                      Aksaun
                    </th> */}
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {paginatedNonMembers.map((nonMember, index) => (
                    <tr
                      key={nonMember.id}
                      className="group transition-colors odd:bg-white even:bg-slate-50/70 hover:bg-blue-50"
                    >
                      <td className="px-4 py-4 text-center tabular-nums text-slate-400">
                        {(activePage - 1) * pageSize + index + 1}
                      </td>

                      <td className="whitespace-nowrap px-4 py-4">
                        <span className="inline-flex rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-bold text-blue-800 ring-1 ring-inset ring-blue-100">
                          {nonMember.non_member_number || "-"}
                        </span>
                      </td>

                      <td className="px-4 py-4">
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 font-bold text-slate-600 transition group-hover:bg-blue-100 group-hover:text-blue-700">
                            {nonMember.full_name
                              ?.trim()
                              .charAt(0)
                              .toUpperCase() || "N"}
                          </div>
                          <div className="min-w-0">
                            <p className="break-words font-semibold text-slate-900">
                              {nonMember.full_name || "-"}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              {nonMember.gender || "-"}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-4 py-4 text-slate-600">
                        {nonMember.id_card_number || "-"}
                      </td>

                      <td className="whitespace-nowrap px-4 py-4 text-slate-600">
                        {nonMember.phone_number || "-"}
                      </td>

                      <td className="max-w-56 whitespace-normal break-words px-4 py-4 text-slate-600">
                        {nonMember.address || "-"}
                      </td>

                      <td className="max-w-48 whitespace-normal break-words px-4 py-4 text-slate-600">
                        {nonMember.employer || "-"}
                      </td>

                      <td className="max-w-48 whitespace-normal break-words px-4 py-4 text-slate-600">
                        {nonMember.work_location || "-"}
                      </td>

                      <td className="px-4 py-4 text-center">
                        <span className="inline-flex min-w-9 items-center justify-center rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-bold tabular-nums text-blue-700">
                          {getLoanCount(nonMember)}
                        </span>
                      </td>

                      {/* <td className="sticky right-0 bg-white/95 px-3 py-4 text-center shadow-[-8px_0_12px_-12px_rgba(15,23,42,0.5)] group-hover:bg-blue-50 print:hidden">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditForm(nonMember)}
                            title="Hadia dadus"
                            aria-label={`Edit ${nonMember.full_name}`}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-blue-100 bg-white text-blue-700 transition hover:border-blue-300 hover:bg-blue-600 hover:text-white focus:outline-none focus:ring-4 focus:ring-blue-100 cursor-pointer"
                          >
                            <Edit2 className="h-4 w-4" strokeWidth={2} />
                          </button>
                          <button
                            type="button"
                            onClick={() => confirmDelete(nonMember)}
                            title="Hamoos dadus"
                            aria-label={`Delete ${nonMember.full_name}`}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-red-100 bg-white text-red-600 transition hover:border-red-300 hover:bg-red-600 hover:text-white focus:outline-none focus:ring-4 focus:ring-red-100 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" strokeWidth={2} />
                          </button>
                        </div>
                      </td> */}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* Table footer */}
        <footer className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3.5 text-xs text-slate-500 lg:flex-row lg:items-center lg:justify-between print:hidden">
          <p>
            Fo sai dadus{" "}
            <strong className="text-slate-800">
              {filteredNonMembers.length}
            </strong>{" "}
            husi <strong className="text-slate-800">{nonMembers.length}</strong>{" "}
            non-membru
          </p>

          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between lg:justify-end">
            <div className="flex flex-wrap items-center gap-3">
              <label
                htmlFor="nonmember-page-size"
                className="font-medium text-slate-600"
              >
                Rows per page
              </label>
              <select
                id="nonmember-page-size"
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
                  {filteredNonMembers.length}
                </strong>
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 sm:justify-end">
              <button
                type="button"
                onClick={() => setCurrentPage(Math.max(1, activePage - 1))}
                disabled={activePage === 1 || loading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-700 shadow-sm transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" strokeWidth={2} />
                Previous
              </button>
              <span className="whitespace-nowrap rounded-lg bg-white px-3 py-2 font-medium text-slate-600">
                Page <strong className="text-slate-900">{activePage}</strong> of{" "}
                <strong className="text-slate-900">{totalPages}</strong>
              </span>
              <button
                type="button"
                onClick={() =>
                  setCurrentPage(Math.min(totalPages, activePage + 1))
                }
                disabled={activePage >= totalPages || loading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-700 shadow-sm transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
                <ChevronRight className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>

            <button
              type="button"
              onClick={() => void fetchNonMembers()}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 self-start rounded-lg border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-700 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-50 sm:self-auto cursor-pointer"
            >
              <RefreshCw
                className={`h-4 w-4 transition ${loading ? "animate-spin" : "group-hover:rotate-180"}`}
                strokeWidth={2}
              />
              Refresh listaa
            </button>
          </div>
        </footer>
      </section>

      {/* Create / Edit modal */}
      {/* {showForm && (
        <div className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-slate-950/60 p-3 backdrop-blur-sm sm:p-5 print:hidden">
          <div className="my-auto w-full max-w-3xl overflow-hidden rounded-2xl border border-white/20 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-4 sm:px-6">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {editingNonMember
                    ? "Hadia dadus non-membru"
                    : "Aumenta dadus foun"}
                </h2>
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={closeForm}
                aria-label="Close form"
                className="rounded-xl p-2 text-2xl leading-none text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50 cursor-pointer"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="grid max-h-[65vh] grid-cols-1 gap-4 overflow-y-auto p-4 sm:grid-cols-2 sm:p-6">
                <FormField label="Numeru non-membru" required>
                  <input
                    required
                    maxLength={255}
                    value={form.non_member_number}
                    disabled={!!editingNonMember}
                    onChange={(event) =>
                      updateField("non_member_number", event.target.value)
                    }
                    placeholder="Hatama numeru non-membru"
                    className={inputClass}
                  />
                  {editingNonMember && (
                    <p className="mt-1 text-xs text-slate-500">
                      Numeru ne'e labele muda
                    </p>
                  )}
                </FormField>

                <FormField label="Naran Kompletu" required>
                  <input
                    required
                    maxLength={255}
                    value={form.full_name}
                    onChange={(event) =>
                      updateField("full_name", event.target.value)
                    }
                    placeholder="Hatama naran kompletu"
                    className={inputClass}
                  />
                </FormField>

                <FormField label="Jeneru" required>
                  <select
                    required
                    value={form.gender}
                    onChange={(event) =>
                      updateField("gender", event.target.value as Gender)
                    }
                    className={inputClass}
                  >
                    <option value="Male">Mane</option>
                    <option value="Female">Feto</option>
                  </select>
                </FormField>

                <FormField label="Kartaun BI / ELEITORAL" required>
                  <input
                    required
                    maxLength={255}
                    value={form.id_card_number}
                    onChange={(event) =>
                      updateField("id_card_number", event.target.value)
                    }
                    placeholder="Hatama numeru kartaun BI/ELEITORAL"
                    className={inputClass}
                  />
                </FormField>

                <FormField label="Numeru telfone" required>
                  <input
                    required
                    maxLength={255}
                    value={form.phone_number}
                    onChange={(event) =>
                      updateField("phone_number", event.target.value)
                    }
                    placeholder="Hatama numeru telfone"
                    className={inputClass}
                  />
                </FormField>

                <FormField label="Instituisaun" required>
                  <input
                    required
                    maxLength={255}
                    value={form.employer}
                    onChange={(event) =>
                      updateField("employer", event.target.value)
                    }
                    placeholder="Hatama instituisaun nia naran"
                    className={inputClass}
                  />
                </FormField>

                <FormField label="Servisu Fatin" required>
                  <input
                    required
                    maxLength={255}
                    value={form.work_location}
                    onChange={(event) =>
                      updateField("work_location", event.target.value)
                    }
                    placeholder="Hatama servisu fatin (distrito)"
                    className={inputClass}
                  />
                </FormField>

                <div className="sm:col-span-2">
                  <label className={labelClass}>
                    Hela-fatin <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    required
                    maxLength={255}
                    rows={3}
                    value={form.address}
                    onChange={(event) =>
                      updateField("address", event.target.value)
                    }
                    placeholder="Hatama fatin hela"
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="flex flex-col-reverse gap-3 border-t border-slate-200 bg-slate-50/70 px-4 py-4 sm:flex-row sm:justify-end sm:px-6">
                <button
                  type="button"
                  onClick={closeForm}
                  disabled={saving}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                >
                  Kansela
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-200 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                >
                  {saving && <Spinner />}
                  {saving
                    ? "Rai dadus..."
                    : editingNonMember
                      ? "Atualiza dadus "
                      : "Rai dadus"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )} */}

      {/* Confirmation and feedback modal */}
      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm print:hidden">
          <div className="w-full max-w-md rounded-2xl border border-slate-100 bg-white p-5 shadow-2xl sm:p-6">
            <div className="flex items-start gap-4">
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${
                  modal === "success"
                    ? "bg-green-100 text-green-700"
                    : modal === "confirm"
                      ? "bg-amber-100 text-amber-700"
                      : "bg-red-100 text-red-700"
                }`}
              >
                <Icon name={modal === "success" ? "check" : "warning"} />
              </div>

              <div className="min-w-0 flex-1">
                <h3 className="font-bold text-slate-900">
                  {modal === "success"
                    ? "Success"
                    : modal === "confirm"
                      ? "Konfirma hamoos"
                      : "Akontese Erru ruma. Koko fila-fali!"}
                </h3>
                <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-600">
                  {message}
                </p>
              </div>
            </div>

            {/* <div className="mt-6 flex flex-col-reverse justify-end gap-3 sm:flex-row">
              {modal === "confirm" ? (
                <>
                  <button
                    type="button"
                    onClick={closeModal}
                    disabled={deleting}
                    className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                  >
                    Kansela
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete()}
                    disabled={deleting}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 focus:outline-none focus:ring-4 focus:ring-red-200 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                  >
                    {deleting && <Spinner />}
                    {deleting ? "Hamoos..." : "Konfirma"}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={closeModal}
                  className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-200"
                >
                  OK
                </button>
              )}
            </div> */}
          </div>
        </div>
      )}

      {/* Print styling */}
      <style>{`
        @media print {
          @page {
            size: landscape;
            margin: 10mm;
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

          .nonmember-report-print,
          .nonmember-report-print * {
            visibility: visible !important;
          }

          .nonmember-report-print {
            position: absolute !important;
            inset: 0 auto auto 0 !important;
            width: 100% !important;
            min-height: 0 !important;
            padding: 0 !important;
            margin: 0 !important;
            background: #fff !important;
          }

          .nonmember-report-print .print\\:hidden {
            display: none !important;
          }

          .nonmember-report-print .print\\:block {
            display: block !important;
          }

          .nonmember-report-print .md\\:hidden {
            display: none !important;
          }

          .nonmember-report-print .overflow-hidden,
          .nonmember-report-print .overflow-x-auto {
            overflow: visible !important;
          }

          .nonmember-report-print table {
            width: 100% !important;
            min-width: 0 !important;
            table-layout: auto !important;
            font-size: 7pt !important;
          }

          .nonmember-report-print th,
          .nonmember-report-print td {
            padding: 4px !important;
            overflow-wrap: anywhere !important;
          }

          .nonmember-report-print thead {
            display: table-header-group;
          }

          .nonmember-report-print tr {
            break-inside: avoid;
          }

          .nonmember-report-print section {
            border: none !important;
            box-shadow: none !important;
          }

          .nonmember-report-print .rounded-2xl {
            border-radius: 0 !important;
          }
        }
      `}</style>
    </div>
  );
}

function SummaryCard({
  title,
  value,
  color,
  icon,
  delay,
}: {
  title: string;
  value: number;
  color: "blue" | "green" | "gray";
  icon: ReactNode;
  delay: string;
}) {
  const colors = {
    blue: {
      iconBox: "bg-gradient-to-br from-blue-100 to-indigo-100 text-blue-700",
      number: "text-blue-700",
      border: "border-blue-100",
      accent: "bg-gradient-to-r from-blue-500 to-indigo-500",
    },
    green: {
      iconBox: "bg-gradient-to-br from-green-100 to-emerald-100 text-green-700",
      number: "text-green-700",
      border: "border-green-100",
      accent: "bg-gradient-to-r from-green-500 to-emerald-500",
    },
    gray: {
      iconBox: "bg-gradient-to-br from-slate-100 to-slate-200 text-slate-600",
      number: "text-slate-800",
      border: "border-slate-200",
      accent: "bg-gradient-to-r from-slate-400 to-slate-500",
    },
  }[color];

  return (
    <div
      className={`animate-fade-in-up relative overflow-hidden rounded-2xl border ${colors.border} bg-white p-4 shadow-lg backdrop-blur-xl transition-all duration-300 hover:-translate-y-1 hover:shadow-xl sm:p-5`}
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className={`absolute inset-x-0 top-0 h-1 ${colors.accent}`} />
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-slate-500">{title}</p>
          <p
            className={`mt-2 text-3xl font-bold tracking-tight ${colors.number}`}
          >
            {value.toLocaleString()}
          </p>
        </div>
        <div
          className={`flex h-12 w-12 items-center justify-center rounded-xl shadow-sm ${colors.iconBox}`}
        >
          {icon}
        </div>
      </div>
    </div>
  );
}

function MobileField({
  label,
  value,
}: {
  label: string;
  value?: string | null;
}) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-0.5 break-words text-sm font-medium text-slate-800">
        {value || "-"}
      </p>
    </div>
  );
}

// function FormField({
//   label,
//   required,
//   children,
// }: {
//   label: string;
//   required?: boolean;
//   children: ReactNode;
// }) {
//   return (
//     <div>
//       <label className={labelClass}>
//         {label} {required && <span className="text-red-500">*</span>}
//       </label>
//       {children}
//     </div>
//   );
// }

function ExportOption({
  icon,
  title,
  description,
  color,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  color: "slate" | "green" | "blue" | "purple";
  onClick: () => void;
}) {
  const colors = {
    slate:
      "bg-gradient-to-br from-slate-100 to-slate-200 text-slate-700 group-hover:from-slate-200 group-hover:to-slate-300",
    green:
      "bg-gradient-to-br from-green-100 to-emerald-100 text-green-700 group-hover:from-green-200 group-hover:to-emerald-200",
    blue: "bg-gradient-to-br from-blue-100 to-indigo-100 text-blue-700 group-hover:from-blue-200 group-hover:to-indigo-200",
    purple:
      "bg-gradient-to-br from-purple-100 to-fuchsia-100 text-purple-700 group-hover:from-purple-200 group-hover:to-fuchsia-200",
  };

  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition hover:bg-gradient-to-r hover:from-slate-50 hover:to-blue-50/30 hover:scale-[1.02] focus:outline-none focus:ring-2 focus:ring-blue-200"
    >
      <span
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl shadow-sm transition ${colors[color]}`}
      >
        {icon}
      </span>
      <span>
        <span className="block text-sm font-semibold text-slate-900">
          {title}
        </span>
        <span className="mt-0.5 block text-xs text-slate-500">
          {description}
        </span>
      </span>
    </button>
  );
}

// function Spinner() {
//   return (
//     <span className="h-4 w-4 animate-spin rounded-full border-2 border-current/30 border-t-current" />
//   );
// }

function Icon({ name }: { name: string }) {
  const common = {
    className: "h-5 w-5",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    viewBox: "0 0 24 24",
    "aria-hidden": true as const,
  };

  switch (name) {
    case "plus":
      return (
        <svg {...common}>
          <path strokeLinecap="round" d="M12 5v14M5 12h14" />
        </svg>
      );

    case "search":
      return (
        <svg {...common}>
          <circle cx="10.5" cy="10.5" r="6.5" />
          <path strokeLinecap="round" strokeLinejoin="round" d="m16 16 4 4" />
        </svg>
      );

    case "download":
      return (
        <svg {...common}>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 3v12m-5-5 5 5 5-5M5 17v3h14v-3"
          />
        </svg>
      );

    case "chevron":
      return (
        <svg {...common}>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="m7 10 5 5 5-5"
          />
        </svg>
      );

    case "print":
      return (
        <svg {...common}>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M7 8V3.5h10V8M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2"
          />
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M7 14h10v6.5H7z"
          />
        </svg>
      );

    case "excel":
      return (
        <svg {...common}>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10z"
          />
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M13 3v7h7M8 13l4 5m0-5-4 5"
          />
        </svg>
      );

    case "word":
      return (
        <svg {...common}>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10z"
          />
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M13 3v7h7M7.5 13l1.5 5 2-4 2 4 1.5-5"
          />
        </svg>
      );

    case "csv":
      return (
        <svg {...common}>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10z"
          />
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M13 3v7h7M8 14h8M8 17h8"
          />
        </svg>
      );

    case "edit":
      return (
        <svg {...common}>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="m16.86 4.49 2.65 2.65M4 20l4.5-1 11-11a2.12 2.12 0 0 0-3-3l-11 11L4 20Z"
          />
        </svg>
      );

    case "trash":
      return (
        <svg {...common}>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M3 6h18m-2 0-1 14H6L5 6m3 0V4h8v2m-7 4v6m4-6v6"
          />
        </svg>
      );

    case "refresh":
      return (
        <svg {...common}>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M20 7v5h-5M4 17v-5h5"
          />
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M5.6 9A7 7 0 0 1 18 6l2 6M4 12l2 6a7 7 0 0 0 12.4-3"
          />
        </svg>
      );

    case "check":
      return (
        <svg {...common}>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="m5 12 4 4L19 6"
          />
        </svg>
      );

    case "loan":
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

    case "warning":
      return (
        <svg {...common}>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 9v4m0 4h.01M10.3 3.86 1.82 18.5A2 2 0 0 0 3.55 21h16.9a2 2 0 0 0 1.73-2.5L13.7 3.86a2 2 0 0 0-3.4 0Z"
          />
        </svg>
      );

    default:
      return (
        <svg {...common}>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M16 19h6v-1a4 4 0 0 0-6-3.46M16 19H8m8 0v-1a4 4 0 0 0-8 0v1m8-10a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm6 10v-1a4 4 0 0 0-3-3.87M2 19v-1a4 4 0 0 1 3-3.87"
          />
        </svg>
      );
  }
}
