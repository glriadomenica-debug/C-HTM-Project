<?php

namespace App\Services;

use App\Models\Loan;
use Carbon\Carbon;

class LoanAccrualCalculator
{
    /**
     * Calculate a loan balance through a date using monthly compounding.
     *
     * The loan's first monthly interest is charged in the month after it was
     * issued. Payments reduce the balance after that month's interest accrues.
     */
    public function snapshot(
        Loan $loan,
        string $asOfDate,
        ?int $exceptPaymentId = null
    ): array {
        $date = Carbon::parse($asOfDate)->startOfDay();
        $loanMonth = Carbon::parse($loan->loan_date)->startOfMonth();
        $selectedMonth = $date->copy()->startOfMonth();

        if ($selectedMonth->lt($loanMonth)) {
            return $this->emptySnapshot();
        }

        $principalCents = (int) round(
            (float) $loan->loan_amount * 100
        );
        $rate = $this->getMonthlyRate($loan);
        $balanceCents = $principalCents;
        $totalDueCents = $principalCents;
        $totalPaidCents = 0;
        $selectedInterestCents = 0;
        $selectedDueCents = 0;

        $paymentsByMonth = [];
        $payments = $loan->payments()
            ->whereDate('payment_date', '<=', $date->toDateString())
            ->when(
                $exceptPaymentId !== null,
                fn ($query) => $query->where('id', '!=', $exceptPaymentId)
            )
            ->orderBy('payment_date')
            ->orderBy('id')
            ->get();

        foreach ($payments as $payment) {
            $paymentMonth = Carbon::parse($payment->payment_date)
                ->startOfMonth();

            if ($paymentMonth->lt($loanMonth)) {
                continue;
            }

            $monthKey = Carbon::parse($payment->payment_date)
                ->format('Y-m');
            $paymentCents = (int) round((float) $payment->amount * 100);
            $paymentsByMonth[$monthKey] =
                ($paymentsByMonth[$monthKey] ?? 0) + $paymentCents;
            $totalPaidCents += $paymentCents;
        }

        $period = $loanMonth->copy();

        while ($period->lte($selectedMonth)) {
            $monthKey = $period->format('Y-m');
            $openingBalanceCents = $balanceCents;
            $interestCents = 0;

            if ($period->gt($loanMonth) && $balanceCents > 0) {
                $interestCents = (int) round(
                    $balanceCents * $rate / 100
                );
                $balanceCents += $interestCents;
                $totalDueCents += $interestCents;
            }

            if ($period->equalTo($selectedMonth)) {
                $selectedInterestCents = $interestCents;
                $selectedDueCents = $openingBalanceCents + $interestCents;
            }

            $balanceCents = max(
                0,
                $balanceCents - ($paymentsByMonth[$monthKey] ?? 0)
            );

            $period->addMonth();
        }

        return [
            'monthly_interest' => $selectedInterestCents / 100,
            'amount_due' => $selectedDueCents / 100,
            'balance' => $balanceCents / 100,
            'total_due' => $totalDueCents / 100,
            'paid' => $totalPaidCents / 100,
        ];
    }

    private function getMonthlyRate(Loan $loan): float
    {
        $storedRate = (float) ($loan->interest_rate ?? 0);

        if ($storedRate > 0) {
            return $storedRate;
        }

        $principal = (float) $loan->loan_amount;

        if ($principal <= 0) {
            return 0;
        }

        $interest = (float) ($loan->interest_amount ?? 0);

        if ($interest > 0) {
            return $interest / $principal * 100;
        }

        $isMember = $loan->member()->exists();

        if ($isMember) {
            if ($principal < 1000) return 4.0;
            if ($principal < 3000) return 3.5;
            if ($principal < 5000) return 2.75;
            if ($principal < 7500) return 2.0;
            if ($principal < 10000) return 1.5;

            return 1.0;
        }

        if ($principal < 5000) return 5.0;
        if ($principal < 10000) return 4.0;

        return 3.5;
    }

    private function emptySnapshot(): array
    {
        return [
            'monthly_interest' => 0.0,
            'amount_due' => 0.0,
            'balance' => 0.0,
            'total_due' => 0.0,
            'paid' => 0.0,
        ];
    }
}
