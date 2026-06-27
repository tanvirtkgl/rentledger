export default function Field({ label, required, children }) {
  return (
    <label className="field">
      <span>
        {label} {required ? <b>*</b> : null}
      </span>
      {children}
    </label>
  );
}
