'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '@clerk/nextjs';
import { useWorkspace } from '../../../hooks/useWorkspace';
import { City, CreateCityPayload, UpdateCityPayload } from '../../../types/city';
import { cityApi } from '../../../lib/city-api';
import { PageHeader } from '../../../design-system/PageHeader';
import { Button } from '../../../design-system/Button';
import { Badge } from '../../../design-system/Badge';
import { LoadingState } from '../../../design-system/LoadingState';
import { EmptyState } from '../../../design-system/EmptyState';
import { ConfirmationDialog } from '../../../design-system/ConfirmationDialog';

export default function CityManagementPage() {
  const { getToken } = useAuth();
  const { activeRoleKey } = useWorkspace();

  const [cities, setCities] = useState<City[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCity, setEditingCity] = useState<City | null>(null);
  const [modalSubmitting, setModalSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Form fields
  const [formName, setFormName] = useState('');
  const [formState, setFormState] = useState('');
  const [formStateCode, setFormStateCode] = useState('');
  const [formCountry, setFormCountry] = useState('India');
  const [formCountryCode, setFormCountryCode] = useState('IN');
  const [formStatus, setFormStatus] = useState<'active' | 'inactive'>('active');

  // Deactivation confirmation
  const [deactivatingCity, setDeactivatingCity] = useState<City | null>(null);
  const [deactivateLoading, setDeactivateLoading] = useState(false);

  // Success banner
  const [bannerMessage, setBannerMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const fetchCities = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');

      const response = await cityApi.listAdminCities(token, {
        search: search.trim() || undefined,
        state: stateFilter.trim() || undefined,
        status: statusFilter,
        limit: 100,
      });

      setCities(response.cities);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load cities');
    } finally {
      setLoading(false);
    }
  }, [getToken, search, stateFilter, statusFilter]);

  useEffect(() => {
    fetchCities();
  }, [fetchCities]);

  // Unique states for filter dropdown
  const uniqueStates = useMemo(() => {
    const states = cities.map((c) => c.state).filter(Boolean);
    return Array.from(new Set(states)).sort();
  }, [cities]);

  const openAddModal = () => {
    setEditingCity(null);
    setFormName('');
    setFormState('');
    setFormStateCode('');
    setFormCountry('India');
    setFormCountryCode('IN');
    setFormStatus('active');
    setModalError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (city: City) => {
    setEditingCity(city);
    setFormName(city.name);
    setFormState(city.state);
    setFormStateCode(city.stateCode || '');
    setFormCountry(city.country || 'India');
    setFormCountryCode(city.countryCode || 'IN');
    setFormStatus(city.status);
    setModalError(null);
    setIsModalOpen(true);
  };

  const handleSaveCity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formState.trim() || !formCountry.trim()) {
      setModalError('City name, state, and country are required.');
      return;
    }

    try {
      setModalSubmitting(true);
      setModalError(null);
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');

      if (editingCity) {
        const payload: UpdateCityPayload = {
          name: formName.trim(),
          state: formState.trim(),
          stateCode: formStateCode.trim().toUpperCase() || undefined,
          country: formCountry.trim(),
          countryCode: formCountryCode.trim().toUpperCase() || undefined,
          status: formStatus,
        };
        await cityApi.updateCity(token, editingCity.id, payload);
        setBannerMessage({ type: 'success', text: `City '${formName}' updated successfully.` });
      } else {
        const payload: CreateCityPayload = {
          name: formName.trim(),
          state: formState.trim(),
          stateCode: formStateCode.trim().toUpperCase() || undefined,
          country: formCountry.trim(),
          countryCode: formCountryCode.trim().toUpperCase() || undefined,
          status: formStatus,
        };
        await cityApi.createCity(token, payload);
        setBannerMessage({ type: 'success', text: `City '${formName}' created successfully.` });
      }

      setIsModalOpen(false);
      fetchCities();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to save city');
    } finally {
      setModalSubmitting(false);
    }
  };

  const handleToggleStatus = (city: City) => {
    if (city.status === 'active') {
      // Prompt confirmation before deactivating
      setDeactivatingCity(city);
    } else {
      // Direct activation
      executeStatusChange(city, 'active');
    }
  };

  const executeStatusChange = async (city: City, newStatus: 'active' | 'inactive') => {
    try {
      setDeactivateLoading(true);
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');

      await cityApi.updateCityStatus(token, city.id, newStatus);
      setBannerMessage({
        type: 'success',
        text: `City '${city.name}' ${newStatus === 'active' ? 'activated' : 'deactivated'} successfully.`,
      });
      setDeactivatingCity(null);
      fetchCities();
    } catch (err) {
      setBannerMessage({ type: 'error', text: err instanceof Error ? err.message : 'Failed to update city status' });
    } finally {
      setDeactivateLoading(false);
    }
  };

  // Only Super Admin can access
  if (activeRoleKey && activeRoleKey !== 'super_admin') {
    return (
      <div className="p-8 max-w-4xl mx-auto">
        <EmptyState
          title="Access Restricted"
          description="Only Super Admins have permission to manage the central city catalog."
        />
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      {/* Page Header */}
      <PageHeader
        title="City Management"
        description="Centralized master directory of authorized cities, states, and regional platform mappings."
        actions={
          <Button
            onClick={openAddModal}
            className="flex items-center gap-1.5 shadow-2xs"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            <span>Add City</span>
          </Button>
        }
      />

      {/* Banner */}
      {bannerMessage && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between text-xs font-medium transition-all ${
            bannerMessage.type === 'success'
              ? 'bg-emerald-50/80 border-emerald-200 text-emerald-800'
              : 'bg-rose-50/80 border-rose-200 text-rose-800'
          }`}
        >
          <span>{bannerMessage.text}</span>
          <button
            type="button"
            onClick={() => setBannerMessage(null)}
            className="text-slate-400 hover:text-slate-600 ml-3"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="bg-white border border-slate-200/80 rounded-xl p-3.5 shadow-2xs flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="flex-1 flex items-center gap-2 border border-slate-200 rounded-lg px-3 py-1.5 bg-slate-50/50 focus-within:bg-white focus-within:border-[#2563EB] transition-colors">
          <svg className="w-4 h-4 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="text"
            placeholder="Search by city or state name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-transparent text-xs text-slate-900 placeholder-slate-400 outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="text-slate-400 hover:text-slate-600"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* State Filter */}
          <select
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            className="text-xs border border-slate-200 rounded-lg px-2.5 py-2 bg-white text-slate-700 outline-none focus:border-[#2563EB]"
          >
            <option value="">All States</option>
            {uniqueStates.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
            className="text-xs border border-slate-200 rounded-lg px-2.5 py-2 bg-white text-slate-700 outline-none focus:border-[#2563EB]"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
          </select>
        </div>
      </div>

      {/* Content Area */}
      {loading ? (
        <LoadingState label="Loading registered cities..." />
      ) : error ? (
        <div className="p-8 text-center bg-white border border-rose-200 rounded-xl">
          <p className="text-sm font-semibold text-rose-600">Failed to load cities</p>
          <p className="text-xs text-slate-500 mt-1">{error}</p>
          <Button onClick={fetchCities} variant="outline" className="mt-4 text-xs">
            Try Again
          </Button>
        </div>
      ) : cities.length === 0 ? (
        <EmptyState
          title="No Cities Found"
          description={
            search || stateFilter || statusFilter !== 'all'
              ? 'No registered cities match your filter criteria.'
              : 'No cities have been added yet. Add your first city to enable location selection.'
          }
          action={{
            label: 'Add First City',
            onClick: openAddModal,
          }}
        />
      ) : (
        <>
          {/* Desktop Table View */}
          <div className="hidden md:block bg-white border border-slate-200/80 rounded-xl overflow-hidden shadow-2xs">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/70 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="px-4 py-3">City Name</th>
                  <th className="px-4 py-3">State / Country</th>
                  <th className="px-4 py-3">Properties</th>
                  <th className="px-4 py-3">Platform Managers</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Last Updated</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
                {cities.map((city) => (
                  <tr key={city.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-4 py-3.5 font-semibold text-slate-900">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: city.status === 'active' ? '#10B981' : '#94A3B8' }} />
                        <span>{city.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-col">
                        <span>{city.state}</span>
                        <span className="text-[10px] text-slate-400">
                          {city.country || 'India'} {city.stateCode ? `(${city.stateCode})` : ''}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="font-mono text-slate-700 bg-slate-100 px-2 py-0.5 rounded text-[11px]">
                        {city.propertyCount || 0}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="font-mono text-slate-700 bg-slate-100 px-2 py-0.5 rounded text-[11px]">
                        {city.platformManagerCount || 0}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge variant={city.status === 'active' ? 'success' : 'neutral'}>
                        {city.status === 'active' ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5 text-slate-500 text-[11px]">
                      {city.updatedAt ? new Date(city.updatedAt).toLocaleDateString() : '—'}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(city)}
                          className="px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:text-[#2563EB] hover:bg-blue-50 rounded-md transition-colors"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(city)}
                          className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors ${
                            city.status === 'active'
                              ? 'text-amber-700 hover:bg-amber-50'
                              : 'text-emerald-700 hover:bg-emerald-50'
                          }`}
                        >
                          {city.status === 'active' ? 'Deactivate' : 'Activate'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Responsive Cards */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {cities.map((city) => (
              <div
                key={city.id}
                className="bg-white border border-slate-200/80 rounded-xl p-4 shadow-2xs space-y-3"
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: city.status === 'active' ? '#10B981' : '#94A3B8' }} />
                    <h3 className="font-semibold text-slate-900 text-sm">{city.name}</h3>
                  </div>
                  <Badge variant={city.status === 'active' ? 'success' : 'neutral'}>
                    {city.status === 'active' ? 'Active' : 'Inactive'}
                  </Badge>
                </div>

                <div className="text-xs text-slate-600 space-y-1">
                  <p>
                    <span className="text-slate-400">State:</span> {city.state}{' '}
                    {city.stateCode ? `(${city.stateCode})` : ''}
                  </p>
                  <p>
                    <span className="text-slate-400">Country:</span> {city.country || 'India'}
                  </p>
                </div>

                <div className="flex items-center gap-4 text-xs pt-1 border-t border-slate-100 text-slate-500">
                  <div>
                    Properties: <strong className="text-slate-800">{city.propertyCount || 0}</strong>
                  </div>
                  <div>
                    Platform Mgrs: <strong className="text-slate-800">{city.platformManagerCount || 0}</strong>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => openEditModal(city)}
                    className="text-xs"
                  >
                    Edit
                  </Button>
                  <Button
                    variant={city.status === 'active' ? 'outline' : 'primary'}
                    size="sm"
                    onClick={() => handleToggleStatus(city)}
                    className={`text-xs ${city.status === 'active' ? 'text-amber-700 border-amber-200 hover:bg-amber-50' : ''}`}
                  >
                    {city.status === 'active' ? 'Deactivate' : 'Activate'}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Add / Edit City Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_8px_30px_rgb(0,0,0,0.12)] max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                {editingCity ? `Edit City: ${editingCity.name}` : 'Add New City'}
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 rounded-md p-1"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleSaveCity} className="p-5 space-y-4">
              {modalError && (
                <div className="p-3 text-xs bg-rose-50 border border-rose-200 text-rose-700 rounded-lg">
                  {modalError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  City Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Jabalpur"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/10"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    State <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Madhya Pradesh"
                    value={formState}
                    onChange={(e) => setFormState(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/10"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    State Code
                  </label>
                  <input
                    type="text"
                    maxLength={10}
                    placeholder="e.g. MP"
                    value={formStateCode}
                    onChange={(e) => setFormStateCode(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/10"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Country <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="India"
                    value={formCountry}
                    onChange={(e) => setFormCountry(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/10"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Country Code
                  </label>
                  <input
                    type="text"
                    maxLength={10}
                    placeholder="IN"
                    value={formCountryCode}
                    onChange={(e) => setFormCountryCode(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/10"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Status
                </label>
                <select
                  value={formStatus}
                  onChange={(e) => setFormStatus(e.target.value as 'active' | 'inactive')}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg outline-none focus:border-[#2563EB] bg-white"
                >
                  <option value="active">Active (Available across all forms)</option>
                  <option value="inactive">Inactive (Hidden from new dropdowns)</option>
                </select>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsModalOpen(false)}
                  disabled={modalSubmitting}
                  className="text-xs"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={modalSubmitting}
                  className="text-xs"
                >
                  {modalSubmitting ? 'Saving...' : editingCity ? 'Update City' : 'Create City'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Dialog for Deactivation */}
      {deactivatingCity && (
        <ConfirmationDialog
          isOpen={Boolean(deactivatingCity)}
          title={`Deactivate City: ${deactivatingCity.name}?`}
          description={`Deactivating this city will immediately remove it from all new property and user registration dropdowns. Existing properties (${deactivatingCity.propertyCount || 0}) and manager assignments (${deactivatingCity.platformManagerCount || 0}) will remain preserved for historical access.`}
          confirmLabel={deactivateLoading ? 'Deactivating...' : 'Confirm Deactivation'}
          isDestructive={true}
          isLoading={deactivateLoading}
          onConfirm={() => executeStatusChange(deactivatingCity, 'inactive')}
          onCancel={() => setDeactivatingCity(null)}
        />
      )}
    </div>
  );
}
