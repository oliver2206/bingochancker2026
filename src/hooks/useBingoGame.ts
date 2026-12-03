import { useCallback, useEffect, useState } from 'react';
import {
  createDefaultCustomPattern,
  createInitialCards,
  type BingoCardRecord,
  type BingoClaim,
  type BingoGameState,
  type BingoGrid,
  type ClaimStatus,
  type PatternType,
} from '../lib/bingo';

export type AuthMode = 'env' | 'claimed' | 'setup';

export interface AdminAuthState {
  configured: boolean;
  authenticated: boolean;
  mode: AuthMode;
  username: string | null;
  emailDeliveryConfigured: boolean;
  hasRecoveryEmail: boolean;
  maskedRecoveryEmail: string | null;
  backendReachable: boolean;
  loading: boolean;
}

export interface AdminAccountDetails {
  username: string;
  recoveryEmail: string;
  mode: 'env' | 'claimed';
  emailDeliveryConfigured: boolean;
  recoveryEmailFromEnv: boolean;
}

const FALLBACK_STATE: BingoGameState = {
  roundNumber: 1,
  roundTitle: 'Evening Main Session',
  calledNumbers: [],
  pattern: 'ANY_LINE',
  customPatternMask: createDefaultCustomPattern(),
  freeSpaceEnabled: true,
  cards: createInitialCards(12),
  claims: [],
  updatedAt: new Date().toISOString(),
};

class UnauthorizedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

async function parseResponseBody(res: Response): Promise<{ json: Record<string, unknown> | null; rawText: string }> {
  const rawText = await res.text();
  if (!rawText) {
    return { json: null, rawText: '' };
  }
  try {
    const parsed = JSON.parse(rawText) as unknown;
    if (parsed && typeof parsed === 'object') {
      return { json: parsed as Record<string, unknown>, rawText };
    }
    return { json: null, rawText };
  } catch {
    return { json: null, rawText };
  }
}

