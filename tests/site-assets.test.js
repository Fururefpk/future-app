/**
 * Static checks for the public site: every image the pages reference exists,
 * the host routes /images/*, and the landing page has the elements app.js needs.
 */
const fs = require('fs');
const path = require('path');
const pub = path.join(__dirname, '..', 'public');
const read = (f) => fs.readFileSync(path.join(pub, f), 'utf8');

const sources = ['index.html', 'dashboard.html', 'js/app.js', 'css/site-extras.css', 'css/styles.css'];

test('every /images/... file referenced by the site exists', () => {
  const refs = new Set();
  sources.forEach(f => { for (const m of read(f).matchAll(/\/images\/[\w.-]+\.(?:svg|png|jpe?g|webp)/g)) refs.add(m[0]); });
  expect(refs.size).toBeGreaterThanOrEqual(6);
  refs.forEach(r => expect(fs.existsSync(path.join(pub, r))).toBe(true));
});

test('the property illustrations are valid SVG and small enough for mobile data', () => {
  ['apartment-block', 'modern-house', 'studio', 'office-building', 'hero-skyline'].forEach(n => {
    const p = path.join(pub, 'images', n + '.svg');
    const svg = fs.readFileSync(p, 'utf8');
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg.trim().endsWith('</svg>')).toBe(true);
    expect(fs.statSync(p).size).toBeLessThan(60 * 1024);
  });
});

test('tenant record detail modals have close icons wired in the dashboard shell', () => {
  const html = read('dashboard.html');
  const app = read('js/app.js');
  ['tenancyDetailCloseIcon', 'maintenanceDetailCloseIcon'].forEach(id => {
    expect(html).toContain(`id="${id}"`);
    expect(app).toContain(`${id}: 'close'`);
  });
  expect(html).toContain('id="maintenanceDetailModal"');
  expect(html).toContain('id="tenancyDetailModal"');
});

test('category illustrations load eagerly without browser lazy-load placeholders', () => {
  const html = read('index.html');
  const categoryImages = [...html.matchAll(/<img\b[^>]*src="\/images\/(?:apartment-block|modern-house|studio|office-building)\.svg"[^>]*>/g)];
  expect(categoryImages).toHaveLength(4);
  categoryImages.forEach(([tag]) => expect(tag).toMatch(/\bloading="eager"/));
});

test('Vercel serves /images/* instead of returning index.html', () => {
  const v = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8'));
  const idx = v.routes.findIndex(r => r.src === '/images/(.*)');
  const catchAll = v.routes.findIndex(r => r.src === '/(.*)');
  expect(idx).toBeGreaterThan(-1);
  expect(idx).toBeLessThan(catchAll);
});

test('Vercel routes dashboard URLs to the dashboard document before the catch-all', () => {
  const v = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8'));
  const catchAll = v.routes.findIndex(r => r.src === '/(.*)');
  ['/dashboard', '/dashboard.html'].forEach((src) => {
    const idx = v.routes.findIndex(r => r.src === src);
    expect(idx).toBeGreaterThan(-1);
    expect(idx).toBeLessThan(catchAll);
    expect(v.routes[idx].dest).toBe('/public/dashboard.html');
  });
});

test('landing page has every element app.js looks up', () => {
  const html = read('index.html');
  ['landingPage', 'authOverlay', 'propertiesGrid', 'loadMoreBtn', 'heroCity', 'heroType', 'heroMaxPrice', 'heroStats', 'statListings',
   'filterSearch', 'filterCity', 'filterType', 'filterPrice', 'filterBeds', 'propertyDetailModal', 'propDetailBody', 'propDetailTitle', 'registerRole']
    .forEach(id => expect(html).toContain(`id="${id}"`));
  expect(html).toContain('og:image');
  expect(html).not.toMatch(/class="auth-overlay active"/);     // sign-in opens on request
});

test('service worker no longer serves old scripts forever', () => {
  const sw = read('sw.js');
  expect(sw).not.toMatch(/'fph-v2'/);
  expect(sw).toContain('staticNetworkFirst');
  expect(sw).toContain("const OFFLINE_PAGE  = '/index.html'");
  expect(sw).not.toMatch(/const PRECACHE_ASSETS[\s\S]*?'\/404\.html'/);
  expect(sw).not.toContain('cache.addAll(PRECACHE_ASSETS)');
});
