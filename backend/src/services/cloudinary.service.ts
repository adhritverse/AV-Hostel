import { v2 as cloudinary } from 'cloudinary';
import { config } from '../config';

export type AssetAccessType = 'public' | 'authenticated';
export type AssetResourceType = 'image' | 'raw' | 'video' | 'auto';

export interface CloudinaryCredentials {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

export interface UploadSignatureOptions {
  folder: string;
  resourceType?: AssetResourceType;
  accessMode?: AssetAccessType;
  tags?: string[];
  publicId?: string;
  timestamp?: number;
  transformation?: string;
  allowedFormats?: string[];
  context?: string;
}

export interface UploadSignatureResult {
  signature: string;
  timestamp: number;
  apiKey: string;
  cloudName: string;
  folder: string;
  resourceType: AssetResourceType;
  accessMode: AssetAccessType;
  publicId?: string;
  tags?: string;
  transformation?: string;
  allowedFormats?: string;
  context?: string;
}

export interface ProtectedUrlOptions {
  resourceType?: AssetResourceType;
  format?: string;
  expiresInSeconds?: number;
}

export interface PublicUrlOptions {
  resourceType?: AssetResourceType;
  format?: string;
  transformation?: Record<string, unknown> | Array<Record<string, unknown>>;
}

/**
 * Resolve Cloudinary credentials from config or custom overrides
 */
function resolveCredentials(override?: Partial<CloudinaryCredentials>): CloudinaryCredentials {
  const cloudName = override?.cloudName !== undefined ? override.cloudName : config.cloudinaryCloudName;
  const apiKey = override?.apiKey !== undefined ? override.apiKey : config.cloudinaryApiKey;
  const apiSecret = override?.apiSecret !== undefined ? override.apiSecret : config.cloudinaryApiSecret;

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error(
      'Cloudinary is not configured. Missing required credentials: CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, or CLOUDINARY_API_SECRET.'
    );
  }

  return { cloudName, apiKey, apiSecret };
}

/**
 * Check if Cloudinary credentials are fully configured on this server
 */
export function isCloudinaryConfigured(override?: Partial<CloudinaryCredentials>): boolean {
  try {
    resolveCredentials(override);
    return true;
  } catch {
    return false;
  }
}

let lastConfiguredKey = '';

/**
 * Configure global Cloudinary instance with resolved credentials.
 * Skips unnecessary reconfiguration if credentials have not changed.
 */
function configureCloudinary(credentials: CloudinaryCredentials): void {
  const cacheKey = `${credentials.cloudName}:${credentials.apiKey}:${credentials.apiSecret}`;
  if (lastConfiguredKey === cacheKey) {
    return;
  }
  cloudinary.config({
    cloud_name: credentials.cloudName,
    api_key: credentials.apiKey,
    api_secret: credentials.apiSecret,
    secure: true,
  });
  lastConfiguredKey = cacheKey;
}


/**
 * Generate server-issued signed parameters for direct client uploads (SRS §7.7 & Appendix B).
 * Never exposes CLOUDINARY_API_SECRET to the client.
 */
export function generateUploadSignature(
  options: UploadSignatureOptions,
  credentialsOverride?: Partial<CloudinaryCredentials>
): UploadSignatureResult {
  const credentials = resolveCredentials(credentialsOverride);

  if (!options.folder || !options.folder.trim()) {
    throw new Error('Upload folder is required for generating Cloudinary upload signature.');
  }

  const timestamp = options.timestamp || Math.floor(Date.now() / 1000);
  const resourceType = options.resourceType || 'image';
  const accessMode = options.accessMode === 'authenticated' ? 'authenticated' : 'public';

  // Build parameters object to sign in alphabetical order as required by Cloudinary
  const paramsToSign: Record<string, string | number> = {
    folder: options.folder.trim(),
    timestamp,
  };

  if (accessMode === 'authenticated') {
    paramsToSign.type = 'authenticated';
  }

  if (options.publicId && options.publicId.trim()) {
    paramsToSign.public_id = options.publicId.trim();
  }

  if (options.tags && options.tags.length > 0) {
    paramsToSign.tags = options.tags.join(',');
  }

  if (options.transformation && options.transformation.trim()) {
    paramsToSign.transformation = options.transformation.trim();
  }

  if (options.allowedFormats && options.allowedFormats.length > 0) {
    paramsToSign.allowed_formats = options.allowedFormats.join(',');
  }

  if (options.context && options.context.trim()) {
    paramsToSign.context = options.context.trim();
  }

  // Cryptographically sign request parameters using apiSecret
  const signature = cloudinary.utils.api_sign_request(paramsToSign, credentials.apiSecret);

  // Return signed parameters - STRICT SAFEGUARD: apiSecret is never returned
  const result: UploadSignatureResult = {
    signature,
    timestamp,
    apiKey: credentials.apiKey,
    cloudName: credentials.cloudName,
    folder: options.folder.trim(),
    resourceType,
    accessMode,
  };

  if (paramsToSign.public_id) result.publicId = paramsToSign.public_id as string;
  if (paramsToSign.tags) result.tags = paramsToSign.tags as string;
  if (paramsToSign.transformation) result.transformation = paramsToSign.transformation as string;
  if (paramsToSign.allowed_formats) result.allowedFormats = paramsToSign.allowed_formats as string;
  if (paramsToSign.context) result.context = paramsToSign.context as string;

  return result;
}

/**
 * Generate a protected, signed delivery URL for sensitive documents (e.g. KYC, agreements) (SRS §1.4, §10.2).
 * Supports short-lived expiration (SRS §7.7) or authenticated CDN delivery with signature token.
 */
