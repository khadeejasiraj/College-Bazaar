import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { PASSWORD, PNG, api, bearer, createUser, loginAs, prisma, resetDb } from './helpers.js';

const validRegistration = (o = {}) => ({
  fullName: 'Ananya Nair',
  email: 'ananya@coet.in',
  password: 'Campus#2026',
  confirmPassword: 'Campus#2026',
  departmentId: 1,
  academicYear: 'SECOND_YEAR',
  phoneNumber: '+91 98765 43210',
  ...o,
});

before(resetDb);
after(() => prisma.$disconnect());

describe('Registration', () => {
  beforeEach(resetDb);

  test('valid registration creates a PENDING student with hashed password', async () => {
    const res = await api().post('/api/auth/register').send(validRegistration());
    assert.equal(res.status, 201);
    assert.equal(res.body.data.user.verificationStatus, 'PENDING');
    assert.equal(res.body.data.user.role, 'STUDENT');
    assert.ok(res.body.data.accessToken);
    assert.equal(res.body.data.user.passwordHash, undefined);
    const row = await prisma.user.findUnique({ where: { email: 'ananya@coet.in' } });
    assert.ok(row.passwordHash.startsWith('$2b$'));
    assert.notEqual(row.passwordHash, 'Campus#2026');
    assert.equal(row.phoneNumber, '+919876543210');
  });

  test('registration with profile picture (multipart) stores an image URL', async () => {
    const r = validRegistration();
    let req = api().post('/api/auth/register');
    for (const [k, v] of Object.entries(r)) req = req.field(k, String(v));
    const res = await req.attach('profileImage', PNG, { filename: 'me.png', contentType: 'image/png' });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.match(res.body.data.user.profileImage, /^\/uploads\/profiles\/.+\.png$/);
  });

  test('email is normalised to lower-case', async () => {
    const res = await api().post('/api/auth/register').send(validRegistration({ email: 'Ananya@COET.in' }));
    assert.equal(res.status, 201);
    assert.equal(res.body.data.user.email, 'ananya@coet.in');
  });

  test('duplicate email is rejected (409)', async () => {
    await api().post('/api/auth/register').send(validRegistration());
    const res = await api().post('/api/auth/register').send(validRegistration({ email: 'ANANYA@coet.in' }));
    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, 'EMAIL_IN_USE');
  });

  test('non-college domain is rejected', async () => {
    const res = await api().post('/api/auth/register').send(validRegistration({ email: 'ananya@gmail.com' }));
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'INVALID_COLLEGE_DOMAIN');
  });

  test('look-alike subdomain is rejected', async () => {
    const res = await api().post('/api/auth/register').send(validRegistration({ email: 'x@evil.coet.in' }));
    assert.equal(res.body.error.code, 'INVALID_COLLEGE_DOMAIN');
  });

  test('disabled domain is rejected', async () => {
    await prisma.collegeDomain.update({ where: { domain: 'coet.in' }, data: { isActive: false } });
    await prisma.collegeDomain.create({ data: { domain: 'other.edu' } });
    const res = await api().post('/api/auth/register').send(validRegistration());
    assert.equal(res.body.error.code, 'INVALID_COLLEGE_DOMAIN');
  });

  for (const [name, body, field] of [
    ['empty name', { fullName: '' }, 'fullName'],
    ['invalid email', { email: 'not-an-email' }, 'email'],
    ['weak password', { password: 'password', confirmPassword: 'password' }, 'password'],
    ['mismatched confirm password', { confirmPassword: 'Different#1' }, 'confirmPassword'],
    ['invalid academic year', { academicYear: 'FIFTH_YEAR' }, 'academicYear'],
    ['invalid phone', { phoneNumber: '12ab' }, 'phoneNumber'],
  ]) {
    test(`invalid registration: ${name}`, async () => {
      const res = await api().post('/api/auth/register').send(validRegistration(body));
      assert.equal(res.status, 400);
      assert.equal(res.body.error.code, 'VALIDATION_ERROR');
      assert.ok(res.body.error.details.some((d) => d.field === field), JSON.stringify(res.body.error.details));
    });
  }

  test('non-existent department is rejected', async () => {
    const res = await api().post('/api/auth/register').send(validRegistration({ departmentId: 999 }));
    assert.equal(res.status, 400);
  });

  test('mass assignment: role / verificationStatus in body are rejected', async () => {
    const res = await api()
      .post('/api/auth/register')
      .send({ ...validRegistration(), role: 'ADMIN', verificationStatus: 'APPROVED' });
    assert.equal(res.status, 400);
    assert.equal(await prisma.user.count(), 0);
  });
});