async function apiRequest<T>(
  method: 'GET' | 'POST' | 'DELETE',
  url: string,
  options?: { body?: unknown; token?: string | null }
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options?.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options?.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  let res = await fetch(url, {
    method,
    headers,
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  let { json } = await parseResponseBody(res);

  // Retry once if a restarting proxy returned a transient non-JSON 404/502/503 response
  if (!json && (res.status === 404 || res.status === 502 || res.status === 503)) {
    await new Promise((resolve) => setTimeout(resolve, 600));
    res = await fetch(url, {
      method,
      headers,
      body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const retryParsed = await parseResponseBody(res);
    json = retryParsed.json;
  }

  if (!json) {
    throw new Error(
      `Unable to reach the app backend (/api/* returned HTTP ${res.status}). Use the Development Preview or republish the Shared App so the backend server is active.`
    );
  }

  if (!res.ok) {
    const message = typeof json.error === 'string' ? json.error : 'Request failed';
    if (res.status === 401) {
      throw new UnauthorizedError(message);
    }
    throw new Error(message);
  }

  return json as unknown as T;
}

export function useBingoGame() {
  const [gameState, setGameState] = useState<BingoGameState>(FALLBACK_STATE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Admin session Bearer token is kept strictly in React state memory (never localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [authState, setAuthState] = useState<AdminAuthState>({
    configured: true,
    authenticated: false,
    mode: 'claimed',
    username: null,
    emailDeliveryConfigured: false,
    hasRecoveryEmail: false,
    maskedRecoveryEmail: null,
    backendReachable: true,
    loading: true,
  });

  const refreshAuthStatus = useCallback(async (): Promise<void> => {
    try {
      const data = await apiRequest<{
        configured: boolean;
        authenticated: boolean;
        mode: AuthMode;
        username?: string | null;
        emailDeliveryConfigured?: boolean;
        hasRecoveryEmail?: boolean;
        maskedRecoveryEmail?: string | null;
      }>('GET', '/api/auth/status', { token: adminToken });
      setAuthState({
        configured: Boolean(data.configured),
        authenticated: Boolean(data.authenticated),
        mode: data.mode || 'setup',
        username: data.username ?? null,
        emailDeliveryConfigured: Boolean(data.emailDeliveryConfigured),
        hasRecoveryEmail: Boolean(data.hasRecoveryEmail),
        maskedRecoveryEmail: data.maskedRecoveryEmail ?? null,
        backendReachable: true,
        loading: false,
      });
    } catch {
      setAuthState((prev) => ({
        ...prev,
        backendReachable: false,
        loading: false,
      }));
    }
  }, [adminToken]);

  useEffect(() => {
    let active = true;

    apiRequest<BingoGameState>('GET', '/api/state')
      .then((data) => {
        if (active) {
          setGameState(data);
          setLoading(false);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to reach server');
          setLoading(false);
        }
      });

    void refreshAuthStatus();

    const eventSource = new EventSource('/api/events');
    eventSource.onmessage = (event) => {
      try {
        const nextState = JSON.parse(event.data) as BingoGameState;
        if (active) {
          setGameState(nextState);
          setLoading(false);
          setError(null);
        }
      } catch {
        // Ignore malformed SSE heartbeats
      }
    };

    return () => {
      active = false;
      eventSource.close();
    };
  }, [refreshAuthStatus]);

  const handleAuthError = useCallback((err: unknown) => {
    if (err instanceof UnauthorizedError) {
      setAdminToken(null);
      setAuthState((prev) => ({ ...prev, authenticated: false, username: null }));
    }
    throw err;
  }, []);

  const loginAdmin = useCallback(async (username: string, password: string): Promise<void> => {
    const res = await apiRequest<{
      token: string;
      configured: boolean;
      authenticated: boolean;
      mode: AuthMode;
      username: string;
      emailDeliveryConfigured: boolean;
      hasRecoveryEmail: boolean;
      maskedRecoveryEmail: string | null;
    }>('POST', '/api/auth/login', { body: { username, password } });
    setAdminToken(res.token);
    setAuthState({
      configured: res.configured,
      authenticated: res.authenticated,
      mode: res.mode,
      username: res.username,
      emailDeliveryConfigured: Boolean(res.emailDeliveryConfigured),
      hasRecoveryEmail: Boolean(res.hasRecoveryEmail),
      maskedRecoveryEmail: res.maskedRecoveryEmail ?? null,
      backendReachable: true,
      loading: false,
    });
  }, []);

  const setupAdminPassword = useCallback(
    async (
      username: string,
      recoveryEmail: string,
      password: string,
      confirmPassword: string
    ): Promise<void> => {
      const res = await apiRequest<{
        token: string;
        configured: boolean;
        authenticated: boolean;
        mode: AuthMode;
        username: string;
        emailDeliveryConfigured: boolean;
        hasRecoveryEmail: boolean;
        maskedRecoveryEmail: string | null;
      }>('POST', '/api/auth/setup', {
        body: { username, recoveryEmail, password, confirmPassword },
      });
      setAdminToken(res.token);
      setAuthState({
        configured: res.configured,
        authenticated: res.authenticated,
        mode: res.mode,
        username: res.username,
        emailDeliveryConfigured: Boolean(res.emailDeliveryConfigured),
        hasRecoveryEmail: Boolean(res.hasRecoveryEmail),
        maskedRecoveryEmail: res.maskedRecoveryEmail ?? null,
        backendReachable: true,
        loading: false,
      });
    },
    []
  );

  const requestResetCode = useCallback(async (identifier: string): Promise<string> => {
    const res = await apiRequest<{ message: string }>('POST', '/api/auth/request-reset-code', {
      body: { identifier },
    });
    return res.message;
  }, []);

  const verifyResetCode = useCallback(
    async (code: string, newPassword: string, confirmPassword: string): Promise<void> => {
      const res = await apiRequest<{
        token: string;
        configured: boolean;
        authenticated: boolean;
        mode: AuthMode;
        username: string;
        emailDeliveryConfigured: boolean;
        hasRecoveryEmail: boolean;
        maskedRecoveryEmail: string | null;
      }>('POST', '/api/auth/verify-reset-code', {
        body: { code, newPassword, confirmPassword },
      });
      setAdminToken(res.token);
      setAuthState({
        configured: res.configured,
        authenticated: res.authenticated,
        mode: res.mode,
        username: res.username,
        emailDeliveryConfigured: Boolean(res.emailDeliveryConfigured),
        hasRecoveryEmail: Boolean(res.hasRecoveryEmail),
        maskedRecoveryEmail: res.maskedRecoveryEmail ?? null,
        backendReachable: true,
        loading: false,
      });
    },
    []
  );

  const logoutAdmin = useCallback(async (): Promise<void> => {
    const token = adminToken;
    setAdminToken(null);
    setAuthState((prev) => ({ ...prev, authenticated: false, username: null }));
    try {
      await apiRequest('POST', '/api/auth/logout', { token });
    } catch {
      // Ignore logout network error after local session clear
    }
  }, [adminToken]);

  const fetchAdminAccount = useCallback(async (): Promise<AdminAccountDetails> => {
    try {
      return await apiRequest<AdminAccountDetails>('GET', '/api/admin/account', {
        token: adminToken,
      });
    } catch (err) {
      return handleAuthError(err);
    }
  }, [adminToken, handleAuthError]);

  const updateAdminAccount = useCallback(
    async (username: string, recoveryEmail: string): Promise<AdminAccountDetails> => {
      try {
        const res = await apiRequest<
          AdminAccountDetails & {
            token: string;
            hasRecoveryEmail: boolean;
            maskedRecoveryEmail: string | null;
          }
        >('POST', '/api/admin/account', {
          body: { username, recoveryEmail },
          token: adminToken,
        });
        setAdminToken(res.token);
        setAuthState((prev) => ({
          ...prev,
          username: res.username,
          hasRecoveryEmail: res.hasRecoveryEmail,
          maskedRecoveryEmail: res.maskedRecoveryEmail,
        }));
        return {
          username: res.username,
          recoveryEmail: res.recoveryEmail,
          mode: res.mode,
          emailDeliveryConfigured: res.emailDeliveryConfigured,
          recoveryEmailFromEnv: false,
        };
      } catch (err) {
        return handleAuthError(err);
      }
    },
    [adminToken, handleAuthError]
  );

  const requestAdminEmailCode = useCallback(async (): Promise<{
    sentTo: string | null;
    expiresInMinutes: number;
  }> => {
    try {
      return await apiRequest<{ sentTo: string | null; expiresInMinutes: number }>(
        'POST',
        '/api/admin/account/request-code',
        { token: adminToken }
      );
    } catch (err) {
      return handleAuthError(err);
    }
  }, [adminToken, handleAuthError]);

  const changeAdminPassword = useCallback(
    async (payload: {
      method: 'current_password' | 'email_code';
      currentPassword?: string;
      code?: string;
      newPassword: string;
      confirmPassword: string;
    }): Promise<string> => {
      try {
        const res = await apiRequest<{ token: string; username: string; message: string }>(
          'POST',
          '/api/admin/account/change-password',
          { body: payload, token: adminToken }
        );
        setAdminToken(res.token);
        return res.message;
      } catch (err) {
        return handleAuthError(err);
      }
    },
    [adminToken, handleAuthError]
  );

  const drawBall = useCallback(async (): Promise<number | null> => {
    try {
      const res = await apiRequest<{ drawn: number; state: BingoGameState }>(
        'POST',
        '/api/admin/draw',
        { token: adminToken }
      );
      setGameState(res.state);
      return res.drawn;
    } catch (err) {
      return handleAuthError(err);
    }
  }, [adminToken, handleAuthError]);

  const toggleNumber = useCallback(
    async (num: number): Promise<boolean> => {
      try {
        const res = await apiRequest<{ active: boolean; state: BingoGameState }>(
          'POST',
          '/api/admin/toggle-number',
          { body: { number: num }, token: adminToken }
        );
        setGameState(res.state);
        return res.active;
      } catch (err) {
        return handleAuthError(err);
      }
    },
    [adminToken, handleAuthError]
  );

  const undoLastCall = useCallback(async (): Promise<void> => {
    try {
      const res = await apiRequest<{ state: BingoGameState }>('POST', '/api/admin/undo', {
        token: adminToken,
      });
      setGameState(res.state);
    } catch (err) {
      handleAuthError(err);
    }
  }, [adminToken, handleAuthError]);

  const resetRound = useCallback(async (): Promise<void> => {
    try {
      const res = await apiRequest<{ state: BingoGameState }>('POST', '/api/admin/reset-round', {
        token: adminToken,
      });
      setGameState(res.state);
    } catch (err) {
      handleAuthError(err);
    }
  }, [adminToken, handleAuthError]);

  const updateSettings = useCallback(
    async (settings: {
      pattern?: PatternType;
      customPatternMask?: boolean[][];
      freeSpaceEnabled?: boolean;
      roundTitle?: string;
    }): Promise<void> => {
      try {
        const res = await apiRequest<{ state: BingoGameState }>(
          'POST',
          '/api/admin/settings',
          { body: settings, token: adminToken }
        );
        setGameState(res.state);
      } catch (err) {
        handleAuthError(err);
      }
    },
    [adminToken, handleAuthError]
  );

  const generateCards = useCallback(
    async (count = 5): Promise<BingoCardRecord[]> => {
      try {
        const res = await apiRequest<{ added: BingoCardRecord[]; state: BingoGameState }>(
          'POST',
          '/api/admin/cards/generate',
          { body: { count }, token: adminToken }
        );
        setGameState(res.state);
        return res.added;
      } catch (err) {
        return handleAuthError(err);
      }
    },
    [adminToken, handleAuthError]
  );

  const saveCard = useCallback(
    async (payload: { id?: string; label: string; grid: BingoGrid }): Promise<BingoCardRecord> => {
      try {
        const res = await apiRequest<{ card: BingoCardRecord; state: BingoGameState }>(
          'POST',
          '/api/admin/cards',
          { body: payload, token: adminToken }
        );
        setGameState(res.state);
        return res.card;
      } catch (err) {
        return handleAuthError(err);
      }
    },
    [adminToken, handleAuthError]
  );

  const deleteCard = useCallback(
    async (id: string): Promise<void> => {
      try {
        const res = await apiRequest<{ state: BingoGameState }>(
          'DELETE',
          `/api/admin/cards/${encodeURIComponent(id)}`,
          { token: adminToken }
        );
        setGameState(res.state);
      } catch (err) {
        handleAuthError(err);
      }
    },
    [adminToken, handleAuthError]
  );

  const submitClaim = useCallback(
    async (payload: {
      cardId: string;
      playerName: string;
      grid: BingoGrid;
    }): Promise<BingoClaim> => {
      const res = await apiRequest<{ claim: BingoClaim; state: BingoGameState }>(
        'POST',
        '/api/claims',
        { body: payload }
      );
      setGameState(res.state);
      return res.claim;
    },
    []
  );

  const resolveClaim = useCallback(
    async (id: string, status: ClaimStatus): Promise<void> => {
      try {
        const res = await apiRequest<{ state: BingoGameState }>(
          'POST',
          `/api/admin/claims/${encodeURIComponent(id)}/resolve`,
          { body: { status }, token: adminToken }
        );
        setGameState(res.state);
      } catch (err) {
        handleAuthError(err);
      }
    },
    [adminToken, handleAuthError]
  );

  const clearClaims = useCallback(async (): Promise<void> => {
    try {
      const res = await apiRequest<{ state: BingoGameState }>('DELETE', '/api/admin/claims', {
        token: adminToken,
      });
      setGameState(res.state);
    } catch (err) {
      handleAuthError(err);
    }
  }, [adminToken, handleAuthError]);

  return {
    gameState,
    loading,
    error,
    authState,
    refreshAuthStatus,
    loginAdmin,
    setupAdminPassword,
    requestResetCode,
    verifyResetCode,
    logoutAdmin,
    fetchAdminAccount,
    updateAdminAccount,
    requestAdminEmailCode,
    changeAdminPassword,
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
  };
}
