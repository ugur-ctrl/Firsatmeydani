import { createStaff, generatePassword, parseArgs } from '../../../prisma/create-staff';
import { PiiCipher } from '../../common/security/pii-cipher';
import { InMemoryStore } from '../store/in-memory.store';
import { verifyPassword } from './password';

describe('personel hesabı CLI', () => {
  it('yalnız test alan adı ve personel rolleri kabul edilir', () => {
    expect(parseArgs(['--email', 'Destek1@Example.Test', '--role', 'support,finance'])).toEqual({
      email: 'destek1@example.test',
      roles: ['SUPPORT', 'FINANCE'],
      fullName: 'Test Personel',
    });
    expect(() => parseArgs(['--email', 'kisi@gmail.com', '--role', 'ADMIN'])).toThrow(
      /test alan adları/,
    );
    expect(() => parseArgs(['--email', 'a@example.test', '--role', 'CUSTOMER'])).toThrow(
      /Geçersiz/,
    );
    expect(() => parseArgs(['--email', 'a@example.test'])).toThrow(/Kullanım/);
  });

  it("hesap MFA'sız açılır, parola argon2id ile saklanır, denetim kaydı yazılır", async () => {
    const store = new InMemoryStore();
    const pii = new PiiCipher(1, Buffer.alloc(32, 7).toString('base64'));
    const password = generatePassword();
    expect(password.length).toBeGreaterThanOrEqual(24);
    const { id } = await createStaff(
      store,
      pii,
      new Date('2026-12-18T09:00:00Z'),
      { email: 'ops@example.test', roles: ['OPERATIONS'], fullName: 'Test Operasyon' },
      password,
    );
    const u = await store.tx((r) => r.findUserById(id));
    expect(u).toMatchObject({ roles: ['OPERATIONS'], mfaEnabledAt: null });
    expect(u!.passwordHash).toMatch(/^\$argon2id\$/);
    expect(await verifyPassword(u!.passwordHash, password)).toBe(true);
    expect(store.tables.audit.map((a) => a.action)).toEqual(['STAFF_ACCOUNT_CREATED']);
  });

  it('elle verilen yaygın veya kısa parola reddedilir', async () => {
    const store = new InMemoryStore();
    const pii = new PiiCipher(1, Buffer.alloc(32, 7).toString('base64'));
    const input = { email: 'a@example.test', roles: ['ADMIN' as const], fullName: 'Test Yonetici' };
    const at = new Date('2026-12-18T09:00:00Z');
    await expect(createStaff(store, pii, at, input, 'Password2024!')).rejects.toThrow(/yaygın/);
    await expect(createStaff(store, pii, at, input, 'kisa')).rejects.toThrow(/en az 10/);
    expect(store.tables.users.size).toBe(0);
  });
});
