const fs = require('fs');
const path = require('path');
const vm = require('vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'auth.js'), 'utf8');

function createAuth(role) {
  const Session = { get user() { return { role }; } };
  const FPH = {
    api: {},
    storage: { Session, Demo: {} },
    toast: {},
    validation: {},
  };
  const window = { FPH };
  vm.runInNewContext(source, { window, FPH });
  return FPH.auth;
}

describe('normalized account roles', () => {
  it('recognizes legacy title-case Admin sessions for the admin dashboard', () => {
    const auth = createAuth('Admin');

    expect(auth.getRole()).toBe('admin');
    expect(auth.isAdmin()).toBe(true);
    expect(auth.isLandlord()).toBe(false);
  });

  it('recognizes title-case landlord roles without changing the user record', () => {
    const auth = createAuth('Landlord');

    expect(auth.getRole()).toBe('landlord');
    expect(auth.isLandlord()).toBe(true);
    expect(auth.getUser().role).toBe('Landlord');
  });
});
