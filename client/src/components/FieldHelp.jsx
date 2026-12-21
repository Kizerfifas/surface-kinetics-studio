/** Label with unit suffix and ℹ help popover. */
import HelpPopover from './HelpPopover';

export default function FieldHelp({ label, unit, tip, htmlFor }) {
  return (
    <label className="field-label-with-help" htmlFor={htmlFor}>
      <span className="field-label-text">
        {label}
        {unit ? <span className="field-unit">, {unit}</span> : null}
      </span>
      {tip ? <HelpPopover tip={tip} /> : null}
    </label>
  );
}