<?php

namespace Tests\Feature;

use App\Models\Deposit;
use App\Models\Member;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DepositWithdrawalBalanceTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->signInAs('finance');
    }

    public function test_withdrawal_over_available_balance_is_rejected(): void
    {
        $member = $this->createMember();
        $this->createDeposit($member->member_number, 100, 'Regular');

        $response = $this->postJson('/api/deposits', [
            'member_number' => $member->member_number,
            'amount' => 200,
            'deposit_date' => '2026-12-16',
            'deposit_type' => 'Withdrawal',
        ]);

        $response
            ->assertUnprocessable()
            ->assertJsonPath(
                'message',
                'Insufficient funds. Available balance is $100.00.'
            );

        $this->assertDatabaseCount('deposits', 1);
    }

    public function test_withdrawal_equal_to_available_balance_is_allowed(): void
    {
        $member = $this->createMember();
        $this->createDeposit($member->member_number, 100, 'Regular');

        $this->postJson('/api/deposits', [
            'member_number' => $member->member_number,
            'amount' => 100,
            'deposit_date' => '2026-12-16',
            'deposit_type' => 'Withdrawal',
        ])->assertCreated();

        $this->assertDatabaseCount('deposits', 2);
    }

    public function test_editing_withdrawal_cannot_exceed_available_balance(): void
    {
        $member = $this->createMember();
        $this->createDeposit($member->member_number, 100, 'Regular');
        $withdrawal = $this->createDeposit(
            $member->member_number,
            40,
            'Withdrawal'
        );

        $this->putJson('/api/deposits/' . $withdrawal->id, [
            'amount' => 101,
        ])
            ->assertUnprocessable()
            ->assertJsonPath(
                'message',
                'Insufficient funds. Available balance is $100.00.'
            );

        $this->assertDatabaseHas('deposits', [
            'id' => $withdrawal->id,
            'amount' => 40,
        ]);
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

    private function createDeposit(
        string $memberNumber,
        float $amount,
        string $type
    ): Deposit {
        return Deposit::create([
            'member_number' => $memberNumber,
            'amount' => $amount,
            'deposit_date' => '2026-12-15',
            'deposit_type' => $type,
        ]);
    }
}
