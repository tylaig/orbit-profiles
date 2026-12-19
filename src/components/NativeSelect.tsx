import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
  sublabel?: string;
  dotColor?: string;
}

interface NativeSelectProps {
  dark: boolean;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  pill?: boolean;
  title?: string;
  disabled?: boolean;
}

export const NativeSelect: React.FC<NativeSelectProps> = ({
  dark,
  value,
  options,
  onChange,
  placeholder = 'Selecionar...',
  className = '',
  pill = false,
  title,
  disabled = false,
}) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
    openUp: boolean;
  } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => o.value === value);

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUp = spaceBelow < 180 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(120, Math.min(280, openUp ? spaceAbove : spaceBelow));
    const width = Math.max(rect.width, 160);
    const left = Math.min(rect.left, window.innerWidth - width - 12);
    setCoords({
      top: openUp ? rect.top - 6 : rect.bottom + 6,
      left: Math.max(8, left),
      width,
      maxHeight,
      openUp,
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        menuRef.current &&
        !menuRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleScrollOrResize = () => updatePosition();

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [open, updatePosition]);

  return (
    <div className={`relative ${className}`} title={title}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={`w-full flex items-center justify-between gap-2 text-left border transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
          pill ? 'rounded-full px-3.5 py-1.5 text-[12.5px] font-medium' : 'rounded-xl px-3.5 py-2.5 text-[13.5px]'
        } ${
          open
            ? dark
              ? 'bg-[#282A2C] border-[#A8C7FA] text-[#E3E3E3] ring-2 ring-[#A8C7FA]/20'
              : 'bg-white border-[#0B57D0] text-[#1F1F1F] ring-2 ring-[#0B57D0]/15'
            : dark
              ? 'bg-[#282A2C] border-[#3C4043] text-[#E3E3E3] hover:border-[#5F6368]'
              : 'bg-[#F8FAFD] border-[#D2D6DC] text-[#1F1F1F] hover:border-[#0B57D0]/50 hover:bg-white'
        }`}
      >
        <span className="flex items-center gap-2 min-w-0 truncate">
          {selected?.dotColor && (
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: selected.dotColor }}
            />
          )}
          <span className="truncate">{selected ? selected.label : placeholder}</span>
        </span>
        <ChevronDown
          className={`w-4 h-4 shrink-0 opacity-60 transition-transform duration-150 ${
            open ? 'rotate-180 opacity-90' : ''
          }`}
        />
      </button>

      {open &&
        coords &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              top: coords.openUp ? undefined : coords.top,
              bottom: coords.openUp ? window.innerHeight - coords.top : undefined,
              left: coords.left,
              minWidth: coords.width,
              maxWidth: Math.min(380, window.innerWidth - 16),
              maxHeight: coords.maxHeight,
              zIndex: 9999,
            }}
            className={`orbit-pop-in overflow-y-auto rounded-2xl border shadow-2xl p-1.5 ${
              dark
                ? 'bg-[#282A2C] border-[#3C4043] text-[#E3E3E3]'
                : 'bg-white border-[#E1E5EB] text-[#1F1F1F]'
            }`}
          >
            {options.map((opt) => {
              const active = opt.value === value;
              return (
                <button
                  type="button"
                  key={opt.value}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-left text-[13px] transition-colors cursor-pointer ${
                    active
                      ? dark
                        ? 'bg-[#004A77]/70 text-[#C2E7FF] font-semibold'
                        : 'bg-[#E8F0FE] text-[#0B57D0] font-semibold'
                      : dark
                        ? 'hover:bg-white/8 text-[#E3E3E3]'
                        : 'hover:bg-[#F0F4F9] text-[#1F1F1F]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    {opt.dotColor && (
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: opt.dotColor }}
                      />
                    )}
                    <span className="min-w-0">
                      <span className="block truncate">{opt.label}</span>
                      {opt.sublabel && (
                        <span className="block text-[11px] opacity-65 font-normal truncate">
                          {opt.sublabel}
                        </span>
                      )}
                    </span>
                  </span>
                  {active && <Check className="w-4 h-4 shrink-0" />}
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </div>
  );
};
