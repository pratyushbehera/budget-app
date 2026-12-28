import React from "react";
import { StatusPage } from "./StatusPage";

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return <StatusPage
        title="Something went wrong"
        message="FinPal hit a problem showing this page. Refresh to try again. If it keeps happening, go to Home."
      >
        <button className="primary" onClick={() => window.location.reload()}>Refresh page</button>
        {/* A full page load, because the router is gone once the boundary has caught an error. */}
        <a className="secondary" href="/dashboard">Go to Home</a>
      </StatusPage>;
    }

    return this.props.children;
  }
}
