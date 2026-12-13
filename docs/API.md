# College Bazaar: REST + Socket.IO API (Stages 1–4, Modules 1–8)

Base URL: `http://localhost:5050/api` (in development the frontend proxies `/api` → backend).

## Conventions

**Success**
```json
{ "success": true, "message": "optional", "data": { ... }, "meta": { "page": 1, "limit": 12, "total": 30, "totalPages": 3 } }
```
**Error**
```json
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "…", "details": [{ "field": "email", "message": "…" }] } }
```

**Authentication.** Send `Authorization: Bearer <accessToken>`. Access tokens are short-lived JWTs (15 min).
The refresh token is an `httpOnly` cookie (`cb_refresh`, path `/api/auth`) issued at login; call
`POST /auth/refresh` to get a new access token. The frontend keeps the access token in memory only.

Role and verification status are **always read from the database** on every request; nothing sent by
the client (or embedded in the token) is trusted for authorization.

| Guard | Meaning |
|---|---|
| `auth` | Valid access token |
| `approved student` | `auth` + role STUDENT + verificationStatus APPROVED |
| `approved user` | `auth` + (approved student **or** ADMIN) |
| `participant` | approved student who is the request's requester **or** seller (checked in the service against the DB row) |
| `admin` | `auth` + role ADMIN + initial password already changed |

### Common error codes
| HTTP | code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Body/query failed validation (see `details`) |
| 400 | `INVALID_COLLEGE_DOMAIN` | Email domain is not an active college domain |
| 400 | `INVALID_PRICE` | Listing-type price rule violated |
| 400 | `INVALID_CATEGORY`, `INVALID_IMAGE`, `IMAGE_TOO_LARGE`, `TOO_MANY_IMAGES`, `IMAGES_REQUIRED` | Product/image problems |
| 401 | `UNAUTHORIZED`, `INVALID_TOKEN`, `TOKEN_EXPIRED`, `TOKEN_REVOKED` | Missing/invalid/expired token |
| 401 | `INVALID_CREDENTIALS` | Wrong email or password |
| 403 | `ACCOUNT_PENDING`, `ACCOUNT_REJECTED` | Student not approved |
| 403 | `ACCOUNT_SUSPENDED`, `ACCOUNT_DEACTIVATED` | Module 7: account suspended / permanently deactivated by an admin (login of a deactivated account is refused) |
| 409 | `DUPLICATE_REPORT`, `ALREADY_REVIEWED`, `TRANSACTION_NOT_COMPLETED`, `REPORT_CLOSED`, `PRODUCT_UNDER_MODERATION` | Module 7/8 rules |
| 403 | `FORBIDDEN`, `WRONG_PORTAL`, `NOT_PRODUCT_OWNER`, `PASSWORD_CHANGE_REQUIRED` | Not allowed |
| 400 | `WRONG_REQUEST_TYPE`, `INVALID_OFFER` | Request type does not match the listing type / bad exchange offer |
| 403 | `OWN_PRODUCT`, `NOT_YOUR_PRODUCT`, `ONLY_SELLER`, `ONLY_REQUESTER`, `NOT_REQUEST_PARTICIPANT` | Module 4 authorization |
| 404 | `PRODUCT_NOT_FOUND`, `STUDENT_NOT_FOUND`, `REQUEST_NOT_FOUND`, `CATEGORY_NOT_FOUND`, `ROUTE_NOT_FOUND` | |
| 409 | `EMAIL_IN_USE`, `PRODUCT_SOLD`, `DUPLICATE` | Conflicts |
| 409 | `PRODUCT_UNAVAILABLE`, `OFFERED_PRODUCT_UNAVAILABLE`, `DUPLICATE_REQUEST`, `ANOTHER_REQUEST_ACCEPTED`, `INVALID_STATUS_TRANSITION`, `REQUEST_NOT_ACCEPTED`, `ALREADY_CONFIRMED`, `ALREADY_COMPLETED`, `HANDOVER_CONFIRMED`, `REQUEST_STATE_CHANGED` | Module 4 business-rule conflicts |
| 409 | `HAS_TRANSACTION_HISTORY`, `OPEN_REQUESTS_EXIST`, `TRANSACTION_COMPLETED`, `PRODUCT_STATE_CHANGED` | Listing changes blocked by request history |
| 429 | `RATE_LIMITED` | Too many auth attempts / API calls / new requests |
| 502 | `IMAGE_UPLOAD_FAILED` | Cloudinary/local upload failed |
| 503 | `DATABASE_UNAVAILABLE`, `EMAIL_NOT_CONFIGURED` | |

---

## Public

| Method | Path | Description |
|---|---|---|
| GET | `/health` | API + database health |
| GET | `/meta/options` | Departments, categories, conditions (with descriptions), listing types, academic years, sort options, product-age buckets, allowed college domains, upload limits, storage mode |

## Authentication — `/auth`

