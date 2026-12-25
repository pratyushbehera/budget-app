import "../../styles/brand.css";

export function Logo({ loading = false }) {
  return <span className={loading ? "fp-mark fp-stacking" : "fp-mark"} aria-hidden="true">
    {loading ? <><i /><i /><i /><i /></> : <i />}
  </span>;
}