describe('Login & verification status', () => {
  beforeEach(resetDb);

  test('approved student can log in and reach protected APIs', async () => {
    const u = await createUser({ status: 'APPROVED' });
    const res = await api().post('/api/auth/login').send({ email: u.email, password: PASSWORD });
    assert.equal(res.status, 200);
    assert.match(res.headers['set-cookie'].join(';'), /cb_refresh=.*HttpOnly/i);
    const profile = await api().get('/api/students/profile').set(bearer(res.body.data.accessToken));
    assert.equal(profile.status, 200);
    assert.equal(profile.body.data.user.email, u.email);
  });

  test('incorrect password → 401 INVALID_CREDENTIALS', async () => {
    const u = await createUser();
    const res = await api().post('/api/auth/login').send({ email: u.email, password: 'Wrong#Pass1' });
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'INVALID_CREDENTIALS');
  });

  test('unknown email gives the same error as a wrong password', async () => {
    const res = await api().post('/api/auth/login').send({ email: 'nobody@coet.in', password: 'Wrong#Pass1' });
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'INVALID_CREDENTIALS');
  });

  test('pending student can log in but protected APIs return ACCOUNT_PENDING', async () => {
    const u = await createUser({ status: 'PENDING' });
    const token = await loginAs(u);
    const me = await api().get('/api/auth/me').set(bearer(token));
    assert.equal(me.body.data.user.verificationStatus, 'PENDING');
    for (const path of ['/api/students/profile', '/api/products', '/api/products/my-listings']) {
      const res = await api().get(path).set(bearer(token));
      assert.equal(res.status, 403, path);
      assert.equal(res.body.error.code, 'ACCOUNT_PENDING');
    }
  });

  test('rejected student sees reason and is blocked from protected APIs', async () => {
    const u = await createUser({ status: 'REJECTED' });
    await prisma.user.update({ where: { id: u.id }, data: { rejectionReason: 'Not a current student' } });
    const token = await loginAs(u);
    const me = await api().get('/api/auth/me').set(bearer(token));
    assert.equal(me.body.data.user.rejectionReason, 'Not a current student');
    const res = await api().get('/api/products/my-listings').set(bearer(token));
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'ACCOUNT_REJECTED');
  });

  test('admin cannot use the student login, student cannot use the admin login', async () => {
    const admin = await createUser({ role: 'ADMIN' });
    const student = await createUser();
    const a = await api().post('/api/auth/login').send({ email: admin.email, password: PASSWORD });
    assert.equal(a.body.error.code, 'WRONG_PORTAL');
    const s = await api().post('/api/admin/login').send({ email: student.email, password: PASSWORD });
    assert.equal(s.body.error.code, 'WRONG_PORTAL');
  });
});

