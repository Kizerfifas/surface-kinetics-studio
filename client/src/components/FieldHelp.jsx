/** Label with unit suffix and ℹ tooltip. */

export default function FieldHelp({ label, unit, tip, htmlFor }) {
  return (
    <label className="field-label-with-help" htmlFor={htmlFor}>
      <span className="field-label-text">
        {label}
        {unit ? <span className="field-unit">, {unit}</span> : null}
      </span>
      {tip ? (
        <span className="field-help-icon" title={tip} aria-label={tip}>
          ℹ
        </span>
      ) : null}
    </label>
  );
}