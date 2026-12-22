import React from 'react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger' | 'teal' | 'purple' | 'yellow' | 'quiet';
  size?: 'sm' | 'md' | 'lg';
  pill?: boolean;
  loading?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  pill = false,
  loading,
  className = '',
  disabled,
  children,
  ...props
}: ButtonProps) {
  // One button shape site-wide; `pill` is accepted for older call sites and ignored.
  void pill;
  const base =
    `inline-flex items-center justify-center font-medium tracking-tight border border-line rounded-control transition-[transform,box-shadow,background-color] duration-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ink disabled:opacity-50 disabled:cursor-not-allowed group relative select-none cursor-pointer `;

  const variants: Record<string, string> = {
    primary: 'bg-accent hover:bg-accent-hover text-ink border-ink btn-lift',
    // Yellow without the hover lift, for menus and modals.
    accent: 'bg-accent hover:bg-accent-hover text-ink !border-transparent active:scale-[0.98]',
    secondary: 'bg-transparent hover:bg-raised hover:border-white text-white',
    ghost: 'bg-transparent hover:bg-surface text-white shadow-none ',
    // For rows of settings, where several buttons sit close together.
    quiet: 'bg-white/[0.08] hover:bg-white/[0.16] !border-transparent text-white',
    danger: 'bg-white hover:bg-accent text-ink',
    teal: 'bg-white hover:bg-accent text-ink',
    purple: 'bg-white hover:bg-accent text-ink',
    yellow: 'bg-accent hover:bg-accent-hover text-ink border-ink btn-lift',
  };

  const sizes: Record<string, string> = {
    sm: 'min-h-9 px-3.5 py-1.5 text-sm gap-1.5',
    md: 'min-h-11 px-5 py-2.5 text-sm gap-2',
    lg: 'min-h-12 px-7 py-3 text-sm sm:text-base gap-2.5',
  };

  return (
    <button
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      type="button"
      disabled={disabled || loading}
      {...props}
    >
      {loading && (
        <svg
          className="animate-spin h-4 w-4 absolute"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
          />
        </svg>
      )}
      <span className={`flex items-center gap-2 ${loading ? 'opacity-0' : 'opacity-100'} transition-opacity`}>
        {children}
      </span>
    </button>
  );
}