describe('Tokens & sessions', () => {
  beforeEach(resetDb);

  test('missing / malformed / tampered tokens are rejected', async () => {
    assert.equal((await api().get('/api/auth/me')).status, 401);
    const bad = await api().get('/api/auth/me').set(bearer('abc.def.ghi'));
    assert.equal(bad.body.error.code, 'INVALID_TOKEN');
    const u = await createUser();
    const t = await loginAs(u);
    const tampered = t.slice(0, -3) + (t.endsWith('aaa') ? 'bbb' : 'aaa');
    assert.equal((await api().get('/api/auth/me').set(bearer(tampered))).status, 401);
  });

  test('expired token → TOKEN_EXPIRED', async () => {
    const jwt = (await import('jsonwebtoken')).default;
    const u = await createUser();
    const expired = jwt.sign({ sub: u.id, role: 'STUDENT', type: 'access', iat: Math.floor(Date.now() / 1000) - 3600, exp: Math.floor(Date.now() / 1000) - 60 }, process.env.JWT_SECRET);
    const res = await api().get('/api/auth/me').set(bearer(expired));
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'TOKEN_EXPIRED');
  });

  test('forged role claim in the token is ignored (role comes from DB)', async () => {
    const jwt = (await import('jsonwebtoken')).default;
    const u = await createUser();
    const forged = jwt.sign({ sub: u.id, role: 'ADMIN', type: 'access' }, process.env.JWT_SECRET, { expiresIn: '5m' });
    const res = await api().get('/api/admin/dashboard').set(bearer(forged));
    assert.equal(res.status, 403);
  });

  test('refresh rotates the cookie; logout revokes it; reused token is rejected', async () => {
    const u = await createUser();
    const agent = (await import('supertest')).default.agent((await import('./helpers.js')).app);
    await agent.post('/api/auth/login').send({ email: u.email, password: PASSWORD, rememberMe: true }).expect(200);
    const r1 = await agent.post('/api/auth/refresh').expect(200);
    assert.ok(r1.body.data.accessToken);
    const oldCookie = r1.request.cookies;
    await agent.post('/api/auth/logout').expect(200);
    const r2 = await agent.post('/api/auth/refresh');
    assert.equal(r2.status, 401);
    // Replaying an already-rotated token fails.
    const replay = await api().post('/api/auth/refresh').set('Cookie', oldCookie);
    assert.equal(replay.status, 401);
  });

  test('remember-me sets a persistent cookie, otherwise a session cookie', async () => {
    const u = await createUser();
    const a = await api().post('/api/auth/login').send({ email: u.email, password: PASSWORD, rememberMe: true });
    assert.match(a.headers['set-cookie'][0], /Expires=/);
    const b = await api().post('/api/auth/login').send({ email: u.email, password: PASSWORD });
    assert.doesNotMatch(b.headers['set-cookie'][0], /Expires=/);
  });
});

