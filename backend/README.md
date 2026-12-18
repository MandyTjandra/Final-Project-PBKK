# BrewLab Backend API (NestJS + Prisma)

RESTful API untuk platform **BrewLab — Single-Origin Coffee Inventory & Recipe Sharing Hub**.  
Untuk dokumentasi lengkap proyek, User Stories, dan Diagram Database Schema, lihat [README.md](../README.md).

## Setup & Menjalankan Server

```bash
cp .env.example .env    # (Windows PowerShell: Copy-Item .env.example .env)
pnpm install
pnpm exec prisma db push
pnpm run db:seed
pnpm run start:dev
```

API aktif di `http://localhost:3001/api`, sedangkan file gambar lokal disajikan di `/uploads/*`.

## Menjalankan Pengujian (Jest + Supertest)

Pengujian otomatis menggunakan **Jest** dengan database terisolasi (`prisma/test.db`) dan direktori upload sementara (`uploads-test/`) yang dibersihkan otomatis saat teardown:

```bash
# Seluruh unit + E2E tests
pnpm run test

# Laporan code coverage Jest (minimal 70%)
pnpm run test:cov

# Khusus E2E integration tests
pnpm run test:e2e
```

## Build & Lint

```bash
pnpm run build
pnpm run lint
```
