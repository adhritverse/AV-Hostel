'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { useAuth } from '@clerk/nextjs';
import { useWorkspace } from '../../../../context/WorkspaceContext';
import { expenseApi } from '../../../../lib/expense-api';
import { propertyApi } from '../../../../lib/property-api';
import {
  SanitizedExpense,
  ExpenseCategory,
  PropertyFinancialSummary,
} from '../../../../types/expense';
import { Property } from '../../../../types/property';
import { Card } from '../../../../design-system/Card';
import { Badge } from '../../../../design-system/Badge';
import { Button } from '../../../../design-system/Button';
import { formatMinorUnitsToInr, inrToMinorUnits, formatDate } from '../../../../lib/format';

const CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  maintenance_repairs: 'Maintenance & Repairs',
  utilities_electricity: 'Electricity Utility',
  utilities_water: 'Water Utility',
  utilities_internet: 'Internet / WiFi',
  staff_salary: 'Staff Salary & Wages',
  food_groceries: 'Food & Groceries',
  cleaning_supplies: 'Cleaning & Housekeeping',
  property_tax_insurance: 'Property Tax & Insurance',
  marketing_commission: 'Marketing & Commissions',
  waste_management: 'Waste Management',
  security: 'Security & Surveillance',
  other: 'Other Operating Expense',
};

