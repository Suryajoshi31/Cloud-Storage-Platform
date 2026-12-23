<img src="assets/icon.svg" width="64" height="64" alt="">

# StrataVault — Cloud Storage Platform (MERN + AWS S3)

A full-stack Cloud Storage Platform built with **MongoDB Atlas, Express, React (Vite + Tailwind CSS), Node.js**, and **AWS S3 (`ap-south-1`)**.

## Core Objectives & Creative Features

1. **Secure Registration & Authentication** — Bcrypt password hashing, JWT session tokens, and per-device session tracking.
2. **File Uploads** — Multi-file upload button + full-window drag-and-drop overlay with live transfer progress drawer and SHA-256 integrity hashing.
3. **Folder Organization** — Nested color-coded folders, breadcrumb navigation, and drag-and-drop moving.
4. **Downloads** — Authenticated downloads with download counters and AWS S3 presigned URL support.
5. **Rename, Move & Delete** — Clean modals for renaming and hierarchical moving, plus Recycle Bin (soft delete, restore, permanent purge & quota reclaim).
6. **Share with Other Users** — Share files directly with registered users by email with `view` or `edit` permissions.
7. **Smart Shareable Links** — Generate public links with optional **password protection**, **expiration timer**, **max download limits**, **preview-only mode**, and **QR Code Handoff** for instant phone/tablet access.
8. **Storage Capacity Management (Storage Lens)** — Live quota gauge, segmented category breakdown, largest-files inspector, and SHA-256 duplicate file advisor.
9. **Multi-Format Inline Previews** — Preview images (with zoom & rotate), videos, audio, PDFs, and source code/text files directly in the browser.
10. **Cross-Device Access** — Responsive mobile/desktop UI, active device session tracker with remote revoke, and QR handoff links.
11. **Role-Based Access Control (Normal User & Administrator)** — Dedicated Admin Console (`/admin`) with platform KPIs, user role/status/quota management, AWS S3 health tester, global file governance, and audit log.
12. **Unique Spatial UI** — Alabaster Light & Obsidian Dark themes, 3 workspace modes (**Grid**, **Ledger List**, and **Smart Cluster**), and a `Ctrl+K` Spotlight Command Palette.

## Running Locally

```bash
# 1. Install all dependencies (already installed)
npm run install:all

# 2. Start both Express API (port 5000) and Vite React app (port 5173)
npm run dev
```

Or build the frontend and run everything from the Express server on port `5000`:

```bash
npm run build
npm start
```

## Connecting Your AWS S3 Bucket (`ap-south-1`)

In `server/.env`, `STORAGE_DRIVER=auto` is configured so the platform runs immediately (using a local fallback) and automatically switches to **AWS S3** as soon as you fill in your IAM credentials and bucket name:

```env
STORAGE_DRIVER=auto
AWS_REGION=ap-south-1
AWS_ACCESS_KEY_ID=YOUR_IAM_ACCESS_KEY_ID
AWS_SECRET_ACCESS_KEY=YOUR_IAM_SECRET_ACCESS_KEY
AWS_S3_BUCKET=your-s3-bucket-name
```

You can verify live S3 connectivity at any time from **Admin Console → Test AWS S3 Health**.

## Seeded Demo Accounts

| Role | Email | Password |
| :--- | :--- | :--- |
| **Administrator** | `admin@stratavault.io` | `Admin@1234` |
| **Normal User** | `demo@stratavault.io` | `Demo@1234` |
