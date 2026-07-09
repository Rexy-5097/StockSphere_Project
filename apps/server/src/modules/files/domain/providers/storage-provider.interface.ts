export interface StorageUploadResult {
  storedKey: string;
  sizeBytes: number;
  checksumSha256: string;
  eTag?: string;
}

export interface StorageDownloadResult {
  stream: NodeJS.ReadableStream;
  contentType: string;
  sizeBytes: number;
}

export interface SignedUrlResult {
  url: string;
  expiresAt: Date;
}

/**
 * IStorageProvider
 *
 * Abstraction over any binary object storage backend (MinIO, S3, local filesystem).
 * Storage providers are swappable without changing any business logic.
 */
export interface IStorageProvider {
  /**
   * Upload binary data to the storage backend.
   * @param key    Unique storage key (path/filename)
   * @param data   Buffer or readable stream
   * @param mimeType MIME type of the content
   * @returns StorageUploadResult including computed SHA-256 checksum
   */
  upload(
    key: string,
    data: Buffer | NodeJS.ReadableStream,
    mimeType: string
  ): Promise<StorageUploadResult>;

  /**
   * Download a stored object by key.
   */
  download(key: string): Promise<StorageDownloadResult>;

  /**
   * Delete a stored object by key.
   */
  delete(key: string): Promise<void>;

  /**
   * Copy a stored object to a new key.
   */
  copy(sourceKey: string, destinationKey: string): Promise<StorageUploadResult>;

  /**
   * Generate a time-limited pre-signed URL for direct download.
   * @param key            Storage key
   * @param expiresInSeconds URL TTL in seconds (default 3600)
   */
  generateSignedUrl(key: string, expiresInSeconds?: number): Promise<SignedUrlResult>;

  /**
   * Check whether an object with the given key exists.
   */
  exists(key: string): Promise<boolean>;
}
