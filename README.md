# College Bazaar

**Your Campus. Your Marketplace.**

An AI-powered marketplace where verified college students buy, sell, exchange and donate products within their own college community. This is a final-year BTech CSE project.

> **Stage 4 (final release):** all eight modules work together:
> 1. *User Authentication & College Verification*
> 2. *Product Listing Management*
> 3. *Product Discovery & Search*
> 4. *Buying, Selling & Exchange*
> 5. *Real-Time Communication* (Socket.IO buyer–seller chat)
> 6. *AI-Powered Features* (Python/Flask: Linear Regression price prediction + TF-IDF recommendations)
> 7. *Admin & Trust* (roles, suspension, product moderation, reports, audit log)
> 8. *Reviews, Notifications & Analytics* (ratings after completed deals, live notifications with preferences, admin analytics, personal dashboard)
>
> What changed is listed in [Stage 4 changes](#stage-4-changes), [Stage 3 changes](#stage-3-changes) and [Stage 2 changes](#stage-2-changes). A module checklist and a short architecture explanation are in [Modules 1–8 checklist](#modules-18-checklist) and [Architecture (viva summary)](#architecture-viva-summary).

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite, Tailwind CSS v4, React Router, Axios, Lucide icons, Inter font |
| Backend | Node.js, Express 5 (REST), JWT, bcrypt, Zod, Helmet, CORS, express-rate-limit, Multer |
| Real-time | Socket.IO 4 (same port as the API), socket.io-client |
| AI service | Python 3.9+, Flask, Pandas, NumPy, scikit-learn (LinearRegression, TF-IDF, cosine similarity), Joblib |
| Database | PostgreSQL + Prisma ORM (migrations + seed) |
| Images | Cloudinary (falls back to local disk in development when keys are not set) |
| Tests | Node test runner + Supertest + socket.io-client (API, sockets, AI integration), pytest (AI service), Playwright-core + Chrome (browser E2E) |

---

## Contents
1. [Features](#features)
2. [Project structure](#project-structure)
3. [Setup (step by step)](#setup-step-by-step)
4. [Running the app](#running-the-app)
5. [Configuration: PostgreSQL, Cloudinary, email](#configuration)
6. [Testing and test results](#testing)
7. [Security](#security)
8. [Design decisions and policies](#design-decisions-and-policies)
9. [Known limitations (honest list)](#known-limitations)
10. [Troubleshooting](#troubleshooting)
11. [Stage 4 changes](#stage-4-changes)
12. [Stage 3 changes](#stage-3-changes)
13. [Stage 2 changes](#stage-2-changes)
14. [Modules 1–8 checklist](#modules-18-checklist)
15. [Architecture (viva summary)](#architecture-viva-summary)

API reference: [`docs/API.md`](docs/API.md) · AI service: [`ai-service/README.md`](ai-service/README.md) (dataset, model, metrics, endpoints)

---

## Features

### Module 1: Authentication and college verification
- Public landing page with hero, features, how-it-works, about section, footer, and Privacy and Terms pages.
- **Student registration**: name, college email, password and confirmation, department, academic year, optional phone and profile photo.
  - The email domain must match an **administrator-configured college domain**, stored in the `CollegeDomain` table and seeded from `COLLEGE_EMAIL_DOMAINS`.
  - Password policy: 8–72 characters, with upper case, lower case, a number and a symbol. A live strength meter shows progress.
  - Duplicate emails are rejected. Emails are normalized to lower case.
- **Verification workflow**: new students are `PENDING`. An admin reviews them, then approves or rejects them (with an optional reason). The domain check and admin approval are separate checks.
- **Login** with a "remember me" option. Pending students see a *Verification pending* screen, and rejected students see the rejection reason. Pending and rejected students get `403` from every protected API, even if they call it directly.
- **Sessions**: a short-lived JWT access token (15 min) kept in memory, plus a rotating **httpOnly refresh cookie** whose hash is stored in the database. This supports secure logout, revocation on password change, and detection of a reused (stolen) token.
- **Password management**: change password; forgot and reset password using real single-use, 30-minute tokens (stored hashed).
- **Profile**: view and edit name, department, year, phone and photo. Email, role and verification status cannot be changed.
- **Student dashboard**: welcome, profile summary, verified badge, listing statistics, trading statistics (requests to answer, deals in progress, completed transactions), quick actions, your recent listings, and the newest listings on campus.
- **Admin**: a separate login. The seeded admin **must change the password on first login**. The dashboard shows counts. There are verification and student management pages (search, filters, details, approve and reject), a product overview (view, hide and restore), and college-domain settings.

### Module 2: Product listing management
- **Add product**: title, description, category, condition (each with an explanation), listing type, prices in INR, product age, pickup details, and **1–5 images** with previews, removal and drag-and-drop.
- **Listing-type rules**, enforced in the UI, the API **and** a PostgreSQL CHECK constraint:
  - `FOR_SALE`: selling price is required and must be > 0.
  - `FOR_EXCHANGE`: no selling price; optional expected value.
  - `FREE_DONATION`: price is stored as 0 and shown as **FREE**.
- **Images**: JPEG, PNG or WebP, at most 5 MB each (configurable). The real file signature is checked, not just the extension. Images go to Cloudinary, and only the URL and metadata are stored in PostgreSQL. The first image is the cover. If an upload fails, partial uploads are rolled back.
- **My Listings**: status filter tabs with counts (All, Active, Sold, Donated, Exchanged, Archived) and per-card actions: view, edit, mark as sold, archive or reactivate, delete.
- **Edit**: pre-filled form. Fields you don't change stay the same. You can remove existing images and add new ones.
- **Delete**: confirmation dialog, ownership checked on the server, Cloudinary or local files cleaned up.
- **Status rules**: `ACTIVE → SOLD | ARCHIVED`, `ARCHIVED → ACTIVE`, `SOLD → ACTIVE` (undo, only for a manual sale). `DONATED` and `EXCHANGED` are set by completed transactions and are final.
- Reusable product cards (image, price or FREE, category, condition, listing type, seller, date posted, View Details) with distinct badges for For Sale, Exchange, Free Donation, Sold, Donated, Exchanged and Archived, in a responsive grid.

### Module 3: Product discovery and search
- **Marketplace home** (`/marketplace`): hero *"Find What You Need. Sell What You Don't."* with a search bar, Browse Products and Add Product buttons; the 9 **featured categories** with live item counts; **featured products** (most-requested listings, one per category first); **recently listed** products. Everything comes from the database.
- **Browse Products** (`/marketplace/browse`): responsive grid of ACTIVE listings from approved sellers, **excluding your own**. Includes loading skeletons, empty and error states, and server-side pagination.
- **Search** (`/marketplace/search?q=…`, plus a search box in the top bar and the hero): runs in PostgreSQL, case-insensitive, partial keyword matching across title, description and category. Has a Search button, Enter-to-search, a clear (×) button, a loading spinner and a no-results message. "Used laptop" finds laptops, "programming books" finds a listing described as *"two programming books"*.
- **Filters** (sidebar on desktop, bottom-sheet drawer on mobile): category, condition, listing type, price range (applies to items for sale), seller department and product age. Includes Apply Filters, Clear All Filters, removable **active-filter chips** and a result count. All filters combine. Example: search *textbook* + *Good* + max ₹500.
- **Sorting** (server-side): Recently Added, Oldest First, Price Low→High, Price High→Low.
- **Categories** page and per-category pages (`/marketplace/categories/:slug`) with the same filters.
- **Product details**: gallery, description, category, condition, listing type, original and selling price, product age, availability, date posted, and seller name, department and year. The action button depends on the listing type (**Request to Purchase / Request Exchange / Request Donation**). Owners see Edit / Mark as Sold / Archive and a link to the listing's open requests. Sold, donated or exchanged items cannot be requested.
- **Similar products**: other available listings in the same category, ranked by same condition, then same listing type (basic, non-AI).
- Filter state lives in the URL, so filtered pages are shareable and survive refresh and Back.

### Module 4: Buying, selling and exchange
- **Request-based transactions; no online payment.** Nothing in the app pretends a payment happened. Buyers pay sellers in person.
- **Purchase request** (for-sale items): optional message, duplicate prevention, price snapshot.
- **Exchange request**: pick one of **your own active listings** to offer (with a preview of the chosen item) and add an optional message.
- **Donation request**: optional message explaining why you need it.
- **Incoming Requests** (seller): tabs All / Purchase / Exchange / Donation and a status filter. Each card shows the product, the requester (name, department and year), their message, date and status, with **Accept / Reject / View Details**. A red badge in the sidebar shows how many requests are waiting.
- **My Requests** (requester): the same tabs, the seller's reply, and **Cancel** for pending requests.
- **Request details** (`/requests/:id`, participants only): request ID, type, product(s), both people, messages, created and updated dates, a progress tracker, the full **status history**, and the actions allowed right now. **Email and phone are revealed to the other person only after the seller accepts**, so they can arrange the handover.
- **Handover and completion**: after acceptance, **both** people confirm the handover. Only the second confirmation completes the request, and in the same database transaction:
  - a purchase marks the product **SOLD**
  - a donation marks it **DONATED**
  - an exchange marks **both** products **EXCHANGED**

  Every other open request for those products is cancelled automatically with a reason. Accepting alone never closes a product.
- **Transaction History** (`/transactions`): completed transactions with product image and name, type, your role (buyer, seller, donor, recipient …), the other person and the completion date. Has a role filter and pagination. Records are never deleted.

### Module 5: Real-time communication (buyer–seller chat)
- **Contact Seller** on every product (and **Message <name>** on every request page) opens a conversation linked to that product and, if there is one, to the Module 4 request. One conversation per pair of students per product (enforced by a partial unique index); different products get separate conversations. You cannot message yourself.
- **Messages page** (`/messages`): conversation list with photo, name, product, last message, time, unread count, online dot and search (by name or product); chat window with the product/request bar, history with date separators, sent (right, purple) and received (left, white) bubbles, timestamps, *Sent / Seen* receipts, typing indicator, mute and delete (hide). On phones the list and the chat are separate screens.
- **Real time with Socket.IO**: authenticated with the same JWT; every room join is checked against PostgreSQL; messages are **saved first, then acknowledged and pushed**. Offline students get them when they return; after a reconnect the client catches up and a retry with the same `clientMessageId` never duplicates a message.
- **Unread badge** in the sidebar and dashboard; incoming-request badges also update live (`request_updated` event).
- **Module 4 integration**: request events (sent, accepted, declined, cancelled, completed) appear as system notes in the pair's existing conversation. Chat never changes a request's status: that stays on the request page.
- **Safety**: 1–2000 characters, control characters stripped, text rendered escaped (no HTML), 30 messages/min per student, membership verified on every REST call and socket event, deactivated accounts cannot receive messages.

### Module 6: AI-powered features
- **AI Smart Price Assistant** on *Add Product*: original price, age, condition and category → **Generate AI Suggested Price** → a card with the price predicted by the trained **scikit-learn Linear Regression** model, plus **Use Suggested Price** and **Enter My Own Price**. The listing price is **never** changed automatically, and a note says it is an estimate from a model trained on a **synthetic prototype dataset**. No confidence percentage is shown. Every prediction is stored in `PricePrediction` (separate from the listing price, with the model version) and linked to the listing if the seller publishes it.
- **Recommended For You** (dashboard, marketplace home and `/marketplace/recommended`): content-based recommendations (TF-IDF over title, description and category + cosine similarity, plus category, listing-type and condition affinity) from the student's own views, search clicks, searches, requests and completed transactions. Only ACTIVE listings of approved sellers, never your own, no duplicates, nothing you already requested.
- **Honest fallback**: a student with no activity sees *"Explore products to receive more personalized recommendations."* and a separate **Popular in Your Campus** section labelled **Not personalised** (most requested and viewed listings in the last 30 days).
- **Activity tracking** is minimal and deduplicated: one row per student/product/interaction type (repeats within 10 minutes ignored), 180-day retention, only normalised search keywords (latest 30).
- **Architecture**: React → Node (auth, validation, DB, rules) → Flask (ML only, bound to 127.0.0.1, shared-key protected). If Flask is down, the app keeps working and says so; it never invents a price.

### Module 7: Admin & trust
- **Roles** `STUDENT` / `ADMIN`, enforced on the server on every request (role re-read from PostgreSQL; students calling `/api/admin/*` get 403). The admin role cannot be obtained through any API; the first admin is created by the seed script.
- **Admin dashboard** (`/admin`): live counts of students (total, verified, pending, suspended), active listings, open and resolved reports, completed transactions, reported students, students awaiting verification and a recent-activity feed.
- **Student management** (`/admin/students`, `/admin/students/:id`): search by name, email or department; filter by verification and account status; a details page with profile, listings, transactions, rating, reports against the student and the audit history.
  - **Suspend** (reason required): the student is locked out of every student API at once (`403 ACCOUNT_SUSPENDED`), their open browser tab is moved to an *Account suspended* page through Socket.IO, chat is refused, their listings disappear from the marketplace and their open requests are cancelled (the other students are notified). Nothing is deleted.
  - **Reactivate** restores everything. **Deactivate permanently** is only possible for an already suspended account, needs a reason and typing `DEACTIVATE`, archives listings and revokes sessions; the row and its history are kept.
- **Product moderation** (`/admin/products`, `/admin/products/:id`): search, filter by status/category/type/seller, *reported* and *removed* filters, open-report counts, seller details and history. **Remove listing** (reason shown to the seller) archives it, cancels its open requests and notifies the seller and the buyers; the seller cannot restore or delete it. **Restore listing** brings it back. Completed listings are kept as records and cannot be moderated.
- **Reports**: students report a listing, a student or a review (category + description). One open report per reporter and target (database index), 10 per hour, no self-reports. Admins work through *Pending → Under review → Resolved / Rejected* with internal notes and a resolution the reporter sees; resolving can apply an action in the same transaction (remove the listing, suspend the student, remove the review). Students see the outcome under **My Reports**.
- **Audit log** (`/admin/audit-logs`): every admin action (approve, reject, suspend, reactivate, deactivate, remove/restore listing, report updates, review removal/restore, domain changes) is written **in the same database transaction** as the change, with reason and metadata. Filterable by action, target, admin and date; there is no API to edit or delete entries.
- **Rate limits** on sensitive actions: reports (10/hour per student), reviews (20/hour), admin actions (60/min per admin), plus the existing auth, request and message limits.

### Module 8: Reviews, notifications & analytics
- **Reviews**: after a request is **COMPLETED**, each participant can rate the other once (1–5 stars + optional comment) from the request page or **My Reviews**. The server checks participation, completion, one review per reviewer per transaction and no self-review (database constraints too). Exchanges work the same way. Reviews cannot be edited.
- **Ratings** (average, count and distribution) are computed from visible reviews, never stored, and are shown on the seller card of every product, on public profiles (`/users/:id`, no email or phone) and on the dashboard. Reviews can be reported; admins can remove (and restore) a review with a reason, which is audited.
- **Notifications** are stored in PostgreSQL and pushed live through Socket.IO: new purchase requests and exchange offers, accepted/rejected/cancelled requests, handover confirmations and completed deals, new messages (one per unread conversation, never for muted chats), reviews received, listings removed or restored, report outcomes, account suspension and reactivation, and new listings in categories the student has been browsing (at most once every 12 hours). Bell with unread badge and dropdown in the header, a full **Notifications** page (all/unread, category filter, mark read, mark all read, dismiss, pagination) and links to the related item.
- **Preferences** (*Settings → Notifications*) are stored on the server and enforced when notifications are created. Essential notices (requests, moderation, reports, account) cannot be switched off.
- **Admin analytics** (`/admin/analytics`): listings, transactions, registrations and requests over time; most popular categories; most active departments; purchase/exchange/donation counts; reports and reviews — all computed from the database for the last 7, 30 or 90 days or all time, grouped by day/week/month in `APP_TIMEZONE`. Plain SVG charts with a *View data* table under each.
- **Personal dashboard**: average rating, reviews to write, unread notifications and conversations next to the existing listing and trading stats (`GET /api/students/me/dashboard`).

---

## Project structure

```
college-bazaar/
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma          # all models + enums
│   │   ├── migrations/            # SQL migrations (incl. CHECK constraints)
│   │   └── seed.js                # departments, categories, domains, initial admin (idempotent)
│   ├── src/
│   │   ├── config/                # env validation, prisma client, constants
│   │   ├── controllers/           # HTTP layer (thin)
│   │   ├── middleware/            # auth, roles, approval, validation, uploads, rate limits, errors
│   │   ├── routes/                # /auth /students /products /admin /meta /marketplace /requests /transactions /conversations /ai /reports /reviews /notifications
│   │   ├── sockets/               # Socket.IO server (auth, rooms, events) + presence hub
│   │   ├── services/              # business logic (auth, tokens, products, storage, email, admin,
│   │   │                          #   marketplace = Module 3, request = Module 4, chat = 5, ai = 6,
│   │   │                          #   report/audit = 7, review/notification/analytics = 8, events = event bus)
│   │   ├── validators/            # Zod schemas (strict → no mass assignment)
│   │   ├── utils/                 # responses, serializers (whitelists), crypto, passwords
│   │   ├── app.js                 # Express app (helmet, cors, routes)
│   │   └── server.js              # starts server after DB check
│   ├── tests/                     # 207 tests (auth, products, marketplace, requests, chat + sockets, AI, trust, engagement)
│   ├── scripts/test.js            # runs tests against TEST_DATABASE_URL only
│   ├── scripts/e2e-db.js          # prepares the TEST database for the browser E2E suite
│   ├── uploads/                   # local image storage (dev fallback; git-ignored)
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── components/{common,layout,auth,products,admin,marketplace,requests,chat,ai,notifications,reviews,reports}/
│   │   ├── pages/                 # Landing, Login, Register, VerificationPending, StudentDashboard,
│   │   │   │                      # Profile, Settings, AddProduct, EditProduct, MyListings,
│   │   │   │                      # ProductDetails, ForgotPassword, ResetPassword, AdminLogin …
│   │   │   ├── marketplace/       # MarketplaceHome, BrowseProducts, Categories, CategoryProducts, ProductSearchResults
│   │   │   ├── requests/          # IncomingRequests, MyRequests, RequestDetails, TransactionHistory
│   │   │   ├── notifications/  reviews/  reports/  users/   # Module 8/7 student pages
│   │   │   └── admin/             # Dashboard, StudentManagement, StudentDetails, Products, ProductDetails,
│   │   │                          #   Reports, ReportDetails, Reviews, Analytics, AuditLogs, Settings …
│   │   ├── context/               # AuthContext, ToastContext, ChatContext, NotificationContext
│   │   ├── hooks/  services/  routes/  utils/
│   │   ├── App.jsx  main.jsx  index.css
│   └── .env.example
├── e2e/                           # browser end-to-end test (77 steps, Modules 1–8)
├── ai-service/                    # Module 6 Python/Flask ML microservice (see ai-service/README.md)
│   ├── dataset/  training/  models/   # synthetic dataset, Pandas preprocessing, training/evaluation, saved model
│   ├── app.py  predict.py  recommend.py  requirements.txt  tests/
├── docs/API.md                    # REST + Socket.IO API reference
├── .env.example  .gitignore  README.md
```

---

## Setup (step by step)

### Prerequisites
- **Node.js 20+** (developed with Node 25) and npm
- **Python 3.9+** with `venv` (macOS ships `/usr/bin/python3` 3.9; that is what this project was built and tested with).
- **PostgreSQL 14+**. On macOS the easiest option is **[Postgres.app](https://postgresapp.com)**: open it and click *Initialize* or *Start*.
- Git

### 1. Install dependencies
```bash
cd college-bazaar/backend  && npm install
cd ../frontend             && npm install
cd ../ai-service           && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
```

### 2. Configure the backend
```bash
cd college-bazaar/backend
cp .env.example .env
```
Edit `backend/.env`:
- `DATABASE_URL` and `TEST_DATABASE_URL`: with Postgres.app, replace `YOUR_USER` with your macOS username (run `whoami` to see it).
- `JWT_SECRET` and `JWT_REFRESH_SECRET`: generate each value with
  `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
- `COLLEGE_EMAIL_DOMAINS`: your college email domain(s), for example `coet.in`.
- `ADMIN_EMAIL` and `ADMIN_PASSWORD`: the initial admin login. The password needs at least 10 characters, with upper case, lower case, a number and a symbol.
- `AI_SERVICE_URL` (default `http://127.0.0.1:5055`) and `AI_SERVICE_KEY`: where Node reaches the Flask service and the shared secret it sends. Generate a key with `node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"` and put **the same value** in `ai-service/.env`:
  ```bash
  cd ../ai-service && cp .env.example .env    # then set AI_SERVICE_KEY=<same value>
  ```

- Stage 4: `APP_TIMEZONE` (default `Asia/Kolkata`; analytics day/week/month grouping) and `REPORT_RATE_LIMIT_MAX` (default `10` reports per student per hour). Both are optional.

### 3. Create the database tables (migrations)
```bash
cd college-bazaar/backend
npx prisma migrate deploy        # applies prisma/migrations (creates the DB if needed)
# during development, after changing schema.prisma:  npm run db:migrate
```
Migrations only add to the schema. Never use `prisma migrate reset` on a database with real data: it deletes everything.
Stage 4 adds one migration, `20261212172633_stage4_trust_reviews_notifications`; on an existing Stage 3 database `npx prisma migrate deploy` applies just that one (existing users are set to `accountStatus = ACTIVE`). Check with `npx prisma migrate status`.

### 4. Seed reference data and the admin account
```bash
npm run db:seed
```
This creates the 6 departments, the 9 categories, the college domain(s) and the admin. It is safe to rerun: it never deletes data and never overwrites an existing admin's password.

**First admin:** set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `backend/.env` before seeding, then sign in at `/admin/login`. On first login the admin must choose a new password before any admin page opens. There is no sign-up path to the admin role (students cannot become admins through the API); add more admins only by seeding with a different `ADMIN_EMAIL`.

### 5. Train the price model (optional: a trained model is already included)
```bash
cd college-bazaar/ai-service
.venv/bin/python dataset/generate_dataset.py     # synthetic prototype dataset → dataset/product_prices.csv
.venv/bin/python training/train_model.py         # Pandas preprocessing + Linear Regression → models/price_prediction_model.pkl
.venv/bin/python training/evaluate_model.py      # MAE, MSE, RMSE, R² → models/evaluation_report.md
```

### 6. Configure the frontend (optional)
```bash
cd ../frontend && cp .env.example .env
```
The defaults work for local development.

---

## Running the app

Use three terminals:

```bash
# Terminal 1 – AI service (Flask, internal only: http://127.0.0.1:5055)
cd college-bazaar/ai-service
.venv/bin/python app.py

# Terminal 2 – API + Socket.IO (http://localhost:5050)
cd college-bazaar/backend
npm run dev          # auto-restarts on changes   (or: npm start)

# Terminal 3 – Web app (http://localhost:5173)
cd college-bazaar/frontend
npm run dev
```

Database migrations: `cd backend && npx prisma migrate deploy` (see Setup step 3).

**How the three services talk to each other**
```
Browser (React, :5173)
   │  REST  /api/*            (JWT in Authorization header)
   │  WebSocket /socket.io    (same JWT in the handshake)      ← Vite proxies both to :5050 in development
   ▼
Node.js / Express + Socket.IO (:5050)  ── Prisma ──▶ PostgreSQL (the only database)
   │  server-to-server HTTP, header X-Internal-Key
   ▼
Python / Flask AI service (127.0.0.1:5055) – loads the trained model once; no DB access, never called by the browser
```
If the AI service is not running, chat and every other module keep working; the price assistant and personalised recommendations say they are unavailable.

Open **http://localhost:5173**.

| Who | Where | Notes |
|---|---|---|
| Student | `/register`, then `/login` | Use an email on your college domain. You must be approved by an admin before you can use the marketplace. To try buying and selling you need **two** approved student accounts (one lists, the other requests). Use two browsers or a private window. |
| Admin | `/admin/login` | `ADMIN_EMAIL` / `ADMIN_PASSWORD` from `backend/.env`. You'll be asked to set a new password on first login. |

Production build of the frontend: `cd frontend && npm run build` produces the files in `frontend/dist/`.

---

## Configuration

### PostgreSQL
- **Postgres.app (macOS):** the user is your macOS username with no password:
  `postgresql://<you>@localhost:5432/college_bazaar?schema=public`
- **Other installs / cloud (Neon, Supabase, Render …):** use the connection string they provide, adding `?sslmode=require` if needed.
- Browse the data with `npm run db:studio` (Prisma Studio).

### Cloudinary (image hosting)
Cloudinary is a free service that stores images and returns a URL for each one.
1. Create a free account at https://cloudinary.com.
2. On the **Dashboard**, copy the **Cloud name**, **API Key** and **API Secret**.
3. Put them in `backend/.env`:
   ```
   CLOUDINARY_CLOUD_NAME=your_cloud_name
   CLOUDINARY_API_KEY=123456789012345
   CLOUDINARY_API_SECRET=your_secret
   ```
4. Restart the backend. The console prints `Image storage: CLOUDINARY`.

While the keys are empty, images are saved in `backend/uploads/` and served at `/uploads/...`. The console prints `Image storage: LOCAL`, and the Add Product page shows a notice. Images uploaded locally stay local; new uploads after switching go to Cloudinary. **The API secret is only ever read by the backend.**

### Email (password reset)
Password reset uses real, hashed, single-use tokens. Delivering the link needs SMTP:
```
SMTP_HOST=smtp.gmail.com     SMTP_PORT=587   SMTP_SECURE=false
SMTP_USER=you@gmail.com      SMTP_PASS=<app password>
MAIL_FROM="College Bazaar <you@gmail.com>"
```
- **Without SMTP in development:** the reset link is **printed in the backend terminal**, and the UI says honestly that no email was sent.
- **Without SMTP in production:** `forgot-password` returns `503 EMAIL_NOT_CONFIGURED`. Nothing pretends to send an email.
- There is **no** email OTP verification. Students are verified by the domain check plus admin approval.

---

## Testing

### API tests (207 tests)
```bash
cd backend
npm test
```
These run against `TEST_DATABASE_URL`, which is wiped before each test. The runner refuses to start if that URL is the same as `DATABASE_URL`. `tests/ai.test.js` starts the **real** Flask service from `ai-service/.venv` on port 5056 (so create the venv first) and stops it afterwards.

**Stage 1 (66 tests).** Covered:
- **Registration:** valid and invalid input (empty name, bad email, weak password, mismatched confirmation, invalid year, phone or department); duplicate email; wrong, look-alike and disabled domains; mass assignment of role and status.
- **Login and portals:** approved, pending and rejected students; incorrect password; unknown email; admin vs student portals.
- **Tokens:** missing, malformed, tampered, expired and forged tokens; refresh rotation; logout revocation; replayed refresh tokens; remember-me cookies.
- **Passwords and profile:** change, forgot and reset password (single-use and expiry); profile update rules; the forced admin password change.
- **Admin:** dashboard counts; approve and reject; students blocked from admin APIs; domain management.
- **Products:** creation rules (images, sale, exchange and donation pricing, invalid fields, oversized or spoofed images, the DB CHECK constraint); editing; ownership; status transitions; deletion with file cleanup; visibility and pagination.

**Module 3: `tests/marketplace.test.js` (34 tests)**
- **Browsing:** only active listings of approved sellers, never your own; pagination (disjoint, complete pages); unauthorised and pending access blocked.
- **Search:** by title, description and category name; case-insensitive partial matches; the spec examples ("Engineering mathematics textbook", "Used laptop", "Scientific calculator", "Lab coat", "Drawing instruments", "Programming books"); empty results; SQL-looking input.
- **Filters:** category (single and multiple), condition, listing type, price range (paid-listings rule), department, product age, combined filters, invalid values.
- **Sorting:** price ascending and descending (across pages), newest, oldest.
- **Sections and details:** categories with counts; recent; featured; product details eligibility; similar products.

**Module 4: `tests/requests.test.js` (27 tests)**
- **Creating requests:** purchase, exchange and donation; server-derived buyer, seller and price; spoofed ids rejected; self-purchase and self-exchange blocked; offered product must be yours and active; request type must match the listing; sold and archived products blocked.
- **Duplicates:** duplicate requests blocked, including **6 simultaneous duplicates** (exactly 1 succeeds); approved-students-only.
- **Viewing and ownership:** incoming and my-requests lists with type counts; participant-only details.
- **Accept, reject and cancel:** seller-only accept and reject; one accepted deal per product, including **two simultaneous accepts** (exactly 1 succeeds); reject, cancel and call-off rules.
- **Handover and completion:** both confirmations required; **simultaneous confirmations** complete exactly once; purchase → SOLD, donation → DONATED, exchange → both EXCHANGED; competing requests auto-cancelled; an offered item exchanged elsewhere cannot complete twice; no cancellation after a confirmation.
- **Listing consistency:** manual sold or archive cancels open requests; listings with request history cannot be deleted; listing type is locked while requests are open.
- **History:** transaction history for both sides with pagination.

**Module 5: `tests/chat.test.js` (31 tests, real Socket.IO server + clients)**
- **Conversations:** Contact Seller creates a product-linked conversation; no duplicates (including 4 simultaneous clicks); separate conversations per product; no self-messaging; approved students only; strict validation; request-linked conversations for participants only.
- **Messages:** saved in PostgreSQL and readable by the other side; sender cannot be spoofed; empty/too long/non-text rejected; HTML kept as text; outsiders get 403 on every endpoint; cursor pagination (`before`/`after`) with no gaps or duplicates; idempotent retries; unread counts, mark-read and read receipts; mute and hide; search; deactivated recipient; per-student rate limit.
- **Module 4 integration:** system notes for request events; chat never changes request status; donation coordination.
- **Sockets:** missing/invalid/pending tokens rejected; save → ack → instant delivery; outsiders cannot join, send or receive; typing indicators not stored; read receipts pushed; offline delivery; reconnect + resend without duplicates; presence events; ordering of rapid sends.

**Module 6: `tests/ai.test.js` (17 tests, real Flask + real trained model)**
- **Prediction:** Node returns exactly what the saved model predicts (checked by loading the `.pkl` directly); stored in `PricePrediction`; model metadata recorded; conditions ordered NEW > LIKE_NEW > GOOD > USED; categories and age change the price; 12 kinds of invalid input rejected with nothing stored; auth required; model info has no paths or secrets; publishing links the prediction and records whether it was used; **Flask stopped → 503, no fake price**, recovers when restarted.
- **Recommendations:** new student → not personalised; view history → similar items first with reasons; own/SOLD/ARCHIVED excluded, no duplicates; search activity; requested products; deduplicated tracking; cannot read another student's recommendations; empty results; popular fallback labelled not personalised.

**AI service: `ai-service/tests` (51 pytest tests)**: `cd ai-service && .venv/bin/python -m pytest -q`. Dataset loading, preprocessing (missing values, duplicates, invalid prices, no target in X), training, saving/loading with Joblib, prediction equals the pipeline's output, validation of every field, key enforcement, recommendation ranking.

### Browser end-to-end tests (77 steps)
These drive the real UI in headless Google Chrome and need Chrome to be installed. They need a **fresh test database**, because they create accounts and change the admin password:
```bash
cd backend && npm run e2e:db      # migrate + wipe + seed TEST_DATABASE_URL only (never touches your dev DB)

# terminal 0: the AI service
cd ai-service && .venv/bin/python app.py
# terminal A: API on the test DB (higher rate limits, because the whole suite comes from one IP)
cd backend && DATABASE_URL=<your TEST_DATABASE_URL> PORT=5051 FRONTEND_URL=http://localhost:5174 \
  AUTH_RATE_LIMIT_MAX=500 API_RATE_LIMIT_MAX=5000 REQUEST_RATE_LIMIT_MAX=500 MESSAGE_RATE_LIMIT_MAX=500 npm start
# terminal B: web app pointing at that API
cd frontend && VITE_DEV_API_TARGET=http://localhost:5051 npx vite --port 5174 --bypass-lock
# terminal C
cd e2e && npm install && npm test
```
Screenshots are saved to `e2e/shots/`. Run `npm run e2e:db` again before every E2E run.

### Test results (executed on 13 Dec 2026, macOS, Node 25.7, Python 3.9.6, PostgreSQL 19)
| Suite | Result |
|---|---|
| Backend (`npm test`) | **207 / 207 passed** (36 suites: 66 Stage 1 + 34 Module 3 + 27 Module 4 + 31 Module 5 + 17 Module 6 + 17 Module 7 + 15 Module 8) |
| AI service (`pytest`) | **51 / 51 passed** |
| Browser E2E (`e2e/run.mjs`) | **77 / 77 passed** (all Stage 1–3 steps again as regression + 12 Stage 4 steps) |
| Price model (held-out test set, 799 rows, synthetic data) | MAE ₹233.51 · MSE 900,635.13 · RMSE ₹949.02 · R² 0.9573 (plain Linear Regression baseline: MAE ₹676.08, R² 0.8450). See [ai-service/README.md](ai-service/README.md#metrics-real-run-held-out-test-set-of-799-rows-rupee-scale) for what these mean and why they are optimistic. |
| Frontend production build (`vite build`) | ✅ builds with no warnings (student and admin areas are code-split) |
| Responsive check: no horizontal overflow | ✅ iPhone 390 px, Android 360 px, tablet 820 px, desktop 1366 px, on all public, student (including Notifications, My Reviews, My Reports and public profiles) and admin pages (including student/product/report details, reviews, analytics and audit logs) |
| Browser console errors during E2E | 0 |

**Stage 4 tests.**
- *API, Module 7 (`tests/trust.test.js`):* students get 403 on every admin route and cannot set their own role; suspension blocks the API, sockets, chat, listings and requests (open requests cancelled, history kept) and is audited; reactivation; deactivation only after suspension and with confirmation (login refused, sessions revoked); product removal (requests cancelled, buyers and seller notified, seller cannot restore or delete, duplicate removal refused), restore, completed listings protected, seller-archived listings not restorable by admins; reports (duplicates, self-reports, invalid input, rate limit), review → notes → resolve with an action (and a ≥ 5-character action reason), reject, the reporter notified; every action in the audit log; dashboard counts equal the database.
- *API, Module 8 (`tests/engagement.test.js`):* reviews only for participants of completed deals, once each, no self-reviews, strict rating validation, exchange reviews, ratings from visible reviews only, review reports and admin removal/restore; notifications for every request event, live Socket.IO push, one unread per conversation (muted chats never), preferences enforced on the server and essentials always on, read/read-all/delete scoped to the owner, pagination; analytics figures and zero-filled buckets per range; personal dashboard figures.
- *Browser (Stage 4 steps):* notifications stored from earlier deals (bell dropdown, page, mark all read) and a live notification without refresh; buyer and seller review each other (client validation, duplicate refused, non-completed refused); seller rating on the product page and public profile without contact details; report a listing (validation, duplicate refused); admin dashboard counts, report review → notes → resolve with *Remove the listing*; reporter sees the outcome, the buyer's request is cancelled, the seller is notified and cannot restore it; admin restores it; admin suspends a student (their open tab switches to the suspension page live, API blocked, listings hidden) and reactivates; admin removes a review and the rating changes; analytics figures and ranges; audit log filters; notification preferences saved on the server.

**Stage 1 coverage.** The E2E suite walks through registration, admin verification, student login (approved, pending and rejected), product listing (sale, exchange and donation with images) and product management (edit, refresh, sold, archive, delete). It also covers the profile, password change, the forgot-password notice, admin product moderation, domain settings and logout.

**Stage 2 coverage.**
- **Marketplace:** the home page (hero, 9 categories, own listings excluded); hero search with Enter, no results and clear; combined filters with chips and clear-all; all four sorts; categories → category page; product details (seller, availability, similar products, edit blocked for non-owners).
- **Requests:** purchase, exchange (choosing your own product) and donation requests; duplicate and self-request prevention; the seller's Incoming Requests (badge, tabs); accept, reject with a reason, accept exchange; the buyer seeing replies and revealed contact details.
- **Completion and history:** both-party handover → SOLD; exchange completion → both EXCHANGED; cancelling a pending request; transaction history for both sides; dashboard trading stats; non-participants blocked from a request page.

**Stage 3 coverage.** Contact Seller → product-linked chat (no duplicate on second click); two real browsers: message delivered live, unread badges in the inbox and sidebar, HTML shown as text, *Seen* receipt, typing indicator; reload shows the stored history; unknown conversation → not found; the recipient closes the browser, a message is sent, and it is waiting (with badge) after they log back in; conversation search; request-linked chat from a completed request; AI price assistant shows exactly the API's model prediction, never fills the price until **Use Suggested Price** is clicked, **Enter My Own Price** focuses the field; personalised recommendations after searching/viewing (own listings never shown); a brand-new student sees the "Explore products…" message and the *Not personalised* popular section.

**Bugs found by testing and fixed.**
- *Stage 1:* a date-format crash in the admin student-details modal; stale list data after quick tab switches; owner buttons overflowing on narrow cards; the logo gradient not rendering on mobile.
- *Stage 2:*
  - The global API rate limit (300 requests/min per IP) was hit by the E2E suite. A campus network where every student shares one IP would hit it too, so it is now configurable (`API_RATE_LIMIT_MAX`, `REQUEST_RATE_LIMIT_MAX`).
  - After one person confirmed the handover, the "What's next" panel disappeared, so nobody saw the "waiting for the other person" message.
  - A deal could still be called off after the buyer had confirmed the handover, which is open to abuse. This is now blocked (`HANDOVER_CONFIRMED`).
- *Stage 4:* an analytics query sorted by a constant expression (fixed with a subquery); resolving a report with an action accepted a 1-character reason that the student would see (now ≥ 5 characters like the direct endpoints); the admin "restore" endpoint would also have re-listed a listing the seller had archived themselves (now only admin-removed listings); the admin product page overflowed on phones; switching tabs on *My Reviews* briefly rendered one tab's rows with another tab's layout (React key warning).
- *Stage 3:* activity tracking failed on a PostgreSQL type (`make_interval` needs an `int`), so no views were recorded until fixed; the AI assistant's field labels clashed with the listing form's ("Original price", "Category"), so they were made distinct; adding Socket.IO pushed the main bundle over 500 kB, so the student area is now loaded on demand.

---

## Security
- Passwords hashed with **bcrypt** (12 rounds). Login timing is the same for unknown emails, to prevent account enumeration.
- **JWT** (HS256, algorithm pinned) access tokens with a 15-minute lifetime. Refresh tokens are httpOnly cookies scoped to `/api/auth` and `SameSite=Lax` (`Secure` in production), stored hashed, rotated on every use, and revoked on logout or password change. Reuse of a token triggers revocation of all of that user's sessions.
- Every request **reloads the user from PostgreSQL**. Role and verification status are never trusted from the client or the token.
- Middleware: `authenticate`, `requireRole`, `requireApproved`, `requirePasswordFresh`, plus ownership and participant checks in the product and request services. Buyer and seller ids are **never** read from the client: the requester comes from the verified token, the seller from the product row.
- **Module 4 integrity:** every state change runs inside a PostgreSQL transaction with a row lock. Partial unique indexes and CHECK constraints in the database back up the application rules: one open request per student per product, one accepted and one completed request per product, no self-requests. See [docs/API.md](docs/API.md#business-rules-and-how-they-are-enforced).
- **Zod `.strict()` schemas** reject unknown fields, which blocks mass assignment (`role`, `verificationStatus`, `sellerId`, `email` …).
- Prisma parameterised queries (no SQL injection), including search. The only raw SQL is the `SELECT 1` health check and the parameterised row-lock statements (`SELECT … FOR UPDATE`) in the request service.
- **Helmet** headers, a CORS allow-list (`FRONTEND_URL`), JSON body limit, and **rate limiting**:
  - login, register and reset: 20 per 15 min per IP
  - new requests: `REQUEST_RATE_LIMIT_MAX`, default 40 per 15 min
  - general API: `API_RATE_LIMIT_MAX`, default 300 per min. Raise it if many students reach the server through one shared campus IP.
- Upload hardening: MIME allow-list plus magic-byte check, size and count limits, random file names, and a path-traversal guard on deletion.
- Output is passed through whitelist serializers, so password hashes and tokens are never returned. A student's email and phone are shown only to the other participant of an **accepted or completed** request.
- No stack traces in production responses. Server logs record the method, path and error, never request bodies, so passwords and tokens are never logged.
- **Module 7/8:** `requireApproved` also refuses SUSPENDED and DEACTIVATED accounts on every request, and the socket handshake does the same; admin actions are audited in the same transaction; reports, reviews and admin actions are rate-limited; a reported student is never told who reported them; notification routes are scoped to the owner; public profiles never include email or phone.
- Secrets live only in `backend/.env`, which is git-ignored. The frontend never sees JWT or Cloudinary secrets.

---

## Design decisions and policies
- **Deletion and retention policy:**
  - `ACTIVE` and `ARCHIVED` listings with **no request history** are permanently deleted, including their DB rows and stored images.
  - `SOLD`, `DONATED` and `EXCHANGED` listings, and any listing that has ever received or been offered in a request, cannot be deleted. Archive them instead. This keeps transaction history and future reviews (Module 8) intact.
  - Users, products and requests involved in transactions cannot be hard-deleted (`onDelete: Restrict`).
- **Product status strategy (Module 4):** dedicated `DONATED` and `EXCHANGED` statuses were added to the existing `ProductStatus` enum (by migration, so no data was lost). A completed purchase sets `SOLD`; `soldAt` records when the item left the marketplace for all three. A manual "Mark as Sold" (sold outside the app) can still be undone; a sale completed through College Bazaar cannot.
- **Request lifecycle:**
  - `PENDING → ACCEPTED | REJECTED | CANCELLED`, then `ACCEPTED → COMPLETED | CANCELLED`.
  - Only one request per product can be ACCEPTED at a time. The seller completes or calls off that deal before accepting another. Other students can still send requests meanwhile.
  - Accepting does **not** close the product. Only both handover confirmations do.
  - Once either person has confirmed the handover, the deal can't be cancelled. That prevents, for example, a seller taking payment and then relisting the item.
- **Consistency:** when a product leaves the marketplace, every open request involving it is cancelled automatically, with a visible reason. A product leaves when it is sold or archived by the seller, hidden by an admin, or closed by another completed deal. Changing a listing's type is blocked while it has open requests.
- **Featured products** = the active listings that received the most requests, one per category first. There is no hand-picked or fake data.
- **Search** uses case-insensitive partial matching (`ILIKE` through Prisma) on every keyword. This is simple and predictable for a college-sized catalogue. PostgreSQL full-text search or trigram indexes would be the next step at larger scale.
- **Admin moderation (Module 7):** admins remove listings with a reason (archived + flagged as removed by an admin, open requests cancelled) and only they can restore them; suspension hides a student and their listings without deleting anything; permanent deactivation keeps the row so transactions and reviews stay intact. Admins cannot take part in transactions.
- **Ratings are not stored** — always aggregated from visible reviews, so removing a review changes the rating immediately and no stored number can drift or be edited.
- **Notifications are persisted first, then pushed** (after the database transaction commits), so a notification never refers to a change that was rolled back, and a student who was offline sees it on return.
- **Product age** is stored as a whole number of months (`productAgeMonths`), so Module 6's price-prediction model can use it directly.
- **Categories and departments** are database tables, so new ones can be added without code changes.
- **Money** is `DECIMAL(10,2)`, currency `INR` (enforced by a CHECK constraint), with a maximum of ₹10,00,000.
- **Port 5050** is used because macOS uses port 5000 for AirPlay Receiver.

## Known limitations
- **Cloudinary is not yet configured** on this machine, so images use local storage until you add the keys. The Cloudinary code path is implemented, but it could not be tested without real credentials.
- **SMTP is not configured**, so reset links are printed in the backend console in development. Sending real email was not tested.
- `npm audit` reports advisories in `deepmerge-ts` and `effect`, which are dependencies of the **Prisma 6 CLI** (`@prisma/config`), a development and migration tool. They are not part of the running API. The only fix is a breaking upgrade to Prisma 7, which needs a config migration; this can be done in a later stage. The frontend has 0 advisories.
- An access token that was already issued stays valid until it expires (at most 15 minutes) after logout. The refresh token is revoked immediately.
- **Price model trained on synthetic data.** The dataset is a clearly labelled synthetic prototype (realistic depreciation rules + noise), not real market prices, so the high R² mostly shows the model learned those rules. Retrain on real completed College Bazaar sales when enough exist (`ai-service/README.md`, *Retraining*). The model has no category × age interaction, so every category depreciates at the same rate.
- **Recommendations are content-based only** (no collaborative filtering yet) and need some activity; the candidate pool is the newest 500 active listings.
- **Chat**: text only (no image sharing, no calls), presence/typing are per-process (several API instances would need the Socket.IO Redis adapter).
- **Notifications are in-app only** (stored + Socket.IO). There are no e-mail or mobile push notifications.
- **Stuck deals.** If one person never confirms a handover, the request stays ACCEPTED (the other can still call it off until someone confirms). Admins can act on reports about it, but there is no dedicated dispute workflow that force-completes a deal.
- **Chat messages are not part of reports**: a student can report another student and describe the chat, but admins cannot open private conversations from the admin area (by design, for privacy).
- **Admin dashboard figures**: "Reported students" counts every student ever named in a report (open or closed); report tab counts on `/admin/reports` are totals that ignore the type/category/search filters; the per-department "verified students" figure in analytics is not limited to the date range. All are labelled as such in the UI.
- Only one admin role; there are no separate moderator permissions.
- **No online payments**, by design (request-based system).

---

## Troubleshooting
| Problem | Fix |
|---|---|
| `Could not connect to PostgreSQL` | Make sure Postgres.app is running (elephant icon → *Running*) and that `DATABASE_URL` uses your username (`whoami`). |
| Postgres.app asks "allow connection?" | Click **OK**. It asks once for each app that connects (Terminal, node). |
| `Invalid environment configuration` on start | The message lists the missing or invalid variables, for example `JWT_SECRET` (it must be at least 32 characters). |
| `EADDRINUSE :5050` | Another backend is already running: `lsof -i :5050`, then stop that process, or change `PORT`. |
| Port 5000 shows "AirTunes" | That's macOS AirPlay. Keep `PORT=5050`. |
| Registration says domain not allowed | Add the domain in **Admin → Settings**, or set `COLLEGE_EMAIL_DOMAINS` and rerun `npm run db:seed`. |
| Logged out on every refresh | The frontend must be opened through Vite (`localhost:5173`) so `/api` is same-origin. In production, serve API and web on the same site or set `COOKIE_SAMESITE=none` + `COOKIE_SECURE=true` over HTTPS. |
| "Too many attempts" | The auth rate limit was reached; wait 15 minutes or raise `AUTH_RATE_LIMIT_MAX` for development. |
| `429` / "You are sending requests too quickly" while browsing | The general API limit was reached (common when many students share one campus IP or during automated tests); raise `API_RATE_LIMIT_MAX` / `REQUEST_RATE_LIMIT_MAX` in `backend/.env` and restart. |
| "Request to Purchase" button missing | You are the owner, you already have an open request (use **View your request**), or the item is no longer available. |
| "The AI price assistant is offline" | Start it: `cd ai-service && .venv/bin/python app.py`. Check `AI_SERVICE_URL` in `backend/.env`. |
| AI calls fail with 503 although Flask runs | `AI_SERVICE_KEY` must be identical in `backend/.env` and `ai-service/.env` (the backend logs "rejected the internal key"). |
| `ModuleNotFoundError: sklearn` | Use the venv's Python: `ai-service/.venv/bin/python`, not the system `python3`. |
| Port 5055 in use | Another Flask instance is running (`lsof -i :5055`), or set `FLASK_PORT` and `AI_SERVICE_URL` to another port. |
| Chat shows "Reconnecting…" | The API (port 5050) is down or restarting; messages typed meanwhile are retried automatically and never duplicated. In production the proxy must allow WebSocket upgrades on `/socket.io`. |
| `npm test` fails in `ai.test.js` with "venv missing" | Create the AI venv first (Setup step 1). |
| Can't delete a listing | It has request history. Use **Archive** instead (history is kept for transactions and reviews). |
| Forgot the admin password | Change `ADMIN_EMAIL` to a new address in `.env` and rerun the seed, or update the hash with Prisma Studio. |
| Images not showing | When storage is LOCAL, the backend must be running (it serves `/uploads`). |
| Student sees "Your account is suspended" | An admin suspended the account. The reason is shown on that page; an admin can reactivate it from *Admin → Students*. |
| Notifications bell does not update live | The Socket.IO connection is down (API restarting); the count is refreshed on reconnect and on every page load. |
| `npm test` refuses to run | `TEST_DATABASE_URL` must be set and must differ from `DATABASE_URL`. |

---

## Stage 4 changes

**Database** (migration `20261212172633_stage4_trust_reviews_notifications`, additive only; all existing users, products, requests and chats were preserved):
- **User:** `accountStatus` (ACTIVE / SUSPENDED / DEACTIVATED), `suspensionReason`, `suspendedAt`, `suspendedById`, `deactivatedAt` (CHECK: a suspended account has a reason).
- **Product:** `removedByAdminAt`, `moderationReason`, `moderatedById` (admin removal is distinct from the seller archiving a listing).
- **New models:**
  - `Report`: reporter, target type (PRODUCT / USER / REVIEW), product, reported user, review, category, description, status (PENDING / UNDER_REVIEW / RESOLVED / REJECTED), admin notes, resolution, action taken, who resolved it and when. A partial unique index allows one *open* report per reporter and target; CHECK constraints tie the target fields to the type and require a resolution when closed.
  - `AdminAuditLog`: admin, action type, target type and id, reason, JSON metadata, time. Written in the same transaction as each admin action.
  - `Review`: transaction, reviewer, reviewee, rating, comment, status (VISIBLE / REMOVED) with who removed it and why. Unique per (transaction, reviewer); CHECK constraints: rating 1–5, reviewer ≠ reviewee, removed reviews have a reason.
  - `Notification`: user, type, category, title, message, related entity type and id, read flag and time.
  - `NotificationPreference`: one row per student with four booleans (transaction, chat, recommendation, review), created on first use.

**Backend:**
- **New:** `services/audit.service.js`, `report.service.js`, `review.service.js`, `notification.service.js`, `notification.listeners.js`, `analytics.service.js`; `controllers/stage4.controller.js`; `routes/report.routes.js`, `review.routes.js`, `notification.routes.js`; `validators/stage4.validators.js`; `tests/trust.test.js`, `tests/engagement.test.js`.
- **Modified:** `admin.service.js` / `admin.controller.js` / `admin.routes.js` / `admin.validators.js` (dashboard, student management with suspend/reactivate/deactivate, product moderation replacing `PATCH /admin/products/:id/status` with `/moderate`, reports, reviews, audit logs, analytics; all audited and rate-limited), `middleware/auth.js` (suspended/deactivated accounts), `middleware/rateLimiters.js`, `config/env.js` (`APP_TIMEZONE`, `REPORT_RATE_LIMIT_MAX`), `sockets/index.js` + `hub.js` (refuse/disconnect suspended users), `chat.service.js` (message event, notification clearing, account status), `marketplace.service.js` / `product.service.js` / `request.service.js` (hide suspended sellers, moderation rules, product-created event), `auth.service.js` + `auth.controller.js` (deactivated login/refresh refused), `student.service.js` + `student.routes.js` (personal dashboard, public profile), `utils/serializers.js`, `routes/index.js`, `app.js`, `tests/helpers.js`, two Stage 1 test expectations.

**Frontend:**
- **New:** `context/NotificationContext.jsx`; `services/engagementService.js`; `components/notifications/*` (NotificationBell, NotificationItem, NotificationPreferences), `components/reviews/*` (Stars, ReviewDialog, ReviewCard, TransactionReviewPanel), `components/reports/ReportDialog.jsx`, `components/admin/*` (AdminUI, adminLabels, AccountActionDialogs, ProductModerationDialogs, charts); pages `notifications/NotificationsPage`, `reviews/MyReviewsPage`, `reports/MyReportsPage`, `users/PublicProfilePage`, `AccountSuspendedPage`, and admin `AdminStudentDetailsPage`, `AdminProductDetailsPage`, `AdminReportsPage`, `AdminReportDetailsPage`, `AdminReviewsPage`, `AdminAnalyticsPage`, `AdminAuditLogsPage`.
- **Modified:** `AppRoutes` + `guards` (new routes, suspended-account route), `AuthContext`, `api.js`, `DashboardLayout` + `AppShell` (bell, new nav items), `AdminLayout` (new nav with open-reports badge), `AdminDashboard`, `StudentManagementPage`, `AdminProductsPage`, `adminService`, `ProductDetailsPage` (seller rating + profile link, report listing, removed-by-admin notice), `RequestDetailsPage` (reviews on completed deals, profile links), `ChatWindow` (profile link), `StudentDashboard` (rating, reviews to write, unread counts), `SettingsPage` (notification preferences).

**Other:** `docs/API.md` (Modules 7 and 8, new error codes and socket events), this README, `e2e/run.mjs` (Stage 4 steps, new pages in the responsive checks), `.env.example` files.

## Stage 3 changes

**Database** (two additive migrations; existing users, products and requests were preserved):
- `20261211182338_stage3_realtime_chat`: `Conversation` (product + optional request link, pair key, product-title snapshot, `lastMessageAt`), `ConversationParticipant` (unique per conversation + user, `lastReadAt`, `isMuted`, `hiddenAt`), `Message` (`TEXT`/`SYSTEM`, `clientMessageId` unique per sender, `readAt`), plus a partial unique index (one conversation per pair per product) and CHECK constraints (system messages have no sender; content not blank).
- `20261211183405_stage3_ai_features`: `PricePrediction` (inputs, predicted and raw price, model version, linked product, `suggestionUsed`), `ProductInteraction` (unique per user/product/type with `count`, `firstAt`, `lastAt`), `SearchActivity` (normalised keywords), `AiModelVersion` (version, algorithm, dataset version/type, training date, metrics).

**Backend:**
- **New:** `sockets/index.js`, `sockets/hub.js`; `services/chat.service.js`, `chat.listeners.js`, `messageRateLimit.js`, `ai.service.js`, `aiClient.js`, `ai.listeners.js`; `controllers/chat.controller.js`, `ai.controller.js`; `routes/conversation.routes.js`, `ai.routes.js`; `validators/chat.validators.js`, `ai.validators.js`; `tests/chat.test.js`, `tests/ai.test.js`.
- **Modified:** `server.js` (Socket.IO on the HTTP server), `app.js` (event listeners), `routes/index.js`, `config/env.js` (`MESSAGE_RATE_LIMIT_MAX`, `AI_SERVICE_URL`, `AI_SERVICE_KEY`, `AI_SERVICE_TIMEOUT_MS`), `marketplace.controller.js` (view/search tracking), `product.service.js` + `product.validators.js` (`pricePredictionId`), `admin.service.js` (emits cancel events), `scripts/test.js`, `tests/helpers.js`.

**AI service (new `ai-service/`):** dataset generator + CSV, Pandas preprocessing, training and evaluation scripts, saved model + metadata + evaluation report, Flask `app.py`, `predict.py`, `recommend.py`, pytest suite, README.

**Frontend:**
- **New:** `services/socket.js`, `chatService.js`, `aiService.js`; `context/ChatContext.jsx`; `hooks/useConversation.js`; `components/chat/*` (ChatSidebar, ChatWindow, MessageBubble, MessageInput, ConversationCard, TypingIndicator, ContactSellerButton); `components/ai/*` (PricePredictionForm, AIPricePredictionCard, RecommendedProductCard, RecommendationSection); `pages/chat/MessagesPage.jsx`, `pages/marketplace/RecommendationsPage.jsx`.
- **Modified:** `ProductForm` / `AddProductPage` (assistant), `ProductDetailsPage` (Contact Seller, search-click signal), `RequestDetailsPage` (Message button), `StudentDashboard` and `MarketplaceHomePage` (recommendations), `DashboardLayout` / `AppShell` (Messages + Recommended nav, live badges), `AppRoutes` (new routes, student area lazy-loaded), `MarketplaceBrowser`, `marketplaceService`, `api.js`, `utils/format.js`, `index.css`, `vite.config.js` (WebSocket proxy).

**Other:** `docs/API.md` (Modules 5 and 6 + Socket.IO events), this README, `e2e/run.mjs` (Stage 3 steps), `.env.example` files.

## Stage 2 changes

**Database** (migration `20261211110726_stage2_marketplace_transactions`, additive only; existing users and products were preserved):
- **New enums:** `TransactionType` (PURCHASE, EXCHANGE, DONATION) and `RequestStatus` (PENDING, ACCEPTED, REJECTED, CANCELLED, COMPLETED). `ProductStatus` gains `DONATED` and `EXCHANGED`.
- **New models:**
  - `TransactionRequest`: type, status, product, requester, seller, messages, title and price snapshots, and timestamps for each status.
  - `ExchangeOffer`: one offered product per exchange request.
  - `TransactionConfirmation`: unique per request and user.
  - `TransactionStatusHistory`: an audit trail of every status change.
- **Indexes and constraints:** a `(status, sellingPrice)` index for price sorting; partial unique indexes and CHECK constraints for the business rules.

**Backend:**
- **New:**
  - `services/marketplace.service.js`, `services/request.service.js`, `services/events.service.js`
  - `controllers/marketplace.controller.js`, `controllers/request.controller.js`
  - `routes/marketplace.routes.js`, `routes/request.routes.js`, `routes/transaction.routes.js`
  - `validators/marketplace.validators.js`, `validators/request.validators.js`
  - `scripts/e2e-db.js`
  - `tests/marketplace.test.js`, `tests/requests.test.js`
- **Modified:**
  - `product.service.js`: new statuses, request-aware delete, status and edit rules.
  - `admin.service.js`: new status counts; hiding a listing cancels its open requests.
  - `serializers.js`: request and transaction shapes, contact reveal rule.
  - `constants.js`, `meta.controller.js`: sort options, age buckets, new statuses.
  - `rateLimiters.js` and `env.js`: configurable limits.
  - `routes/index.js`, the product and admin validators, `tests/helpers.js` and one Stage 1 assertion.

**Frontend:**
- **New:**
  - Pages: `pages/marketplace/*` (5 pages) and `pages/requests/*` (4 pages).
  - Marketplace components: `components/marketplace/*` (SearchBar, FilterSidebar, SortDropdown, ActiveFilters, MarketplaceBrowser, CategoryCard, category icons and URL filter helpers).
  - Request components: `components/requests/*` (RequestCard, RequestStatusBadge/RequestTypeBadge, TransactionCard, the Purchase/Exchange/Donation request dialogs, RequestList, useRequestActions, ProductThumb).
  - `components/layout/HeaderSearch.jsx`, `services/marketplaceService.js`, `services/requestService.js`.
- **Modified:**
  - `ProductDetailsPage`: request buttons, your request status, availability and similar products.
  - `StudentDashboard`: trading stats.
  - `DashboardLayout` and `AppShell`: new navigation, request badge, header search, lazy-page loading.
  - `AppRoutes`: new routes, code splitting.
  - `ProductCard`: seller and date on every card.
  - `ListingBadges`, `OwnerActions`, `MyListingsPage`, `EditProductPage`, `AdminProductsPage`, `utils/format.js`: new statuses.
- **Removed:** `pages/BrowsePage.jsx`, replaced by the Module 3 marketplace pages.

**Other:** `docs/API.md` (Modules 3 and 4), this README, `e2e/run.mjs` (Stage 2 steps).

## Modules 1–8 checklist
| # | Module | Status | Verified by |
|---|---|---|---|
| 1 | User authentication & college verification | ✅ Implemented | 66 Stage 1 API tests + E2E |
| 2 | Product listing management | ✅ Implemented | Stage 1 API tests + E2E |
| 3 | Product discovery & search | ✅ Implemented | 34 API tests + E2E |
| 4 | Buying, selling & exchange | ✅ Implemented | 27 API tests + E2E |
| 5 | Real-time communication (chat) | ✅ Implemented | 31 API/socket tests + two-browser E2E |
| 6 | AI price prediction & recommendations | ✅ Implemented (model trained on a **synthetic** dataset — see limitations) | 17 integration tests + 51 pytest + E2E |
| 7 | Admin & trust (roles, suspension, moderation, reports, audit log) | ✅ Implemented | 17 API tests + E2E |
| 8 | Reviews, notifications & analytics | ✅ Implemented (in-app notifications only, no e-mail/push) | 15 API tests + E2E |

## Architecture (viva summary)
College Bazaar is a three-tier web application:

1. **React frontend** (Vite, Tailwind) — pages for students and admins. It only displays data and sends user intent; it never decides permissions. Route guards just improve the experience; the server enforces everything.
2. **Node.js / Express API** — the single source of truth for rules. Each request passes through `authenticate` (JWT), then the user is **reloaded from PostgreSQL** (so a suspension or role change takes effect immediately), then role/approval checks, then a **Zod** schema (unknown fields rejected), then a service function. State changes run inside **PostgreSQL transactions** with row locks, and the database itself backs the rules with unique indexes and CHECK constraints (one open request per product, one review per reviewer per deal, one open report per target, rating 1–5 …).
3. **PostgreSQL via Prisma** — users, listings, requests, chats, reviews, reports, notifications and the audit log, with migrations that only add to the schema.

Around that core:
- **Socket.IO** runs on the same server for chat, presence, live notifications and suspension lock-out. A socket is authenticated with the same JWT and every room is checked against the database.
- **Event bus** (`events.service.js`): services emit events such as `request.accepted` or `review.created` **after the transaction commits**; listeners turn them into chat system messages, AI activity signals and notifications. This keeps modules decoupled — Module 4 does not need to know that Module 8 exists.
- **Flask AI microservice** (Module 6) — Linear Regression price prediction and TF-IDF recommendations, reachable only from Node (localhost + shared key). If it is down the rest of the app keeps working.
- **Trust layer (Module 7)**: every admin action is recorded in `AdminAuditLog` in the same transaction as the change, so the log cannot miss an action or record one that failed.
- **Analytics (Module 8)** are SQL aggregates over the real tables (`generate_series` for zero-filled day/week/month buckets in the campus time zone) — nothing is pre-computed or invented, and ratings are always calculated from visible reviews.
