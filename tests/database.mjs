import { spawnSync } from 'node:child_process';
import { readFile, readdir } from 'node:fs/promises';
const migrations = (await readdir('supabase/migrations')).filter(file => file.endsWith('.sql')).sort().map(file => 'supabase/migrations/' + file);
const bridgeDrop = 'supabase/pending/drop_public_bridge.sql';
const rollback = 'supabase/rollback/super_day_back_to_public.sql';
// Luồng 1: trạng thái mới (super_day) + lớp nối tạm, rồi xóa lớp nối.
// Luồng 2: chuyển xong rồi quay lại, chạy lại toàn bộ kiểm thử dữ liệu trên public như trước khi chuyển.
const flows = {
  main: ['tests/bootstrap.sql', ...migrations, 'tests/database.sql', 'tests/super-day-schema.sql', bridgeDrop, 'tests/super-day-schema-after-bridge.sql'],
  rollback: ['tests/bootstrap.sql', ...migrations, rollback, { file: 'tests/database.sql', toPublic: true }],
};
const source = async step => {
  const file = typeof step === 'string' ? step : step.file;
  const sql = await readFile(file, 'utf8');
  return { file, sql: step.toPublic ? sql.replaceAll('super_day.', 'public.') : sql };
};
// CI uses a real isolated PostgreSQL service. Locally, PGlite executes the same SQL without Docker.
if (process.env.DATABASE_URL) {
  const base = new URL(process.env.DATABASE_URL);
  for (const [name, steps] of Object.entries(flows)) {
    const dbName = `${base.pathname.slice(1)}_${name}`;
    const admin = spawnSync('psql', [process.env.DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-c', `drop database if exists ${dbName}`, '-c', `create database ${dbName}`], { stdio: 'inherit' });
    if (admin.status !== 0) process.exit(admin.status || 1);
    const url = new URL(base); url.pathname = '/' + dbName;
    for (const step of steps) {
      const { file, sql } = await source(step);
      const result = spawnSync('psql', [url.toString(), '-v', 'ON_ERROR_STOP=1', '-f', '-'], { input: sql, stdio: ['pipe', 'inherit', 'inherit'] });
      if (result.status !== 0) { console.error(`Database check failed in ${name}: ${file}`); process.exit(result.status || 1); }
    }
    console.log(`OK flow: ${name}`);
  }
} else {
  const { PGlite } = await import('@electric-sql/pglite');
  for (const [name, steps] of Object.entries(flows)) {
    const db = new PGlite();
    let current = '';
    try { for (const step of steps) { const { file, sql } = await source(step); current = file; await db.exec(sql); console.log(`OK [${name}]: ${file}`); } }
    catch (err) { console.error(`Database check failed [${name}] ${current}: ${err.message} (SQLSTATE ${err.code}, position ${err.position || 'n/a'})`); process.exitCode = 1; }
    finally { await db.close(); }
    if (process.exitCode) break;
  }
}
