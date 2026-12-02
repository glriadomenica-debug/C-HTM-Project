# Modernize remaining loan and savings pages with hero banners and Lucide icons

$updates = @{
    # MemberSavingSummary files
    "src\modules\SuperAdmin\pages\MemberSavingSummary.tsx" = @{
        icon = "PiggyBank"
        title = "Rezumu Poupança Membru"
        subtitle = "Vizualizasaun kompletu kona-ba poupança membru sira C-HTM"
        statIcon = "TrendingUp"
        imports = "PiggyBank, Search, RefreshCw, Sparkles, TrendingUp, DollarSign"
    }
    "src\modules\Manager\pages\MemberSavingSummary.tsx" = @{
        icon = "PiggyBank"
        title = "Rezumu Poupança Membru"
        subtitle = "Vizualizasaun kompletu kona-ba poupança membru sira C-HTM"
        statIcon = "TrendingUp"
        imports = "PiggyBank, Search, RefreshCw, Sparkles, TrendingUp, DollarSign"
    }
    "src\modules\Finance\pages\MemberSavingSummary.tsx" = @{
        icon = "PiggyBank"
        title = "Rezumu Poupança Membru"
        subtitle = "Vizualizasaun kompletu kona-ba poupança membru sira C-HTM"
        statIcon = "TrendingUp"
        imports = "PiggyBank, Search, RefreshCw, Sparkles, TrendingUp, DollarSign"
    }
    
    # LoanReport files
    "src\modules\SuperAdmin\pages\LoanReport.tsx" = @{
        icon = "FileText"
        title = "Relatóriu Emprestimu"
        subtitle = "Relatóriu kompletu emprestimu membru no non-membru C-HTM"
        statIcon = "TrendingUp"
        imports = "FileText, Search, RefreshCw, Sparkles, TrendingUp, Download, Printer"
    }
    "src\modules\Administration\pages\LoanReport.tsx" = @{
        icon = "FileText"
        title = "Relatóriu Emprestimu"
        subtitle = "Relatóriu kompletu emprestimu membru no non-membru C-HTM"
        statIcon = "TrendingUp"
        imports = "FileText, Search, RefreshCw, Sparkles, TrendingUp, Download, Printer"
    }
    "src\modules\Finance\pages\LoanReport.tsx" = @{
        icon = "FileText"
        title = "Relatóriu Emprestimu"
        subtitle = "Relatóriu kompletu emprestimu membru no non-membru C-HTM"
        statIcon = "TrendingUp"
        imports = "FileText, Search, RefreshCw, Sparkles, TrendingUp, Download, Printer"
    }
    
    # LoanPayments files
    "src\modules\SuperAdmin\pages\LoanPayments.tsx" = @{
        icon = "Banknote"
        title = "Pagamentu Emprestimu"
        subtitle = "Jestaun kompletu pagamentu emprestimu C-HTM"
        statIcon = "DollarSign"
        imports = "Banknote, Plus, Search, RefreshCw, Sparkles, DollarSign, TrendingUp"
    }
    "src\modules\Administration\pages\LoanPayments.tsx" = @{
        icon = "Banknote"
        title = "Pagamentu Emprestimu"
        subtitle = "Jestaun kompletu pagamentu emprestimu C-HTM"
        statIcon = "DollarSign"
        imports = "Banknote, Plus, Search, RefreshCw, Sparkles, DollarSign, TrendingUp"
    }
    "src\modules\Manager\pages\LoanPayments.tsx" = @{
        icon = "Banknote"
        title = "Pagamentu Emprestimu"
        subtitle = "Jestaun kompletu pagamentu emprestimu C-HTM"
        statIcon = "DollarSign"
        imports = "Banknote, Plus, Search, RefreshCw, Sparkles, DollarSign, TrendingUp"
    }
    "src\modules\Finance\pages\LoanPayments.tsx" = @{
        icon = "Banknote"
        title = "Pagamentu Emprestimu"
        subtitle = "Jestaun kompletu pagamentu emprestimu C-HTM"
        statIcon = "DollarSign"
        imports = "Banknote, Plus, Search, RefreshCw, Sparkles, DollarSign, TrendingUp"
    }
    
    # LoanPayReport files
    "src\modules\SuperAdmin\pages\LoanPayReport.tsx" = @{
        icon = "Receipt"
        title = "Relatóriu Pagamentu"
        subtitle = "Relatóriu kompletu pagamentu emprestimu C-HTM"
        statIcon = "TrendingUp"
        imports = "Receipt, Search, RefreshCw, Sparkles, TrendingUp, Download, Printer"
    }
    "src\modules\Administration\pages\LoanPayReport.tsx" = @{
        icon = "Receipt"
        title = "Relatóriu Pagamentu"
        subtitle = "Relatóriu kompletu pagamentu emprestimu C-HTM"
        statIcon = "TrendingUp"
        imports = "Receipt, Search, RefreshCw, Sparkles, TrendingUp, Download, Printer"
    }
    "src\modules\Manager\pages\LoanPayReport.tsx" = @{
        icon = "Receipt"
        title = "Relatóriu Pagamentu"
        subtitle = "Relatóriu kompletu pagamentu emprestimu C-HTM"
        statIcon = "TrendingUp"
        imports = "Receipt, Search, RefreshCw, Sparkles, TrendingUp, Download, Printer"
    }
    "src\modules\Finance\pages\LoanPayReport.tsx" = @{
        icon = "Receipt"
        title = "Relatóriu Pagamentu"
        subtitle = "Relatóriu kompletu pagamentu emprestimu C-HTM"
        statIcon = "TrendingUp"
        imports = "Receipt, Search, RefreshCw, Sparkles, TrendingUp, Download, Printer"
    }
}

