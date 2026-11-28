import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, collection, getDocs, deleteDoc } from 'firebase/firestore';
import fs from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

const ADMIN = { uid: 'admin1', email: 'admin@test.dev' };
const rules = fs.readFileSync('firestore.rules', 'utf8').replace('__ADMIN_EMAILS__', `['${ADMIN.email}']`);
let env: RulesTestEnvironment;

const as = (uid: string, email: string, verified = true) => env.authenticatedContext(uid, { email, email_verified: verified }).firestore();
const admin = () => as(ADMIN.uid, ADMIN.email);
const alice = () => as('alice', 'alice@test.dev');
const bob = () => as('bob', 'bob@test.dev');
const request = { email: 'alice@test.dev', name: 'Alice', status: 'pending', plan: 'free', requestedAt: 1 };

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'tiffin-rules-test', firestore: { rules, host: '127.0.0.1', port: 8080 } });
});
afterAll(() => env.cleanup());
beforeEach(() => env.clearFirestore());

describe('access requests', () => {
  it('a new user can ask for access, but only as pending + free', async () => {
    await assertSucceeds(setDoc(doc(alice(), 'access/alice'), request));
    await env.clearFirestore();
    await assertFails(setDoc(doc(alice(), 'access/alice'), { ...request, status: 'approved' }));
    await assertFails(setDoc(doc(alice(), 'access/alice'), { ...request, plan: 'pro' }));
    await assertFails(setDoc(doc(alice(), 'access/alice'), { ...request, email: 'someone@else.dev' }));
    await assertFails(setDoc(doc(alice(), 'access/bob'), request));
  });

  it('a user cannot approve themselves or read others', async () => {
    await setDoc(doc(alice(), 'access/alice'), request);
    await assertFails(updateDoc(doc(alice(), 'access/alice'), { status: 'approved' }));
    await assertSucceeds(getDoc(doc(alice(), 'access/alice')));
    await assertFails(getDoc(doc(bob(), 'access/alice')));
    await assertFails(getDocs(collection(alice(), 'access')));
  });

  it('the admin can list, approve, revoke and delete', async () => {
    await setDoc(doc(alice(), 'access/alice'), request);
    await assertSucceeds(getDocs(collection(admin(), 'access')));
    await assertSucceeds(updateDoc(doc(admin(), 'access/alice'), { status: 'approved', decidedAt: 2 }));
    await assertSucceeds(updateDoc(doc(admin(), 'access/alice'), { status: 'revoked' }));
    await assertSucceeds(deleteDoc(doc(admin(), 'access/alice')));
  });

  it('an unverified email is not treated as admin', async () => {
    await assertFails(getDocs(collection(as('fake', ADMIN.email, false), 'access')));
  });
});

describe('ledger data', () => {
  it('is blocked until approved, then only for its owner', async () => {
    await setDoc(doc(alice(), 'access/alice'), request);
    await assertFails(setDoc(doc(alice(), 'users/alice'), { startDate: '2026-11-01' }));
    await assertFails(getDoc(doc(alice(), 'users/alice/days/2026-11-02')));

    await updateDoc(doc(admin(), 'access/alice'), { status: 'approved' });
    await assertSucceeds(setDoc(doc(alice(), 'users/alice'), { startDate: '2026-11-01' }));
    await assertSucceeds(setDoc(doc(alice(), 'users/alice/days/2026-11-02'), { cancelled: true }));
    await assertFails(getDoc(doc(bob(), 'users/alice')));

    await updateDoc(doc(admin(), 'access/alice'), { status: 'revoked' });
    await assertFails(getDoc(doc(alice(), 'users/alice')));
  });

  it('works for the admin without any request', async () => {
    await assertSucceeds(setDoc(doc(admin(), `users/${ADMIN.uid}`), { startDate: '2026-11-01' }));
    await assertFails(getDoc(doc(admin(), 'users/alice'))); // admins don't read other people's ledgers
  });

  it('blocks signed-out visitors', async () => {
    const anon = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(anon, 'users/alice')));
    await assertFails(setDoc(doc(anon, 'access/x'), request));
  });
});
