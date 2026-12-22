interface SwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  /** id of the element that names this switch. */
  labelledBy?: string;
  describedBy?: string;
  'aria-label'?: string;
}

export function Switch({ checked, onChange, disabled, labelledBy, describedBy, 'aria-label': ariaLabel }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-[22px] w-10 shrink-0 items-center rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
        checked ? 'border-accent/70 bg-accent/30' : 'border-line bg-surface'
      }`}
    >
      <span className={`block h-4 w-4 rounded-full bg-fg transition-transform ${checked ? 'translate-x-[21px]' : 'translate-x-[3px]'}`} />
    </button>
  );
}
