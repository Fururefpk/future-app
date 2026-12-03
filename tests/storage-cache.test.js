const fs = require('fs');
const path = require('path');
const vm = require('vm');

test('cache prefix invalidation removes matching query variants only', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'storage.js'), 'utf8');
  const FPH = {};
  vm.runInNewContext(source, { window: { FPH }, FPH });
  const { Cache } = FPH.storage;

  Cache.set('rent:mine:{}', ['default']);
  Cache.set('rent:mine:{"status":"overdue"}', ['overdue']);
  Cache.set('tenancies:mine:{}', ['active']);
  Cache.delPrefix('rent:mine:');

  expect(Cache.get('rent:mine:{}')).toBeNull();
  expect(Cache.get('rent:mine:{"status":"overdue"}')).toBeNull();
  expect(Cache.get('tenancies:mine:{}')).toEqual(['active']);
});
