# Modernize DepositReport.tsx files

$files = @(
    "src\modules\SuperAdmin\pages\DepositReport.tsx",
    "src\modules\Manager\pages\DepositReport.tsx",
    "src\modules\Finance\pages\DepositReport.tsx"
)

foreach ($file in $files) {
    $fullPath = "c:\Users\ASUS\Documents\C-HTM\frontend\$file"
    if (Test-Path $fullPath) {
        Write-Host "Modernizing: $file"
        $content = Get-Content $fullPath -Raw
        
        # Add Lucide icons if not present
        if ($content -notmatch 'from "lucide-react"') {
            $oldImport = 'import api from "../../../services/api";'
            $newImport = @'
import { FileText, Download, Printer, Calendar, TrendingUp, DollarSign, Sparkles } from "lucide-react";
import api from "../../../services/api";
'@
            $content = $content -replace [regex]::Escape($oldImport), $newImport
        }
        
        # Update container
        $content = $content -replace 'className="min-h-full\s+(?:space-y-\d+\s+)?bg-slate-50/80', 'className="min-h-full space-y-6 bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/40'
        
        # Update sections
        $content = $content -replace 'rounded-xl border border-slate-200 bg-white shadow-sm', 'rounded-2xl border border-slate-200/80 bg-white shadow-lg backdrop-blur-xl'
        
        # Update buttons
        $old1 = 'bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700'
        $new1 = 'bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg transition hover:scale-105 hover:from-blue-700 hover:to-indigo-700 hover:shadow-xl'
        $content = $content -replace [regex]::Escape($old1), $new1
        
        # Save
        $content | Set-Content $fullPath -NoNewline
        Write-Host "  Done"
    }
}

Write-Host "`nAll DepositReport files modernized!"