| Method | Path | Guard | Body | Notes |
|---|---|---|---|---|
| POST | `/auth/register` | rate-limited | multipart or JSON: `fullName, email, password, confirmPassword, departmentId, academicYear, phoneNumber?` + file `profileImage?` | Creates STUDENT with status PENDING. Returns `accessToken` + `user`, sets refresh cookie. |
| POST | `/auth/login` | rate-limited | `{ email, password, rememberMe? }` | Students only (admins → `WRONG_PORTAL`). Pending/rejected students can log in but are blocked from protected APIs. |
| POST | `/auth/refresh` | cookie | – | Rotates refresh cookie; returns new `accessToken` + `user`. Reuse of a revoked token revokes all sessions. |
| POST | `/auth/logout` | – | – | Revokes the refresh token and clears the cookie. |
| GET | `/auth/me` | auth | – | Current user (any status). |
| POST | `/auth/forgot-password` | rate-limited | `{ email }` | Always generic response. Sends email via SMTP; in dev without SMTP prints the link to the server console. |
| POST | `/auth/reset-password` | rate-limited | `{ token, password, confirmPassword }` | Single-use, 30-minute token (stored as SHA-256 hash). Revokes all sessions. |
| POST | `/auth/change-password` | auth | `{ currentPassword, newPassword, confirmPassword }` | Revokes other sessions; returns a fresh session. Clears `mustChangePassword`. |

Password policy: 8–72 characters, upper + lower case, number, special character.

## Student — `/students` (approved student)

| Method | Path | Body | Notes |
|---|---|---|---|
| GET | `/students/profile` | – | |
| PUT | `/students/profile` | multipart or JSON: `fullName?, departmentId?, academicYear?, phoneNumber?, removeProfileImage?` + file `profileImage?` | `email`, `role`, `verificationStatus` are rejected (400). |
| GET | `/students/my-listings` | query `status=ALL\|ACTIVE\|SOLD\|ARCHIVED\|DONATED\|EXCHANGED, page, limit` | Same as `/products/my-listings`. |

## Products — `/products`

| Method | Path | Guard | Notes |
|---|---|---|---|
| POST | `/products` | approved student | multipart: fields below + 1–`MAX_PRODUCT_IMAGES` files `images` |
| GET | `/products` | approved user | Stage 1 endpoint kept for compatibility: ACTIVE listings, newest first, paginated. Use `/marketplace/products` for search and filters. |
| GET | `/products/my-listings` | approved student | Own listings + `statusCounts` |
| GET | `/products/:id` | approved user | ACTIVE/SOLD visible to all approved users; ARCHIVED only to owner/admin. Returns `isOwner`. |
| PUT | `/products/:id` | owner | multipart; any subset of fields + `removeImageIds` (JSON array) + new `images`. SOLD/DONATED/EXCHANGED listings cannot be edited. The listing type cannot change while the listing has open requests (`OPEN_REQUESTS_EXIST`). |
| DELETE | `/products/:id` | owner | Deletes row + images. Not allowed for SOLD/DONATED/EXCHANGED listings or for any listing that has ever been part of a request (`HAS_TRANSACTION_HISTORY`); archive it instead. |
| PATCH | `/products/:id/status` | owner | `{ status }`: ACTIVE→SOLD/ARCHIVED, ARCHIVED→ACTIVE, SOLD→ACTIVE (only if the sale was manual, not a completed transaction). Marking SOLD or ARCHIVED **cancels all open requests** involving the product. DONATED/EXCHANGED are final. |

**Product fields**

| Field | Type | Rules |
|---|---|---|
| `title` | string | 3–120 |
| `description` | string | 10–2000 |
| `categoryId` | int | active category |
| `condition` | enum | `NEW`, `LIKE_NEW`, `GOOD`, `USED` |
| `listingType` | enum | `FOR_SALE`, `FOR_EXCHANGE`, `FREE_DONATION` |
| `sellingPrice` | decimal INR | FOR_SALE: required, > 0 · FOR_EXCHANGE: must be empty · FREE_DONATION: empty or 0 (stored as 0) |
| `expectedValue` | decimal INR | FOR_EXCHANGE only, optional, ≥ 0 |
| `originalPrice` | decimal INR | optional, ≥ 0 |
| `productAgeMonths` | int | 0–600 |
| `pickupDetails` | string | optional, ≤ 300 |
| `images` | files | JPEG/PNG/WebP, ≤ `MAX_IMAGE_SIZE_MB` each, magic bytes verified; first = primary |

Prices: max ₹10,00,000, max 2 decimals. Price rules are also enforced by a PostgreSQL CHECK constraint.

## Admin — `/admin`
All routes except `/admin/login` require **ADMIN** (role read from the database on every request — never from the
token or the client; students get `403 FORBIDDEN`) and a completed first-login password change
(`403 PASSWORD_CHANGE_REQUIRED`). **Every state-changing admin route writes an `AdminAuditLog` row in the same
database transaction** and is rate-limited per admin (60 actions/min).

