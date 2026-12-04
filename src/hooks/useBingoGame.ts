import { useCallback, useEffect, useRef, useState } from 'react';
import {
  EmailAuthProvider,
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  onIdTokenChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  type User,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ADMIN_USERNAME,
  BOOTSTRAPPED_ADMIN_EMAIL,
  LEGACY_ADMIN_USERNAME,
  OperationType,
  auth,
  db,
  getFriendlyFirestoreError,
  handleFirestoreError,
} from '../firebase';
import {
  BLUEPRINT_CONSTRAINTS,
  CARD_PACK_SIZE,
  MAX_HALL_CARDS,
  appendGridToPackFlat,
  createDefaultCustomPattern,
  evaluateCard,
  extractGridFromPackFlat,
  flatToGrid,
  flatToMask,
  generateRandomCardGrid,
  gridToFlat,
  maskToFlat,
  validateCardGrid,
  type BingoCardRecord,
  type BingoClaim,
  type BingoGameState,
  type BingoGrid,
  type ClaimStatus,
  type PatternType,
} from '../lib/bingo';
import {
  getCurrentOriginHost,
  getDeviceLabel,
  getOrCreateDeviceId,
} from '../lib/deviceSession';

export interface AdminAuthState {
  loading: boolean;
  signedIn: boolean;
  emailVerified: boolean;
  authenticated: boolean;
  isOwner: boolean;
  isAdmin: boolean;
  uid: string | null;
  email: string | null;
  displayName: string | null;
  sessionNotice: string | null;
  sessionError: string | null;
}

export interface DelegatedAdminRecord {
  uid: string;
  email: string;
  displayName: string;
  addedByUid: string;
  createdAt: string;
}

export interface AdminSessionRecord {
  sessionId: string;
  uid: string;
  email: string;
  deviceName: string;
  origin: string;
  status: 'AUTHORIZED' | 'REVOKED';
  createdAt: string;
  lastActiveAt: string;
  isCurrent: boolean;
}

const GAME_DOC_ID = 'main';

const FALLBACK_GAME_META = {
  roundNumber: 1,
  roundTitle: 'Evening Main Session',
  calledNumbers: [] as number[],
  pattern: 'ANY_LINE' as PatternType,
  customPatternMask: createDefaultCustomPattern(),
  freeSpaceEnabled: true,
  updatedAt: new Date().toISOString(),
};

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') {
    return val;
  }
  return new Date().toISOString();
}

function sanitizeCardId(rawId: string): string {
  const cleaned = rawId
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '-')
    .slice(0, BLUEPRINT_CONSTRAINTS.ID_MAX);
  return cleaned || `CARD-${Date.now().toString(36).toUpperCase()}`;
}

function sortCardsByNaturalId(list: BingoCardRecord[]): BingoCardRecord[] {
  const len = list.length;
  if (len <= 1) return list.slice();

  const prefixes = new Array<string>(len);
  const nums = new Int32Array(len);
  const order = new Int32Array(len);

  for (let i = 0; i < len; i++) {
    order[i] = i;
    const id = list[i].id;
    let digitStart = id.length;
    while (digitStart > 0) {
      const code = id.charCodeAt(digitStart - 1);
      if (code >= 48 && code <= 57) {
        digitStart--;
      } else {
        break;
      }
    }
    if (digitStart < id.length && id.length - digitStart <= 9) {
      prefixes[i] = id.slice(0, digitStart);
      nums[i] = Number.parseInt(id.slice(digitStart), 10);
    } else {
      prefixes[i] = id;
      nums[i] = -1;
    }
  }

  order.sort((ia, ib) => {
    const na = nums[ia];
    const nb = nums[ib];
    if (na >= 0 && nb >= 0 && prefixes[ia] === prefixes[ib]) {
      return na - nb;
    }
    const ida = list[ia].id;
    const idb = list[ib].id;
    return ida < idb ? -1 : ida > idb ? 1 : 0;
  });

  const result = new Array<BingoCardRecord>(len);
  for (let i = 0; i < len; i++) {
    result[i] = list[order[i]];
  }
  return result;
}

export function resolveLoginIdentifierToEmail(identifier: string): string | null {
  const trimmed = identifier.trim().toLowerCase();
  if (!trimmed) return null;
  if (trimmed === ADMIN_USERNAME || trimmed === LEGACY_ADMIN_USERNAME) {
    return BOOTSTRAPPED_ADMIN_EMAIL;
  }
  if (BLUEPRINT_CONSTRAINTS.EMAIL_PATTERN.test(trimmed)) {
    return trimmed;
  }
  return null;
}

