import { execFileSync } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import pg from 'pg';
import { expect, it } from 'vitest';

it('mevcut SSS verisi üzerine migration yayımlananı kimliksiz taşır, açık talebi ve eski tabloları korur', async () => {
  const dbName = `mezun_w2_havuz_legacy_${process.pid}_test`;
  const sourceUrl = process.env.DATABASE_URL_TEST;
  if (!sourceUrl || !/^[a-z0-9_]+_test$/.test(dbName))
    throw new Error('yalıtılmış test DB gerekli');
  const url = new URL(sourceUrl);
  if (!['127.0.0.1', 'localhost'].includes(url.hostname)) throw new Error('yalnız yerel test DB');
  url.pathname = `/${dbName}`;
  mkdirSync(resolve('.data'), { recursive: true });
  const root = mkdtempSync(resolve('.data/havuz-legacy-'));
  const migrationDir = join(root, 'migrations');
  mkdirSync(migrationDir, { recursive: true });
  const all = readdirSync('prisma/migrations', { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  const additions = all.filter((name) => name.includes('_havuz'));
  let client: pg.Client | undefined;
  const adminUrl = new URL(sourceUrl);
  adminUrl.pathname = '/postgres';
  const admin = new pg.Client({ connectionString: adminUrl.toString() });
  let created = false;
  try {
    await admin.connect();
    await admin.query(`CREATE DATABASE "${dbName}"`);
    created = true;
    cpSync('prisma/schema.prisma', join(root, 'schema.prisma'));
    cpSync('prisma/migrations/migration_lock.toml', join(root, 'migration_lock.toml'));
    for (const name of all.filter((name) => !additions.includes(name)))
      cpSync(join('prisma/migrations', name), join(migrationDir, name), { recursive: true });
    cpSync('prisma/migrations/migration_lock.toml', join(migrationDir, 'migration_lock.toml'));
    writeFileSync(
      join(root, 'prisma.config.ts'),
      "import { defineConfig } from 'prisma/config'; export default defineConfig({ schema: './schema.prisma', migrations: { path: './migrations' }, datasource: { url: process.env.DATABASE_URL! } });\n",
    );
    const deploy = () =>
      execFileSync(
        resolve('node_modules/.bin/prisma'),
        ['migrate', 'deploy', '--config', join(root, 'prisma.config.ts')],
        { env: { ...process.env, DATABASE_URL: url.toString() }, stdio: 'pipe' },
      );
    deploy();
    client = new pg.Client({ connectionString: url.toString() });
    await client.connect();
    await client.query(`INSERT INTO "University" (id,name,"shortName","updatedAt") VALUES ('u575','Test Üniversitesi','T575',NOW());
      INSERT INTO "Faculty" (id,"universityId",name,"updatedAt") VALUES ('f575','u575','Test Fakültesi',NOW());
      INSERT INTO "Department" (id,"facultyId",name,code,"updatedAt") VALUES ('d575','f575','Test Bölümü','T575',NOW());
      INSERT INTO "User" (id,name,email,"updatedAt") VALUES ('writer575','Eski Soran','writer575@test.mezunportal.local',NOW()), ('answerer575','Eski Cevaplayan','answerer575@test.mezunportal.local',NOW());
      INSERT INTO "FaqRequest" (id,"askerId","departmentIdAtWrite",question,status,"decidedAt","updatedAt") VALUES ('request575','writer575','d575','Arşivdeki soru nedir?','PUBLISHED',NOW(),NOW());
      INSERT INTO "FaqRequest" (id,"askerId","departmentIdAtWrite",question,status,"updatedAt") VALUES ('open575','writer575','d575','Eski açık soru nedir?','OPEN',NOW());
      INSERT INTO "FaqAnswer" (id,"requestId","mentorId",body,"isSelected","updatedAt") VALUES ('answer575','request575','answerer575','Arşivdeki cevap budur.',true,NOW());
      INSERT INTO "FaqItem" (id,"sourceRequestId","departmentIdAtWrite",question,answer) VALUES ('archive575','request575','d575','Arşivdeki soru nedir?','Arşivdeki cevap budur.');`);
    for (const name of additions)
      cpSync(join('prisma/migrations', name), join(migrationDir, name), { recursive: true });
    deploy();
    const question = await client.query(
      'SELECT id,"authorId","authorRole","isArchive",text FROM "HavuzQuestion"',
    );
    const answer = await client.query(
      'SELECT id,"authorId","authorRole","isArchive",text FROM "HavuzAnswer"',
    );
    const legacy = await client.query('SELECT count(*)::int AS count FROM "FaqRequest"');
    expect(question.rows).toEqual([
      {
        id: 'archive575',
        authorId: null,
        authorRole: null,
        isArchive: true,
        text: 'Arşivdeki soru nedir?',
      },
    ]);
    expect(answer.rows).toEqual([
      {
        id: 'archive575',
        authorId: null,
        authorRole: null,
        isArchive: true,
        text: 'Arşivdeki cevap budur.',
      },
    ]);
    expect(legacy.rows[0].count).toBe(2);
    expect(
      readFileSync(
        join(
          migrationDir,
          additions.find((name) => name.endsWith('_havuz'))!,
          'migration.sql',
        ),
        'utf8',
      ),
    ).not.toContain('DROP TABLE');
  } finally {
    await client?.end();
    if (created) await admin.query(`DROP DATABASE IF EXISTS "${dbName}"`);
    await admin.end();
    rmSync(root, { recursive: true, force: true });
  }
}, 120_000);