| Method | Path | Body / Query | Notes |
|---|---|---|---|
| POST | `/admin/login` | `{ email, password }` | Admin accounts only |
| GET | `/admin/dashboard` | – | `students {PENDING, APPROVED, REJECTED, TOTAL, SUSPENDED, DEACTIVATED}`, `products {ACTIVE, SOLD, …, TOTAL}`, `reports {PENDING, UNDER_REVIEW, RESOLVED, REJECTED, TOTAL, OPEN_PRODUCT}`, `transactions {COMPLETED}`, `reportedUsers`, `recentPending[]`, `recentActivity[] {kind, text, at, link}` — all live counts |
| GET | `/admin/students` | `status=ALL\|PENDING\|APPROVED\|REJECTED`, `accountStatus=ALL\|ACTIVE\|SUSPENDED\|DEACTIVATED`, `search` (name, email or department), `page`, `limit` | |
| GET | `/admin/students/pending` | `page`, `limit` | Oldest first |
| GET | `/admin/students/:id` | – | `student` (incl. suspension details), `listings[]`, `transactions[]`, `transactionCounts`, `rating`, `reports[]` (against them), `audit[]` |
| PATCH | `/admin/students/:id/approve` | – | audited `STUDENT_APPROVED` |
| PATCH | `/admin/students/:id/reject` | `{ reason? }` | audited `STUDENT_REJECTED` |
| PATCH | `/admin/students/:id/suspend` | `{ reason }` (5–500, required) | **Module 7.** Blocks every student API (`403 ACCOUNT_SUSPENDED`), refuses/closes their sockets (`account_suspended` event), hides their listings, cancels their open requests (history kept; the other students are notified), notifies the student. `409 ALREADY_SUSPENDED` |
| PATCH | `/admin/students/:id/reactivate` | `{ reason? }` | SUSPENDED → ACTIVE; `409 NOT_SUSPENDED` / `ACCOUNT_DEACTIVATED` |
| PATCH | `/admin/students/:id/deactivate` | `{ reason, confirm: "DEACTIVATE" }` | **Permanent**, only for a SUSPENDED account (`409 NOT_SUSPENDED`). Row kept (history intact); sign-in refused (`403 ACCOUNT_DEACTIVATED`), sessions revoked, active listings archived |
| GET | `/admin/products` | `status`, `search` (title or seller), `categoryId`, `listingType`, `sellerId`, `reported=true` (open reports), `removed=true` (removed by an admin), `page`, `limit` | each product has `openReports`, `removedByAdmin`, `moderationReason` |
| GET | `/admin/products/:id` | – | `product`, `seller` (+ `sellerRating`), `sellerListings[]`, `reports[]`, `requests[]`, `audit[]` |
| PATCH | `/admin/products/:id/moderate` | `{ action: "REMOVE" \| "RESTORE", reason }` (reason ≥ 5 chars for REMOVE — the seller sees it) | REMOVE: listing ARCHIVED + `removedByAdminAt`, its open requests cancelled, buyers and seller notified; the seller cannot restore or delete it (`PRODUCT_REMOVED_BY_ADMIN` / `PRODUCT_UNDER_MODERATION`). Completed listings → `409 PRODUCT_SOLD`. *(Replaces the Stage 1 `PATCH /admin/products/:id/status`.)* |
| GET | `/admin/reports` | `status=OPEN (default)\|ALL\|PENDING\|UNDER_REVIEW\|RESOLVED\|REJECTED`, `targetType`, `category`, `search`, `page`, `limit` | `{ reports[], counts }` |
| GET | `/admin/reports/:id` | – | `report` (with internal `adminNotes`), `otherReports[]` on the same target, `reviewTransaction` (review reports), `audit[]` |
| PATCH | `/admin/reports/:id` | `{ status?: UNDER_REVIEW\|RESOLVED\|REJECTED, adminNotes?, resolutionDetails?, action?: NONE\|PRODUCT_REMOVED\|USER_SUSPENDED\|REVIEW_REMOVED, actionReason? }` | Closing requires `resolutionDetails` (shown to the reporter, who is notified). An action runs in the same transaction (PRODUCT reports: remove listing or suspend seller; USER: suspend; REVIEW: remove review or suspend author). Closed reports → `409 REPORT_CLOSED` |
| GET | `/admin/reviews` | `status=ALL\|VISIBLE\|REMOVED`, `reported=true`, `search`, `page`, `limit` | |
| PATCH | `/admin/reviews/:id/remove` · `/restore` | `{ reason }` (5–500) | The only way an admin can affect a rating — audited (`REVIEW_REMOVED` / `REVIEW_RESTORED`, with the rating in metadata). There is no endpoint to edit a rating |
| GET | `/admin/audit-logs` | `actionType`, `targetType=USER\|PRODUCT\|REPORT\|REVIEW\|DOMAIN`, `targetId`, `adminId`, `from`, `to`, `page`, `limit` | Newest first; append-only (no update/delete API) |
| GET | `/admin/analytics` | `range=7d\|30d (default)\|90d\|all` | See *Module 8: analytics* below |
| GET/POST/PATCH | `/admin/domains[/:id]` | `{ domain }` / `{ isActive }` | Allowed registration domains (audited `DOMAIN_ADDED` / `DOMAIN_UPDATED`) |

