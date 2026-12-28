import { Link } from "react-router-dom";
import { StatusPage } from "@/shared/components/StatusPage";

export default function NotFoundPage() {
  return <StatusPage
    label="Error 404"
    title="Page not found"
    message="This link may be old or mistyped. Your data is not affected."
  >
    <Link className="primary" to="/dashboard">Go to Home</Link>
  </StatusPage>;
}
