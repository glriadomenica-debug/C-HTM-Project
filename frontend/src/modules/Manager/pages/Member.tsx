import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import * as XLSX from "xlsx";
import {
  Users,
  UserPlus,
  Search,
  Download,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  //Edit2,
  //Trash2,
  X,
  CheckCircle,
  AlertCircle,
  FileText,
  Printer,
  FileSpreadsheet,
  FileBarChart,
  UserCheck,
  UserX,
  Sparkles,
} from "lucide-react";
import api from "../../../services/api";

type Gender = "Male" | "Female";
type MembershipStatus = "Active" | "Inactive";
type ModalType = "success" | "error" | "confirm";

interface Member {
  id: number;
  member_number: string;
  full_name: string;
  gender: Gender;
  id_card_number: string;
  phone_number: string;
  address: string;
  employer: string;
  work_location: string;
  membership_status: MembershipStatus;
  deposits_count?: number;
  loans_count?: number;
  deposits?: unknown[];
  loans?: unknown[];
}

interface MemberForm {
  full_name: string;
  gender: Gender;
  id_card_number: string;
  phone_number: string;
  address: string;
  employer: string;
  work_location: string;
  membership_status: MembershipStatus;
}

const emptyForm: MemberForm = {
  full_name: "",
  gender: "Male",
  id_card_number: "",
  phone_number: "",
  address: "",
  employer: "",
  work_location: "",
  membership_status: "Active",
};

const inputClass =
  "mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-100";

const labelClass = "block text-sm font-semibold text-slate-700";

const reportHeaders = [
  "No.",
  "Member Number",
  "Full Name",
  "Gender",
  "ID Card Number",
  "Phone Number",
  "Address",
  "Employer",
  "Work Location",
  "Membership Status",
  "Total Deposits",
  "Total Loans",
] as const;

type ReportHeader = (typeof reportHeaders)[number];

interface MemberReportRow {
  "No.": number;
  "Member Number": string;
  "Full Name": string;
  Gender: string;
  "ID Card Number": string;
  "Phone Number": string;
  Address: string;
  Employer: string;
  "Work Location": string;
  "Membership Status": string;
  "Total Deposits": number;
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

      if (typeof first === "string") {
        return first;
      }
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

  if (Array.isArray(payload)) {
    return payload as T[];
  }

