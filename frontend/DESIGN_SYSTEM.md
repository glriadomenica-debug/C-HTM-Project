# C-HTM Frontend Design System

## 🎨 Modern Design Patterns for All Pages

This document contains reusable design patterns to modernize all remaining pages across SuperAdmin, Administration, Finance, and Manager modules.

---

## 📋 Updated Pages So Far

### ✅ Completed
1. **SuperAdmin Dashboard** - Modern with stats, hero banner, activities
2. **Administration Dashboard** - Enhanced with API integration
3. **Finance Dashboard** - Green theme with quick actions
4. **Manager Dashboard** - Purple theme with management focus
5. **All Sidebars** - Animated with badges and status indicators
6. **All NavBars** - Glassmorphism with gradient avatars

### 🔄 Pages To Update
- Member/Membru pages (all modules)
- Loan/Emprestimu pages (all modules)
- Deposit/Depositu pages (all modules)
- Payment/Pagamentu pages (all modules)
- User/Utilizador pages (all modules)
- Settings pages (all modules)
- Report pages (all modules)

---

## 🎨 Role-Specific Color Themes

### SuperAdmin (Blue/Indigo)
```tsx
gradient: "from-blue-600 via-indigo-600 to-purple-600"
cardColors: {
  primary: "from-blue-50 to-blue-100 border-blue-200 text-blue-600",
  success: "from-emerald-50 to-emerald-100 border-emerald-200 text-emerald-600",
  warning: "from-amber-50 to-amber-100 border-amber-200 text-amber-600",
  danger: "from-red-50 to-red-100 border-red-200 text-red-600"
}
```

### Administration (Blue/Indigo)
```tsx
gradient: "from-blue-600 via-indigo-600 to-purple-600"
// Same as SuperAdmin
```

### Finance (Emerald/Teal)
```tsx
gradient: "from-emerald-600 via-teal-600 to-green-600"
cardColors: {
  primary: "from-emerald-50 to-emerald-100 border-emerald-200 text-emerald-600",
  success: "from-teal-50 to-teal-100 border-teal-200 text-teal-600",
  warning: "from-amber-50 to-amber-100 border-amber-200 text-amber-600",
  danger: "from-red-50 to-red-100 border-red-200 text-red-600"
}
```

### Manager (Purple/Indigo)
```tsx
gradient: "from-purple-600 via-indigo-600 to-blue-600"
cardColors: {
  primary: "from-purple-50 to-purple-100 border-purple-200 text-purple-600",
  success: "from-indigo-50 to-indigo-100 border-indigo-200 text-indigo-600",
  warning: "from-amber-50 to-amber-100 border-amber-200 text-amber-600",
  danger: "from-red-50 to-red-100 border-red-200 text-red-600"
}
```

---

## 🧩 Reusable Component Patterns

### 1. Page Container
```tsx
<div className="min-h-screen bg-gradient-to-br from-slate-50 via-{color}-50/30 to-{color2}-50/40 p-3 sm:p-5 lg:p-6 space-y-6">
  {/* Content */}
</div>
```

### 2. Page Header
```tsx
<div className="relative overflow-hidden rounded-2xl bg-gradient-to-r {gradient} p-6 sm:p-8 shadow-xl">
  <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10 blur-3xl"></div>
  <div className="absolute -bottom-10 -left-10 h-40 w-40 rounded-full bg-white/10 blur-3xl"></div>
  
  <div className="relative">
    <div className="flex items-center gap-2 text-white/90 mb-2">
      <Icon size={20} className="animate-pulse" />
      <span className="text-sm font-semibold">{breadcrumb}</span>
    </div>
    <h1 className="text-2xl sm:text-3xl font-bold text-white">{title}</h1>
    <p className="mt-2 text-base text-white/80">{subtitle}</p>
  </div>
</div>
```

