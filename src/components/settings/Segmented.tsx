import { useId } from 'react';

interface SegmentedProps<T extends string> {
  label: string;
  description?: string;
  value: T;
  options: readonly { value: T; label: string }[];
  disabled?: boolean;
  onChange: (value: T) => void;
}

/** Small radio-group rendered as a segmented control. */
export function Segmented<T extends string>({
  label,
  description,
  value,
  options,
  disabled,
  onChange,
}: SegmentedProps<T>) {
  const id = useId();
  return (
    <div className="fv-row">
      <div className="fv-row__text" id={`${id}-label`}>
        <span className="fv-row__label">{label}</span>
        {description && <span className="fv-row__desc">{description}</span>}
      </div>
      <div className="fv-segmented" role="radiogroup" aria-labelledby={`${id}-label`}>
        {options.map((o) => (
          <label key={o.value} className="fv-segmented__item">
            <input
              type="radio"
              name={id}
              value={o.value}
              checked={value === o.value}
              disabled={disabled}
              onChange={() => onChange(o.value)}
            />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </div>
  );
}
