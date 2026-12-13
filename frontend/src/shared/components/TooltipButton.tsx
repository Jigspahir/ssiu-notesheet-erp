import {
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';

interface TooltipButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  tooltip: string;
  children: ReactNode;
}

interface TooltipCoords {
  top: number;
  left: number;
  placeBelow: boolean;
  alignRight: boolean;
  rightOffset: number;
}

export function TooltipButton({
  tooltip,
  children,
  className = '',
  onClick,
  onMouseEnter,
  onMouseLeave,
  onFocus,
  onBlur,
  ...rest
}: TooltipButtonProps) {
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const [coords, setCoords] = useState<TooltipCoords | null>(null);

  const showTooltip = () => {
    const el = buttonRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const placeBelow = rect.top < 110;
    const alignRight = rect.right > window.innerWidth - 130;

    setCoords({
      top: placeBelow ? rect.bottom + 6 : rect.top - 6,
      left: rect.left + rect.width / 2,
      placeBelow,
      alignRight,
      rightOffset: Math.max(8, window.innerWidth - rect.right),
    });
  };

  const hideTooltip = () => {
    setCoords(null);
  };

  useEffect(() => {
    if (!coords) return;
    const handleDismiss = () => setCoords(null);
    window.addEventListener('scroll', handleDismiss, true);
    window.addEventListener('resize', handleDismiss);
    return () => {
      window.removeEventListener('scroll', handleDismiss, true);
      window.removeEventListener('resize', handleDismiss);
    };
  }, [coords]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={tooltip}
        onMouseEnter={(e) => {
          showTooltip();
          onMouseEnter?.(e);
        }}
        onMouseLeave={(e) => {
          hideTooltip();
          onMouseLeave?.(e);
        }}
        onFocus={(e) => {
          showTooltip();
          onFocus?.(e);
        }}
        onBlur={(e) => {
          hideTooltip();
          onBlur?.(e);
        }}
        onClick={(e) => {
          e.stopPropagation();
          hideTooltip();
          onClick?.(e);
        }}
        className={`inline-flex items-center justify-center rounded-md p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-40 ${className}`}
        {...rest}
      >
        {children}
      </button>

      {coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <span
            role="tooltip"
            style={{
              top: coords.top,
              ...(coords.alignRight
                ? { right: coords.rightOffset }
                : { left: coords.left }),
              transform: coords.alignRight
                ? coords.placeBelow
                  ? 'translateY(0)'
                  : 'translateY(-100%)'
                : coords.placeBelow
                  ? 'translateX(-50%)'
                  : 'translate(-50%, -100%)',
            }}
            className="pointer-events-none fixed z-[80] rounded-md bg-slate-900 px-2 py-1 text-[11px] font-medium whitespace-nowrap text-white shadow-md"
          >
            {tooltip}
          </span>,
          document.body,
        )}
    </>
  );
}
