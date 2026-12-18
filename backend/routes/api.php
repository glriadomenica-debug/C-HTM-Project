<?php

use App\Http\Controllers\Api\AuthenticatedUserSettingsController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\DepositController;
use App\Http\Controllers\Api\LoanController;
use App\Http\Controllers\Api\LoanPaymentController;
use App\Http\Controllers\Api\MemberController;
use App\Http\Controllers\Api\NonMemberController;
use App\Http\Controllers\Api\RoleController;
use App\Http\Controllers\Api\TransactionController;
use App\Http\Controllers\Api\UserController;
use Illuminate\Support\Facades\Route;

Route::post('auth/login', [AuthController::class, 'login']);

Route::middleware('auth:sanctum')->group(function () {
    // User and role administration is available to superadmins and managers.
    Route::middleware('role:superadmin,manager')->group(function () {
        Route::post('auth/registration', [AuthController::class, 'registration']);
        Route::apiResource('users', UserController::class)->except(['index']);
        Route::apiResource('roles', RoleController::class);
    });

    // All dashboards currently request user data to display the user count.
    Route::apiResource('users', UserController::class)->only(['index']);

    // Members and non-members are readable by all roles; only operational
    // roles can create, update, or delete them.
    Route::apiResource('members', MemberController::class)->only(['index', 'show']);
    Route::apiResource('nonmembers', NonMemberController::class)->only(['index', 'show']);

    Route::middleware('role:superadmin,manager,administration')->group(function () {
        Route::apiResource('members', MemberController::class)->except(['index', 'show']);
        Route::apiResource('nonmembers', NonMemberController::class)->except(['index', 'show']);
    });

    // Deposit screens are available to superadmins, managers, and finance.
    Route::middleware('role:superadmin,manager,finance')->group(function () {
        Route::apiResource('deposits', DepositController::class);
        Route::get('/cash-accounts', [TransactionController::class, 'accounts']);
        Route::get('/transactions', [TransactionController::class, 'index']);
        Route::post('/transactions', [TransactionController::class, 'store']);
        Route::delete('/transactions/{transaction}', [TransactionController::class, 'destroy']);
    });

    // Loan and loan-payment screens are available to all four roles.
    Route::apiResource('loans', LoanController::class);
    Route::apiResource('loanpayments', LoanPaymentController::class);

    Route::get('profile', [AuthenticatedUserSettingsController::class, 'show']);
    Route::put('profile', [AuthenticatedUserSettingsController::class, 'updateProfile']);
    Route::put('change-password', [AuthenticatedUserSettingsController::class, 'changePassword']);
});
