import { connectDatabase } from '../src/database';
import { PropertyModel } from '../src/database/models/properties/Property';

const propertyImages: Record<string, string> = {
  greenview_koramangala: 'https://images.unsplash.com/photo-1555854877-bab0e564b8d5?auto=format&fit=crop&w=1200&q=80',
  st_mary_girls_residency: 'https://images.unsplash.com/photo-1595526114035-0d45ed16cfbf?auto=format&fit=crop&w=1200&q=80',
  allenite_kota_residency: 'https://images.unsplash.com/photo-1598928506311-c55ded91a20c?auto=format&fit=crop&w=1200&q=80',
  north_campus_heritage_delhi: 'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=1200&q=80',
  indore_scholars_haven: 'https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?auto=format&fit=crop&w=1200&q=80',
};

async function fixPropertyImages() {
  await connectDatabase();
  console.log('[FixImages] Connected to DB.');

  for (const [key, url] of Object.entries(propertyImages)) {
    const targetAssetId = `demo_asset_${key}_cover`;
    const res = await PropertyModel.updateMany(
      { 'media.assetId': targetAssetId },
      {
        $set: {
          'media.$[elem].assetId': url,
        },
      },
      {
        arrayFilters: [{ 'elem.assetId': targetAssetId }],
      }
    );
    console.log(`[FixImages] ${key}: updated ${res.modifiedCount} property media entries to ${url}`);
  }

  // Also check if any other demo_asset_ remains
  const remaining = await PropertyModel.find({
    'media.assetId': { $regex: '^demo_asset_' },
  }).lean();
  console.log(`[FixImages] Remaining properties with placeholder demo_asset_: ${remaining.length}`);

  process.exit(0);
}

fixPropertyImages().catch((err) => {
  console.error('[FixImages] Error:', err);
  process.exit(1);
});
