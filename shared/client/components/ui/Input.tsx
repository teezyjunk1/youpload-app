import React, { useId } from 'react';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, hint, className = '', id, ...props }, ref) => {
    const generatedId = useId();
    const inputId = id || generatedId;

    return (
      <div className="space-y-1.5 relative group font-sans">
        {label && (
          <div className="flex items-center justify-between">
            <label htmlFor={inputId} className="block text-xs font-medium tracking-tight text-white">
              {label}
            </label>
            {hint && <span className="text-xs text-muted tabular-nums">{hint}</span>}
          </div>
        )}
        <div className="relative">
          <input
            ref={ref}
            id={inputId}
            className={`w-full px-4 py-2.5 bg-ink border rounded-control text-white placeholder:text-muted/60 focus:outline-none transition-all duration-150 text-sm ${
              error
                ? 'border-accent '
                : 'border-line focus:border-accent '
            } ${className}`}
            {...props}
          />
          {error && (
            <div className="mt-1.5 text-xs text-ink font-medium bg-white px-2.5 py-0.5 rounded-full border border-white inline-block">
              {error}
            </div>
          )}
        </div>
      </div>
    );
  }
);

Input.displayName = 'Input';
