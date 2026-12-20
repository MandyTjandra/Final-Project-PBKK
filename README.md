# ☕ BrewLab — Single-Origin Coffee Inventory & Recipe Sharing Hub

> **Final Project Pemrograman Framework (PBKK)**  
> **Departemen Teknik Informatika — Institut Teknologi Sepuluh Nopember (ITS)**  
> **Dosen Pengampu:** Moch. Nafkhan Alzamzami, S.T., M.T.

---

## 🌟 Tentang Proyek (Custom Project: High Complexity)

**BrewLab** adalah platform web terintegrasi untuk komunitas *specialty coffee* yang menghubungkan **Roastery / Cafe Admin** (`ROASTER`), **Home Barista / Enthusiast** (`BREWER`), dan **System Admin** (`ADMIN`). Platform ini memadukan manajemen inventaris roastery, kalkulator ekstraksi dinamis, dan berbagi resep seduh komunitas dengan arsitektur modern:

1. **Manajemen Inventaris Stok Biji Kopi (Single-Origin Roastery Inventory):** Katalog single-origin lengkap dengan penomoran urut, *interactive bag counter* (+1 / -1 bag, -200g, +1kg), unggah foto kemasan lokal, edit/hapus lot, serta deteksi stok menipis (*low-stock automated email alert*).
2. **Repositori Resep Seduh Bertingkat (Hierarchical Nested Steps):** Manajemen resep `BrewRecipe` $\rightarrow$ `PourStep` secara transaksional untuk 20 metode seduh (Manual Brew, Cafe Classics, dan Signature Menus), lengkap dengan opsi visibilitas publik/privat, edit/hapus milik sendiri, serta bookmark `Favorite`.
3. **Kalkulator Rasio Seduh Dinamis & Stopwatch Live:** Menghitung total air, suhu ideal, waktu ekstraksi, dan memecah fase tuang/steaming otomatis per detik dengan *live stopwatch* interaktif.
4. **Sistem Ulasan, Rating & Coffee 101 Academy:** Agregasi skor rating otomatis komunitas serta panduan interaktif alat seduh, spesies kopi, dan *Flavor Tasting Wheel*.

---

## 🏗️ Tech Stack

- **Backend**:
  - Framework: **NestJS 12** (TypeScript, NodeNext ESM, Modular Clean Architecture)
  - ORM & Database: **Prisma ORM** + **SQLite** (`prisma/dev.db`, siap migrasi ke PostgreSQL)
  - Autentikasi & Keamanan: **JWT** (Access Token 15m + Refresh Token 7d dengan token rotation), Passport, **bcryptjs**, **Helmet**, **CORS**, Global `SanitizePipe` & `ValidationPipe`
  - Notifikasi Email: **Nodemailer** (`MailService` — welcome email, low-stock alert, weekly digest)
  - File Upload: **Multer** (Local server storage + `ServeStaticModule`, validasi MIME & batas 5 MB)
  - Testing: **Jest + ts-jest + Supertest + `@nestjs/testing`** (isolasi test DB `test.db` & `uploads-test`)

- **Frontend**:
  - Framework: **Next.js 16 (App Router)** + **React 19**
  - Styling & Icons: **Tailwind CSS v4** + **Lucide React**
  - Integrasi API: REST Client dengan auto-refresh token pada respons `401`, paginasi, upload gambar, dan kontrol CRUD lengkap

---

## 📖 Core Features & User Stories (Section 4.3.1)

1. **US-1 — Registrasi, Login JWT & RBAC (`Auth`)**  
   *As a user (Brewer/Roaster), I want to register securely and log in with JWT access and refresh tokens so that my session stays authenticated and protected according to my role.*
2. **US-2 — Penjelajahan Katalog Kopi dengan Search, Filter & Paginasi (`Beans Catalog`)**  
   *As a brewer, I want to search coffee beans by name, origin, varietal, or tasting notes, filter by processing method and roast level, and navigate paginated results so that I can discover beans easily.*
3. **US-3 — Manajemen Inventaris Roastery, Upload Foto & Low-Stock Email (`Roastery Portal`)**  
   *As a roaster, I want to create, edit, delete, upload packaging photos, and adjust bag stock for my coffee beans so that I receive automated email alerts whenever stock falls below threshold.*
4. **US-4 — Manajemen Resep Seduh Bertingkat & Privasi (`Brew Guides`)**  
   *As a brewer, I want to create, edit, and delete brew recipes with sequential pour steps (and public/private visibility) so that my recipes and steps stay consistent via database transactions.*
