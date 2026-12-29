// 실제 서버 대신 메모리 안의 가짜 Firebase 로 방 기능을 검사한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { GAME_VERSION } from '../src/version.js';

const DB = globalThis.__db = { root: {}, subs: new Set() };
const parts = p => p.split('/').filter(Boolean);
DB.get = p => parts(p).reduce((o, k) => (o == null ? null : o[k] ?? null), DB.root);
DB.put = (p, v) => { const ks = parts(p), last = ks.pop(); let o = DB.root; for (const k of ks) o = o[k] ??= {}; if (v == null) delete o[last]; else o[last] = structuredClone(v); };
DB.fire = () => { for (const s of [...DB.subs]) s(); };
const FAKE = {
  'firebase-app.js': 'export const initializeApp = () => ({});',
  'firebase-auth.js': 'export const getAuth = () => ({}); export const signInAnonymously = async () => ({ user: { uid: globalThis.__uid } });',
  'firebase-firestore.js': ['getFirestore', 'collection', 'doc', 'getDoc', 'getDocs', 'setDoc', 'updateDoc', 'query', 'orderBy', 'limit', 'where', 'getCountFromServer'].map(n => `export const ${n} = () => ({});`).join(''),
  'firebase-database.js': `const D = globalThis.__db, snap = p => ({ val: () => { const v = D.get(p); return v == null ? null : structuredClone(v); }, exists: () => D.get(p) != null, forEach() {} });
    export const getDatabase = () => ({}), ref = (d, p = '') => ({ p }), query = r => r, orderByChild = () => 0, limitToLast = () => 0;
    export const get = async r => snap(r.p); export const set = async (r, v) => { D.put(r.p, v); D.fire(); }; export const remove = async r => { D.put(r.p, null); D.fire(); };
    export const update = async (r, o) => { for (const k in o) D.put((r.p ? r.p + '/' : '') + k, o[k]); D.fire(); };
    export const onValue = (r, cb) => { const f = () => cb(snap(r.p)); D.subs.add(f); f(); return () => D.subs.delete(f); };
    export const onDisconnect = () => ({ remove: async () => {}, cancel: async () => {} });
    export const runTransaction = async (r, fn) => { const n = fn(D.get(r.p)); if (n === undefined) return { committed: false }; D.put(r.p, n); D.fire(); return { committed: true, snapshot: snap(r.p) }; };`,
};
registerHooks({
  resolve: (s, c, next) => (s.startsWith('https://www.gstatic.com/firebasejs/') ? { url: 'fake:' + s.split('/').pop(), shortCircuit: true } : next(s, c)),
  load: (u, c, next) => (u.startsWith('fake:') ? { format: 'module', source: FAKE[u.slice(5)], shortCircuit: true } : next(u, c)),
});
globalThis.window = globalThis;
const { createFirebaseBackend } = await import('../src/backend-firebase.js');
const client = uid => { globalThis.__uid = uid; return createFirebaseBackend({}, { databaseURL: 'x' }, { setUserUid() { }, loadUser: () => ({ uid, name: uid }), LANE_ORDER: [1, 0, 2], FIXED_ROOM: { code: 'FREEWC', title: '연습', laps: 3 } }); };
const kit = { motor: 'atomic', tire: 'mid', kit: 'k' };

test('같은 버전끼리는 만나고, 다른 버전은 참가도 관전도 막는다', async () => {
  const a = await client('a'), b = await client('b'), c = await client('c'), room = await a.createRoom({ title: 't', laps: 3, ...kit });
  assert.equal(DB.get(`rooms/${room.code}/players/1/ver`), GAME_VERSION);
  assert.equal((await b.joinRoom(room.code, kit)).players.length, 2);
  DB.put(`rooms/${room.code}/players/0/ver`, GAME_VERSION + 1);
  await assert.rejects(c.joinRoom(room.code, kit), /새로고침/); await assert.rejects(c.spectateRoom(room.code), /새로고침/);
  globalThis.NATIVE = {}; await assert.rejects(c.joinRoom(room.code, kit), /앱을 업데이트/); delete globalThis.NATIVE;
  assert.equal(Object.keys(DB.get(`rooms/${room.code}/players`)).length, 2);
});
test('끊겨서 자리가 비워져도 다시 앉을 수 있다', async () => {
  const a = await client('a2'), b = await client('b2'), room = await a.createRoom({ title: 't', laps: 3, ...kit }); await b.joinRoom(room.code, kit);
  DB.put(`rooms/${room.code}/players/0`, null);
  assert.deepEqual((await b.joinRoom(room.code, kit)).players.map(p => p.uid).sort(), ['a2', 'b2']);
});
test('고정 방: 비어 있으면 누구나, 예전 버전이 있으면 안내', async () => {
  const a = await client('a3'), s = await a.joinRoom('FREEWC', kit); assert.equal(s.hostUid, 'a3');
  DB.put('rooms/FREEWC/players/1/ver', null);
  await assert.rejects((await client('b3')).joinRoom('FREEWC', kit), /예전 버전/);
});
