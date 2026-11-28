# AV-Hostel — Stage 3 Security & Data Integrity Audit Report

**Repository:** `adhritverse/AV-Hostel`  
**Target Branch:** `main`  
**Date:** 2026-11-29  
**Status:** **AUDITED & HARDENED**

---

## 1. Security & RBAC Scoping Enforcement

Backend enforcement of multi-role privilege separation was validated across all Stage 3 endpoints:

| Role Key | Scope Type | Enforced Scope & Boundary | Verification Status |
|---|---|---|---|
| `super_admin` | `platform_all` | Unrestricted platform management, subscription plans, payouts | **VERIFIED** |
| `platform_manager` | `assigned_city` | Restricted to city-level property reviews, cannot manage global settings | **VERIFIED** |
| `hostel_owner` | `owned_property` | Restricted to owned properties; cannot view foreign property expenses/visitors | **VERIFIED** |
| `property_manager_warden` | `assigned_property` | Restricted to assigned properties; can log attendance/visitors; cannot alter financial payouts | **VERIFIED** |
| `student_resident` | `own_record` | Restricted to own room, visitor pass requests, and move-out notices | **VERIFIED** |

---

## 2. Probing & Data Isolation Safeguards

1. **Anti-Probing HTTP 404 Enforced**:
   - Requests querying out-of-scope or foreign property IDs return HTTP 404 rather than HTTP 403, preventing attackers from enumerating resources across properties.
2. **PII Sanitization**:
   - Visitor contact details and tenant emergency contacts are exposed only to authorized property staff and owners.
   - Bank details submitted during move-out requests are masked and accessible only to authorized finance reviewers.
3. **State Machine Immutability**:
   - Terminal states (`completed`, `cancelled`, `reversed`, `rejected`) reject subsequent mutations with HTTP 400 `INVALID_STATE`.
4. **Financial Arithmetic Integrity**:
   - Float-free architecture: All currency amounts (expenses, invoices, security deposits, commissions, meal plan rates) are stored in integer paise.
   - Reversal workflows preserve original transactions with mandatory justification notes and actor audit records.