5. **US-5 — Kalkulator Rasio Seduh Dinamis & Live Stopwatch (`Extraction Lab`)**  
   *As a brewer, I want to calculate water volume, temperature, and step-by-step pour timelines for 20 brewing methods and follow them with a live stopwatch before saving as a recipe.*
6. **US-6 — Ulasan Komunitas, Bookmark Favorit & Weekly Digest (`Reviews & Favorites`)**  
   *As a brewer, I want to rate, review, and bookmark favorite recipes, while roasters/admins can dispatch a weekly top-recipe email digest.*
7. **US-7 — Edukasi Kopi & Tasting Wheel Interaktif (`Coffee 101 & Gear`)**  
   *As a beginner, I want to explore brewing equipment, coffee species, roast levels, and an interactive flavor wheel that connects directly to the bean catalog and calculator.*

---

## 🗄️ Database Schema (Prisma ORM)

Skema relasional didefinisikan di [`backend/prisma/schema.prisma`](backend/prisma/schema.prisma) dengan 6 entitas utama:

```mermaid
erDiagram
    User ||--o{ CoffeeBean : "roasts (roasterId)"
    User ||--o{ BrewRecipe : "authors (userId)"
    User ||--o{ Review : "writes (userId)"
    User ||--o{ Favorite : "bookmarks (userId)"
    CoffeeBean ||--o{ BrewRecipe : "used_in (coffeeBeanId)"
    BrewRecipe ||--o{ PourStep : "contains (recipeId)"
    BrewRecipe ||--o{ Review : "receives (recipeId)"
    BrewRecipe ||--o{ Favorite : "saved_as (recipeId)"

    User {
        string id PK "UUID"
        string email UK
        string password "bcryptjs hash"
        string name
        string role "BREWER | ROASTER | ADMIN"
        string refreshToken "hashed refresh token"
        string avatarUrl
    }

    CoffeeBean {
        string id PK "UUID"
        string roasterId FK
        string name
        string origin
        string varietal
        string process "WASHED | NATURAL | HONEY | ANAEROBIC | EXPERIMENTAL"
        string roastLevel "LIGHT | LIGHT_MEDIUM | MEDIUM | DARK"
        int stockGrams
        int minStockThreshold
        float price
        int bagSizeGrams
        string imageUrl
        string tastingNotes
    }

    BrewRecipe {
        string id PK "UUID"
        string userId FK
        string coffeeBeanId FK "nullable, SetNull"
        string title
        string method "V60 | AEROPRESS | GULA_AREN_LATTE | ..."
        string grindSize
        float coffeeDoseGrams
        float targetRatio
        float totalWaterMl
        int waterTempCelsius
        int totalBrewTimeSeconds
        string difficulty "BEGINNER | INTERMEDIATE | ADVANCED"
        boolean isPublic
    }

    PourStep {
        string id PK "UUID"
        string recipeId FK "Cascade delete"
        int stepOrder
        int startTimeSeconds
        float waterAmountMl
        string instruction
    }

    Review {
        string id PK "UUID"
        string userId FK "Cascade delete"
        string recipeId FK "Cascade delete"
        int rating "1-5"
        string comment
    }

    Favorite {
        string id PK "UUID"
        string userId FK "Cascade delete"
        string recipeId FK "Cascade delete"
    }
```

### Ringkasan Relasi & Integritas Data
- **One-to-Many Cascade:** Menghapus `User` otomatis menghapus `CoffeeBean`, `BrewRecipe`, `Review`, dan `Favorite` miliknya; menghapus `BrewRecipe` otomatis menghapus seluruh `PourStep`, `Review`, dan `Favorite` terkait.
- **SetNull Relation:** Menghapus `CoffeeBean` tidak merusak resep komunitas, melainkan mengubah `coffeeBeanId` pada `BrewRecipe` menjadi `null`.
- **Unique Constraint:** `Favorite` menerapkan `@@unique([userId, recipeId])` untuk mencegah duplikasi bookmark.

---

## 🎯 Pemenuhan Spesifikasi & Persyaratan Tugas

