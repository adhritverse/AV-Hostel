'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { useAuth } from '@clerk/nextjs';
import { useWorkspace } from '../../../../context/WorkspaceContext';
import { servicesApi } from '../../../../lib/services-api';
import { propertyApi } from '../../../../lib/property-api';
import { allocationApi } from '../../../../lib/allocation-api';
import {
  SanitizedHousekeepingTask,
  PropertyFoodConfig,
  SanitizedLaundryRequest,
} from '../../../../types/property-services';
import { Property } from '../../../../types/property';
import { Card } from '../../../../design-system/Card';
import { Badge } from '../../../../design-system/Badge';
import { Button } from '../../../../design-system/Button';
import { ROLE_KEYS } from '../../../../types/auth';
import { formatDate } from '../../../../lib/format';
import {
  PropertyManagerPageHeader,
  PropertyManagerStatusBadge,
  PropertyManagerPropertySelector,
} from '../../../../components/property-manager';

type ServicesTab = 'housekeeping' | 'food' | 'laundry';

function ServicesContent() {
  const { getToken } = useAuth();
  const { activeRoleKey } = useWorkspace();

  const [activeTab, setActiveTab] = useState<ServicesTab>('housekeeping');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [properties, setProperties] = useState<Property[]>([]);
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>('');

  // Housekeeping State
  const [housekeepingTasks, setHousekeepingTasks] = useState<SanitizedHousekeepingTask[]>([]);
  const [showCreateTaskModal, setShowCreateTaskModal] = useState(false);
  const [hkTitle, setHkTitle] = useState('');
  const [hkLocationType, setHkLocationType] = useState<'room' | 'floor' | 'common_area' | 'washroom' | 'dining'>('room');
  const [hkPriority, setHkPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium');
  const [hkScheduledDate, setHkScheduledDate] = useState(new Date().toISOString().split('T')[0]);

  // Food State
  const [foodConfig, setFoodConfig] = useState<PropertyFoodConfig | null>(null);
  const [isEditingFood, setIsEditingFood] = useState(false);
  const [foodServiceEnabled, setFoodServiceEnabled] = useState(false);
  const [foodServiceType, setFoodServiceType] = useState<'in_house_mess' | 'catering_partner' | 'none'>('none');
  const [foodNotes, setFoodNotes] = useState('');

  // Laundry State
  const [laundryRequests, setLaundryRequests] = useState<SanitizedLaundryRequest[]>([]);
  const [showCreateLaundryModal, setShowCreateLaundryModal] = useState(false);
  const [laundryClothCount, setLaundryClothCount] = useState(5);
  const [laundryServiceType, setLaundryServiceType] = useState<'regular_wash' | 'wash_and_iron' | 'dry_cleaning'>('regular_wash');
  const [laundryInstructions, setLaundryInstructions] = useState('');

  const isStaffOrOwner =
    activeRoleKey === ROLE_KEYS.HOSTEL_OWNER ||
    activeRoleKey === ROLE_KEYS.PROPERTY_MANAGER_WARDEN ||
    activeRoleKey === ROLE_KEYS.SUPER_ADMIN;

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) return;
      let props: Property[] = [];
      if (isStaffOrOwner) {
        props = (await propertyApi.listProperties(token, undefined, activeRoleKey || undefined)) || [];
      } else {
        const allocRes = await allocationApi.listAllocations(
          token,
          { status: 'active', limit: 1 },
          activeRoleKey || undefined
        );
        const activeAlloc = allocRes.allocations?.[0];
        if (activeAlloc?.propertyId) {
          props = [
            {
              id: activeAlloc.propertyId,
              name: activeAlloc.property?.name || 'My Active Hostel',
            } as Property,
          ];
        }
      }
      setProperties(props);
      const activePropId = selectedPropertyId || props?.[0]?.id || '';
      if (!selectedPropertyId && activePropId) {
        setSelectedPropertyId(activePropId);
      }

      if (activePropId) {
        if (activeTab === 'housekeeping' && isStaffOrOwner) {
          const hkRes = await servicesApi.listHousekeepingTasks({ propertyId: activePropId }, token, activeRoleKey);
          setHousekeepingTasks(hkRes.tasks || []);
        } else if (activeTab === 'food') {
          const fc = await servicesApi.getFoodConfig(activePropId, token, activeRoleKey);
          setFoodConfig(fc);
          setFoodServiceEnabled(fc.isFoodServiceEnabled);
          setFoodServiceType(fc.serviceType);
          setFoodNotes(fc.notes || '');
        } else {
          const lRes = await servicesApi.listLaundryRequests({ propertyId: activePropId }, token, activeRoleKey);
          setLaundryRequests(lRes.requests || []);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load property service operations.');
    } finally {
      setIsLoading(false);
    }
  }, [getToken, activeRoleKey, selectedPropertyId, activeTab, isStaffOrOwner]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Housekeeping Submit
  const handleCreateHousekeeping = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPropertyId || !hkTitle) return;
    try {
      const token = await getToken();
      await servicesApi.createHousekeepingTask(
        {
          propertyId: selectedPropertyId,
          title: hkTitle,
          locationType: hkLocationType,
          priority: hkPriority,
          scheduledDate: new Date(hkScheduledDate).toISOString(),
        },
        token,
        activeRoleKey
      );
      setSuccessMessage('Housekeeping task scheduled.');
      setShowCreateTaskModal(false);
      setHkTitle('');
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to schedule task.');
    }
  };

  const handleUpdateTaskStatus = async (taskId: string, status: string) => {
    try {
      const token = await getToken();
      await servicesApi.updateHousekeepingTask(taskId, { status }, token, activeRoleKey);
      setSuccessMessage('Housekeeping task status updated.');
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update task.');
    }
  };

  // Food Config Save
  const handleSaveFoodConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPropertyId) return;
    try {
      const token = await getToken();
      await servicesApi.updateFoodConfig(
        selectedPropertyId,
        {
          isFoodServiceEnabled: foodServiceEnabled,
          serviceType: foodServiceType,
          notes: foodNotes,
        },
        token,
        activeRoleKey
      );
      setSuccessMessage('Food service configuration saved.');
      setIsEditingFood(false);
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update food service config.');
    }
  };

  // Laundry Request Submit
  const handleCreateLaundry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPropertyId) return;
    try {
      const token = await getToken();
      await servicesApi.createLaundryRequest(
        {
          propertyId: selectedPropertyId,
          totalClothCount: Number(laundryClothCount),
          serviceType: laundryServiceType,
          specialInstructions: laundryInstructions || undefined,
        },
        token,
        activeRoleKey
      );
      setSuccessMessage('Laundry request logged successfully.');
      setShowCreateLaundryModal(false);
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create laundry request.');
    }
  };

  const handleUpdateLaundryStatus = async (reqId: string, status: string) => {
    try {
      const token = await getToken();
      await servicesApi.updateLaundryStatus(reqId, { status }, token, activeRoleKey);
      setSuccessMessage('Laundry status updated.');
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Property Manager Operational Header */}
      <PropertyManagerPageHeader
        title="Housekeeping, Food & Laundry"
        subtitle="Manage routine property cleaning checklists, mess meal plans, and resident laundry requests."
        breadcrumbs={[
          { label: 'Workspace', href: '/workspace' },
          { label: 'Operations', href: '/workspace/operations' },
          { label: 'Services' },
        ]}
        actions={
          <div className="flex items-center gap-2">
            {activeTab === 'housekeeping' && isStaffOrOwner && (
              <button
                type="button"
                onClick={() => setShowCreateTaskModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors shadow-2xs"
              >
                + Schedule Cleaning
              </button>
            )}
            {activeTab === 'laundry' && (
              <button
                type="button"
                onClick={() => setShowCreateLaundryModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors shadow-2xs"
              >
                + Laundry Request
              </button>
            )}
          </div>
        }
      />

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

      {/* Property Selector Bar */}
      <Card className="p-4 bg-white border border-[#E2E8F0] rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
        <div className="flex items-center gap-3 text-xs">
          <label className="font-semibold text-[#64748B]">Select Property:</label>
          <select
            value={selectedPropertyId}
            onChange={(e) => setSelectedPropertyId(e.target.value)}
            className="bg-slate-50 border border-[#E2E8F0] rounded-lg px-3 py-1.5 text-xs text-slate-800 font-medium"
          >
            {properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.city})
              </option>
            ))}
          </select>
        </div>
      </Card>

      {/* Tabs */}
      <div className="flex border-b border-[#E2E8F0] gap-6 text-xs font-semibold">
        <button
          onClick={() => setActiveTab('housekeeping')}
          className={`pb-3 transition-colors ${
            activeTab === 'housekeeping' ? 'text-[#2563EB] border-b-2 border-[#2563EB]' : 'text-[#64748B]'
          }`}
        >
          Housekeeping & Cleaning
        </button>
        <button
          onClick={() => setActiveTab('food')}
          className={`pb-3 transition-colors ${
            activeTab === 'food' ? 'text-[#2563EB] border-b-2 border-[#2563EB]' : 'text-[#64748B]'
          }`}
        >
          Food & Mess Services
        </button>
        <button
          onClick={() => setActiveTab('laundry')}
          className={`pb-3 transition-colors ${
            activeTab === 'laundry' ? 'text-[#2563EB] border-b-2 border-[#2563EB]' : 'text-[#64748B]'
          }`}
        >
          Laundry Services
        </button>
      </div>

      {/* Tab 1: Housekeeping */}
      {activeTab === 'housekeeping' && (
        <Card className="p-6 bg-white border border-[#E2E8F0] rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-[#2563EB]">Cleaning Tasks</h2>
            <span className="text-xs text-[#64748B]">{housekeepingTasks.length} tasks scheduled</span>
          </div>

          {isLoading ? (
            <div className="py-8 text-center text-xs text-[#64748B]">Loading tasks...</div>
          ) : housekeepingTasks.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#64748B]">No housekeeping tasks scheduled for this property.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-[#E2E8F0] text-[#64748B]">
                  <tr>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Task & Location</th>
                    <th className="py-2.5 px-3">Priority</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {housekeepingTasks.map((t) => (
                    <tr key={t._id} className="hover:bg-slate-50/50">
                      <td className="py-3 px-3">{formatDate(t.scheduledDate)}</td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{t.title}</div>
                        <div className="text-[10px] text-slate-500 uppercase">{t.locationType}</div>
                      </td>
                      <td className="py-3 px-3">
                        <span className="capitalize font-medium">{t.priority}</span>
                      </td>
                      <td className="py-3 px-3">
                        <Badge variant={t.status === 'completed' ? 'success' : 'neutral'} size="sm">
                          {t.status}
                        </Badge>
                      </td>
                      <td className="py-3 px-3 text-right space-x-1">
                        {isStaffOrOwner && t.status !== 'completed' && (
                          <Button size="sm" variant="outline" onClick={() => handleUpdateTaskStatus(t._id, 'completed')}>
                            Mark Done
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Tab 2: Food & Mess Config */}
      {activeTab === 'food' && (
        <Card className="p-6 bg-white border border-[#E2E8F0] rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="flex items-center justify-between mb-4 border-b pb-3">
            <div>
              <h2 className="text-base font-bold text-[#2563EB]">Food & Meal Operations</h2>
              <p className="text-xs text-[#64748B]">Property dining schedules, diet offerings, and mess configuration.</p>
            </div>
            {isStaffOrOwner && !isEditingFood && (
              <Button size="sm" onClick={() => setIsEditingFood(true)}>
                Edit Configuration
              </Button>
            )}
          </div>

          {isEditingFood ? (
            <form onSubmit={handleSaveFoodConfig} className="space-y-4 text-xs max-w-xl">
              <div>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={foodServiceEnabled}
                    onChange={(e) => setFoodServiceEnabled(e.target.checked)}
                  />
                  <span className="font-semibold text-slate-800">Enable Food & Dining Service</span>
                </label>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Service Type</label>
                <select
                  value={foodServiceType}
                  onChange={(e) => setFoodServiceType(e.target.value as 'in_house_mess' | 'catering_partner' | 'none')}
                  className="w-full border border-slate-300 rounded-lg p-2"
                >
                  <option value="none">No Food Service</option>
                  <option value="in_house_mess">In-House Hostel Mess</option>
                  <option value="catering_partner">Third-Party Catering Partner</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Operational Notes / Timings</label>
                <textarea
                  rows={3}
                  value={foodNotes}
                  onChange={(e) => setFoodNotes(e.target.value)}
                  placeholder="e.g. Breakfast 7:30-9:30 AM, Dinner 8:00-10:00 PM..."
                  className="w-full border border-slate-300 rounded-lg p-2"
                />
              </div>

              <div className="flex gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setIsEditingFood(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm">
                  Save Changes
                </Button>
              </div>
            </form>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="flex items-center gap-3">
                <span className="font-semibold text-[#64748B]">Service Status:</span>
                <Badge variant={foodConfig?.isFoodServiceEnabled ? 'success' : 'neutral'} size="sm">
                  {foodConfig?.isFoodServiceEnabled ? 'Active' : 'Disabled'}
                </Badge>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-semibold text-[#64748B]">Model:</span>
                <span className="text-slate-900 font-medium capitalize">
                  {foodConfig?.serviceType?.replace('_', ' ') || 'None'}
                </span>
              </div>
              {foodConfig?.notes && (
                <div className="p-3 bg-slate-50 rounded-lg border text-slate-700">
                  <div className="font-semibold text-slate-900 mb-1">Mess Notes & Schedule:</div>
                  <div className="whitespace-pre-line">{foodConfig.notes}</div>
                </div>
              )}
            </div>
          )}
        </Card>
      )}

      {/* Tab 3: Laundry Services */}
      {activeTab === 'laundry' && (
        <Card className="p-6 bg-white border border-[#E2E8F0] rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-[#2563EB]">Laundry Requests</h2>
            <span className="text-xs text-[#64748B]">{laundryRequests.length} requests</span>
          </div>

          {isLoading ? (
            <div className="py-8 text-center text-xs text-[#64748B]">Loading laundry requests...</div>
          ) : laundryRequests.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#64748B]">No laundry requests logged.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-[#E2E8F0] text-[#64748B]">
                  <tr>
                    <th className="py-2.5 px-3">Received At</th>
                    <th className="py-2.5 px-3">Type & Clothes</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {laundryRequests.map((lr) => (
                    <tr key={lr._id} className="hover:bg-slate-50/50">
                      <td className="py-3 px-3">{formatDate(lr.receivedAt)}</td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900 capitalize">{lr.serviceType.replace(/_/g, ' ')}</div>
                        <div className="text-[10px] text-slate-500">{lr.totalClothCount} items</div>
                      </td>
                      <td className="py-3 px-3">
                        <Badge variant={lr.status === 'delivered' ? 'success' : 'warning'} size="sm">
                          {lr.status}
                        </Badge>
                      </td>
                      <td className="py-3 px-3 text-right space-x-1">
                        {isStaffOrOwner && lr.status === 'received' && (
                          <Button size="sm" variant="outline" onClick={() => handleUpdateLaundryStatus(lr._id, 'processing')}>
                            Process
                          </Button>
                        )}
                        {isStaffOrOwner && lr.status === 'processing' && (
                          <Button size="sm" variant="outline" onClick={() => handleUpdateLaundryStatus(lr._id, 'ready')}>
                            Ready
                          </Button>
                        )}
                        {isStaffOrOwner && lr.status === 'ready' && (
                          <Button size="sm" variant="primary" onClick={() => handleUpdateLaundryStatus(lr._id, 'delivered')}>
                            Deliver
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Create Housekeeping Modal */}
      {showCreateTaskModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <Card className="w-full max-w-md bg-white rounded-2xl p-6 border shadow-xl">
            <h3 className="text-base font-bold text-[#2563EB] mb-3">Schedule Housekeeping Task</h3>
            <form onSubmit={handleCreateHousekeeping} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Title *</label>
                <input
                  type="text"
                  placeholder="e.g. Daily Room Cleaning / Washroom Disinfection"
                  value={hkTitle}
                  onChange={(e) => setHkTitle(e.target.value)}
                  className="w-full border rounded-lg p-2"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Location</label>
                  <select
                    value={hkLocationType}
                    onChange={(e) => setHkLocationType(e.target.value as 'room' | 'floor' | 'common_area' | 'washroom' | 'dining')}
                    className="w-full border rounded-lg p-2"
                  >
                    <option value="room">Room</option>
                    <option value="floor">Floor Corridor</option>
                    <option value="washroom">Common Washroom</option>
                    <option value="dining">Dining Hall</option>
                    <option value="common_area">Common Area</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Priority</label>
                  <select
                    value={hkPriority}
                    onChange={(e) => setHkPriority(e.target.value as 'low' | 'medium' | 'high' | 'urgent')}
                    className="w-full border rounded-lg p-2"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Scheduled Date</label>
                <input
                  type="date"
                  value={hkScheduledDate}
                  onChange={(e) => setHkScheduledDate(e.target.value)}
                  className="w-full border rounded-lg p-2"
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t">
                <Button type="button" variant="outline" size="sm" onClick={() => setShowCreateTaskModal(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm">
                  Schedule
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Create Laundry Modal */}
      {showCreateLaundryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <Card className="w-full max-w-md bg-white rounded-2xl p-6 border shadow-xl">
            <h3 className="text-base font-bold text-[#2563EB] mb-3">New Laundry Request</h3>
            <form onSubmit={handleCreateLaundry} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Number of Clothes *</label>
                <input
                  type="number"
                  min="1"
                  max="50"
                  value={laundryClothCount}
                  onChange={(e) => setLaundryClothCount(Number(e.target.value))}
                  className="w-full border rounded-lg p-2"
                  required
                />
              </div>
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Service Type</label>
                <select
                  value={laundryServiceType}
                  onChange={(e) => setLaundryServiceType(e.target.value as 'regular_wash' | 'wash_and_iron' | 'dry_cleaning')}
                  className="w-full border rounded-lg p-2"
                >
                  <option value="regular_wash">Regular Wash & Fold</option>
                  <option value="wash_and_iron">Wash & Iron</option>
                  <option value="dry_cleaning">Dry Cleaning</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Special Instructions</label>
                <textarea
                  rows={2}
                  placeholder="e.g. Gentle cycle on woolens..."
                  value={laundryInstructions}
                  onChange={(e) => setLaundryInstructions(e.target.value)}
                  className="w-full border rounded-lg p-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t">
                <Button type="button" variant="outline" size="sm" onClick={() => setShowCreateLaundryModal(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm">
                  Submit Request
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}

export default function ServicesPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-[#64748B]">Loading Services...</div>}>
      <ServicesContent />
    </Suspense>
  );
}
