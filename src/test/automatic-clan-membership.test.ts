import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

const db = new PGlite();
const player = '11111111-1111-4111-8111-111111111111';
const next = '22222222-2222-4222-8222-222222222222';
const first = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const second = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const guildA = '3077209834', guildB = '3106325720';
beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE TYPE member_status AS ENUM ('active','pending','removed');
    CREATE TABLE profiles(id uuid PRIMARY KEY,ff_uid text,ff_region text,ff_nickname text,ff_level integer,ff_guild_id text,ff_status text DEFAULT 'verified',ff_checked_at timestamptz DEFAULT now(),banned boolean DEFAULT false);
    CREATE TABLE clans(id uuid PRIMARY KEY,guild_id text,region text DEFAULT 'RU',name text,status text DEFAULT 'approved',leader_id uuid NOT NULL,captain_id text,captain_match boolean,require_leader_approval boolean DEFAULT true,created_at timestamptz DEFAULT now(),level integer,member_num integer,capacity integer,api_status text,api_checked_at timestamptz);
    GRANT UPDATE(require_leader_approval) ON clans TO authenticated;
    CREATE TABLE clan_members(clan_id uuid REFERENCES clans(id),user_id uuid REFERENCES profiles(id),role text,status member_status,PRIMARY KEY(clan_id,user_id));
    CREATE UNIQUE INDEX one_active_clan ON clan_members(user_id) WHERE status='active';
    CREATE TABLE guild_join_intents(id uuid); CREATE TABLE clan_join_requests(id uuid);`);
  await db.exec(readFileSync('drizzle/migrations/0093_automatic_verified_clan_affiliation.sql', 'utf8'));
  await db.exec(readFileSync('drizzle/migrations/0094_scoped_clan_membership_reconciliation.sql', 'utf8'));
  await db.exec(`CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT NULL::uuid $$; CREATE FUNCTION public.has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$; ALTER TABLE clans ENABLE ROW LEVEL SECURITY; CREATE POLICY "leader sees own clan" ON clans FOR SELECT TO authenticated USING (true);`);
  await db.exec(readFileSync('drizzle/migrations/0095_current_clan_profile_visibility.sql', 'utf8'));
});
beforeEach(async () => {
  await db.exec(`DELETE FROM clan_members; DELETE FROM clans; DELETE FROM profiles;
    INSERT INTO clans(id,guild_id,name,leader_id,captain_id) VALUES('${first}','${guildA}','Clan A','${player}','2709490297'),('${second}','${guildB}','Clan B','${next}','368197391');
    INSERT INTO profiles(id,ff_uid,ff_guild_id) VALUES('${player}','2709490297','${guildA}');`);
});
afterAll(() => db.close());
async function memberships() { return (await db.query('SELECT clan_id,role,status FROM clan_members WHERE user_id=$1 ORDER BY clan_id', [player])).rows; }
async function access(clan: string) { return (await db.query<{ member: boolean; leader: boolean }>('SELECT is_active_member($1,$2) member,is_clan_leader($1,$2) leader', [clan,player])).rows[0]; }

it('joins the verified registered clan without a leader accepting anyone', async () => {
  expect(await memberships()).toEqual([{ clan_id: first, role: 'leader', status: 'active' }]);
  expect(await access(first)).toEqual({ member: true, leader: true });
});
it('keeps a leaver as an EX GAMING player without old clan or chat access', async () => {
  await db.exec(`UPDATE profiles SET ff_guild_id=NULL WHERE id='${player}'`);
  expect(await access(first)).toEqual({ member: false, leader: false });
  expect((await db.query('SELECT id,ff_guild_id FROM profiles')).rows).toEqual([{ id: player, ff_guild_id: null }]);
});
it('moves a member automatically to the other registered guild without approval', async () => {
  await db.exec(`UPDATE profiles SET ff_guild_id='${guildB}' WHERE id='${player}'`);
  expect(await memberships()).toEqual([{ clan_id: first, role: 'member', status: 'removed' }, { clan_id: second, role: 'member', status: 'active' }]);
  expect(await access(second)).toEqual({ member: true, leader: false });
});
it('shows an unregistered real captain and demotes the former captain to member', async () => {
  await db.exec(`SELECT sync_verified_captain('${first}','9322162937')`);
  expect(await access(first)).toEqual({ member: true, leader: false });
  expect(await memberships()).toEqual([{ clan_id: first, role: 'member', status: 'active' }]);
  expect((await db.query('SELECT captain_id,captain_match FROM clans WHERE id=$1', [first])).rows).toEqual([{ captain_id: '9322162937', captain_match: false }]);
});
it('binds the real captain when that person registers later', async () => {
  await db.exec(`SELECT sync_verified_captain('${first}','9322162937'); INSERT INTO profiles(id,ff_uid,ff_guild_id) VALUES('${next}','9322162937','${guildA}')`);
  expect((await db.query('SELECT leader_id,captain_match FROM clans WHERE id=$1', [first])).rows).toEqual([{ leader_id: next, captain_match: true }]);
  expect((await db.query('SELECT role,status FROM clan_members WHERE user_id=$1', [next])).rows).toEqual([{ role: 'leader', status: 'active' }]);
});
it('does not suspend or delete a clan when its founder leaves', async () => {
  await db.exec(`UPDATE profiles SET ff_guild_id='${guildB}' WHERE id='${player}'`);
  expect((await db.query('SELECT status FROM clans WHERE id=$1', [first])).rows).toEqual([{ status: 'approved' }]);
});
it('joins existing players when their game clan is registered in the future', async () => {
  await db.exec(`UPDATE clans SET status='pending' WHERE id='${second}'; UPDATE profiles SET ff_guild_id='${guildB}' WHERE id='${player}'; UPDATE clans SET status='approved' WHERE id='${second}'`);
  expect(await access(second)).toEqual({ member: true, leader: false });
});
it('preserves last confirmed affiliation during an outage', async () => {
  await db.exec(`UPDATE profiles SET ff_status='unavailable' WHERE id='${player}'`);
  expect(await access(first)).toEqual({ member: true, leader: true });
});
it('never grants clan or captain access to a banned player', async () => {
  await db.exec(`UPDATE profiles SET banned=true WHERE id='${player}'`);
  expect(await access(first)).toEqual({ member: false, leader: false });
});
it('counts transferred players only in their real current clan', async () => {
  await db.exec(`UPDATE profiles SET ff_guild_id='${guildB}' WHERE id='${player}'`);
  expect((await db.query('SELECT * FROM clan_member_counts() ORDER BY clan_id')).rows).toEqual([{ clan_id: first, members: 0 }, { clan_id: second, members: 1 }]);
});
it('does not manufacture the incoming captain affiliation from an old guild snapshot', async () => {
  await db.exec(`INSERT INTO profiles(id,ff_uid,ff_guild_id) VALUES('${next}','9322162937','${guildB}'); SELECT sync_verified_captain('${first}','9322162937')`);
  expect((await db.query('SELECT ff_guild_id FROM profiles WHERE id=$1',[next])).rows).toEqual([{ ff_guild_id: guildB }]);
  expect((await db.query('SELECT captain_match FROM clans WHERE id=$1',[first])).rows).toEqual([{ captain_match: false }]);
});
it('reserves refreshes once and blocks duplicate calls across devices', async () => {
  await db.exec(`UPDATE profiles SET ff_checked_at=now()-interval '1 hour' WHERE id='${player}'`);
  expect((await db.query('SELECT id FROM claim_game_affiliations($1,1,false)', [player])).rows).toHaveLength(1);
  expect((await db.query('SELECT id FROM claim_game_affiliations($1,1,false)', [player])).rows).toHaveLength(0);
});
it('rejects an older verified response so it cannot undo a new clan change', async () => {
  expect((await db.query('SELECT save_verified_game_account($1,$2,$3,$4,$5,$6,$7) saved', [player,'2709490297','Player',50,guildB,null,'2000-01-01T00:00:00Z'])).rows).toEqual([{ saved: false }]);
  expect(await access(first)).toEqual({ member: true, leader: true });
});
it('players cannot forge verification or run membership reconciliation directly', async () => {
  await db.exec('SET ROLE authenticated');
  try { await expect(db.query('SELECT reconcile_game_memberships($1)', [player])).rejects.toThrow('permission denied'); }
  finally { await db.exec('RESET ROLE'); }
});
it('former clanmates cannot read a departed player private profile', async () => {
  await db.exec(`INSERT INTO profiles(id,ff_uid,ff_guild_id) VALUES('${next}','9322162937','${guildA}')`);
  expect((await db.query('SELECT can_see_profile($1,$2) allowed',[player,next])).rows).toEqual([{ allowed: true }]);
  await db.exec(`UPDATE profiles SET ff_guild_id='${guildB}' WHERE id='${next}'`);
  expect((await db.query('SELECT can_see_profile($1,$2) allowed',[player,next])).rows).toEqual([{ allowed: false }]);
});