## Module 3: Marketplace (discovery and search): `/marketplace`

Every route requires an **approved user**. Searching, filtering, sorting and pagination all run in
PostgreSQL through Prisma (parameterised queries). The marketplace only ever shows **ACTIVE listings
whose seller is an APPROVED student**, and **never the viewer's own listings**.

| Method | Path | Notes |
|---|---|---|
| GET | `/marketplace/products` | Browse with optional search + filters + sort + pagination (query below) |
| GET | `/marketplace/search` | Same as above but `search` (or `q`) is **required** |
| GET | `/marketplace/products/:id` | Product details + `isOwner`, `canRequest`, `cannotRequestReasons[]` (`OWN_PRODUCT`, `UNAVAILABLE`, `ALREADY_REQUESTED`, `NOT_A_STUDENT`), `myRequest` (your open request, if any) and, for owners, `incomingOpenRequests`. ARCHIVED listings and listings of non-approved sellers return 404 to everyone except the owner/admin. |
| GET | `/marketplace/categories` | All active categories with `productCount` = listings available to *you* |
| GET | `/marketplace/featured` | `?limit` (≤ 24, default 8). Real listings ranked by number of requests received, one per category first, then by popularity/recency |
| GET | `/marketplace/recent` | `?limit` (≤ 24, default 8). Newest available listings |
| GET | `/marketplace/similar/:productId` | `?limit` (≤ 24, default 8). Other available listings in the **same category**, ranked by same condition, then same listing type, then recency. Excludes the product itself and your own listings. (Basic, non-AI; Module 6 replaces the ranking.) |

**Query parameters** for `/marketplace/products` and `/marketplace/search` (all optional and combinable with AND):

| Param | Example | Rules |
|---|---|---|
| `search` / `q` | `engineering mathematics textbook` | ≤ 100 chars. Split into keywords; **each** keyword must match the title, description **or** category name (case-insensitive, partial). Generic words such as *used, old, second-hand, the, for* are ignored ("used laptop" → `laptop`); simple plurals are folded ("books" → `book`). |
| `category` | `electronics` or `textbooks-notes,electronics` | slug(s) or numeric id(s), comma-separated |
| `condition` | `GOOD` or `NEW,LIKE_NEW` | `NEW`, `LIKE_NEW`, `GOOD`, `USED` |
| `listingType` | `FOR_SALE,FREE_DONATION` | `FOR_SALE`, `FOR_EXCHANGE`, `FREE_DONATION` |
| `minPrice`, `maxPrice` | `0`, `500` | ≥ 0, `minPrice ≤ maxPrice`. **Applies to paid listings:** with no `listingType` it limits results to items for sale in that range; listing types selected explicitly besides `FOR_SALE` are kept, unaffected. Using a price with only non-sale types → 400. |
| `department` | `2` | seller's department id |
| `productAge` | `UNDER_6M` | `UNDER_6M` (0–5 months), `6_12M`, `1_2Y` (13–24), `OVER_2Y` (25+) |
| `sort` | `price_asc` | `newest` (default, "Recently Added"), `oldest`, `price_asc`, `price_desc`. Exchange listings (no price) sort last; free donations count as ₹0. |
| `page`, `limit` | `2`, `12` | `limit` ≤ 48 (default 12) |

Response: `data.products[]`, `data.filters` (the parsed filters), `data.keywords` (the keywords actually searched), and `meta` pagination.

```
GET /api/marketplace/products?search=textbook&condition=GOOD&maxPrice=500&sort=price_asc&page=1
```

---

## Module 4: Requests (buying, selling and exchange): `/requests` and `/transactions`

College Bazaar does **not** take payments. A request is an agreement between two students, who meet,
hand over the item (and pay in person for purchases) and then **both confirm the handover**.
All routes require an **approved student** (admins cannot take part). The requester is always taken from
the verified JWT and the seller from the product row; ids sent by the client are rejected by strict validation.

