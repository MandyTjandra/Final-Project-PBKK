import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { BrewMethod, Difficulty, ProcessMethod, RoastLevel } from '../src/common/enums/coffee.enum.js';
import { Role } from '../src/common/enums/role.enum.js';
import { SanitizePipe } from '../src/common/pipes/sanitize.pipe.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('BrewLab Full E2E Integration Suite (Jest + Supertest)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let jwtService: JwtService;

  let roasterUser: { id: string; email: string };
  let otherRoasterUser: { id: string; email: string };
  let brewerUser: { id: string; email: string };
  let adminUser: { id: string; email: string };

  let roasterToken: string;
  let roasterRefreshToken: string;
  let otherRoasterToken: string;
  let brewerToken: string;
  let adminToken: string;

  async function cleanDatabase() {
    await prisma.review.deleteMany();
    await prisma.favorite.deleteMany();
    await prisma.pourStep.deleteMany();
    await prisma.brewRecipe.deleteMany();
    await prisma.coffeeBean.deleteMany();
    await prisma.user.deleteMany();
  }

  async function createTestUser(email: string, name: string, role: Role, password = 'password123') {
    const hashedPassword = await bcrypt.hash(password, 6);
    const user = await prisma.user.create({
      data: {
        email,
        password: hashedPassword,
        name,
        role,
      },
    });

    const payload = { sub: user.id, email: user.email, role: user.role };
    const accessToken = await jwtService.signAsync(payload, {
      secret: process.env.JWT_ACCESS_SECRET || 'brewlab_test_access_secret_2026',
      expiresIn: '15m',
    });
    const refreshToken = await jwtService.signAsync(payload, {
      secret: process.env.JWT_REFRESH_SECRET || 'brewlab_test_refresh_secret_2026',
      expiresIn: '7d',
    });
    const hashedRefresh = await bcrypt.hash(refreshToken, 6);
    await prisma.user.update({
      where: { id: user.id },
      data: { refreshToken: hashedRefresh },
    });

    return { user, accessToken, refreshToken };
  }

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new SanitizePipe(),
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );

    await app.init();
    prisma = app.get(PrismaService);
    jwtService = app.get(JwtService);
  });

  beforeEach(async () => {
    await cleanDatabase();

    const r1 = await createTestUser('roaster@test.brewlab', 'Primary Roastery', Role.ROASTER);
    const r2 = await createTestUser('other.roaster@test.brewlab', 'Other Roastery', Role.ROASTER);
    const b1 = await createTestUser('brewer@test.brewlab', 'Home Brewer', Role.BREWER);
    const a1 = await createTestUser('admin@test.brewlab', 'System Admin', Role.ADMIN);

    roasterUser = r1.user;
    roasterToken = r1.accessToken;
    roasterRefreshToken = r1.refreshToken;

    otherRoasterUser = r2.user;
    otherRoasterToken = r2.accessToken;

    brewerUser = b1.user;
    brewerToken = b1.accessToken;

    adminUser = a1.user;
    adminToken = a1.accessToken;
  });

  afterAll(async () => {
    await cleanDatabase();
    await app.close();
  });

  describe('1. Authentication, Registration Security & JWT Lifecycle', () => {
    it('POST /api/auth/register - Register Brewer -> success (201)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/register')
        .send({
          email: 'new.brewer@coffee.test',
          password: 'password123',
          name: '<b>New Barista</b><script>alert(1)</script>',
          role: Role.BREWER,
        })
        .expect(201);

      expect(res.body.user.email).toBe('new.brewer@coffee.test');
      expect(res.body.user.role).toBe(Role.BREWER);
      // Verify XSS sanitization on name
      expect(res.body.user.name).toBe('New Barista');
      expect(res.body.accessToken).toBeDefined();
      expect(res.body.refreshToken).toBeDefined();
    });

    it('POST /api/auth/register - Reject ADMIN role self-registration -> fail (400)', async () => {
      await request(app.getHttpServer())
        .post('/api/auth/register')
        .send({
          email: 'hacker@coffee.test',
          password: 'password123',
          name: 'Hacker',
          role: Role.ADMIN,
        })
        .expect(400);
    });

    it('POST /api/auth/register - Duplicate email -> fail (409)', async () => {
      await request(app.getHttpServer())
        .post('/api/auth/register')
        .send({
          email: roasterUser.email,
          password: 'password123',
          name: 'Duplicate',
        })
        .expect(409);
    });

    it('POST /api/auth/register - Weak or short password -> fail (400)', async () => {
      await request(app.getHttpServer())
        .post('/api/auth/register')
        .send({
          email: 'weak1@coffee.test',
          password: '123',
          name: 'Short',
        })
        .expect(400);

      await request(app.getHttpServer())
        .post('/api/auth/register')
        .send({
          email: 'weak2@coffee.test',
          password: 'onlyletters',
          name: 'NoDigits',
        })
        .expect(400);
    });

    it('POST /api/auth/login - Valid credentials -> success (200) & invalid -> fail (401)', async () => {
      const okRes = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({
          email: roasterUser.email,
          password: 'password123',
        })
        .expect(200);

      expect(okRes.body.accessToken).toBeDefined();
      expect(okRes.body.user.email).toBe(roasterUser.email);

      await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({
          email: roasterUser.email,
          password: 'wrongpassword1',
        })
        .expect(401);
    });

    it('POST /api/auth/refresh - Rotate valid refresh token (200) and reject invalid token (401)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/refresh')
        .send({ refreshToken: roasterRefreshToken })
        .expect(200);

      expect(res.body.accessToken).toBeDefined();
      expect(res.body.refreshToken).toBeDefined();

      // Invalid refresh token must fail
      await request(app.getHttpServer())
        .post('/api/auth/refresh')
        .send({ refreshToken: 'invalid.token.here' })
        .expect(401);
    });

    it('GET /api/auth/me & POST /api/auth/logout - Protected session lifecycle', async () => {
      await request(app.getHttpServer()).get('/api/auth/me').expect(401);

      const meRes = await request(app.getHttpServer())
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${roasterToken}`)
        .expect(200);
      expect(meRes.body.id).toBe(roasterUser.id);

      await request(app.getHttpServer())
        .post('/api/auth/logout')
        .set('Authorization', `Bearer ${roasterToken}`)
        .expect(200);

      // Refresh token revoked after logout
      await request(app.getHttpServer())
        .post('/api/auth/refresh')
        .send({ refreshToken: roasterRefreshToken })
        .expect(401);
    });
  });

  describe('2. File Upload Module', () => {
    it('POST /api/uploads/image - With authentication -> success (201)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/uploads/image')
        .set('Authorization', `Bearer ${roasterToken}`)
        .attach('file', Buffer.from([0x89, 0x50, 0x4e, 0x47]), {
          filename: 'beans.png',
          contentType: 'image/png',
        })
        .expect(201);

      expect(res.body.url).toContain('/uploads/');
      expect(res.body.mimeType).toBe('image/png');
    });

    it('POST /api/uploads/image - Without authentication -> fail (401)', async () => {
      await request(app.getHttpServer())
        .post('/api/uploads/image')
        .attach('file', Buffer.from([0x89, 0x50, 0x4e, 0x47]), {
          filename: 'unauth.png',
          contentType: 'image/png',
        })
        .expect(401);
    });

    it('POST /api/uploads/image - Non-image file -> fail (400)', async () => {
      await request(app.getHttpServer())
        .post('/api/uploads/image')
        .set('Authorization', `Bearer ${roasterToken}`)
        .attach('file', Buffer.from('just plain text'), 'notes.txt')
        .expect(400);
    });

    it('POST /api/uploads/image - File exceeding 5MB size limit -> fail (413)', async () => {
      const oversizedBuffer = Buffer.alloc(5 * 1024 * 1024 + 1024, 0xff);
      await request(app.getHttpServer())
        .post('/api/uploads/image')
        .set('Authorization', `Bearer ${roasterToken}`)
        .attach('file', oversizedBuffer, {
          filename: 'huge.png',
          contentType: 'image/png',
        })
        .expect(413);
    });
  });

  describe('3. Coffee Beans CRUD, Upload Integration, Search/Pagination & RBAC', () => {
    it('Complete Bean flow: upload -> create (201) -> search/pagination (200) -> update (200/403) -> stock alert (200) -> delete (200)', async () => {
      // Non-roaster cannot create
      await request(app.getHttpServer())
        .post('/api/beans')
        .set('Authorization', `Bearer ${brewerToken}`)
        .send({
          name: 'Forbidden Bean',
          origin: 'Aceh',
          varietal: 'Typica',
          process: ProcessMethod.WASHED,
          roastLevel: RoastLevel.LIGHT,
          stockGrams: 1000,
          price: 150000,
          tastingNotes: 'Citrus',
        })
        .expect(403);

      // Missing required fields -> 400
      await request(app.getHttpServer())
        .post('/api/beans')
        .set('Authorization', `Bearer ${roasterToken}`)
        .send({ origin: 'Aceh' })
        .expect(400);

      // Upload image first & associate with bean
      const uploadRes = await request(app.getHttpServer())
        .post('/api/uploads/image')
        .set('Authorization', `Bearer ${roasterToken}`)
        .attach('file', Buffer.from([0x89, 0x50, 0x4e, 0x47]), {
          filename: 'kerinci.png',
          contentType: 'image/png',
        })
        .expect(201);

      const createRes = await request(app.getHttpServer())
        .post('/api/beans')
        .set('Authorization', `Bearer ${roasterToken}`)
        .send({
          name: 'Mount Kerinci Natural',
          origin: 'Kerinci, Jambi, Indonesia',
          varietal: 'Andung Sari',
          process: ProcessMethod.NATURAL,
          roastLevel: RoastLevel.LIGHT_MEDIUM,
          altitudeMasl: 1600,
          stockGrams: 2000,
          minStockThreshold: 500,
          price: 135000,
          tastingNotes: 'Blackberry, Cinnamon, Dark Cherry',
          imageUrl: uploadRes.body.url,
        })
        .expect(201);

      const beanId = createRes.body.id;
      expect(createRes.body.imageUrl).toBe(uploadRes.body.url);

      // Search & Pagination
      const listRes = await request(app.getHttpServer())
        .get('/api/beans?search=Kerinci&process=NATURAL&page=1&limit=5')
        .expect(200);
      expect(listRes.body.data.length).toBe(1);
      expect(listRes.body.meta.total).toBe(1);
      expect(listRes.body.data[0].roaster.email).toBeUndefined();

      // Get by ID -> 200 & non-existent -> 404
      const oneRes = await request(app.getHttpServer()).get(`/api/beans/${beanId}`).expect(200);
      expect(oneRes.body.name).toBe('Mount Kerinci Natural');
      await request(app.getHttpServer()).get('/api/beans/missing-bean-id').expect(404);

      // Update as non-owner (other Roaster & Brewer) -> 403
      await request(app.getHttpServer())
        .patch(`/api/beans/${beanId}`)
        .set('Authorization', `Bearer ${otherRoasterToken}`)
        .send({ name: 'Hijacked Bean' })
        .expect(403);

      await request(app.getHttpServer())
        .patch(`/api/beans/${beanId}`)
        .set('Authorization', `Bearer ${brewerToken}`)
        .send({ name: 'Hijacked Bean' })
        .expect(403);

      // Update as owner -> 200
      const updateRes = await request(app.getHttpServer())
        .patch(`/api/beans/${beanId}`)
        .set('Authorization', `Bearer ${roasterToken}`)
        .send({ name: 'Mount Kerinci Honey Natural', price: 145000 })
        .expect(200);
      expect(updateRes.body.name).toBe('Mount Kerinci Honey Natural');
      expect(updateRes.body.price).toBe(145000);

      // Update stock below threshold -> 200
      const stockRes = await request(app.getHttpServer())
        .patch(`/api/beans/${beanId}/stock`)
        .set('Authorization', `Bearer ${roasterToken}`)
        .send({ stockGrams: 300 })
        .expect(200);
      expect(stockRes.body.stockGrams).toBe(300);

      // Delete as non-owner -> 403
      await request(app.getHttpServer())
        .delete(`/api/beans/${beanId}`)
        .set('Authorization', `Bearer ${otherRoasterToken}`)
        .expect(403);

      // Delete as owner -> 200 & verify 404
      await request(app.getHttpServer())
        .delete(`/api/beans/${beanId}`)
        .set('Authorization', `Bearer ${roasterToken}`)
        .expect(200);

      await request(app.getHttpServer()).get(`/api/beans/${beanId}`).expect(404);
    });
  });

  describe('4. Recipes, Ratio Calculator, Privacy, Reviews, Favorites & Digest Flow', () => {
    it('POST /api/recipes/calculate-ratio - Calculates V60 and Espresso ratios -> success (200)', async () => {
      const v60 = await request(app.getHttpServer())
        .post('/api/recipes/calculate-ratio')
        .send({ coffeeDoseGrams: 15, targetRatio: 15, method: BrewMethod.V60 })
        .expect(200);
      expect(v60.body.totalWaterMl).toBe(225);
      expect(v60.body.generatedPourSteps.length).toBeGreaterThan(0);

      const espresso = await request(app.getHttpServer())
        .post('/api/recipes/calculate-ratio')
        .send({ coffeeDoseGrams: 18, targetRatio: 2, method: BrewMethod.ESPRESSO })
        .expect(200);
      expect(espresso.body.totalWaterMl).toBe(36);
    });

    it('Complete Recipe CRUD, Nested Pour Steps, Private Access, Reviews, Favorites & Digest', async () => {
      // Missing required fields -> 400
      await request(app.getHttpServer())
        .post('/api/recipes')
        .set('Authorization', `Bearer ${brewerToken}`)
        .send({ title: 'Incomplete Recipe' })
        .expect(400);

      // Create public iced recipe (checks waterTempCelsius < 50 works!)
      const createRes = await request(app.getHttpServer())
        .post('/api/recipes')
        .set('Authorization', `Bearer ${brewerToken}`)
        .send({
          title: 'Iced Gula Aren Masterclass',
          method: BrewMethod.GULA_AREN_LATTE,
          grindSize: 'Fine (8 Clicks)',
          coffeeDoseGrams: 18,
          targetRatio: 11,
          totalWaterMl: 198,
          waterTempCelsius: 4,
          totalBrewTimeSeconds: 45,
          difficulty: Difficulty.BEGINNER,
          isPublic: true,
          pourSteps: [
            { stepOrder: 1, startTimeSeconds: 0, waterAmountMl: 26, instruction: 'Add gula aren syrup' },
            { stepOrder: 2, startTimeSeconds: 15, waterAmountMl: 172, instruction: 'Pour cold milk & espresso' },
          ],
        })
        .expect(201);

      const recipeId = createRes.body.id;
      expect(createRes.body.pourSteps).toHaveLength(2);

      // Search, filter & pagination on GET /api/recipes
      const searchRes = await request(app.getHttpServer())
        .get('/api/recipes?search=Gula+Aren&method=GULA_AREN_LATTE&page=1&limit=5')
        .expect(200);
      expect(searchRes.body.data).toHaveLength(1);
      expect(searchRes.body.meta.total).toBe(1);

      // Get by ID -> 200 & non-existent -> 404
      const detailRes = await request(app.getHttpServer()).get(`/api/recipes/${recipeId}`).expect(200);
      expect(detailRes.body.user.email).toBeUndefined();
      await request(app.getHttpServer()).get('/api/recipes/non-existent-id').expect(404);

      // Update as non-owner -> 403
      await request(app.getHttpServer())
        .patch(`/api/recipes/${recipeId}`)
        .set('Authorization', `Bearer ${roasterToken}`)
        .send({ title: 'Unauthorized Edit' })
        .expect(403);

      // Update as owner (replaces pourSteps in transaction) -> 200
      const updatedRes = await request(app.getHttpServer())
        .patch(`/api/recipes/${recipeId}`)
        .set('Authorization', `Bearer ${brewerToken}`)
        .send({
          title: 'Iced Gula Aren V2',
          pourSteps: [
            { stepOrder: 1, startTimeSeconds: 0, waterAmountMl: 30, instruction: 'Single step pour' },
          ],
        })
        .expect(200);
      expect(updatedRes.body.title).toBe('Iced Gula Aren V2');
      expect(updatedRes.body.pourSteps).toHaveLength(1);

      // Reviews: Create -> List -> Non-owner delete (403) -> Owner delete (200)
      const revRes = await request(app.getHttpServer())
        .post(`/api/recipes/${recipeId}/reviews`)
        .set('Authorization', `Bearer ${roasterToken}`)
        .send({ rating: 5, comment: 'Balanced caramel sweetness!' })
        .expect(201);
      const reviewId = revRes.body.id;

      const revsList = await request(app.getHttpServer())
        .get(`/api/recipes/${recipeId}/reviews`)
        .expect(200);
      expect(revsList.body).toHaveLength(1);

      await request(app.getHttpServer())
        .delete(`/api/recipes/${recipeId}/reviews/${reviewId}`)
        .set('Authorization', `Bearer ${brewerToken}`)
        .expect(403);

      await request(app.getHttpServer())
        .delete(`/api/recipes/${recipeId}/reviews/${reviewId}`)
        .set('Authorization', `Bearer ${roasterToken}`)
        .expect(200);

      // Favorites: toggle on -> list -> toggle off
      const favOn = await request(app.getHttpServer())
        .post(`/api/recipes/${recipeId}/favorite`)
        .set('Authorization', `Bearer ${roasterToken}`)
        .expect(200);
      expect(favOn.body.favorited).toBe(true);

      const favList = await request(app.getHttpServer())
        .get('/api/favorites')
        .set('Authorization', `Bearer ${roasterToken}`)
        .expect(200);
      expect(favList.body).toHaveLength(1);
      expect(favList.body[0].id).toBe(recipeId);

      const favOff = await request(app.getHttpServer())
        .post(`/api/recipes/${recipeId}/favorite`)
        .set('Authorization', `Bearer ${roasterToken}`)
        .expect(200);
      expect(favOff.body.favorited).toBe(false);

      // Private recipe access control
      const privRes = await request(app.getHttpServer())
        .post('/api/recipes')
        .set('Authorization', `Bearer ${brewerToken}`)
        .send({
          title: 'Secret Competition Dial-In',
          method: BrewMethod.V60,
          grindSize: '20 Clicks',
          coffeeDoseGrams: 15,
          targetRatio: 15,
          totalWaterMl: 225,
          waterTempCelsius: 92,
          totalBrewTimeSeconds: 180,
          isPublic: false,
          pourSteps: [{ stepOrder: 1, startTimeSeconds: 0, waterAmountMl: 225, instruction: 'Pour' }],
        })
        .expect(201);

      await request(app.getHttpServer()).get(`/api/recipes/${privRes.body.id}`).expect(401);
      await request(app.getHttpServer())
        .get(`/api/recipes/${privRes.body.id}`)
        .set('Authorization', `Bearer ${roasterToken}`)
        .expect(403);
      await request(app.getHttpServer())
        .get(`/api/recipes/${privRes.body.id}`)
        .set('Authorization', `Bearer ${brewerToken}`)
        .expect(200);

      // Weekly digest endpoint (RBAC)
      await request(app.getHttpServer())
        .post('/api/recipes/digest')
        .set('Authorization', `Bearer ${brewerToken}`)
        .expect(403);

      const digestRes = await request(app.getHttpServer())
        .post('/api/recipes/digest')
        .set('Authorization', `Bearer ${roasterToken}`)
        .expect(200);
      expect(digestRes.body.sent).toBe(true);
      expect(digestRes.body.recipient).toBe(roasterUser.email);

      // Delete recipe as non-owner -> 403, owner -> 200, admin override -> 200
      await request(app.getHttpServer())
        .delete(`/api/recipes/${recipeId}`)
        .set('Authorization', `Bearer ${roasterToken}`)
        .expect(403);

      await request(app.getHttpServer())
        .delete(`/api/recipes/${recipeId}`)
        .set('Authorization', `Bearer ${brewerToken}`)
        .expect(200);

      await request(app.getHttpServer()).get(`/api/recipes/${recipeId}`).expect(404);

      // Admin can delete another user's private recipe
      expect(adminUser.id).toBeDefined();
      expect(otherRoasterUser.id).toBeDefined();
      expect(brewerUser.id).toBeDefined();
      await request(app.getHttpServer())
        .delete(`/api/recipes/${privRes.body.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
    });
  });
});