  if (payload && typeof payload === "object") {
    const data = (payload as { data?: unknown }).data;

    if (Array.isArray(data)) {
      return data as T[];
    }

    if (data && typeof data === "object") {
      const nested = (data as { data?: unknown }).data;

      if (Array.isArray(nested)) {
        return nested as T[];
      }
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

function getDepositCount(member: Member): number {
  return member.deposits_count ?? member.deposits?.length ?? 0;
}

function getLoanCount(member: Member): number {
  return member.loans_count ?? member.loans?.length ?? 0;
}

// function hasFinancialRecords(member: Member): boolean {
//   return getDepositCount(member) > 0 || getLoanCount(member) > 0;
// }

function reportRows(members: Member[]): MemberReportRow[] {
  return members.map((member, index) => ({
    "No.": index + 1,
    "Member Number": member.member_number || "",
    "Full Name": member.full_name || "",
    Gender: member.gender || "",
    "ID Card Number": member.id_card_number || "",
    "Phone Number": member.phone_number || "",
    Address: member.address || "",
    Employer: member.employer || "",
    "Work Location": member.work_location || "",
    "Membership Status": member.membership_status || "Inactive",
    "Total Deposits": getDepositCount(member),
    "Total Loans": getLoanCount(member),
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

export default function Member() {
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [form, setForm] = useState<MemberForm>({ ...emptyForm });

  const [modal, setModal] = useState<ModalType | null>(null);
  const [message, setMessage] = useState("");
  const [selectedMember, setSelectedMember] = useState<Member | null>(null);
  const [exportOpen, setExportOpen] = useState(false);

  const fetchMembers = useCallback(async () => {
    setLoading(true);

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
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchMembers();
  }, [fetchMembers]);

  const filteredMembers = useMemo(() => {
    const keyword = search.toLowerCase().trim();

    if (!keyword) {
      return members;
    }

    return members.filter((member) =>
      [
        member.member_number,
        member.full_name,
        member.gender,
        member.id_card_number,
        member.phone_number,
        member.employer,
        member.work_location,
        member.address,
        member.membership_status,
      ].some((value) =>
        String(value ?? "")
          .toLowerCase()
          .includes(keyword),
      ),
    );
  }, [members, search]);

  const activeMembers = useMemo(
    () =>
      members.filter((member) => member.membership_status === "Active").length,
    [members],
  );

  const inactiveMembers = useMemo(
    () =>
      members.filter((member) => member.membership_status === "Inactive")
        .length,
    [members],
  );

  // const openCreateForm = () => {
  //   setEditingMember(null);
  //   setForm({ ...emptyForm });
  //   setShowForm(true);
  // };

  // const openEditForm = (member: Member) => {
  //   setEditingMember(member);

  //   setForm({
  //     full_name: member.full_name ?? "",
  //     gender: member.gender ?? "Male",
  //     id_card_number: member.id_card_number ?? "",
  //     phone_number: member.phone_number ?? "",
  //     address: member.address ?? "",
  //     employer: member.employer ?? "",
  //     work_location: member.work_location ?? "",
  //     membership_status: member.membership_status ?? "Active",
  //   });

  //   setShowForm(true);
  // };

  const closeForm = () => {
    if (saving) return;

    setShowForm(false);
    setEditingMember(null);
    setForm({ ...emptyForm });
  };

  const updateField = <K extends keyof MemberForm>(
    field: K,
    value: MemberForm[K],
  ) => {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (saving) return;

    setSaving(true);

    try {
      const payload: MemberForm = { ...form };

      const response = editingMember
        ? await api.put(`/members/${editingMember.id}`, payload)
        : await api.post("/members", payload);

      setMessage(
        response.data?.message ||
          (editingMember
            ? "Dadus hadia ho susesu."
            : "Dadus aumenta ho susesu."),
      );

      setShowForm(false);
      setEditingMember(null);
      setForm({ ...emptyForm });
      setModal("success");

      await fetchMembers();
    } catch (error) {
      setMessage(getErrorMessage(error));
      setModal("error");
    } finally {
      setSaving(false);
    }
  };

  // const confirmDelete = (member: Member) => {
  //   setSelectedMember(member);

  //   setMessage(
  //     `Ita-boot hakarak duni atu hamoos dadus "${member.full_name}"? Dadus ne'e sei hamoos permanente.`,
  //   );

  //   setModal("confirm");
  // };

  const handleDelete = async () => {
    if (!selectedMember || deleting) return;

    setDeleting(true);

    try {
      const response = await api.delete(`/members/${selectedMember.id}`);

      setMessage(response.data?.message || "Member deleted successfully.");
      setModal("success");
      setSelectedMember(null);

      await fetchMembers();
    } catch (error) {
      setMessage(getErrorMessage(error));
      setModal("error");
      setSelectedMember(null);
    } finally {
      setDeleting(false);
    }
  };

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const totalPages = Math.max(1, Math.ceil(filteredMembers.length / pageSize));

  const paginatedMembers = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;

    return filteredMembers.slice(startIndex, startIndex + pageSize);
  }, [filteredMembers, currentPage, pageSize]);

  const startItem =
    filteredMembers.length === 0 ? 0 : (currentPage - 1) * pageSize + 1;

  const endItem = Math.min(currentPage * pageSize, filteredMembers.length);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, pageSize]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const closeModal = () => {
    if (deleting) return;

    setModal(null);
    setMessage("");
    setSelectedMember(null);
  };

  const closeExportMenu = () => {
    setExportOpen(false);
  };

  const exportExcel = () => {
    if (filteredMembers.length === 0) return;

    const rows = reportRows(filteredMembers);
    const worksheet = XLSX.utils.json_to_sheet(rows);

    worksheet["!cols"] = [
      { wch: 7 },
      { wch: 18 },
      { wch: 28 },
      { wch: 12 },
      { wch: 20 },
      { wch: 18 },
      { wch: 32 },
      { wch: 24 },
      { wch: 24 },
      { wch: 18 },
      { wch: 15 },
      { wch: 12 },
    ];

    // Row 0 is the header. The last data row is filteredMembers.length.
    worksheet["!autofilter"] = {
      ref: XLSX.utils.encode_range({
        s: { r: 0, c: 0 },
        e: { r: filteredMembers.length, c: reportHeaders.length - 1 },
      }),
    };

    const workbook = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(workbook, worksheet, "Members");

    XLSX.writeFile(workbook, `CHTM_Member_Report_${dateStamp()}.xlsx`);

    closeExportMenu();
  };

  const exportCSV = () => {
    if (filteredMembers.length === 0) return;

    const rows = reportRows(filteredMembers);
    const worksheet = XLSX.utils.json_to_sheet(rows);
    const csv = XLSX.utils.sheet_to_csv(worksheet);

    downloadBlob(
      new Blob(["\uFEFF", csv], {
        type: "text/csv;charset=utf-8;",
      }),
      `CHTM_Member_Report_${dateStamp()}.csv`,
    );

    closeExportMenu();
  };

  const exportWord = () => {
    if (filteredMembers.length === 0) return;

    const rows = reportRows(filteredMembers);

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
        <title>CHTM Lista Membru</title>
        <style>
          body {
            font-family: Arial, sans-serif;
            color: #1e293b;
          }

          h1 {
            color: #1e3a8a;
            margin-bottom: 5px;
          }

          p {
            color: #64748b;
            font-size: 10pt;
          }

          table {
            width: 100%;
            border-collapse: collapse;
            font-size: 8pt;
          }

          th {
            background: #1e293b;
            color: white;
          }

          th, td {
            border: 1px solid #cbd5e1;
            padding: 6px;
            text-align: left;
          }

          tr:nth-child(even) {
            background: #f1f5f9;
          }

          @page {
            size: landscape;
            margin: 1.2cm;
          }
        </style>
      </head>
      <body>
        <h1>C-HTM Member Report</h1>
        <p>Generaliza iha: ${escapeHtml(dateStamp())}</p>
        <p>Total Membru iha relatoriu ne'e:: ${filteredMembers.length}</p>
        <table>
          <thead>
            <tr>${tableHeader}</tr>
          </thead>
          <tbody>${tableRows}</tbody>
        </table>
      </body>
      </html>
    `;

    downloadBlob(
      new Blob(["\uFEFF", html], {
        type: "application/msword;charset=utf-8;",
      }),
      `CHTM_Member_Report_${dateStamp()}.doc`,
    );

    closeExportMenu();
  };

  const printReport = () => {
    closeExportMenu();
    window.print();
  };

  return (
    <div className="member-report-print min-h-full space-y-6 bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/40 p-3 sm:p-5 lg:p-6">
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
              <Users className="h-8 w-8 text-white" strokeWidth={2} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-3xl font-bold text-white sm:text-4xl">
                  Membru
                </h1>
                <Sparkles className="h-6 w-6 animate-pulse text-yellow-300" />
              </div>
              <p className="mt-2 text-base text-blue-100">
                Jestaun kompletu membru kooperativa C-HTM
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-blue-100">
                <span className="flex items-center gap-1.5">
                  <div className="h-2 w-2 animate-pulse rounded-full bg-green-400" />
                  Aktivu {activeMembers}
                </span>
                <span className="text-blue-200">•</span>
                <span>La Aktivu {inactiveMembers} </span>
                <span className="text-blue-200">•</span>
                <span>Total {members.length} </span>
              </div>
            </div>
          </div>

          {/* <button
            type="button"
            onClick={openCreateForm}
            className="group inline-flex items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-semibold text-blue-600 shadow-lg cursor-pointer transition hover:scale-105 hover:bg-blue-50 hover:shadow-xl active:scale-100"
          >
            <UserPlus
              className="h-5 w-5 transition group-hover:rotate-12"
              strokeWidth={2}
            />
            Aumenta Membru Foun
          </button> */}
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 print:hidden">
        <SummaryCard
          title="Total Membru"
          value={members.length}
          color="blue"
          icon={<Users className="h-6 w-6" strokeWidth={2} />}
          delay="0"
        />

        <SummaryCard
          title="Membru Aktivu"
          value={activeMembers}
          color="green"
          icon={<UserCheck className="h-6 w-6" strokeWidth={2} />}
          delay="100"
        />

        <SummaryCard
          title="Membru La Aktivu"
          value={inactiveMembers}
          color="gray"
          icon={<UserX className="h-6 w-6" strokeWidth={2} />}
          delay="200"
        />
      </div>

      <section
        className="animate-fade-in-up overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-lg backdrop-blur-xl transition-all duration-300 hover:shadow-xl"
        style={{ animationDelay: "300ms" }}
      >
        <div className="border-b border-slate-200 bg-gradient-to-r from-white to-slate-50/50 p-4 sm:p-5 print:hidden">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold tracking-tight text-slate-900">
                  Lista Membru
                </h2>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-blue-500 to-indigo-500 px-3 py-1 text-xs font-bold text-white shadow-sm">
                  <Users className="h-3 w-3" strokeWidth={2} />
                  {filteredMembers.length}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              {/* Search */}
              <div className="group relative w-full sm:w-72">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400 transition group-focus-within:text-blue-500">
                  <Search className="h-5 w-5" strokeWidth={2} />
                </span>
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Buka membru..."
                  aria-label="Search members"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pl-10 pr-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100 cursor-text"
                />
              </div>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setExportOpen((open) => !open)}
                  disabled={loading || filteredMembers.length === 0}
                  aria-expanded={exportOpen}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2.5 text-sm cursor-pointer font-semibold text-white shadow-lg transition hover:scale-105 hover:from-blue-700 hover:to-indigo-700 hover:shadow-xl focus:outline-none focus:ring-4 focus:ring-blue-200 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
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

          {/* Quick status indicators */}
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
            <span className="inline-flex items-center gap-2 rounded-lg bg-green-50 px-3 py-1.5 transition hover:bg-green-100">
              <span className="h-2 w-2 animate-pulse rounded-full bg-green-500 shadow-sm shadow-green-500/50" />
              Aktivu:{" "}
              <strong className="text-green-700">{activeMembers}</strong>
            </span>
            <span className="inline-flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-1.5 transition hover:bg-slate-200">
              <span className="h-2 w-2 rounded-full bg-slate-400" />
              La Aktivu:{" "}
              <strong className="text-slate-700">{inactiveMembers}</strong>
            </span>
            <span className="inline-flex items-center gap-2 rounded-lg bg-blue-50 px-3 py-1.5 transition hover:bg-blue-100">
              <span className="h-2 w-2 rounded-full bg-blue-500 shadow-sm shadow-blue-500/50" />
              Fo sai dadus:{" "}
              <strong className="text-blue-700">
                {filteredMembers.length}
              </strong>{" "}
              husi {members.length}
            </span>
          </div>
        </div>

        {/* Print heading */}
        <div className="hidden px-5 py-4 print:block">
          <h1 className="text-xl font-bold text-slate-900">
            C-HTM Member Report
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Generaliza iha {dateStamp()} · {filteredMembers.length} members
          </p>
          {search.trim() && (
            <p className="mt-1 text-sm text-slate-600">
              Search filter: {search}
            </p>
          )}
        </div>

        {/* Loading state */}
        {loading ? (
          <div className="flex flex-col items-center justify-center px-4 py-16 text-center">
            <div className="relative">
              <div className="h-12 w-12 animate-spin rounded-full border-4 border-blue-100 border-t-blue-600" />
              <Sparkles className="absolute left-1/2 top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 animate-pulse text-blue-600" />
            </div>
            <p className="mt-4 text-sm font-medium text-slate-700">
              Loading membru...
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Hetan dadus membru husi servidor...
            </p>
          </div>
        ) : filteredMembers.length === 0 ? (
          /* Empty state */
          <div className="px-4 py-16 text-center">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-slate-100 to-slate-200 text-slate-400 shadow-inner">
              <Users className="h-10 w-10" strokeWidth={1.5} />
            </div>
            <h3 className="mt-6 text-lg font-semibold text-slate-900">
              {search.trim() ? "No matching members" : "No members registered"}
            </h3>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-500">
              {search.trim()
                ? "No members match your search. Try a different name, member number, or phone number."
                : "Add a member to start building your member registry."}
            </p>
            {search.trim() && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-blue-50 px-4 py-2.5 text-sm font-semibold text-blue-700 transition hover:bg-blue-100 hover:scale-105"
              >
                <X className="h-4 w-4" strokeWidth={2} />
                Hamoos filtru search
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile cards */}
            <div className="divide-y divide-slate-100 md:hidden print:hidden">
              {paginatedMembers.map((member) => (
                <article
                  key={member.id}
                  className="p-4 transition hover:bg-blue-50/40"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-base font-bold text-blue-700">
                      {member.full_name?.trim().charAt(0).toUpperCase() || "M"}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="break-words font-semibold text-slate-900">
                            {member.full_name || "-"}
                          </h3>
                          <p className="mt-1 text-xs font-medium text-blue-700">
                            {member.member_number || "-"}
                          </p>
                        </div>
                        <StatusBadge status={member.membership_status} />
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4 rounded-xl bg-slate-50 p-3">
                    <MobileField
                      label="Numeru telfone"
                      value={member.phone_number}
                    />
                    <MobileField label="Jeneru" value={member.gender} />
                    <MobileField
                      label="BI / ELEITORAL"
                      value={member.id_card_number}
                    />
                    <MobileField label="Empregador" value={member.employer} />
                    <MobileField
                      label="Servisu Fatin"
                      value={member.work_location}
                    />
                    <MobileField label="Hela-fatin" value={member.address} />
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap gap-2">
                      <span className="rounded-lg bg-purple-50 px-2.5 py-1.5 text-xs font-semibold text-purple-700">
                        Depositu: {getDepositCount(member)}
                      </span>
                      <span className="rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700">
                        Emprestimu: {getLoanCount(member)}
                      </span>
                    </div>

                    {/* <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditForm(member)}
                        aria-label={`Edit ${member.full_name}`}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3 py-2 text-xs font-semibold text-blue-700 shadow-sm transition hover:scale-105 cursor-pointer hover:border-blue-300 hover:bg-blue-50 hover:shadow-md active:scale-100"
                      >
                        <Edit2 className="h-3.5 w-3.5" strokeWidth={2} />
                        Hadia
                      </button>
                      <button
                        type="button"
                        onClick={() => confirmDelete(member)}
                        disabled={hasFinancialRecords(member)}
                        title={
                          hasFinancialRecords(member)
                            ? "Labele hamoos membru ne'ebé iha depositu, emprestimu ka loan payment."
                            : "Hamoos membru"
                        }
                        aria-label={`Delete ${member.full_name}`}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-600 shadow-sm transition hover:scale-105 hover:border-red-300 hover:bg-red-50 hover:shadow-md active:scale-100 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:scale-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={2} />
                        Hamoos
                      </button>
                    </div> */}
                  </div>
                </article>
              ))}
            </div>

            {/* Desktop data table */}
            <div className="hidden w-full overflow-x-auto md:block">
              <table className="w-full min-w-[1250px] border-collapse text-left text-sm">
                <thead className="bg-slate-800 text-xs uppercase tracking-wider text-slate-100">
                  <tr>
                    <th className="w-16 whitespace-nowrap px-4 py-4 text-center font-semibold">
                      Nu.
                    </th>
                    <th className="whitespace-nowrap px-4 py-4 font-semibold">
                      Numeru Membru
                    </th>
                    <th className="min-w-52 px-4 py-4 font-semibold">Naran</th>
                    <th className="whitespace-nowrap px-4 py-4 font-semibold">
                      BI/Eleitoral
                    </th>
                    <th className="whitespace-nowrap px-4 py-4 font-semibold">
                      Numeru telfone
                    </th>
                    <th className="min-w-40 px-4 py-4 font-semibold">
                      Hela-Fatin
                    </th>
                    <th className="min-w-36 px-4 py-4 font-semibold">
                      Empregador
                    </th>
                    <th className="min-w-36 px-4 py-4 font-semibold">
                      Servisu Fatin
                    </th>
                    <th className="whitespace-nowrap px-4 py-4 font-semibold">
                      Status
                    </th>
                    <th className="whitespace-nowrap px-4 py-4 text-center font-semibold">
                      Depositu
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
                  {paginatedMembers.map((member, index) => (
                    <tr
                      key={member.id}
                      className="group transition-colors odd:bg-white even:bg-slate-50/70 hover:bg-blue-50"
                    >
                      <td className="px-4 py-4 text-center tabular-nums text-slate-400">
                        {(currentPage - 1) * pageSize + index + 1}
                      </td>

                      <td className="whitespace-nowrap px-4 py-4">
                        <span className="inline-flex rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-bold text-blue-800 ring-1 ring-inset ring-blue-100">
                          {member.member_number || "-"}
                        </span>
                      </td>

                      <td className="px-4 py-4">
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 font-bold text-slate-600 transition group-hover:bg-blue-100 group-hover:text-blue-700">
                            {member.full_name?.trim().charAt(0).toUpperCase() ||
                              "M"}
                          </div>
                          <div className="min-w-0">
                            <p className="break-words font-semibold text-slate-900">
                              {member.full_name || "-"}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              {member.gender || "-"}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-4 py-4 text-slate-600">
                        {member.id_card_number || "-"}
                      </td>

                      <td className="whitespace-nowrap px-4 py-4 text-slate-600">
                        {member.phone_number || "-"}
                      </td>

                      <td className="max-w-56 whitespace-normal break-words px-4 py-4 text-slate-600">
                        {member.address || "-"}
                      </td>

                      <td className="max-w-48 whitespace-normal break-words px-4 py-4 text-slate-600">
                        {member.employer || "-"}
                      </td>

                      <td className="max-w-48 whitespace-normal break-words px-4 py-4 text-slate-600">
                        {member.work_location || "-"}
                      </td>

                      <td className="whitespace-nowrap px-4 py-4">
                        <StatusBadge status={member.membership_status} />
                      </td>

                      <td className="px-4 py-4 text-center">
                        <span className="inline-flex min-w-9 items-center justify-center rounded-lg bg-purple-50 px-2.5 py-1.5 text-xs font-bold tabular-nums text-purple-700">
                          {getDepositCount(member)}
                        </span>
                      </td>

                      <td className="px-4 py-4 text-center">
                        <span className="inline-flex min-w-9 items-center justify-center rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-bold tabular-nums text-blue-700">
                          {getLoanCount(member)}
                        </span>
                      </td>

                      {/* <td className="sticky right-0 bg-white/95 px-3 py-4 text-center shadow-[-8px_0_12px_-12px_rgba(15,23,42,0.5)] group-hover:bg-blue-50 print:hidden">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditForm(member)}
                            title="Hadia dadus"
                            aria-label={`Edit ${member.full_name}`}
                            className="inline-flex h-9 w-9 items-center cursor-pointer justify-center rounded-xl border border-blue-100 bg-white text-blue-700 shadow-sm transition hover:scale-110 hover:border-blue-300 hover:bg-blue-600 hover:text-white hover:shadow-md focus:outline-none focus:ring-4 focus:ring-blue-100 active:scale-100"
                          >
                            <Edit2 className="h-4 w-4" strokeWidth={2} />
                          </button>
                          <button
                            type="button"
                            onClick={() => confirmDelete(member)}
                            disabled={hasFinancialRecords(member)}
                            title={
                              hasFinancialRecords(member)
                                ? "Labele hamoos membru ne'ebé iha depositu, emprestimu ka loan payment."
                                : "Hamoos membru"
                            }
                            aria-label={`Delete ${member.full_name}`}
                            className="inline-flex h-9 w-9 items-center cursor-pointer justify-center rounded-xl border border-red-100 bg-white text-red-600 shadow-sm transition hover:scale-110 hover:border-red-300 hover:bg-red-600 hover:text-white hover:shadow-md focus:outline-none focus:ring-4 focus:ring-red-100 active:scale-100 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:scale-100"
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
        <footer className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3.5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between print:hidden">
          <p>
            Showing{" "}
            <strong className="text-slate-800">{filteredMembers.length}</strong>{" "}
            of <strong className="text-slate-800">{members.length}</strong>{" "}
            members
          </p>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <label
                htmlFor="member-page-size"
                className="text-xs font-medium text-slate-600"
              >
                Rows per page
              </label>

              <select
                id="member-page-size"
                value={pageSize}
                onChange={(event) => setPageSize(Number(event.target.value))}
                className="rounded-lg cursor-pointer border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>

              <span className="text-xs text-slate-500">
                Showing{" "}
                <strong className="text-slate-800">
                  {startItem}–{endItem}
                </strong>{" "}
                of{" "}
                <strong className="text-slate-800">
                  {filteredMembers.length}
                </strong>
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 sm:justify-end">
              <button
                type="button"
                onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                disabled={currentPage === 1 || loading}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:scale-105 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" strokeWidth={2} />
                Previous
              </button>
              <span className="whitespace-nowrap rounded-lg bg-slate-100 px-3 py-2 text-xs font-medium text-slate-600">
                Page <strong className="text-slate-900">{currentPage}</strong>{" "}
                of <strong className="text-slate-900">{totalPages}</strong>
              </span>

              <button
                type="button"
                onClick={() =>
                  setCurrentPage((page) => Math.min(totalPages, page + 1))
                }
                disabled={currentPage >= totalPages || loading}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:scale-105 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
                <ChevronRight className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void fetchMembers()}
            disabled={loading}
            className="group inline-flex items-center cursor-pointer justify-center gap-2 self-start rounded-xl border border-slate-200 bg-white px-4 py-2 font-semibold text-slate-700 shadow-sm transition hover:scale-105 hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50 sm:self-auto"
          >
            <RefreshCw
              className={`h-4 w-4 transition ${loading ? "animate-spin" : "group-hover:rotate-180"}`}
              strokeWidth={2}
            />
            Refresh lista
          </button>
        </footer>
      </section>

      {showForm && (
        <div className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-slate-950/60 p-3 backdrop-blur-sm sm:p-5 print:hidden">
          <div className="my-auto w-full max-w-3xl animate-fade-in-up overflow-hidden rounded-2xl border border-white/20 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 bg-gradient-to-r from-blue-50 to-indigo-50 px-4 py-4 sm:px-6">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 shadow-lg">
                  <UserPlus className="h-5 w-5 text-white" strokeWidth={2} />
                </div>
                <h2 className="text-lg font-bold text-slate-900">
                  {editingMember ? "Hadia dadus membru" : "Aumenta membru foun"}
                </h2>
              </div>

              <button
                type="button"
                onClick={closeForm}
                disabled={saving}
                aria-label="Close form"
                className="rounded-xl p-2 text-slate-500 transition hover:bg-white hover:text-slate-800 hover:shadow-md disabled:opacity-50"
              >
                <X className="h-5 w-5" strokeWidth={2} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 sm:gap-5 sm:p-6">
                {/* Automatically generated or read-only member number */}
                {editingMember ? (
                  <FormField label="Numeru Membru">
                    <div className="mt-1 flex min-h-[42px] items-center rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5">
                      <span className="text-sm font-bold text-blue-800">
                        {editingMember.member_number || "-"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Númeru ida-ne’e labele muda
                    </p>
                  </FormField>
                ) : (
                  <FormField label="Numeru Membru">
                    <div className="mt-1 flex min-h-[42px] items-center gap-2 rounded-xl border border-blue-100 bg-gradient-to-r from-blue-50 to-indigo-50 px-3.5 py-2.5">
                      <CheckCircle
                        className="h-5 w-5 text-blue-600"
                        strokeWidth={2}
                      />
                      <span className="text-sm font-medium text-blue-800">
                        Sistema mak kria automatika
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Sistema sei fó númeru úniku ba membru ne’e bainhira ita
                      rai ona dadus membru{" "}
                    </p>
                  </FormField>
                )}

                <FormField label="Naran kompletu" required>
                  <input
                    required
                    maxLength={255}
                    value={form.full_name}
                    onChange={(event) =>
                      updateField("full_name", event.target.value)
                    }
                    placeholder="Enter full name"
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

                <FormField label="Numeru BI/Eleitoral" required>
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

                <FormField label="Empregador" required>
                  <input
                    required
                    maxLength={255}
                    value={form.employer}
                    onChange={(event) =>
                      updateField("employer", event.target.value)
                    }
                    placeholder="Hatama posizaun servisu"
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
                    placeholder="Hatama servisu fatin"
                    className={inputClass}
                  />
                </FormField>

                <FormField label="Status membru" required>
                  <select
                    required
                    value={form.membership_status}
                    onChange={(event) =>
                      updateField(
                        "membership_status",
                        event.target.value as MembershipStatus,
                      )
                    }
                    className={inputClass}
                  >
                    <option value="Active">Aktivu</option>
                    <option value="Inactive">La Aktivu</option>
                  </select>
                </FormField>

                <div className="sm:col-span-2">
                  <label className={labelClass}>
                    Hela-Fatin <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    required
                    maxLength={255}
                    rows={3}
                    value={form.address}
                    onChange={(event) =>
                      updateField("address", event.target.value)
                    }
                    placeholder="Hatama hela-fatin"
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="flex flex-col-reverse gap-3 border-t border-slate-200 bg-gradient-to-r from-slate-50 to-blue-50/30 px-4 py-4 sm:flex-row sm:justify-end sm:px-6">
                <button
                  type="button"
                  onClick={closeForm}
                  disabled={saving}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:scale-105 hover:bg-slate-100 hover:shadow-md disabled:opacity-50"
                >
                  Kansela
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg transition hover:scale-105 hover:from-blue-700 hover:to-indigo-700 hover:shadow-xl focus:outline-none focus:ring-4 focus:ring-blue-200 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving && <Spinner />}
                  {saving}
                  {saving
                    ? "Rai dadus..."
                    : editingMember
                      ? "Atualiza dadus membru"
                      : "Rai dadus membru"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
                {modal === "success" ? (
                  <CheckCircle className="h-6 w-6" strokeWidth={2} />
                ) : (
                  <AlertCircle className="h-6 w-6" strokeWidth={2} />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <h3 className="font-bold text-slate-900">
                  {modal === "success"
                    ? "Success"
                    : modal === "confirm"
                      ? "Konfirma Hamoos?"
                      : "Akontese Erru ruma. Koko fila-fali!"}
                </h3>

                <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-600">
                  {message}
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-col-reverse justify-end gap-3 sm:flex-row">
              {modal === "confirm" ? (
                <>
                  <button
                    type="button"
                    onClick={closeModal}
                    disabled={deleting}
                    className="rounded-xl border border-slate-300 px-4 py-2.5 cursor-pointer text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                  >
                    Kansela
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleDelete()}
                    disabled={deleting}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 focus:outline-none focus:ring-4 focus:ring-red-200 disabled:cursor-not-allowed cursor-pointer disabled:opacity-60"
                  >
                    {deleting && <Spinner />}
                    {deleting}
                    {deleting ? "Hamoos..." : "Konfirma"}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={closeModal}
                  className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-200 cursor-pointer"
                >
                  OK
                </button>
              )}
            </div>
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

          .member-report-print,
          .member-report-print * {
            visibility: visible !important;
          }

          .member-report-print {
            position: absolute !important;
            inset: 0 auto auto 0 !important;
            width: 100% !important;
            min-height: 0 !important;
            padding: 0 !important;
            margin: 0 !important;
            background: #fff !important;
          }

          .member-report-print .print\\:hidden {
            display: none !important;
          }

          .member-report-print .print\\:block {
            display: block !important;
          }

          .member-report-print .md\\:hidden {
            display: none !important;
          }

          .member-report-print .overflow-hidden,
          .member-report-print .overflow-x-auto {
            overflow: visible !important;
          }

          .member-report-print table {
            width: 100% !important;
            min-width: 0 !important;
            table-layout: auto !important;
            font-size: 7pt !important;
          }

          .member-report-print th,
          .member-report-print td {
            padding: 4px !important;
            overflow-wrap: anywhere !important;
          }

          .member-report-print thead {
            display: table-header-group;
          }

          .member-report-print tr {
            break-inside: avoid;
          }

          .member-report-print section {
            border: none !important;
            box-shadow: none !important;
          }

          .member-report-print .rounded-2xl {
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

function StatusBadge({ status }: { status?: MembershipStatus }) {
  const active = status === "Active";

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold shadow-sm transition ${
        active
          ? "bg-gradient-to-r from-green-50 to-emerald-50 text-green-700 ring-1 ring-inset ring-green-200 hover:from-green-100 hover:to-emerald-100"
          : "bg-gradient-to-r from-slate-100 to-slate-200 text-slate-600 ring-1 ring-inset ring-slate-300 hover:from-slate-200 hover:to-slate-300"
      }`}
    >
      <span
        className={`h-2 w-2 rounded-full ${
          active
            ? "animate-pulse bg-green-500 shadow-sm shadow-green-500/50"
            : "bg-slate-400"
        }`}
      />

      {status || "Inactive"}
    </span>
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

function FormField({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <div>
      <label className={labelClass}>
        {label} {required && <span className="text-red-500">*</span>}
      </label>

      {children}
    </div>
  );
}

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

function Spinner() {
  return (
    <span className="h-4 w-4 animate-spin rounded-full border-2 border-current/30 border-t-current" />
  );
}
