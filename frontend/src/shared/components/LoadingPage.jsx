import { Logo } from "./Logo";

export const LoadingPage = ({ page = "FinPal" }) => (
  <div className="fp-loading text-gray-900 dark:text-gray-100" role="status">
    <Logo loading />
    <span>Loading {page}…</span>
  </div>
);
