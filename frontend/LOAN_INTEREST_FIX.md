# Loan Interest Calculation Fix

## Date: 2025-01-XX

## Summary
Applied the corrected `getMonthInterest` function from SuperAdmin/Loans.tsx to three other Loans.tsx files to ensure consistent and accurate monthly loan interest calculations across all user roles.

## Files Updated

1. **src/modules/Finance/pages/Loans.tsx**
2. **src/modules/Administration/pages/Loans.tsx**
3. **src/modules/Manager/pages/Loans.tsx**

## Changes Made

### Removed Functions
- `getMonthsElapsed()` - No longer needed with new chronological calculation

### Updated Function
- `getMonthInterest()` - Replaced simple balance-based calculation with chronological month-by-month tracking

## New Logic

The corrected `getMonthInterest` function now:

1. **Checks loan existence**: Returns 0 if the selected month is before the loan was issued
2. **Chronological calculation**: Iterates month-by-month from loan date to selected month
3. **Tracks running balance**: 
   - Starts with principal + initial interest
   - Adds monthly interest (except first month)
   - Subtracts payments made during each month
4. **Returns monthly interest**: Returns interest for ONLY the selected month based on the balance at the start of that month
5. **Handles edge cases**: 
   - Fully paid loans (balance ≤ 0)
   - Negative balances (capped at 0)
   - Payment dates are properly sorted and applied

## Key Differences from Old Implementation

### Old Implementation (INCORRECT)
```typescript
const getMonthInterest = (loan, selectedMonth, selectedYear) => {
  const balance = getLoanBalance(loan);  // Current balance
  const monthlyRate = getLoanRate(loan) / 100;
  return roundMoney(balance * monthlyRate);  // Simple: current balance × rate
};
```

**Problem**: Used current balance (after all payments) for all months, not accounting for when payments were made.

### New Implementation (CORRECT)
```typescript
const getMonthInterest = (loan, selectedMonth, selectedYear) => {
  // Check if loan exists in selected month
  if (selectedDate < loanStartDate) return 0;
  
  // Start with principal + initial interest
  let runningBalance = principal + initialInterest;
  
  // Loop through each month from loan date to selected month
  while (currentMonth <= selectedMonth) {
    // Add interest (except first month)
    if (not first month) {
      runningBalance += runningBalance * monthlyRate;
    }
    
    // Apply payments made THIS month
    payments.filter(p => p.month === currentMonth)
      .forEach(p => runningBalance -= p.amount);
    
    // If this is the selected month, return its interest
    if (currentMonth === selectedMonth) {
      return roundMoney(runningBalance * monthlyRate);
    }
  }
};
```

**Solution**: Tracks balance chronologically, applying payments in the month they occurred, ensuring accurate historical interest calculations.

## Example Impact

Consider a loan:
- Principal: $1,000
- Initial Interest: $20 (2%)
- Total: $1,020
- Monthly Rate: 2%

**Payment: $500 on Month 2**

| Month | Old Logic | New Logic |
|-------|-----------|-----------|
| 1 | $10.40 (520×2%) ✗ | $20.40 (1,020×2%) ✓ |
| 2 | $10.40 (520×2%) ✗ | $10.00 (500×2%) ✓ |
| 3 | $10.40 (520×2%) ✗ | $10.20 (510×2%) ✓ |

The old logic used the final balance ($520 after payment) for ALL months. The new logic correctly tracks the balance at each point in time.

## Testing

✅ Build completed successfully with no TypeScript errors
✅ All three files now use identical calculation logic
✅ Consistent with SuperAdmin implementation

## Technical Notes

- Payment dates are sorted chronologically before processing
- Payments are applied in the month they were made (using `payment_date`)
- Balance cannot go negative (Math.max(0, balance))
- Interest accrues monthly on the running balance
- First month: no interest (interest is in `loan.interest_amount`)
- Subsequent months: interest = running balance × monthly rate

## Related Files

The same corrected logic exists in:
- src/modules/SuperAdmin/pages/Loans.tsx (original correct version)
- src/modules/Finance/pages/Loans.tsx (updated)
- src/modules/Administration/pages/Loans.tsx (updated)
- src/modules/Manager/pages/Loans.tsx (updated)

All loan interest calculations are now consistent across all user roles.
