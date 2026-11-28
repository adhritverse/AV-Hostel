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

## 2. Prioritized Stabilization Tasks

| Priority | Task ID | Task Description | Target Module | Effort | Impact & Risk Mitigation |
|---|---|---|---|---|---|
| **P1** | **STAB-01** | **Introduce Rate Limiting on Public Endpoints** | `backend/src/app.ts` | 0.5 Day | Protects public marketplace, enquiry, and booking submission APIs from denial-of-service and brute force abuse. |
| **P1** | **STAB-02** | **Wrap Booking & Allocation in Atomic Transactions** | `backend/src/modules/bookings` & `tenants` | 1 Day | Ensures 100% ACID snapshot isolation on replica sets to prevent sub-millisecond race conditions during high-volume bed bookings. |
| **P2** | **STAB-03** | **Deploy Background Worker Queue (Redis + BullMQ)** | `backend/src/jobs/` | 2 Days | Handles delayed bed release (15-min hold timeout), daily attendance summaries, and automated rent invoice generation. |
| **P2** | **STAB-04** | **Payment Gateway Integration (Razorpay)** | `backend/src/modules/finance` | 3 Days | Replaces manual-only payment claim flow with live checkout, tokenization, order management, and HMAC webhook reconciliation. |
| **P2** | **STAB-05** | **SaaS Subscriptions & Platform Commissions** | `backend/src/modules/finance` | 2.5 Days | Implements Owner subscription tiers, feature limits, and booking commission ledger per Blueprint Section 10.6. |
| **P3** | **STAB-06** | **Decompose Monolithic Workspace Dashboard** | `frontend/src/app/workspace/page.tsx` | 1.5 Days | Splits 39KB monolithic `page.tsx` into modular role views (`<SuperAdminView />`, `<OwnerView />`, `<WardenView />`, `<StudentView />`). |
| **P3** | **STAB-07** | **Migrate Next.js Middleware to Recommended Convention** | `frontend/src/middleware.ts` | 0.5 Day | Resolves Next.js 16 deprecation warning regarding the `middleware` file convention. |
| **P3** | **STAB-08** | **Transactional Email / SMS Notification Dispatcher** | `backend/src/modules/notifications` | 2 Days | Connects in-app notification events to external transactional transport (SendGrid / AWS SES / WhatsApp API). |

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
