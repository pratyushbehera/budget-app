import { Logo } from "./Logo";

export const LoadingPage = ({ page = "FinPal" }) => (
  <div className="fp-loading" role="status">
    <Logo loading />
    <span>Loading {page}…</span>
  </div>
);
