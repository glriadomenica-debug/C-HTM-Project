# Fully modernize Deposit.tsx files with hero banner and stats

$files = @(
    "src\modules\SuperAdmin\pages\Deposit.tsx",
    "src\modules\Manager\pages\Deposit.tsx",
    "src\modules\Finance\pages\Deposit.tsx"
)

foreach ($file in $files) {
    $fullPath = "c:\Users\ASUS\Documents\C-HTM\frontend\$file"
    if (Test-Path $fullPath) {
        Write-Host "Modernizing: $file"
        $content = Get-Content $fullPath -Raw
        
        # Add Lucide icons to imports
        $content = $content -replace '// import \{[^}]+\} from "lucide-react";', ''
        
        $oldImport = 'import api from "../../../services/api";'
        $newImport = @'
import {
  Wallet,
  Plus,
  Search,
  Download,
  ChevronDown,
  RefreshCw,
  Edit2,
  Trash2,
  CheckCircle,
  AlertCircle,
  X,
  Sparkles,
  TrendingUp,
  DollarSign,
} from "lucide-react";
import api from "../../../services/api";
'@
        
        if ($content -notmatch 'from "lucide-react"') {
            $content = $content -replace [regex]::Escape($oldImport), $newImport
        }
        
        # Replace old header with modern hero banner
        $oldHeader = @'
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-\[0\.18em\] text-blue-700">
            C-HTM / Jestaun Finanseiru
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Dadus depositu
          </h1>
        </div>
        <button
          type="button"
          onClick=\{openCreateForm\}
          className="[^"]+cursor-pointer"
        >
          <Icon name="plus" />
          Aumenta depositu
        </button>
      </header>
'@
        
        $newHero = @'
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
              <Wallet className="h-8 w-8 text-white" strokeWidth={2} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-3xl font-bold text-white sm:text-4xl">
                  Depositu
                </h1>
                <Sparkles className="h-6 w-6 animate-pulse text-yellow-300" />
              </div>
              <p className="mt-2 text-base text-blue-100">
                Jestaun kompletu depositu membru kooperativa C-HTM
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-blue-100">
                <span className="flex items-center gap-1.5">
                  <DollarSign className="h-4 w-4" />
                  {deposits.length} Transasaun
                </span>
                <span className="text-blue-200">•</span>
                <span>Total: ${totalAmount.toFixed(2)}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={openCreateForm}
            className="group inline-flex items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-semibold text-blue-600 shadow-lg transition hover:scale-105 hover:bg-blue-50 hover:shadow-xl active:scale-100 cursor-pointer"
          >
            <Plus className="h-5 w-5 transition group-hover:rotate-12" strokeWidth={2} />
            Aumenta Depositu Foun
          </button>
        </div>
      </div>
'@
        
        # Use regex to replace header section
        $content = $content -replace '(?s)<header className="flex flex-col gap-4[^>]+>.*?</header>', $newHero
        
        # Replace Icon component calls with Lucide components
        $content = $content -replace '<Icon name="plus" />', '<Plus className="h-5 w-5" strokeWidth={2} />'
        $content = $content -replace '<Icon name="search" />', '<Search className="h-5 w-5" strokeWidth={2} />'
        $content = $content -replace '<Icon name="edit" />', '<Edit2 className="h-4 w-4" strokeWidth={2} />'
        $content = $content -replace '<Icon name="trash" />', '<Trash2 className="h-4 w-4" strokeWidth={2} />'
        $content = $content -replace '<Icon name="refresh" />', '<RefreshCw className="h-4 w-4" strokeWidth={2} />'
        $content = $content -replace '<Icon name="download" />', '<Download className="h-5 w-5" strokeWidth={2} />'
        $content = $content -replace '<Icon name="chevron" />', '<ChevronDown className="h-4 w-4" strokeWidth={2} />'
        $content = $content -replace '<Icon name="check" />', '<CheckCircle className="h-5 w-5" strokeWidth={2} />'
        $content = $content -replace '<Icon name="warning" />', '<AlertCircle className="h-6 w-6" strokeWidth={2} />'
        $content = $content -replace '<Icon name="close" />', '<X className="h-5 w-5" strokeWidth={2} />'
        $content = $content -replace '<Icon name="x" />', '<X className="h-5 w-5" strokeWidth={2} />'
        
        # Save
        $content | Set-Content $fullPath -NoNewline
        Write-Host "  Done"
    }
}

Write-Host "`nAll Deposit files fully modernized!"