| Method | Path | Guard | Body | Notes |
|---|---|---|---|---|
| POST | `/requests/purchase` | approved student | `{ productId, message? }` | Product must be `FOR_SALE`. Snapshots the price as `agreedPrice`. |
| POST | `/requests/exchange` | approved student | `{ productId, offeredProductId, message? }` | Product must be `FOR_EXCHANGE`; offered product must be **your own ACTIVE** listing and different from the requested one. |
| POST | `/requests/donation` | approved student | `{ productId, message? }` | Product must be `FREE_DONATION`. |
| GET | `/requests/my-requests` | approved student | query `type, status, productId, page, limit` | Requests **you sent**, plus `typeCounts` |
| GET | `/requests/incoming` | approved student | same | Requests **for your products**, plus `typeCounts` |
| GET | `/requests/summary` | approved student | – | `{ incomingPending, incomingAccepted, myPending, myAccepted, completed }` |
| GET | `/requests/:id` | participant | – | Full request incl. status `history` |
| PATCH | `/requests/:id/accept` | participant (seller) | `{ responseMessage? }` | PENDING → ACCEPTED |
| PATCH | `/requests/:id/reject` | participant (seller) | `{ responseMessage? }` | PENDING → REJECTED |
| PATCH | `/requests/:id/cancel` | participant | `{ reason? }` | Requester: PENDING/ACCEPTED → CANCELLED. Seller: ACCEPTED → CANCELLED ("call off"). Not allowed once anyone has confirmed the handover. |
| POST | `/requests/:id/confirm-handover` | participant | – | Only when ACCEPTED, once per person. Returns `completed: true` when the second confirmation completes the transaction. |
| GET | `/transactions/history` | approved student | query `type, role=ALL\|BUYER\|SELLER, page, limit` | COMPLETED transactions where you were either party |

`type` = `ALL|PURCHASE|EXCHANGE|DONATION`; `status` = `ALL|OPEN|PENDING|ACCEPTED|REJECTED|CANCELLED|COMPLETED` (`OPEN` = pending + accepted).
Creating requests is rate-limited (`REQUEST_RATE_LIMIT_MAX`, default 40 per 15 min per IP).

### Request object
```json
{
  "id": "…", "requestType": "PURCHASE", "status": "ACCEPTED", "viewerRole": "REQUESTER",
  "message": "Can I collect it at 4 pm?", "responseMessage": "Sure!", "cancelReason": null, "cancelledBy": null,
  "productTitle": "Data Structures Textbook", "agreedPrice": 300,
  "product": { "id": "…", "title": "…", "status": "ACTIVE", "listingType": "FOR_SALE", "primaryImage": "…", "…": "…" },
  "offeredProduct": null,
  "requester": { "id": "…", "fullName": "…", "department": "…", "academicYear": "THIRD_YEAR", "email": "…", "phoneNumber": "…" },
  "seller":    { "id": "…", "fullName": "…", "department": "…", "academicYear": "FOURTH_YEAR", "email": "…", "phoneNumber": null },
  "confirmations": { "requester": "2026-12-11T…", "seller": null },
  "allowedActions": ["CONFIRM_HANDOVER"],
  "acceptedAt": "…", "rejectedAt": null, "cancelledAt": null, "completedAt": null, "createdAt": "…", "updatedAt": "…",
  "history": [{ "previousStatus": null, "newStatus": "PENDING", "changedBy": { "id": "…", "fullName": "…" }, "note": null, "createdAt": "…" }]
}
```
`email`/`phoneNumber` of the participants are included **only once the request is ACCEPTED or COMPLETED**.
`cancelledBy` is `REQUESTER`, `SELLER` or `SYSTEM` (automatic). `allowedActions` mirrors the server-side checks.

### Status transitions
```
PENDING ──accept (seller)──▶ ACCEPTED ──both confirm handover──▶ COMPLETED
   │                            │
   ├─reject (seller)──▶ REJECTED │
   └─cancel (requester)─┐        └─cancel (either, before any confirmation)─┐
                        ▼                                                    ▼
                     CANCELLED ◀──── system: product sold/archived/closed elsewhere
```
Anything else returns `409 INVALID_STATUS_TRANSITION`.

### What completion does (one database transaction)
| Request type | Product status after completion |
|---|---|
| PURCHASE | requested product → `SOLD` |
| DONATION | requested product → `DONATED` |
| EXCHANGE | requested product **and** offered product → `EXCHANGED` |

In the same transaction every other open request involving the closed product(s), as the requested
or the offered product, is set to `CANCELLED` by the system, with a reason. Products and requests are never deleted.

### Business rules and how they are enforced
| Rule | Enforcement |
|---|---|
| Only approved students can create requests | `approvedStudent` middleware (DB lookup on every request) |
| No self-purchase / self-exchange | service check (`OWN_PRODUCT`) **and** DB `CHECK (requesterId <> sellerId)` |
| Only ACTIVE products of approved sellers can be requested | service check under a row lock (`FOR SHARE`) |
| Request type must match the listing type | service check (`WRONG_REQUEST_TYPE`) |
| One open request per student per product | service check **and** a partial unique index `(productId, requesterId) WHERE status IN (PENDING, ACCEPTED)` |
| One accepted deal per product at a time | partial unique index `(productId) WHERE status = ACCEPTED` |
| A product completes at most once | partial unique index `(productId) WHERE status = COMPLETED` + conditional `UPDATE … WHERE status = 'ACTIVE'` |
| Only the seller accepts/rejects; only participants view/confirm; only the requester cancels a pending request | service checks against the DB row (`ONLY_SELLER`, `NOT_REQUEST_PARTICIPANT`, `ONLY_REQUESTER`) |
| Concurrent actions | each state change locks the request row (`SELECT … FOR UPDATE`) inside `prisma.$transaction` |
| Product and request status stay consistent | marking a product SOLD/ARCHIVED (by seller or admin) or completing a deal cancels its open requests in the same transaction |


