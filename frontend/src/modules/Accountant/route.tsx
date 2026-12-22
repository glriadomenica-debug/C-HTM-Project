import type { RouteObject } from "react-router-dom";

import Dashboard from "./pages/Dashboard";
import Members from "./pages/Member";
import NonMembers from "./pages/Nonmember";
import Loans from "./pages/Loans";
import LoanReport from "./pages/LoanReport";
import LoanPayment from "./pages/LoanPayments";
import LoanPayReport from "./pages/LoanPayReport";
import Settings from "./pages/Settings";
import Deposit from "./pages/Deposit";
import DepositReport from "./pages/DepositReport";
import MemberSaving from "./pages/MemberSavingSummary";
import ProtectedRoute from "../../components/ProtectedRoute";
import AppLayout from "../../components/AccountantComponents/AppLayout";

const AccountantRoutes: RouteObject[] = [
  {
    path: "/accountant",
    element: <ProtectedRoute allowedRoles={["accountant"]} />,
    children: [
      {
        element: <AppLayout />,
        children: [
          {
            path: "dashboard",
            element: <Dashboard />,
          },
          {
            path: "members",
            element: <Members />,
          },
          {
            path: "nonmembers",
            element: <NonMembers />,
          },
          {
            path: "loans",
            element: <Loans />,
          },
          {
            path: "loanreport",
            element: <LoanReport />,
          },
          {
            path: "loanpayments",
            element: <LoanPayment />,
          },
          {
            path: "loanpayreport",
            element: <LoanPayReport />,
          },
          {
            path: "settings",
            element: <Settings />,
          },
          {
            path: "deposit",
            element: <Deposit />,
          },
          {
            path: "depositreport",
            element: <DepositReport />,
          },
          {
            path: "membersaving",
            element: <MemberSaving />,
          },
        ],
      },
    ],
  },
];

export default AccountantRoutes;
