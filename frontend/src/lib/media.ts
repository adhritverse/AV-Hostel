/**
 * Media and image URL resolver
 * Converts relative Cloudinary asset IDs (e.g. properties/.../images/...) into full CDN URLs.
 * If assetId is empty or a placeholder demo asset, returns a reliable fallback image.
 */
export function getMediaUrl(assetIdOrUrl?: string | null): string {
  if (!assetIdOrUrl) return '/images/hero-study-lounge.jpg';
  if (assetIdOrUrl.startsWith('http://') || assetIdOrUrl.startsWith('https://') || assetIdOrUrl.startsWith('/')) {
    return assetIdOrUrl;
  }
  // Fallback for placeholder seed demo assets if not hosted in Cloudinary
  if (assetIdOrUrl.startsWith('demo_asset_')) {
    return 'https://images.unsplash.com/photo-1555854877-bab0e564b8d5?auto=format&fit=crop&w=1200&q=80';
  }
  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME || 'rbxeal7i';
  return `https://res.cloudinary.com/${cloudName}/image/upload/${assetIdOrUrl}`;
}