---

## Module 5: Real-time communication: `/conversations` + Socket.IO

All routes require an **approved student**. Every conversation route checks that the caller is a participant
(`403 NOT_CONVERSATION_PARTICIPANT` otherwise, `404 CONVERSATION_NOT_FOUND` for unknown ids). The sender is always the
authenticated user; sender/participant ids in bodies are rejected by strict validation.

| Method | Path | Body / query | Notes |
|---|---|---|---|
| POST | `/conversations` | `{ productId }` **or** `{ requestId }` | Start or reopen. Product route: listing must be ACTIVE for a *new* conversation (`409 PRODUCT_UNAVAILABLE`), not your own (`400 OWN_PRODUCT`), seller approved (`409 USER_UNAVAILABLE`). Request route: request participants only (`403 NOT_REQUEST_PARTICIPANT`). Returns `201` + `created: true`, or `200` for the existing one. |
| GET | `/conversations` | `search?, page, limit ≤ 50` | Your conversations, newest activity first. Search matches the other student's name or the product title. A conversation with no messages is visible only to the student who opened it. |
| GET | `/conversations/unread-count` | – | `{ unreadConversations, unreadMessages }` (muted excluded) |
| GET | `/conversations/:id` | – | Conversation + `requests[]` (Module 4 requests between the pair for this product) |
| GET | `/conversations/:id/messages` | `before? \| after?` (message id), `limit ≤ 100` (default 30) | Always oldest → newest. `before` loads older history; `after` catches up after a reconnect. Returns `{ messages, hasMore }`. |
| POST | `/conversations/:id/messages` | `{ content (1–2000), clientMessageId? }` | `201`; repeating the same `clientMessageId` returns the stored message with `200` and `duplicate: true`. `403 RECIPIENT_UNAVAILABLE` if the other account is no longer approved; `429 RATE_LIMITED` above `MESSAGE_RATE_LIMIT_MAX`/min. |
| PATCH | `/conversations/:id/read` | – | Marks everything read; sets `readAt` on the other student's messages; pushes `message_read`. |
| PATCH | `/conversations/:id/mute` | `{ muted: boolean }` | Muted conversations do not count in the unread badge. |
| DELETE | `/conversations/:id` | – | Soft delete: hides it from **your** list only; a new message brings it back. Messages are kept. |

**Conversation object**: `id, productTitle, product (summary or null if the listing was deleted), request {id, requestType, status, viewerRole} | null, otherParticipant {id, fullName, profileImage, department, academicYear, isActive, online, lastSeenAt}, lastMessage, lastMessageAt, unreadCount, isMuted, lastReadAt, otherLastReadAt, canSend, createdAt`. No email/phone is exposed through chat.

**Message object**: `id, conversationId, senderId (null for SYSTEM), content, messageType (TEXT | SYSTEM), clientMessageId, readAt, createdAt`.

### Socket.IO (same origin/port as the API, path `/socket.io`)
Connect with `io(url, { auth: { token: <access token> } })`. The handshake is rejected (`connect_error`, `err.data.code`)
for a missing/invalid/expired token (`UNAUTHORIZED`, `INVALID_TOKEN`, `TOKEN_EXPIRED`, `TOKEN_REVOKED`), non-students
(`FORBIDDEN`) and unapproved students (`ACCOUNT_PENDING`). The server drops the socket when the token expires
(`session_expired`); the client refreshes the token and reconnects.

| Client → server (with ack) | Payload | Ack |
|---|---|---|
| `join_conversation` | `{ conversationId }` | `{ ok }`: membership checked in PostgreSQL before joining the room |
| `leave_conversation` | `{ conversationId }` | `{ ok }` |
| `send_message` | `{ conversationId, content, clientMessageId? }` | `{ ok, message, duplicate }`: sent **after** the message is committed |
| `mark_read` | `{ conversationId }` | `{ ok, readAt, markedCount }` |
| `typing_start` / `typing_stop` | `{ conversationId }` | `{ ok }`: only after `join_conversation`; never stored |

Errors are acknowledged as `{ ok: false, error: { code, message } }` (same codes as REST, plus `NOT_JOINED`, `VALIDATION_ERROR`, `RATE_LIMITED`).