export function useBingoGame() {
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [emailVerifiedState, setEmailVerifiedState] = useState(false);
  const [authRevision, setAuthRevision] = useState(0);
  const [isDelegatedAdmin, setIsDelegatedAdmin] = useState(false);
  const [checkingRole, setCheckingRole] = useState(true);

  const [sessionAuthorized, setSessionAuthorized] = useState(false);
  const [checkingSession, setCheckingSession] = useState(false);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [activeSessions, setActiveSessions] = useState<AdminSessionRecord[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);

  const [gameMeta, setGameMeta] = useState(FALLBACK_GAME_META);
  const gameMetaRef = useRef(FALLBACK_GAME_META);
  const [gameDocExists, setGameDocExists] = useState<boolean | null>(null);
  const [cards, setCards] = useState<BingoCardRecord[]>([]);
  const [claims, setClaims] = useState<BingoClaim[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const seedingRef = useRef(false);
  const gameDocExistsRef = useRef<boolean | null>(null);
  const legacyCardsRef = useRef<BingoCardRecord[]>([]);
  const packCardsRef = useRef<BingoCardRecord[]>([]);
  const packDocsRef = useRef<
    Map<string, { cardIds: string[]; labels: string[]; gridsFlat: number[]; createdAt: string }>
  >(new Map());
  const cardToPackRef = useRef<Map<string, string>>(new Map());
  const justSignedInRef = useRef(false);
  const localLogoutRef = useRef(false);

  const isOwner = Boolean(
    emailVerifiedState &&
      authUser?.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
  );
  const isAdmin = isOwner || isDelegatedAdmin;

  const authState: AdminAuthState = {
    loading: !authReady || checkingRole || (isAdmin && checkingSession),
    signedIn: Boolean(authUser),
    emailVerified: emailVerifiedState,
    authenticated: isAdmin && sessionAuthorized,
    isOwner,
    isAdmin,
    uid: authUser?.uid ?? null,
    email: authUser?.email ?? null,
    displayName:
      authUser?.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
        ? ADMIN_USERNAME
        : authUser?.displayName ?? authUser?.email ?? null,
    sessionNotice,
    sessionError,
  };

  // Track Firebase Auth state & check delegated admin doc if needed
  useEffect(() => {
    const unsubscribe = onIdTokenChanged(auth, (user) => {
      setAuthUser(user);
      setEmailVerifiedState(Boolean(user?.emailVerified));
      setAuthRevision((v) => v + 1);
      setAuthReady(true);

      if (!user || !user.emailVerified) {
        setIsDelegatedAdmin(false);
        setCheckingRole(false);
        setSessionAuthorized(false);
        setCheckingSession(false);
        setCurrentSessionId(null);
        setActiveSessions([]);
        return;
      }

      if (user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
        setIsDelegatedAdmin(false);
        setCheckingRole(false);
        setCheckingSession(true);
        return;
      }

      setCheckingRole(true);
      void getDoc(doc(db, 'admins', user.uid))
        .then((snap) => {
          const allowed = snap.exists();
          setIsDelegatedAdmin(allowed);
          if (allowed) {
            setCheckingSession(true);
          }
        })
        .catch(() => {
          setIsDelegatedAdmin(false);
        })
        .finally(() => {
          setCheckingRole(false);
        });
    });

    return () => unsubscribe();
  }, []);

  // Device session registration & real-time remote sign-out enforcement
  useEffect(() => {
    if (!authReady || checkingRole || !isAdmin || !authUser || !emailVerifiedState) {
      return;
    }

    const deviceId = getOrCreateDeviceId();
    const mySessionId = `${authUser.uid}_${deviceId}`.slice(0, BLUEPRINT_CONSTRAINTS.UID_MAX);
    setCurrentSessionId(mySessionId);
    setCheckingSession(true);
    setSessionError(null);

    const sessionRef = doc(db, 'adminSessions', mySessionId);
    let writingSession = false;

    const handleSessionSyncFailure = (err: unknown, op: OperationType) => {
      const friendly = getFriendlyFirestoreError(err);
      setSessionError(friendly);
      setError(friendly);
      setCheckingSession(false);
      // Do not lock the verified hall owner out as "unauthorized" if device session telemetry fails (e.g. quota/offline).
      // Server-side Firestore security rules still verify isAdmin() on every admin write.
      if (isOwner) {
        setSessionAuthorized(true);
      } else {
        setSessionAuthorized(false);
      }
      try {
        handleFirestoreError(err, op, `adminSessions/${mySessionId}`);
      } catch {
        // Error info already logged to console by handleFirestoreError
      }
    };

    const unsubMySession = onSnapshot(
      sessionRef,
      (snap) => {
        const email = (authUser.email || '').slice(0, BLUEPRINT_CONSTRAINTS.EMAIL_MAX);
        const deviceName = getDeviceLabel();
        const origin = getCurrentOriginHost();

        if (!snap.exists()) {
          if (localLogoutRef.current) {
            setCheckingSession(false);
            return;
          }
          if (writingSession) return;
          writingSession = true;
          justSignedInRef.current = false;
          void setDoc(sessionRef, {
            sessionId: mySessionId,
            uid: authUser.uid,
            email,
            deviceName,
            origin,
            status: 'AUTHORIZED',
            createdAt: serverTimestamp(),
            lastActiveAt: serverTimestamp(),
          })
            .catch((err) => {
              writingSession = false;
              handleSessionSyncFailure(err, OperationType.CREATE);
            })
            .finally(() => {
              writingSession = false;
            });
          return;
        }

        const data = snap.data();
        const status = data.status === 'REVOKED' ? 'REVOKED' : 'AUTHORIZED';

        if (status === 'REVOKED') {
          if (justSignedInRef.current && !writingSession) {
            writingSession = true;
            justSignedInRef.current = false;
            void updateDoc(sessionRef, {
              deviceName,
              origin,
              status: 'AUTHORIZED',
              lastActiveAt: serverTimestamp(),
            })
              .catch((err) => {
                writingSession = false;
                handleSessionSyncFailure(err, OperationType.UPDATE);
              })
              .finally(() => {
                writingSession = false;
              });
            return;
          }

          setSessionAuthorized(false);
          setCheckingSession(false);
          if (!localLogoutRef.current) {
            setSessionNotice(
              'This device session was logged out remotely. Sign in again to authorize this device.'
            );
            void signOut(auth);
          }
          return;
        }

        if (justSignedInRef.current && !writingSession) {
          justSignedInRef.current = false;
          writingSession = true;
          void updateDoc(sessionRef, {
            deviceName,
            origin,
            status: 'AUTHORIZED',
            lastActiveAt: serverTimestamp(),
          })
            .catch(() => {
              // Ignore non-fatal timestamp refresh failure
            })
            .finally(() => {
              writingSession = false;
            });
        }

        localLogoutRef.current = false;
        setSessionNotice(null);
        setSessionError(null);
        setSessionAuthorized(true);
        setCheckingSession(false);
      },
      (err) => {
        handleSessionSyncFailure(err, OperationType.GET);
      }
    );

    return () => {
      unsubMySession();
    };
  }, [authReady, checkingRole, isAdmin, isOwner, authUser, emailVerifiedState, authRevision]);

  // Subscribe to all authorized/revoked device sessions for this admin
  useEffect(() => {
    if (!authReady || checkingRole || !isAdmin || !sessionAuthorized || !authUser) {
      setActiveSessions([]);
      return;
    }

    const sessionsRef = collection(db, 'adminSessions');
    const sessionsQuery = isOwner
      ? sessionsRef
      : query(sessionsRef, where('uid', '==', authUser.uid));

    const unsubSessions = onSnapshot(
      sessionsQuery,
      (snap) => {
        const list: AdminSessionRecord[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            sessionId: d.id,
            uid: typeof data.uid === 'string' ? data.uid : '',
            email: typeof data.email === 'string' ? data.email : '',
            deviceName: typeof data.deviceName === 'string' ? data.deviceName : 'Browser Session',
            origin: typeof data.origin === 'string' ? data.origin : 'unknown',
            status: data.status === 'REVOKED' ? 'REVOKED' : 'AUTHORIZED',
            createdAt: timestampToIso(data.createdAt),
            lastActiveAt: timestampToIso(data.lastActiveAt),
            isCurrent: d.id === currentSessionId,
          };
        });
        list.sort((a, b) => {
          if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
          if (a.status !== b.status) return a.status === 'AUTHORIZED' ? -1 : 1;
          return b.lastActiveAt.localeCompare(a.lastActiveAt);
        });
        setActiveSessions(list);
      },
      (err) => {
        setError(getFriendlyFirestoreError(err));
        handleFirestoreError(err, OperationType.LIST, 'adminSessions');
      }
    );

    return () => unsubSessions();
  }, [authReady, checkingRole, isAdmin, sessionAuthorized, authUser, isOwner, currentSessionId]);

  // Subscribe to public live game state (/games/main) and registered cards (/cards)
  useEffect(() => {
    const gameRef = doc(db, 'games', GAME_DOC_ID);
    const unsubGame = onSnapshot(
      gameRef,
      (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data();
          gameDocExistsRef.current = true;
          setGameDocExists(true);
          const nextMeta = {
            roundNumber: typeof data.roundNumber === 'number' ? data.roundNumber : 1,
            roundTitle:
              typeof data.roundTitle === 'string' && data.roundTitle.trim()
                ? data.roundTitle
                : 'Evening Main Session',
            calledNumbers: Array.isArray(data.calledNumbers)
              ? data.calledNumbers.filter((n): n is number => typeof n === 'number')
              : [],
            pattern: (typeof data.pattern === 'string' ? data.pattern : 'ANY_LINE') as PatternType,
            customPatternMask: flatToMask(data.customPatternFlat),
            freeSpaceEnabled:
              typeof data.freeSpaceEnabled === 'boolean' ? data.freeSpaceEnabled : true,
            updatedAt: timestampToIso(data.updatedAt),
          };
          gameMetaRef.current = nextMeta;
          setGameMeta(nextMeta);
        } else {
          gameDocExistsRef.current = false;
          setGameDocExists(false);
          gameMetaRef.current = FALLBACK_GAME_META;
          setGameMeta(FALLBACK_GAME_META);
        }
        setLoading(false);
        setError(null);
      },
      (err) => {
        setLoading(false);
        setError(getFriendlyFirestoreError(err));
        handleFirestoreError(err, OperationType.GET, `games/${GAME_DOC_ID}`);
      }
    );

    const syncMergedCards = () => {
      const legacy = legacyCardsRef.current;
      const packed = packCardsRef.current;
      if (legacy.length === 0) {
        setCards(sortCardsByNaturalId(packed));
        return;
      }
      if (packed.length === 0) {
        setCards(sortCardsByNaturalId(legacy));
        return;
      }
      const seen = new Set<string>();
      const merged: BingoCardRecord[] = [];
      for (let i = 0; i < packed.length; i++) {
        seen.add(packed[i].id);
        merged.push(packed[i]);
      }
      for (let i = 0; i < legacy.length; i++) {
        if (!seen.has(legacy[i].id)) {
          merged.push(legacy[i]);
        }
      }
      setCards(sortCardsByNaturalId(merged));
    };

    const cardsQuery = query(collection(db, 'cards'), where('gameId', '==', GAME_DOC_ID));
    const unsubCards = onSnapshot(
      cardsQuery,
      (snapshot) => {
        const loaded: BingoCardRecord[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            label: typeof data.label === 'string' ? data.label : d.id,
            grid: flatToGrid(data.gridFlat),
            createdAt: timestampToIso(data.createdAt),
          };
        });
        legacyCardsRef.current = loaded;
        syncMergedCards();
      },
      (err) => {
        setError(getFriendlyFirestoreError(err));
        handleFirestoreError(err, OperationType.LIST, 'cards');
      }
    );

    const cardPacksQuery = query(collection(db, 'cardPacks'), where('gameId', '==', GAME_DOC_ID));
    const unsubCardPacks = onSnapshot(
      cardPacksQuery,
      (snapshot) => {
        const nextPackDocs = new Map<
          string,
          { cardIds: string[]; labels: string[]; gridsFlat: number[]; createdAt: string }
        >();
        const nextCardToPack = new Map<string, string>();
        const unpacked: BingoCardRecord[] = [];

        for (const d of snapshot.docs) {
          const data = d.data();
          const cardIds = Array.isArray(data.cardIds) ? (data.cardIds as string[]) : [];
          const labels = Array.isArray(data.labels) ? (data.labels as string[]) : [];
          const gridsFlat = Array.isArray(data.gridsFlat) ? (data.gridsFlat as number[]) : [];
          const createdIso = timestampToIso(data.createdAt);

          nextPackDocs.set(d.id, {
            cardIds,
            labels,
            gridsFlat,
            createdAt: createdIso,
          });

          for (let i = 0; i < cardIds.length; i++) {
            const id = typeof cardIds[i] === 'string' ? cardIds[i] : '';
            if (!id) continue;
            const label = typeof labels[i] === 'string' ? labels[i] : id;
            nextCardToPack.set(id, d.id);
            unpacked.push({
              id,
              label,
              grid: extractGridFromPackFlat(gridsFlat, i),
              createdAt: createdIso,
            });
          }
        }

        packDocsRef.current = nextPackDocs;
        cardToPackRef.current = nextCardToPack;
        packCardsRef.current = unpacked;
        syncMergedCards();
      },
      (err) => {
        setError(getFriendlyFirestoreError(err));
        handleFirestoreError(err, OperationType.LIST, 'cardPacks');
      }
    );

    return () => {
      unsubGame();
      unsubCards();
      unsubCardPacks();
    };
  }, []);

  // Subscribe to claims only when auth is ready & user is signed in
  useEffect(() => {
    if (!authReady || checkingRole) return;

    if (!authUser || !emailVerifiedState) {
      setClaims([]);
      return;
    }

    if (isOwner && !sessionAuthorized) {
      setClaims([]);
      return;
    }

    const claimsRef = collection(db, 'claims');
    const claimsQuery = isOwner
      ? claimsRef
      : query(claimsRef, where('submittedByUid', '==', authUser.uid));

    const unsubClaims = onSnapshot(
      claimsQuery,
      (snapshot) => {
        const loaded: BingoClaim[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            cardId: typeof data.cardId === 'string' ? data.cardId : 'MANUAL-CARD',
            playerName: typeof data.playerName === 'string' ? data.playerName : 'Floor Player',
            grid: flatToGrid(data.gridFlat),
            isValid: Boolean(data.isValid),
            matchedPatternNames: Array.isArray(data.matchedPatternNames)
              ? data.matchedPatternNames.filter((s): s is string => typeof s === 'string')
              : [],
            missingCount: typeof data.missingCount === 'number' ? data.missingCount : 0,
            status: (typeof data.status === 'string' ? data.status : 'PENDING') as ClaimStatus,
            submittedAt: timestampToIso(data.submittedAt),
          };
        });
        loaded.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
        setClaims(loaded);
      },
      (err) => {
        setError(getFriendlyFirestoreError(err));
        handleFirestoreError(err, OperationType.LIST, 'claims');
      }
    );

    return () => unsubClaims();
  }, [authReady, checkingRole, authUser, emailVerifiedState, isOwner, sessionAuthorized]);

  // Ensure /games/main exists in Firestore once an admin unlocks (cards start empty at 0)
  const ensureGameSeeded = useCallback(async () => {
    if (seedingRef.current) return;
    seedingRef.current = true;
    try {
      const gameRef = doc(db, 'games', GAME_DOC_ID);
      const existingSnap = await getDoc(gameRef);
      if (!existingSnap.exists()) {
        await setDoc(gameRef, {
          roundNumber: 1,
          roundTitle: 'Evening Main Session',
          calledNumbers: [],
          pattern: 'ANY_LINE',
          customPatternFlat: maskToFlat(createDefaultCustomPattern()),
          freeSpaceEnabled: true,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `games/${GAME_DOC_ID}`);
    } finally {
      seedingRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (isAdmin && sessionAuthorized && gameDocExists === false) {
      void ensureGameSeeded();
    }
  }, [isAdmin, sessionAuthorized, gameDocExists, ensureGameSeeded]);

  const gameState: BingoGameState = {
    ...gameMeta,
    cards,
    claims,
  };

  const loginWithCredentials = useCallback(
    async (usernameOrEmail: string, password: string): Promise<void> => {
      const resolvedEmail = resolveLoginIdentifierToEmail(usernameOrEmail);
      if (!resolvedEmail) {
        throw new Error('Invalid admin username or email.');
      }

      localLogoutRef.current = false;
      justSignedInRef.current = true;
      setSessionNotice(null);
      setSessionError(null);
      try {
        const cred = await signInWithEmailAndPassword(auth, resolvedEmail, password);
        if (!cred.user.emailVerified) {
          try {
            await sendEmailVerification(cred.user);
          } catch {
            // Avoid failing sign-in if verification email was recently sent (auth/too-many-requests)
          }
        }
        setAuthRevision((v) => v + 1);
      } catch (err) {
        justSignedInRef.current = false;
        throw err;
      }
    },
    []
  );

  const loginWithGoogle = useCallback(async (): Promise<void> => {
    localLogoutRef.current = false;
    justSignedInRef.current = true;
    setSessionNotice(null);
    setSessionError(null);
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
      setAuthRevision((v) => v + 1);
    } catch (err) {
      justSignedInRef.current = false;
      throw err;
    }
  }, []);

  const registerAdminCredentials = useCallback(
    async (usernameOrEmail: string, password: string): Promise<void> => {
      const resolvedEmail = resolveLoginIdentifierToEmail(usernameOrEmail);
      if (!resolvedEmail || resolvedEmail.toLowerCase() !== BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
        throw new Error(`Use admin username "${ADMIN_USERNAME}" to register the owner account.`);
      }

      localLogoutRef.current = false;
      justSignedInRef.current = true;
      setSessionNotice(null);
      try {
        const cred = await createUserWithEmailAndPassword(auth, resolvedEmail, password);
        if (!cred.user.emailVerified) {
          await sendEmailVerification(cred.user);
        }
      } catch (err) {
        justSignedInRef.current = false;
        throw err;
      }
    },
    []
  );

  const sendAdminPasswordReset = useCallback(async (usernameOrEmail: string): Promise<string> => {
    const resolvedEmail = resolveLoginIdentifierToEmail(usernameOrEmail);
    if (!resolvedEmail) {
      throw new Error(`Enter admin username "${ADMIN_USERNAME}" or your admin email.`);
    }
    await sendPasswordResetEmail(auth, resolvedEmail);
    return `Password reset email sent to ${resolvedEmail}.`;
  }, []);

  const resendVerificationEmail = useCallback(async (): Promise<void> => {
    if (!auth.currentUser) {
      throw new Error('No signed-in account found.');
    }
    await sendEmailVerification(auth.currentUser);
  }, []);

  const reloadAdminVerification = useCallback(async (): Promise<boolean> => {
    const current = auth.currentUser;
    if (!current) return false;
    await current.reload();
    if (!current.emailVerified) {
      return false;
    }

    // Force-refresh ID token so Firestore rules immediately see email_verified == true
    await current.getIdToken(true);
    setAuthUser(current);
    setEmailVerifiedState(true);
    setAuthRevision((v) => v + 1);

    if (current.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
      setIsDelegatedAdmin(false);
      setCheckingRole(false);
      setCheckingSession(true);
    } else {
      setCheckingRole(true);
      try {
        const snap = await getDoc(doc(db, 'admins', current.uid));
        const allowed = snap.exists();
        setIsDelegatedAdmin(allowed);
        if (allowed) {
          setCheckingSession(true);
        }
      } catch {
        setIsDelegatedAdmin(false);
      } finally {
        setCheckingRole(false);
      }
    }
    return true;
  }, []);

  const changeAdminPassword = useCallback(
    async (currentPassword: string, newPassword: string): Promise<void> => {
      const currentUser = auth.currentUser;
      if (!currentUser || !currentUser.email) {
        throw new Error('You must be signed in to change your password.');
      }
      const credential = EmailAuthProvider.credential(currentUser.email, currentPassword);
      await reauthenticateWithCredential(currentUser, credential);
      await updatePassword(currentUser, newPassword);
    },
    []
  );

  const logoutAdmin = useCallback(async (): Promise<void> => {
    localLogoutRef.current = true;
    setSessionNotice(null);
    if (currentSessionId) {
      try {
        await updateDoc(doc(db, 'adminSessions', currentSessionId), {
          status: 'REVOKED',
          lastActiveAt: serverTimestamp(),
        });
      } catch {
        // Proceed with local sign-out even if remote update fails
      }
    }
    setSessionAuthorized(false);
    await signOut(auth);
  }, [currentSessionId]);

  const revokeDeviceSession = useCallback(
    async (sessionId: string): Promise<void> => {
      if (sessionId === currentSessionId) {
        await logoutAdmin();
        return;
      }
      const path = `adminSessions/${sessionId}`;
      try {
        await updateDoc(doc(db, 'adminSessions', sessionId), {
          status: 'REVOKED',
          lastActiveAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [currentSessionId, logoutAdmin]
  );

  const authorizeDeviceSession = useCallback(async (sessionId: string): Promise<void> => {
    const path = `adminSessions/${sessionId}`;
    try {
      await updateDoc(doc(db, 'adminSessions', sessionId), {
        status: 'AUTHORIZED',
        lastActiveAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  }, []);

  const removeDeviceSession = useCallback(async (sessionId: string): Promise<void> => {
    const path = `adminSessions/${sessionId}`;
    try {
      await deleteDoc(doc(db, 'adminSessions', sessionId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }, []);

  const revokeAllOtherSessions = useCallback(async (): Promise<number> => {
    const targets = activeSessions.filter(
      (s) => !s.isCurrent && s.status === 'AUTHORIZED'
    );
    if (targets.length === 0) return 0;

    const batch = writeBatch(db);
    for (const target of targets) {
      batch.update(doc(db, 'adminSessions', target.sessionId), {
        status: 'REVOKED',
        lastActiveAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
      return targets.length;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'adminSessions');
    }
  }, [activeSessions]);

  const drawBall = useCallback(async (): Promise<number | null> => {
    const prevMeta = gameMetaRef.current;
    const calledSet = new Set(prevMeta.calledNumbers);
    const available: number[] = [];
    for (let n = 1; n <= 75; n++) {
      if (!calledSet.has(n)) available.push(n);
    }
    if (available.length === 0) return null;

    const next = available[Math.floor(Math.random() * available.length)];
    const nextCalled = [...prevMeta.calledNumbers, next];
    const optimisticMeta = {
      ...prevMeta,
      calledNumbers: nextCalled,
      updatedAt: new Date().toISOString(),
    };
    gameMetaRef.current = optimisticMeta;
    setGameMeta(optimisticMeta);

    try {
      await updateDoc(doc(db, 'games', GAME_DOC_ID), {
        calledNumbers: nextCalled,
        updatedAt: serverTimestamp(),
      });
      return next;
    } catch (err) {
      gameMetaRef.current = prevMeta;
      setGameMeta(prevMeta);
      handleFirestoreError(err, OperationType.UPDATE, `games/${GAME_DOC_ID}`);
    }
  }, []);

  const toggleNumber = useCallback(async (num: number): Promise<boolean> => {
    if (!Number.isInteger(num) || num < 1 || num > 75) {
      throw new Error('Ball number must be an integer between 1 and 75.');
    }
    const prevMeta = gameMetaRef.current;
    const exists = prevMeta.calledNumbers.includes(num);
    const nextCalled = exists
      ? prevMeta.calledNumbers.filter((n) => n !== num)
      : [...prevMeta.calledNumbers, num];

    const optimisticMeta = {
      ...prevMeta,
      calledNumbers: nextCalled,
      updatedAt: new Date().toISOString(),
    };
    gameMetaRef.current = optimisticMeta;
    setGameMeta(optimisticMeta);

    try {
      await updateDoc(doc(db, 'games', GAME_DOC_ID), {
        calledNumbers: nextCalled,
        updatedAt: serverTimestamp(),
      });
      return !exists;
    } catch (err) {
      gameMetaRef.current = prevMeta;
      setGameMeta(prevMeta);
      handleFirestoreError(err, OperationType.UPDATE, `games/${GAME_DOC_ID}`);
    }
  }, []);

  const undoLastCall = useCallback(async (): Promise<void> => {
    const prevMeta = gameMetaRef.current;
    if (prevMeta.calledNumbers.length === 0) return;
    const nextCalled = prevMeta.calledNumbers.slice(0, -1);
    const optimisticMeta = {
      ...prevMeta,
      calledNumbers: nextCalled,
      updatedAt: new Date().toISOString(),
    };
    gameMetaRef.current = optimisticMeta;
    setGameMeta(optimisticMeta);

    try {
      await updateDoc(doc(db, 'games', GAME_DOC_ID), {
        calledNumbers: nextCalled,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      gameMetaRef.current = prevMeta;
      setGameMeta(prevMeta);
      handleFirestoreError(err, OperationType.UPDATE, `games/${GAME_DOC_ID}`);
    }
  }, []);

  const resetRound = useCallback(async (): Promise<void> => {
    const prevMeta = gameMetaRef.current;
    const nextRound = Math.min(prevMeta.roundNumber + 1, 100000);
    const optimisticMeta = {
      ...prevMeta,
      roundNumber: nextRound,
      calledNumbers: [],
      updatedAt: new Date().toISOString(),
    };
    gameMetaRef.current = optimisticMeta;
    setGameMeta(optimisticMeta);

    try {
      await updateDoc(doc(db, 'games', GAME_DOC_ID), {
        roundNumber: nextRound,
        calledNumbers: [],
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      gameMetaRef.current = prevMeta;
      setGameMeta(prevMeta);
      handleFirestoreError(err, OperationType.UPDATE, `games/${GAME_DOC_ID}`);
    }
  }, []);

  const updateSettings = useCallback(
    async (settings: {
      pattern?: PatternType;
      customPatternMask?: boolean[][];
      freeSpaceEnabled?: boolean;
      roundTitle?: string;
    }): Promise<void> => {
      const prevMeta = gameMetaRef.current;
      const optimisticMeta = { ...prevMeta, updatedAt: new Date().toISOString() };
      const payload: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (settings.pattern !== undefined) {
        payload.pattern = settings.pattern;
        optimisticMeta.pattern = settings.pattern;
      }
      if (settings.customPatternMask !== undefined) {
        payload.customPatternFlat = maskToFlat(settings.customPatternMask);
        optimisticMeta.customPatternMask = settings.customPatternMask;
      }
      if (typeof settings.freeSpaceEnabled === 'boolean') {
        payload.freeSpaceEnabled = settings.freeSpaceEnabled;
        optimisticMeta.freeSpaceEnabled = settings.freeSpaceEnabled;
      }
      if (typeof settings.roundTitle === 'string') {
        const cleanedTitle = settings.roundTitle
          .trim()
          .slice(0, BLUEPRINT_CONSTRAINTS.ROUND_TITLE_MAX);
        if (!cleanedTitle) {
          throw new Error('Round title cannot be empty.');
        }
        payload.roundTitle = cleanedTitle;
        optimisticMeta.roundTitle = cleanedTitle;
      }

      gameMetaRef.current = optimisticMeta;
      setGameMeta(optimisticMeta);

      try {
        await updateDoc(doc(db, 'games', GAME_DOC_ID), payload);
      } catch (err) {
        gameMetaRef.current = prevMeta;
        setGameMeta(prevMeta);
        handleFirestoreError(err, OperationType.UPDATE, `games/${GAME_DOC_ID}`);
      }
    },
    []
  );

  const ensureMainGameDoc = useCallback(async () => {
    if (gameDocExistsRef.current === true) return;
    const gameRef = doc(db, 'games', GAME_DOC_ID);
    const snap = await getDoc(gameRef);
    if (!snap.exists()) {
      await setDoc(gameRef, {
        roundNumber: gameMeta.roundNumber,
        roundTitle: gameMeta.roundTitle,
        calledNumbers: gameMeta.calledNumbers,
        pattern: gameMeta.pattern,
        customPatternFlat: maskToFlat(gameMeta.customPatternMask),
        freeSpaceEnabled: gameMeta.freeSpaceEnabled,
        updatedAt: serverTimestamp(),
      });
    }
    gameDocExistsRef.current = true;
    setGameDocExists(true);
  }, [
    gameMeta.roundNumber,
    gameMeta.roundTitle,
    gameMeta.calledNumbers,
    gameMeta.pattern,
    gameMeta.customPatternMask,
    gameMeta.freeSpaceEnabled,
  ]);

  const generateCards = useCallback(
    async (count = 5): Promise<BingoCardRecord[]> => {
      await ensureMainGameDoc();
      const safeCount = Math.min(Math.max(1, Math.floor(count)), 20);
      let maxNum = 100;
      for (const c of cards) {
        const match = /^CARD-(\d+)$/.exec(c.id);
        if (match) {
          const parsed = Number.parseInt(match[1], 10);
          if (parsed > maxNum) maxNum = parsed;
        }
      }

      const batch = writeBatch(db);
      const added: BingoCardRecord[] = [];
      const nowIso = new Date().toISOString();

      for (let i = 1; i <= safeCount; i++) {
        const nextNum = maxNum + i;
        const id = `CARD-${nextNum}`;
        const label = `Hall Card #${nextNum}`.slice(0, BLUEPRINT_CONSTRAINTS.CARD_LABEL_MAX);
        const grid = generateRandomCardGrid();

        batch.set(doc(db, 'cards', id), {
          gameId: GAME_DOC_ID,
          label,
          gridFlat: gridToFlat(grid),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        added.push({ id, label, grid, createdAt: nowIso });
      }

      try {
        await batch.commit();
        return added;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'cards');
      }
    },
    [cards, ensureMainGameDoc]
  );

  const importCardsBatch = useCallback(
    async (
      cardsToImport: { id?: string; label: string; grid: BingoGrid }[],
      onProgress?: (done: number, total: number) => void
    ): Promise<number> => {
      if (cardsToImport.length === 0) return 0;
      await ensureMainGameDoc();

      const capped = cardsToImport.slice(0, MAX_HALL_CARDS);
      const total = capped.length;
      const packPrefix = `PACK-${Date.now().toString(36).toUpperCase()}`;
      const packsPerCommit = 10; // 10 packs * 300 cards = 3,000 cards per commit

      let saved = 0;
      let batch = writeBatch(db);
      let opsInBatch = 0;

      for (let i = 0; i < total; i += CARD_PACK_SIZE) {
        const slice = capped.slice(i, i + CARD_PACK_SIZE);
        const cardIds: string[] = [];
        const labels: string[] = [];
        const gridsFlat: number[] = [];

        for (let j = 0; j < slice.length; j++) {
          const item = slice[j];
          const cleanId = sanitizeCardId(
            item.id || `CARD-${Date.now().toString(36)}-${i + j + 1}`
          );
          const cleanLabel =
            item.label.trim().slice(0, BLUEPRINT_CONSTRAINTS.CARD_LABEL_MAX) || cleanId;
          cardIds.push(cleanId);
          labels.push(cleanLabel);
          appendGridToPackFlat(item.grid, gridsFlat);
        }

        const packId = `${packPrefix}-${Math.floor(i / CARD_PACK_SIZE)}`;
        batch.set(doc(db, 'cardPacks', packId), {
          gameId: GAME_DOC_ID,
          cardIds,
          labels,
          gridsFlat,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        opsInBatch++;
        saved += slice.length;

        if (opsInBatch >= packsPerCommit || i + CARD_PACK_SIZE >= total) {
          try {
            await batch.commit();
          } catch (err) {
            handleFirestoreError(err, OperationType.CREATE, 'cardPacks');
          }
          onProgress?.(saved, total);
          batch = writeBatch(db);
          opsInBatch = 0;
          if (i + CARD_PACK_SIZE < total) {
            await new Promise((resolve) => setTimeout(resolve, 20));
          }
        }
      }

      return total;
    },
    [ensureMainGameDoc]
  );

  const generateBulkCards = useCallback(
    async (count = 1000, onProgress?: (done: number, total: number) => void): Promise<number> => {
      await ensureMainGameDoc();
      const safeCount = Math.min(Math.max(1, Math.floor(count)), MAX_HALL_CARDS);
      let maxNum = 100;
      for (const c of cards) {
        const match = /^CARD-(\d+)$/.exec(c.id);
        if (match) {
          const parsed = Number.parseInt(match[1], 10);
          if (parsed > maxNum) maxNum = parsed;
        }
      }

      const packPrefix = `PACK-${Date.now().toString(36).toUpperCase()}`;
      const packsPerCommit = 10; // 3,000 cards per Firestore batch commit
      let created = 0;
      let batch = writeBatch(db);
      let opsInBatch = 0;

      for (let i = 0; i < safeCount; i += CARD_PACK_SIZE) {
        const packCount = Math.min(CARD_PACK_SIZE, safeCount - i);
        const cardIds: string[] = [];
        const labels: string[] = [];
        const gridsFlat: number[] = [];

        for (let j = 0; j < packCount; j++) {
          const seq = maxNum + i + j + 1;
          cardIds.push(`CARD-${seq}`);
          labels.push(`Fiesta Card #${String(seq).padStart(8, '0')}`.slice(0, BLUEPRINT_CONSTRAINTS.CARD_LABEL_MAX));
          const grid = generateRandomCardGrid(seq * 7919 + 42);
          appendGridToPackFlat(grid, gridsFlat);
        }

        const packId = `${packPrefix}-${Math.floor(i / CARD_PACK_SIZE)}`;
        batch.set(doc(db, 'cardPacks', packId), {
          gameId: GAME_DOC_ID,
          cardIds,
          labels,
          gridsFlat,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        opsInBatch++;
        created += packCount;

        if (opsInBatch >= packsPerCommit || i + CARD_PACK_SIZE >= safeCount) {
          try {
            await batch.commit();
          } catch (err) {
            handleFirestoreError(err, OperationType.CREATE, 'cardPacks');
          }
          onProgress?.(created, safeCount);
          batch = writeBatch(db);
          opsInBatch = 0;
          if (i + CARD_PACK_SIZE < safeCount) {
            await new Promise((resolve) => setTimeout(resolve, 20));
          }
        }
      }

      return safeCount;
    },
    [cards, ensureMainGameDoc]
  );

  const saveCard = useCallback(
    async (payload: { id?: string; label: string; grid: BingoGrid }): Promise<BingoCardRecord> => {
      const validation = validateCardGrid(payload.grid);
      if (!validation.valid) {
        throw new Error(validation.errors[0] ?? 'Card grid has errors.');
      }
      await ensureMainGameDoc();

      const cleanLabel =
        payload.label.trim().slice(0, BLUEPRINT_CONSTRAINTS.CARD_LABEL_MAX) || 'Custom Hall Card';

      const existing = payload.id ? cards.find((c) => c.id === payload.id) : undefined;
      const cardId = existing
        ? existing.id
        : sanitizeCardId(payload.id || `CARD-${Date.now().toString(36)}`);

      const packId = existing ? cardToPackRef.current.get(cardId) : undefined;
      if (packId) {
        const packData = packDocsRef.current.get(packId);
        if (packData) {
          const idx = packData.cardIds.indexOf(cardId);
          if (idx >= 0) {
            const nextLabels = [...packData.labels];
            nextLabels[idx] = cleanLabel;
            const nextGridsFlat = [...packData.gridsFlat];
            const encoded: number[] = [];
            appendGridToPackFlat(payload.grid, encoded);
            for (let k = 0; k < 25; k++) {
              nextGridsFlat[idx * 25 + k] = encoded[k];
            }
            try {
              await updateDoc(doc(db, 'cardPacks', packId), {
                labels: nextLabels,
                gridsFlat: nextGridsFlat,
                updatedAt: serverTimestamp(),
              });
              return {
                id: cardId,
                label: cleanLabel,
                grid: payload.grid,
                createdAt: existing?.createdAt ?? new Date().toISOString(),
              };
            } catch (err) {
              handleFirestoreError(err, OperationType.UPDATE, `cardPacks/${packId}`);
            }
          }
        }
      }

      const path = `cards/${cardId}`;
      try {
        if (existing) {
          await updateDoc(doc(db, 'cards', cardId), {
            label: cleanLabel,
            gridFlat: gridToFlat(payload.grid),
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'cards', cardId), {
            gameId: GAME_DOC_ID,
            label: cleanLabel,
            gridFlat: gridToFlat(payload.grid),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        return {
          id: cardId,
          label: cleanLabel,
          grid: payload.grid,
          createdAt: existing?.createdAt ?? new Date().toISOString(),
        };
      } catch (err) {
        handleFirestoreError(err, existing ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [cards, ensureMainGameDoc]
  );

  const deleteCard = useCallback(async (id: string): Promise<void> => {
    const packId = cardToPackRef.current.get(id);
    if (packId) {
      const packData = packDocsRef.current.get(packId);
      if (packData) {
        const idx = packData.cardIds.indexOf(id);
        if (idx >= 0) {
          const nextCardIds = packData.cardIds.filter((_, i) => i !== idx);
          const nextLabels = packData.labels.filter((_, i) => i !== idx);
          const nextGridsFlat = packData.gridsFlat.filter(
            (_, i) => i < idx * 25 || i >= (idx + 1) * 25
          );
          try {
            if (nextCardIds.length === 0) {
              await deleteDoc(doc(db, 'cardPacks', packId));
            } else {
              await updateDoc(doc(db, 'cardPacks', packId), {
                cardIds: nextCardIds,
                labels: nextLabels,
                gridsFlat: nextGridsFlat,
                updatedAt: serverTimestamp(),
              });
            }
            return;
          } catch (err) {
            handleFirestoreError(err, OperationType.DELETE, `cardPacks/${packId}`);
          }
        }
      }
    }

    const path = `cards/${id}`;
    try {
      await deleteDoc(doc(db, 'cards', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }, []);

  const submitClaim = useCallback(
    async (payload: {
      cardId: string;
      playerName: string;
      grid: BingoGrid;
    }): Promise<BingoClaim> => {
      const currentUser = auth.currentUser;
      if (!currentUser || !currentUser.emailVerified) {
        throw new Error('Sign in with a verified account (Admin Login) to submit claims to the hall queue.');
      }

      const evalResult = evaluateCard(
        payload.grid,
        gameMeta.calledNumbers,
        gameMeta.pattern,
        gameMeta.customPatternMask,
        gameMeta.freeSpaceEnabled
      );
      if (!evalResult.isValidGrid) {
        throw new Error(evalResult.gridErrors[0] ?? 'Card grid has errors.');
      }

      const cleanCardId = sanitizeCardId(payload.cardId || 'MANUAL-CARD');
      const cleanPlayerName =
        (payload.playerName || currentUser.displayName || 'Floor Player')
          .trim()
          .slice(0, BLUEPRINT_CONSTRAINTS.PLAYER_NAME_MAX) || 'Floor Player';

      const claimId = `CLM-${Date.now().toString(36).toUpperCase()}-${Math.random()
        .toString(36)
        .slice(2, 6)
        .toUpperCase()}`;

      const path = `claims/${claimId}`;
      try {
        await setDoc(doc(db, 'claims', claimId), {
          gameId: GAME_DOC_ID,
          cardId: cleanCardId,
          playerName: cleanPlayerName,
          submittedByUid: currentUser.uid,
          gridFlat: gridToFlat(payload.grid),
          isValid: evalResult.isBingo,
          matchedPatternNames: evalResult.matchedPatternNames.slice(0, 20).map((n) => n.slice(0, 60)),
          missingCount: Math.min(Math.max(0, evalResult.closestRemaining), 25),
          status: 'PENDING',
          submittedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        return {
          id: claimId,
          cardId: cleanCardId,
          playerName: cleanPlayerName,
          grid: payload.grid,
          isValid: evalResult.isBingo,
          matchedPatternNames: evalResult.matchedPatternNames,
          missingCount: evalResult.closestRemaining,
          status: 'PENDING',
          submittedAt: new Date().toISOString(),
        };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [gameMeta.calledNumbers, gameMeta.pattern, gameMeta.customPatternMask, gameMeta.freeSpaceEnabled]
  );

  const resolveClaim = useCallback(async (id: string, status: ClaimStatus): Promise<void> => {
    const path = `claims/${id}`;
    try {
      await updateDoc(doc(db, 'claims', id), {
        status,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  }, []);

  const clearClaims = useCallback(async (): Promise<void> => {
    if (claims.length === 0) return;
    const batchSize = 400;
    try {
      for (let i = 0; i < claims.length; i += batchSize) {
        const chunk = claims.slice(i, i + batchSize);
        const batch = writeBatch(db);
        for (const c of chunk) {
          batch.delete(doc(db, 'claims', c.id));
        }
        await batch.commit();
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'claims');
    }
  }, [claims]);

  const clearCards = useCallback(
    async (onProgress?: (deleted: number, total: number) => void): Promise<void> => {
      const batchSize = 200;
      const totalEstimate = Math.max(cards.length, 1);
      let deletedCardEstimate = 0;

      // 1. Delete all loaded /cardPacks documents first (300 cards per doc = instant 30k deletion)
      const knownPackIds = Array.from(packDocsRef.current.keys());
      const seenPackIds = new Set<string>();
      try {
        for (let i = 0; i < knownPackIds.length; i += batchSize) {
          const chunk = knownPackIds.slice(i, i + batchSize);
          const batch = writeBatch(db);
          let chunkCards = 0;
          for (const packId of chunk) {
            seenPackIds.add(packId);
            chunkCards += packDocsRef.current.get(packId)?.cardIds.length ?? 0;
            batch.delete(doc(db, 'cardPacks', packId));
          }
          await batch.commit();
          deletedCardEstimate += chunkCards;
          onProgress?.(Math.min(deletedCardEstimate, totalEstimate), totalEstimate);
          if (i + batchSize < knownPackIds.length) {
            await new Promise((resolve) => setTimeout(resolve, 25));
          }
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, 'cardPacks');
      }

      // Sweep any remaining /cardPacks docs
      while (true) {
        let remainingPacks;
        try {
          remainingPacks = await getDocs(
            query(collection(db, 'cardPacks'), where('gameId', '==', GAME_DOC_ID), limit(batchSize))
          );
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, 'cardPacks');
        }
        const leftoverPacks = remainingPacks.docs.filter((d) => !seenPackIds.has(d.id));
        if (remainingPacks.empty || leftoverPacks.length === 0) break;

        try {
          const batch = writeBatch(db);
          let chunkCards = 0;
          for (const d of leftoverPacks) {
            seenPackIds.add(d.id);
            const data = d.data();
            chunkCards += Array.isArray(data.cardIds) ? data.cardIds.length : 1;
            batch.delete(d.ref);
          }
          await batch.commit();
          deletedCardEstimate += chunkCards;
          onProgress?.(deletedCardEstimate, Math.max(totalEstimate, deletedCardEstimate));
          await new Promise((resolve) => setTimeout(resolve, 25));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, 'cardPacks');
        }
      }

      // 2. Delete all individual /cards documents in safe 200-doc batches
      const seenIds = new Set<string>();
      const initialIds = legacyCardsRef.current.map((c) => c.id);
      try {
        for (let i = 0; i < initialIds.length; i += batchSize) {
          const chunk = initialIds.slice(i, i + batchSize);
          const batch = writeBatch(db);
          for (const id of chunk) {
            seenIds.add(id);
            batch.delete(doc(db, 'cards', id));
          }
          await batch.commit();
          deletedCardEstimate += chunk.length;
          onProgress?.(Math.min(deletedCardEstimate, totalEstimate), totalEstimate);
          if (i + batchSize < initialIds.length) {
            await new Promise((resolve) => setTimeout(resolve, 25));
          }
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, 'cards');
      }

      // Sweep any remaining /cards documents
      while (true) {
        let remainingSnap;
        try {
          remainingSnap = await getDocs(
            query(collection(db, 'cards'), where('gameId', '==', GAME_DOC_ID), limit(batchSize))
          );
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, 'cards');
        }

        const leftoverDocs = remainingSnap.docs.filter((d) => !seenIds.has(d.id));
        if (remainingSnap.empty || leftoverDocs.length === 0) {
          break;
        }

        try {
          const batch = writeBatch(db);
          for (const d of leftoverDocs) {
            seenIds.add(d.id);
            batch.delete(d.ref);
          }
          await batch.commit();
          deletedCardEstimate += leftoverDocs.length;
          onProgress?.(deletedCardEstimate, Math.max(totalEstimate, deletedCardEstimate));
          await new Promise((resolve) => setTimeout(resolve, 25));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, 'cards');
        }
      }

      legacyCardsRef.current = [];
      packCardsRef.current = [];
      packDocsRef.current = new Map();
      cardToPackRef.current = new Map();
      setCards([]);
    },
    [cards.length]
  );

  const deleteTargetCards = useCallback(
    async (
      targetCount: number,
      onProgress?: (deleted: number, total: number) => void
    ): Promise<number> => {
      if (cards.length === 0) return 0;
      const safeTarget = Math.min(Math.max(1, Math.floor(targetCount)), cards.length);
      if (safeTarget >= cards.length) {
        const total = cards.length;
        await clearCards(onProgress);
        return total;
      }

      // Delete from the newest / highest-numbered cards at the tail of the list
      const targetCards = cards.slice(cards.length - safeTarget);
      const deleteSet = new Set<string>();
      for (let i = 0; i < targetCards.length; i++) {
        deleteSet.add(targetCards[i].id);
      }

      type DeleteOp =
        | { kind: 'deletePack'; packId: string; cardCount: number }
        | {
            kind: 'updatePack';
            packId: string;
            cardIds: string[];
            labels: string[];
            gridsFlat: number[];
            cardCount: number;
          }
        | { kind: 'deleteLegacy'; cardId: string; cardCount: number };

      const ops: DeleteOp[] = [];

      for (const [packId, packData] of packDocsRef.current.entries()) {
        let removeCount = 0;
        for (let i = 0; i < packData.cardIds.length; i++) {
          if (deleteSet.has(packData.cardIds[i])) {
            removeCount++;
          }
        }
        if (removeCount === 0) continue;

        if (removeCount === packData.cardIds.length) {
          ops.push({ kind: 'deletePack', packId, cardCount: removeCount });
        } else {
          const nextCardIds: string[] = [];
          const nextLabels: string[] = [];
          const nextGridsFlat: number[] = [];
          for (let i = 0; i < packData.cardIds.length; i++) {
            const id = packData.cardIds[i];
            if (!deleteSet.has(id)) {
              nextCardIds.push(id);
              nextLabels.push(packData.labels[i] ?? id);
              const base = i * 25;
              for (let k = 0; k < 25; k++) {
                nextGridsFlat.push(packData.gridsFlat[base + k] ?? 0);
              }
            }
          }
          ops.push({
            kind: 'updatePack',
            packId,
            cardIds: nextCardIds,
            labels: nextLabels,
            gridsFlat: nextGridsFlat,
            cardCount: removeCount,
          });
        }
      }

      for (let i = 0; i < targetCards.length; i++) {
        const id = targetCards[i].id;
        if (!cardToPackRef.current.has(id)) {
          ops.push({ kind: 'deleteLegacy', cardId: id, cardCount: 1 });
        }
      }

      const batchSize = 200;
      let deletedSoFar = 0;

      for (let i = 0; i < ops.length; i += batchSize) {
        const chunk = ops.slice(i, i + batchSize);
        const batch = writeBatch(db);
        let chunkCardCount = 0;

        for (const op of chunk) {
          chunkCardCount += op.cardCount;
          if (op.kind === 'deletePack') {
            batch.delete(doc(db, 'cardPacks', op.packId));
          } else if (op.kind === 'updatePack') {
            batch.update(doc(db, 'cardPacks', op.packId), {
              cardIds: op.cardIds,
              labels: op.labels,
              gridsFlat: op.gridsFlat,
              updatedAt: serverTimestamp(),
            });
          } else {
            batch.delete(doc(db, 'cards', op.cardId));
          }
        }

        try {
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, 'cardPacks');
        }

        deletedSoFar += chunkCardCount;
        onProgress?.(Math.min(deletedSoFar, safeTarget), safeTarget);
        if (i + batchSize < ops.length) {
          await new Promise((resolve) => setTimeout(resolve, 20));
        }
      }

      return safeTarget;
    },
    [cards, clearCards]
  );

  const listDelegatedAdmins = useCallback(async (): Promise<DelegatedAdminRecord[]> => {
    if (!isOwner) return [];
    try {
      const snap = await getDocs(collection(db, 'admins'));
      return snap.docs.map((d) => {
        const data = d.data();
        return {
          uid: d.id,
          email: typeof data.email === 'string' ? data.email : '',
          displayName: typeof data.displayName === 'string' ? data.displayName : 'Co-Admin',
          addedByUid: typeof data.addedByUid === 'string' ? data.addedByUid : '',
          createdAt: timestampToIso(data.createdAt),
        };
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'admins');
    }
  }, [isOwner]);

  const addDelegatedAdmin = useCallback(
    async (payload: { uid: string; email: string; displayName: string }): Promise<void> => {
      const currentUser = auth.currentUser;
      if (!currentUser || !isOwner) {
        throw new Error('Only the hall owner can add delegated admins.');
      }

      const uid = payload.uid.trim();
      const email = payload.email.trim().toLowerCase();
      const displayName =
        payload.displayName.trim().slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX) || 'Hall Admin';

      if (!BLUEPRINT_CONSTRAINTS.ID_PATTERN.test(uid) || uid.length > BLUEPRINT_CONSTRAINTS.UID_MAX) {
        throw new Error('Invalid Firebase UID format.');
      }
      if (
        !BLUEPRINT_CONSTRAINTS.EMAIL_PATTERN.test(email) ||
        email.length > BLUEPRINT_CONSTRAINTS.EMAIL_MAX
      ) {
        throw new Error('Enter a valid email address.');
      }

      const path = `admins/${uid}`;
      try {
        await setDoc(doc(db, 'admins', uid), {
          uid,
          email,
          displayName,
          addedByUid: currentUser.uid,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [isOwner]
  );

  const removeDelegatedAdmin = useCallback(
    async (uid: string): Promise<void> => {
      if (!isOwner) {
        throw new Error('Only the hall owner can remove delegated admins.');
      }
      const path = `admins/${uid}`;
      try {
        await deleteDoc(doc(db, 'admins', uid));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [isOwner]
  );

  const retryAdminSession = useCallback(() => {
    localLogoutRef.current = false;
    justSignedInRef.current = true;
    setSessionError(null);
    setAuthRevision((v) => v + 1);
  }, []);

  return {
    gameState,
    loading,
    error,
    authState,
    activeSessions,
    loginWithCredentials,
    loginWithGoogle,
    registerAdminCredentials,
    sendAdminPasswordReset,
    resendVerificationEmail,
    reloadAdminVerification,
    retryAdminSession,
    changeAdminPassword,
    logoutAdmin,
    revokeDeviceSession,
    authorizeDeviceSession,
    removeDeviceSession,
    revokeAllOtherSessions,
    drawBall,
    toggleNumber,
    undoLastCall,
    resetRound,
    updateSettings,
    generateCards,
    generateBulkCards,
    importCardsBatch,
    saveCard,
    deleteCard,
    submitClaim,
    resolveClaim,
    clearClaims,
    clearCards,
    deleteTargetCards,
    listDelegatedAdmins,
    addDelegatedAdmin,
    removeDelegatedAdmin,
  };
}
