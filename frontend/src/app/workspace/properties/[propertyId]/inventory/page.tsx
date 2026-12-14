'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useParams } from 'next/navigation';
import { useAuth } from '@clerk/nextjs';
import { useWorkspace } from '../../../../../hooks/useWorkspace';
import { usePermissions } from '../../../../../hooks/usePermissions';
import { inventoryApi } from '../../../../../lib/inventory-api';
import {
  canRoleEditPropertySetup,
  canRoleManagePropertyInventory,
  canRoleViewPropertyInventory,
  fetchPropertyAndBuildings,
  formatInventoryLoadError,
} from '../../../../../lib/inventory-loader';
import { formatMinorUnitsToInr, inrToMinorUnits } from '../../../../../lib/format';
import {
  Property,
  Building,
  Floor,
  Room,
  Bed,
  BedStatus,
} from '../../../../../types/property';
import { Card } from '../../../../../design-system/Card';
import { Badge } from '../../../../../design-system/Badge';
import { Button } from '../../../../../design-system/Button';

export default function InventoryBuilderPage() {
  const params = useParams();
  const propertyId = Array.isArray(params.propertyId)
    ? params.propertyId[0]
    : (params.propertyId as string);

  const { getToken } = useAuth();
  const { isLoading: isWorkspaceLoading } = useWorkspace();
  const { activeRole } = usePermissions();

  const canViewInventory = canRoleViewPropertyInventory(activeRole);
  const canManageInventory = canRoleManagePropertyInventory(activeRole);
  const canEditSetup = canRoleEditPropertySetup(activeRole);
  const effectiveRole = activeRole || undefined;

  const [property, setProperty] = useState<Property | null>(null);
  const [isLoadingProperty, setIsLoadingProperty] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Hierarchy Data
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(null);

  const [floors, setFloors] = useState<Floor[]>([]);
  const [selectedFloorId, setSelectedFloorId] = useState<string | null>(null);

  const [rooms, setRooms] = useState<Room[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);

  const [beds, setBeds] = useState<Bed[]>([]);
  const [isLoadingInventory, setIsLoadingInventory] = useState(false);

  // Modals / Creation Forms State
  const [showAddBuilding, setShowAddBuilding] = useState(false);
  const [newBuildingName, setNewBuildingName] = useState('');
  const [newBuildingCode, setNewBuildingCode] = useState('');

  const [showAddFloor, setShowAddFloor] = useState(false);
  const [newFloorName, setNewFloorName] = useState('');
  const [newFloorLevel, setNewFloorLevel] = useState<number>(0);

  const [showAddRoom, setShowAddRoom] = useState(false);
  const [newRoomNumber, setNewRoomNumber] = useState('');
  const [newRoomCapacity, setNewRoomCapacity] = useState<number>(2);
  const [newRoomSharing, setNewRoomSharing] = useState('Double Sharing');

  const [showAddBed, setShowAddBed] = useState(false);
  const [newBedCode, setNewBedCode] = useState('');
  const [newBedStatus, setNewBedStatus] = useState<BedStatus>('available');
  const [newBedRent, setNewBedRent] = useState<string>('6000');
  const [newBedDeposit, setNewBedDeposit] = useState<string>('12000');

  // Edit Bed Modal State
  const [editingBed, setEditingBed] = useState<Bed | null>(null);
  const [editBedStatus, setEditBedStatus] = useState<BedStatus>('available');
  const [editBedRent, setEditBedRent] = useState<string>('');
  const [editBedDeposit, setEditBedDeposit] = useState<string>('');

  // 1 & 2. Load Property Details + Root Buildings Hierarchy
  const loadPropertyAndBuildings = useCallback(async () => {
    if (!propertyId) {
      setLoadError('Invalid or missing property ID.');
      setIsLoadingProperty(false);
      return;
    }

    setIsLoadingProperty(true);
    setLoadError(null);
    setError(null);

    try {
      const token = await getToken();
      if (!token) {
        throw new Error('Authentication session required (401). Please sign in again.');
      }
      if (!activeRole) {
        throw new Error('Active workspace role is not selected.');
      }

      const { property: loadedProp, buildings: bList } = await fetchPropertyAndBuildings({
        token,
        propertyId,
        activeRole,
      });

      setProperty(loadedProp);
      setBuildings(bList);
      if (bList.length > 0) {
        setSelectedBuildingId((prev) =>
          prev && bList.some((b) => b.id === prev) ? prev : bList[0].id
        );
      } else {
        setSelectedBuildingId(null);
      }
    } catch (err) {
      setProperty(null);
      setBuildings([]);
      setSelectedBuildingId(null);
      setLoadError(formatInventoryLoadError(err));
    } finally {
      setIsLoadingProperty(false);
    }
  }, [propertyId, getToken, activeRole]);

  const loadBuildings = useCallback(async () => {
    if (!propertyId || !canViewInventory) return;
    try {
      const token = await getToken();
      if (!token) return;
      const bList = await inventoryApi.listBuildings(token, propertyId, effectiveRole);
      setBuildings(bList);
      if (bList.length > 0) {
        setSelectedBuildingId((prev) =>
          prev && bList.some((b) => b.id === prev) ? prev : bList[0].id
        );
      } else {
        setSelectedBuildingId(null);
      }
    } catch (err) {
      setError(formatInventoryLoadError(err));
    }
  }, [propertyId, getToken, canViewInventory, effectiveRole]);

  useEffect(() => {
    if (isWorkspaceLoading) return;
    if (!propertyId) {
      setLoadError('Invalid or missing property ID.');
      setIsLoadingProperty(false);
      return;
    }
    if (!canViewInventory) {
      setIsLoadingProperty(false);
      return;
    }
    queueMicrotask(() => {
      void loadPropertyAndBuildings();
    });
  }, [isWorkspaceLoading, propertyId, canViewInventory, loadPropertyAndBuildings]);

  // 3. Load Floors when Building changes
  const loadFloors = useCallback(async () => {
    if (!propertyId || !selectedBuildingId || !canViewInventory) {
      setFloors([]);
      setSelectedFloorId(null);
      return;
    }
    try {
      const token = await getToken();
      if (!token) return;
      const fList = await inventoryApi.listFloors(
        token,
        propertyId,
        selectedBuildingId,
        effectiveRole
      );
      setFloors(fList);
      if (fList.length > 0) {
        setSelectedFloorId((prev) =>
          prev && fList.some((f) => f.id === prev) ? prev : fList[0].id
        );
      } else {
        setSelectedFloorId(null);
      }
    } catch (err) {
      setError(formatInventoryLoadError(err));
    }
  }, [propertyId, selectedBuildingId, getToken, canViewInventory, effectiveRole]);

  useEffect(() => {
    queueMicrotask(() => {
      void loadFloors();
    });
  }, [loadFloors]);

  // 4. Load Rooms when Floor changes
  const loadRooms = useCallback(async () => {
    if (!propertyId || !selectedFloorId || !canViewInventory) {
      setRooms([]);
      setSelectedRoomId(null);
      return;
    }
    try {
      const token = await getToken();
      if (!token) return;
      const rList = await inventoryApi.listRooms(
        token,
        propertyId,
        { floorId: selectedFloorId },
        effectiveRole
      );
      setRooms(rList);
      if (rList.length > 0) {
        setSelectedRoomId((prev) =>
          prev && rList.some((r) => r.id === prev) ? prev : rList[0].id
        );
      } else {
        setSelectedRoomId(null);
      }
    } catch (err) {
      setError(formatInventoryLoadError(err));
    }
  }, [propertyId, selectedFloorId, getToken, canViewInventory, effectiveRole]);

  useEffect(() => {
    queueMicrotask(() => {
      void loadRooms();
    });
  }, [loadRooms]);

  // 5. Load Beds when Room changes
  const loadBeds = useCallback(async () => {
    if (!propertyId || !selectedRoomId || !canViewInventory) {
      setBeds([]);
      return;
    }
    setIsLoadingInventory(true);
    try {
      const token = await getToken();
      if (!token) return;
      const bList = await inventoryApi.listBeds(
        token,
        propertyId,
        { roomId: selectedRoomId },
        effectiveRole
      );
      setBeds(bList);
    } catch (err) {
      setError(formatInventoryLoadError(err));
    } finally {
      setIsLoadingInventory(false);
    }
  }, [propertyId, selectedRoomId, getToken, canViewInventory, effectiveRole]);

  useEffect(() => {
    queueMicrotask(() => {
      void loadBeds();
    });
  }, [loadBeds]);

  // Actions: Add Building
  const handleCreateBuilding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBuildingName.trim()) return;
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      const res = await inventoryApi.createBuilding(
        token,
        propertyId,
        {
          name: newBuildingName.trim(),
          code: newBuildingCode.trim() || undefined,
        },
        effectiveRole
      );

      setSuccessMessage('Building added successfully.');
      setShowAddBuilding(false);
      setNewBuildingName('');
      setNewBuildingCode('');
      await loadBuildings();
      setSelectedBuildingId(res.building.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add building.');
    }
  };

  // Actions: Add Floor
  const handleCreateFloor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBuildingId || !newFloorName.trim()) return;
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      const res = await inventoryApi.createFloor(
        token,
        propertyId,
        {
          buildingId: selectedBuildingId,
          name: newFloorName.trim(),
          level: Number(newFloorLevel),
        },
        effectiveRole
      );

      setSuccessMessage('Floor added successfully.');
      setShowAddFloor(false);
      setNewFloorName('');
      setNewFloorLevel((prev) => prev + 1);
      await loadFloors();
      setSelectedFloorId(res.floor.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add floor.');
    }
  };

  // Actions: Add Room
  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBuildingId || !selectedFloorId || !newRoomNumber.trim()) return;
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      const res = await inventoryApi.createRoom(
        token,
        propertyId,
        {
          buildingId: selectedBuildingId,
          floorId: selectedFloorId,
          roomNumber: newRoomNumber.trim(),
          capacity: Number(newRoomCapacity),
          sharingType: newRoomSharing.trim() || undefined,
        },
        effectiveRole
      );

      setSuccessMessage('Room added successfully.');
      setShowAddRoom(false);
      setNewRoomNumber('');
      await loadRooms();
      setSelectedRoomId(res.room.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add room.');
    }
  };

  // Actions: Add Bed
  const handleCreateBed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRoomId || !newBedCode.trim()) return;
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      await inventoryApi.createBed(
        token,
        propertyId,
        {
          roomId: selectedRoomId,
          bedCode: newBedCode.trim(),
          status: newBedStatus,
          rentAmountMinor: inrToMinorUnits(newBedRent),
          depositAmountMinor: inrToMinorUnits(newBedDeposit),
        },
        effectiveRole
      );

      setSuccessMessage('Bed added to room inventory.');
      setShowAddBed(false);
      setNewBedCode('');
      await loadBeds();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add bed.');
    }
  };

  // Actions: Update Bed
  const handleUpdateBed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBed) return;
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      await inventoryApi.updateBed(
        token,
        propertyId,
        editingBed.id,
        {
          status: editBedStatus,
          rentAmountMinor: inrToMinorUnits(editBedRent),
          depositAmountMinor: inrToMinorUnits(editBedDeposit),
        },
        effectiveRole
      );

      setSuccessMessage('Bed status and pricing updated.');
      setEditingBed(null);
      await loadBeds();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update bed.');
    }
  };

  // Actions: Delete Bed
  const handleDeleteBed = async (bedId: string) => {
    if (!confirm('Are you sure you want to delete this bed?')) return;
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');
      await inventoryApi.deleteBed(token, propertyId, bedId, effectiveRole);
      setSuccessMessage('Bed removed from room inventory.');
      await loadBeds();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete bed.');
    }
  };

  const getBedStatusBadge = (status: BedStatus) => {
    switch (status) {
      case 'available':
        return <Badge variant="forest">Available</Badge>;
      case 'held':
        return <Badge variant="lime">Held</Badge>;
      case 'reserved':
        return (
          <span className="text-[10px] px-2 py-0.5 rounded-full uppercase tracking-wider font-semibold bg-amber-100 text-amber-800">
            Reserved
          </span>
        );
      case 'booked':
        return (
          <span className="text-[10px] px-2 py-0.5 rounded-full uppercase tracking-wider font-semibold bg-purple-100 text-purple-800">
            Booked
          </span>
        );
      case 'occupied':
        return (
          <span className="text-[10px] px-2 py-0.5 rounded-full uppercase tracking-wider font-semibold bg-blue-100 text-blue-800">
            Occupied
          </span>
        );
      case 'notice_period':
        return (
          <span className="text-[10px] px-2 py-0.5 rounded-full uppercase tracking-wider font-semibold bg-orange-100 text-orange-800">
            Notice Period
          </span>
        );
      case 'maintenance':
        return (
          <span className="text-[10px] px-2 py-0.5 rounded-full uppercase tracking-wider font-semibold bg-amber-100 text-amber-800">
            Maintenance
          </span>
        );
      case 'blocked':
        return (
          <span className="text-[10px] px-2 py-0.5 rounded-full uppercase tracking-wider font-semibold bg-rose-100 text-rose-800">
            Blocked
          </span>
        );
      default:
        return <Badge variant="neutral">{status}</Badge>;
    }
  };

  return (
    <>
      <div className="space-y-8 max-w-6xl">
        {/* Header Section */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 mb-2">
              <Badge variant="lime" dot>
                Inventory Builder
              </Badge>
              {!canManageInventory && canViewInventory && (
                <Badge variant="neutral">Read-Only Oversight</Badge>
              )}
              <span className="text-xs text-[#64748B] font-mono">
                Hierarchy: Building → Floor → Room → Bed
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#102A43] tracking-tight">
              {property?.name || 'Property'} — Inventory
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[#172B4D]">
              {canManageInventory
                ? 'Configure buildings, floors, rooms, bed codes, and rent pricing for this property.'
                : 'Inspect buildings, floors, rooms, bed availability, and pricing for this property.'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {canEditSetup && propertyId && (
              <Button
                href={`/workspace/properties/${propertyId}/edit`}
                variant="secondary"
                size="sm"
              >
                Property Setup
              </Button>
            )}
            <Button href="/workspace/properties" variant="secondary" size="sm">
              ← Property List
            </Button>
          </div>
        </div>

        {/* Feedback Banners */}
        {error && (
          <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-rose-800 text-sm flex items-start justify-between">
            <div>
              <strong className="font-bold">Error: </strong>
              <span>{error}</span>
            </div>
            <button onClick={() => setError(null)} className="text-rose-500 hover:text-rose-700 font-bold ml-3">
              ✕
            </button>
          </div>
        )}

        {successMessage && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-800 text-sm flex items-start justify-between">
            <div>
              <strong className="font-bold">Success: </strong>
              <span>{successMessage}</span>
            </div>
            <button onClick={() => setSuccessMessage(null)} className="text-emerald-500 hover:text-emerald-700 font-bold ml-3">
              ✕
            </button>
          </div>
        )}

        {isLoadingProperty ? (
          <div className="p-12 text-center text-xs text-[#64748B]">
            Loading property and inventory hierarchy...
          </div>
        ) : !canViewInventory ? (
          <Card variant="base" padding="lg" rounded="card" className="border-rose-200 bg-rose-50/40 text-center space-y-3">
            <h2 className="text-base font-bold text-rose-900">Access Restricted</h2>
            <p className="text-xs text-rose-700 max-w-md mx-auto">
              You do not have permission to view property inventory under your current active role.
            </p>
            <div>
              <Button href="/workspace/properties" variant="secondary" size="sm">
                ← Back to Properties
              </Button>
            </div>
          </Card>
        ) : loadError || !property ? (
          <Card variant="base" padding="lg" rounded="card" className="border-rose-200 bg-rose-50/40 space-y-4">
            <div className="space-y-1">
              <h2 className="text-base font-bold text-rose-900">Unable to Load Property Inventory</h2>
              <p className="text-xs text-rose-800">
                {loadError || 'Property details could not be retrieved.'}
              </p>
              {propertyId && (
                <p className="text-[11px] font-mono text-rose-700/80">Property ID: {propertyId}</p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => void loadPropertyAndBuildings()}
              >
                Retry
              </Button>
              <Button href="/workspace/properties" variant="secondary" size="sm">
                ← Property List
              </Button>
            </div>
          </Card>
        ) : (
          <div className="space-y-6">
            {/* Property Summary Strip */}
            <div className="p-4 bg-[#F8FAFC] rounded-2xl border border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <span className="font-bold text-[#102A43] text-sm">{property.name}</span>
                <span className="text-[#64748B] ml-2">
                  {property.locality ? `${property.locality}, ` : ''}
                  {property.city}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={property.verificationStatus === 'verified' ? 'lime' : 'neutral'}>
                  {property.verificationStatus}
                </Badge>
                <Badge variant={property.status === 'active' ? 'forest' : 'neutral'}>
                  {property.status}
                </Badge>
              </div>
            </div>

            {/* TIER 1: BUILDINGS */}
            <Card variant="base" padding="md" rounded="card" className="space-y-4">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-[#2563EB] text-white flex items-center justify-center font-bold text-xs">
                    1
                  </span>
                  <h2 className="text-sm font-bold text-[#102A43]">
                    Buildings / Blocks ({buildings.length})
                  </h2>
                </div>
                {canManageInventory && (
                  <button
                    type="button"
                    onClick={() => setShowAddBuilding(true)}
                    className="text-xs font-semibold px-3 py-1.5 rounded-full bg-[#EFF6FF] text-[#2563EB] hover:bg-[#2563EB] hover:text-white transition-colors"
                  >
                    + Add Building
                  </button>
                )}
              </div>

              {showAddBuilding && (
                <form
                  onSubmit={handleCreateBuilding}
                  className="p-3.5 bg-[#F8FAFC] rounded-2xl border border-[#2563EB]/20 flex flex-wrap items-center gap-3"
                >
                  <input
                    type="text"
                    required
                    placeholder="Building name (e.g. Block A, Main Wing)"
                    value={newBuildingName}
                    onChange={(e) => setNewBuildingName(e.target.value)}
                    className="text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] flex-1 min-w-[200px]"
                  />
                  <input
                    type="text"
                    placeholder="Code (optional, e.g. BLK-A)"
                    value={newBuildingCode}
                    onChange={(e) => setNewBuildingCode(e.target.value)}
                    className="text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] w-36"
                  />
                  <button
                    type="submit"
                    className="text-xs font-semibold px-4 py-2 rounded-xl bg-[#2563EB] text-white hover:bg-[#1D4ED8]"
                  >
                    Save Building
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddBuilding(false)}
                    className="text-xs text-[#64748B] px-2 py-2"
                  >
                    Cancel
                  </button>
                </form>
              )}

              {buildings.length === 0 ? (
                <div className="p-6 text-center space-y-3 bg-[#F8FAFC] rounded-2xl border border-dashed border-[#CBD5E1]">
                  <p className="text-sm font-semibold text-[#102A43]">
                    No inventory has been configured for this property yet.
                  </p>
                  <p className="text-xs text-[#64748B] max-w-md mx-auto">
                    {canManageInventory
                      ? 'Click "+ Add Building" to create your first building, or review Property Setup details.'
                      : 'This property has no buildings, floors, rooms, or beds configured yet.'}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    {canEditSetup && (
                      <Button
                        href={`/workspace/properties/${propertyId}/edit`}
                        variant="secondary"
                        size="sm"
                      >
                        Go to Property Setup
                      </Button>
                    )}
                    {canManageInventory && (
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => setShowAddBuilding(true)}
                      >
                        + Add First Building
                      </Button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {buildings.map((b) => {
                    const isSelected = b.id === selectedBuildingId;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setSelectedBuildingId(b.id)}
                        className={`text-xs px-4 py-2 rounded-xl border transition-all flex items-center gap-2 ${
                          isSelected
                            ? 'bg-[#2563EB] text-white border-[#2563EB] font-bold shadow-xs'
                            : 'bg-white text-[#172B4D] border-[#E2E8F0] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <span>🏢 {b.name}</span>
                        {b.code && (
                          <span className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${isSelected ? 'bg-white/20' : 'bg-gray-100'}`}>
                            {b.code}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </Card>

            {/* TIER 2: FLOORS */}
            {selectedBuildingId && (
              <Card variant="base" padding="md" rounded="card" className="space-y-4">
                <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-[#2563EB] text-white flex items-center justify-center font-bold text-xs">
                      2
                    </span>
                    <h2 className="text-sm font-bold text-[#102A43]">
                      Floors ({floors.length})
                    </h2>
                  </div>
                  {canManageInventory && (
                    <button
                      type="button"
                      onClick={() => setShowAddFloor(true)}
                      className="text-xs font-semibold px-3 py-1.5 rounded-full bg-[#EFF6FF] text-[#2563EB] hover:bg-[#2563EB] hover:text-white transition-colors"
                    >
                      + Add Floor
                    </button>
                  )}
                </div>

                {showAddFloor && (
                  <form
                    onSubmit={handleCreateFloor}
                    className="p-3.5 bg-[#F8FAFC] rounded-2xl border border-[#2563EB]/20 flex flex-wrap items-center gap-3"
                  >
                    <input
                      type="text"
                      required
                      placeholder="Floor name (e.g. 1st Floor, Ground Floor)"
                      value={newFloorName}
                      onChange={(e) => setNewFloorName(e.target.value)}
                      className="text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] flex-1 min-w-[200px]"
                    />
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-[#64748B]">Level:</span>
                      <input
                        type="number"
                        required
                        value={newFloorLevel}
                        onChange={(e) => setNewFloorLevel(parseInt(e.target.value, 10) || 0)}
                        className="text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] w-20"
                      />
                    </div>
                    <button
                      type="submit"
                      className="text-xs font-semibold px-4 py-2 rounded-xl bg-[#2563EB] text-white hover:bg-[#1D4ED8]"
                    >
                      Save Floor
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAddFloor(false)}
                      className="text-xs text-[#64748B] px-2 py-2"
                    >
                      Cancel
                    </button>
                  </form>
                )}

                {floors.length === 0 ? (
                  <div className="p-4 text-center text-xs text-[#64748B]">
                    No floors added to this building yet. Click &quot;+ Add Floor&quot; to continue.
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {floors.map((f) => {
                      const isSelected = f.id === selectedFloorId;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setSelectedFloorId(f.id)}
                          className={`text-xs px-3.5 py-1.5 rounded-lg border transition-all ${
                            isSelected
                              ? 'bg-[#2563EB] text-white border-[#2563EB] font-bold'
                              : 'bg-white text-[#172B4D] border-[#E2E8F0] hover:bg-[#F8FAFC]'
                          }`}
                        >
                          {f.name} (Lvl {f.level})
                        </button>
                      );
                    })}
                  </div>
                )}
              </Card>
            )}

            {/* TIER 3 & 4: ROOMS & BEDS */}
            {selectedFloorId && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Rooms Column */}
                <Card variant="base" padding="md" rounded="card" className="space-y-4">
                  <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-[#2563EB] text-white flex items-center justify-center font-bold text-xs">
                        3
                      </span>
                      <h2 className="text-sm font-bold text-[#102A43]">
                        Rooms ({rooms.length})
                      </h2>
                    </div>
                    {canManageInventory && (
                      <button
                        type="button"
                        onClick={() => setShowAddRoom(true)}
                        className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#EFF6FF] text-[#2563EB] hover:bg-[#2563EB] hover:text-white transition-colors"
                      >
                        + Room
                      </button>
                    )}
                  </div>

                  {showAddRoom && (
                    <form
                      onSubmit={handleCreateRoom}
                      className="p-3 bg-[#F8FAFC] rounded-xl border border-[#2563EB]/20 space-y-2.5"
                    >
                      <div>
                        <label className="block text-[11px] font-semibold text-[#102A43] mb-1">
                          Room Number <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. 101, 204-B"
                          value={newRoomNumber}
                          onChange={(e) => setNewRoomNumber(e.target.value)}
                          className="w-full text-xs px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-[#102A43]"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-[#102A43] mb-1">
                            Capacity
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={50}
                            value={newRoomCapacity}
                            onChange={(e) => setNewRoomCapacity(parseInt(e.target.value, 10) || 1)}
                            className="w-full text-xs px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-[#102A43]"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-[#102A43] mb-1">
                            Sharing Type
                          </label>
                          <select
                            value={newRoomSharing}
                            onChange={(e) => {
                              const sharing = e.target.value;
                              setNewRoomSharing(sharing);
                              const capacityMap: Record<string, number> = {
                                'Single Room': 1,
                                'Double Sharing': 2,
                                'Triple Sharing': 3,
                                'Four Sharing': 4,
                              };
                              if (capacityMap[sharing]) {
                                setNewRoomCapacity(capacityMap[sharing]);
                              }
                            }}
                            className="w-full text-xs px-2 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-[#102A43]"
                          >
                            <option value="Single Room">Single</option>
                            <option value="Double Sharing">Double (2)</option>
                            <option value="Triple Sharing">Triple (3)</option>
                            <option value="Four Sharing">Four (4)</option>
                          </select>
                        </div>
                      </div>

                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setShowAddRoom(false)}
                          className="text-xs text-[#64748B] px-2 py-1"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="text-xs font-semibold px-3 py-1 rounded-lg bg-[#2563EB] text-white"
                        >
                          Save
                        </button>
                      </div>
                    </form>
                  )}

                  {rooms.length === 0 ? (
                    <div className="p-4 text-center text-xs text-[#64748B]">
                      No rooms added on this floor yet.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                      {rooms.map((r) => {
                        const isSelected = r.id === selectedRoomId;
                        return (
                          <div
                            key={r.id}
                            onClick={() => setSelectedRoomId(r.id)}
                            className={`p-3 rounded-xl border cursor-pointer transition-all flex items-center justify-between ${
                              isSelected
                                ? 'bg-white border-[#2563EB] shadow-xs ring-1 ring-[#2563EB]'
                                : 'bg-[#F8FAFC] border-[#E2E8F0] hover:bg-white'
                            }`}
                          >
                            <div>
                              <span className="font-bold text-xs text-[#102A43] block">
                                Room {r.roomNumber}
                              </span>
                              <span className="text-[10px] text-[#64748B]">
                                {r.sharingType || `${r.capacity} Bed Capacity`}
                              </span>
                            </div>
                            <span className="text-[11px] font-mono font-bold text-[#2563EB]">
                              {r.capacity} beds
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Card>

                {/* Beds Column */}
                <Card variant="base" padding="md" rounded="card" className="lg:col-span-2 space-y-4">
                  <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-[#2563EB] text-white flex items-center justify-center font-bold text-xs">
                        4
                      </span>
                      <h2 className="text-sm font-bold text-[#102A43]">
                        Beds Inventory in Selected Room ({beds.length}
                        {(() => {
                          const selectedRoom = rooms.find((r) => r.id === selectedRoomId);
                          return selectedRoom ? ` / ${selectedRoom.capacity}` : '';
                        })()})
                      </h2>
                    </div>

                    {selectedRoomId && canManageInventory && (() => {
                      const selectedRoom = rooms.find((r) => r.id === selectedRoomId);
                      const isBedLimitReached = Boolean(selectedRoom && beds.length >= selectedRoom.capacity);
                      return (
                        <button
                          type="button"
                          disabled={isBedLimitReached}
                          onClick={() => setShowAddBed(true)}
                          title={isBedLimitReached ? `Room capacity limit (${selectedRoom?.capacity} beds) reached` : undefined}
                          className={`text-xs font-semibold px-3.5 py-2 rounded-full shadow-sm transition-colors ${
                            isBedLimitReached
                              ? 'bg-[#E2E8F0] text-[#64748B] cursor-not-allowed'
                              : 'bg-[#2563EB] text-white hover:bg-[#1D4ED8] cursor-pointer'
                          }`}
                        >
                          {isBedLimitReached ? 'Bed Limit Reached' : '+ Add Bed'}
                        </button>
                      );
                    })()}
                  </div>

                  {/* Add Bed Inline Form */}
                  {showAddBed && (
                    <form
                      onSubmit={handleCreateBed}
                      className="p-4 bg-[#F8FAFC] rounded-2xl border border-[#2563EB]/20 space-y-3"
                    >
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#2563EB]">
                        Add Bed to Room
                      </h3>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-[#102A43] mb-1">
                            Bed Code <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="e.g. 101-A, Bed-1"
                            value={newBedCode}
                            onChange={(e) => setNewBedCode(e.target.value)}
                            className="w-full text-xs px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-[#102A43]"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-[#102A43] mb-1">
                            Status
                          </label>
                          <select
                            value={newBedStatus}
                            onChange={(e) => setNewBedStatus(e.target.value as BedStatus)}
                            className="w-full text-xs px-2 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-[#102A43]"
                          >
                            <option value="available">Available</option>
                            <option value="held">Held</option>
                            <option value="reserved">Reserved</option>
                            <option value="booked">Booked</option>
                            <option value="occupied">Occupied</option>
                            <option value="notice_period">Notice Period</option>
                            <option value="maintenance">Maintenance</option>
                            <option value="blocked">Blocked</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-[#102A43] mb-1">
                            Monthly Rent (₹) <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="number"
                            required
                            min={0}
                            placeholder="6000"
                            value={newBedRent}
                            onChange={(e) => setNewBedRent(e.target.value)}
                            className="w-full text-xs px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-[#102A43]"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-[#102A43] mb-1">
                            Deposit (₹) <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="number"
                            required
                            min={0}
                            placeholder="12000"
                            value={newBedDeposit}
                            onChange={(e) => setNewBedDeposit(e.target.value)}
                            className="w-full text-xs px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-[#102A43]"
                          />
                        </div>
                      </div>

                      <div className="flex justify-end gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => setShowAddBed(false)}
                          className="text-xs text-[#64748B] px-3 py-1.5"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="text-xs font-semibold px-4 py-1.5 rounded-xl bg-[#2563EB] text-white hover:bg-[#1D4ED8]"
                        >
                          Save Bed
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Edit Bed Modal / Box */}
                  {editingBed && (
                    <form
                      onSubmit={handleUpdateBed}
                      className="p-4 bg-amber-50 rounded-2xl border border-amber-200 space-y-3"
                    >
                      <h3 className="text-xs font-bold uppercase tracking-wider text-amber-900">
                        Edit Bed: {editingBed.bedCode}
                      </h3>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-[#102A43] mb-1">
                            Status
                          </label>
                          <select
                            value={editBedStatus}
                            disabled={editingBed.status === 'occupied'}
                            onChange={(e) => setEditBedStatus(e.target.value as BedStatus)}
                            className="w-full text-xs px-2 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-[#102A43] disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                          >
                            <option value="available">Available</option>
                            <option value="held">Held</option>
                            <option value="reserved">Reserved</option>
                            <option value="booked" disabled={editingBed.status !== 'booked'}>
                              Booked
                            </option>
                            <option value="occupied" disabled>
                              Occupied (Managed via Allocation)
                            </option>
                            <option value="notice_period">Notice Period</option>
                            <option value="maintenance">Maintenance</option>
                            <option value="blocked">Blocked</option>
                          </select>
                          {editingBed.status === 'occupied' && (
                            <p className="text-[10px] text-amber-800 mt-1">
                              Occupied bed status is locked until allocation ends or transfers.
                            </p>
                          )}
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-[#102A43] mb-1">
                            Rent Amount (₹)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={editBedRent}
                            onChange={(e) => setEditBedRent(e.target.value)}
                            className="w-full text-xs px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-[#102A43]"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-[#102A43] mb-1">
                            Security Deposit (₹)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={editBedDeposit}
                            onChange={(e) => setEditBedDeposit(e.target.value)}
                            className="w-full text-xs px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-[#102A43]"
                          />
                        </div>
                      </div>

                      <div className="flex justify-end gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => setEditingBed(null)}
                          className="text-xs text-[#64748B] px-3 py-1.5"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="text-xs font-semibold px-4 py-1.5 rounded-xl bg-[#2563EB] text-white hover:bg-[#1D4ED8]"
                        >
                          Update Bed
                        </button>
                      </div>
                    </form>
                  )}

                  {!selectedRoomId ? (
                    <div className="p-8 text-center text-xs text-[#64748B]">
                      Select a room on the left to manage bed codes, statuses, and pricing.
                    </div>
                  ) : isLoadingInventory ? (
                    <div className="p-8 text-center text-xs text-[#64748B]">
                      Loading room beds...
                    </div>
                  ) : beds.length === 0 ? (
                    <div className="p-8 text-center bg-[#F8FAFC] rounded-2xl border border-dashed border-[#E2E8F0]">
                      <p className="text-xs text-[#64748B]">
                        No beds created in this room yet. Click &quot;+ Add Bed&quot; to assign bed codes and rental pricing.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      {beds.map((b) => (
                        <div
                          key={b.id}
                          className="p-3.5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] space-y-2 hover:bg-white transition-all"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-extrabold text-xs text-[#102A43]">
                              🛏️ {b.bedCode}
                            </span>
                            {getBedStatusBadge(b.status)}
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-[11px] pt-1 border-t border-[#E2E8F0]/60">
                            <div>
                              <span className="text-[#64748B] block">Rent</span>
                              <strong className="text-[#2563EB] font-mono">
                                {formatMinorUnitsToInr(b.rentAmountMinor)}
                              </strong>
                              <span className="text-[10px] text-[#64748B]">/mo</span>
                            </div>

                            <div>
                              <span className="text-[#64748B] block">Deposit</span>
                              <strong className="text-[#102A43] font-mono">
                                {formatMinorUnitsToInr(b.depositAmountMinor)}
                              </strong>
                            </div>
                          </div>

                          {canManageInventory && (
                            <div className="flex items-center justify-end gap-2 pt-1 border-t border-[#E2E8F0]/60">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingBed(b);
                                  setEditBedStatus(b.status);
                                  setEditBedRent(String(b.rentAmountMinor / 100));
                                  setEditBedDeposit(String(b.depositAmountMinor / 100));
                                }}
                                className="text-[11px] text-[#2563EB] hover:underline font-semibold"
                              >
                                Edit
                              </button>
                              <span className="text-gray-300">•</span>
                              <button
                                type="button"
                                disabled={b.status === 'occupied' || b.status === 'booked'}
                                title={
                                  b.status === 'occupied' || b.status === 'booked'
                                    ? 'Resolve active allocation or booking before deleting this bed'
                                    : 'Delete bed'
                                }
                                onClick={() => handleDeleteBed(b.id)}
                                className="text-[11px] text-rose-600 hover:text-rose-800 font-semibold disabled:text-slate-400 disabled:cursor-not-allowed"
                              >
                                Delete
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}
