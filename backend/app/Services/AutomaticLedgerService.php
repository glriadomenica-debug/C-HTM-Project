<?php

namespace App\Services;

use App\Models\CashAccount;
use App\Models\Deposit;
use App\Models\Loan;
use App\Models\LoanPayment;
use App\Models\Transaction;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

class AutomaticLedgerService
{
    /**
     * Rebuild automatic entries for a requested report period so older
     * loans, payments, and deposits are included as well.
     */
    public function syncLedgerForPeriod(
        string $startDate,
        string $endDate
    ): void {
        $ledgerStart = config('cash.start_date', '2026-11-01');

        if ($endDate < $ledgerStart) {
            return;
        }

        $startDate = max($startDate, $ledgerStart);

        $loanDates = Loan::query()
            ->whereBetween('loan_date', [$startDate, $endDate])
            ->select('loan_date')
            ->distinct()
            ->orderBy('loan_date')
            ->pluck('loan_date');

        foreach ($loanDates as $date) {
            $this->syncLoanDate(Carbon::parse($date)->toDateString());
        }

        $cashPaymentDates = LoanPayment::query()
            ->where('payment_method', 'Cash')
            ->whereBetween('payment_date', [$startDate, $endDate])
            ->select('payment_date')
            ->distinct()
            ->orderBy('payment_date')
            ->pluck('payment_date');

        foreach ($cashPaymentDates as $date) {
            $this->syncCashPaymentDate(Carbon::parse($date)->toDateString());
        }

        LoanPayment::with(['loan.member', 'loan.nonmember'])
            ->where('payment_method', 'Bank Transfer')
            ->whereBetween('payment_date', [$startDate, $endDate])
            ->get()
            ->each(fn(LoanPayment $payment) => $this->syncBankPayment($payment));

        $depositDates = Deposit::query()
            ->whereBetween('deposit_date', [$startDate, $endDate])
            ->select('deposit_date')
            ->distinct()
            ->orderBy('deposit_date')
            ->pluck('deposit_date');

        foreach ($depositDates as $date) {
            $this->syncDepositDate(Carbon::parse($date)->toDateString());
        }
    }

    /**
     * Synchronize the daily loan disbursement summary.
     * The ledger records principal actually disbursed.
     */
    public function syncLoanDate(string $date): void
    {
        DB::transaction(function () use ($date) {
            $loans = Loan::with(['member', 'nonmember'])
                ->whereDate('loan_date', $date)
                ->get();

            $sourceKey = "loan-summary:{$date}";

            if ($loans->isEmpty()) {
                Transaction::where('source_key', $sourceKey)->delete();

                return;
            }

            $amount = $loans->sum(
                fn(Loan $loan) => (float) $loan->loan_amount
            );

            $borrowers = $loans
                ->map(fn(Loan $loan) => $this->borrowerDetails($loan))
                ->unique('key')
                ->values();

            Transaction::updateOrCreate(
                ['source_key' => $sourceKey],
                [
                    'type' => 'expense',
                    'account_id' => $this->accountId('Office CHTM'),
                    'from_account_id' => null,
                    'to_account_id' => null,
                    'transaction_date' => $date,
                    'amount' => $amount,
                    'category' => 'loan_disbursement',
                    'ledger_category' => 'Emprestimu',
                    'description' => sprintf(
                        'Emprestimu nain (%d): %s',
                        $borrowers->count(),
                        $borrowers->pluck('name')->implode(', ')
                    ),
                ]
            );
        });
    }

    /**
     * Synchronize the daily cash repayment summary.
     */
    public function syncCashPaymentDate(string $date): void
    {
        DB::transaction(function () use ($date) {
            $payments = LoanPayment::with([
                'loan.member',
                'loan.nonmember',
            ])
                ->whereDate('payment_date', $date)
                ->where('payment_method', 'Cash')
                ->get();

            $sourceKey = "cash-payment-summary:{$date}";

            if ($payments->isEmpty()) {
                Transaction::where('source_key', $sourceKey)->delete();

                return;
            }

            $amount = $payments->sum(
                fn(LoanPayment $payment) => (float) $payment->amount
            );

            $borrowers = $payments
                ->map(fn(LoanPayment $payment) => $payment->loan
                    ? $this->borrowerDetails($payment->loan)
                    : null)
                ->filter()
                ->unique('key')
                ->values();

            Transaction::updateOrCreate(
                ['source_key' => $sourceKey],
                [
                    'type' => 'income',
                    'account_id' => $this->accountId('Office CHTM'),
                    'from_account_id' => null,
                    'to_account_id' => null,
                    'transaction_date' => $date,
                    'amount' => $amount,
                    'category' => 'loan_repayment_cash',
                    'ledger_category' => 'Pagamentu emprestimu',
                    'description' => sprintf(
                        'Pagamentu emprestimu nain (%d): %s',
                        $borrowers->count(),
                        $borrowers->pluck('name')->implode(', ')
                    ),
                ]
            );
        });
    }