### 3. Stats Card
```tsx
<div className="group relative overflow-hidden rounded-2xl border {borderColor} bg-gradient-to-br {bgColor} p-5 shadow-lg transition-all duration-300 hover:-translate-y-1 hover:shadow-xl">
  <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-white/40 blur-2xl transition-all duration-300 group-hover:scale-150"></div>
  
  <div className="relative">
    <div className="flex items-start justify-between">
      <div className="flex-1">
        <p className="text-sm font-semibold text-slate-600">{title}</p>
        <h2 className="mt-3 text-3xl font-bold text-slate-900">{value}</h2>
      </div>
      <div className={`flex h-14 w-14 items-center justify-center rounded-xl {iconColor} bg-white/60 shadow-lg transition-all duration-300 group-hover:scale-110 group-hover:rotate-6`}>
        <Icon size={28} />
      </div>
    </div>
    <p className="mt-3 text-xs text-slate-500">{description}</p>
  </div>
</div>
```

### 4. Data Table Container
```tsx
<div className="rounded-2xl border border-slate-200 bg-white shadow-lg hover:shadow-xl transition-shadow duration-300">
  <div className="border-b border-slate-200 bg-gradient-to-r from-slate-50 to-slate-100/50 p-5">
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div>
        <h2 className="text-lg font-bold text-slate-900">{title}</h2>
        <p className="text-sm text-slate-600 mt-1">{subtitle}</p>
      </div>
      <div className="flex gap-2">
        {/* Search, filters, actions */}
      </div>
    </div>
  </div>
  
  <div className="p-5">
    {/* Table content */}
  </div>
</div>
```

### 5. Form Card
```tsx
<div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-lg">
  <div className="mb-5">
    <h2 className="text-lg font-bold text-slate-900">{title}</h2>
    <p className="text-sm text-slate-600 mt-1">{description}</p>
  </div>
  
  <form className="space-y-5">
    {/* Form fields */}
  </form>
</div>
```

### 6. Action Button (Primary)
```tsx
<button className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r {gradient} px-4 py-2.5 text-sm font-semibold text-white shadow-lg transition-all hover:shadow-xl hover:scale-105">
  <Icon size={16} />
  {text}
</button>
```

### 7. Action Button (Secondary)
```tsx
<button className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition-all hover:border-{color}-300 hover:bg-{color}-50 hover:text-{color}-700 hover:shadow-md">
  <Icon size={16} />
  {text}
</button>
```

### 8. Search Input
```tsx
<div className="relative">
  <div className="pointer-events-none absolute inset-y-0 left-3 flex items-center">
    <Search size={18} className="text-slate-400" />
  </div>
  <input
    type="search"
    placeholder="Search..."
    className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm outline-none transition focus:border-{color}-500 focus:ring-4 focus:ring-{color}-100"
  />
</div>
```

### 9. Badge
```tsx
// Active/Success
<span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
  Active
</span>

// Warning
<span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-700 ring-1 ring-amber-200">
  Pending
</span>

// Danger
<span className="inline-flex items-center rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-700 ring-1 ring-red-200">
  Inactive
</span>
```

### 10. Empty State
```tsx
<div className="rounded-xl border-2 border-dashed border-slate-300 bg-gradient-to-br from-slate-50 to-slate-100/50 p-8 text-center">
  <div className="mx-auto w-16 h-16 rounded-full bg-gradient-to-br {gradientColors} flex items-center justify-center mb-3">
    <Icon size={32} className="{iconColor}" />
  </div>
  <p className="text-sm font-semibold text-slate-600">{emptyMessage}</p>
  <p className="text-xs text-slate-500 mt-1">{emptyDescription}</p>
</div>
```

### 11. Loading State
```tsx
<div className="flex flex-col items-center justify-center p-12">
  <div className="h-12 w-12 animate-spin rounded-full border-4 border-{color}-200 border-t-{color}-600"></div>
  <p className="mt-4 text-sm font-medium text-slate-600">{loadingMessage}</p>
</div>
```

### 12. Error Alert
```tsx
<div className="rounded-xl border border-red-200 bg-red-50 p-4 shadow-sm">
  <div className="flex items-start gap-3">
    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-red-100 text-red-600">
      <AlertCircle size={20} />
    </div>
    <div className="flex-1">
      <h3 className="font-semibold text-red-800">{errorTitle}</h3>
      <p className="mt-1 text-sm text-red-700">{errorMessage}</p>
    </div>
  </div>
</div>
```