| Server → client | Payload | Sent to |
|---|---|---|
| `receive_message` | `{ conversationId, message }` | both participants' personal rooms (sidebar + badge update even when the chat is closed) |
| `message_read` | `{ conversationId, readerId, readAt }` | the other participant |
| `conversation_read` | `{ conversationId }` | the reader's other tabs |
| `typing_start` / `typing_stop` | `{ conversationId, userId }` | the conversation room (excluding the sender) |
| `user_online` / `user_offline` | `{ userId, lastSeenAt? }` | students who share a conversation with that user |
| `request_updated` | `{ requestId, event }` | requester and seller of a Module 4 request after any change |
| `session_expired` | – | the socket whose access token expired |

---

## Module 6: AI features: `/ai`

All routes require an **approved student** (the student is always taken from the token, so another student's
recommendations cannot be requested). Model calls are limited to 30 per minute per student. Node calls the internal Flask
service server-to-server (`AI_SERVICE_URL`, header `X-Internal-Key`); the browser never sees its address or key.
If Flask is unreachable or misconfigured the API answers **`503 AI_SERVICE_UNAVAILABLE`**; no fallback price is invented.

| Method | Path | Body / query | Response `data` |
|---|---|---|---|
| POST | `/ai/predict-price` | `{ originalPrice: number > 0 ≤ 1,000,000, productAgeMonths: integer 0–600, condition: NEW\|LIKE_NEW\|GOOD\|USED, categoryId }` (strict; strings such as `"800"` are rejected) | `{ prediction: { predictionId, predictedPrice, currency: "INR", modelVersion, input, createdAt }, disclaimer }`. Stored in `PricePrediction`. Pass `pricePredictionId` when creating the product (`POST /products`) to link it. |
| GET | `/ai/model-info` | – | `{ model: { modelVersion, algorithm, trainedAt, datasetVersion, datasetType: "synthetic prototype", trainingRows, testRows, metrics: { mae, mse, rmse, r2 } } }` |
| GET | `/ai/recommendations` | `limit` 1–24 (default 8) | `{ type: "PERSONALIZED" \| "NONE", personalized, reason: null \| NO_ACTIVITY \| NO_CANDIDATES \| NO_MATCHES, algorithm: "tfidf-cosine-content-v1", basedOn: { interactions, completed, searches }, products: [product + recommendation { score, reasons[] }] }` |
| GET | `/ai/popular-products` | `limit` 1–24 (default 8) | `{ type: "POPULAR", personalized: false, rule, products: [product + popularity] }`: 3 × requests + distinct viewers in the last 30 days |

**Signals recorded for recommendations** (no extra personal data): `VIEW` when a student opens someone else's listing
(`GET /marketplace/products/:id`), `SEARCH_CLICK` when it was opened from search results (`?ref=search`),
`PURCHASE_REQUEST` / `EXCHANGE_REQUEST` / `DONATION_REQUEST` from Module 4 events, normalised search keywords from
`/marketplace/products?search=…` (first page), and completed transactions. Rows are unique per student/product/type
(repeats within 10 minutes ignored) and pruned after 180 days; only the latest 30 searches are kept.

**Recommendation rules:** ACTIVE listings of approved sellers only; never the student's own; never products they already
requested; ids de-duplicated; not-yet-viewed items ranked before viewed ones. Flask endpoints (`/health`, `/model-info`,
`/predict-price`, `/recommendations`) are documented in [`ai-service/README.md`](../ai-service/README.md).


---

## Module 7: Reports (student side): `/reports`

Approved, active students only. Limited to `REPORT_RATE_LIMIT_MAX` (default 10) reports per student per hour, and
**one open report per reporter per target** (partial unique index) → `409 DUPLICATE_REPORT`. You cannot report
yourself, your own listing or your own review (`400 OWN_TARGET`). The reported student is never told who reported them.

| Method | Path | Body | Notes |
|---|---|---|---|
| POST | `/reports` | `{ targetType: "PRODUCT" \| "USER", productId \| userId, category, description (10–1000) }` | `category`: PROHIBITED_ITEM, INAPPROPRIATE_CONTENT, FRAUD_OR_SCAM, SUSPICIOUS_ACTIVITY, HARASSMENT, FAKE_PROFILE, SPAM, OTHER. A product report is linked to its seller automatically |
| GET | `/reports/my-reports` | `page`, `limit` | Status + `resolutionDetails` once closed (never `adminNotes`) |
| POST | `/reviews/:id/report` | `{ category, description }` | Report a review (see Module 8) |

## Module 8: Reviews: `/reviews`

| Method | Path | Body / Query | Notes |
|---|---|---|---|
| POST | `/reviews` | `{ transactionId, rating: integer 1–5, comment? (≤ 1000) }` (strict: `"5"`, `4.5`, `revieweeId` → 400) | Only the requester or seller of a **COMPLETED** request (`403 NOT_TRANSACTION_PARTICIPANT`, `409 TRANSACTION_NOT_COMPLETED`). The reviewee is the other participant (derived server-side). One review per reviewer per transaction (`409 ALREADY_REVIEWED`); exchanges: each party reviews the other once. Reviews cannot be edited. 20/hour per student |
| GET | `/reviews/user/:userId` | `page`, `limit` | Public (any approved user): `summary {average, count, distribution}` + VISIBLE reviews |
| GET | `/reviews/transaction/:transactionId` | – | Participants (or admins): `canReview`, `myReview`, `reviewOfMe` |
| GET | `/reviews/mine` | `tab=written (default)\|pending` | `pending` = completed deals the student has not reviewed yet |
| POST | `/reviews/:id/report` | `{ category: INAPPROPRIATE_CONTENT\|HARASSMENT\|SPAM\|FRAUD_OR_SCAM\|OTHER, description }` | Creates a `REVIEW` report for the admins |