describe('Password management', () => {
  beforeEach(resetDb);

  test('change password: wrong current password rejected; success invalidates old tokens', async () => {
    const u = await createUser();
    const token = await loginAs(u);
    const wrong = await api().post('/api/auth/change-password').set(bearer(token)).send({ currentPassword: 'Nope#1234', newPassword: 'NewPass#2026', confirmPassword: 'NewPass#2026' });
    assert.equal(wrong.body.error.code, 'INVALID_CURRENT_PASSWORD');

    // Make the old token's iat strictly older than the change.
    await new Promise((r) => setTimeout(r, 1100));
    const ok = await api().post('/api/auth/change-password').set(bearer(token)).send({ currentPassword: PASSWORD, newPassword: 'NewPass#2026', confirmPassword: 'NewPass#2026' });
    assert.equal(ok.status, 200);
    const old = await api().get('/api/auth/me').set(bearer(token));
    assert.equal(old.body.error.code, 'TOKEN_REVOKED');
    const fresh = await api().get('/api/auth/me').set(bearer(ok.body.data.accessToken));
    assert.equal(fresh.status, 200);
    const login = await api().post('/api/auth/login').send({ email: u.email, password: 'NewPass#2026' });
    assert.equal(login.status, 200);
  });

  test('forgot + reset password with a real single-use token', async () => {
    const u = await createUser();
    const res = await api().post('/api/auth/forgot-password').send({ email: u.email });
    assert.equal(res.status, 200);
    const unknown = await api().post('/api/auth/forgot-password').send({ email: 'ghost@coet.in' });
    assert.equal(unknown.body.message, res.body.message); // no account enumeration

    // The raw token is only delivered by email/console; simulate by creating a known one.
    const { sha256 } = await import('../src/utils/crypto.js');
    const raw = 'a'.repeat(64);
    await prisma.passwordResetToken.create({ data: { userId: u.id, tokenHash: sha256(raw), expiresAt: new Date(Date.now() + 600000) } });

    const reset = await api().post('/api/auth/reset-password').send({ token: raw, password: 'Reset#2026x', confirmPassword: 'Reset#2026x' });
    assert.equal(reset.status, 200);
    const again = await api().post('/api/auth/reset-password').send({ token: raw, password: 'Other#2026x', confirmPassword: 'Other#2026x' });
    assert.equal(again.body.error.code, 'INVALID_RESET_TOKEN');
    assert.equal((await api().post('/api/auth/login').send({ email: u.email, password: 'Reset#2026x' })).status, 200);
  });

  test('expired reset token is rejected', async () => {
    const u = await createUser();
    const { sha256 } = await import('../src/utils/crypto.js');
    const raw = 'b'.repeat(64);
    await prisma.passwordResetToken.create({ data: { userId: u.id, tokenHash: sha256(raw), expiresAt: new Date(Date.now() - 1000) } });
    const res = await api().post('/api/auth/reset-password').send({ token: raw, password: 'Reset#2026x', confirmPassword: 'Reset#2026x' });
    assert.equal(res.body.error.code, 'INVALID_RESET_TOKEN');
  });
});

describe('Student profile', () => {
  beforeEach(resetDb);

  test('student can update allowed fields; email/role/status cannot be changed', async () => {
    const u = await createUser();
    const token = await loginAs(u);
    const ok = await api().put('/api/students/profile').set(bearer(token)).send({ fullName: 'Renamed Student', departmentId: 2, academicYear: 'FOURTH_YEAR', phoneNumber: '9876543210' });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.data.user.fullName, 'Renamed Student');
    assert.equal(ok.body.data.user.department.id, 2);

    for (const field of [{ email: 'new@coet.in' }, { role: 'ADMIN' }, { verificationStatus: 'APPROVED' }]) {
      const res = await api().put('/api/students/profile').set(bearer(token)).send(field);
      assert.equal(res.status, 400, JSON.stringify(field));
    }
    const row = await prisma.user.findUnique({ where: { id: u.id } });
    assert.equal(row.email, u.email);
    assert.equal(row.role, 'STUDENT');
  });

  test('profile picture upload and removal', async () => {
    const u = await createUser();
    const token = await loginAs(u);
    const up = await api().put('/api/students/profile').set(bearer(token)).attach('profileImage', PNG, { filename: 'p.png', contentType: 'image/png' });
    assert.equal(up.status, 200);
    assert.ok(up.body.data.user.profileImage);
    const img = await api().get(up.body.data.user.profileImage);
    assert.equal(img.status, 200);
    const rm = await api().put('/api/students/profile').set(bearer(token)).field('removeProfileImage', 'true');
    assert.equal(rm.body.data.user.profileImage, null);
  });
});

