# DeskFlow 🗂️ — Support Ticket Triage Board

DeskFlow is a high-performance Support Ticket Triage Board built using the **MERN Stack** (MongoDB, Express, React, Node.js). It is specifically designed to facilitate support desk workflows by organizing tickets into interactive columns, enforcing strict SLA timers based on ticket severity, and validating status transitions dynamically on both the server and client.

---

## 🎨 Premium Features & UI Design

DeskFlow is styled entirely with **premium Vanilla CSS** (no heavy external UI libraries like Tailwind/MaterialUI) to ensure ultra-snappy load times and smooth rendering:
*   **Modern Glassmorphic Shell:** Translucent cards featuring frosted borders, backdrop-blur filters (`backdrop-filter: blur(12px)`), and custom radial light backgrounds.
*   **Live Ticker Timer:** Dynamically computes ticket ages on the client-side *every 10 seconds* and updates the card timers (e.g. `2h 15m`) in real-time without fetching from the server.
*   **Intelligent HTML5 Drag-and-Drop:** Drag tickets between columns seamlessly. If a drop violates transition rules (e.g., dragging from `Open` directly to `Closed`), the ticket **snaps back** and triggers an elegant crimson toast warning explaining the violation.
*   **Slide-over Panel Layout:** A right slide-over drawer forms a gorgeous backdrop mask for creating tickets with built-in instant inline form validations.
*   **Combined Filters:** Combined filters allow support agents to filter the triage board by specific priorities *and* toggle to view only SLA-breached tickets simultaneously.

---

## 🏗️ Project Architecture

```
deskflow/
├── backend/
│   ├── models/
│   │   └── Ticket.js        # Mongoose Schema with ageMinutes & slaBreached virtuals
│   ├── routes/
│   │   └── tickets.js       # CRUD and stats endpoints, status transition checks
│   ├── server.js            # Express setup and DB connection bootstrap
│   ├── test_api.js          # In-memory integration test suite for E2E verification
│   └── package.json
└── frontend/
    ├── src/
    │   ├── App.jsx          # Board dashboard, slide-overs, drag & drop, and local state
    │   ├── index.css        # Custom premium style system (glassmorphism & animations)
    │   └── main.jsx
    ├── index.html
    └── package.json
```

---

## ⚙️ Rules & SLA Math Definitions

### Status Transitions (Enforced on Server and Client)
Allowed forward and single-step backward status movements are defined as:
```
  Open ──➔ In Progress ──➔ Resolved ──➔ Closed
    ▲          │             ▲          │
    └──────────┴─────────────┴──────────┘
```
1.  **Skipping forward is blocked** (e.g. `Open ➔ Resolved` is rejected).
2.  **Backwards movement is allowed only exactly one step** (e.g. `Closed ➔ Resolved` or `Resolved ➔ In Progress`).
3.  **Automatic Resolution Handling:**
    *   Transitioning a ticket to `Resolved` sets the `resolvedAt` timestamp.
    *   Moving a ticket back from `Resolved` to `In Progress` clears the `resolvedAt` timestamp.

### Derived SLA Breach Targets
Calculated automatically at read time (never persisted to MongoDB):
*   **Urgent:** 1 hour (60 minutes)
*   **High:** 4 hours (240 minutes)
*   **Medium:** 24 hours (1,440 minutes)
*   **Low:** 72 hours (4,320 minutes)
*   `ageMinutes` calculates the difference between `createdAt` and `now` (or stops growing at `resolvedAt` once resolved).
*   `slaBreached` is marked `true` if `ageMinutes` exceeds the designated priority threshold.

---

## 🚀 Quick Start Guide

### Prerequisites
*   Node.js (v18.0.0 or higher)
*   MongoDB Instance (Local or MongoDB Atlas)

---

### Step 1: Run the Backend
1.  Navigate into the `backend/` directory:
    ```bash
    cd backend
    ```
2.  Install dependencies:
    ```bash
    npm install
    ```
3.  Create/verify a `.env` file (one has already been pre-configured for local defaults):
    ```env
    PORT=5000
    MONGODB_URI=mongodb+srv://<username>:<password>@cluster.mongodb.net/deskflow
    ```
4.  Launch the development server:
    ```bash
    npm run dev
    ```
    *The server will boot on [http://localhost:5000](http://localhost:5000).*

---

### Step 2: Launch the Frontend
1.  Navigate into the `frontend/` directory:
    ```bash
    cd ../frontend
    ```
2.  Install dependencies:
    ```bash
    npm install
    ```
3.  Boot up the Vite Dev Server:
    ```bash
    npm run dev
    ```
    *The frontend will start instantly at [http://localhost:5173](http://localhost:5173).*

---

## 🧪 Running Backend Integration Tests

DeskFlow comes pre-loaded with an automated, zero-setup integration test suite using **in-memory MongoDB** (`mongodb-memory-server`) to guarantee flawless logic:

1.  From the `backend/` folder, run:
    ```bash
    node test_api.js
    ```
2.  This automatically boots an in-memory database, starts a transient express instance, creates tickets, tests validation constraints, asserts all state transitions, mocks aging SLA breach scenarios, aggregates stats, and performs complete cleanups!
