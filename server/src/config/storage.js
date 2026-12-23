import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadBucketCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const LOCAL_UPLOAD_DIR = path.resolve(__dirname, '../../uploads');

let s3ClientInstance = null;

export function isS3Configured() {
  return Boolean(
    process.env.AWS_ACCESS_KEY_ID &&
      process.env.AWS_SECRET_ACCESS_KEY &&
      process.env.AWS_S3_BUCKET &&
      !process.env.AWS_ACCESS_KEY_ID.startsWith('your_') &&
      !process.env.AWS_S3_BUCKET.startsWith('your_')
  );
}

export function getActiveStorageDriver() {
  const configuredMode = (process.env.STORAGE_DRIVER || 'auto').toLowerCase();
  if (configuredMode === 'local') return 'local';
  if (configuredMode === 's3') return 's3';
  return isS3Configured() ? 's3' : 'local';
}

export function getS3Client() {
  if (!s3ClientInstance) {
    const credentials = {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
    };
    if (process.env.AWS_SESSION_TOKEN && process.env.AWS_SESSION_TOKEN.trim()) {
      credentials.sessionToken = process.env.AWS_SESSION_TOKEN.trim();
    }
    s3ClientInstance = new S3Client({
      region: process.env.AWS_REGION || 'ap-south-1',
      credentials,
    });
  }
  return s3ClientInstance;
}

function ensureLocalDir(filePath) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function getLocalPathForKey(key) {
  const safeKey = key.replace(/^\/+/, '').replace(/\.\./g, '');
  return path.join(LOCAL_UPLOAD_DIR, safeKey);
}

export async function uploadObject({ key, buffer, contentType, metadata = {} }) {
  const driver = getActiveStorageDriver();

  if (driver === 's3') {
    const client = getS3Client();
    const command = new PutObjectCommand({
      Bucket: process.env.AWS_S3_BUCKET,
      Key: key,
      Body: buffer,
      ContentType: contentType,
      Metadata: metadata,
    });
    await client.send(command);
    return { driver: 's3', key, bucket: process.env.AWS_S3_BUCKET, region: process.env.AWS_REGION || 'ap-south-1' };
  }

  const targetPath = getLocalPathForKey(key);
  ensureLocalDir(targetPath);
  await fs.promises.writeFile(targetPath, buffer);
  return { driver: 'local', key, bucket: 'local-disk', region: 'local' };
}

export async function getObjectStream(key, driver = getActiveStorageDriver()) {
  if (driver === 's3') {
    const client = getS3Client();
    const command = new GetObjectCommand({
      Bucket: process.env.AWS_S3_BUCKET,
      Key: key,
    });
    const response = await client.send(command);
    return {
      stream: response.Body,
      contentLength: response.ContentLength,
      contentType: response.ContentType,
    };
  }

  const targetPath = getLocalPathForKey(key);
  if (!fs.existsSync(targetPath)) {
    const err = new Error('Stored file payload not found');
    err.statusCode = 404;
    throw err;
  }
  const stat = await fs.promises.stat(targetPath);
  return {
    stream: fs.createReadStream(targetPath),
    contentLength: stat.size,
  };
}

export async function getObjectBuffer(key, driver = getActiveStorageDriver(), maxBytes = 2 * 1024 * 1024) {
  if (driver === 's3') {
    const { stream } = await getObjectStream(key, 's3');
    const chunks = [];
    let total = 0;
    for await (const chunk of stream) {
      total += chunk.length;
      if (total > maxBytes) {
        chunks.push(chunk.subarray(0, chunk.length - (total - maxBytes)));
        break;
      }
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }

  const targetPath = getLocalPathForKey(key);
  if (!fs.existsSync(targetPath)) {
    const err = new Error('Stored file payload not found');
    err.statusCode = 404;
    throw err;
  }
  const fd = await fs.promises.open(targetPath, 'r');
  try {
    const stat = await fd.stat();
    const readSize = Math.min(stat.size, maxBytes);
    const buffer = Buffer.alloc(readSize);
    await fd.read(buffer, 0, readSize, 0);
    return buffer;
  } finally {
    await fd.close();
  }
}

export async function getPresignedUrl({ key, filename, inline = false, expiresIn = 300 }) {
  if (!isS3Configured()) return null;
  const client = getS3Client();
  const safeName = encodeURIComponent(filename || 'download');
  const disposition = `${inline ? 'inline' : 'attachment'}; filename="${safeName}"`;
  const command = new GetObjectCommand({
    Bucket: process.env.AWS_S3_BUCKET,
    Key: key,
    ResponseContentDisposition: disposition,
  });
  return getSignedUrl(client, command, { expiresIn });
}

export async function deleteObject(key, driver = getActiveStorageDriver()) {
  if (driver === 's3') {
    if (!isS3Configured()) return;
    const client = getS3Client();
    const command = new DeleteObjectCommand({
      Bucket: process.env.AWS_S3_BUCKET,
      Key: key,
    });
    await client.send(command);
    return;
  }

  const targetPath = getLocalPathForKey(key);
  if (fs.existsSync(targetPath)) {
    await fs.promises.unlink(targetPath);
  }
}

export function getStorageStatus() {
  const activeDriver = getActiveStorageDriver();
  return {
    activeDriver,
    configuredMode: process.env.STORAGE_DRIVER || 'auto',
    s3Configured: isS3Configured(),
    region: process.env.AWS_REGION || 'ap-south-1',
    bucket: isS3Configured() ? process.env.AWS_S3_BUCKET : null,
  };
}

export async function checkS3Health() {
  if (!isS3Configured()) {
    return {
      ok: false,
      driver: 'local',
      region: process.env.AWS_REGION || 'ap-south-1',
      message:
        'AWS S3 credentials (AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_S3_BUCKET) are not yet configured in server/.env. Running seamlessly on local fallback storage.',
    };
  }

  try {
    const client = getS3Client();
    await client.send(new HeadBucketCommand({ Bucket: process.env.AWS_S3_BUCKET }));
    return {
      ok: true,
      driver: 's3',
      region: process.env.AWS_REGION || 'ap-south-1',
      bucket: process.env.AWS_S3_BUCKET,
      message: `Connected to AWS S3 bucket "${process.env.AWS_S3_BUCKET}" in ${process.env.AWS_REGION || 'ap-south-1'}.`,
    };
  } catch (error) {
    const code = error?.$metadata?.httpStatusCode;
    let detail = error.message || error.name || 'Unknown error';
    if (code === 404 || error.name === 'NotFound') {
      detail = `Bucket "${process.env.AWS_S3_BUCKET}" does not exist (HTTP 404). Verify AWS_S3_BUCKET in server/.env.`;
    } else if (code === 403 || error.name === 'Forbidden') {
      detail = `Access denied to bucket "${process.env.AWS_S3_BUCKET}" (HTTP 403). Check IAM permissions and credentials.`;
    } else if (code === 301) {
      detail = `Bucket "${process.env.AWS_S3_BUCKET}" exists in a different AWS region than "${process.env.AWS_REGION}" (HTTP 301).`;
    }
    return {
      ok: false,
      driver: getActiveStorageDriver(),
      region: process.env.AWS_REGION || 'ap-south-1',
      bucket: process.env.AWS_S3_BUCKET,
      message: `AWS S3 check failed: ${detail}`,
    };
  }
}
