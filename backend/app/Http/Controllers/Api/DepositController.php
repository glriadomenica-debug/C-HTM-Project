<?php

namespace App\Http\Controllers\Api;

use App\Helpers\ApiMessage;
use App\Http\Controllers\Controller;
use App\Models\Deposit;
use App\Models\Member;
use App\Services\AutomaticLedgerService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;

class DepositController extends Controller
{
    public function index()
    {
        try {
            $deposits = Deposit::with('member')->latest()->get();

            return ApiMessage::success(
                'Success get all deposits data',
                $deposits,
                200
            );
        } catch (\Throwable $th) {
            return ApiMessage::error($th->getMessage(), 500);
        }
    }

    public function store(
        Request $request,
        AutomaticLedgerService $ledgerService
    ) {
        $validator = Validator::make($request->all(), [
            'member_number' => 'required|string|exists:members,member_number',
            'amount' => 'required|numeric|gt:0',
            'deposit_date' => 'required|date',
            'deposit_type' => 'required|in:Initial,Regular,Additional,Withdrawal',
            'description' => 'nullable|string|max:255',
        ]);

        if ($validator->fails()) {
            return ApiMessage::error($validator->errors(), 400);
        }

        try {
            $data = $validator->validated();
            $result = DB::transaction(function () use (
                $data,
                $ledgerService
            ) {
                Member::where('member_number', $data['member_number'])
                    ->lockForUpdate()
                    ->firstOrFail();

                if ($data['deposit_type'] === 'Withdrawal') {
                    $availableBalance = $this->getBalanceInCents(
                        $data['member_number']
                    );
                    $amount = (int) round((float) $data['amount'] * 100);

                    if ($amount > $availableBalance) {
                        return [
                            'error' => $this->insufficientBalanceMessage(
                                $availableBalance
                            ),
                        ];
                    }
                }

                $deposit = Deposit::create($data);
                $ledgerService->syncDepositDate(
                    $deposit->deposit_date->toDateString()
                );
                $deposit->load('member');

                return ['deposit' => $deposit];
            });

            if (isset($result['error'])) {
                return ApiMessage::error($result['error'], null, 422);
            }

            return ApiMessage::success(
                'Deposit created successfully',
                $result['deposit'],
                201
            );
        } catch (\Throwable $th) {
            return ApiMessage::error($th->getMessage(), 500);
        }
    }

    public function show(string $id)
    {
        try {
            $deposit = Deposit::with('member')->find($id);

            if (!$deposit) {
                return ApiMessage::error('Deposit not found', 404);
            }

            return ApiMessage::success(
                'Success get deposit data',
                $deposit,
                200
            );
        } catch (\Throwable $th) {
            return ApiMessage::error($th->getMessage(), 500);
        }
    }

    public function update(
        Request $request,
        string $id,
        AutomaticLedgerService $ledgerService
    ) {
        $deposit = Deposit::find($id);

        if (!$deposit) {
            return ApiMessage::error('Deposit not found', 404);
        }

        $validator = Validator::make($request->all(), [
            'member_number' => 'sometimes|required|string|exists:members,member_number',
            'amount' => 'sometimes|required|numeric|gt:0',
            'deposit_date' => 'sometimes|required|date',
            'deposit_type' => 'sometimes|required|in:Initial,Regular,Additional,Withdrawal',
            'description' => 'sometimes|nullable|string|max:255',
        ]);

        if ($validator->fails()) {
            return ApiMessage::error($validator->errors(), 400);
        }

        try {
            $data = $validator->validated();
            $result = DB::transaction(function () use (
                $id,
                $data,
                $ledgerService
            ) {
                $deposit = Deposit::where('id', $id)
                    ->lockForUpdate()
                    ->first();

                if (!$deposit) {
                    return ['error' => 'Deposit not found', 'status' => 404];
                }

                $memberNumber = $data['member_number']
                    ?? $deposit->member_number;
                $memberNumbers = array_unique([
                    $deposit->member_number,
                    $memberNumber,
                ]);
                sort($memberNumbers, SORT_STRING);

                foreach ($memberNumbers as $number) {
                    Member::where('member_number', $number)
                        ->lockForUpdate()
                        ->firstOrFail();
                }

                $depositType = $data['deposit_type']
                    ?? $deposit->deposit_type;
                $amount = (float) ($data['amount'] ?? $deposit->amount);

                if ($depositType === 'Withdrawal') {
                    $availableBalance = $this->getBalanceInCents(
                        $memberNumber,
                        (int) $deposit->id
                    );
                    $amountInCents = (int) round($amount * 100);

                    if ($amountInCents > $availableBalance) {
                        return [
                            'error' => $this->insufficientBalanceMessage(
                                $availableBalance
                            ),
                            'status' => 422,
                        ];
                    }
                }

                $oldDate = $deposit->deposit_date->toDateString();
                $deposit->update($data);
                $newDate = $deposit->deposit_date->toDateString();

                $ledgerService->syncDepositDate($oldDate);

                if ($newDate !== $oldDate) {
                    $ledgerService->syncDepositDate($newDate);
                }

                $deposit->load('member');

                return ['deposit' => $deposit];
            });

            if (isset($result['error'])) {
                return ApiMessage::error(
                    $result['error'],
                    null,
                    $result['status']
                );
            }

            return ApiMessage::success(
                'Deposit updated successfully',
                $result['deposit'],
                200
            );
        } catch (\Throwable $th) {
            return ApiMessage::error($th->getMessage(), 500);
        }
    }

    public function destroy(
        string $id,
        AutomaticLedgerService $ledgerService
    ) {
        try {
            $deleted = DB::transaction(function () use (
                $id,
                $ledgerService
            ) {
                $deposit = Deposit::where('id', $id)
                    ->lockForUpdate()
                    ->first();

                if (!$deposit) {
                    return false;
                }

                Member::where('member_number', $deposit->member_number)
                    ->lockForUpdate()
                    ->firstOrFail();

                $date = $deposit->deposit_date->toDateString();
                $deposit->delete();
                $ledgerService->syncDepositDate($date);

                return true;
            });

            if (!$deleted) {
                return ApiMessage::error('Deposit not found', 404);
            }

            return ApiMessage::success(
                'Deposit deleted successfully',
                null,
                200
            );
        } catch (\Throwable $th) {
            return ApiMessage::error($th->getMessage(), 500);
        }
    }

    private function getBalanceInCents(
        string $memberNumber,
        ?int $exceptDepositId = null
    ): int {
        $query = Deposit::where('member_number', $memberNumber);

        if ($exceptDepositId !== null) {
            $query->where('id', '!=', $exceptDepositId);
        }

        $balance = (float) $query
            ->selectRaw(
                "COALESCE(SUM(CASE WHEN deposit_type = 'Withdrawal' THEN -amount ELSE amount END), 0) as balance"
            )
            ->value('balance');

        return (int) round($balance * 100);
    }

    private function insufficientBalanceMessage(int $availableBalance): string
    {
        return sprintf(
            'Insufficient funds. Available balance is $%s.',
            number_format($availableBalance / 100, 2, '.', ',')
        );
    }
}