    /**
     * Synchronize daily member deposits and withdrawals to the office account.
     */
    public function syncDepositDate(string $date): void
    {
        DB::transaction(function () use ($date) {
            $depositSourceKey = "deposit-summary:{$date}";
            $withdrawalSourceKey = "deposit-withdrawal-summary:{$date}";
            $sourceKeys = [$depositSourceKey, $withdrawalSourceKey];

            if ($date < config('cash.start_date', '2026-11-01')) {
                Transaction::whereIn('source_key', $sourceKeys)->delete();

                return;
            }

            $deposits = Deposit::with('member')
                ->whereDate('deposit_date', $date)
                ->get();

            $groups = [
                [
                    'source_key' => $depositSourceKey,
                    'records' => $deposits
                        ->where('deposit_type', '!=', 'Withdrawal')
                        ->values(),
                    'type' => 'income',
                    'category' => 'member_deposit',
                    'ledger_category' => 'member_deposit',
                    'description' => 'Depositu membru',
                ],
                [
                    'source_key' => $withdrawalSourceKey,
                    'records' => $deposits
                        ->where('deposit_type', 'Withdrawal')
                        ->values(),
                    'type' => 'expense',
                    'category' => 'member_withdrawal',
                    'ledger_category' => 'expense',
                    'description' => 'Levantamentu depositu',
                ],
            ];

            foreach ($groups as $group) {
                $records = $group['records'];

                if ($records->isEmpty()) {
                    Transaction::where(
                        'source_key',
                        $group['source_key']
                    )->delete();

                    continue;
                }

                $members = $records
                    ->map(fn(Deposit $deposit) => [
                        'key' => $deposit->member_number,
                        'name' => $deposit->member?->full_name
                            ?? 'Unknown member',
                    ])
                    ->unique('key')
                    ->values();

                Transaction::updateOrCreate(
                    ['source_key' => $group['source_key']],
                    [
                        'type' => $group['type'],
                        'account_id' => $this->accountId('Office CHTM'),
                        'from_account_id' => null,
                        'to_account_id' => null,
                        'transaction_date' => $date,
                        'amount' => $records->sum(
                            fn(Deposit $deposit) => (float) $deposit->amount
                        ),
                        'category' => $group['category'],
                        'ledger_category' => $group['ledger_category'],
                        'description' => sprintf(
                            '%s nain (%d): %s',
                            $group['description'],
                            $members->count(),
                            $members->pluck('name')->implode(', ')
                        ),
                    ]
                );
            }
        });
    }

    /**
     * Synchronize one bank-transfer repayment.
     * Each payment has its own ledger row.
     */
    public function syncBankPayment(LoanPayment $payment): void
    {
        DB::transaction(function () use ($payment) {
            $sourceKey = "bank-payment:{$payment->id}";

            if ($payment->payment_method !== 'Bank Transfer') {
                Transaction::where('source_key', $sourceKey)->delete();

                return;
            }

            $payment->loadMissing(['loan.member', 'loan.nonmember']);

            $borrowerName = $payment->loan?->member?->full_name
                ?? $payment->loan?->nonmember?->full_name
                ?? 'Unknown borrower';

            Transaction::updateOrCreate(
                ['source_key' => $sourceKey],
                [
                    'type' => 'income',
                    'account_id' => $this->accountId('Bank BNU'),
                    'from_account_id' => null,
                    'to_account_id' => null,
                    'transaction_date' => $payment->payment_date,
                    'amount' => $payment->amount,
                    'category' => 'loan_repayment_bank',
                    'ledger_category' => 'Pagamentu emprestimu',
                    'description' => "Transfer {$borrowerName}",
                ]
            );
        });
    }

    /**
     * Synchronize the ledger after a payment is deleted.
     */
    public function deleteBankPayment(int $paymentId): void
    {
        Transaction::where(
            'source_key',
            "bank-payment:{$paymentId}"
        )->delete();
    }

    private function accountId(string $name): int
    {
        return (int) CashAccount::firstOrCreate(
            ['name' => $name],
            [
                'opening_balance' => null,
                'opening_date' => null,
                'is_active' => true,
            ]
        )->id;
    }

    /**
     * Return a stable identity and display name for a loan borrower.
     *
     * @return array{key: string, name: string}
     */
    private function borrowerDetails(Loan $loan): array
    {
        if ($loan->member) {
            return [
                'key' => 'member:' . $loan->member_number,
                'name' => $loan->member->full_name,
            ];
        }

        if ($loan->nonmember) {
            return [
                'key' => 'nonmember:' . $loan->non_member_number,
                'name' => $loan->nonmember->full_name,
            ];
        }

        return [
            'key' => 'loan:' . $loan->id,
            'name' => 'Unknown borrower',
        ];
    }
}
