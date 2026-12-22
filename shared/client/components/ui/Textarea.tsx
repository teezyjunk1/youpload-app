import React, { useId } from 'react';

interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, error, className = '', id, ...props }, ref) => {
    const generatedId = useId();
    const textareaId = id || generatedId;

    return (
      <div className="space-y-1.5 font-sans">
        {label && (
          <label htmlFor={textareaId} className="block text-xs font-medium tracking-tight text-white">
            {label}
          </label>
        )}
        <textarea
          ref={ref}
          id={textareaId}
          className={`w-full px-4 py-2.5 bg-ink border rounded-control text-white placeholder:text-muted/60 focus:outline-none transition-all duration-150 text-sm resize-y min-h-[180px] ${
            error
              ? 'border-accent '
              : 'border-line focus:border-accent '
          } ${className}`}
          {...props}
        />
        {error && (
          <p className="text-xs text-ink font-medium bg-white px-2.5 py-0.5 rounded-full border border-white inline-block">
            {error}
          </p>
        )}
      </div>
    );
  }
);

Textarea.displayName = 'Textarea';
