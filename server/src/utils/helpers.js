import crypto from 'crypto';
import path from 'path';
import ActivityLog from '../models/ActivityLog.js';

const CODE_EXTENSIONS = new Set([
  'js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx', 'py', 'rb', 'go', 'rs', 'java', 'c', 'cpp', 'h',
  'cs', 'php', 'html', 'htm', 'css', 'scss', 'less', 'json', 'yaml', 'yml', 'toml', 'xml',
  'md', 'markdown', 'txt', 'csv', 'sql', 'sh', 'bash', 'ps1', 'dockerfile', 'env', 'ini',
  'log', 'svg', 'graphql', 'vue', 'svelte',
]);

const DOCUMENT_EXTENSIONS = new Set([
  'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp', 'rtf', 'epub',
]);

const ARCHIVE_EXTENSIONS = new Set([
  'zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz', 'tgz',
]);

const IMAGE_EXTENSIONS = new Set([
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'bmp', 'ico', 'tiff', 'heic', 'svg',
]);

const VIDEO_EXTENSIONS = new Set([
  'mp4', 'webm', 'mov', 'mkv', 'avi', 'm4v', 'ogv',
]);

const AUDIO_EXTENSIONS = new Set([
  'mp3', 'wav', 'ogg', 'flac', 'aac', 'm4a', 'opus', 'wma',
]);

export function getExtension(filename = '') {
  const ext = path.extname(filename).replace('.', '').toLowerCase();
  return ext;
}

export function categorizeFile(mimeType = '', filename = '') {
  const mime = mimeType.toLowerCase();
  const ext = getExtension(filename);

  if (mime.startsWith('image/') || IMAGE_EXTENSIONS.has(ext)) {
    return ext === 'svg' && mime.includes('xml') ? 'image' : 'image';
  }
  if (mime.startsWith('video/') || VIDEO_EXTENSIONS.has(ext)) return 'video';
  if (mime.startsWith('audio/') || AUDIO_EXTENSIONS.has(ext)) return 'audio';
  if (mime === 'application/pdf' || DOCUMENT_EXTENSIONS.has(ext)) return 'document';
  if (
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    mime === 'application/javascript' ||
    mime === 'application/xml' ||
    CODE_EXTENSIONS.has(ext)
  ) {
    return 'code';
  }
  if (
    mime.includes('zip') ||
    mime.includes('compressed') ||
    mime.includes('tar') ||
    ARCHIVE_EXTENSIONS.has(ext)
  ) {
    return 'archive';
  }
  return 'other';
}

export function isTextPreviewable(mimeType = '', filename = '') {
  const mime = mimeType.toLowerCase();
  const ext = getExtension(filename);
  if (ext === 'svg') return false;
  return (
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    mime === 'application/javascript' ||
    mime === 'application/xml' ||
    CODE_EXTENSIONS.has(ext)
  );
}

export function computeSha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

export function generateS3Key(userId, originalName) {
  const ext = path.extname(originalName).toLowerCase().slice(0, 16);
  const safeBase = path
    .basename(originalName, path.extname(originalName))
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 48);
  const unique = crypto.randomBytes(8).toString('hex');
  return `vault/${userId}/${Date.now()}-${unique}-${safeBase || 'file'}${ext}`;
}

export function parseUserAgent(ua = '') {
  const str = String(ua);
  let os = 'Unknown OS';
  if (/Windows NT/i.test(str)) os = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(str)) os = 'macOS';
  else if (/Android/i.test(str)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(str)) os = 'iOS';
  else if (/Linux/i.test(str)) os = 'Linux';

  let browser = 'Browser';
  if (/Edg\//i.test(str)) browser = 'Edge';
  else if (/Chrome\//i.test(str) && !/Edg\//i.test(str)) browser = 'Chrome';
  else if (/Firefox\//i.test(str)) browser = 'Firefox';
  else if (/Safari\//i.test(str) && !/Chrome\//i.test(str)) browser = 'Safari';
  else if (/curl|Postman|Insomnia|axios/i.test(str)) browser = 'API Client';

  const isMobile = /Mobile|Android|iPhone|iPad/i.test(str);
  const deviceName = `${browser} on ${os}${isMobile ? ' (Mobile)' : ''}`;
  return { os, browser, deviceName };
}

export function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (forwarded) return String(forwarded).split(',')[0].trim();
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

export async function logActivity(req, { userId, action, targetType = 'file', targetName = '', details = '' }) {
  try {
    const { deviceName } = parseUserAgent(req?.headers?.['user-agent']);
    await ActivityLog.create({
      user: userId || req?.user?._id,
      action,
      targetType,
      targetName,
      details,
      device: deviceName,
      ip: req ? getClientIp(req) : '',
    });
  } catch (err) {
    console.error('[ActivityLog] Failed to record:', err.message);
  }
}

export function pickAvatarColor(seed = '') {
  const palette = ['#D95D39', '#2F6F5E', '#4355B9', '#B97A1A', '#A8385D', '#3E5C76'];
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) % palette.length;
  }
  return palette[Math.abs(hash) % palette.length];
}
