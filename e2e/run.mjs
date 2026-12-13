// End-to-end UI test for College Bazaar Stages 1 + 2 (drives the real app in headless Google Chrome).
// Run against a FRESH database (see README → "Browser end-to-end tests"); it creates students,
// logs in as the seeded admin with ADMIN_PASSWORD from backend/.env and changes that password.
import { chromium, request as pwRequest } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.E2E_BASE_URL || 'http://localhost:5174';
const HERE = path.dirname(new URL(import.meta.url).pathname);
const SHOTS = path.join(HERE, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
const envText = fs.readFileSync(path.join(HERE, '../backend/.env'), 'utf8');
const env = Object.fromEntries(envText.split('\n').filter((l) => /^[A-Z_]+=/.test(l)).map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, '')]; }));

const results = [];
const openPages = [];
const step = async (name, fn) => {
  try { await fn(); results.push(['PASS', name]); console.log('✔', name); }
  catch (e) {
    results.push(['FAIL', name, e.message.split('\n')[0]]);
    if (process.env.E2E_VERBOSE) for (const [i, pg] of openPages.entries()) await pg.screenshot({ path: path.join(SHOTS, `fail-${results.length}-${i}.png`) }).catch(() => {});
    console.log('✖', name, '—', e.message.split('\n').filter(Boolean).slice(0, process.env.E2E_VERBOSE ? 8 : 1).join('\n    '));
  }
};
const assert = (c, m) => { if (!c) throw new Error(m); };

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const consoleErrors = [];
const newCtx = async (viewport = { width: 1366, height: 860 }) => {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  openPages.push(page);
  page.setDefaultTimeout(8000);
  page.on('console', async (m) => {
    if (m.type() !== 'error' || /401|403|409|400|Failed to load resource/.test(m.text())) return;
    // React warnings put the component stack in later arguments; keep it so failures name the component.
    const extra = m.text().includes('%s') ? (await Promise.all(m.args().slice(1).map((a) => a.jsonValue().catch(() => '')))).join(' ').replace(/\s+/g, ' ').slice(0, 400) : '';
    consoleErrors.push(`${m.text()} ${extra} [${page.url()}]`.replace(/\s+/g, " "));
  });
  page.on('pageerror', (e) => consoleErrors.push('PAGEERROR ' + e.message));
  return { ctx, page };
};
const noOverflow = async (page, label) => {
  const { sw, iw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  assert(sw <= iw + 1, `${label}: horizontal overflow (${sw} > ${iw})`);
};
const shot = (page, name, full = true) => page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: full });

// Generate realistic product images (canvas → PNG) inside the browser.
const makeImages = async (page, n) => {
  const urls = await page.evaluate((count) => {
    const colors = [['#5B3CC4', '#4338CA'], ['#0EA5E9', '#22C55E'], ['#F59E0B', '#EF4444']];
    return Array.from({ length: count }, (_, i) => {
      const c = document.createElement('canvas'); c.width = 800; c.height = 600;
      const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 800, 600);
      gr.addColorStop(0, colors[i % 3][0]); gr.addColorStop(1, colors[i % 3][1]);
      g.fillStyle = gr; g.fillRect(0, 0, 800, 600);
      g.fillStyle = '#fff'; g.font = 'bold 64px sans-serif'; g.fillText(`Photo ${i + 1}`, 260, 320);
      return c.toDataURL('image/png');
    });
  }, n);
  return urls.map((u, i) => ({ name: `photo${i + 1}.png`, mimeType: 'image/png', buffer: Buffer.from(u.split(',')[1], 'base64') }));
};

