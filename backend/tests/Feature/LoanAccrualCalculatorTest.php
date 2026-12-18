<?php

namespace Tests\Feature;

use App\Models\Loan;
use App\Models\Member;
use App\Services\AutomaticLedgerService;
use App\Services\LoanAccrualCalculator;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class LoanAccrualCalculatorTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->signInAs('finance');
    }

    public function test_first_monthly_interest_is_due_after_loan_month(): void
    {
        $loan = $this->createLoan();

        $snapshot = app(LoanAccrualCalculator::class)->snapshot(
            $loan,
            '2026-11-30'
        );

        $this->assertEquals(4.0, $snapshot['monthly_interest']);
        $this->assertEquals(104.0, $snapshot['amount_due']);
        $this->assertEquals(104.0, $snapshot['balance']);
    }

    public function test_partial_payment_carries_remaining_balance_with_monthly_interest(): void
    {
        $loan = $this->createLoan();
        $loan->payments()->create([
            'amount' => 50,
            'payment_date' => '2026-11-15',
            'payment_method' => 'Cash',
        ]);

        $calculator = app(LoanAccrualCalculator::class);
        $december = $calculator->snapshot($loan, '2026-12-31');

        $this->assertEquals(2.16, $december['monthly_interest']);
        $this->assertEquals(56.16, $december['amount_due']);
        $this->assertEquals(56.16, $december['balance']);

        $loan->payments()->create([
            'amount' => 50,
            'payment_date' => '2026-12-15',
            'payment_method' => 'Cash',
        ]);

        $january = $calculator->snapshot($loan, '2027-01-31');

        $this->assertEquals(0.25, $january['monthly_interest']);
        $this->assertEquals(6.41, $january['amount_due']);
        $this->assertEquals(6.41, $january['balance']);
    }

    public function test_paid_off_loan_does_not_accrue_more_interest(): void
    {
        $loan = $this->createLoan();
        $loan->payments()->create([
            'amount' => 104,
            'payment_date' => '2026-11-15',
            'payment_method' => 'Cash',
        ]);

        $snapshot = app(LoanAccrualCalculator::class)->snapshot(
            $loan,
            '2026-12-31'
        );

        $this->assertEquals(0.0, $snapshot['monthly_interest']);
        $this->assertEquals(0.0, $snapshot['amount_due']);
        $this->assertEquals(0.0, $snapshot['balance']);
    }

    public function test_payment_api_rejects_amount_above_accrued_balance(): void
    {
        $loan = $this->createLoan();
        $loan->payments()->create([
            'amount' => 50,
            'payment_date' => '2026-11-15',
            'payment_method' => 'Cash',
        ]);

        $response = $this->postJson('/api/loanpayments', [
            'loan_id' => $loan->id,
            'amount' => 56.17,
            'payment_date' => '2026-12-15',
            'payment_method' => 'Cash',
        ]);
        $response
            ->assertUnprocessable()
            ->assertJsonPath(
                'message',
                'Payment exceeds the remaining balance of $56.16.'
            );

        $this->assertDatabaseCount('loanpayments', 1);
    }

    public function test_payment_api_accepts_the_accrued_monthly_amount(): void
    {
        $loan = $this->createLoan();
        $loan->payments()->create([
            'amount' => 50,
            'payment_date' => '2026-11-15',
            'payment_method' => 'Cash',
        ]);

        $this->mock(AutomaticLedgerService::class)
            ->shouldReceive('syncCashPaymentDate')
            ->once()
            ->with('2026-12-15');

        $this->postJson('/api/loanpayments', [
            'loan_id' => $loan->id,
            'amount' => 56.16,
            'payment_date' => '2026-12-15',
            'payment_method' => 'Cash',
        ])->assertOk();

        $this->assertDatabaseHas('loanpayments', [
            'loan_id' => $loan->id,
            'amount' => 56.16,
        ]);
    }

    private function createLoan(): Loan
    {
        $member = Member::create([
            'member_number' => 'CHTM-0001',
            'full_name' => 'Test Member',
            'gender' => 'Male',
            'id_card_number' => 'ID-0001',
            'phone_number' => '00000000',
            'address' => 'Test address',
            'employer' => 'Test employer',
            'work_location' => 'Test location',
            'membership_status' => 'Active',
        ]);

        return Loan::create([
            'member_number' => $member->member_number,
            'loan_date' => '2026-10-10',
            'loan_amount' => 100,
            'interest_rate' => 4,
            'interest_amount' => 4,
            'total_amount' => 104,
        ]);
    }
}
