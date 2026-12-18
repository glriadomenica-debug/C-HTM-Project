<?php

namespace Tests\Feature;

use App\Models\Deposit;
use App\Models\Loan;
use App\Models\LoanPayment;
use App\Models\Member;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class MemberDeletionTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->signInAs('administration');
    }

    public function test_member_with_deposit_cannot_be_deleted(): void
    {
        $member = $this->createMember();

        Deposit::create([
            'member_number' => $member->member_number,
            'amount' => 100,
            'deposit_date' => '2026-12-15',
            'deposit_type' => 'Regular',
        ]);

        $this->assertDeletionIsBlocked($member);
    }

    public function test_member_with_loan_cannot_be_deleted(): void
    {
        $member = $this->createMember();
        $this->createLoan($member);

        $this->assertDeletionIsBlocked($member);
    }

    public function test_member_with_loan_payment_cannot_be_deleted(): void
    {
        $member = $this->createMember();
        $loan = $this->createLoan($member);

        LoanPayment::create([
            'loan_id' => $loan->id,
            'amount' => 50,
            'payment_date' => '2026-12-16',
            'payment_method' => 'Cash',
        ]);

        $this->assertDeletionIsBlocked($member);
    }

    public function test_member_without_financial_records_can_be_deleted(): void
    {
        $member = $this->createMember();

        $this->deleteJson('/api/members/'.$member->id)
            ->assertOk()
            ->assertJsonPath('message', 'Member deleted successfully');

        $this->assertDatabaseMissing('members', ['id' => $member->id]);
    }

    private function assertDeletionIsBlocked(Member $member): void
    {
        $this->deleteJson('/api/members/'.$member->id)
            ->assertStatus(409)
            ->assertJsonPath(
                'message',
                'Cannot delete member because they have deposits, loans, or loan payments.'
            );

        $this->assertDatabaseHas('members', ['id' => $member->id]);
    }

    private function createMember(): Member
    {
        return Member::create([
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
    }

    private function createLoan(Member $member): Loan
    {
        return Loan::create([
            'member_number' => $member->member_number,
            'loan_date' => '2026-12-15',
            'loan_amount' => 500,
            'interest_rate' => 0,
            'interest_amount' => 0,
            'total_amount' => 500,
        ]);
    }
}
