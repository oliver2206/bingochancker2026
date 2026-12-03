export interface DirtyDozenCase {
  id: string;
  description: string;
  path: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expectedResult: 'PERMISSION_DENIED';
  auth: {
    uid?: string;
    email?: string;
    email_verified?: boolean;
  } | null;
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_SECURITY_CASES: DirtyDozenCase[] = [
  {
    id: 'DD-01',
    description: 'Unauthenticated client attempts to mutate /games/main',
    path: '/games/main',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    auth: null,
    payload: { calledNumbers: [7] },
  },
  {
    id: 'DD-02',
    description: 'Non-owner user attempts self-admin escalation in /admins',
    path: '/admins/attacker_uid',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    auth: { uid: 'attacker_uid', email: 'attacker@example.com', email_verified: true },
    payload: {
      uid: 'attacker_uid',
      email: 'attacker@example.com',
      displayName: 'Attacker',
      addedByUid: 'attacker_uid',
    },
  },
  {
    id: 'DD-03',
    description: 'Unverified email user attempts to create claim',
    path: '/claims/clm_unverified',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    auth: {
      uid: 'spoof_uid',
      email: 'oliveriinathanieltolentino@gmail.com',
      email_verified: false,
    },
    payload: { gameId: 'main', cardId: 'CARD-101', status: 'PENDING' },
  },
  {
    id: 'DD-04',
    description: 'Player attempts to submit claim under another UID',
    path: '/claims/clm_spoof_uid',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    auth: { uid: 'player_a', email: 'playera@example.com', email_verified: true },
    payload: { gameId: 'main', submittedByUid: 'player_b', status: 'PENDING' },
  },
  {
    id: 'DD-05',
    description: 'Player attempts to create an already-APPROVED claim',
    path: '/claims/clm_auto_approve',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    auth: { uid: 'player_a', email: 'playera@example.com', email_verified: true },
    payload: { gameId: 'main', submittedByUid: 'player_a', status: 'APPROVED' },
  },
  {
    id: 'DD-06',
    description: 'Shadow field injection on /cards create',
    path: '/cards/CARD-SHADOW',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    auth: {
      uid: 'owner_uid',
      email: 'oliveriinathanieltolentino@gmail.com',
      email_verified: true,
    },
    payload: { gameId: 'main', label: 'Shadow', gridFlat: [], extraGhostField: true },
  },
  {
    id: 'DD-07',
    description: 'Orphaned card referencing missing gameId',
    path: '/cards/CARD-ORPHAN',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    auth: {
      uid: 'owner_uid',
      email: 'oliveriinathanieltolentino@gmail.com',
      email_verified: true,
    },
    payload: { gameId: 'missing_game', label: 'Orphan', gridFlat: [] },
  },
  {
    id: 'DD-08',
    description: 'Oversized / invalid document ID poisoning guard',
    path: `/claims/${'A'.repeat(200)}`,
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    auth: { uid: 'player_a', email: 'playera@example.com', email_verified: true },
    payload: { gameId: 'main', submittedByUid: 'player_a', status: 'PENDING' },
  },
  {
    id: 'DD-09',
    description: 'Client-forged timestamp rejected on /games/main update',
    path: '/games/main',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    auth: {
      uid: 'owner_uid',
      email: 'oliveriinathanieltolentino@gmail.com',
      email_verified: true,
    },
    payload: { updatedAt: '2020-01-01T00:00:00.000Z' },
  },
  {
    id: 'DD-10',
    description: 'Array length overflow on /games/main calledNumbers',
    path: '/games/main',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    auth: {
      uid: 'owner_uid',
      email: 'oliveriinathanieltolentino@gmail.com',
      email_verified: true,
    },
    payload: { calledNumbers: Array.from({ length: 80 }, (_, i) => i + 1) },
  },
  {
    id: 'DD-11',
    description: 'Unfiltered /claims list query rejected for non-admin user',
    path: '/claims',
    operation: 'list',
    expectedResult: 'PERMISSION_DENIED',
    auth: { uid: 'player_a', email: 'playera@example.com', email_verified: true },
  },
  {
    id: 'DD-12',
    description: 'Tampering with immutable playerName during claim resolution',
    path: '/claims/clm_1',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    auth: {
      uid: 'owner_uid',
      email: 'oliveriinathanieltolentino@gmail.com',
      email_verified: true,
    },
    payload: { status: 'APPROVED', playerName: 'Tampered Name' },
  },
];
