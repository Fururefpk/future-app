const fs = require('fs');
const path = require('path');
const vm = require('vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'sw.js'), 'utf8');

test('service worker install survives a failed optional precache request', async () => {
  const handlers = {};
  const failedAsset = '/dashboard.html';
  const cache = { put: jest.fn().mockResolvedValue(undefined) };
  const warning = jest.fn();
  const self = {
    addEventListener: (name, handler) => { handlers[name] = handler; },
    skipWaiting: jest.fn().mockResolvedValue(undefined),
  };
  const context = {
    self,
    caches: { open: jest.fn().mockResolvedValue(cache) },
    fetch: jest.fn(async asset => ({
      ok: asset !== failedAsset,
      status: asset === failedAsset ? 404 : 200,
    })),
    console: { warn: warning },
    URL,
    location: { origin: 'https://app.example.test' },
  };
  vm.runInNewContext(source, context);

  let installPromise;
  handlers.install({ waitUntil: promise => { installPromise = promise; } });
  await installPromise;

  expect(context.fetch).not.toHaveBeenCalledWith('/404.html');
  expect(warning).toHaveBeenCalledWith('SW precache skipped /dashboard.html: HTTP 404');
  expect(self.skipWaiting).toHaveBeenCalled();
});
