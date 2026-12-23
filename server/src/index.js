import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';
import { connectDB } from './config/db.js';
import { getStorageStatus } from './config/storage.js';
import User from './models/User.js';
import authRoutes from './routes/auth.js';
import folderRoutes from './routes/folders.js';
import fileRoutes from './routes/files.js';
import shareRoutes from './routes/shares.js';
import adminRoutes from './routes/admin.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: false,
  })
);
app.use(
  cors({
    origin: process.env.CLIENT_URL ? process.env.CLIENT_URL.split(',') : true,
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    service: 'StrataVault API',
    storage: getStorageStatus(),
    timestamp: new Date().toISOString(),
  });
});

// Mount API routes
app.use('/api/auth', authRoutes);
app.use('/api/folders', folderRoutes);
app.use('/api/files', fileRoutes);
app.use('/api/shares', shareRoutes);
app.use('/api/admin', adminRoutes);

// Serve built React frontend in production if present
const clientDist = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    return res.sendFile(path.join(clientDist, 'index.html'));
  });
}

// Global error handler (including Multer file-size errors)
app.use((err, req, res, next) => {
  if (err?.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ message: 'File exceeds maximum upload size limit.' });
  }
  console.error('[Server Error]', err);
  return res.status(err?.statusCode || 500).json({ message: err?.message || 'Internal server error' });
});

async function seedDefaultAccounts() {
  const adminEmail = 'admin@stratavault.io';
  const demoEmail = 'demo@stratavault.io';

  const existingAdmin = await User.findOne({ email: adminEmail });
  if (!existingAdmin) {
    const hash = await bcrypt.hash('Admin@1234', 10);
    await User.create({
      name: 'Vault Administrator',
      email: adminEmail,
      password: hash,
      role: 'admin',
      storageQuotaBytes: 5 * 1024 * 1024 * 1024, // 5 GB
      avatarColor: '#181715',
    });
    console.log(`[Seed] Created default admin account: ${adminEmail} / Admin@1234`);
  }

  const existingDemo = await User.findOne({ email: demoEmail });
  if (!existingDemo) {
    const hash = await bcrypt.hash('Demo@1234', 10);
    await User.create({
      name: 'Surya Workspace',
      email: demoEmail,
      password: hash,
      role: 'user',
      storageQuotaBytes: 1 * 1024 * 1024 * 1024, // 1 GB
      avatarColor: '#D95D39',
    });
    console.log(`[Seed] Created default user account: ${demoEmail} / Demo@1234`);
  }
}

const PORT = Number(process.env.PORT) || 5000;

async function start() {
  await connectDB();
  await seedDefaultAccounts();
  const status = getStorageStatus();
  console.log(
    `[Storage] Active driver: ${status.activeDriver.toUpperCase()} (region: ${status.region}${
      status.bucket ? `, bucket: ${status.bucket}` : ''
    })`
  );

  app.listen(PORT, () => {
    console.log(`[StrataVault] Server listening on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('[Startup Failed]', err);
  process.exit(1);
});
