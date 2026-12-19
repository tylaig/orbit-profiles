import React, { useEffect, useRef, useState } from 'react';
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
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={`relative ${className}`} title={title}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full flex items-center justify-between gap-2 text-left border transition-all cursor-pointer ${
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

      {open && (
        <div
          className={`orbit-pop-in absolute z-50 mt-1.5 min-w-full w-max max-w-[320px] max-h-[260px] overflow-y-auto rounded-2xl border shadow-2xl p-1.5 ${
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
        </div>
      )}
    </div>
  );
};