Ratings are always computed from VISIBLE review rows (no stored average that could be edited).

## Module 8: Notifications: `/notifications` + Socket.IO

Approved students only; every route is scoped to the authenticated student (another student's id → `404 NOTIFICATION_NOT_FOUND`).

| Method | Path | Body / Query | Notes |
|---|---|---|---|
| GET | `/notifications` | `status=ALL\|UNREAD\|READ`, `category`, `page`, `limit ≤ 50` | `{ notifications[], unreadCount }` + pagination meta |
| GET | `/notifications/unread-count` | – | `{ unreadCount }` |
| PATCH | `/notifications/:id/read` | – | |
| PATCH | `/notifications/read-all` | – | `{ updated }` |
| DELETE | `/notifications/:id` | – | Dismiss |
| GET | `/notifications/preferences` | – | `{ preferences: { transactionNotifications, chatNotifications, recommendationNotifications, reviewNotifications }, alwaysOn[] }` |
| PATCH | `/notifications/preferences` | any of the four booleans (strict) | Enforced on the server when notifications are created |

**Notification object**: `id, type, category, title, message, relatedEntityType (PRODUCT|REQUEST|CONVERSATION|REPORT|REVIEW|USER), relatedEntityId, isRead, readAt, createdAt`.

| Type | Recipient | Category / preference |
|---|---|---|
| `REQUEST_RECEIVED`, `EXCHANGE_OFFER_RECEIVED` | seller | TRANSACTION — always on |
| `REQUEST_ACCEPTED`, `REQUEST_REJECTED` | requester | TRANSACTION — always on |
| `REQUEST_CANCELLED` | the other party (both, if cancelled automatically) | TRANSACTION — always on |
| `HANDOVER_CONFIRMED`, `TRANSACTION_COMPLETED` | other party / both | TRANSACTION — `transactionNotifications` |
| `NEW_MESSAGE` | recipient (one unread notification per conversation; muted chats never; cleared when the chat is read) | CHAT — `chatNotifications` |
| `NEW_LISTING_MATCH` | students with ≥ 2 recent interactions in that category (max once per 12 h each) | RECOMMENDATION — `recommendationNotifications` |
| `REVIEW_RECEIVED` | reviewee | REVIEW — `reviewNotifications` |
| `PRODUCT_REMOVED`, `PRODUCT_RESTORED` | seller | PRODUCT — always on |
| `REPORT_UPDATE` | reporter, when the report is resolved or rejected | REPORT — always on |
| `ACCOUNT_SUSPENDED`, `ACCOUNT_REACTIVATED` | the student | ACCOUNT — always on |

**Socket.IO events (server → client, the student's personal room):** `notification_new { notification, unreadCount }`
(sent after the row is committed), `notifications_updated { unreadCount }` (read/dismiss in another tab),
`account_suspended { reason }` (then the server closes the socket; reconnecting fails with `ACCOUNT_SUSPENDED`).

## Module 8: Dashboards & profiles

| Method | Path | Notes |
|---|---|---|
| GET | `/students/me/dashboard` | The student's own `listings {ACTIVE, SOLD, ARCHIVED, DONATED, EXCHANGED, total}`, `completedTransactions`, `pendingRequestsSent`, `receivedRequestsPending`, `dealsInProgress`, `rating {average, count}`, `unreadNotifications`, `unreadConversations`, `reviewsToWrite` — computed from existing tables |
| GET | `/students/:id/public-profile` | Another student's public profile: name, photo, department, year, member since, `activeListings`, `completedDeals`, `rating`. No email/phone. Suspended/deactivated students → 404 |

## Module 8: Analytics: `GET /admin/analytics?range=7d|30d|90d|all`

Computed live from PostgreSQL. Buckets are days (7d, 30d), weeks (90d) or months (all) in `APP_TIMEZONE`
(default Asia/Kolkata) and are zero-filled.

```
{ range, since, bucket, timezone,
  summary: { totalListings, activeListings (current), donationListings, completedTransactions, purchaseRequests,
             exchangeRequests, donationRequests, newStudents, reportsSubmitted, reviews, averageRating },
  categories:  [{ name, listings, requests }],            // most popular first
  departments: [{ name, listings, requests, students }],   // most active first
  series: { listings, transactions, requests, registrations: [{ bucket: "YYYY-MM-DD", count }] } }
```
