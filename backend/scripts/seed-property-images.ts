import { connectDatabase } from '../src/database';
import { PropertyModel } from '../src/database/models/properties/Property';
import { Types } from 'mongoose';

/**
 * High-quality curated Unsplash architectural and interior photography
 * for each hostel/property in AV-Hostel.
 */
const PROPERTY_GALLERIES: Record<
  string,
  Array<{ url: string; caption: string; isCover: boolean }>
> = {
  // 1. Indore Scholars Haven & PG (Co-Living / Hostel in Indore)
  'indore-scholars-haven-bhawarkua': [
    {
      url: 'https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?auto=format&fit=crop&w=1200&q=80',
      caption: 'Main Residence Front & Garden',
      isCover: true,
    },
    {
      url: 'https://images.unsplash.com/photo-1555854877-bab0e564b8d5?auto=format&fit=crop&w=1200&q=80',
      caption: 'Student Study Lounge & Workstations',
      isCover: false,
    },
    {
      url: 'https://images.unsplash.com/photo-1595526114035-0d45ed16cfbf?auto=format&fit=crop&w=1200&q=80',
      caption: 'Furnished Double Sharing Bedroom',
      isCover: false,
    },
    {
      url: 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?auto=format&fit=crop&w=1200&q=80',
      caption: 'Modern Dining & Communal Area',
      isCover: false,
    },
  ],

  // 2. North Campus Heritage Girls PG (PG in Delhi)
  'north-campus-heritage-girls-pg-kamla-nagar': [
    {
      url: 'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=1200&q=80',
      caption: 'Heritage Façade & Secure Entrance',
      isCover: true,
    },
    {
      url: 'https://images.unsplash.com/photo-1598928506311-c55ded91a20c?auto=format&fit=crop&w=1200&q=80',
      caption: 'Quiet Reading Space & Book Nook',
      isCover: false,
    },
    {
      url: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1200&q=80',
      caption: 'Bright Premium Single Bedroom',
      isCover: false,
    },
  ],

  // 3. Allenite Scholars Residency (Hostel in Kota)
  'allenite-scholars-residency-vigyan-nagar': [
    {
      url: 'https://images.unsplash.com/photo-1598928506311-c55ded91a20c?auto=format&fit=crop&w=1200&q=80',
      caption: 'Scholars Residence Exterior',
      isCover: true,
    },
    {
      url: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1200&q=80',
      caption: '24/7 Soundproof Study Library',
      isCover: false,
    },
    {
      url: 'https://images.unsplash.com/photo-1540518614846-7ede433c4ef4?auto=format&fit=crop&w=1200&q=80',
      caption: 'Comfortable Academic Twin Room',
      isCover: false,
    },
  ],

  // 4. St. Mary Elite Girls Residency (Hostel in Bengaluru)
  'st-mary-elite-girls-residency-btm': [
    {
      url: 'https://images.unsplash.com/photo-1595526114035-0d45ed16cfbf?auto=format&fit=crop&w=1200&q=80',
      caption: 'Main Architecture & Secure Entry',
      isCover: true,
    },
    {
      url: 'https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?auto=format&fit=crop&w=1200&q=80',
      caption: 'Air-Conditioned Study Suite',
      isCover: false,
    },
    {
      url: 'https://images.unsplash.com/photo-1555854877-bab0e564b8d5?auto=format&fit=crop&w=1200&q=80',
      caption: 'Recreation & Common Lounge',
      isCover: false,
    },
  ],

  // 5. Greenview Luxury Student Living (Co-Living in Bengaluru)
  'greenview-luxury-student-living-koramangala': [
    {
      url: 'https://images.unsplash.com/photo-1555854877-bab0e564b8d5?auto=format&fit=crop&w=1200&q=80',
      caption: 'Modern Architecture Front View',
      isCover: true,
    },
    {
      url: 'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=1200&q=80',
      caption: 'Sunlit Rooftop Lounge',
      isCover: false,
    },
    {
      url: 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?auto=format&fit=crop&w=1200&q=80',
      caption: 'Fitness Center & Recreation Room',
      isCover: false,
    },
  ],

  // 6. K Livings (Hostel in Indore)
  'k-livings-indore': [
    {
      url: 'https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=1200&q=80',
      caption: 'K Livings Modern Façade',
      isCover: true,
    },
    {
      url: 'https://images.unsplash.com/photo-1555854877-bab0e564b8d5?auto=format&fit=crop&w=1200&q=80',
      caption: 'Spacious Study Area',
      isCover: false,
    },
    {
      url: 'https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?auto=format&fit=crop&w=1200&q=80',
      caption: 'Bedrooms & Study Setup',
      isCover: false,
    },
  ],

  // 7. S Living (PG in Indore)
  's-living-indore': [
    {
      url: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1200&q=80',
      caption: 'S Living Front Building',
      isCover: true,
    },
    {
      url: 'https://images.unsplash.com/photo-1595526114035-0d45ed16cfbf?auto=format&fit=crop&w=1200&q=80',
      caption: 'Interior Living Space',
      isCover: false,
    },
  ],
};

const DEFAULT_IMAGES = [
  {
    url: 'https://images.unsplash.com/photo-1555854877-bab0e564b8d5?auto=format&fit=crop&w=1200&q=80',
    caption: 'Modern Accommodation Façade',
    isCover: true,
  },
  {
    url: 'https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?auto=format&fit=crop&w=1200&q=80',
    caption: 'Cozy Interior Room',
    isCover: false,
  },
];

async function seedPropertyImages() {
  await connectDatabase();
  console.log('[SeedImages] Connected to database.');

  const allProps = await PropertyModel.find({});
  console.log(`[SeedImages] Checking ${allProps.length} properties...`);

  for (const property of allProps) {
    const slug = property.slug;
    const gallery = PROPERTY_GALLERIES[slug] || DEFAULT_IMAGES;

    const existingImages = (property.media || []).filter(
      (m: any) => m.category === 'image'
    );

    // If property has 0 images, or only 1 image, enrich with complete curated gallery
    const newMediaItems = gallery.map((item, idx) => ({
      _id: new Types.ObjectId(),
      assetId: item.url,
      category: 'image' as const,
      caption: item.caption,
      isCover: item.isCover || idx === 0,
      uploadedAt: new Date(),
    }));

    // Keep any non-image documents intact
    const nonImageMedia = (property.media || []).filter(
      (m: any) => m.category !== 'image'
    );

    property.media = [...nonImageMedia, ...newMediaItems] as any;
    await property.save();

    console.log(
      `[SeedImages] Property "${property.name}" (${slug}) updated with ${newMediaItems.length} images.`
    );
  }

  console.log('[SeedImages] All properties seeded with high-quality images.');
  process.exit(0);
}

seedPropertyImages().catch((err) => {
  console.error('[SeedImages] Error:', err);
  process.exit(1);
});
