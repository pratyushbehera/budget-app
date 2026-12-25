import { Provider } from "react-redux";
import { BrowserRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HelmetProvider } from "react-helmet-async";

import { store } from "../store/store";
import { AuthProvider } from "../../contexts/AuthProvider";
import { ToastProvider } from "../../contexts/ToastProvider";
import { ErrorBoundary } from "../../shared/components/ErrorBoundary";
import { ThemeProvider } from "../../contexts/ThemeProvider";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 5 * 60 * 1000, // 5 minutes
    },
    mutations: {
      networkMode: "always",
      retry: false,
    },
  },
});

export function AppProviders({ children }) {
  return (
    <ErrorBoundary>
      <HelmetProvider>
        <Provider store={store}>
          <QueryClientProvider client={queryClient}>
            <ThemeProvider>
              <BrowserRouter>
                <AuthProvider>
                  <ToastProvider>
                    {children}
                  </ToastProvider>
                </AuthProvider>
              </BrowserRouter>
            </ThemeProvider>
          </QueryClientProvider>
        </Provider>
      </HelmetProvider>
    </ErrorBoundary>
  );
}
