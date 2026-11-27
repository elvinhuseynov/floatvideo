import { useId } from 'react';

interface ToggleProps {
  label: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}

/** Accessible switch (a checkbox with role="switch"). */
export function Toggle({ label, description, checked, disabled, onChange }: ToggleProps) {
  const id = useId();
  const descId = description ? `${id}-desc` : undefined;
  return (
    <div className="fv-row">
      <label className="fv-row__text" htmlFor={id}>
        <span className="fv-row__label">{label}</span>
        {description && (
          <span className="fv-row__desc" id={descId}>
            {description}
          </span>
        )}
      </label>
      <input
        id={id}
        className="fv-switch"
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        aria-describedby={descId}
        onChange={(e) => onChange(e.currentTarget.checked)}
      />
    </div>
  );
}