| Persyaratan Tugas (Section 2 & 4) | Implementasi di BrewLab | File / Endpoint Terkait |
|---|---|---|
| **1. User Registration & Password Hashing** | Validasi DTO (`email`, password min 6 karakter + kombinasi huruf & angka, proteksi agar registrasi publik hanya `BREWER`/`ROASTER`), hashing `bcryptjs`. | `backend/src/auth/dto/register.dto.ts` <br> `POST /api/auth/register` |
| **2. JWT Login & Refresh Token** | Access Token (`15m`) + Refresh Token (`7d` tersimpan ter-hash di DB) dengan rotasi token, plus auto-refresh & server logout di frontend. | `backend/src/auth/auth.service.ts`, `frontend/src/lib/api.ts` <br> `POST /api/auth/login`, `/refresh`, `/logout` |
| **3. RBAC & Access Control** | Global `JwtAuthGuard` + `RolesGuard` untuk peran `BREWER`, `ROASTER`, `ADMIN`, pengecekan kepemilikan resource, serta proteksi resep privat (`401`/`403`). | `backend/src/common/guards/roles.guard.ts` <br> `@Roles(Role.ROASTER, Role.ADMIN)` |
| **4. Security Best Practices** | Helmet security headers, CORS whitelist (`localhost:3000`), Prisma parameterized queries (anti SQL injection), dan global `SanitizePipe` (anti XSS). | `backend/src/main.ts`, `backend/src/common/pipes/sanitize.pipe.ts` |
| **5. File Upload (Local Storage)** | Upload foto kemasan beans via Multer ke `UPLOAD_DIR`, validasi MIME (`jpeg/png/webp/gif`) & max 5 MB (`413`), disajikan lewat `ServeStaticModule`. | `backend/src/uploads/uploads.controller.ts` <br> `POST /api/uploads/image` |
| **6. Search, Filtering & Pagination** | Pencarian teks, filter multi-atribut, serta paginasi `page` & `limit` pada backend dan navigasi halaman di UI frontend. | `backend/src/beans/beans.service.ts`, `backend/src/recipes/recipes.service.ts`, `frontend/src/app/page.tsx` |
| **7. Email Service** | Welcome email saat registrasi, low-stock warning saat stok $\le$ threshold, dan endpoint weekly brew digest (`POST /api/recipes/digest`). | `backend/src/mail/mail.service.ts` |
| **8. CRUD RESTful API + Transactions** | Full CRUD untuk `CoffeeBean` dan `BrewRecipe` (nested `PourStep` dalam `$transaction`), `Review` (create/read/delete), dan `Favorite` toggle. | `backend/src/beans/`, `backend/src/recipes/`, `backend/src/reviews/`, `backend/src/favorites/` |
| **9. E2E Testing Backend (Jest $\ge$ 70%)** | Pengujian dengan **Jest + Supertest + `@nestjs/testing`** menggunakan test DB terisolasi (`test.db`) dan cleanup `beforeEach` / `afterAll`. | `backend/test/app.e2e-spec.ts` <br> `pnpm run test:cov`, `pnpm run test:e2e` |

---

## 🔌 Daftar Endpoint REST API (`/api`)

- **Auth:** `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`
- **Beans:** `GET /beans`, `GET /beans/:id`, `POST /beans`, `PATCH /beans/:id`, `PATCH /beans/:id/stock`, `DELETE /beans/:id`
- **Recipes:** `GET /recipes`, `GET /recipes/:id`, `POST /recipes/calculate-ratio`, `POST /recipes`, `PATCH /recipes/:id`, `DELETE /recipes/:id`, `POST /recipes/digest`
- **Reviews & Favorites:** `GET /recipes/:recipeId/reviews`, `POST /recipes/:recipeId/reviews`, `DELETE /recipes/:recipeId/reviews/:reviewId`, `POST /recipes/:recipeId/favorite`, `GET /favorites`
- **Uploads:** `POST /uploads/image` (static access at `/uploads/<filename>`)

---

## 👥 Demo Accounts (Preset Credentials)

| Role | Email | Password | Hak Akses |
|---|---|---|---|
| **Roaster / Shop Admin** | `roaster@morningglory.com` | `password123` | Mengelola stok, katalog beans (create/edit/delete), upload gambar, terima alert low-stock, kirim weekly digest. |
| **Brewer (Enthusiast)** | `barista.alex@brewlab.com` | `password123` | Menjelajah beans, membuat/edit/hapus resep milik sendiri, kalkulator rasio, review & favorit. |
| **System Admin** | `admin@brewlab.com` | `password123` | Hak akses penuh lintas seluruh resource. |

