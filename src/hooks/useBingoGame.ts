import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  getFriendlyFirestoreError,
  googleProvider,
  handleFirestoreError,
} from '../firebase';
import {
  BLUEPRINT_CONSTRAINTS,
  createDefaultCustomPattern,
  createInitialCards,
  evaluateCard,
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

export interface AdminAuthState {
  loading: boolean;
  signedIn: boolean;
  emailVerified: boolean;
  authenticated: boolean;
  isOwner: boolean;
  uid: string | null;
  email: string | null;
  displayName: string | null;
}

export interface DelegatedAdminRecord {
  uid: string;
  email: string;
  displayName: string;
  addedByUid: string;
  createdAt: string;
}

const GAME_DOC_ID = 'main';
const INITIAL_CARDS = createInitialCards(12);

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

export function useBingoGame() {
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isDelegatedAdmin, setIsDelegatedAdmin] = useState(false);
  const [checkingRole, setCheckingRole] = useState(true);

  const [gameMeta, setGameMeta] = useState(FALLBACK_GAME_META);
  const [gameDocExists, setGameDocExists] = useState<boolean | null>(null);
  const [cards, setCards] = useState<BingoCardRecord[]>(INITIAL_CARDS);
  const [claims, setClaims] = useState<BingoClaim[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const seedingRef = useRef(false);
  const gameDocExistsRef = useRef<boolean | null>(null);

  const isOwner = Boolean(
    authUser?.emailVerified &&
      authUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
  );
  const isAdmin = isOwner || isDelegatedAdmin;

  const authState: AdminAuthState = {
    loading: !authReady || checkingRole,
    signedIn: Boolean(authUser),
    emailVerified: Boolean(authUser?.emailVerified),
    authenticated: isAdmin,
    isOwner,
    uid: authUser?.uid ?? null,
    email: authUser?.email ?? null,
    displayName: authUser?.displayName ?? null,
  };

  // Track Firebase Auth state & check delegated admin doc if needed
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);

      if (!user || !user.emailVerified) {
        setIsDelegatedAdmin(false);
        setCheckingRole(false);
        return;
      }

      if (user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
        setIsDelegatedAdmin(false);
        setCheckingRole(false);
        return;
      }

      setCheckingRole(true);
      void getDoc(doc(db, 'admins', user.uid))
        .then((snap) => {
          setIsDelegatedAdmin(snap.exists());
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
          setGameMeta({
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
          });
        } else {
          gameDocExistsRef.current = false;
          setGameDocExists(false);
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

    const cardsQuery = query(collection(db, 'cards'), where('gameId', '==', GAME_DOC_ID));
    const unsubCards = onSnapshot(
      cardsQuery,
      (snapshot) => {
        if (snapshot.empty && gameDocExistsRef.current !== true) {
          setCards(INITIAL_CARDS);
          return;
        }
        const loaded: BingoCardRecord[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            label: typeof data.label === 'string' ? data.label : d.id,
            grid: flatToGrid(data.gridFlat),
            createdAt: timestampToIso(data.createdAt),
          };
        });
        loaded.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
        setCards(loaded.length > 0 || gameDocExistsRef.current === true ? loaded : INITIAL_CARDS);
      },
      (err) => {
        setError(getFriendlyFirestoreError(err));
        handleFirestoreError(err, OperationType.LIST, 'cards');
      }
    );

    return () => {
      unsubGame();
      unsubCards();
    };
  }, []);

  // Subscribe to claims only when auth is ready & user is signed in
  useEffect(() => {
    if (!authReady || checkingRole) return;

    if (!authUser || !authUser.emailVerified) {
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
  }, [authReady, checkingRole, authUser, isOwner]);

  // Ensure /games/main and initial 12 cards are seeded in Firestore once an admin unlocks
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

      const cardsSnap = await getDocs(
        query(collection(db, 'cards'), where('gameId', '==', GAME_DOC_ID))
      );
      if (cardsSnap.empty) {
        const batch = writeBatch(db);
        for (const card of INITIAL_CARDS) {
          batch.set(doc(db, 'cards', card.id), {
            gameId: GAME_DOC_ID,
            label: card.label.slice(0, BLUEPRINT_CONSTRAINTS.CARD_LABEL_MAX),
            gridFlat: gridToFlat(card.grid),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `games/${GAME_DOC_ID}`);
    } finally {
      seedingRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (isAdmin && gameDocExists === false) {
      void ensureGameSeeded();
    }
  }, [isAdmin, gameDocExists, ensureGameSeeded]);

  const gameState: BingoGameState = {
    ...gameMeta,
    cards,
    claims,
  };

  const loginWithGoogle = useCallback(async (): Promise<void> => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const logoutAdmin = useCallback(async (): Promise<void> => {
    await signOut(auth);
  }, []);

  const drawBall = useCallback(async (): Promise<number | null> => {
    const calledSet = new Set(gameMeta.calledNumbers);
    const available: number[] = [];
    for (let n = 1; n <= 75; n++) {
      if (!calledSet.has(n)) available.push(n);
    }
    if (available.length === 0) return null;

    const next = available[Math.floor(Math.random() * available.length)];
    const nextCalled = [...gameMeta.calledNumbers, next];
    try {
      await updateDoc(doc(db, 'games', GAME_DOC_ID), {
        calledNumbers: nextCalled,
        updatedAt: serverTimestamp(),
      });
      return next;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `games/${GAME_DOC_ID}`);
    }
  }, [gameMeta.calledNumbers]);

  const toggleNumber = useCallback(
    async (num: number): Promise<boolean> => {
      if (!Number.isInteger(num) || num < 1 || num > 75) {
        throw new Error('Ball number must be an integer between 1 and 75.');
      }
      const exists = gameMeta.calledNumbers.includes(num);
      const nextCalled = exists
        ? gameMeta.calledNumbers.filter((n) => n !== num)
        : [...gameMeta.calledNumbers, num];

      try {
        await updateDoc(doc(db, 'games', GAME_DOC_ID), {
          calledNumbers: nextCalled,
          updatedAt: serverTimestamp(),
        });
        return !exists;
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `games/${GAME_DOC_ID}`);
      }
    },
    [gameMeta.calledNumbers]
  );

  const undoLastCall = useCallback(async (): Promise<void> => {
    if (gameMeta.calledNumbers.length === 0) return;
    const nextCalled = gameMeta.calledNumbers.slice(0, -1);
    try {
      await updateDoc(doc(db, 'games', GAME_DOC_ID), {
        calledNumbers: nextCalled,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `games/${GAME_DOC_ID}`);
    }
  }, [gameMeta.calledNumbers]);

  const resetRound = useCallback(async (): Promise<void> => {
    try {
      await updateDoc(doc(db, 'games', GAME_DOC_ID), {
        roundNumber: Math.min(gameMeta.roundNumber + 1, 100000),
        calledNumbers: [],
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `games/${GAME_DOC_ID}`);
    }
  }, [gameMeta.roundNumber]);

  const updateSettings = useCallback(
    async (settings: {
      pattern?: PatternType;
      customPatternMask?: boolean[][];
      freeSpaceEnabled?: boolean;
      roundTitle?: string;
    }): Promise<void> => {
      const payload: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (settings.pattern !== undefined) {
        payload.pattern = settings.pattern;
      }
      if (settings.customPatternMask !== undefined) {
        payload.customPatternFlat = maskToFlat(settings.customPatternMask);
      }
      if (typeof settings.freeSpaceEnabled === 'boolean') {
        payload.freeSpaceEnabled = settings.freeSpaceEnabled;
      }
      if (typeof settings.roundTitle === 'string') {
        const cleanedTitle = settings.roundTitle
          .trim()
          .slice(0, BLUEPRINT_CONSTRAINTS.ROUND_TITLE_MAX);
        if (!cleanedTitle) {
          throw new Error('Round title cannot be empty.');
        }
        payload.roundTitle = cleanedTitle;
      }

      try {
        await updateDoc(doc(db, 'games', GAME_DOC_ID), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `games/${GAME_DOC_ID}`);
      }
    },
    []
  );

  const generateCards = useCallback(
    async (count = 5): Promise<BingoCardRecord[]> => {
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
    [cards]
  );

  const saveCard = useCallback(
    async (payload: { id?: string; label: string; grid: BingoGrid }): Promise<BingoCardRecord> => {
      const validation = validateCardGrid(payload.grid);
      if (!validation.valid) {
        throw new Error(validation.errors[0] ?? 'Card grid has errors.');
      }
      const cleanLabel =
        payload.label.trim().slice(0, BLUEPRINT_CONSTRAINTS.CARD_LABEL_MAX) || 'Custom Hall Card';

      const existing = payload.id ? cards.find((c) => c.id === payload.id) : undefined;
      const cardId = existing
        ? existing.id
        : sanitizeCardId(payload.id || `CARD-${Date.now().toString(36)}`);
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
    [cards]
  );

  const deleteCard = useCallback(async (id: string): Promise<void> => {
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
      let currentUser = auth.currentUser;
      if (!currentUser) {
        const cred = await signInWithPopup(auth, googleProvider);
        currentUser = cred.user;
      }
      if (!currentUser.emailVerified) {
        throw new Error('A verified Google account is required to submit claims.');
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
    const batch = writeBatch(db);
    for (const c of claims) {
      batch.delete(doc(db, 'claims', c.id));
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'claims');
    }
  }, [claims]);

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
        throw new Error('Enter a valid Google account email.');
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

  return {
    gameState,
    loading,
    error,
    authState,
    loginWithGoogle,
    logoutAdmin,
    drawBall,
    toggleNumber,
    undoLastCall,
    resetRound,
    updateSettings,
    generateCards,
    saveCard,
    deleteCard,
    submitClaim,
    resolveClaim,
    clearClaims,
    listDelegatedAdmins,
    addDelegatedAdmin,
    removeDelegatedAdmin,
  };
}
