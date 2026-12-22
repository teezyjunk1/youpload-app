import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { MotionRoot } from './MotionRoot';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  hideHeader?: boolean;
  children: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  headerAction?: React.ReactNode;
}

export function Modal({
  isOpen,
  onClose,
  title = '',
  hideHeader = false,
  children,
  size = 'md',
  headerAction,
}: ModalProps) {
  const titleId = useId();
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (isOpen) {
      const previousOverflow = document.body.style.overflow;
      const previousPaddingRight = document.body.style.paddingRight;
      const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
      document.body.style.overflow = 'hidden';
      if (scrollbarWidth > 0) {
        document.body.style.paddingRight = `${scrollbarWidth}px`;
      }
      const handleEsc = (e: KeyboardEvent) => {
        if (e.key === 'Escape') onCloseRef.current();
      };
      window.addEventListener('keydown', handleEsc);
      return () => {
        document.body.style.overflow = previousOverflow;
        document.body.style.paddingRight = previousPaddingRight;
        window.removeEventListener('keydown', handleEsc);
      };
    }
  }, [isOpen]);

  const sizes: Record<string, string> = {
    sm: 'max-w-sm',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
  };

  return createPortal(
    <MotionRoot>
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-6 md:p-8 font-sans overflow-hidden"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 bg-black/75"
            aria-hidden="true"
            onClick={onClose}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            style={{ willChange: 'transform, opacity' }}
            className={`relative ${sizes[size]} w-full max-h-[85vh] flex flex-col bg-surface border border-line rounded-card overflow-hidden`}
          >
            {hideHeader ? (
              <>
                <span id={titleId} className="sr-only">{title}</span>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close dialog"
                  className="absolute top-4 right-4 z-20 w-8 h-8 rounded-full bg-inset hover:bg-white/10 flex items-center justify-center text-muted hover:text-white transition-colors cursor-pointer"
                >
                  <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                    <path d="M18 6L6 18M6 6l12 12" />
                  </svg>
                </button>
              </>
            ) : (
              <div
                className="flex items-center justify-between px-5 sm:px-6 py-3.5 border-b border-line-soft shrink-0 relative z-10"
              >
                <h3 id={titleId} className="text-base font-medium tracking-tight text-white truncate pr-2">{title}</h3>
                <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                  {headerAction}
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close dialog"
                    className="w-8 h-8 flex items-center justify-center rounded-full text-muted hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                      <path d="M18 6L6 18M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              </div>
            )}
            <div className={`flex-1 min-h-0 overflow-y-auto relative z-10 custom-scrollbar text-white ${hideHeader ? 'p-6 sm:p-7' : 'px-5 sm:px-6 py-4 sm:py-5'}`}>
              {children}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
    </MotionRoot>,
    document.body
  );
}