*(Tersedia tombol **Access Mode (Quick Switcher)** di bar atas UI untuk memudahkan perpindahan akun saat demo).*

---

## 🚀 Cara Menjalankan Aplikasi

### 1. Menjalankan Backend (NestJS)

```bash
cd backend
cp .env.example .env    # (Windows PowerShell: Copy-Item .env.example .env)
pnpm install
pnpm exec prisma db push
pnpm run db:seed
pnpm run start:dev
```
Backend aktif di: `http://localhost:3001/api`

> **Catatan Email (Nodemailer):** Secara default pada pengembangan lokal (`MAIL_USER` & `MAIL_PASS` kosong di `backend/.env`), `MailService` otomatis berjalan pada mode `jsonTransport` (mencatat log pengiriman email di terminal backend tanpa memerlukan kredensial SMTP). Untuk pengiriman SMTP nyata (mis. Gmail App Password / Ethereal / Mailtrap), isi `MAIL_HOST`, `MAIL_PORT`, `MAIL_USER`, `MAIL_PASS`, dan opsional `MAIL_REDIRECT_TO` di `backend/.env`.

### 2. Menjalankan Frontend (Next.js)

Buka terminal baru:
```bash
cd frontend
pnpm install
pnpm run dev
```
Buka browser di: `http://localhost:3000`

---

## 🧪 Menjalankan Pengujian & Jest Coverage Report

```bash
cd backend

# Jalankan seluruh unit + E2E test beserta laporan Jest coverage
pnpm run test:cov

# Jalankan khusus E2E test suite
pnpm run test:e2e
```

**Hasil Jest Coverage Terbaru (`pnpm run test:cov`):**
- **Statements Coverage**: **94.59%** (Melampaui target minimum 70%)
- **Branches Coverage**: **71.87%** (Melampaui target minimum 70%)
- **Functions Coverage**: **94.33%** (Melampaui target minimum 70%)
- **Lines Coverage**: **94.36%** (Melampaui target minimum 70%)
- **Total Tests Passed**: **38 / 38 tests passing** across **6 test suites** (24 Unit tests + 14 E2E integration tests)

---

## 📂 Struktur Repositori

```text
Final-Project-PBKK/
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma        # Skema database relasional (User, CoffeeBean, BrewRecipe, PourStep, Review, Favorite)
│   │   ├── seed.ts              # Seeder data specialty coffee
│   │   └── dev.db               # SQLite database file (development)
│   ├── src/
│   │   ├── auth/                # JWT Auth, Refresh Token Rotation, Strategies, DTOs
│   │   ├── beans/               # CRUD Beans & Roastery Stock Management
│   │   ├── recipes/             # Resep seduh, Pour Steps transaction, Ratio Calculator, Digest
│   │   ├── reviews/             # Ulasan & Rating komunitas
│   │   ├── favorites/           # Bookmark resep favorit
│   │   ├── uploads/             # Multer local image storage & validation
│   │   ├── mail/                # Nodemailer automated email service
│   │   ├── common/              # Enums, Decorators, Guards, SanitizePipe
│   │   └── prisma/              # PrismaService global module
│   ├── test/
│   │   ├── app.e2e-spec.ts      # E2E integration tests (Jest + Supertest)
│   │   ├── jest-e2e.json        # Konfigurasi Jest E2E
│   │   ├── jest.setup.ts        # Test env (test.db & uploads-test)
│   │   ├── jest.global-setup.mjs
│   │   └── jest.global-teardown.mjs
│   ├── jest.config.mjs
│   └── package.json
├── frontend/
│   ├── public/images/           # Aset visual gear & tasting wheel
│   ├── src/
│   │   ├── app/                 # Next.js App Router (page.tsx, layout.tsx, globals.css)
│   │   ├── components/          # CoffeeTutorialSection.tsx
│   │   ├── lib/api.ts           # REST API client + auto refresh token
│   │   └── types/index.ts       # TypeScript interfaces
│   └── package.json
├── links.txt                    # Link video unlisted YouTube & repositori GitHub
└── README.md                    # Dokumentasi lengkap proyek
```

---

## 🔗 Video Presentasi & Repositori

- **YouTube (Unlisted):** https://youtu.be/VkP1KI3yDOo
- **GitHub Repository:** https://github.com/MandyTjandra/Final-Project-PBKK
- **Daftar Link:** [`links.txt`](links.txt)
