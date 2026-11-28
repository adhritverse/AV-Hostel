# AV Hostel — Stage 0: Stabilization Plan (Part 0.5 Supplement)

**Document Reference**: `docs/stage-0/07-stabilization-plan.md`  
**System**: AV Hostel Stabilization & Technical Roadmap  
**Auditor**: Senior Software Architect & Lead Engineer  
**Date**: November 2026  
**Status**: Actionable Stabilization Plan  

---

## 1. Prioritization Taxonomy

- **P0 — Critical**: Security vulnerabilities, data loss, financial integrity risks, or system-breaking bugs.
- **P1 — High**: Major broken user journeys, core functional blockers, or architecture constraints that prevent production operations.
- **P2 — Medium**: Missing operational features, lack of background processing queues, or significant usability issues.
- **P3 — Low**: Minor defects, code cleanup, component refactoring, or modernization warnings.

---

## 2. Prioritized Stabilization Tasks & Verification Status

| Priority | Task ID | Task Description | Target Module | Status (Nov 29, 2026) | Evidence & Notes |
|---|---|---|---|---|---|
| **P1** | **STAB-01** | **Introduce Rate Limiting on Public Endpoints** | `backend/src/app.ts` | **RESOLVED** | Installed `express-rate-limit`, created `rateLimiter.ts`, configured proxy trust, and verified with `rate-limiter.test.ts`. |
| **P1** | **STAB-02** | **Wrap Booking & Allocation in Atomic Transactions** | `backend/src/modules/bookings` & `tenants` | **RESOLVED** | Created `withTransaction` in `database/transaction.ts`, wrapped booking/allocation creation, and verified concurrency in `concurrency-transactions.test.ts`. |
| **P2** | **STAB-03** | **Deploy Background Worker Queue (Redis + BullMQ)** | `backend/src/jobs/` | **OPEN (Stage 1 Scope)** | Deferred to Stage 1. Requires Redis infrastructure for delayed bed hold releases and billing cron. |
| **P2** | **STAB-04** | **Payment Gateway Integration (Razorpay)** | `backend/src/modules/finance` | **OPEN (Stage 1 Scope)** | Deferred to Stage 1. Currently operating via offline verified payment claims and receipts. |
| **P2** | **STAB-05** | **SaaS Subscriptions & Platform Commissions** | `backend/src/modules/finance` | **OPEN (Stage 1 Scope)** | Deferred to Stage 1. Models and endpoints to be introduced. |
| **P3** | **STAB-06** | **Decompose Monolithic Workspace Dashboard** | `frontend/src/app/workspace/page.tsx` | **OPEN (P3 Cleanup)** | UI refactoring into modular components. |
| **P3** | **STAB-07** | **Migrate Next.js Middleware to Recommended Convention** | `frontend/src/middleware.ts` | **OPEN (P3 Cleanup)** | Codemod migration for Next.js 16 deprecation warning. |
| **P3** | **STAB-08** | **Transactional Email / SMS Notification Dispatcher** | `backend/src/modules/notifications` | **OPEN (Stage 1 Scope)** | External provider integration (SendGrid/AWS SES). |

---

## 3. Stabilization Execution Sequencing

```mermaid
flowchart TD
    subgraph Phase 0.5: Immediate Hardening
        T1["STAB-01: API Rate Limiting"] --> T2["STAB-02: Multi-Document Mongo Transactions"]
        T2 --> T7["STAB-07: Next.js Proxy/Middleware Update"]
    end

    subgraph Phase 1.0: Core Platform Readiness
        T7 --> T3["STAB-03: Redis & BullMQ Worker Queue"]
        T3 --> T4["STAB-04: Razorpay Payment Gateway & Webhooks"]
        T4 --> T5["STAB-05: Subscriptions & Commissions Engine"]
        T5 --> T6["STAB-06: Modularize Workspace UI"]
        T6 --> T8["STAB-08: Transactional Email & SMS Dispatch"]
    end
```