$updated = 0
$errors = 0

foreach ($file in $updates.Keys) {
    $fullPath = "c:\Users\ASUS\Documents\C-HTM\frontend\$file"
    
    if (-not (Test-Path $fullPath)) {
        Write-Host "File not found: $file" -ForegroundColor Yellow
        continue
    }
    
    Write-Host "Processing: $file" -ForegroundColor Cyan
    $config = $updates[$file]
    $content = Get-Content $fullPath -Raw
    
    try {
        # 1. Add Lucide imports if not present
        if ($content -notmatch 'from "lucide-react"') {
            $content = $content -replace '(import\s+\{[^}]+\}\s+from\s+"react";)', "`$1`nimport {`n  $($config.imports)`n} from `"lucide-react`";"
        } else {
            # Update existing lucide imports
            $content = $content -replace 'import\s+\{[^}]+\}\s+from\s+"lucide-react";', "import {`n  $($config.imports)`n} from `"lucide-react`";"
        }
        
        # 2. Update main container background
        $content = $content -replace 'className="min-h-screen\s+bg-gray-50\s+p-\d+\s+sm:p-\d+\s+lg:p-\d+"', 'className="min-h-full space-y-6 bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/40 p-3 sm:space-y-6 sm:p-5 lg:p-6"'
        
        # 3. Create hero banner template
        $heroBanner = @"
      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-600 p-6 shadow-xl print:hidden sm:p-8">
        {/* Animated background blobs */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -right-16 -top-16 h-64 w-64 animate-blob rounded-full bg-blue-400/30 mix-blend-overlay blur-3xl" />
          <div className="animation-delay-2000 absolute -left-20 top-20 h-64 w-64 animate-blob rounded-full bg-indigo-400/30 mix-blend-overlay blur-3xl" />
          <div className="animation-delay-4000 absolute -bottom-16 left-1/2 h-64 w-64 animate-blob rounded-full bg-purple-400/30 mix-blend-overlay blur-3xl" />
        </div>

        <div className="relative z-10 flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-xl ring-1 ring-white/30">
              <$($config.icon) className="h-8 w-8 text-white" strokeWidth={2} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-3xl font-bold text-white sm:text-4xl">
                  $($config.title)
                </h1>
                <Sparkles className="h-6 w-6 animate-pulse text-yellow-300" />
              </div>
              <p className="mt-2 text-base text-blue-100">
                $($config.subtitle)
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl space-y-6">
"@
        
        # 4. Find and replace the page header section with hero banner
        # Pattern 1: Look for <div className="mx-auto max-w-7xl space-y-6"> after return statement
        if ($content -match '(?s)return\s*\(\s*<div className="min-h-[^>]+>\s*<div className="mx-auto max-w-7xl space-y-6">') {
            $content = $content -replace '(?s)(return\s*\(\s*<div className="min-h-[^>]+>)\s*<div className="mx-auto max-w-7xl space-y-6">', "`$1`n$heroBanner"
        }
        # Pattern 2: Look for simple header with title
        elseif ($content -match '(?s)<div className="mx-auto max-w-7xl space-y-6">\s*\{/\*\s*Page Header\s*\*/\}') {
            $content = $content -replace '(?s)(<div className="mx-auto max-w-7xl space-y-6">)\s*\{/\*\s*Page Header\s*\*/\}[^}]+\{[^}]+\}[^}]+\{[^}]+\}[^<]+</div>', "$heroBanner"
        }
        
        # 5. Update search input styles
        $content = $content -replace 'className="w-full rounded-lg border border-gray-300 py-2\.5 pl-10 pr-3 text-sm[^"]*"', 'className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100 cursor-pointer"'
        
        # 6. Update button styles
        $content = $content -replace 'className="inline-flex\s+cursor-pointer\s+items-center\s+justify-center\s+gap-2\s+rounded-lg\s+bg-blue-600[^"]*"', 'className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg transition hover:scale-105 hover:from-blue-700 hover:to-indigo-700 hover:shadow-xl active:scale-100 cursor-pointer"'
        
        # 7. Update card/section backgrounds
        $content = $content -replace 'className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm"', 'className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-lg backdrop-blur-xl"'
        $content = $content -replace 'className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm"', 'className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-lg backdrop-blur-xl"'
        
        # 8. Update select/dropdown styles
        $content = $content -replace 'className="cursor-pointer rounded-lg border border-gray-300 bg-white px-3 py-2\.5 text-sm[^"]*"', 'className="cursor-pointer rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100"'
        
        # Save the file
        $content | Set-Content $fullPath -NoNewline
        $updated++
        Write-Host "  ✓ Updated successfully" -ForegroundColor Green
        
    } catch {
        Write-Host "  ✗ Error: $_" -ForegroundColor Red
        $errors++
    }
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Summary:" -ForegroundColor Cyan
Write-Host "  Successfully updated: $updated files" -ForegroundColor Green
Write-Host "  Errors: $errors files" -ForegroundColor $(if ($errors -gt 0) { "Red" } else { "Green" })
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Build the project to check for any issues!" -ForegroundColor Yellow
