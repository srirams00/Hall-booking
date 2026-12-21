import { cn } from '../../lib/utils'

const VARIANTS = {
  primary: 'bg-[#1A5BFA] text-white hover:bg-[#1449D1] shadow-sm',
  secondary: 'bg-white text-[#0B1F52] border border-[#BFDBFE] hover:bg-[#EFF5FF]',
  accent: 'bg-[#BFDBFE] text-[#0B1F52] hover:bg-[#93C5FD]',
  onBrand: 'bg-white text-[#1A5BFA] hover:bg-[#EFF5FF] shadow-sm',
  onBrandGhost: 'bg-white/12 text-white border border-white/25 hover:bg-white/20',
  ghost: 'text-[#0B1F52] hover:bg-[#EFF5FF]',
  danger: 'bg-rose-600 text-white hover:bg-rose-700',
  success: 'bg-emerald-600 text-white hover:bg-emerald-700',
}

const SIZES = {
  sm: 'min-h-8 px-3 py-1.5 text-xs rounded-lg gap-1.5',
  md: 'min-h-10 px-4 py-2 text-sm rounded-xl gap-2',
  lg: 'min-h-11 px-5 py-2.5 text-sm rounded-xl gap-2',
  icon: 'size-9 rounded-lg',
}

export function Button({ className, variant = 'primary', size = 'md', type = 'button', ...props }) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex max-w-full items-center justify-center font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 disabled:pointer-events-none disabled:opacity-45 cursor-pointer whitespace-nowrap',
        VARIANTS[variant],
        SIZES[size],
        className
      )}
      {...props}
    />
  )
}
