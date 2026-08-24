import React from 'react';

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  labelOn?: string;
  labelOff?: string;
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
  title?: string;
  showLabels?: boolean;
}

export const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  checked,
  onChange,
  labelOn = 'Ativo',
  labelOff = 'Pausado',
  size = 'md',
  disabled = false,
  title,
  showLabels = true,
}) => {
  const isSm = size === 'sm';
  const isLg = size === 'lg';

  const trackSize = isSm
    ? 'w-8 h-4.5 p-0.5'
    : isLg
    ? 'w-12 h-6.5 p-0.5'
    : 'w-10 h-5.5 p-0.5';

  const thumbSize = isSm
    ? 'w-3.5 h-3.5'
    : isLg
    ? 'w-5.5 h-5.5'
    : 'w-4.5 h-4.5';

  const thumbTranslate = isSm
    ? 'translate-x-3.5'
    : isLg
    ? 'translate-x-5.5'
    : 'translate-x-4.5';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      title={title || (checked ? 'Clique para pausar' : 'Clique para ativar')}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!checked);
      }}
      className={`inline-flex items-center gap-1.5 cursor-pointer select-none group focus:outline-none transition-all ${
        disabled ? 'opacity-50 cursor-not-allowed' : ''
      }`}
    >
      <div
        className={`relative inline-flex items-center shrink-0 rounded-full transition-colors duration-200 ease-in-out border ${trackSize} ${
          checked
            ? 'bg-emerald-500 border-emerald-600 shadow-2xs'
            : 'bg-stone-300 border-stone-400/80 hover:bg-stone-400/60'
        }`}
      >
        <span
          className={`pointer-events-none inline-block rounded-full bg-white shadow-2xs transform ring-0 transition duration-200 ease-in-out ${thumbSize} ${
            checked ? thumbTranslate : 'translate-x-0'
          }`}
        />
      </div>
      {showLabels && (
        <span
          className={`font-bold transition-colors whitespace-nowrap ${
            isSm ? 'text-[10px]' : isLg ? 'text-xs' : 'text-xs'
          } ${checked ? 'text-emerald-700' : 'text-stone-500'}`}
        >
          {checked ? labelOn : labelOff}
        </span>
      )}
    </button>
  );
};
export default ToggleSwitch;
