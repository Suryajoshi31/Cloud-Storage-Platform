<div align="center">
  <img src="assets/icon.svg" width="76" height="76" alt="StrataVault Logo" />
  <h1>StrataVault — Cloud Storage Platform</h1>
  <p>
    <strong>A full-stack MERN + AWS S3 cloud storage workspace for uploading, organizing, previewing, and sharing files across devices.</strong>
  </p>
  <p>
    <a href="https://stratavault-cloud-storage.onrender.com"><strong>Live Demo: https://stratavault-cloud-storage.onrender.com</strong></a>
  </p>
  <p>
    <img src="https://img.shields.io/badge/Stack-MERN-2F6F5E?style=flat-square" alt="MERN Stack" />
    <img src="https://img.shields.io/badge/Storage-AWS%20S3%20(ap--south--1)-D95D39?style=flat-square" alt="AWS S3" />
    <img src="https://img.shields.io/badge/Frontend-React%2019%20%2B%20Vite%20%2B%20Tailwind%20v4-4355B9?style=flat-square" alt="React Vite Tailwind" />
    <img src="https://img.shields.io/badge/Auth-JWT%20%2B%20RBAC-181715?style=flat-square" alt="JWT RBAC" />
  </p>
</div>

---

## Overview

**StrataVault** is a modern full-stack web application built with **MongoDB Atlas, Express.js, React, Node.js**, and **Amazon S3**. Designed with an editorial studio aesthetic (Alabaster Light & Obsidian Dark themes), it enables normal users and administrators to securely store, organize, preview, and distribute files from any device.

---

## Key Features

### Core Objectives
1. **Secure Registration & Authentication** — Password hashing with `bcryptjs`, stateless JWT tokens tied to tracked device sessions, and a show/hide password toggle.
2. **Multi-File Device Uploads** — Upload via button or full-window drag-and-drop overlay with a floating live transfer progress queue and automatic SHA-256 checksum computation.
3. **Folder Hierarchy & Organization** — Create nested, color-coded folders with breadcrumb navigation, folder tree picker, and drag-and-drop file moving.
4. **Reliable File Downloads** — Authenticated downloads with download counters and AWS S3 streaming / presigned URL support.
5. **Rename, Move & Soft/Hard Delete** — Inline modals for renaming and moving, plus a **Recycle Bin** supporting restore, permanent purge, empty trash, and instant quota reclamation.
6. **User-to-User Sharing** — Share files directly with other registered users by email with granular **`view`** or **`edit`** permissions, surfaced in **Shared With Me**.
7. **Smart Shareable Links** — Generate public links (`/s/:token`) with optional **password protection**, **expiration timers** (1h / 24h / 7d / 30d), **max download caps**, **preview-only mode**, pause/resume controls, and live view/download telemetry.
8. **Storage Capacity Management** — Enforced per-user quotas with real-time gauges and **Storage Lens** analytics.
9. **Multi-Format Inline Previews** — Preview **images** (zoom & rotate), **videos**, **audio**, **PDFs**, and **source code / JSON / Markdown / text** files (with line count and copy-to-clipboard) directly in the browser.
10. **Cross-Device Access** — Responsive mobile & desktop layout, **Connected Devices** session tracker with remote session revocation, and **QR Code Handoff** on every shareable link for instant phone/tablet transfers.

### Creative Extras & Governance
- **Three Workspace Views:** Switch seamlessly between **Grid View** (with live image thumbnails), **Ledger List View**, and **Smart Cluster View** (automatically groups files by category with byte totals).
- **Spotlight Command Palette (`Ctrl+K` / `Cmd+K`):** Keyboard-first search across files, folders, `#tags`, and quick actions.
- **Storage Lens & SHA-256 Deduplication Advisor:** Segmented storage breakdown by file type, largest-file inspector, and duplicate payload detection showing reclaimable space.
- **Role-Based Access Control (`user` & `admin`):** Dedicated **Administrator Control Center (`/admin`)** with system KPIs, user role/status/quota management, global storage governance, live AWS S3 health testing, and a system-wide audit trail.

---

## Architecture