const register = async (page, { name, email, photo }) => {
  await page.goto(`${BASE}/register`);
  await page.getByLabel('Full name').fill(name);
  await page.getByLabel('College email').fill(email);
  await page.getByLabel('Department').selectOption({ label: 'Computer Science Engineering' });
  await page.getByLabel('Academic year').selectOption({ label: 'Third Year' });
  await page.getByLabel('Phone number').fill('+91 98765 43210');
  await page.getByLabel(/^Password\*?$/).fill('Campus#2026');
  await page.getByLabel('Confirm password').fill('Campus#2026');
  if (photo) await page.locator('input[type=file]').setInputFiles(photo);
  await page.getByRole('button', { name: 'Create account' }).click();
};
const login = async (page, email, password = 'Campus#2026') => {
  await page.goto(`${BASE}/login`);
  await page.getByLabel('College email').fill(email);
  await page.getByLabel(/^Password\*?$/).fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
};
const logoutUI = async (page) => {
  await page.getByRole('button', { name: 'Logout' }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Log out' }).click();
  await page.waitForURL(/\/(admin\/)?login/);
};

// ─────────────────────────────────────────────────────────────
const { page } = await newCtx();
let images;

await step('Landing page renders hero, features, how-it-works, footer', async () => {
  await page.goto(BASE);
  await page.getByRole('heading', { name: /Your Campus, Your Marketplace/ }).waitFor();
  for (const t of ['Buy Affordable Products', 'Sell Unused Items', 'Exchange Products', 'Donate and Reuse', 'Register using your college email', 'Privacy Policy', 'Terms and Conditions']) {
    assert(await page.getByText(t).first().isVisible(), `missing "${t}"`);
  }
  await shot(page, '01-landing-desktop');
  images = await makeImages(page, 3);
});

await step('"Explore College Bazaar" requires login', async () => {
  await page.getByRole('link', { name: 'Explore College Bazaar' }).click();
  await page.waitForURL(/\/login/);
});

await step('Privacy & Terms pages open', async () => {
  await page.goto(`${BASE}/privacy`); await page.getByRole('heading', { name: 'Privacy Policy' }).waitFor();
  await page.goto(`${BASE}/terms`); await page.getByRole('heading', { name: 'Terms and Conditions' }).waitFor();
});

await step('Registration: client-side validation (wrong domain, weak password, mismatch)', async () => {
  await page.goto(`${BASE}/register`);
  await page.getByLabel('Full name').fill('Test');
  await page.getByLabel('College email').fill('someone@gmail.com');
  await page.getByLabel(/^Password\*?$/).fill('weak');
  await page.getByLabel('Confirm password').fill('different');
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.getByText('Use your college email (@coet.in).').waitFor();
  await page.getByText('Passwords do not match.').waitFor();
  await page.getByText('Please select your department.').waitFor();
  await shot(page, '02-register-validation');
});

await step('Workflow 1: student registers (with photo) → verification pending page', async () => {
  await register(page, { name: 'Ananya Nair', email: 'ananya@coet.in', photo: images[0] });
  await page.waitForURL(/verification-status/);
  await page.getByRole('heading', { name: 'Verification pending' }).waitFor();
  await shot(page, '03-verification-pending');
});

await step('Duplicate email registration shows an error', async () => {
  const { ctx, page: p2 } = await newCtx();
  await register(p2, { name: 'Ananya Again', email: 'ananya@coet.in' });
  await p2.getByText('An account with this email already exists').waitFor();
  await ctx.close();
});

await step('Pending student is kept out of the dashboard', async () => {
  await page.goto(`${BASE}/dashboard`);
  await page.waitForURL(/verification-status/);
  await page.getByRole('button', { name: 'Check status' }).click();
  await page.getByText('Still pending').waitFor();
  await page.getByRole('button', { name: 'Log out' }).first().click();
  await page.waitForURL(/login/);
});

await step('Second student registers (to be rejected)', async () => {
  await register(page, { name: 'Rahul Menon', email: 'rahul@coet.in' });
  await page.waitForURL(/verification-status/);
  await page.getByRole('button', { name: 'Log out' }).first().click();
  await page.waitForURL(/login/);
});

await step('Incorrect password shows an error', async () => {
  await login(page, 'ananya@coet.in', 'Wrong#Pass1');
  await page.getByText('Incorrect email or password.').waitFor();
});

// ── Admin ──
const { page: admin } = await newCtx();
const NEW_ADMIN_PW = 'AdminNew#2026x';
await step('Admin: first login forces password change', async () => {
  await admin.goto(`${BASE}/admin/login`);
  await admin.getByLabel('Admin email').fill(env.ADMIN_EMAIL);
  await admin.getByLabel(/^Password\*?$/).fill(env.ADMIN_PASSWORD);
  await admin.getByRole('button', { name: 'Sign in' }).click();
  await admin.waitForURL(/admin\/change-password/);
  await admin.goto(`${BASE}/admin`); // guard keeps admin on the change page
  await admin.waitForURL(/admin\/change-password/);
  await admin.getByLabel('Current password').fill(env.ADMIN_PASSWORD);
  await admin.getByLabel(/^New password\*?$/).fill(NEW_ADMIN_PW);
  await admin.getByLabel('Confirm new password').fill(NEW_ADMIN_PW);
  await admin.getByRole('button', { name: 'Set new password' }).click();
  await admin.waitForURL(`${BASE}/admin`);
});

await step('Admin dashboard shows correct counts', async () => {
  await admin.getByTestId('stat-pending').getByText('2', { exact: true }).waitFor();
  await admin.getByTestId('stat-total-users').getByText('2', { exact: true }).waitFor();
  await admin.getByTestId('stat-verified').getByText('0', { exact: true }).waitFor();
  await admin.getByTestId('stat-open-reports').getByText('0', { exact: true }).waitFor();
  await admin.getByText('Awaiting verification').waitFor();
  await shot(admin, '04-admin-dashboard');
});

await step('Workflow 2: admin opens student details and approves', async () => {
  await admin.getByRole('link', { name: 'Verification', exact: true }).click();
  await admin.waitForURL(/admin\/verification/);
  const row = admin.locator('tr', { hasText: 'ananya@coet.in' });
  await row.getByRole('button', { name: 'Details' }).click();
  const dlg = admin.getByRole('dialog');
  await dlg.getByText('Computer Science Engineering').waitFor();
  await shot(admin, '05-admin-student-details', false);
  await dlg.getByRole('button', { name: 'Approve student' }).click();
  await admin.getByText('Ananya Nair has been approved.').waitFor();
  await dlg.getByRole('button', { name: 'Close' }).click();
});

await step('Admin rejects a student with a reason', async () => {
  const row = admin.locator('tr', { hasText: 'rahul@coet.in' });
  await row.getByRole('button', { name: 'Details' }).click();
  const dlg = admin.getByRole('dialog');
  await dlg.getByRole('button', { name: 'Reject' }).click();
  await dlg.getByLabel('Reason for rejection').fill('Email not found in college records');
  await dlg.getByRole('button', { name: 'Confirm rejection' }).click();
  await admin.getByText('Rahul Menon has been rejected.').waitFor();
  await dlg.getByRole('button', { name: 'Close' }).click();
  await admin.getByText('No pending registrations').waitFor();
  await admin.getByRole('tab', { name: 'Approved' }).click();
  await admin.locator('tr', { hasText: 'ananya@coet.in' }).waitFor();
  await admin.getByRole('tab', { name: 'Rejected' }).click();
  await admin.locator('tr', { hasText: 'rahul@coet.in' }).waitFor();
});

await step('Workflow 3: rejected student sees rejection message with reason', async () => {
  await login(page, 'rahul@coet.in');
  await page.waitForURL(/verification-status/);
  await page.getByRole('heading', { name: 'Registration not approved' }).waitFor();
  await page.getByText('Email not found in college records').waitFor();
  await shot(page, '06-rejected');
  await page.getByRole('button', { name: 'Log out' }).first().click();
  await page.waitForURL(/login/);
});

await step('Workflow 3: approved student logs in (remember me) → dashboard', async () => {
  await page.goto(`${BASE}/login`);
  await page.getByLabel('College email').fill('ananya@coet.in');
  await page.getByLabel(/^Password\*?$/).fill('Campus#2026');
  await page.getByLabel('Remember me').check();
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.waitForURL(/dashboard/);
  await page.getByText('Verified Student').waitFor();
  await page.getByText("You haven't listed anything yet").waitFor();
  await shot(page, '07-student-dashboard-empty');
});

await step('Session survives a page reload (refresh cookie)', async () => {
  await page.reload();
  await page.getByText('Verified Student').waitFor();
});

// ── Products ──
await step('Add Product: validation errors on empty submit', async () => {
  await page.getByRole('link', { name: 'Add Product', exact: true }).first().click();
  await page.waitForURL(/products\/new/);
  await page.getByRole('button', { name: 'Publish listing' }).click();
  await page.getByText('Please fix the highlighted fields.').waitFor();
  await page.getByText('Please add at least one product image.').waitFor();
  await page.getByText('Selling price is required.').waitFor();
});

const fillProduct = async (p, { title, type = 'For Sale', price, imgs }) => {
  await p.locator('input[type=file]').setInputFiles(imgs);
  await p.getByLabel('Product title').fill(title);
  await p.getByLabel(/^Description\*?$/).fill('Barely used, all pages intact. Includes solved examples and my handwritten notes.');
  await p.getByRole('combobox', { name: 'Category', exact: true }).selectOption({ label: 'Textbooks and Notes' });
  await p.locator('#age').fill('8');
  await p.getByRole('radiogroup', { name: 'Condition' }).getByText('Good', { exact: true }).click();
  await p.getByText(type, { exact: true }).click();
  if (price !== undefined) await p.getByLabel('Selling price (₹)').fill(price);
  await p.getByLabel('Original price (₹)').fill('900');
  await p.getByLabel('Pickup / location details').fill('Main library entrance, after 4 pm');
};

let productUrl;
await step('Workflow 4: create FOR_SALE listing with 3 images (previews + remove one)', async () => {
  await fillProduct(page, { title: 'Engineering Mathematics by B.S. Grewal', price: '0', imgs: images });
  assert((await page.locator('img[alt^="photo"]').count()) === 3, 'expected 3 previews');
  await page.getByRole('button', { name: 'Remove photo3.png' }).click();
  assert((await page.locator('img[alt^="photo"]').count()) === 2, 'expected 2 previews after removal');
  await page.getByRole('button', { name: 'Publish listing' }).click();
  await page.getByText('Selling price must be greater than zero.').waitFor();
  await page.getByLabel('Selling price (₹)').fill('450');
  await shot(page, '08-add-product-form');
  await page.getByRole('button', { name: 'Publish listing' }).click();
  await page.waitForURL(/\/products\/[0-9a-f-]{36}$/);
  productUrl = page.url();
  await page.getByRole('heading', { name: 'Engineering Mathematics by B.S. Grewal' }).waitFor();
  await page.getByText('₹450').first().waitFor();
  await page.getByText('Listed by you').waitFor();
  assert(await page.getByRole('button', { name: 'Mark as Sold' }).isVisible(), 'owner actions visible');
  await shot(page, '09-product-details-owner');
});

await step('Create FOR_EXCHANGE and FREE_DONATION listings', async () => {
  await page.goto(`${BASE}/products/new`);
  await page.locator('input[type=file]').setInputFiles([images[1]]);
  await page.getByLabel('Product title').fill('Casio fx-991ES Plus Calculator');
  await page.getByLabel(/^Description\*?$/).fill('Works perfectly, looking to exchange for a drafter.');
  await page.getByRole('combobox', { name: 'Category', exact: true }).selectOption({ label: 'Electronics' });
  await page.locator('#age').fill('2'); await page.getByLabel('Age unit').selectOption('years');
  await page.getByRole('radiogroup', { name: 'Condition' }).getByText('Like New', { exact: true }).click();
  await page.getByText('For Exchange', { exact: true }).click();
  await page.getByLabel('Expected value (₹)').fill('600');
  await page.getByRole('button', { name: 'Publish listing' }).click();
  await page.waitForURL(/\/products\/[0-9a-f-]{36}$/);
  await page.getByText('Available for exchange').waitFor();

  await page.goto(`${BASE}/products/new`);
  await page.locator('input[type=file]').setInputFiles([images[2]]);
  await page.getByLabel('Product title').fill('Lab Coat (Size M)');
  await page.getByLabel(/^Description\*?$/).fill('Used for one semester of chemistry lab. Washed and clean.');
  await page.getByRole('combobox', { name: 'Category', exact: true }).selectOption({ label: 'Lab Equipment' });
  await page.locator('#age').fill('6');
  await page.getByRole('radiogroup', { name: 'Condition' }).getByText('Used', { exact: true }).click();
  await page.getByText('Free Donation', { exact: true }).click();
  await page.getByText('This item will be listed as').waitFor();
  await page.getByRole('button', { name: 'Publish listing' }).click();
  await page.waitForURL(/\/products\/[0-9a-f-]{36}$/);
  await page.getByText('FREE').first().waitFor();
});

await step('My Listings shows all 3 listings with counts', async () => {
  await page.goto(`${BASE}/my-listings`);
  await page.getByText('Engineering Mathematics by B.S. Grewal').waitFor();
  assert((await page.locator('article').count()) === 3, 'expected 3 cards');
  assert(await page.getByRole('tab', { name: /All\s*3/ }).isVisible(), 'All tab count 3');
  await shot(page, '10-my-listings');
});

await step('Workflow 5: edit listing (title + price + add image) and verify after refresh', async () => {
  await page.goto(productUrl);
  await page.getByRole('link', { name: 'Edit' }).click();
  await page.waitForURL(/\/edit$/);
  assert((await page.getByLabel('Product title').inputValue()) === 'Engineering Mathematics by B.S. Grewal', 'prefilled title');
  assert((await page.getByLabel('Pickup / location details').inputValue()).includes('library'), 'prefilled pickup');
  await page.getByLabel('Product title').fill('Engineering Mathematics (Grewal, 44th ed.)');
  await page.getByLabel('Selling price (₹)').fill('399');
  await page.locator('input[type=file]').setInputFiles([images[2]]);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.waitForURL(productUrl);
  await page.reload();
  await page.getByRole('heading', { name: 'Engineering Mathematics (Grewal, 44th ed.)' }).waitFor();
  await page.getByText('₹399').first().waitFor();
  await page.getByText('1 / 3').waitFor();
  await page.getByText('Main library entrance').waitFor();
});

await step('Mark as sold (with confirmation) → sold banner, edit/delete hidden', async () => {
  await page.getByRole('button', { name: 'Mark as Sold' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Mark as Sold' }).click();
  await page.getByText('This item was marked as sold').waitFor();
  assert(!(await page.getByRole('link', { name: 'Edit' }).count()), 'edit hidden for sold');
  assert(!(await page.getByRole('button', { name: 'Delete' }).count()), 'delete hidden for sold');
});

await step('Archive a listing from My Listings and filter by Archived', async () => {
  await page.goto(`${BASE}/my-listings`);
  const card = page.locator('article', { hasText: 'Casio fx-991ES' });
  await card.getByRole('button', { name: 'Archive' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Archive' }).click();
  await page.getByText('Listing archived.').waitFor();
  await page.getByRole('tab', { name: /Archived/ }).click();
  await page.waitForURL(/status=ARCHIVED/);
  await page.waitForFunction(() => document.querySelectorAll('article').length === 1 && document.body.innerText.includes('Casio fx-991ES'));
  await page.getByRole('tab', { name: /Sold/ }).click();
  await page.locator('article', { hasText: 'Grewal' }).waitFor();
});

await step('Delete a listing (confirm dialog) → removed', async () => {
  await page.getByRole('tab', { name: /Active/ }).click();
  const card = page.locator('article', { hasText: 'Lab Coat' });
  await card.getByRole('button', { name: 'Delete listing' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await page.getByText('Listing deleted.').waitFor();
  await page.getByText('No active listings').waitFor();
});

await step('Profile: edit name/year and change photo; email not editable', async () => {
  await page.goto(`${BASE}/profile`);
  assert(await page.getByLabel('College email').isDisabled(), 'email disabled');
  await page.getByLabel('Full name').fill('Ananya S Nair');
  await page.getByLabel('Academic year').selectOption({ label: 'Fourth Year' });
  await page.locator('input[type=file]').setInputFiles(images[1]);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByText('Profile updated.').waitFor();
  await page.reload();
  await page.getByRole('heading', { name: 'Ananya S Nair' }).waitFor();
  await page.getByText('Fourth Year').first().waitFor();
  await shot(page, '11-profile');
});

await step('Settings: change password, then log out and log in with the new one', async () => {
  await page.goto(`${BASE}/settings`);
  await page.getByLabel('Current password').fill('Campus#2026');
  await page.getByLabel(/^New password\*?$/).fill('Campus#2027');
  await page.getByLabel('Confirm new password').fill('Campus#2027');
  await page.getByRole('button', { name: 'Update password' }).click();
  await page.getByText('Password changed').waitFor();
  await logoutUI(page);
  await login(page, 'ananya@coet.in', 'Campus#2027');
  await page.waitForURL(/dashboard/);
});

await step('Forgot password page (dev mode notice is shown honestly)', async () => {
  const { ctx, page: p } = await newCtx();
  await p.goto(`${BASE}/forgot-password`);
  await p.getByLabel('College email').fill('ananya@coet.in');
  await p.getByRole('button', { name: 'Send reset link' }).click();
  await p.getByText('Development mode: email is not configured').waitFor();
  await ctx.close();
});

await step('Admin: product overview; a seller-archived listing is not the admin\'s to restore', async () => {
  await admin.getByRole('link', { name: 'Products', exact: true }).click();
  await admin.getByText('Engineering Mathematics (Grewal, 44th ed.)').waitFor();
  await admin.getByRole('tab', { name: 'Archived' }).click();
  const row = admin.locator('li', { hasText: 'Casio fx-991ES' }).last(); // innermost list item
  await row.waitFor();
  assert(!(await row.getByRole('button', { name: 'Restore listing' }).count()), 'Restore only for admin-removed listings');
  await row.getByRole('link', { name: 'View', exact: true }).click();
  await admin.getByRole('heading', { name: /Casio/ }).waitFor();
  await shot(admin, '12-admin-products-view');
  // The seller reactivates their own archived listing.
  await page.goto(`${BASE}/my-listings?status=ARCHIVED`);
  await page.locator('article', { hasText: 'Casio fx-991ES' }).getByRole('button', { name: 'Reactivate' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Make Active' }).click();
  await page.getByText('Listing is active again.').waitFor();
});

await step('Admin: add a college domain in settings', async () => {
  await admin.getByRole('link', { name: 'Settings', exact: true }).click();
  await admin.getByPlaceholder('e.g. students.college.ac.in').fill('students.coet.in');
  await admin.getByRole('button', { name: 'Add domain' }).click();
  await admin.getByText('@students.coet.in').waitFor();
});

await step('Student cannot open admin pages (redirected)', async () => {
  await page.goto(`${BASE}/admin`);
  await page.waitForURL(/dashboard/);
});

// ═════════════ Stage 2: Module 3 (discovery & search) + Module 4 (buying, selling & exchange) ═════════════
let meera;
let purchaseRequestId;
const seeded = {};

await step('Third student (second college domain) registers and is approved', async () => {
  await admin.getByRole('link', { name: 'Verification', exact: true }).click();
  ({ page: meera } = await newCtx());
  await register(meera, { name: 'Meera Joseph', email: 'meera@students.coet.in' });
  await meera.waitForURL(/verification-status/);
  await admin.reload();
  await admin.locator('tr', { hasText: 'meera@students.coet.in' }).getByRole('button', { name: 'Approve' }).click();
  await admin.getByText('Meera Joseph has been approved.').waitFor();
  await meera.getByRole('button', { name: 'Check status' }).click();
  await meera.waitForURL(/dashboard/);
});

// More listings are created through the real REST API (the product form itself is tested above).
const apiSession = async (email, password) => {
  const ctx = await pwRequest.newContext({ baseURL: BASE });
  const r = await ctx.post('/api/auth/login', { data: { email, password } });
  assert(r.ok(), `API login ${email}: ${r.status()}`);
  return { ctx, auth: { Authorization: `Bearer ${(await r.json()).data.accessToken}` } };
};
let anaApi, meeraApi;
await step('Stage 2 setup: both students list more products (real API + DB)', async () => {
  anaApi = await apiSession('ananya@coet.in', 'Campus#2027');
  meeraApi = await apiSession('meera@students.coet.in', 'Campus#2026');
  const opts = (await (await anaApi.ctx.get('/api/meta/options')).json()).data;
  const cat = (name) => String(opts.categories.find((c) => c.name === name).id);
  const create = async (sess, key, f, img) => {
    const r = await sess.ctx.post('/api/products', {
      headers: sess.auth,
      multipart: { description: 'Well kept and fully working. Pickup on campus, any weekday after classes.', productAgeMonths: '6', ...f, images: { name: 'p.png', mimeType: 'image/png', buffer: images[img].buffer } },
    });
    assert(r.status() === 201, `create ${f.title}: ${r.status()} ${await r.text()}`);
    seeded[key] = (await r.json()).data.product;
  };
  await create(anaApi, 'ds', { title: 'Data Structures Textbook (Karumanchi)', categoryId: cat('Textbooks and Notes'), condition: 'GOOD', listingType: 'FOR_SALE', sellingPrice: '300', originalPrice: '650' }, 0);
  await create(anaApi, 'box', { title: 'Drawing Instruments Box', categoryId: cat('Engineering Tools'), condition: 'LIKE_NEW', listingType: 'FREE_DONATION' }, 1);
  await create(anaApi, 'fx82', { title: 'Casio fx-82MS Scientific Calculator', categoryId: cat('Electronics'), condition: 'GOOD', listingType: 'FOR_SALE', sellingPrice: '350' }, 2);
  await create(meeraApi, 'arduino', { title: 'Arduino Uno Starter Kit', categoryId: cat('Electronics'), condition: 'NEW', listingType: 'FOR_SALE', sellingPrice: '900' }, 0);
  await create(meeraApi, 'chair', { title: 'Hostel Study Chair', categoryId: cat('Furniture'), condition: 'USED', listingType: 'FOR_SALE', sellingPrice: '1200' }, 1);
});

await step('Module 3: marketplace home: hero, 9 category cards, live listings (own excluded)', async () => {
  await meera.goto(`${BASE}/marketplace`);
  await meera.getByRole('heading', { name: "Find What You Need. Sell What You Don't." }).waitFor();
  await meera.getByText('Explore affordable products listed by students in your college community.').waitFor();
  await meera.getByText('Data Structures Textbook (Karumanchi)').first().waitFor();
  assert((await meera.locator('main a[href^="/marketplace/categories/"]').count()) === 9, 'expected 9 category cards');
  const main = await meera.locator('main').innerText();
  assert(!main.includes('Arduino Uno Starter Kit'), 'own listing must not appear');
  assert(!main.includes('Engineering Mathematics (Grewal'), 'sold listing must not appear');
  assert(main.includes('4 items available'), 'available count');
  await shot(meera, '20-marketplace-home');
});

await step('Module 3: hero search (Enter key) → results page; no-results; clear', async () => {
  const box = meera.getByRole('main').getByLabel('Search products');
  await box.fill('data structures');
  await box.press('Enter');
  await meera.waitForURL(/\/marketplace\/search\?q=data/);
  await meera.getByTestId('result-count').getByText('1').waitFor();
  await meera.locator('article', { hasText: 'Data Structures Textbook' }).waitFor();
  await shot(meera, '21-search-results');
  const box2 = meera.getByRole('main').getByLabel('Search products');
  await box2.fill('unicorn hoverboard');
  await meera.getByRole('main').getByRole('button', { name: 'Search', exact: true }).click();
  await meera.getByText('No results for “unicorn hoverboard”').waitFor();
  await meera.getByRole('main').getByRole('button', { name: 'Clear search', exact: true }).click();
  await meera.getByText('What are you looking for?').waitFor();
});

await step('Module 3: browse, combined filters, active-filter chips, clear all', async () => {
  await meera.goto(`${BASE}/marketplace/browse`);
  await meera.getByTestId('result-count').getByText('4').waitFor();
  const form = meera.getByRole('form', { name: 'Product filters' });
  await form.getByLabel('Electronics').check();
  await form.getByLabel('Like New').check();
  await form.getByRole('button', { name: 'Apply Filters' }).click();
  await meera.waitForURL(/category=electronics.*condition=LIKE_NEW|condition=LIKE_NEW.*category=electronics/);
  await meera.getByTestId('result-count').getByText('1').waitFor();
  await meera.locator('article', { hasText: 'fx-991ES' }).waitFor();
  assert(await meera.getByRole('button', { name: 'Remove filter Electronics' }).isVisible(), 'chip for category');
  await shot(meera, '22-browse-filters');
  await meera.getByRole('button', { name: 'Remove filter Like New' }).click();
  await meera.getByTestId('result-count').getByText('2').waitFor(); // both calculators (Arduino is mine)
  await form.getByLabel('Maximum price').fill('100');
  await form.getByRole('button', { name: 'Apply Filters' }).click();
  await meera.getByText('No products match these filters').waitFor();
  await form.getByRole('button', { name: 'Clear All Filters' }).click();
  await meera.getByTestId('result-count').getByText('4').waitFor();
});

await step('Module 3: server-side sorting by price and date', async () => {
  const first = async () => (await meera.locator('main article').first().innerText());
  await meera.getByLabel('Sort products').selectOption('price_desc');
  await meera.waitForURL(/sort=price_desc/);
  await meera.waitForFunction(() => document.querySelector('main article')?.innerText.includes('fx-82MS'));
  await meera.getByLabel('Sort products').selectOption('price_asc');
  await meera.waitForFunction(() => document.querySelector('main article')?.innerText.includes('Drawing Instruments'));
  assert((await first()).includes('FREE'), 'free item first when sorting low→high');
  await meera.getByLabel('Sort products').selectOption('oldest');
  await meera.waitForFunction(() => document.querySelector('main article')?.innerText.includes('fx-991ES'));
  await meera.getByLabel('Sort products').selectOption('newest');
  await meera.waitForFunction(() => document.querySelector('main article')?.innerText.includes('fx-82MS'));
});

await step('Module 3: categories page → category products page', async () => {
  await meera.getByRole('link', { name: 'Categories', exact: true }).click();
  await meera.waitForURL(/\/marketplace\/categories$/);
  await meera.getByRole('main').getByRole('link', { name: /Textbooks and Notes/ }).click();
  await meera.waitForURL(/categories\/textbooks-notes/);
  await meera.getByRole('heading', { name: 'Textbooks and Notes' }).waitFor();
  await meera.getByTestId('result-count').getByText('1').waitFor();
});

await step('Module 3: product details: full info, seller, availability, similar products', async () => {
  await meera.goto(`${BASE}/products/${seeded.fx82.id}`);
  await meera.getByRole('heading', { name: 'Casio fx-82MS Scientific Calculator' }).waitFor();
  for (const t of ['Ananya S Nair', 'Availability', 'Available', 'Product age', 'Similar products']) await meera.getByText(t, { exact: true }).first().waitFor();
  await meera.getByText('Computer Science Engineering · Fourth Year').waitFor();
  await meera.locator('section', { hasText: 'Similar products' }).locator('article', { hasText: 'fx-991ES' }).waitFor();
  assert(await meera.getByRole('button', { name: 'Request to Purchase' }).isVisible(), 'purchase button');
  assert(!(await meera.getByRole('button', { name: 'Mark as Sold' }).count()), 'no owner actions for non-owner');
  await shot(meera, '23-product-details-buyer');
  await meera.goto(`${BASE}/products/${seeded.fx82.id}/edit`);
  await meera.getByText("You can't edit this listing").waitFor();
});

await step('Module 4: purchase request with a message', async () => {
  await meera.goto(`${BASE}/products/${seeded.ds.id}`);
  await meera.getByRole('button', { name: 'Request to Purchase' }).click();
  const dlg = meera.getByRole('dialog', { name: 'Request to purchase' });
  await dlg.getByText('No payment happens online').waitFor();
  await dlg.getByLabel('Message to the seller').fill('Can I collect it tomorrow at 4 pm near the library?');
  await shot(meera, '24-purchase-dialog', false);
  await dlg.getByRole('button', { name: 'Send purchase request' }).click();
  await meera.getByText('Purchase request sent to the seller.').waitFor();
  await meera.getByText('You sent a purchase request').waitFor();
  await meera.reload();
  await meera.getByRole('link', { name: 'View your request' }).waitFor();
  assert(!(await meera.getByRole('button', { name: 'Request to Purchase' }).count()), 'no second request button');
  const dup = await meeraApi.ctx.post('/api/requests/purchase', { headers: meeraApi.auth, data: { productId: seeded.ds.id } });
  assert(dup.status() === 409, `duplicate should be 409, got ${dup.status()}`);
});

await step('Module 4: exchange request offering one of my own products', async () => {
  await meera.goto(`${BASE}/marketplace/search?q=fx-991`);
  await meera.locator('article', { hasText: 'fx-991ES' }).getByRole('link', { name: 'View details' }).click();
  await meera.getByRole('button', { name: 'Request Exchange' }).click();
  const dlg = meera.getByRole('dialog', { name: 'Request exchange' });
  await dlg.getByText('Hostel Study Chair').waitFor();
  assert(await dlg.getByRole('button', { name: 'Send exchange request' }).isDisabled(), 'disabled until a product is chosen');
  await dlg.getByText('Arduino Uno Starter Kit').click();
  await dlg.getByText('You offer: Arduino Uno Starter Kit').waitFor();
  await shot(meera, '25-exchange-dialog', false);
  await dlg.getByRole('button', { name: 'Send exchange request' }).click();
  await meera.getByText('Exchange request sent to the seller.').waitFor();
});

await step('Module 4: donation request', async () => {
  await meera.goto(`${BASE}/products/${seeded.box.id}`);
  await meera.getByRole('button', { name: 'Request Donation' }).click();
  const dlg = meera.getByRole('dialog', { name: 'Request donation' });
  await dlg.getByLabel('Message to the seller').fill('I need it for my engineering graphics lab.');
  await dlg.getByRole('button', { name: 'Send donation request' }).click();
  await meera.getByText('Donation request sent to the donor.').waitFor();
});

await step('Module 4: owner cannot request own product (UI + API)', async () => {
  await page.goto(`${BASE}/products/${seeded.ds.id}`);
  await page.getByRole('button', { name: 'Mark as Sold' }).waitFor();
  assert(!(await page.getByRole('button', { name: 'Request to Purchase' }).count()), 'no request button for owner');
  await page.getByRole('link', { name: /1 open request for this listing/ }).waitFor();
  const self = await anaApi.ctx.post('/api/requests/purchase', { headers: anaApi.auth, data: { productId: seeded.ds.id } });
  assert(self.status() === 403, `self purchase should be 403, got ${self.status()}`);
});

await step('Module 4: seller sees Incoming Requests (badge, tabs, requester details)', async () => {
  await page.goto(`${BASE}/dashboard`);
  await page.getByRole('link', { name: /Incoming Requests\s*3/ }).first().waitFor();
  await page.getByRole('link', { name: /Incoming Requests/ }).first().click();
  await page.waitForURL(/requests\/incoming/);
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=request-card]').length === 3);
  await page.getByText('Meera Joseph').first().waitFor();
  await page.getByText('Can I collect it tomorrow at 4 pm near the library?').waitFor();
  await shot(page, '26-incoming-requests');
  await page.getByRole('tab', { name: /Exchange Requests/ }).click();
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=request-card]').length === 1);
  await page.getByText('Offers: Arduino Uno Starter Kit').waitFor();
  await page.getByRole('tab', { name: /All Requests/ }).click();
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=request-card]').length === 3);
});

const card = (p, text) => p.locator('[data-testid=request-card]', { hasText: text });
await step('Module 4: seller accepts purchase + exchange, rejects donation with a reason', async () => {
  await card(page, 'Data Structures').getByRole('button', { name: 'Accept' }).click();
  let dlg = page.getByRole('dialog');
  await dlg.getByLabel('Reply to the requester (optional)').fill('Sure! Library entrance, 4 pm.');
  await dlg.getByRole('button', { name: 'Accept request' }).click();
  await page.getByText('Request accepted.').first().waitFor();
  await card(page, 'Drawing Instruments').getByRole('button', { name: 'Reject' }).click();
  dlg = page.getByRole('dialog');
  await dlg.getByLabel('Reason (optional)').fill('Sorry, already promised to my junior.');
  await dlg.getByRole('button', { name: 'Reject', exact: true }).click();
  await page.getByText('Request rejected.').waitFor();
  await card(page, 'fx-991ES').getByRole('button', { name: 'Accept' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Accept request' }).click();
  await card(page, 'fx-991ES').getByText('Accepted', { exact: true }).waitFor();
  await card(page, 'Drawing Instruments').getByText('Rejected', { exact: true }).waitFor();
});

await step('Module 4: buyer sees statuses, seller reply and contact details after acceptance', async () => {
  await meera.goto(`${BASE}/requests/mine`);
  await card(meera, 'Data Structures').getByText('Accepted', { exact: true }).waitFor();
  await card(meera, 'Data Structures').getByText('Sure! Library entrance, 4 pm.').waitFor();
  await card(meera, 'Drawing Instruments').getByText('Rejected', { exact: true }).waitFor();
  await shot(meera, '27-my-requests');
  await card(meera, 'Data Structures').getByRole('link', { name: 'View Details' }).click();
  await meera.waitForURL(/\/requests\/[0-9a-f-]{36}$/);
  purchaseRequestId = meera.url().split('/').pop();
  await meera.getByText('Request ID').waitFor();
  await meera.getByRole('link', { name: 'ananya@coet.in' }).waitFor();
  await meera.getByText('Agreed price (at request time)').waitFor();
});

await step('Module 4: handover needs BOTH confirmations → completed, product SOLD', async () => {
  await meera.getByRole('button', { name: 'Confirm handover' }).click();
  await meera.getByRole('dialog').getByRole('button', { name: 'Yes, confirm handover' }).click();
  await meera.getByText('You confirmed the handover. Waiting for the other person to confirm.').waitFor();
  assert(!(await meera.getByRole('button', { name: 'Confirm handover' }).count()), 'cannot confirm twice');
  assert(!(await meera.getByRole('button', { name: 'Call off deal' }).count()), 'cannot call off after confirming');
  await page.goto(`${BASE}/requests/${purchaseRequestId}`);
  await page.getByRole('button', { name: 'Confirm handover' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Yes, confirm handover' }).click();
  await page.getByText('Transaction completed!').waitFor();
  await page.getByText('Both of you confirmed the handover').waitFor();
  await shot(page, '28-request-completed');
  await meera.goto(`${BASE}/products/${seeded.ds.id}`);
  await meera.getByText('This item was marked as sold').waitFor();
  await meera.getByRole('button', { name: 'No longer available' }).waitFor();
});

await step('Module 4: exchange completed from request cards → both products EXCHANGED', async () => {
  await page.goto(`${BASE}/requests/incoming`);
  await card(page, 'fx-991ES').getByRole('button', { name: 'Confirm handover' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Yes, confirm handover' }).click();
  await page.getByText('Waiting for the other person to confirm.').first().waitFor();
  await meera.goto(`${BASE}/requests/mine`);
  await card(meera, 'fx-991ES').getByRole('button', { name: 'Confirm handover' }).click();
  await meera.getByRole('dialog').getByRole('button', { name: 'Yes, confirm handover' }).click();
  await meera.getByText('Transaction completed!').waitFor();
  await meera.goto(`${BASE}/my-listings?status=EXCHANGED`);
  await meera.locator('article', { hasText: 'Arduino Uno Starter Kit' }).waitFor();
  await page.goto(`${BASE}/my-listings?status=EXCHANGED`);
  await page.locator('article', { hasText: 'fx-991ES' }).waitFor();
});

await step('Module 4: requester cancels a pending request', async () => {
  await page.goto(`${BASE}/marketplace/search?q=study%20chair`);
  await page.locator('article', { hasText: 'Hostel Study Chair' }).getByRole('link', { name: 'View details' }).click();
  await page.getByRole('button', { name: 'Request to Purchase' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Send purchase request' }).click();
  await page.getByText('Purchase request sent to the seller.').waitFor();
  await page.goto(`${BASE}/requests/mine`);
  await card(page, 'Hostel Study Chair').getByRole('button', { name: 'Cancel request' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel request' }).click();
  await page.getByText('Request cancelled.').waitFor();
  await card(page, 'Hostel Study Chair').getByText('Cancelled', { exact: true }).waitFor();
});

await step('Module 4: transaction history for both participants', async () => {
  await meera.goto(`${BASE}/transactions`);
  await meera.waitForFunction(() => document.querySelectorAll('[data-testid=transaction-card]').length === 2);
  const t = await meera.locator('main').innerText();
  assert(/You were the buyer/i.test(t) && /requested exchange/i.test(t), 'buyer-side roles');
  await shot(meera, '29-transaction-history');
  await page.goto(`${BASE}/transactions`);
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=transaction-card]').length === 2);
  assert(/You were the seller/i.test(await page.locator('main').innerText()), 'seller-side role');
  await page.getByRole('tab', { name: 'Bought / received' }).click();
  await page.getByText('No completed transactions yet').waitFor();
});

await step('Module 4: dashboard trading stats and a non-participant request link', async () => {
  await page.goto(`${BASE}/dashboard`);
  await page.locator('a', { hasText: 'Completed transactions' }).getByText('2', { exact: true }).waitFor();
  await meera.goto(`${BASE}/requests/00000000-0000-4000-8000-000000000000`);
  await meera.getByText('Request not available').waitFor();
});

// ── Stage 3: Module 5 (real-time chat) + Module 6 (AI) ──
let chatUrl;
await step('Stage 3 setup: Meera lists a drafter (real API)', async () => {
  const opts = (await (await meeraApi.ctx.get('/api/meta/options')).json()).data;
  const r = await meeraApi.ctx.post('/api/products', {
    headers: meeraApi.auth,
    multipart: {
      title: 'Mini Drafter for Engineering Graphics', description: 'Omega mini drafter, smooth scales, used for one semester of EG.',
      categoryId: String(opts.categories.find((c) => c.name === 'Engineering Tools').id), condition: 'LIKE_NEW', listingType: 'FOR_SALE',
      sellingPrice: '450', originalPrice: '900', productAgeMonths: '8', images: { name: 'p.png', mimeType: 'image/png', buffer: images[2].buffer },
    },
  });
  assert(r.status() === 201, `create drafter: ${r.status()}`);
  seeded.drafter = (await r.json()).data.product;
  const r2 = await meeraApi.ctx.post('/api/products', {
    headers: meeraApi.auth,
    multipart: {
      title: 'Casio fx-991EX Scientific Calculator', description: 'Classwiz scientific calculator, exam approved, with cover. Works perfectly.',
      categoryId: String(opts.categories.find((c) => c.name === 'Electronics').id), condition: 'GOOD', listingType: 'FOR_SALE',
      sellingPrice: '800', originalPrice: '1300', productAgeMonths: '14', images: { name: 'p.png', mimeType: 'image/png', buffer: images[0].buffer },
    },
  });
  assert(r2.status() === 201, `create calculator: ${r2.status()}`);
});

await step('Module 5: Contact Seller opens a product-linked chat', async () => {
  await meera.goto(`${BASE}/messages`); // Meera is online and watching her inbox
  await meera.getByRole('heading', { name: 'Messages', exact: true }).waitFor();
  await page.goto(`${BASE}/products/${seeded.drafter.id}`);
  await page.getByRole('button', { name: 'Contact Seller' }).click();
  await page.waitForURL(/\/messages\/[0-9a-f-]{36}$/);
  chatUrl = page.url();
  await page.getByTestId('chat-partner-name').filter({ hasText: 'Meera Joseph' }).waitFor();
  await page.getByRole('link', { name: /Mini Drafter for Engineering Graphics/ }).first().waitFor();
  await page.getByText('Start the conversation').waitFor();
  // Same product again → same conversation (no duplicates).
  await page.goto(`${BASE}/products/${seeded.drafter.id}`);
  await page.getByRole('button', { name: 'Contact Seller' }).click();
  await page.waitForURL(chatUrl);
});

await step('Module 5: real-time delivery, unread badge, typing indicator and read receipt (no refresh)', async () => {
  await page.getByLabel('Type a message').fill('Hi Meera! Is the drafter still available? <b>not bold</b>');
  await page.getByLabel('Type a message').press('Enter');
  await page.locator('[data-testid=message][data-mine=true]', { hasText: 'Is the drafter still available?' }).waitFor();
  // Meera's open inbox updates live: conversation card + unread count + sidebar badge.
  const conv = meera.getByTestId('conversation-card').filter({ hasText: 'Ananya' });
  await conv.getByLabel('1 unread').waitFor();
  await meera.getByRole('link', { name: /Messages/ }).getByLabel('1 unread conversations').waitFor();
  await conv.click();
  const incoming = meera.locator('[data-testid=message][data-mine=false]', { hasText: 'Is the drafter still available?' });
  await incoming.waitFor();
  assert((await incoming.innerHTML()).includes('&lt;b&gt;not bold&lt;/b&gt;'), 'HTML must be shown as text, not rendered');
  // Read receipt reaches Ananya live.
  await page.getByText('Seen', { exact: true }).waitFor();
  // Typing indicator.
  await meera.getByLabel('Type a message').pressSequentially('Yes, it is', { delay: 30 });
  await page.getByText('Meera is typing…').waitFor();
  await meera.getByLabel('Type a message').press('Enter');
  await page.locator('[data-testid=message][data-mine=false]', { hasText: 'Yes, it is' }).waitFor();
  await page.getByText('Meera is typing…').waitFor({ state: 'hidden' });
  await shot(page, '30-chat-buyer', false);
  await shot(meera, '31-chat-seller', false);
});

await step('Module 5: messages persist in PostgreSQL (reload) and outsiders are blocked', async () => {
  await page.reload();
  await page.locator('[data-testid=message]', { hasText: 'Is the drafter still available?' }).waitFor();
  await page.locator('[data-testid=message]', { hasText: 'Yes, it is' }).waitFor();
  const id = chatUrl.split('/').pop();
  const ana = await (await anaApi.ctx.get(`/api/conversations/${id}/messages`, { headers: anaApi.auth })).json();
  assert(ana.data.messages.length === 2, `stored messages: ${ana.data.messages.length}`);
  const fake = await meeraApi.ctx.get('/api/conversations/00000000-0000-4000-8000-000000000000', { headers: meeraApi.auth });
  assert(fake.status() === 404, `unknown conversation → ${fake.status()}`);
  await page.goto(`${BASE}/messages/00000000-0000-4000-8000-000000000000`);
  await page.getByText('This conversation does not exist.').waitFor();
});

await step('Module 5: offline recipient receives the message when back; conversation search', async () => {
  await meera.close(); // Meera goes offline
  await page.goto(chatUrl);
  await page.getByLabel('Type a message').fill('Can we meet at the library at 4 pm?');
  await page.getByRole('button', { name: 'Send message' }).click();
  await page.locator('[data-testid=message][data-mine=true]', { hasText: 'library at 4 pm' }).getByLabel('Sent').waitFor();
  ({ page: meera } = await newCtx());
  await login(meera, 'meera@students.coet.in');
  await meera.waitForURL(/dashboard/);
  await meera.getByRole('link', { name: /Messages/ }).getByLabel('1 unread conversations').waitFor();
  await meera.goto(`${BASE}/messages`);
  await meera.getByLabel('Search conversations').fill('drafter');
  await meera.getByTestId('conversation-card').filter({ hasText: 'Ananya' }).click();
  await meera.locator('[data-testid=message]', { hasText: 'library at 4 pm' }).waitFor();
  await meera.getByLabel('Search conversations').fill('nobody-matches-this');
  await meera.getByText('No conversations match your search').waitFor();
});

await step('Module 5: request-linked chat from a request page (status stays in Module 4)', async () => {
  await meera.goto(`${BASE}/requests/${purchaseRequestId}`);
  await meera.getByRole('button', { name: /Message Ananya/ }).click();
  await meera.waitForURL(/\/messages\//);
  await meera.getByRole('link', { name: /Purchase request · Completed/ }).waitFor();
  await meera.getByLabel('Type a message').fill('Thanks for the textbook!');
  await meera.getByLabel('Type a message').press('Enter');
  await meera.locator('[data-testid=message][data-mine=true]', { hasText: 'Thanks for the textbook!' }).waitFor();
});

await step('Module 6: AI Smart Price Assistant → real model prediction, applied only on click', async () => {
  await page.goto(`${BASE}/products/new`);
  const assistant = page.getByTestId('ai-price-assistant');
  await assistant.getByText('AI Smart Price Assistant').waitFor();
  await assistant.getByLabel(/Original price/).fill('1500');
  await assistant.getByLabel(/Product age \(months\)/).fill('18');
  await assistant.getByLabel(/Product condition/).selectOption('GOOD');
  await assistant.getByLabel(/Product category/).selectOption({ label: 'Electronics' });
  await assistant.getByRole('button', { name: 'Generate AI Suggested Price' }).click();
  const priceText = await page.getByTestId('ai-suggested-price').innerText();
  const shown = Number(priceText.replace(/[^\d]/g, ''));
  // Same input straight to the API: the UI shows exactly what the trained model returned.
  const opts = (await (await anaApi.ctx.get('/api/meta/options')).json()).data;
  const api = await (await anaApi.ctx.post('/api/ai/predict-price', {
    headers: anaApi.auth,
    data: { originalPrice: 1500, productAgeMonths: 18, condition: 'GOOD', categoryId: opts.categories.find((c) => c.name === 'Electronics').id },
  })).json();
  assert(api.success && api.data.prediction.predictedPrice === shown, `UI ${shown} vs API ${JSON.stringify(api.data)}`);
  assert(shown > 0 && shown < 1500, `sensible price ${shown}`);
  assert((await page.locator('#sellingPrice').inputValue()) === '', 'selling price is NOT overwritten automatically');
  await page.getByText(/AI predictions are estimates/).waitFor();
  await page.getByRole('button', { name: 'Use Suggested Price' }).click();
  assert((await page.locator('#sellingPrice').inputValue()) === String(shown), 'applied after explicit click');
  await page.getByRole('button', { name: 'Suggested price applied' }).waitFor();
  await shot(page, '32-ai-price-assistant');
  await page.getByRole('button', { name: 'Enter My Own Price' }).click();
  assert(await page.locator('#sellingPrice').evaluate((el) => el === document.activeElement), 'own price field focused');
});

await step('Module 6: Recommended For You is personalised from activity; own listings never shown', async () => {
  await page.goto(`${BASE}/products/${seeded.arduino.id}`); // view an electronics item
  await page.getByRole('heading', { name: 'Arduino Uno Starter Kit' }).waitFor();
  await page.goto(`${BASE}/marketplace/recommended`);
  await page.getByText('Personalised · AI').waitFor({ timeout: 15000 });
  const cards = page.getByTestId('recommended-card');
  await cards.first().waitFor();
  const text = await page.getByTestId('recommended-section').innerText();
  assert(text.includes('Casio fx-991EX Scientific Calculator'), 'calculator recommended after searching for calculators');
  const own = (await (await anaApi.ctx.get('/api/products/my-listings?limit=50', { headers: anaApi.auth })).json()).data.products.map((p) => p.title);
  for (const t of own) assert(!text.includes(t), `own listing recommended: ${t}`);
  await page.getByTestId('popular-section').getByText('Not personalised').waitFor();
  await shot(page, '33-recommendations');
  await page.goto(`${BASE}/marketplace`);
  await page.getByTestId('recommended-section').getByText('Recommended For You').waitFor();
});

await step('Module 6: a brand-new student is told to explore; popular listings are labelled', async () => {
  const opts = (await (await anaApi.ctx.get('/api/meta/options')).json()).data;
  const reg = await (await pwRequest.newContext({ baseURL: BASE })).post('/api/auth/register', {
    data: { fullName: 'Kiran Varma', email: 'kiran.new@coet.in', password: 'Campus#2028', confirmPassword: 'Campus#2028', departmentId: opts.departments[0].id, academicYear: 'FIRST_YEAR' },
  });
  assert(reg.status() === 201, `register: ${reg.status()} ${await reg.text()}`);
  const adminApi = await pwRequest.newContext({ baseURL: BASE });
  const al = await adminApi.post('/api/admin/login', { data: { email: env.ADMIN_EMAIL, password: NEW_ADMIN_PW } });
  const adminAuth = { Authorization: `Bearer ${(await al.json()).data.accessToken}` };
  const rahulId = (await reg.json()).data.user.id;
  assert((await adminApi.patch(`/api/admin/students/${rahulId}/approve`, { headers: adminAuth })).ok(), 'approve');
  const { ctx, page: r } = await newCtx();
  await login(r, 'kiran.new@coet.in', 'Campus#2028');
  await r.waitForURL(/dashboard/);
  await r.getByText('Explore products to receive more personalized recommendations.').waitFor();
  await r.getByTestId('popular-section').getByText('Popular in Your Campus').waitFor();
  await r.getByTestId('popular-card').first().waitFor();
  assert(!(await r.getByText('Personalised · AI').count()), 'must not claim personalisation');
  await shot(r, '34-new-student-dashboard');
  await ctx.close();
});

// ── Stage 4: Module 7 (admin & trust) + Module 8 (reviews, notifications, analytics) ──
// Fresh API sessions (access tokens from Stage 2 may have expired by now).
meeraApi = await apiSession('meera@students.coet.in', 'Campus#2026');
anaApi = await apiSession('ananya@coet.in', 'Campus#2027');
const meeraId = (await (await meeraApi.ctx.get('/api/auth/me', { headers: meeraApi.auth })).json()).data.user.id;
const ananyaId = (await (await anaApi.ctx.get('/api/auth/me', { headers: anaApi.auth })).json()).data.user.id;

await step('Module 8: notifications from earlier deals were stored; bell dropdown, list, mark all read', async () => {
  await page.goto(`${BASE}/dashboard`);
  await page.getByTestId('notification-badge').waitFor();
  await page.getByTestId('notification-bell').click();
  const dd = page.getByRole('dialog', { name: 'Latest notifications' });
  await dd.getByTestId('notification').first().waitFor();
  await shot(page, '35-notification-bell', false);
  await dd.getByRole('link', { name: 'View all' }).click();
  await page.waitForURL(/\/notifications$/);
  await page.getByTestId('notification').first().waitFor();
  const text = await page.locator('main').innerText();
  assert(/New purchase request/.test(text), 'purchase request notification stored');
  assert(/Transaction completed/.test(text), 'completed-deal notification stored');
  assert(/New exchange offer/.test(text), 'exchange offer notification stored');
  await page.getByRole('button', { name: 'Mark all as read' }).click();
  await page.getByText('All notifications marked as read.').waitFor();
  await page.waitForFunction(() => !document.querySelector('[data-testid=notification-badge]'));
  await shot(page, '36-notifications');
});

await step('Module 8: a new purchase request notifies the seller live (Socket.IO, no refresh)', async () => {
  await page.goto(`${BASE}/dashboard`);
  await page.getByTestId('dash-notifications').getByText('0', { exact: true }).waitFor();
  const r = await meeraApi.ctx.post('/api/requests/purchase', { headers: meeraApi.auth, data: { productId: seeded.fx82.id, message: 'Is the calculator still available?' } });
  assert(r.status() === 201, `purchase fx82: ${r.status()} ${await r.text()}`);
  await page.getByTestId('notification-badge').getByText('1', { exact: true }).waitFor();
  await page.getByText('New purchase request', { exact: true }).first().waitFor(); // live toast
});

await step('Module 8: buyer and seller review each other after the completed purchase', async () => {
  await meera.goto(`${BASE}/requests/${purchaseRequestId}`);
  const panel = meera.getByTestId('transaction-reviews');
  await panel.getByRole('button', { name: 'Leave a review' }).click();
  const dlg = meera.getByRole('dialog', { name: /Review Ananya/ });
  await dlg.getByRole('button', { name: 'Post review' }).click();
  await dlg.getByText('Choose a rating from 1 to 5 stars.').waitFor(); // client validation
  await dlg.locator('label', { has: meera.getByRole('radio', { name: '5 stars' }) }).click();
  await dlg.getByLabel(/Your review/).fill('Book was exactly as described and the handover at the library was quick.');
  await shot(meera, '37-review-dialog', false);
  await dlg.getByRole('button', { name: 'Post review' }).click();
  await meera.getByText('Thank you for your review.').waitFor();
  await panel.getByText('Your review of Ananya').waitFor();

  await page.goto(`${BASE}/reviews`);
  await page.getByTestId('pending-review').filter({ hasText: 'Data Structures' }).getByRole('button', { name: /Review Meera/ }).click();
  const d2 = page.getByRole('dialog', { name: /Review Meera/ });
  await d2.locator('label', { has: page.getByRole('radio', { name: '4 stars' }) }).click();
  await d2.getByRole('button', { name: 'Post review' }).click();
  await page.getByText('Thank you for your review.').waitFor();
  await page.getByRole('tab', { name: 'About me' }).click();
  await page.getByText('Book was exactly as described').waitFor();
  await page.getByTestId('rating-summary').getByText('5.0').first().waitFor();
  await shot(page, '38-my-reviews');
  const dup = await meeraApi.ctx.post('/api/reviews', { headers: meeraApi.auth, data: { transactionId: purchaseRequestId, rating: 1 } });
  assert(dup.status() === 409, `duplicate review must be refused: ${dup.status()}`);
  const rejected = (await (await meeraApi.ctx.get('/api/requests/my-requests?status=REJECTED', { headers: meeraApi.auth })).json()).data.requests[0];
  assert(rejected, 'Meera has a rejected donation request');
  const bad = await meeraApi.ctx.post('/api/reviews', { headers: meeraApi.auth, data: { transactionId: rejected.id, rating: 3 } });
  assert(bad.status() === 409, `review of a non-completed request refused: ${bad.status()}`);
});

await step('Module 8: seller rating on the product page and public profile (no contact details)', async () => {
  await meera.goto(`${BASE}/products/${seeded.box.id}`);
  const card = meera.getByTestId('seller-card');
  await card.getByTestId('rating-summary').getByText('5.0').waitFor();
  await card.getByRole('link', { name: 'Profile & reviews' }).click();
  await meera.waitForURL(new RegExp(`/users/${ananyaId}$`));
  await meera.getByText('Book was exactly as described').waitFor();
  const main = await meera.locator('main').innerText();
  assert(!main.includes('ananya@coet.in'), 'public profile must not show the email');
  assert(!(await meera.getByRole('button', { name: 'Report student' }).isDisabled()), 'report button available');
  await shot(meera, '39-public-profile');
});

await step('Module 7: a student reports a listing; a duplicate report is refused', async () => {
  await meera.goto(`${BASE}/products/${seeded.fx82.id}`);
  await meera.getByRole('button', { name: 'Report this listing' }).click();
  const dlg = meera.getByRole('dialog', { name: 'Report this listing' });
  await dlg.getByRole('button', { name: 'Submit report' }).click();
  await dlg.getByText('Choose what is wrong.').waitFor();
  await dlg.getByLabel(/What is wrong/).selectOption('FRAUD_OR_SCAM');
  await dlg.getByLabel(/Details/).fill('The seller asked me to pay in advance by UPI before meeting, which is against the rules.');
  await shot(meera, '40-report-dialog', false);
  await dlg.getByRole('button', { name: 'Submit report' }).click();
  await meera.getByText('Thank you. Your report was sent to the College Bazaar administrators.').waitFor();
  await meera.getByRole('button', { name: 'Report this listing' }).click();
  await dlg.getByLabel(/What is wrong/).selectOption('SPAM');
  await dlg.getByLabel(/Details/).fill('Reporting the same listing again to test duplicates.');
  await dlg.getByRole('button', { name: 'Submit report' }).click();
  await dlg.getByText('You already reported this and it is still being reviewed.').waitFor();
  await dlg.getByRole('button', { name: 'Cancel' }).click();
  await meera.goto(`${BASE}/reports`);
  await meera.getByTestId('my-report').getByText('Submitted', { exact: true }).waitFor();
});

await step('Module 7: admin dashboard shows the open report; report review → resolve with "Remove the listing"', async () => {
  await admin.goto(`${BASE}/admin`);
  await admin.getByTestId('stat-open-reports').getByText('1', { exact: true }).waitFor();
  await admin.getByTestId('recent-activity').waitFor();
  await shot(admin, '41-admin-dashboard-stage4');
  await admin.goto(`${BASE}/admin/reports`);
  await admin.locator('a[href^="/admin/reports/"]', { hasText: 'Casio fx-82MS' }).click();
  await admin.waitForURL(/\/admin\/reports\/[0-9a-f-]{36}$/);
  await admin.getByRole('button', { name: 'Start review' }).click();
  await admin.getByText('Report marked as under review.').waitFor();
  await admin.getByLabel('Internal notes').fill('Seller asked for advance UPI payment. Checked chat history.');
  await admin.getByRole('button', { name: 'Save notes' }).click();
  await admin.getByText('Notes saved.').waitFor();
  await admin.getByText('Remove the listing', { exact: true }).click();
  await admin.getByLabel(/Resolution \(shown to the reporter\)/).fill('We removed the listing: asking for advance payment breaks the marketplace rules.');
  await admin.getByLabel(/Reason for the action/).fill('Asking buyers for advance UPI payment is not allowed.');
  await shot(admin, '42-admin-report-details');
  await admin.getByRole('button', { name: 'Resolve report' }).click();
  await admin.getByRole('dialog').getByRole('button', { name: 'Apply action and resolve' }).click();
  await admin.getByText('Report resolved. The reporter has been notified.').waitFor();
});

await step('Module 7/8: reporter sees the outcome; seller is told and cannot restore; open request cancelled', async () => {
  await meera.goto(`${BASE}/reports`);
  const rep = meera.getByTestId('my-report').first();
  await rep.getByText('Resolved', { exact: true }).waitFor();
  await rep.getByText(/We removed the listing/).waitFor();
  await shot(meera, '43-my-reports');
  await meera.goto(`${BASE}/requests/mine`);
  await card(meera, 'fx-82MS').getByText('Cancelled', { exact: true }).waitFor();
  await page.goto(`${BASE}/notifications`);
  await page.getByTestId('notification').filter({ hasText: 'Asking buyers for advance UPI payment' }).waitFor();
  await page.goto(`${BASE}/products/${seeded.fx82.id}`);
  await page.getByText('Removed by an administrator').waitFor();
  const r = await anaApi.ctx.patch(`/api/products/${seeded.fx82.id}/status`, { headers: anaApi.auth, data: { status: 'ACTIVE' } });
  assert(r.status() === 403, `seller restore must be refused: ${r.status()}`);
  const browse = await meeraApi.ctx.get(`/api/marketplace/products/${seeded.fx82.id}`, { headers: meeraApi.auth });
  assert(browse.status() === 404, 'removed listing hidden from the marketplace');
});

await step('Module 7: admin restores the removed listing from Product Moderation', async () => {
  await admin.goto(`${BASE}/admin/products?removed=true`);
  const row = admin.locator('li', { hasText: 'Casio fx-82MS' }).last();
  await row.getByRole('button', { name: 'Restore listing' }).click();
  await admin.getByRole('dialog').getByLabel(/Note to the seller/).fill('The seller confirmed cash on handover only.');
  await admin.getByRole('dialog').getByRole('button', { name: 'Restore listing' }).click();
  await admin.getByText('Listing restored.').waitFor();
  const browse = await meeraApi.ctx.get(`/api/marketplace/products/${seeded.fx82.id}`, { headers: meeraApi.auth });
  assert(browse.status() === 200, 'restored listing visible again');
});

await step('Module 7: admin suspends a student → live lock-out, listings hidden; reactivation restores access', async () => {
  await meera.goto(`${BASE}/dashboard`);
  await meera.getByTestId('notification-bell').waitFor();
  await admin.goto(`${BASE}/admin/students/${meeraId}`);
  await admin.getByRole('heading', { name: 'Meera Joseph' }).waitFor();
  await shot(admin, '44-admin-student-details');
  await admin.getByRole('button', { name: 'Suspend account' }).click();
  const dlg = admin.getByRole('dialog');
  await dlg.getByLabel(/Suspension reason/).fill('Repeated spam listings reported by students.');
  await dlg.getByRole('button', { name: 'Suspend account' }).click();
  await admin.getByText("Meera Joseph's account has been suspended.").waitFor();
  // Meera's open tab is moved to the suspension page by the socket event (no refresh).
  await meera.waitForURL(/account-suspended/);
  await meera.getByTestId('suspension-reason').getByText('Repeated spam listings reported by students.').waitFor();
  await shot(meera, '45-account-suspended');
  const blocked = await meeraApi.ctx.get('/api/products/my-listings', { headers: meeraApi.auth });
  assert(blocked.status() === 403 && (await blocked.json()).error.code === 'ACCOUNT_SUSPENDED', 'suspended student blocked by the API');
  const hidden = await anaApi.ctx.get(`/api/marketplace/products/${seeded.chair.id}`, { headers: anaApi.auth });
  assert(hidden.status() === 404, 'suspended seller\'s listings hidden');
  // Reactivate.
  await admin.getByRole('button', { name: 'Reactivate account' }).click();
  await admin.getByRole('dialog').getByRole('button', { name: 'Reactivate account' }).click();
  await admin.getByText("Meera Joseph's account is active again.").waitFor();
  await meera.goto(`${BASE}/dashboard`);
  await meera.waitForURL(/\/dashboard$/);
  const visible = await anaApi.ctx.get(`/api/marketplace/products/${seeded.chair.id}`, { headers: anaApi.auth });
  assert(visible.status() === 200, 'listings visible again after reactivation');
});

await step('Module 8: admin removes a review (with reason) → rating recalculated', async () => {
  await admin.goto(`${BASE}/admin/reviews`);
  await shot(admin, '46-admin-reviews');
  const before = (await (await meeraApi.ctx.get(`/api/reviews/user/${meeraId}`, { headers: meeraApi.auth })).json()).data.summary.count;
  // The 4-star review Ananya wrote about Meera.
  const target = admin.locator('li', { hasText: 'Meera Joseph' }).filter({ has: admin.getByRole('button', { name: 'Remove review' }) }).filter({ hasText: 'No written comment.' }).last();
  await target.getByRole('button', { name: 'Remove review' }).click();
  await admin.getByRole('dialog').getByLabel(/Reason/).fill('Test of moderation: review removed for the E2E run.');
  await admin.getByRole('dialog').getByRole('button', { name: 'Remove review' }).click();
  await admin.getByText('Review removed. It no longer counts towards the rating.').waitFor();
  const after = (await (await meeraApi.ctx.get(`/api/reviews/user/${meeraId}`, { headers: meeraApi.auth })).json()).data.summary.count;
  assert(after === before - 1, `rating count ${before} → ${after}`);
});

await step('Module 8: analytics with real figures and date ranges; audit log lists every admin action', async () => {
  await admin.goto(`${BASE}/admin/analytics`);
  await admin.getByTestId('stat-completed-transactions').getByText('2', { exact: true }).waitFor();
  await admin.getByTestId('stat-reports-submitted').getByText('1', { exact: true }).waitFor();
  await admin.getByRole('heading', { name: 'Listings created' }).first().waitFor();
  await shot(admin, '47-admin-analytics');
  await admin.getByRole('tab', { name: 'Last 7 days' }).click();
  await admin.waitForURL(/range=7d/);
  await admin.getByRole('tab', { name: 'All time' }).click();
  await admin.waitForURL(/range=all/);
  await admin.getByTestId('stat-completed-transactions').getByText('2', { exact: true }).waitFor();
  // Filter the log by each action type (the filter is kept in the URL).
  for (const [action, label] of [['PRODUCT_REMOVED', 'Listing removed'], ['USER_SUSPENDED', 'Account suspended'], ['REVIEW_REMOVED', 'Review removed'], ['REPORT_RESOLVED', 'Report resolved']]) {
    await admin.goto(`${BASE}/admin/audit-logs?action=${action}`);
    await admin.locator('main tbody').getByText(label, { exact: true }).first().waitFor();
  }
  await admin.goto(`${BASE}/admin/audit-logs`);
  await admin.locator('main tbody').getByText('Student approved', { exact: true }).first().waitFor();
  await shot(admin, '48-admin-audit-logs');
});

await step('Module 8: notification preferences are saved on the server; essentials stay on', async () => {
  await meera.goto(`${BASE}/settings#notifications`);
  const sec = meera.locator('#notifications');
  await sec.getByRole('switch', { name: 'Chat messages' }).uncheck();
  await sec.getByRole('button', { name: 'Save preferences' }).click();
  await meera.getByText('Notification preferences saved.').waitFor();
  await sec.getByText('Always on').waitFor();
  await shot(meera, '49-notification-preferences');
  const prefs = (await (await meeraApi.ctx.get('/api/notifications/preferences', { headers: meeraApi.auth })).json()).data.preferences;
  assert(prefs.chatNotifications === false && prefs.transactionNotifications === true, 'stored on the server');
});

// ── Responsive checks ──
const mobileShots = [
  ['/', 'landing'], ['/login', 'login'], ['/register', 'register'],
];
const authedMobile = [
  ['/dashboard', 'dashboard'], ['/products/new', 'add-product'], ['/my-listings', 'my-listings'], ['/profile', 'profile'], ['/settings', 'settings'],
  ['/marketplace', 'marketplace'], ['/marketplace/browse?sort=price_desc', 'browse'], ['/marketplace/search?q=calculator', 'search'],
  ['/marketplace/categories', 'categories'], ['/marketplace/categories/electronics', 'category'],
  ['/requests/incoming', 'incoming-requests'], ['/requests/mine', 'my-requests'], ['/transactions', 'transactions'],
  ['/messages', 'messages'], ['/marketplace/recommended', 'recommended'],
  ['/notifications', 'notifications'], ['/reviews', 'my-reviews'], ['/reviews?tab=received', 'reviews-received'], ['/reports', 'my-reports'], [`/users/${meeraId}`, 'public-profile'],
];

for (const [vpName, vp] of [['iphone', { width: 390, height: 844 }], ['android', { width: 360, height: 780 }], ['tablet', { width: 820, height: 1180 }]]) {
  await step(`Responsive (${vpName} ${vp.width}px): no horizontal overflow on public + student pages`, async () => {
    const { ctx, page: m } = await newCtx(vp);
    for (const [url, name] of mobileShots) {
      await m.goto(BASE + url); await m.waitForLoadState('networkidle');
      await noOverflow(m, url);
      if (vpName === 'iphone') await shot(m, `m-${name}`);
    }
    await login(m, 'ananya@coet.in', 'Campus#2027');
    await m.waitForURL(/dashboard/);
    for (const [url, name] of authedMobile) {
      await m.goto(BASE + url); await m.waitForLoadState('networkidle'); await m.waitForTimeout(150);
      await noOverflow(m, url);
      if (vpName === 'iphone') await shot(m, `m-${name}`);
    }
    await m.goto(productUrl); await m.waitForLoadState('networkidle');
    await noOverflow(m, 'product details');
    await m.goto(chatUrl); await m.waitForLoadState('networkidle');
    await m.getByLabel('Type a message').waitFor();
    await noOverflow(m, 'chat window');
    if (vpName === 'iphone') await shot(m, 'm-chat', false);
    await m.goto(`${BASE}/requests/${purchaseRequestId}`); await m.waitForLoadState('networkidle');
    await m.getByText('Request ID').waitFor();
    await noOverflow(m, 'request details');
    if (vpName === 'iphone') await shot(m, 'm-request-details');
    if (vp.width < 1024) {
      await m.goto(`${BASE}/marketplace/browse`); await m.waitForLoadState('networkidle');
      await m.getByRole('button', { name: /^Filters/ }).click();
      await m.getByRole('dialog', { name: 'Filters' }).getByText('Electronics', { exact: true }).click();
      await noOverflow(m, 'filter drawer');
      if (vpName === 'iphone') await shot(m, 'm-filters-drawer', false);
      await m.getByRole('dialog').getByRole('button', { name: 'Apply Filters' }).click();
      await m.waitForURL(/category=electronics/);
      await m.getByText(/product(s)? found/).waitFor();
    }
    if (vpName === 'iphone') {
      await shot(m, 'm-product-details');
      await m.getByRole('button', { name: 'Open menu' }).click();
      await m.getByRole('link', { name: 'My Listings', exact: true }).last().waitFor();
      await shot(m, 'm-sidebar-open', false);
    }
    await ctx.close();
  });
}

await step('Responsive (iphone): admin pages', async () => {
  const { ctx, page: m } = await newCtx({ width: 390, height: 844 });
  await m.goto(`${BASE}/admin/login`);
  await m.getByLabel('Admin email').fill(env.ADMIN_EMAIL);
  await m.getByLabel(/^Password\*?$/).fill(NEW_ADMIN_PW);
  await m.getByRole('button', { name: 'Sign in' }).click();
  await m.waitForURL(`${BASE}/admin`);
  for (const [url, name] of [['/admin', 'admin-dashboard'], ['/admin/students', 'admin-students'], [`/admin/students/${meeraId}`, 'admin-student-details'], ['/admin/products', 'admin-products'], [`/admin/products/${seeded.fx82.id}`, 'admin-product-details'], ['/admin/reports?status=ALL', 'admin-reports'], ['/admin/reviews', 'admin-reviews'], ['/admin/analytics', 'admin-analytics'], ['/admin/audit-logs', 'admin-audit-logs'], ['/admin/settings', 'admin-settings']]) {
    await m.goto(BASE + url); await m.waitForLoadState('networkidle'); await m.waitForTimeout(150);
    await noOverflow(m, url); await shot(m, `m-${name}`);
  }
  await ctx.close();
});

await step('Logout from student dashboard', async () => {
  await page.goto(`${BASE}/dashboard`);
  await logoutUI(page);
  await page.goto(`${BASE}/dashboard`);
  await page.waitForURL(/login/);
});

await step('No unexpected browser console errors', async () => {
  assert(consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));
});

await browser.close();
const failed = results.filter((r) => r[0] === 'FAIL');
console.log(`\n${results.length - failed.length}/${results.length} E2E steps passed`);
fs.writeFileSync(path.join(HERE, 'results.json'), JSON.stringify(results, null, 2));
process.exit(failed.length ? 1 : 0);
