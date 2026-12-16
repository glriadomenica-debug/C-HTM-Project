export interface LoanAccrualPayment {
  id?: number;
  loan_id?: number;
  amount: number | string;
  payment_date: string;
}

export interface LoanAccrualInput {
  id?: number;
  member_number?: string | null;
  non_member_number?: string | null;
  loan_date: string;
  loan_amount: number | string;
  interest_rate?: number | string | null;
  interest_percentage?: number | string | null;
  interest_amount?: number | string | null;
  interest?: number | string | null;
  payments?: LoanAccrualPayment[];
}

export interface LoanAccrualSnapshot {
  monthlyInterest: number;
  amountDue: number;
  balance: number;
  totalDue: number;
  paid: number;
}

const cents = (amount: number | string | null | undefined): number => {
  const value = Number(amount ?? 0);
  return Number.isFinite(value) ? Math.round(value * 100) : 0;
};

const monthIndex = (date: string): number | null => {
  const match = /^(\d{4})-(\d{2})/.exec(date);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;

  return year * 12 + month - 1;
};

const getRate = (loan: LoanAccrualInput): number => {
  const storedRate = loan.interest_rate ?? loan.interest_percentage;
  if (storedRate !== undefined && storedRate !== null && Number(storedRate) > 0) {
    return Number(storedRate);
  }

  const principal = Number(loan.loan_amount);
  const interest = Number(loan.interest_amount ?? loan.interest ?? 0);
  if (interest > 0) return (interest / principal) * 100;
  if (principal < 1) return 0;

  if (loan.member_number) {
    if (principal < 1000) return 4;
    if (principal < 3000) return 3.5;
    if (principal < 5000) return 2.75;
    if (principal < 7500) return 2;
    if (principal < 10000) return 1.5;
    return 1;
  }

  if (principal < 5000) return 5;
  if (principal < 10000) return 4;
  return 3.5;
};

export function calculateLoanAccrual(
  loan: LoanAccrualInput,
  asOfDate: string,
  payments: LoanAccrualPayment[] = loan.payments ?? [],
  excludedPaymentId?: number,
  throughPaymentId?: number,
): LoanAccrualSnapshot {
  const startMonth = monthIndex(loan.loan_date);
  const endMonth = monthIndex(asOfDate);

  if (startMonth === null || endMonth === null || endMonth < startMonth) {
    return {
      monthlyInterest: 0,
      amountDue: 0,
      balance: 0,
      totalDue: 0,
      paid: 0,
    };
  }

  const principalCents = cents(loan.loan_amount);
  const rate = getRate(loan);
  let balanceCents = principalCents;
  let totalDueCents = principalCents;
  let paidCents = 0;
  let monthlyInterestCents = 0;
  let amountDueCents = 0;

  const monthlyPayments = new Map<number, number>();
  const cutoffDate = asOfDate.slice(0, 10);

  payments
    .filter((payment) => {
      if (
        loan.id !== undefined &&
        payment.loan_id !== undefined &&
        Number(payment.loan_id) !== Number(loan.id)
      ) {
        return false;
      }

      const paymentDate = payment.payment_date.slice(0, 10);
      if (paymentDate > cutoffDate) return false;
      if (payment.id === excludedPaymentId) return false;
      if (
        throughPaymentId !== undefined &&
        paymentDate === cutoffDate &&
        Number(payment.id) > throughPaymentId
      ) {
        return false;
      }

      return true;
    })
    .forEach((payment) => {
      const paymentMonth = monthIndex(payment.payment_date);
      if (paymentMonth === null || paymentMonth < startMonth) return;

      const amount = cents(payment.amount);
      monthlyPayments.set(
        paymentMonth,
        (monthlyPayments.get(paymentMonth) ?? 0) + amount,
      );
      paidCents += amount;
    });

  for (let month = startMonth; month <= endMonth; month += 1) {
    const openingBalance = balanceCents;
    let interestCents = 0;

    if (month > startMonth && balanceCents > 0) {
      interestCents = Math.round((balanceCents * rate) / 100);
      balanceCents += interestCents;
      totalDueCents += interestCents;
    }

    if (month === endMonth) {
      monthlyInterestCents = interestCents;
      amountDueCents = openingBalance + interestCents;
    }

    balanceCents = Math.max(
      0,
      balanceCents - (monthlyPayments.get(month) ?? 0),
    );
  }

  return {
    monthlyInterest: monthlyInterestCents / 100,
    amountDue: amountDueCents / 100,
    balance: balanceCents / 100,
    totalDue: totalDueCents / 100,
    paid: paidCents / 100,
  };
}