function ExpensesContent() {
  const { getToken } = useAuth();
  const { activeRoleKey } = useWorkspace();

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Data
  const [expenses, setExpenses] = useState<SanitizedExpense[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>('');
  const [summary, setSummary] = useState<PropertyFinancialSummary | null>(null);

  // Filters
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [periodFilter, setPeriodFilter] = useState<string>('');

  // Modals
  const [showRecordModal, setShowRecordModal] = useState(false);
  const [showReverseModal, setShowReverseModal] = useState(false);
  const [selectedExpenseForReverse, setSelectedExpenseForReverse] = useState<SanitizedExpense | null>(null);
  const [reversalReason, setReversalReason] = useState('');

  // Form State
  const [formPropertyId, setFormPropertyId] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState<ExpenseCategory>('maintenance_repairs');
  const [formDescription, setFormDescription] = useState('');
  const [formAmountRupees, setFormAmountRupees] = useState('');
  const [formDate, setFormDate] = useState(new Date().toISOString().split('T')[0]);
  const [formVendorName, setFormVendorName] = useState('');
  const [formVendorContact, setFormVendorContact] = useState('');
  const [formVendorGst, setFormVendorGst] = useState('');
  const [formPaymentMode, setFormPaymentMode] = useState<'cash' | 'bank_transfer' | 'upi' | 'cheque' | 'card' | 'other'>('bank_transfer');
  const [formReferenceNumber, setFormReferenceNumber] = useState('');
  const [formReceiptUrl, setFormReceiptUrl] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const canManage =
    activeRoleKey === 'hostel_owner' ||
    activeRoleKey === 'super_admin' ||
    activeRoleKey === 'property_manager_warden';

  const isOwnerOrAdmin =
    activeRoleKey === 'hostel_owner' || activeRoleKey === 'super_admin';

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) return;

      // Load properties
      const props = await propertyApi.listProperties(token, undefined, activeRoleKey || undefined);
      setProperties(props || []);
      const activePropId = selectedPropertyId || (props?.[0]?.id ?? '');
      if (!selectedPropertyId && activePropId) {
        setSelectedPropertyId(activePropId);
        setFormPropertyId(activePropId);
      }

      // Load expenses
      const expenseRes = await expenseApi.listExpenses(
        {
          propertyId: selectedPropertyId || undefined,
          category: categoryFilter !== 'all' ? categoryFilter : undefined,
          status: statusFilter !== 'all' ? statusFilter : undefined,
          accountingPeriod: periodFilter || undefined,
        },
        token,
        activeRoleKey
      );
      setExpenses(expenseRes.expenses || []);

      // Load summary if a property is selected
      if (activePropId) {
        try {
          const sum = await expenseApi.getFinancialSummary(
            activePropId,
            periodFilter || undefined,
            token,
            activeRoleKey
          );
          setSummary(sum);
        } catch {
          // Non-critical if summary fails
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load expense records.');
    } finally {
      setIsLoading(false);
    }
  }, [getToken, activeRoleKey, selectedPropertyId, categoryFilter, statusFilter, periodFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Handle Record Expense
  const handleRecordExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formPropertyId || !formTitle || !formAmountRupees || !formDate) {
      setError('Please fill in all mandatory fields.');
      return;
    }

    const amountMinor = inrToMinorUnits(formAmountRupees);
    if (amountMinor <= 0) {
      setError('Amount must be greater than zero.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const token = await getToken();
      await expenseApi.recordExpense(
        {
          propertyId: formPropertyId,
          title: formTitle,
          category: formCategory,
          description: formDescription || undefined,
          amountMinor,
          expenseDate: new Date(formDate).toISOString(),
          vendorName: formVendorName || undefined,
          vendorContact: formVendorContact || undefined,
          vendorGst: formVendorGst || undefined,
          paymentMode: formPaymentMode,
          referenceNumber: formReferenceNumber || undefined,
          receipts: formReceiptUrl ? [{ url: formReceiptUrl }] : [],
        },
        token,
        activeRoleKey
      );

      setSuccessMessage('Expense recorded successfully.');
      setShowRecordModal(false);
      // Reset form
      setFormTitle('');
      setFormDescription('');
      setFormAmountRupees('');
      setFormVendorName('');
      setFormVendorContact('');
      setFormVendorGst('');
      setFormReferenceNumber('');
      setFormReceiptUrl('');
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record expense.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Verify Expense
  const handleVerifyExpense = async (expenseId: string, action: 'verify' | 'reject') => {
    setError(null);
    try {
      const token = await getToken();
      await expenseApi.verifyExpense(expenseId, { action }, token, activeRoleKey);
      setSuccessMessage(`Expense ${action === 'verify' ? 'verified' : 'rejected'} successfully.`);
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update expense status.');
    }
  };

  // Handle Reverse Expense
  const handleReverseExpense = async () => {
    if (!selectedExpenseForReverse || !reversalReason.trim()) {
      setError('Reversal reason is mandatory.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const token = await getToken();
      await expenseApi.reverseExpense(
        selectedExpenseForReverse.id,
        { reversalReason },
        token,
        activeRoleKey
      );

      setSuccessMessage('Expense reversed successfully with audit trail.');
      setShowReverseModal(false);
      setSelectedExpenseForReverse(null);
      setReversalReason('');
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reverse expense.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const getStatusBadgeVariant = (status: string) => {
    switch (status) {
      case 'verified':
        return 'success';
      case 'pending_verification':
        return 'warning';
      case 'rejected':
      case 'reversed':
        return 'danger';
      default:
        return 'neutral';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 mb-1">
            <span className="text-xs font-bold text-[#2563EB] uppercase tracking-wider">
              Financial Operations & Accounting
            </span>
          </div>
          <h1 className="text-2xl font-bold text-[#2563EB] tracking-tight">
            Expenses & Cash-Flow Summaries
          </h1>
          <p className="text-xs text-[#64748B] mt-1">
            Record property-level operating expenses, manage receipts, approvals, and verify net operating income.
          </p>
        </div>

        {canManage && (
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={() => setShowRecordModal(true)}>
              + Record Expense
            </Button>
          </div>
        )}
      </div>

      {/* Alerts */}
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs flex justify-between items-center">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="text-red-500 font-bold">&times;</button>
        </div>
      )}
      {successMessage && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex justify-between items-center">
          <span>{successMessage}</span>
          <button onClick={() => setSuccessMessage(null)} className="text-emerald-600 font-bold">&times;</button>
        </div>
      )}

      {/* Top Filter Bar */}
      <Card className="p-4 bg-white border border-[#E2E8F0] rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block text-[11px] font-semibold text-[#64748B] mb-1">Property</label>
            <select
              value={selectedPropertyId}
              onChange={(e) => setSelectedPropertyId(e.target.value)}
              className="w-full bg-slate-50 border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-xs text-slate-800 font-medium"
            >
              <option value="">All Scoped Properties</option>
              {properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.city})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#64748B] mb-1">Category</label>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full bg-slate-50 border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-xs text-slate-800 font-medium"
            >
              <option value="all">All Categories</option>
              {Object.entries(CATEGORY_LABELS).map(([catKey, label]) => (
                <option key={catKey} value={catKey}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#64748B] mb-1">Status</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full bg-slate-50 border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-xs text-slate-800 font-medium"
            >
              <option value="all">All Statuses</option>
              <option value="verified">Verified</option>
              <option value="pending_verification">Pending Verification</option>
              <option value="rejected">Rejected</option>
              <option value="reversed">Reversed</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#64748B] mb-1">Period (YYYY-MM)</label>
            <input
              type="text"
              placeholder="e.g. 2026-11"
              value={periodFilter}
              onChange={(e) => setPeriodFilter(e.target.value)}
              className="w-full bg-slate-50 border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-xs text-slate-800 font-medium"
            />
          </div>
        </div>
      </Card>

      {/* Financial Summary & KPIs */}
      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <Card className="p-4 bg-white border border-[#E2E8F0] rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
            <div className="text-[11px] font-semibold text-[#64748B]">Verified Income</div>
            <div className="text-xl font-bold text-emerald-600 mt-1">
              {formatMinorUnitsToInr(summary.totalIncomeMinor)}
            </div>
            <div className="text-[10px] text-[#64748B] mt-0.5">Rent & manual collections</div>
          </Card>

          <Card className="p-4 bg-white border border-[#E2E8F0] rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
            <div className="text-[11px] font-semibold text-[#64748B]">Verified Expenses</div>
            <div className="text-xl font-bold text-red-600 mt-1">
              {formatMinorUnitsToInr(summary.totalExpensesMinor)}
            </div>
            <div className="text-[10px] text-[#64748B] mt-0.5">Approved operational costs</div>
          </Card>

          <Card className="p-4 bg-white border border-[#E2E8F0] rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
            <div className="text-[11px] font-semibold text-[#64748B]">Net Operating Income (NOI)</div>
            <div
              className={`text-xl font-bold mt-1 ${
                summary.netOperatingIncomeMinor >= 0 ? 'text-[#2563EB]' : 'text-amber-600'
              }`}
            >
              {formatMinorUnitsToInr(summary.netOperatingIncomeMinor)}
            </div>
            <div className="text-[10px] text-[#64748B] mt-0.5">Cash-flow balance</div>
          </Card>

          <Card className="p-4 bg-white border border-[#E2E8F0] rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
            <div className="text-[11px] font-semibold text-[#64748B]">Security Deposits Held</div>
            <div className="text-xl font-bold text-slate-800 mt-1">
              {formatMinorUnitsToInr(summary.totalDepositsHeldMinor)}
            </div>
            <div className="text-[10px] text-[#64748B] mt-0.5">Active escrowed funds</div>
          </Card>
        </div>
      )}

      {/* Expenses Table */}
      <Card className="p-6 bg-white border border-[#E2E8F0] rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold text-[#2563EB]">Expense Records</h2>
          <span className="text-xs text-[#64748B]">{expenses.length} records found</span>
        </div>

        {isLoading ? (
          <div className="py-12 text-center text-xs text-[#64748B]">Loading expense entries...</div>
        ) : expenses.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#64748B]">
            No expenses recorded matching the current filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-[#E2E8F0] text-[#64748B]">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">Date & Period</th>
                  <th className="py-2.5 px-3 font-semibold">Title & Category</th>
                  <th className="py-2.5 px-3 font-semibold">Vendor / Mode</th>
                  <th className="py-2.5 px-3 font-semibold">Amount</th>
                  <th className="py-2.5 px-3 font-semibold">Status</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {expenses.map((exp) => (
                  <tr key={exp.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-3 px-3">
                      <div className="font-medium text-slate-800">{formatDate(exp.expenseDate)}</div>
                      <div className="text-[10px] text-[#64748B]">{exp.accountingPeriod}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-900">{exp.title}</div>
                      <div className="text-[11px] text-[#64748B]">
                        {CATEGORY_LABELS[exp.category] || exp.category}
                      </div>
                      {exp.description && (
                        <div className="text-[10px] text-slate-500 line-clamp-1">{exp.description}</div>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-slate-800">{exp.vendorName || '—'}</div>
                      <div className="text-[10px] text-[#64748B] uppercase">
                        {exp.paymentMode.replace('_', ' ')}
                        {exp.referenceNumber ? ` (${exp.referenceNumber})` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <span className="font-bold text-slate-900">
                        {formatMinorUnitsToInr(exp.amountMinor)}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <Badge variant={getStatusBadgeVariant(exp.status)} size="sm">
                        {exp.status.replace('_', ' ')}
                      </Badge>
                      {exp.reversalReason && (
                        <div className="text-[10px] text-red-600 mt-0.5">Rev: {exp.reversalReason}</div>
                      )}
                      {exp.rejectionReason && (
                        <div className="text-[10px] text-red-600 mt-0.5">Rej: {exp.rejectionReason}</div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right space-x-2">
                      {isOwnerOrAdmin && exp.status === 'pending_verification' && (
                        <>
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => handleVerifyExpense(exp.id, 'verify')}
                          >
                            Verify
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => handleVerifyExpense(exp.id, 'reject')}
                          >
                            Reject
                          </Button>
                        </>
                      )}

                      {isOwnerOrAdmin && exp.status === 'verified' && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setSelectedExpenseForReverse(exp);
                            setShowReverseModal(true);
                          }}
                        >
                          Reverse
                        </Button>
                      )}

                      {exp.receipts && exp.receipts.length > 0 && (
                        <a
                          href={exp.receipts[0].url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-block text-[11px] text-[#2563EB] hover:underline font-semibold"
                        >
                          Receipt
                        </a>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Record Expense Modal */}
      {showRecordModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <Card className="w-full max-w-lg bg-white rounded-2xl shadow-xl p-6 border border-slate-200">
            <div className="flex items-center justify-between mb-4 border-b pb-3">
              <h3 className="text-base font-bold text-[#2563EB]">Record Property Expense</h3>
              <button
                onClick={() => setShowRecordModal(false)}
                className="text-slate-400 hover:text-slate-600 text-lg font-bold"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleRecordExpense} className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Property *
                </label>
                <select
                  value={formPropertyId}
                  onChange={(e) => setFormPropertyId(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2"
                  required
                >
                  <option value="">Select Property</option>
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Title / Reason *
                </label>
                <input
                  type="text"
                  placeholder="e.g. November Electricity Bill"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Category *
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value as ExpenseCategory)}
                    className="w-full border border-slate-300 rounded-lg p-2"
                    required
                  >
                    {Object.entries(CATEGORY_LABELS).map(([catKey, label]) => (
                      <option key={catKey} value={catKey}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Amount (₹ INR) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="e.g. 4500"
                    value={formAmountRupees}
                    onChange={(e) => setFormAmountRupees(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2 font-semibold"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Expense Date *
                  </label>
                  <input
                    type="date"
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Payment Mode
                  </label>
                  <select
                    value={formPaymentMode}
                    onChange={(e) => setFormPaymentMode(e.target.value as 'cash' | 'bank_transfer' | 'upi' | 'cheque' | 'card' | 'other')}
                    className="w-full border border-slate-300 rounded-lg p-2"
                  >
                    <option value="bank_transfer">Bank Transfer / NEFT</option>
                    <option value="upi">UPI / QR Code</option>
                    <option value="cash">Cash</option>
                    <option value="cheque">Cheque</option>
                    <option value="card">Debit / Credit Card</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Vendor / Payee Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. City Electricity Board"
                    value={formVendorName}
                    onChange={(e) => setFormVendorName(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Reference / Txn #
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. UPI Ref / Cheque No."
                    value={formReferenceNumber}
                    onChange={(e) => setFormReferenceNumber(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Receipt Document URL (Optional)
                </label>
                <input
                  type="url"
                  placeholder="https://res.cloudinary.com/..."
                  value={formReceiptUrl}
                  onChange={(e) => setFormReceiptUrl(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Notes / Description
                </label>
                <textarea
                  rows={2}
                  placeholder="Additional details regarding this operational expense..."
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowRecordModal(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={isSubmitting}>
                  {isSubmitting ? 'Recording...' : 'Save Expense'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Reverse Expense Modal */}
      {showReverseModal && selectedExpenseForReverse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <Card className="w-full max-w-md bg-white rounded-2xl shadow-xl p-6 border border-slate-200">
            <h3 className="text-base font-bold text-red-600 mb-2">Reverse Verified Expense</h3>
            <p className="text-xs text-slate-600 mb-4">
              Reversing will mark this expense as reversed, exclude it from net operating income calculations, and create an immutable audit record.
            </p>

            <div className="mb-4 p-3 bg-slate-50 rounded-lg border text-xs">
              <div className="font-semibold text-slate-800">{selectedExpenseForReverse.title}</div>
              <div className="text-slate-500">
                Amount: {formatMinorUnitsToInr(selectedExpenseForReverse.amountMinor)}
              </div>
            </div>

            <div className="mb-4">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Reason for Reversal *
              </label>
              <textarea
                rows={3}
                placeholder="Specify reason for reversing this expense entry..."
                value={reversalReason}
                onChange={(e) => setReversalReason(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2 text-xs"
                required
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setShowReverseModal(false);
                  setSelectedExpenseForReverse(null);
                }}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={handleReverseExpense}
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Reversing...' : 'Confirm Reversal'}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

export default function ExpensesPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-[#64748B]">Loading Expenses...</div>}>
      <ExpensesContent />
    </Suspense>
  );
}
