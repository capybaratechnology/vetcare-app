import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
// Full schema with two clinics: the migrated one (A) and a new one (B).
const dir = new URL('../supabase/migrations/', import.meta.url);
const u = (n: number) => '20000000-0000-4000-8000-' + String(n).padStart(12, '0');
const adminA = u(1), receptionA = u(2), adminB = u(3), boss = u(4), stranger = u(5), vetB = u(6);
test('clinics are isolated and the super user enters one at a time', async (t) => {
  const db = new PGlite();
  const one = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) =>
    (await db.query<T>(sql, p)).rows[0];
  const count = async (sql: string, p: unknown[] = []) => (await db.query(sql, p)).rows.length;
  const as = async (id: string | null) => {
    await db.exec('reset role');
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id ?? '']);
    if (id) await db.exec('set role authenticated');
  };
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
   create schema auth; create table auth.users(id uuid primary key,email text);
   create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   grant usage on schema auth to authenticated,anon,service_role;`);
  const files = readdirSync(dir).filter((f) => f.endsWith('.sql') && !/realtime|logo_storage/.test(f)).sort();
  const run = (f: string) => db.exec(readFileSync(new URL(f, dir), 'utf8').replace('create extension if not exists pgcrypto;', ''));
  const multi = files.findIndex((f) => f.includes('multi_clinic'));
  for (const f of files.slice(0, multi)) await run(f);
  await db.exec(`insert into auth.users select ('20000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'u'||n||'@example.com' from generate_series(1,6) n;
   insert into staff(user_id,name,role) values('${adminA}','Admin A','admin'),('${receptionA}','Recepción A','reception');
   update clinic_settings set name='Ñandú & Compañía';
   insert into clients(name,phone,consent) values('Ana','+51900000001',true);
   insert into pets(client_id,name,species) select id,'Luna','Perro' from clients;
   insert into appointments(pet_id,starts_at,reason) select id,(((now() at time zone 'America/Lima')::date+8-extract(isodow from now() at time zone 'America/Lima')::int)+time '10:00') at time zone 'America/Lima','Vacunación' from pets;
   select set_config('request.jwt.claim.sub','${adminA}',false);
   select open_cash_session(10);
   select create_payment(null,null,(select id from pets),'[{"description":"Baño","quantity":1,"unit_price":30}]',0,'Efectivo','');`);
  for (const f of files.slice(multi)) await run(f);
  const petA = (await one<{ id: string }>('select id from pets'))!.id;
  const clientA = (await one<{ id: string }>('select id from clients'))!.id;
  const apptA = (await one<{ id: string; at: string }>('select id,starts_at::text at from appointments'))!;
  const A = (await one<{ id: string; slug: string; plan: string }>('select id,slug,plan from clinics'))!;
  let B = '';
  const item = '[{"description":"Baño","quantity":1,"unit_price":20}]';

  await t.test('existing data becomes the first clinic', async () => {
    assert.equal(A.slug, 'nandu-compania');
    assert.equal(A.plan, 'completo');
    await as(receptionA);
    assert.equal(await count('select * from clients'), 1);
    assert.equal(await count('select * from payments'), 1);
    await as(null);
  });

  await t.test('only a super user creates clinics', async () => {
    const make = (actor: string, slug: string) =>
      one<{ id: string }>("select create_clinic($1,'Clínica B',$2,'basico',$3,'Admin B') id", [actor, slug, adminB]);
    await assert.rejects(make(adminA, 'clinica-b'), /superusuario/);
    await db.query('insert into super_admins(user_id) values($1)', [boss]);
    await assert.rejects(make(boss, 'Mal Slug'));
    await assert.rejects(make(boss, A.slug), /duplicate/);
    B = (await make(boss, 'clinica-b'))!.id;
    assert.equal(await count('select 1 from services where clinic_id=$1', [B]), 9);
    await as(adminA);
    await assert.rejects(db.query("select create_clinic($1,'X','xxx','basico',$1,'X')", [adminA]), /permission/);
    await assert.rejects(db.query('select enter_clinic($1)', [B]), /permiso/);
    await assert.rejects(db.query("select update_clinic($1,'X','xxx','completo',true)", [A.id]), /permiso/);
    await assert.rejects(db.query('insert into super_admins(user_id) values($1)', [adminA]), /permission/);
    assert.equal(await count('select * from list_clinics()'), 0);
    await as(null);
  });

  const TABLES = ['clients', 'pets', 'appointments', 'medical_records', 'controls', 'services', 'cash_sessions', 'payments', 'payment_items', 'expenses', 'reminder_log', 'staff', 'clinics'];
  await t.test('a clinic never reads another clinic', async () => {
    await db.query("insert into medical_records(clinic_id,pet_id,diagnosis,author_id) values($1,$2,'Sano',$3)", [A.id, petA, adminA]);
    await db.query("insert into controls(clinic_id,pet_id,kind,name,applied_on) values($1,$2,'Vacuna','Rabia',current_date)", [A.id, petA]);
    await as(adminB);
    for (const table of TABLES)
      assert.equal(await count(`select 1 from ${table} where ${table === 'clinics' ? 'id' : 'clinic_id'}<>$1`, [B]), 0, table);
    assert.equal(await count('select 1 from services'), 9);
    await as(stranger);
    for (const table of TABLES) assert.equal(await count(`select 1 from ${table}`), 0, table);
    await as(null);
    await db.exec('set role anon');
    for (const table of [...TABLES, 'super_admins'])
      await assert.rejects(db.query(`select 1 from ${table}`), /permission/, table);
    await as(null);
  });

  await t.test('each clinic sets its own colors', async () => {
    const colors = async (slug: string) =>
      (await one<{ c: { color_primary: string | null } | null }>('select public_clinic($1) c', [slug]))!.c?.color_primary;
    await as(receptionA);
    assert.equal((await db.query("update clinics set color_primary='#14593f'")).affectedRows, 0);
    await as(adminA);
    for (const bad of ['red', '#FFF', '#14593f;}', 'url(x)'])
      await assert.rejects(db.query('update clinics set color_primary=$1', [bad]), /check constraint/);
    await db.query("update clinics set color_primary='#14593f',color_accent='#c8540f'");
    assert.equal(await colors(A.slug), '#14593f');
    await as(adminB);
    assert.equal((await one<{ c: string | null }>('select color_primary c from clinics'))!.c, null);
    await as(null);
  });

  await t.test('each clinic designs only its own public page', async () => {
    await as(receptionA);
    assert.equal((await db.query("update clinics set landing='{}'")).affectedRows, 0);
    await as(adminA);
    for (const bad of ['[]', '"<b>x</b>"', JSON.stringify({ title: [{ t: 'x'.repeat(30001) }] })])
      await assert.rejects(db.query('update clinics set landing=$1::jsonb', [bad]), /check constraint/);
    await assert.rejects(db.query("update clinics set hero_photo_url='javascript:alert(1)'"), /check constraint/);
    const landing = { tag: [{ t: 'Hola' }] };
    await db.query("update clinics set landing=$1::jsonb,hero_photo_url='https://example.com/f.jpg'", [JSON.stringify(landing)]);
    const site = (await one<{ c: Record<string, unknown> }>('select public_clinic($1) c', [A.slug]))!.c;
    assert.deepEqual([site.landing, site.hero_photo_url], [landing, 'https://example.com/f.jpg']);
    await as(adminB);
    assert.deepEqual((await one('select landing,hero_photo_url from clinics'))!, { landing: {}, hero_photo_url: null });
    await as(null);
  });

  await t.test('a clinic never writes in another clinic', async () => {
    await as(adminB);
    const bad = (sql: string, p: unknown[] = []) => assert.rejects(db.query(sql, p), undefined, sql);
    await bad("insert into clients(clinic_id,name,phone) values($1,'Intruso','+51900000002')", [A.id]);
    await bad("insert into pets(client_id,name,species) values($1,'Intruso','Perro')", [clientA]);
    await bad('insert into appointments(pet_id,starts_at,reason) values($1,$2,$3)', [petA, apptA.at, 'Vacunación']);
    await bad("insert into medical_records(pet_id,diagnosis) values($1,'Intruso')", [petA]);
    await bad("insert into controls(pet_id,kind,name,applied_on) values($1,'Vacuna','Intruso',current_date)", [petA]);
    for (const [sql, p] of [
      ["update clients set name='Intruso' where id=$1", [clientA]],
      ["update pets set name='Intruso' where id=$1", [petA]],
      ["update appointments set status='cancelled' where id=$1", [apptA.id]],
      ["update clinics set name='Intruso' where id=$1", [A.id]],
    ] as const)
      assert.equal((await db.query(sql, [...p])).affectedRows, 0, sql);
    await bad("update clinics set plan='completo'");
    await bad('update clinics set active=true');
    const mine = (await one<{ id: string }>("insert into clients(name,phone) values('Beto','+51900000003') returning id"))!.id;
    await bad('update clients set clinic_id=$1 where id=$2', [A.id, mine]);
    await bad('select merge_clients($1,$2,true)', [mine, clientA]);
    const payA = (await (async () => { await as(null); const r = await one<{ id: string }>('select id from payments'); await as(adminB); return r!; })()).id;
    await bad("select void_payment($1,'Intruso')", [payA]);
    await db.query('select open_cash_session(0)');
    await bad(`select create_payment(null,null,$1,'${item}',0,'Efectivo','')`, [petA]);
    await bad(`select create_payment(null,$1,null,'${item}',0,'Efectivo','')`, [clientA]);
    await as(null);
    assert.equal((await one('select name from clients where id=$1', [clientA]))!.name, 'Ana');
  });

  await t.test('cash register, receipt numbers and schedule are independent', async () => {
    await as(adminB);
    const pay = () => one<{ number: string }>(`select number from create_payment(null,null,null,'${item}',0,'Efectivo','')`);
    assert.equal(Number((await pay())!.number), 1);
    assert.equal(Number((await pay())!.number), 2);
    assert.equal(Number((await one<{ e: string }>("select expected_cash e from close_cash_session(40,'')"))!.e), 40);
    const pet = (await one<{ id: string }>("insert into pets(client_id,name,species) select id,'Toby','Perro' from clients returning id"))!.id;
    await db.query('insert into appointments(pet_id,starts_at,reason) values($1,$2,$3)', [pet, apptA.at, 'Vacunación']);
    await assert.rejects(db.query('insert into appointments(pet_id,starts_at,reason) values($1,$2,$3)', [pet, apptA.at, 'Vacunación']), /duplicate/);
    await as(receptionA);
    assert.equal(Number((await pay())!.number), 2, 'A continues its own numbering');
    await as(null);
  });

  await t.test('a register left open from another day takes no charges until it is closed', async () => {
    const pay = () => one(`select * from create_payment(null,null,null,'${item}',0,'Yape/Plin','')`);
    const spend = (day: string, method: string) =>
      one<{ session_id: string | null }>(`select session_id from create_expense(${day},'Insumos','Gasa',5,'${method}')`);
    const local = "(now() at time zone 'America/Lima')::date";
    await db.exec(`update cash_sessions set opened_at=now()-interval '1 day' where clinic_id='${A.id}' and closed_at is null`);
    await as(receptionA);
    await assert.rejects(pay(), /quedó abierta desde el \d\d\/\d\d/);
    await assert.rejects(spend(local, 'Efectivo'), /quedó abierta/);
    assert.equal((await spend(local, 'Tarjeta'))!.session_id, null);
    assert.ok((await spend(local + '-1', 'Efectivo'))!.session_id, 'missing expense of that day');
    await as(adminB);
    await db.query('select open_cash_session(0)');
    assert.ok(await pay(), 'another clinic is not affected');
    await db.query("select close_cash_session(0,'')");
    await as(receptionA);
    await db.query("select close_cash_session(0,'Cierre del día anterior')");
    await db.query('select open_cash_session(10)');
    assert.ok(await pay());
    await as(null);
  });

  await t.test('administrators manage only their own team', async () => {
    const manage = (actor: string, target: string, role = 'vet') =>
      db.query("select manage_staff($1,$2,'Nombre',$3,true)", [actor, target, role]);
    await assert.rejects(manage(adminB, receptionA), /no existe/);
    await assert.rejects(manage(adminB, boss), /no existe/);
    await manage(adminB, vetB);
    assert.equal((await one('select clinic_id from staff where user_id=$1', [vetB]))!.clinic_id, B);
    await assert.rejects(manage(boss, vetB), /administrador/, 'super user outside any clinic');
  });

  await t.test('public page and booking require the full plan', async () => {
    const next = apptA.at;
    const book = (slug: string) =>
      one<{ id: string }>("select reserve_public($1,gen_random_uuid(),'Caro','+51900000009','Nina','Gato','Vacunación',$2::timestamptz+interval '1 hour',true,'ip') id", [slug, next]);
    await db.exec('set role anon');
    const site = async (slug: string) => (await one<{ s: { name: string; services: object[] } | null }>('select public_clinic($1) s', [slug]))!.s;
    const page = (await site(A.slug))!;
    assert.equal(page.name, 'Ñandú & Compañía');
    assert.ok(page.services.length > 0 && page.services.every((s) => !('price' in s)));
    assert.equal(await site('clinica-b'), null);
    await as(null);
    await assert.rejects(book('clinica-b'), /no recibe reservas/);
    const id = (await book(A.slug))!.id;
    assert.equal((await one('select clinic_id from appointments where id=$1', [id]))!.clinic_id, A.id);
    await as(boss);
    await db.query("select update_clinic($1,'Clínica B','clinica-b','completo',true)", [B]);
    await as(null);
    await book('clinica-b');
  });

  await t.test('reminders use each clinic name and stop with the basic plan', async () => {
    await db.exec("begin; alter table appointments disable trigger check_appointment; update clients set consent=true; update appointments set starts_at=now()+interval '40 minutes' where reason='Vacunación' and source='staff'");
    await db.exec(`update clinics set plan='basico' where id='${B}'`);
    const claim = async () => (await db.query<{ clinic_name: string }>('select * from claim_reminders()')).rows.map((r) => r.clinic_name);
    assert.deepEqual(await claim(), ['Ñandú & Compañía']);
    await db.exec(`update clinics set plan='completo' where id='${B}'`);
    assert.deepEqual(await claim(), [], 'no number of its own: nothing is sent');
    await db.exec(`insert into clinic_whatsapp values('${B}','+51900000009','app-key-b','auth-key-b')`);
    const sent = (await db.query<{ clinic_name: string; app_key: string; auth_key: string }>('select * from claim_reminders()')).rows;
    assert.deepEqual(sent.map((r) => [r.clinic_name, r.app_key, r.auth_key]), [['Clínica B', 'app-key-b', 'auth-key-b']]);
    assert.equal(await count('select 1 from reminder_log l join appointments a on a.id=l.appointment_id and a.clinic_id=l.clinic_id'), 2);
    await db.exec('rollback');
  });

  await t.test('only the super user connects a WhatsApp number and nobody reads its keys', async () => {
    const set = (clinic: string, phone: string, app: string | null, auth: string | null) =>
      db.query('select set_clinic_whatsapp($1,$2,$3,$4)', [clinic, phone, app, auth]);
    const phoneOf = async () =>
      (await one<{ a: { clinic: { whatsapp: { phone: string } | null } } }>('select my_access() a'))!.a.clinic.whatsapp;
    await db.exec('begin');
    const fails = async (run: Promise<unknown>, why: RegExp) => {
      await assert.rejects(run, why);
      await db.exec('rollback to s');
    };
    for (const id of [adminA, adminB]) {
      await as(id);
      await db.exec('savepoint s');
      await fails(set(B, '+51900000009', 'app-key-b', 'auth-key-b'), /permiso/);
      await fails(db.query('select * from clinic_whatsapp'), /permission/);
      await fails(db.query('select * from claim_reminders()'), /permission/);
    }
    await as(adminA);
    assert.deepEqual(await phoneOf(), { phone: '' }, 'the first clinic keeps the shared secrets');
    await as(adminB);
    assert.equal(await phoneOf(), null);
    await as(boss);
    await db.exec('savepoint s');
    await fails(set(B, '+51900000009', null, null), /Faltan las claves/);
    await fails(set(B, '+51900000009', 'app-key-b', ' '), /dos claves/);
    await fails(set(B, '900000009', 'app-key-b', 'auth-key-b'), /check constraint/);
    await fails(db.query('select * from clinic_whatsapp'), /permission/);
    await set(B, '+51900000009', 'app-key-b', 'auth-key-b');
    await set(B, '+51900000010', null, '');
    await db.exec('savepoint s');
    await fails(set(A.id, '+51900000011', 'app-key-b', 'auth-key-a'), /duplicate/);
    assert.deepEqual(
      (await db.query<{ id: string; whatsapp: string }>('select id,whatsapp from list_clinics()')).rows.find((r) => r.id === B)!.whatsapp,
      '+51900000010',
    );
    await db.exec('reset role');
    await db.exec(`update clinics set plan='completo' where id='${B}'; set role anon`);
    const site = (await one<{ c: { whatsapp: unknown } }>("select public_clinic('clinica-b') c"))!.c;
    assert.deepEqual(site.whatsapp, { phone: '+51900000010' }, 'the public page gets the number and nothing else');
    assert.doesNotMatch(JSON.stringify(site), /key-b/);
    await as(adminB);
    const access = JSON.stringify(await one('select my_access() a'));
    assert.match(access, /\+51900000010/);
    assert.doesNotMatch(access, /key-b/);
    await as(null);
    assert.deepEqual(await one(`select app_key,auth_key from clinic_whatsapp where clinic_id='${B}'`), { app_key: 'app-key-b', auth_key: 'auth-key-b' });
    await db.exec('rollback');
    await as(null);
  });

  await t.test('super user sees only the clinic entered and leaves a trace', async () => {
    await as(boss);
    assert.equal(await count('select 1 from clients'), 0, 'none until entering');
    assert.equal(await count('select * from list_clinics()'), 2);
    await db.query('select enter_clinic($1)', [B]);
    assert.equal(await count('select 1 from clients where clinic_id<>$1', [B]), 0);
    assert.ok((await count('select 1 from clients')) > 0);
    assert.equal((await one<{ a: { role: string; super: boolean } }>('select my_access() a'))!.a.role, 'admin');
    await db.query('select enter_clinic($1)', [A.id]);
    assert.equal(await count('select 1 from clients where clinic_id=$1', [B]), 0);
    await db.query('select enter_clinic(null)');
    assert.equal(await count('select 1 from clients'), 0);
    await as(null);
    assert.equal(await count('select 1 from super_access_log'), 2);
  });

  await t.test('suspending a clinic blocks its team at once', async () => {
    await as(boss);
    await db.query("select update_clinic($1,'Clínica B','clinica-b','completo',false)", [B]);
    await as(adminB);
    assert.equal(await count('select 1 from clients'), 0);
    const a = (await one<{ a: { suspended: boolean; role: null } }>('select my_access() a'))!.a;
    assert.deepEqual([a.suspended, a.role], [true, null]);
    await as(adminA);
    assert.ok((await count('select 1 from clients')) > 0);
    await as(null);
  });
  await db.close();
});
