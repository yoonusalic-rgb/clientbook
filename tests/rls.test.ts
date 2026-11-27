/**
 * Runs the real SQL migration in an in-process PostgreSQL (PGlite) with a stub of Supabase's
 * `auth` schema, then proves the Row Level Security rules by acting as different users.
 */
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const A = '11111111-1111-1111-1111-111111111111';
const B = '22222222-2222-2222-2222-222222222222';

async function as<T>(uid: string | null, fn: () => Promise<T>): Promise<T> {
  await db.exec(`set role ${uid ? 'authenticated' : 'anon'};`);
  await db.query(`select set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claims', $2, false)`, [
    uid ?? '',
    JSON.stringify(uid ? { sub: uid, email: uid === A ? 'a@x.com' : 'b@x.com' } : {}),
  ]);
  try {
    return await fn();
  } finally {
    await db.exec('reset role;');
  }
}
const rejects = async (p: Promise<unknown>) => { await assert.rejects(p); };

before(async () => {
  await db.exec(`
    create role anon nologin; create role authenticated nologin;
    create schema auth;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
    grant usage on schema auth, public to anon, authenticated;
    grant execute on function auth.uid(), auth.jwt() to anon, authenticated;
  `);
  const sql = readFileSync(new URL('../supabase/migrations/20261127000000_clientbook_auth_and_clients.sql', import.meta.url), 'utf8');
  await db.exec(sql);
  await db.exec(sql); // must be re-runnable
  await db.exec(`
    insert into auth.users values ('${A}', 'a@x.com', '{"full_name":"Alice","place":"Tirur","whatsapp_number":"+919876543210"}');
    insert into auth.users values ('${B}', 'b@x.com', '{}');
  `);
});

test('profile is created automatically from sign-up metadata, once', async () => {
  const r = await db.query<{ full_name: string; place: string; email: string }>(`select * from public.profiles where id = '${A}'`);
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].full_name, 'Alice');
  assert.equal(r.rows[0].email, 'a@x.com');
  assert.equal((await db.query(`select 1 from public.profiles`)).rows.length, 2);
});

test('there is no password column anywhere in the public schema', async () => {
  const r = await db.query(`select column_name from information_schema.columns where table_schema='public' and column_name ilike '%pass%'`);
  assert.equal(r.rows.length, 0);
});

test('RLS is enabled and forced on both tables', async () => {
  const r = await db.query<{ relname: string; relrowsecurity: boolean; relforcerowsecurity: boolean }>(
    `select relname, relrowsecurity, relforcerowsecurity from pg_class where relname in ('profiles','clients') and relkind='r'`);
  assert.equal(r.rows.length, 2);
  for (const row of r.rows) assert.ok(row.relrowsecurity && row.relforcerowsecurity, row.relname);
});

test('user A can create, read, update and delete own clients', async () => {
  await as(A, async () => {
    await db.query(`insert into public.clients (user_id, id, name, phone) values ($1, 'c1', 'Ravi', '9999999999')`, [A]);
    await db.query(`insert into public.clients (id, name, phone) values ('c2', 'Default owner', '1')`); // user_id defaults to auth.uid()
    assert.equal((await db.query(`select * from public.clients`)).rows.length, 2);
    await db.query(`update public.clients set status='active' where id='c1'`);
    assert.equal((await db.query(`select status from public.clients where id='c1'`)).rows[0].status ?? '', 'active');
    await db.query(`delete from public.clients where id='c2'`);
    assert.equal((await db.query(`select * from public.clients`)).rows.length, 1);
  });
});

test("user B cannot read, update or delete user A's clients", async () => {
  await as(B, async () => {
    assert.equal((await db.query(`select * from public.clients`)).rows.length, 0);
    assert.equal((await db.query(`update public.clients set name='hacked' where id='c1' returning 1`)).rows.length, 0);
    assert.equal((await db.query(`delete from public.clients where id='c1' returning 1`)).rows.length, 0);
  });
  const r = await db.query<{ name: string }>(`select name from public.clients where id='c1'`);
  assert.equal(r.rows[0].name, 'Ravi');
});

