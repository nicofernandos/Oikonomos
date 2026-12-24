import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AuthModule } from '../auth/auth.module.js';
import { DatabaseService } from '../database/database.service.js';
import { KeuanganModule } from './keuangan.module.js';

let role = 'admin';
let balances: {
  kas: string;
  nominal: string;
  per_tanggal: string;
  is_deleted: boolean;
}[] = [];
let reports: { id: number }[] = [];
const query = vi.fn(
  async (sql: string, params: unknown[] = []): Promise<any[]> => {
    if (sql.includes('FROM users'))
      return [
        { id: 7, username: 'admin', nama: 'Admin', peran: role, aktif: true },
      ];
    if (sql.includes('FROM saldo_awal')) return balances;
    if (sql.includes('FROM laporan_mingguan')) return reports;
    if (sql.includes('INSERT INTO saldo_awal')) {
      balances.push({
        kas: String(params[0]),
        nominal: String(params[1]),
        per_tanggal: String(params[2]),
        is_deleted: false,
      });
    }
    return [];
  },
);
const client = {
  query: vi.fn(async (sql: string, params?: unknown[]) => ({
    rows: await query(sql, params),
  })),
};
const db = { query, withTransaction: vi.fn(async (fn: any) => fn(client)) };
let app: INestApplication;
let token: string;
beforeAll(async () => {
  const module = await Test.createTestingModule({
    imports: [AuthModule, KeuanganModule],
  })
    .overrideProvider(DatabaseService)
    .useValue(db)
    .overrideProvider(ConfigService)
    .useValue({
      get: () => undefined,
      getOrThrow: () => 'test-only-secret-not-a-real-credential-32bytes',
    })
    .compile();
  app = module.createNestApplication();
  app.setGlobalPrefix('api');
  await app.init();
  token = await module.get(JwtService).signAsync({ sub: 7 });
});
afterAll(async () => {
  await app?.close();
});
beforeEach(() => {
  role = 'admin';
  balances = [];
  reports = [];
  vi.clearAllMocks();
});

it('admin can inspect empty opening balance setup without seeding fake amounts', async () => {
  const response = await request(app.getHttpServer())
    .get('/api/saldo/awal')
    .auth(token, { type: 'bearer' })
    .expect(200);
  expect(response.body).toEqual({
    per_tanggal: '2026-11-08',
    lengkap: false,
    dapat_diisi: true,
    saldo: [],
  });
});

const input = {
  per_tanggal: '2026-11-08',
  kas: {
    gereja: '9007199254740993',
    pusat: '0',
    diakonia: '100',
    pembangunan: '200',
  },
  dikonfirmasi: true,
  catatan: ' Dicocokkan dengan catatan bendahara ',
};
it('admin initializes four verified balances atomically with exact amounts and an audit', async () => {
  const response = await request(app.getHttpServer())
    .post('/api/saldo/awal')
    .auth(token, { type: 'bearer' })
    .send(input)
    .expect(201);
  expect(response.body).toMatchObject({ lengkap: true, dapat_diisi: false });
  expect(response.body.saldo).toHaveLength(4);
  expect(response.body.saldo).toContainEqual({
    kas: 'gereja',
    nominal: '9007199254740993',
    per_tanggal: '2026-11-08',
  });
  expect(db.withTransaction).toHaveBeenCalledWith(expect.any(Function), 7);
  const calls = client.query.mock.calls;
  expect(calls[0][0]).toContain('pg_advisory_xact_lock(20261108)');
  expect(
    calls.filter(([sql]) => sql.includes('INSERT INTO saldo_awal')),
  ).toHaveLength(4);
  const audit = calls.find(([sql]) => sql.includes('INSERT INTO audit_log'));
  expect(audit?.[1]?.slice(0, 4)).toEqual([
    7,
    'verifikasi_saldo_awal',
    'saldo_awal',
    '2026-11-08',
  ]);
  expect(JSON.parse(String(audit?.[1]?.[4]))).toMatchObject({
    catatan: input.catatan.trim(),
    dikonfirmasi: true,
    kas: input.kas,
  });
});

it('requires authentication for both opening balance routes', async () => {
  await request(app.getHttpServer()).get('/api/saldo/awal').expect(401);
  await request(app.getHttpServer())
    .post('/api/saldo/awal')
    .send(input)
    .expect(401);
  expect(db.withTransaction).not.toHaveBeenCalled();
});

it.each(['bendahara', 'majelis'])(
  'denies %s opening setup before querying balances',
  async (peran) => {
    role = peran;
    await request(app.getHttpServer())
      .get('/api/saldo/awal')
      .auth(token, { type: 'bearer' })
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/saldo/awal')
      .auth(token, { type: 'bearer' })
      .send(input)
      .expect(403);
    expect(db.withTransaction).not.toHaveBeenCalled();
  },
);

it.each([
  { ...input, per_tanggal: '2026-11-09' },
  { ...input, dikonfirmasi: false },
  { ...input, dikonfirmasi: 'true' },
  { ...input, catatan: ' ' },
  { ...input, catatan: 'x'.repeat(1001) },
  { ...input, catatan: 'Catatan\u0000' },
  { ...input, catatan: 'Catatan\uD800' },
  { ...input, updated_by: 99 },
  { ...input, kas: { ...input.kas, gereja: '-1' } },
  { ...input, kas: { ...input.kas, gereja: '01' } },
  { ...input, kas: { ...input.kas, gereja: '1\n' } },
  { ...input, kas: { ...input.kas, gereja: '9223372036854775808' } },
  { ...input, kas: { ...input.kas, gereja: 1 } },
  { ...input, kas: { gereja: '0' } },
  { ...input, kas: { ...input.kas, lain: '0' } },
])(
  'rejects invalid setup body %# before starting a transaction',
  async (body) => {
    await request(app.getHttpServer())
      .post('/api/saldo/awal')
      .auth(token, { type: 'bearer' })
      .send(body)
      .expect(400);
    expect(db.withTransaction).not.toHaveBeenCalled();
  },
);

it.each(['partial', 'complete', 'deleted', 'report'])(
  'prevents overwriting %s existing setup',
  async (kind) => {
    if (kind === 'report') reports = [{ id: 1 }];
    else
      balances = (
        kind === 'complete' ? Object.keys(input.kas) : ['gereja']
      ).map((kas) => ({
        kas,
        nominal: '1',
        per_tanggal: '2026-11-08',
        is_deleted: kind === 'deleted',
      }));
    const status = await request(app.getHttpServer())
      .get('/api/saldo/awal')
      .auth(token, { type: 'bearer' })
      .expect(200);
    expect(status.body.dapat_diisi).toBe(false);
    expect(status.body.lengkap).toBe(kind === 'complete');
    if (kind === 'deleted') expect(status.body.saldo).toEqual([]);
    await request(app.getHttpServer())
      .post('/api/saldo/awal')
      .auth(token, { type: 'bearer' })
      .send(input)
      .expect(409);
    expect(
      client.query.mock.calls.some(([sql]) => sql.includes('INSERT INTO')),
    ).toBe(false);
  },
);

it('rejects a second submission instead of replacing the first balances', async () => {
  await request(app.getHttpServer())
    .post('/api/saldo/awal')
    .auth(token, { type: 'bearer' })
    .send(input)
    .expect(201);
  await request(app.getHttpServer())
    .post('/api/saldo/awal')
    .auth(token, { type: 'bearer' })
    .send(input)
    .expect(409);
  expect(balances).toHaveLength(4);
});
