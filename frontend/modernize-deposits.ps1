# Modernize all Deposit and DepositReport files with consistent Blue theme

$depositFiles = @(
    "src\modules\SuperAdmin\pages\Deposit.tsx",
    "src\modules\Manager\pages\Deposit.tsx",
    "src\modules\Finance\pages\Deposit.tsx",
    "src\modules\SuperAdmin\pages\DepositReport.tsx",
    "src\modules\Manager\pages\DepositReport.tsx",
    "src\modules\Finance\pages\DepositReport.tsx"
)

foreach ($file in $depositFiles) {
    $fullPath = "c:\Users\ASUS\Documents\C-HTM\frontend\$file"
    if (Test-Path $fullPath) {
        Write-Host "Processing: $file"
        $content = Get-Content $fullPath -Raw
        
        # Update container gradient
        $content = $content -replace 'space-y-5 bg-slate-50/80', 'space-y-6 bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/40'
        
        # Update rounded corners
        $content = $content -replace 'rounded-xl border border-slate-200 bg-white shadow-sm([^"])', 'rounded-2xl border border-slate-200/80 bg-white shadow-lg$1'
        
        # Update button styles
        $old1 = 'bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700'
        $new1 = 'bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg transition hover:scale-105 hover:from-blue-700 hover:to-indigo-700 hover:shadow-xl'
        $content = $content -replace [regex]::Escape($old1), $new1
        
        # Save file
        $content | Set-Content $fullPath -NoNewline
        Write-Host "  Done"
    } else {
        Write-Host "  File not found: $fullPath"
    }
}

Write-Host "All deposit files modernized!"
