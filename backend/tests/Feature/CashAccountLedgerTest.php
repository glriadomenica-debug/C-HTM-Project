<?php

namespace Tests\Feature;

use App\Models\CashAccount;
use App\Models\Deposit;
use App\Models\Loan;
use App\Models\LoanPayment;
use App\Models\Member;
use App\Models\Transaction;
use App\Services\AutomaticLedgerService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CashAccountLedgerTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->signInAs('finance');
    }

    public function test_november_office_ledger_shows_transfers_and_december_carries_balance_forward(): void
    {
        CashAccount::create([
            'name' => 'Unrelated account',
            'is_active' => true,
        ]);
        $cash = $this->createAccount('Brankas Manleu');
        $office = $this->createAccount('Office CHTM');

        Transaction::create([
            'type' => 'transfer',
            'from_account_id' => $cash->id,
            'to_account_id' => $office->id,
            'transaction_date' => '2026-11-18',
            'amount' => 4500,
            'description' => 'Transfer from Brankas Manleu',
        ]);

        $november = $this->getJson('/api/transactions?month=2026-11')
            ->assertOk();
        $novemberOffice = collect($november->json('accounts'))
            ->firstWhere('name', 'Office CHTM');

        $this->assertSame(0.0, (float) $novemberOffice['opening_balance']);
        $this->assertSame(4500.0, (float) $novemberOffice['closing_balance']);
        $this->assertCount(1, $november->json('data'));

        $december = $this->getJson('/api/transactions?month=2026-12')
            ->assertOk();
        $decemberOffice = collect($december->json('accounts'))
            ->firstWhere('name', 'Office CHTM');

        $this->assertSame(4500.0, (float) $decemberOffice['opening_balance']);
    }

    public function test_daily_loan_and_cash_payment_summaries_include_unique_borrowers_and_totals(): void
    {
        CashAccount::create([
            'name' => 'Unrelated account',
            'is_active' => true,
        ]);
        $bank = $this->createAccount('Bank BNU');
        $office = $this->createAccount('Office CHTM');
        $service = new AutomaticLedgerService;

        $firstBorrower = $this->createMember('CHTM-0001', 'First Borrower');
        $secondBorrower = $this->createMember('CHTM-0002', 'Second Borrower');
        $thirdBorrower = $this->createMember('CHTM-0003', 'Third Borrower');

        $loans = [
            $this->createLoan($firstBorrower, 100),
            $this->createLoan($firstBorrower, 200),
            $this->createLoan($secondBorrower, 300),
            $this->createLoan($thirdBorrower, 400),
        ];

        $service->syncLoanDate('2026-12-17');

        $loanSummary = Transaction::where(
            'source_key',
            'loan-summary:2026-12-17'
        )->firstOrFail();

        $this->assertSame($office->id, $loanSummary->account_id);
        $this->assertSame(1000.0, (float) $loanSummary->amount);
        $this->assertStringContainsString('nain (3)', $loanSummary->description);
        $this->assertStringContainsString('First Borrower', $loanSummary->description);
        $this->assertStringContainsString('Second Borrower', $loanSummary->description);
        $this->assertStringContainsString('Third Borrower', $loanSummary->description);

        foreach ($loans as $index => $loan) {
            LoanPayment::create([
                'loan_id' => $loan->id,
                'amount' => ($index + 1) * 10,
                'payment_date' => '2026-12-18',
                'payment_method' => 'Cash',
            ]);
        }

        $service->syncCashPaymentDate('2026-12-18');

        $cashSummary = Transaction::where(
            'source_key',
            'cash-payment-summary:2026-12-18'
        )->firstOrFail();

        $this->assertSame($office->id, $cashSummary->account_id);
        $this->assertSame(100.0, (float) $cashSummary->amount);
        $this->assertStringContainsString('nain (3)', $cashSummary->description);
        $this->assertStringContainsString('First Borrower', $cashSummary->description);

        $bankPayment = LoanPayment::create([
            'loan_id' => $loans[0]->id,
            'amount' => 15,
            'payment_date' => '2026-12-19',
            'payment_method' => 'Bank Transfer',
        ]);

        $service->syncBankPayment($bankPayment);

        $this->assertDatabaseHas('transactions', [
            'source_key' => 'bank-payment:'.$bankPayment->id,
            'account_id' => $bank->id,
            'amount' => 15,
            'description' => 'Transfer First Borrower',
        ]);
    }

    public function test_monthly_report_rebuilds_existing_loans_payments_and_deposits_into_the_right_accounts(): void
    {
        $otherAccount = $this->createAccount('Unrelated account');
        $office = $this->createAccount('Office CHTM');
        $bank = $this->createAccount('Bank BNU');
        $member = $this->createMember('CHTM-0001', 'Ledger Borrower');
        $loan = $this->createLoan($member, 150);
        LoanPayment::create([
            'loan_id' => $loan->id,
            'amount' => 50,
            'payment_date' => '2026-12-18',
            'payment_method' => 'Cash',
        ]);
        $bankPayment = LoanPayment::create([
            'loan_id' => $loan->id,
            'amount' => 25,
            'payment_date' => '2026-12-18',
            'payment_method' => 'Bank Transfer',
        ]);
        Deposit::create([
            'member_number' => $member->member_number,
            'amount' => 80,
            'deposit_date' => '2026-12-19',
            'deposit_type' => 'Regular',
        ]);
        Deposit::create([
            'member_number' => $member->member_number,
            'amount' => 10,
            'deposit_date' => '2026-12-20',
            'deposit_type' => 'Withdrawal',
        ]);

        Transaction::create([
            'type' => 'expense',
            'account_id' => $otherAccount->id,
            'transaction_date' => '2026-12-17',
            'amount' => 1,
            'source_key' => 'loan-summary:2026-12-17',
        ]);
        Transaction::create([
            'type' => 'income',
            'account_id' => $otherAccount->id,
            'transaction_date' => '2026-12-18',
            'amount' => 1,
            'source_key' => 'bank-payment:'.$bankPayment->id,
        ]);

        $response = $this->getJson('/api/transactions?month=2026-12')
            ->assertOk();

        $this->assertDatabaseHas('transactions', [
            'source_key' => 'loan-summary:2026-12-17',
            'account_id' => $office->id,
            'amount' => 150,
        ]);
        $this->assertDatabaseHas('transactions', [
            'source_key' => 'cash-payment-summary:2026-12-18',
            'account_id' => $office->id,
            'amount' => 50,
        ]);
        $this->assertDatabaseHas('transactions', [
            'source_key' => 'bank-payment:'.$bankPayment->id,
            'account_id' => $bank->id,
            'amount' => 25,
        ]);
        $this->assertDatabaseHas('transactions', [
            'source_key' => 'deposit-summary:2026-12-19',
            'account_id' => $office->id,
            'amount' => 80,
        ]);
        $this->assertDatabaseHas('transactions', [
            'source_key' => 'deposit-withdrawal-summary:2026-12-20',
            'account_id' => $office->id,
            'amount' => 10,
        ]);

        $officeAccount = collect($response->json('accounts'))
            ->firstWhere('name', 'Office CHTM');
        $bankAccount = collect($response->json('accounts'))
            ->firstWhere('name', 'Bank BNU');

        $this->assertSame(-30.0, (float) $officeAccount['closing_balance']);
        $this->assertSame(25.0, (float) $bankAccount['closing_balance']);
    }

    public function test_deposit_create_update_and_delete_keep_office_summary_in_sync(): void
    {
        $member = $this->createMember('CHTM-0001', 'Deposit Member');

        $created = $this->postJson('/api/deposits', [
            'member_number' => $member->member_number,
            'amount' => 100,
            'deposit_date' => '2026-12-17',
            'deposit_type' => 'Regular',
        ])->assertCreated();

        $depositId = $created->json('data.id');

        $this->assertDatabaseHas('transactions', [
            'source_key' => 'deposit-summary:2026-12-17',
            'amount' => 100,
        ]);

        $this->putJson('/api/deposits/'.$depositId, [
            'amount' => 70,
            'deposit_date' => '2026-12-18',
        ])->assertOk();

        $this->assertDatabaseMissing('transactions', [
            'source_key' => 'deposit-summary:2026-12-17',
        ]);
        $this->assertDatabaseHas('transactions', [
            'source_key' => 'deposit-summary:2026-12-18',
            'amount' => 70,
        ]);

        $this->deleteJson('/api/deposits/'.$depositId)->assertOk();

        $this->assertDatabaseMissing('transactions', [
            'source_key' => 'deposit-summary:2026-12-18',
        ]);
    }

    private function createAccount(string $name): CashAccount
    {
        return CashAccount::create([
            'name' => $name,
            'is_active' => true,
        ]);
    }

    private function createMember(string $number, string $name): Member
    {
        return Member::create([
            'member_number' => $number,
            'full_name' => $name,
            'gender' => 'Male',
            'id_card_number' => 'ID-'.$number,
            'phone_number' => '00000000',
            'address' => 'Test address',
            'employer' => 'Test employer',
            'work_location' => 'Test location',
            'membership_status' => 'Active',
        ]);
    }

    private function createLoan(Member $member, float $amount): Loan
    {
        return Loan::create([
            'member_number' => $member->member_number,
            'loan_date' => '2026-12-17',
            'loan_amount' => $amount,
            'interest_rate' => 0,
            'interest_amount' => 0,
            'total_amount' => $amount,
        ]);
    }
}