test('frontend-supplied user_id cannot bypass RLS (insert as someone else)', async () => {
  await as(B, async () => {
    await rejects(db.query(`insert into public.clients (user_id, id, name) values ($1, 'evil', 'Planted')`, [A]));
  });
});

test('ownership cannot be transferred or stolen via upsert/update', async () => {
  await as(A, async () => {
    await rejects(db.query(`update public.clients set user_id = $1 where id='c1'`, [B]));
  });
  await as(B, async () => {
    // B upserting A's id/user_id pair is rejected; B reusing the same id for B's own row is simply B's own row.
    await rejects(db.query(`insert into public.clients (user_id, id, name) values ($1,'c1','x') on conflict (user_id,id) do update set name=excluded.name`, [A]));
    await db.query(`insert into public.clients (user_id, id, name) values ($1,'c1','B own row')`, [B]);
  });
  assert.equal((await db.query(`select name from public.clients where user_id='${A}' and id='c1'`)).rows[0].name, 'Ravi');
});

test('anonymous (not signed in) role sees and writes nothing', async () => {
  await as(null, async () => {
    await rejects(db.query(`select * from public.clients`));
    await rejects(db.query(`select * from public.profiles`));
    await rejects(db.query(`insert into public.clients (user_id, id, name) values ($1,'x','y')`, [A]));
  });
});

test('data constraints reject bad values', async () => {
  await as(A, async () => {
    await rejects(db.query(`insert into public.clients (user_id,id,name,status) values ($1,'s','n','bogus')`, [A]));
    await rejects(db.query(`insert into public.clients (user_id,id,name,follow_up) values ($1,'f','n','tomorrow')`, [A]));
    await rejects(db.query(`insert into public.clients (user_id,id) values ($1,'empty')`, [A])); // needs name or phone
  });
});

test('profiles: users see/edit only their own, and only name/place/whatsapp', async () => {
  await as(B, async () => {
    const r = await db.query(`select * from public.profiles`);
    assert.equal(r.rows.length, 1);
    assert.equal((await db.query(`update public.profiles set full_name='Bob' where id='${A}' returning 1`)).rows.length, 0);
    await db.query(`update public.profiles set full_name='Bob', place='Kochi', whatsapp_number='+911' where id='${B}'`);
    await rejects(db.query(`update public.profiles set email='spoof@x.com' where id='${B}'`));
    await rejects(db.query(`update public.profiles set id='${A}' where id='${B}'`));
    await rejects(db.query(`delete from public.profiles where id='${B}'`));
  });
  assert.equal((await db.query<{ full_name: string }>(`select full_name from public.profiles where id='${A}'`)).rows[0].full_name, 'Alice');
});

test('profile email follows a confirmed email change in auth.users', async () => {
  await db.exec(`update auth.users set email='a2@x.com' where id='${A}'`);
  assert.equal((await db.query<{ email: string }>(`select email from public.profiles where id='${A}'`)).rows[0].email, 'a2@x.com');
  await db.exec(`update auth.users set email='a@x.com' where id='${A}'`);
});

test('fallback profile insert only works for the signed-in account with its own email', async () => {
  const C = '33333333-3333-3333-3333-333333333333';
  await db.exec(`delete from public.profiles where id='${B}'`);
  await as(B, async () => {
    await rejects(db.query(`insert into public.profiles (id,email) values ('${A}','a@x.com')`));
    await rejects(db.query(`insert into public.profiles (id,email) values ('${B}','other@x.com')`));
    await db.query(`insert into public.profiles (id,email,full_name) values ('${B}','b@x.com','Bob')`);
  });
  void C;
});

test('deleting an auth user removes their profile and clients', async () => {
  await db.exec(`delete from auth.users where id='${B}'`);
  assert.equal((await db.query(`select 1 from public.profiles where id='${B}'`)).rows.length, 0);
  assert.equal((await db.query(`select 1 from public.clients where user_id='${B}'`)).rows.length, 0);
});
