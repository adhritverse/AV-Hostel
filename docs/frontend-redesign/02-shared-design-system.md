# AV-Hostel: Shared Design System Specification (Phase B)

**Document Version:** 1.0.0  
**Design Principle:** Apple / macOS Human-Grade Aesthetic (Pure White Base Canvas, Geometric Icons, No Emojis, No Pill Containers, Restrained Elevation)

---

## 1. Visual Hierarchy & Theme Tokens

### 1.1 Color Palette
- **Base Canvas**: Pure clean white (`#FFFFFF`, `bg-white`) for main content panels, supported by crisp neutral backdrop (`#F8FAFC` / `bg-slate-50`).
- **Sidebar & Navigation Surface**: Deep navy slate (`#0B1528` / `#0F1C36`), providing contrast and focus for complex operational workflows.
- **Hairline Borders**: Soft hairline borders (`#E2E8F0`, `border-slate-200/80`) maintaining structure without visual weight.
- **Accents**:
  - Primary Brand Blue: `#1769AA` / `#0284C7` (focused, enterprise, non-fluorescent).
  - Success / Compliant: Emerald `#059669` / `#10B981` (verified, active, paid).
  - Warning / In-Review: Amber `#D97706` / `#F59E0B` (pending KYC, awaiting inspection).
  - Destructive / Urgent: Rose `#DC2626` / `#EF4444` (unpaid, suspended, rejected).

### 1.2 Typography & Radii
- **Font Stack**: Apple System Font Stack (`-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Segoe UI", Roboto, sans-serif`).
- **Border Radii (Squircle Heuristic)**:
  - Windows & Overlays: `rounded-2xl` (16px)
  - Cards & Content Blocks: `rounded-xl` (12px)
  - Buttons, Inputs, Selectors: `rounded-lg` (8px)
  - Badges & Status Indicators: `rounded-md` (6px)
  - *Strict Rule*: No `rounded-full` capsule containers for cards, headers, or structural blocks.

### 1.3 Iconography
- Clean geometric SVG icons with uniform `stroke-width="1.75"` (Apple SF Symbols / Lucide style).
- Zero emojis as UI icons.

---

## 2. Reusable Component Blueprint

The following core components provide unified UI across all 5 roles:

1. **DashboardStatCard**: Displays high-impact metrics with label, value, trend/status badge, and icon.
2. **DataTable**: Generic typed table with sortable columns, pagination controls, status badges, and selection.
3. **FilterBar & SearchInput**: Inline filter ribbons with search query, status dropdowns, date filters, and clear triggers.
4. **StatusBadge**: Semantic role, KYC, and operational badge component supporting variants (`lime`, `brand`, `amber`, `rose`, `neutral`).
5. **EmptyState**: Professional empty condition with SVG iconography, descriptive explanation, and primary call-to-action button.
6. **LoadingState**: Subtle shimmer skeleton cards matching data geometry without jarring animations.
7. **ConfirmationDialog**: Accessible modal dialog for destructive or high-impact actions (e.g., role revocation, checkout, rejection).
8. **DetailDrawer**: Slide-over drawer for deep inspection of records (e.g. tenant dossier, verification inspection, invoice detail).
9. **RoleSwitcher**: Modal/selector allowing multi-role operators to cleanly transition active workspace headers.
10. **PageHeader**: Standardized header block containing title, breadcrumbs, badge, and contextual actions.

---

## 3. Responsive Breakpoints

- **Desktop (>= 1024px)**: Full multi-column grids, fixed collapsible sidebar, expanded data tables.
- **Tablet (768px - 1023px)**: Compact sidebar or collapsible drawer, 2-column KPI grids, responsive table scrolls.
- **Mobile (< 768px)**: Off-canvas slide-out navigation drawer, stacked single-column KPI cards, card-based responsive tables.
