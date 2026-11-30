import { Types } from 'mongoose';
import { PropertyModel } from '../../models/properties/Property';
import { BuildingModel } from '../../models/inventory/Building';
import { FloorModel } from '../../models/inventory/Floor';
import { RoomModel } from '../../models/inventory/Room';
import { BedModel } from '../../models/inventory/Bed';
import { UserRoleAssignmentModel } from '../../models/access-control/UserRoleAssignment';
import { RoleModel } from '../../models/access-control/Role';
import { ROLE_KEYS } from '../../../authorization/types';
import { getDeterministicObjectId } from '../helpers/ids';
import { SeededUsersResult } from './users.seed';

export interface SeededPropertiesResult {
  properties: any[];
  allBeds: any[];
  primaryProperty: any; // The one assigned to sihk350
}

export async function seedPropertiesAndInventory(
  cityMap: Map<string, any>,
  users: SeededUsersResult
): Promise<SeededPropertiesResult> {
  const pmWardenRole = await RoleModel.findOne({ key: ROLE_KEYS.PROPERTY_MANAGER_WARDEN });

  // Define 5 realistic properties in multiple cities
  const propertiesConfig = [
    {
      key: 'greenview_koramangala',
      name: 'Greenview Luxury Student Living',
      slug: 'greenview-luxury-student-living-koramangala',
      coverImageUrl: 'https://images.unsplash.com/photo-1555854877-bab0e564b8d5?auto=format&fit=crop&w=1200&q=80',
      address: '42, 80 Feet Road, 4th Block, Koramangala',
      locality: 'Koramangala',
      city: 'Bengaluru',
      state: 'Karnataka',
      coordinates: [77.6245, 12.9352] as [number, number],
      propertyType: 'co_living' as const,
      genderCategory: 'coed' as const,
      description: 'Premium student living in the heart of Koramangala with ultra high-speed WiFi, gym, mess, and study spaces.',
      rules: ['No loud music after 10 PM', 'Visitors allowed in common areas until 8 PM', 'Smoking strictly prohibited'],
      amenities: ['High-Speed Wi-Fi', 'Power Backup', 'Air Conditioning', 'Biometric Security', 'Daily Housekeeping', 'Gymnasium', 'Laundry'],
      owner: users.owners[0],
      status: 'active' as const,
      verificationStatus: 'verified' as const,
      buildings: [
        {
          name: 'Main Block A',
          code: 'BLK-A',
          floors: [
            {
              name: 'First Floor',
              level: 1,
              rooms: [
                { roomNumber: '101', sharingType: 'double' as const, capacity: 2, rent: 1400000, deposit: 2800000 },
                { roomNumber: '102', sharingType: 'single' as const, capacity: 1, rent: 2200000, deposit: 4400000 },
                { roomNumber: '103', sharingType: 'double' as const, capacity: 2, rent: 1400000, deposit: 2800000 },
              ],
            },
            {
              name: 'Second Floor',
              level: 2,
              rooms: [
                { roomNumber: '201', sharingType: 'triple' as const, capacity: 3, rent: 1100000, deposit: 2200000 },
                { roomNumber: '202', sharingType: 'double' as const, capacity: 2, rent: 1400000, deposit: 2800000 },
                { roomNumber: '203', sharingType: 'single' as const, capacity: 1, rent: 2200000, deposit: 4400000 },
              ],
            },
          ],
        },
        {
          name: 'Executive Wing B',
          code: 'BLK-B',
          floors: [
            {
              name: 'Ground Floor',
              level: 0,
              rooms: [
                { roomNumber: 'B-01', sharingType: 'single' as const, capacity: 1, rent: 2400000, deposit: 4800000 },
                { roomNumber: 'B-02', sharingType: 'double' as const, capacity: 2, rent: 1500000, deposit: 3000000 },
              ],
            },
          ],
        },
      ],
    },
    {
      key: 'st_mary_girls_residency',
      name: 'St. Mary Elite Girls Residency',
      slug: 'st-mary-elite-girls-residency-btm',
      coverImageUrl: 'https://images.unsplash.com/photo-1595526114035-0d45ed16cfbf?auto=format&fit=crop&w=1200&q=80',
      address: '88, Bannerghatta Main Road, BTM 2nd Stage',
      locality: 'BTM Layout',
      city: 'Bengaluru',
      state: 'Karnataka',
      coordinates: [77.6083, 12.9166] as [number, number],
      propertyType: 'hostel' as const,
      genderCategory: 'girls' as const,
      description: 'Exclusive 24x7 secured female student residence near major colleges and tech parks with CCTV monitoring and in-house warden.',
      rules: ['Entry closed by 9:30 PM', 'Male visitors strictly restricted to reception', 'ID card mandatory at entry'],
      amenities: ['CCTV Surveillance', 'Biometric Access', '3 Meals Mess', 'High-Speed Wi-Fi', 'Study Room', 'Medical Room'],
      owner: users.owners[0],
      status: 'active' as const,
      verificationStatus: 'verified' as const,
      buildings: [
        {
          name: 'Flora Block',
          code: 'FLR',
          floors: [
            {
              name: 'First Floor',
              level: 1,
              rooms: [
                { roomNumber: 'F-101', sharingType: 'double' as const, capacity: 2, rent: 1250000, deposit: 2500000 },
                { roomNumber: 'F-102', sharingType: 'triple' as const, capacity: 3, rent: 950000, deposit: 1900000 },
                { roomNumber: 'F-103', sharingType: 'double' as const, capacity: 2, rent: 1250000, deposit: 2500000 },
              ],
            },
            {
              name: 'Second Floor',
              level: 2,
              rooms: [
                { roomNumber: 'F-201', sharingType: 'single' as const, capacity: 1, rent: 1800000, deposit: 3600000 },
                { roomNumber: 'F-202', sharingType: 'double' as const, capacity: 2, rent: 1250000, deposit: 2500000 },
              ],
            },
          ],
        },
      ],
    },
    {
      key: 'allenite_kota_residency',
      name: 'Allenite Scholars Residency',
      slug: 'allenite-scholars-residency-vigyan-nagar',
      coverImageUrl: 'https://images.unsplash.com/photo-1598928506311-c55ded91a20c?auto=format&fit=crop&w=1200&q=80',
      address: 'Plot 15, Near Allen Sangyan, Vigyan Nagar',
      locality: 'Vigyan Nagar',
      city: 'Kota',
      state: 'Rajasthan',
      coordinates: [75.8368, 25.1384] as [number, number],
      propertyType: 'hostel' as const,
      genderCategory: 'boys' as const,
      description: 'Quiet, academic environment tailored for JEE/NEET aspirants with dedicated soundproof study library and hygienic meals.',
      rules: ['Compulsory silence hours 10 PM - 6 AM', 'Daily biometric roll call at 9 PM'],
      amenities: ['Library', 'Nutritious Mess', 'Doctor on Call', 'Power Backup', 'Mentorship Lounge'],
      owner: users.owners[2],
      status: 'active' as const,
      verificationStatus: 'verified' as const,
      buildings: [
        {
          name: 'Academic Tower',
          code: 'ACT',
          floors: [
            {
              name: 'Ground Floor',
              level: 0,
              rooms: [
                { roomNumber: 'A-01', sharingType: 'single' as const, capacity: 1, rent: 1500000, deposit: 3000000 },
                { roomNumber: 'A-02', sharingType: 'single' as const, capacity: 1, rent: 1500000, deposit: 3000000 },
                { roomNumber: 'A-03', sharingType: 'double' as const, capacity: 2, rent: 1050000, deposit: 2100000 },
              ],
            },
          ],
        },
      ],
    },
    {
      key: 'north_campus_heritage_delhi',
      name: 'North Campus Heritage Girls PG',
      slug: 'north-campus-heritage-girls-pg-kamla-nagar',
      coverImageUrl: 'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=1200&q=80',
      address: '14, Bungalow Road, Kamla Nagar',
      locality: 'Kamla Nagar',
      city: 'Delhi',
      state: 'Delhi',
      coordinates: [77.2065, 28.6828] as [number, number],
      propertyType: 'pg' as const,
      genderCategory: 'girls' as const,
      description: 'Minutes away from Delhi University North Campus colleges, air-conditioned rooms with modern furnishings.',
      rules: ['Gates locked at 9 PM', 'Notice required for late night permission'],
      amenities: ['Air Conditioning', 'WiFi', 'Meals Included', 'RO Drinking Water'],
      owner: users.owners[2],
      status: 'active' as const,
      verificationStatus: 'verified' as const,
      buildings: [
        {
          name: 'Heritage House',
          code: 'HH',
          floors: [
            {
              name: 'First Floor',
              level: 1,
              rooms: [
                { roomNumber: 'H-101', sharingType: 'double' as const, capacity: 2, rent: 1350000, deposit: 2700000 },
                { roomNumber: 'H-102', sharingType: 'triple' as const, capacity: 3, rent: 1000000, deposit: 2000000 },
              ],
            },
          ],
        },
      ],
    },
    {
      key: 'indore_scholars_haven',
      name: 'Indore Scholars Haven & PG',
      slug: 'indore-scholars-haven-bhawarkua',
      coverImageUrl: 'https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?auto=format&fit=crop&w=1200&q=80',
      address: '22, Main Road, Bhawarkua Square',
      locality: 'Bhawarkua',
      city: 'Indore',
      state: 'Madhya Pradesh',
      coordinates: [75.8648, 22.6926] as [number, number],
      propertyType: 'hostel' as const,
      genderCategory: 'coed' as const,
      description: 'Premier student accommodation close to coaching centers and universities in Indore.',
      rules: ['ID verification upon check-in', 'No outside food in study hall'],
      amenities: ['Mess & Tiffin', 'Elevator', 'WiFi', '24x7 Water'],
      owner: users.owners[1],
      status: 'active' as const,
      verificationStatus: 'verified' as const,
      buildings: [
        {
          name: 'Main Block',
          code: 'MB',
          floors: [
            {
              name: 'First Floor',
              level: 1,
              rooms: [
                { roomNumber: 'I-101', sharingType: 'double' as const, capacity: 2, rent: 900000, deposit: 1800000 },
                { roomNumber: 'I-102', sharingType: 'double' as const, capacity: 2, rent: 900000, deposit: 1800000 },
                { roomNumber: 'I-103', sharingType: 'single' as const, capacity: 1, rent: 1400000, deposit: 2800000 },
              ],
            },
          ],
        },
      ],
    },
  ];

  const seededProperties: any[] = [];
  const allSeededBeds: any[] = [];

  for (const pConfig of propertiesConfig) {
    const propId = getDeterministicObjectId(`property_${pConfig.key}`);
    const cityDoc = cityMap.get(pConfig.city);

    const property = await PropertyModel.findOneAndUpdate(
      { slug: pConfig.slug },
      {
        $setOnInsert: {
          _id: propId,
          ownerId: pConfig.owner._id,
          name: pConfig.name,
          slug: pConfig.slug,
          address: pConfig.address,
          locality: pConfig.locality,
          city: pConfig.city,
          cityId: cityDoc?._id,
          geo: {
            type: 'Point',
            coordinates: pConfig.coordinates,
          },
          propertyType: pConfig.propertyType,
          genderCategory: pConfig.genderCategory,
          description: pConfig.description,
          rules: pConfig.rules,
          amenities: pConfig.amenities,
          media: [
            {
              assetId: pConfig.coverImageUrl || `https://images.unsplash.com/photo-1555854877-bab0e564b8d5?auto=format&fit=crop&w=1200&q=80`,
              category: 'image',
              caption: `${pConfig.name} Front Façade`,
              isCover: true,
              uploadedAt: new Date(),
            },
          ],
          status: pConfig.status,
          verificationStatus: pConfig.verificationStatus,
          submittedAt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
          verificationHistory: [
            {
              status: 'verified',
              decision: 'approve',
              reason: 'Compliant with safety and municipal regulations',
              actorId: users.superAdmin._id,
              occurredAt: new Date(Date.now() - 25 * 24 * 60 * 60 * 1000),
            },
          ],
        },
      },
      { upsert: true, new: true }
    );

    seededProperties.push(property);

    // Seed Buildings, Floors, Rooms, and Beds
    for (const b of pConfig.buildings) {
      const bId = getDeterministicObjectId(`bld_${property._id}_${b.code}`);
      const building = await BuildingModel.findOneAndUpdate(
        { propertyId: property._id, code: b.code },
        {
          $setOnInsert: {
            _id: bId,
            propertyId: property._id,
            name: b.name,
            code: b.code,
            isDeleted: false,
          },
        },
        { upsert: true, new: true }
      );

      for (const fl of b.floors) {
        const fId = getDeterministicObjectId(`floor_${building._id}_${fl.level}`);
        const floor = await FloorModel.findOneAndUpdate(
          { propertyId: property._id, buildingId: building._id, level: fl.level },
          {
            $setOnInsert: {
              _id: fId,
              propertyId: property._id,
              buildingId: building._id,
              name: fl.name,
              level: fl.level,
              isDeleted: false,
            },
          },
          { upsert: true, new: true }
        );

        for (const rm of fl.rooms) {
          const rId = getDeterministicObjectId(`room_${floor._id}_${rm.roomNumber}`);
          const room = await RoomModel.findOneAndUpdate(
            { propertyId: property._id, floorId: floor._id, roomNumber: rm.roomNumber },
            {
              $setOnInsert: {
                _id: rId,
                propertyId: property._id,
                floorId: floor._id,
                roomNumber: rm.roomNumber,
                sharingType: rm.sharingType,
                capacity: rm.capacity,
                amenities: ['Bed', 'Mattress', 'Wardrobe', 'Study Desk', 'Chair'],
                isDeleted: false,
              },
            },
            { upsert: true, new: true }
          );

          // Create beds matching room capacity
          const bedCodes = ['A', 'B', 'C'].slice(0, rm.capacity);
          for (let i = 0; i < bedCodes.length; i++) {
            const code = `${rm.roomNumber}-${bedCodes[i]}`;
            const bedId = getDeterministicObjectId(`bed_${room._id}_${code}`);

            const bed = await BedModel.findOneAndUpdate(
              { propertyId: property._id, roomId: room._id, bedCode: code },
              {
                $setOnInsert: {
                  _id: bedId,
                  propertyId: property._id,
                  roomId: room._id,
                  bedCode: code,
                  isDeleted: false,
                },
                $set: {
                  status: 'available',
                  rentAmountMinor: rm.rent,
                  depositAmountMinor: rm.deposit,
                },
              },
              { upsert: true, new: true }
            );

            allSeededBeds.push(bed);
          }
        }
      }
    }
  }

  // Bind primary demo property (Greenview) & secondary property (St. Mary) to sihk350@gmail.com
  const primaryProperty = seededProperties[0];
  const secondaryProperty = seededProperties[1];

  await UserRoleAssignmentModel.findOneAndUpdate(
    { userId: users.propertyManagers[0]._id },
    {
      $set: {
        roleId: pmWardenRole?._id,
        scopeType: 'assigned_property',
        scopeIds: [primaryProperty._id.toString(), secondaryProperty._id.toString()],
        isActive: true,
      },
    },
    { upsert: true }
  );

  // Also assign warden Ramesh to primary property
  await UserRoleAssignmentModel.findOneAndUpdate(
    { userId: users.wardens[0]._id },
    {
      $set: {
        roleId: pmWardenRole?._id,
        scopeType: 'assigned_property',
        scopeIds: [primaryProperty._id.toString()],
        isActive: true,
      },
    },
    { upsert: true }
  );

  return {
    properties: seededProperties,
    allBeds: allSeededBeds,
    primaryProperty,
  };
}
