import { apiFetch, apiFetchEnvelope } from './api-client';
import {
  SanitizedExpense,
  RecordExpensePayload,
  VerifyExpensePayload,
  ReverseExpensePayload,
  PropertyFinancialSummary,
} from '../types/expense';

export const expenseApi = {
  /**
   * Record a new property expense
   */
  async recordExpense(
    payload: RecordExpensePayload,
    token?: string | null,
    activeRole?: string | null
  ): Promise<SanitizedExpense> {
    const res = await apiFetch<{ message: string; expense: SanitizedExpense }>(
      '/api/v1/expenses',
      {
        method: 'POST',
        token,
        activeRole,
        body: JSON.stringify(payload),
      }
    );
    return res.expense;
  },

  /**
   * List expenses with filters and pagination
   */
  async listExpenses(
    params: {
      propertyId?: string;
      category?: string;
      status?: string;
      accountingPeriod?: string;
      page?: number;
      limit?: number;
    } = {},
    token?: string | null,
    activeRole?: string | null
  ): Promise<{
    expenses: SanitizedExpense[];
    pagination?: { total: number; page: number; limit: number; totalPages: number };
  }> {
    const query = new URLSearchParams();
    if (params.propertyId) query.set('propertyId', params.propertyId);
    if (params.category) query.set('category', params.category);
    if (params.status) query.set('status', params.status);
    if (params.accountingPeriod) query.set('accountingPeriod', params.accountingPeriod);
    if (params.page) query.set('page', params.page.toString());
    if (params.limit) query.set('limit', params.limit.toString());

    const qs = query.toString();
    const endpoint = `/api/v1/expenses${qs ? `?${qs}` : ''}`;

    const res = await apiFetchEnvelope<SanitizedExpense[]>(
      endpoint,
      {
        method: 'GET',
        token,
        activeRole,
      }
    );

    return {
      expenses: res.data || [],
      pagination: res.meta?.pagination,
    };
  },

  /**
   * Get single expense details by ID
   */
  async getExpenseById(
    expenseId: string,
    token?: string | null,
    activeRole?: string | null
  ): Promise<SanitizedExpense> {
    const res = await apiFetch<{ expense: SanitizedExpense }>(
      `/api/v1/expenses/${expenseId}`,
      {
        method: 'GET',
        token,
        activeRole,
      }
    );
    return res.expense;
  },

  /**
   * Verify or reject expense
   */
  async verifyExpense(
    expenseId: string,
    payload: VerifyExpensePayload,
    token?: string | null,
    activeRole?: string | null
  ): Promise<SanitizedExpense> {
    const res = await apiFetch<{ message: string; expense: SanitizedExpense }>(
      `/api/v1/expenses/${expenseId}/verify`,
      {
        method: 'PATCH',
        token,
        activeRole,
        body: JSON.stringify(payload),
      }
    );
    return res.expense;
  },

  /**
   * Reverse a verified expense
   */
  async reverseExpense(
    expenseId: string,
    payload: ReverseExpensePayload,
    token?: string | null,
    activeRole?: string | null
  ): Promise<SanitizedExpense> {
    const res = await apiFetch<{ message: string; expense: SanitizedExpense }>(
      `/api/v1/expenses/${expenseId}/reverse`,
      {
        method: 'POST',
        token,
        activeRole,
        body: JSON.stringify(payload),
      }
    );
    return res.expense;
  },

  /**
   * Get financial & cash-flow summary for property
   */
  async getFinancialSummary(
    propertyId: string,
    accountingPeriod?: string,
    token?: string | null,
    activeRole?: string | null
  ): Promise<PropertyFinancialSummary> {
    const query = new URLSearchParams({ propertyId });
    if (accountingPeriod) query.set('accountingPeriod', accountingPeriod);

    const res = await apiFetch<{ summary: PropertyFinancialSummary }>(
      `/api/v1/expenses/summary?${query.toString()}`,
      {
        method: 'GET',
        token,
        activeRole,
      }
    );
    return res.summary;
  },
};
