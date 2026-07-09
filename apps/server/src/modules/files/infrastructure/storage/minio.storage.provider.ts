import { createHash } from 'crypto';
import { Readable } from 'stream';
import {
  IStorageProvider,
  StorageUploadResult,
  StorageDownloadResult,
  SignedUrlResult,
} from '../../domain/providers/storage-provider.interface.js';

/**
 * MinIOStorageProvider
 *
 * Production-grade storage backend using MinIO (S3-compatible).
 * Uses dynamic import of the `minio` package to avoid bundling issues
 * when MinIO is not available in development.
 *
 * Configure via environment variables:
 *   MINIO_ENDPOINT, MINIO_PORT, MINIO_ACCESS_KEY, MINIO_SECRET_KEY, MINIO_BUCKET, MINIO_USE_SSL
 */
export class MinIOStorageProvider implements IStorageProvider {
  private readonly bucket: string;
  private readonly endPoint: string;
  private readonly port: number;
  private readonly useSSL: boolean;
  private readonly accessKey: string;
  private readonly secretKey: string;

  constructor() {
    this.bucket = process.env.MINIO_BUCKET ?? 'stocksphere';
    this.endPoint = process.env.MINIO_ENDPOINT ?? 'localhost';
    this.port = parseInt(process.env.MINIO_PORT ?? '9000', 10);
    this.useSSL = process.env.MINIO_USE_SSL === 'true';
    this.accessKey = process.env.MINIO_ACCESS_KEY ?? 'minioadmin';
    this.secretKey = process.env.MINIO_SECRET_KEY ?? 'minioadmin';
  }

  private getClientOptions() {
    return {
      endPoint: this.endPoint,
      port: this.port,
      useSSL: this.useSSL,
      accessKey: this.accessKey,
      secretKey: this.secretKey,
    };
  }

  public async upload(
    key: string,
    data: Buffer | NodeJS.ReadableStream,
    mimeType: string
  ): Promise<StorageUploadResult> {
    const { Client } = await import('minio');
    const client = new Client(this.getClientOptions());

    const hash = createHash('sha256');
    let sizeBytes = 0;
    const chunks: Buffer[] = [];

    if (Buffer.isBuffer(data)) {
      hash.update(data);
      sizeBytes = data.byteLength;
      chunks.push(data);
    } else {
      for await (const chunk of data) {
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as string);
        chunks.push(buf);
        hash.update(buf);
        sizeBytes += buf.length;
      }
    }

    const buffer = Buffer.concat(chunks);
    await client.putObject(this.bucket, key, Readable.from(buffer), sizeBytes, {
      'Content-Type': mimeType,
    });

    return {
      storedKey: key,
      sizeBytes,
      checksumSha256: hash.digest('hex'),
    };
  }

  public async download(key: string): Promise<StorageDownloadResult> {
    const { Client } = await import('minio');
    const client = new Client(this.getClientOptions());
    const info = await client.statObject(this.bucket, key);
    const stream = await client.getObject(this.bucket, key);
    return {
      stream,
      contentType:
        (info.metaData?.['content-type'] as string | undefined) ?? 'application/octet-stream',
      sizeBytes: info.size,
    };
  }

  public async delete(key: string): Promise<void> {
    const { Client } = await import('minio');
    const client = new Client(this.getClientOptions());
    await client.removeObject(this.bucket, key);
  }

  public async copy(sourceKey: string, destinationKey: string): Promise<StorageUploadResult> {
    const { Client, CopySourceOptions, CopyDestinationOptions } = await import('minio');
    const client = new Client(this.getClientOptions());

    // MinIO SDK: copyObject(source, dest)
    await client.copyObject(
      new CopySourceOptions({ Bucket: this.bucket, Object: sourceKey }),
      new CopyDestinationOptions({ Bucket: this.bucket, Object: destinationKey })
    );

    const info = await client.statObject(this.bucket, destinationKey);
    return {
      storedKey: destinationKey,
      sizeBytes: info.size,
      checksumSha256: (info.etag ?? '').replace(/"/g, ''),
    };
  }

  public async generateSignedUrl(key: string, expiresInSeconds = 3600): Promise<SignedUrlResult> {
    const { Client } = await import('minio');
    const client = new Client(this.getClientOptions());
    const url = await client.presignedGetObject(this.bucket, key, expiresInSeconds);
    return {
      url,
      expiresAt: new Date(Date.now() + expiresInSeconds * 1000),
    };
  }

  public async exists(key: string): Promise<boolean> {
    try {
      const { Client } = await import('minio');
      const client = new Client(this.getClientOptions());
      await client.statObject(this.bucket, key);
      return true;
    } catch {
      return false;
    }
  }
}
