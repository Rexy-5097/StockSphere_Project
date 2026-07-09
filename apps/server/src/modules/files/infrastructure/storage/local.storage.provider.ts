import { createHash, randomUUID } from 'crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync } from 'fs';
import { unlink, copyFile, stat } from 'fs/promises';
import { join, dirname } from 'path';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';
import {
  IStorageProvider,
  StorageUploadResult,
  StorageDownloadResult,
  SignedUrlResult,
} from '../../domain/providers/storage-provider.interface.js';

/**
 * LocalStorageProvider
 *
 * Development-only storage backend using the local filesystem.
 * Files are stored under `./data/uploads/<key>`.
 * Signed URLs are simulated as localhost paths.
 */
export class LocalStorageProvider implements IStorageProvider {
  private readonly baseDir: string;

  constructor(baseDir: string = './data/uploads') {
    this.baseDir = baseDir;
    mkdirSync(this.baseDir, { recursive: true });
  }

  private resolvePath(key: string): string {
    return join(this.baseDir, key);
  }

  public async upload(
    key: string,
    data: Buffer | NodeJS.ReadableStream,
    _mimeType: string
  ): Promise<StorageUploadResult> {
    const filePath = this.resolvePath(key);
    mkdirSync(dirname(filePath), { recursive: true });

    const hash = createHash('sha256');
    let sizeBytes = 0;

    if (Buffer.isBuffer(data)) {
      hash.update(data);
      sizeBytes = data.length;
      await Readable.from(data)
        .pipe(createWriteStream(filePath))
        .once('finish', () => undefined);
      // write synchronously for buffer case
      await new Promise<void>((resolve, reject) => {
        const ws = createWriteStream(filePath);
        ws.write(data, (err) => {
          if (err) reject(err);
          else ws.end(resolve);
        });
      });
    } else {
      const ws = createWriteStream(filePath);
      const passThrough = new (await import('stream')).PassThrough();
      passThrough.on('data', (chunk: Buffer) => {
        hash.update(chunk);
        sizeBytes += chunk.length;
      });
      await pipeline(data, passThrough, ws);
    }

    const checksumSha256 = hash.digest('hex');
    return { storedKey: key, sizeBytes, checksumSha256 };
  }

  public async download(key: string): Promise<StorageDownloadResult> {
    const filePath = this.resolvePath(key);
    if (!existsSync(filePath)) {
      throw new Error(`File not found in local storage: ${key}`);
    }
    const info = await stat(filePath);
    const stream = createReadStream(filePath);
    return {
      stream,
      contentType: 'application/octet-stream',
      sizeBytes: info.size,
    };
  }

  public async delete(key: string): Promise<void> {
    const filePath = this.resolvePath(key);
    if (existsSync(filePath)) {
      await unlink(filePath);
    }
  }

  public async copy(sourceKey: string, destinationKey: string): Promise<StorageUploadResult> {
    const src = this.resolvePath(sourceKey);
    const dst = this.resolvePath(destinationKey);
    mkdirSync(dirname(dst), { recursive: true });
    await copyFile(src, dst);
    const info = await stat(dst);

    // Compute checksum of copied file
    const hash = createHash('sha256');
    await new Promise<void>((resolve, reject) => {
      const rs = createReadStream(dst);
      rs.on('data', (chunk) => hash.update(chunk));
      rs.on('end', resolve);
      rs.on('error', reject);
    });

    return {
      storedKey: destinationKey,
      sizeBytes: info.size,
      checksumSha256: hash.digest('hex'),
    };
  }

  public async generateSignedUrl(key: string, expiresInSeconds = 3600): Promise<SignedUrlResult> {
    // Simulated signed URL for local development
    const token = randomUUID();
    const url = `http://localhost:3000/api/v1/files/download/${encodeURIComponent(key)}?token=${token}`;
    return {
      url,
      expiresAt: new Date(Date.now() + expiresInSeconds * 1000),
    };
  }

  public async exists(key: string): Promise<boolean> {
    return existsSync(this.resolvePath(key));
  }
}