describe('Admin', () => {
  beforeEach(resetDb);

  test('seeded admin must change password before using admin APIs', async () => {
    const admin = await createUser({ role: 'ADMIN', mustChangePassword: true });
    const token = await loginAs(admin);
    const blocked = await api().get('/api/admin/dashboard').set(bearer(token));
    assert.equal(blocked.body.error.code, 'PASSWORD_CHANGE_REQUIRED');
    const ch = await api().post('/api/auth/change-password').set(bearer(token)).send({ currentPassword: PASSWORD, newPassword: 'Admin#Secure9', confirmPassword: 'Admin#Secure9' });
    assert.equal(ch.status, 200);
    const ok = await api().get('/api/admin/dashboard').set(bearer(ch.body.data.accessToken));
    assert.equal(ok.status, 200);
  });

  test('dashboard counts, approve and reject workflow', async () => {
    const admin = await createUser({ role: 'ADMIN' });
    const token = await loginAs(admin);
    const p1 = await createUser({ status: 'PENDING' });
    const p2 = await createUser({ status: 'PENDING' });
    await createUser({ status: 'APPROVED' });

    let dash = await api().get('/api/admin/dashboard').set(bearer(token));
    assert.deepEqual(dash.body.data.students, { PENDING: 2, APPROVED: 1, REJECTED: 0, TOTAL: 3, SUSPENDED: 0, DEACTIVATED: 0 });

    const pending = await api().get('/api/admin/students/pending').set(bearer(token));
    assert.equal(pending.body.data.students.length, 2);

    const detail = await api().get(`/api/admin/students/${p1.id}`).set(bearer(token));
    assert.equal(detail.body.data.student.email, p1.email);

    const ap = await api().patch(`/api/admin/students/${p1.id}/approve`).set(bearer(token));
    assert.equal(ap.body.data.student.verificationStatus, 'APPROVED');
    const rj = await api().patch(`/api/admin/students/${p2.id}/reject`).set(bearer(token)).send({ reason: 'Email does not match records' });
    assert.equal(rj.body.data.student.verificationStatus, 'REJECTED');
    assert.equal((await prisma.user.findUnique({ where: { id: p2.id } })).rejectionReason, 'Email does not match records');

    dash = await api().get('/api/admin/dashboard').set(bearer(token));
    assert.deepEqual(dash.body.data.students, { PENDING: 0, APPROVED: 2, REJECTED: 1, TOTAL: 3, SUSPENDED: 0, DEACTIVATED: 0 });

    const approvedList = await api().get('/api/admin/students?status=APPROVED').set(bearer(token));
    assert.equal(approvedList.body.data.students.length, 2);

    // Newly approved student now has access
    const t = await loginAs(p1);
    assert.equal((await api().get('/api/products').set(bearer(t))).status, 200);
  });

  test('students cannot call admin APIs or approve themselves', async () => {
    const s = await createUser({ status: 'PENDING' });
    const token = await loginAs(s);
    for (const [m, p] of [['get', '/api/admin/dashboard'], ['get', '/api/admin/students'], ['patch', `/api/admin/students/${s.id}/approve`]]) {
      const res = await api()[m](p).set(bearer(token));
      assert.equal(res.status, 403, p);
    }
    assert.equal((await prisma.user.findUnique({ where: { id: s.id } })).verificationStatus, 'PENDING');
  });

  test('admin cannot approve/reject another admin through student endpoints', async () => {
    const admin = await createUser({ role: 'ADMIN' });
    const other = await createUser({ role: 'ADMIN' });
    const token = await loginAs(admin);
    const res = await api().patch(`/api/admin/students/${other.id}/reject`).set(bearer(token)).send({});
    assert.equal(res.status, 404);
  });

  test('admin manages college domains', async () => {
    const admin = await createUser({ role: 'ADMIN' });
    const token = await loginAs(admin);
    const add = await api().post('/api/admin/domains').set(bearer(token)).send({ domain: 'Students.COET.in' });
    assert.equal(add.status, 201);
    assert.equal(add.body.data.domain.domain, 'students.coet.in');
    const dup = await api().post('/api/admin/domains').set(bearer(token)).send({ domain: 'coet.in' });
    assert.equal(dup.status, 409);
    const bad = await api().post('/api/admin/domains').set(bearer(token)).send({ domain: 'not a domain' });
    assert.equal(bad.status, 400);
    const reg = await api().post('/api/auth/register').send(validRegistration({ email: 'z@students.coet.in' }));
    assert.equal(reg.status, 201);
  });
});
