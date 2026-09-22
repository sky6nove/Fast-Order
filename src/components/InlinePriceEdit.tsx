import React, { useState, useRef, useEffect } from 'react';
import { Check, Edit3 } from 'lucide-react';

interface InlinePriceEditProps {
  value: number;
  onSave: (newPrice: number) => void;
  prefix?: string;
  className?: string;
  inputClassName?: string;
  title?: string;
  min?: number;
}

export const InlinePriceEdit: React.FC<InlinePriceEditProps> = ({
  value,
  onSave,
  prefix = 'R$ ',
  className = '',
  inputClassName = '',
  title = 'Clique para editar o preço (salva automaticamente ao clicar fora)',
  min = 0,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [tempValue, setTempValue] = useState('');
  const [justSaved, setJustSaved] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isEditing) {
      // Initialize with Brazilian format e.g. "29,90"
      setTempValue(value.toFixed(2).replace('.', ','));
      const timer = setTimeout(() => {
        if (inputRef.current) {
          inputRef.current.focus();
          inputRef.current.select();
        }
      }, 30);
      return () => clearTimeout(timer);
    }
  }, [isEditing, value]);

  const handleCommit = () => {
    if (!isEditing) return;
    setIsEditing(false);

    const cleanStr = tempValue.replace(/[^\d.,]/g, '').replace(',', '.');
    const parsed = parseFloat(cleanStr);

    if (!isNaN(parsed) && parsed >= min) {
      const rounded = Math.round(parsed * 100) / 100;
      if (Math.abs(rounded - value) > 0.001) {
        onSave(rounded);
        setJustSaved(true);
        setTimeout(() => setJustSaved(false), 1800);
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleCommit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setIsEditing(false);
    }
  };

  if (isEditing) {
    return (
      <div
        className="inline-flex items-center gap-1 bg-white px-1.5 py-0.5 rounded-lg border-2 border-[#D94B2B] shadow-xs z-20"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="text-[11px] font-bold text-stone-500 select-none">
          {prefix.trim()}
        </span>
        <input
          ref={inputRef}
          type="text"
          value={tempValue}
          onChange={(e) => setTempValue(e.target.value)}
          onBlur={handleCommit}
          onKeyDown={handleKeyDown}
          className={`w-16 sm:w-20 px-1 py-0.5 text-xs sm:text-sm font-bold text-stone-900 focus:outline-none bg-transparent ${inputClassName}`}
        />
      </div>
    );
  }

  return (
    <span
      role="button"
      tabIndex={0}
      onClick={(e) => {
        e.stopPropagation();
        setIsEditing(true);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          setIsEditing(true);
        }
      }}
      title={title}
      className={`group/price relative inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 -mx-1.5 transition-all text-left cursor-pointer hover:bg-amber-50 hover:text-[#B83214] border border-transparent hover:border-amber-300 select-none ${className}`}
    >
      <span className="font-inherit">
        {prefix}
        {value.toFixed(2).replace('.', ',')}
      </span>
      {justSaved ? (
        <span className="text-emerald-600 bg-emerald-50 p-0.5 rounded-full border border-emerald-300 animate-in fade-in zoom-in-50 duration-200">
          <Check size={11} className="stroke-[3]" />
        </span>
      ) : (
        <Edit3
          size={11}
          className="text-stone-400 opacity-0 group-hover/price:opacity-100 transition-opacity shrink-0"
        />
      )}
    </span>
  );
};
