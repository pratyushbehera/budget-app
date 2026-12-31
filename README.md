# FinPal

[Roadmap and agent handoff](plans.md)

[Phase 8 verification, migration and release checklist](audit/RELEASE.md)

[Import bank statements and review duplicates](audit/IMPORTS.md)

[Responsive app implementation and browser tests](audit/IMPLEMENTATION.md)

[Account and transfer API, migration preview and test guide](audit/PHASE-2.md)

FinPal is a comprehensive personal finance application designed to help users track their income, expenses, and savings. It features a modern, mobile-friendly interface with tabbed navigation, AI-powered insights, and collaborative tools for group expenses.

## Features

*   **Smart Budgeting:** Plan and track income, fixed needs, variable wants, savings, and annual/irregular expenses.
*   **Transaction Management:** Add, filter, search, and export transactions.
*   **Group Expenses:** Create groups, split bills, and track shared expenses with friends and family. See one balance per person across all shared groups and settle it with a single payment. Invite people with a QR code and export a group as PDF.
*   **Recurring Payments:** Manage subscriptions and regular bills with automated tracking.
*   **Visual Analytics:**
    *   Interactive dashboard with summary cards.
    *   "Needs vs Wants vs Savings" analysis (50/30/20 rule).
    *   Monthly spending trends.
*   **AI Insights:** Powered by **Google Gemini** to provide actionable financial advice based on your spending patterns.
*   **Installable App (PWA):** Installs on phone and desktop. Without a connection it shows an offline page. Viewing balances and recording transactions need a connection, and changes are not queued.
*   **Notifications:** Reminders, weekly insights and group updates appear under the bell, where you can remove them for good. Turn on "Notify me on this device" there to get them on your phone or desktop too. iPhone and iPad need FinPal on the Home Screen.

## Tech Stack

*   **Frontend:** React 18, Vite, Redux Toolkit, Tailwind CSS.
*   **Backend:** Node.js, Express, Mongoose.
*   **AI:** Google Gemini API.
*   **Database:** MongoDB Atlas.

## Setup Instructions

### 1. Backend Setup

1.  Navigate to the `server` directory:
    ```bash
    cd server
    ```
2.  Install dependencies:
    ```bash
    npm install
    ```
3.  Create a `.env` file in the `server` directory with the following variables:
    ```env
    MONGODB_URI="your_mongodb_connection_string"
    GOOGLE_API_KEY="your_gemini_api_key"
    JWT_SECRET="your_strong_secret_jwt_key"
    EMAIL_PROVIDER="brevo"
    # From Brevo > Settings > SMTP & API. Brevo turns a key off after 90 days without a delivered email.
    BREVO_SMTP_HOST="smtp-relay.brevo.com"
    BREVO_SMTP_PORT="587"
    BREVO_SMTP_USER="your_brevo_smtp_login"
    BREVO_SMTP_PASS="your_brevo_smtp_key"
    BREVO_FROM_NAME="FinPal"
    BREVO_FROM_EMAIL="a_sender_verified_in_brevo"
    CRON_SECRET="unique_random_scheduler_secret"
    PORT=5001
    FRONTEND_URL="http://localhost:5173"
    # Optional. Turns on device notifications. Create a pair once with: npx web-push generate-vapid-keys
    VAPID_PUBLIC_KEY=""
    VAPID_PRIVATE_KEY=""
    ```
4.  Run the development server:
    ```bash
    npm run start
    ```

### 2. Frontend Setup

1.  Navigate to the `frontend` directory:
    ```bash
    cd frontend
    ```
2.  Install dependencies:
    ```bash
    npm install
    ```
3.  Run the development server:
    ```bash
    npm run dev
    ```
    The application will start at `http://localhost:5173`.

## Contributing

Please adhere to the rules defined in `agents.md` when contributing to this project.