export function getProtectedAssetUrl(
  publicId: string,
  options?: ProtectedUrlOptions,
  credentialsOverride?: Partial<CloudinaryCredentials>
): string {
  const credentials = resolveCredentials(credentialsOverride);
  configureCloudinary(credentials);

  if (!publicId || !publicId.trim()) {
    throw new Error('Asset publicId is required to generate protected asset URL.');
  }

  const resourceType = options?.resourceType || 'image';

  // If a short-lived expiration is requested (SRS §7.7), generate an expirable signed download URL
  if (options?.expiresInSeconds && options.expiresInSeconds > 0) {
    const expiresAt = Math.floor(Date.now() / 1000) + options.expiresInSeconds;
    return cloudinary.utils.private_download_url(publicId.trim(), options?.format || '', {
      resource_type: resourceType,
      type: 'authenticated',
      expires_at: expiresAt,
    });
  }

  // Standard signed authenticated delivery via CDN with signature token (s--...--)
  return cloudinary.utils.url(publicId.trim(), {
    type: 'authenticated',
    sign_url: true,
    secure: true,
    resource_type: resourceType,
    format: options?.format,
  });
}

/**
 * Generate a public delivery URL for public property images and media (SRS §1.4, §12.2).
 */
export function getPublicAssetUrl(
  publicId: string,
  options?: PublicUrlOptions,
  credentialsOverride?: Partial<CloudinaryCredentials>
): string {
  const credentials = resolveCredentials(credentialsOverride);
  configureCloudinary(credentials);

  if (!publicId || !publicId.trim()) {
    throw new Error('Asset publicId is required to generate public asset URL.');
  }

  const resourceType = options?.resourceType || 'image';

  return cloudinary.utils.url(publicId.trim(), {
    type: 'upload',
    secure: true,
    resource_type: resourceType,
    format: options?.format,
    transformation: options?.transformation || [{ quality: 'auto', fetch_format: 'auto' }],
  });
}

/**
 * Delete an asset from Cloudinary (public or authenticated)
 */
export async function deleteAsset(
  publicId: string,
  options?: { resourceType?: AssetResourceType; accessMode?: AssetAccessType },
  credentialsOverride?: Partial<CloudinaryCredentials>
): Promise<{ result: string }> {
  const credentials = resolveCredentials(credentialsOverride);
  configureCloudinary(credentials);

  if (!publicId || !publicId.trim()) {
    throw new Error('Asset publicId is required for deletion.');
  }

  const resourceType = options?.resourceType || 'image';
  const type = options?.accessMode === 'authenticated' ? 'authenticated' : 'upload';

  return cloudinary.uploader.destroy(publicId.trim(), {
    resource_type: resourceType,
    type,
  });
}

export interface VerifiedAssetMetadata {
  exists: boolean;
  deleted?: boolean;
  ownerUserId?: string;
}

export type CloudinaryResourceFetcherFn = (
  publicId: string,
  options: { resource_type: AssetResourceType; type: 'upload' | 'authenticated' }
) => Promise<any>;

let customResourceFetcher: CloudinaryResourceFetcherFn | null = null;

/**
 * Allows deterministic mocking of cloudinary.api.resource in unit/integration tests.
 */
export function setCloudinaryResourceFetcherForTesting(
  fetcher: CloudinaryResourceFetcherFn | null
): void {
  customResourceFetcher = fetcher;
}

/**
 * Verify that an uploaded asset exists in Cloudinary and extract its ownership metadata.
 * Fails closed (throws) if Cloudinary credentials are not configured or the API is unreachable.
 * Never returns private URLs or credentials.
 */
export async function verifyUploadedAsset(
  publicId: string,
  options?: { resourceType?: AssetResourceType; accessMode?: AssetAccessType },
  credentialsOverride?: Partial<CloudinaryCredentials>
): Promise<VerifiedAssetMetadata> {
  if (!customResourceFetcher) {
    const credentials = resolveCredentials(credentialsOverride);
    configureCloudinary(credentials);
  }

  if (!publicId || !publicId.trim()) {
    return { exists: false };
  }

  const trimmedId = publicId.trim();
  const resourceTypes: AssetResourceType[] = options?.resourceType
    ? [options.resourceType]
    : ['image', 'raw'];
  const deliveryTypes: Array<'authenticated' | 'upload'> = options?.accessMode
    ? [options.accessMode === 'authenticated' ? 'authenticated' : 'upload']
    : ['authenticated', 'upload'];

  const fetchResource =
    customResourceFetcher ||
    ((id: string, opts: { resource_type: AssetResourceType; type: 'upload' | 'authenticated' }) =>
      cloudinary.api.resource(id, opts));

  for (const rType of resourceTypes) {
    for (const dType of deliveryTypes) {
      try {
        const resource: any = await fetchResource(trimmedId, {
          resource_type: rType,
          type: dType,
        });

        const contextOwner =
          resource?.context?.custom?.ownerUserId ||
          resource?.context?.ownerUserId ||
          resource?.metadata?.ownerUserId;

        let tagOwner: string | undefined;
        if (Array.isArray(resource?.tags)) {
          const ownerTag = resource.tags.find(
            (t: unknown) => typeof t === 'string' && t.startsWith('owner:')
          );
          if (ownerTag) {
            tagOwner = ownerTag.slice('owner:'.length);
          }
        }

        return {
          exists: true,
          deleted: Boolean(resource?.deleted),
          ownerUserId: contextOwner || tagOwner || undefined,
        };
      } catch (err: any) {
        if (err?.http_code === 404 || err?.error?.http_code === 404) {
          continue;
        }
        throw err;
      }
    }
  }

  return { exists: false };
}