```mermaid
flowchart LR
    Client["React 19 + Vite + Tailwind UI"] -->|REST + JWT| API["Express.js API Server"]
    API -->|Metadata, Users, Folders, Shares, Logs| Mongo[("MongoDB Atlas")]
    API -->|PutObject / GetObject / DeleteObject / HeadBucket| S3[("AWS S3 Bucket (ap-south-1)")]
    API -.->|Optional Local Fallback| Local[("server/uploads/")]
```

### Project Structure

```text
cloud-storage-platform/
├── package.json                 # Root scripts (dev, build, start, install:all)
├── assets/                      # Project icon & static assets
├── server/                      # Express + Mongoose + AWS SDK v3 backend
│   ├── .env.example             # Safe environment variable template
│   └── src/
│       ├── index.js             # Express entry point, security headers & demo seeding
│       ├── config/
│       │   ├── db.js            # MongoDB Atlas connection
│       │   └── storage.js       # AWS S3 v3 client + presigned URLs + local fallback
│       ├── middleware/
│       │   └── auth.js          # JWT session validator & requireAdmin guard
│       ├── models/              # User, Folder, File, ShareLink, ActivityLog
│       ├── routes/              # auth, folders, files, shares, admin
│       └── utils/helpers.js     # MIME categorization, SHA-256, UA parser, activity logger
└── client/                      # React 19 + Vite + Tailwind CSS v4 frontend
    ├── index.html
    ├── vite.config.js
    └── src/
        ├── App.jsx              # Router with ProtectedRoute & AdminRoute guards
        ├── index.css            # Light/Dark design tokens & global styles
        ├── lib/api.js           # Axios client, token interceptor & formatters
        ├── context/             # AuthContext, ToastContext
        ├── pages/               # AuthPage, DashboardPage, AdminPage, PublicSharePage
        └── components/          # FileWorkspace, PreviewModal, ShareModal, MoveModal,
                                 # StorageLensView, DevicesActivityView, CommandPalette, Logo
```

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, Vite 6, Tailwind CSS v4, React Router v7, Axios, Lucide Icons, `qrcode.react` |
| **Backend** | Node.js (ESM), Express.js, Multer, Helmet, CORS |
| **Database** | MongoDB Atlas, Mongoose ODM |
| **Cloud Object Storage** | AWS SDK v3 (`@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`) |
| **Authentication & Security** | JWT (`jsonwebtoken`), `bcryptjs`, SHA-256 integrity hashing, S3 Block Public Access |

---

## Getting Started

### Prerequisites
- **Node.js** `v18+` (tested on `v24.12.0`)
- **MongoDB Atlas** cluster URI
- **AWS Account** with an S3 bucket and an IAM user holding S3 permissions (`PutObject`, `GetObject`, `DeleteObject`, `ListBucket`)

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/Suryajoshi31/Cloud-Storage-Platform.git
cd Cloud-Storage-Platform
npm run install:all
```

### 2. Configure Environment Variables

Copy `server/.env.example` to `server/.env` and fill in your credentials:

```env
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173

# MongoDB Atlas
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/stratavault?retryWrites=true&w=majority

# JWT Authentication
JWT_SECRET=replace_with_a_strong_random_secret
JWT_EXPIRES_IN=7d

# AWS S3 Configuration
# STORAGE_DRIVER: auto | s3 | local
STORAGE_DRIVER=auto
AWS_REGION=ap-south-1
AWS_ACCESS_KEY_ID=your_aws_access_key_id
AWS_SECRET_ACCESS_KEY=your_aws_secret_access_key
# Optional: only required for temporary AWS SSO / IAM Identity Center tokens
AWS_SESSION_TOKEN=
AWS_S3_BUCKET=your_s3_bucket_name

