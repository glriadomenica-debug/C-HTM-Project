# Modernize all MemberSavingSummary and Loan-related files with consistent Blue theme

$files = @(
    # MemberSavingSummary files
    "src\modules\SuperAdmin\pages\MemberSavingSummary.tsx",
    "src\modules\Manager\pages\MemberSavingSummary.tsx",
    "src\modules\Finance\pages\MemberSavingSummary.tsx",
    
    # Loans files
    "src\modules\SuperAdmin\pages\Loans.tsx",
    "src\modules\Administration\pages\Loans.tsx",
    "src\modules\Manager\pages\Loans.tsx",
    "src\modules\Finance\pages\Loans.tsx",
    
    # LoanReport files
    "src\modules\SuperAdmin\pages\LoanReport.tsx",
    "src\modules\Administration\pages\LoanReport.tsx",
    "src\modules\Finance\pages\LoanReport.tsx",
    
    # LoanPayments files
    "src\modules\SuperAdmin\pages\LoanPayments.tsx",
    "src\modules\Administration\pages\LoanPayments.tsx",
    "src\modules\Manager\pages\LoanPayments.tsx",
    "src\modules\Finance\pages\LoanPayments.tsx",
    
    # LoanPayReport files
    "src\modules\SuperAdmin\pages\LoanPayReport.tsx",
    "src\modules\Administration\pages\LoanPayReport.tsx",
    "src\modules\Manager\pages\LoanPayReport.tsx",
    "src\modules\Finance\pages\LoanPayReport.tsx"
)

$updated = 0
$notFound = 0

foreach ($file in $files) {
    $fullPath = "c:\Users\ASUS\Documents\C-HTM\frontend\$file"
    if (Test-Path $fullPath) {
        Write-Host "Processing: $file"
        $content = Get-Content $fullPath -Raw
        
        # 1. Update container background
        $content = $content -replace 'className="min-h-full\s+(?:space-y-\d+\s+)?bg-slate-50/80', 'className="min-h-full space-y-6 bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/40'
        
        # 2. Update sections/cards
        $content = $content -replace 'rounded-xl border border-slate-200 bg-white shadow-sm([^"])', 'rounded-2xl border border-slate-200/80 bg-white shadow-lg backdrop-blur-xl$1'
        
        # 3. Update buttons
        $old1 = 'bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700'
        $new1 = 'bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg transition hover:scale-105 hover:from-blue-700 hover:to-indigo-700 hover:shadow-xl'
        $content = $content -replace [regex]::Escape($old1), $new1
        
        # 4. Update focus states
        $content = $content -replace 'focus:border-blue-500 focus:ring-4 focus:ring-blue-100([^"])', 'focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100$1'
        
        # 5. Update badges
        $old2 = 'rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700 ring-1 ring-inset ring-blue-100'
        $new2 = 'inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-blue-500 to-indigo-500 px-3 py-1 text-xs font-bold text-white shadow-sm'
        $content = $content -replace [regex]::Escape($old2), $new2
        
        # 6. Add print:hidden to headers if not present
        if ($content -match '<header className="[^"]*"') {
            $content = $content -replace '(<header className="[^"]*)"', '$1 print:hidden"'
            $content = $content -replace 'print:hidden print:hidden', 'print:hidden'
        }
        
        # Save
        $content | Set-Content $fullPath -NoNewline
        $updated++
        Write-Host "  Updated" -ForegroundColor Green
    } else {
        Write-Host "  Not found: $file" -ForegroundColor Yellow
        $notFound++
    }
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Summary:" -ForegroundColor Cyan
Write-Host "  Updated: $updated files" -ForegroundColor Green
Write-Host "  Not found: $notFound files" -ForegroundColor Yellow
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "All files modernized with consistent Blue theme!" -ForegroundColor Green
