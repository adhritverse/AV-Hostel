import { apiFetch } from './api-client';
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
        headers: {
          'Content-Type': 'application/json',
          ...(activeRole ? { 'X-Active-Role': activeRole } : {}),
        },
        body: JSON.stringify(payload),
      },
      token
    );
    return res.data.expense;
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

    const res = await apiFetch<SanitizedExpense[]>(
      endpoint,
      {
        method: 'GET',
        headers: {
          ...(activeRole ? { 'X-Active-Role': activeRole } : {}),
        },
      },
      token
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
        headers: {
          ...(activeRole ? { 'X-Active-Role': activeRole } : {}),
        },
      },
      token
    );
    return res.data.expense;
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
        headers: {
          'Content-Type': 'application/json',
          ...(activeRole ? { 'X-Active-Role': activeRole } : {}),
        },
        body: JSON.stringify(payload),
      },
      token
    );
    return res.data.expense;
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
        headers: {
          'Content-Type': 'application/json',
          ...(activeRole ? { 'X-Active-Role': activeRole } : {}),
        },
        body: JSON.stringify(payload),
      },
      token
    );
    return res.data.expense;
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
        headers: {
          ...(activeRole ? { 'X-Active-Role': activeRole } : {}),
        },
      },
      token
    );
    return res.data.summary;
  },
};