# Quotas & Upload Limits
DEFAULT_QUOTA_BYTES=1073741824
MAX_FILE_SIZE_BYTES=104857600
```

> **Tip:** With `STORAGE_DRIVER=auto`, the app uses **AWS S3** automatically whenever valid credentials and a bucket name are set, and gracefully falls back to local disk (`server/uploads/`) during offline development.

### 3. Run the Application

**Development mode** (runs Express API on `:5000` and Vite HMR client on `:5173`):
```bash
npm run dev
```

**Production build** (serves the compiled React SPA directly from Express on `:5000`):
```bash
npm run build
npm start
```

---

## User Roles & Demo Credentials

On first startup, the server seeds two demo accounts (also available via one-click fill buttons on the login screen):

| Role | Email | Password | Default Quota | Capabilities |
| :--- | :--- | :--- | :--- | :--- |
| **Administrator** | `admin@stratavault.io` | `Admin@1234` | `5 GB` | Full vault access + `/admin` Console (user roles, quotas, suspension, global file purge, audit log, live S3 health test) |
| **Normal User** | `demo@stratavault.io` | `Demo@1234` | `1 GB` | Upload, organize, preview, download, share with users, generate public QR links, manage Trash, Storage Lens & devices |

New users who sign up via **Create Account** are assigned the `user` role by default and can be promoted to `admin` by any Administrator.

---

## API Reference

| Module | Endpoint | Description |
| :--- | :--- | :--- |
| **Health** | `GET /api/health` | API and active storage driver status |
| **Auth** | `POST /api/auth/register`, `POST /api/auth/login` | Register and sign in with device session tracking |
| | `GET /api/auth/me`, `PATCH /api/auth/profile`, `PATCH /api/auth/password` | Profile and password management |
| | `GET /api/auth/sessions`, `DELETE /api/auth/sessions/:sessionId` | List active devices & revoke remote sessions |
| | `GET /api/auth/activity` | Personal account activity log |
| **Folders** | `POST /api/folders`, `GET /api/folders/tree` | Create folder and fetch hierarchy tree |
| | `GET /api/folders/:id/breadcrumbs`, `PATCH /api/folders/:id` | Breadcrumbs, rename, recolor, star, and move |
| | `DELETE /api/folders/:id`, `POST /api/folders/:id/restore`, `DELETE /api/folders/:id/permanent` | Soft delete, restore, and recursive S3 purge |
| **Files** | `GET /api/files`, `GET /api/files/analytics` | Browse (`vault`/`shared`/`starred`/`recent`/`trash`), search, filter, and Storage Lens |
| | `POST /api/files/upload` | Multi-file upload to AWS S3 with quota check & SHA-256 |
| | `GET /api/files/:id/content`, `GET /api/files/:id/text`, `GET /api/files/:id/download` | Inline binary preview, code/text preview, and download |
| | `PATCH /api/files/:id`, `DELETE /api/files/:id`, `POST /api/files/:id/restore`, `DELETE /api/files/:id/permanent` | Rename, move, star, tag, trash, restore, and purge |
| | `DELETE /api/files/trash/empty` | Permanently empty Recycle Bin and reclaim quota |
| **Sharing** | `GET/POST/DELETE /api/shares/file/:fileId/user` | Share with registered users (`view` / `edit`) |
| | `POST /api/shares/file/:fileId/link`, `PATCH/DELETE /api/shares/link/:linkId` | Generate, pause/resume, and revoke public links |
| | `GET /api/shares/public/:token`, `POST .../verify`, `GET .../content`, `GET .../download` | Unauthenticated public share access & password verification |
| **Admin** | `GET /api/admin/overview`, `GET /api/admin/s3-health` | Platform KPIs and live AWS S3 `HeadBucket` check |
| | `GET /api/admin/users`, `PATCH/DELETE /api/admin/users/:id` | User role, quota, suspension, and account deletion |
| | `GET /api/admin/files`, `DELETE /api/admin/files/:id`, `GET /api/admin/activity` | Global file governance and system audit log |

---

## Security Practices

- **Private S3 Bucket:** Objects are stored in a private AWS S3 bucket with **Block Public Access** enabled; all access is mediated through authenticated JWT checks, share permissions, or verified share link tokens.
- **Session Revocation:** Every JWT embeds a `sessionId`; revoking a device immediately invalidates its token.
- **Secret Isolation:** `.env` files are gitignored; only `server/.env.example` is tracked in source control.

---

## License

Built for learning, portfolio, and production customization. Feel free to fork and extend!