### 13. Success Alert
```tsx
<div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 shadow-sm">
  <div className="flex items-start gap-3">
    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-100 text-emerald-600">
      <CheckCircle size={20} />
    </div>
    <div className="flex-1">
      <h3 className="font-semibold text-emerald-800">{successTitle}</h3>
      <p className="mt-1 text-sm text-emerald-700">{successMessage}</p>
    </div>
  </div>
</div>
```

---

## 🎭 Animation Classes

Add these to your component or global CSS:

```css
@keyframes fade-in-up {
  from {
    opacity: 0;
    transform: translateY(20px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes fade-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

.animate-fade-in-up {
  animation: fade-in-up 0.6s ease-out forwards;
  opacity: 0;
}

.animate-fade-in {
  animation: fade-in 0.4s ease-out forwards;
}
```

Usage:
```tsx
<div 
  className="animate-fade-in-up"
  style={{ animationDelay: `${index * 100}ms` }}
>
  {/* Content */}
</div>
```

---

## 📱 Responsive Patterns

### Grid Layouts
```tsx
// 1-2-4 columns
<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 sm:gap-5">

// 1-2-3 columns
<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 sm:gap-5">

// 1-2 columns
<div className="grid grid-cols-1 gap-4 md:grid-cols-2 sm:gap-5">
```

### Flex Layouts
```tsx
// Stack on mobile, row on desktop
<div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">

// Wrap items
<div className="flex flex-wrap items-center gap-2">
```

---

## 🎯 Icon Usage

Import from lucide-react:
```tsx
import {
  Users, UserCheck, UserX, UserPlus,
  DollarSign, Wallet, CreditCard,
  FileText, File, Files,
  Settings, BarChart3, TrendingUp,
  Search, Filter, Download,
  Plus, Edit, Trash, Eye,
  Check, X, AlertCircle, CheckCircle,
  Clock, Calendar, Activity,
  ChevronDown, ChevronRight, ChevronLeft,
  MoreVertical, MoreHorizontal
} from "lucide-react";
```

---

## 📝 Form Input Pattern

```tsx
<div className="space-y-5">
  <div>
    <label className="block text-sm font-semibold text-slate-700">
      {label} <span className="text-red-500">*</span>
    </label>
    <input
      type="text"
      className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm outline-none transition focus:border-{color}-500 focus:ring-4 focus:ring-{color}-100"
      placeholder={placeholder}
    />
    {error && (
      <p className="mt-1.5 text-xs text-red-600">{error}</p>
    )}
  </div>
</div>
```

---

## 🎨 Quick Reference

### Border Radius
- Small: `rounded-lg` (8px)
- Medium: `rounded-xl` (12px)
- Large: `rounded-2xl` (16px)
- Full: `rounded-full`

### Shadows
- Small: `shadow-sm`
- Medium: `shadow-md`
- Large: `shadow-lg`
- Extra Large: `shadow-xl`
- 2X Large: `shadow-2xl`

### Spacing
- Tight: `gap-2` `space-y-2`
- Normal: `gap-4` `space-y-4`
- Relaxed: `gap-6` `space-y-6`

### Typography
- Heading 1: `text-2xl sm:text-3xl lg:text-4xl font-bold`
- Heading 2: `text-lg sm:text-xl font-bold`
- Heading 3: `text-base sm:text-lg font-semibold`
- Body: `text-sm text-slate-600`
- Small: `text-xs text-slate-500`

---

## ✅ Implementation Checklist

For each page, ensure:

- [ ] Page container with gradient background
- [ ] Modern page header with icon and gradient
- [ ] Enhanced cards with hover effects
- [ ] Proper spacing and padding
- [ ] Responsive grid/flex layouts
- [ ] Modern buttons with icons
- [ ] Loading states with spinners
- [ ] Empty states with illustrations
- [ ] Error/success alerts
- [ ] Smooth animations
- [ ] All functionality preserved
- [ ] All language preserved

---

## 🚀 Priority Order

1. **High Priority** (User-facing, frequently used)
   - Member/Membru pages
   - Loan/Emprestimu pages
   - Payment/Pagamentu pages

2. **Medium Priority** (Administrative)
   - User management pages
   - Deposit pages
   - Settings pages

3. **Low Priority** (Reports, less frequent)
   - Report pages
   - Transaction history
   - Role management

---

This design system ensures consistency across all modules while maintaining role-specific theming!
