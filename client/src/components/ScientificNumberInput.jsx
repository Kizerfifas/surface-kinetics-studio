import { useEffect, useState } from 'react';
import FieldHelp from './FieldHelp';
import {
  formatNumberForDisplay,
  parseNumberInput,
} from '../lib/scientificNumber';

export default function ScientificNumberInput({
  label,
  unit,
  tip,
  value,
  onChange,
  step = 'any',
  className = 'ui-input mono',
  id,
}) {
  const inputId = id || `num-${label}`;
  const [text, setText] = useState(() =>
    value === '' || value == null ? '' : formatNumberForDisplay(value),
  );
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (editing) return;
    if (value === '' || value == null) setText('');
    else setText(formatNumberForDisplay(value));
  }, [value, editing]);

  return (
    <div className="field field-compact">
      {label ? <FieldHelp label={label} unit={unit} tip={tip} htmlFor={inputId} /> : null}
      <input
        id={inputId}
        type="text"
        inputMode="decimal"
        className={`${className} no-spinner`}
        value={text}
        onFocus={() => setEditing(true)}
        onBlur={() => {
          setEditing(false);
          if (text === '') {
            onChange('');
            return;
          }
          const parsed = parseNumberInput(text);
          if (parsed === null) return;
          onChange(parsed);
          setText(formatNumberForDisplay(parsed));
        }}
        onChange={(e) => {
          const raw = e.target.value;
          setText(raw);
          if (raw === '' || raw === '-' || raw === '.') {
            onChange('');
            return;
          }
          const parsed = parseNumberInput(raw);
          if (parsed !== null) onChange(parsed);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.target.blur();
        }}
        data-step={step}
      />
    </div>
  );
}