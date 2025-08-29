// src/auth/AuthProvider.tsx
import React, {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState
} from 'react';
import AWS from 'aws-sdk';
import {
  AuthenticationDetails,
  CognitoUser,
  CognitoUserPool,
  CognitoUserSession,
} from 'amazon-cognito-identity-js';

const region = process.env.REACT_APP_REGION!;
const identityPoolId = process.env.REACT_APP_IDENTITY_POOL_ID!;
const userPoolId = process.env.REACT_APP_USER_POOL_ID!;
const userPoolClientId = process.env.REACT_APP_USER_POOL_CLIENT_ID!;

AWS.config.region = region;

type AuthState = {
  isAuthenticated: boolean;
  idToken?: string;
  identityId?: string;
  userEmail?: string;
};

type AuthContextType = {
  state: AuthState;
  ready: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  getAwsCredentials: () => Promise<AWS.Credentials>;
  authFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AuthState>({ isAuthenticated: false });
  const [ready, setReady] = useState(false);
  const refreshTimerRef = useRef<number | ReturnType<typeof setTimeout> | null>(null);

  const userPool = useMemo(
    () => new CognitoUserPool({ UserPoolId: userPoolId, ClientId: userPoolClientId }),
    []
  );

  const setAwsCredentialsWithToken = useCallback(async (idToken: string) => {
    const provider = `cognito-idp.${region}.amazonaws.com/${userPoolId}`;
    AWS.config.credentials = new AWS.CognitoIdentityCredentials({
      IdentityPoolId: identityPoolId,
      Logins: { [provider]: idToken },
    });
    await (AWS.config.credentials as AWS.Credentials).getPromise();
    return AWS.config.credentials as AWS.Credentials;
  }, []);

  const scheduleRefresh = useCallback((cUser: CognitoUser, session: CognitoUserSession) => {
    const expMs = session.getIdToken().getExpiration() * 1000;
    const now = Date.now();
    const inMs = Math.max(expMs - now - 60_000, 5_000);

    if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current as any);
    refreshTimerRef.current = setTimeout(() => {
      cUser.getSession((err: Error | null, fresh: CognitoUserSession) => {
        if (err || !fresh) return;
        if (fresh.isValid()) {
          const idToken = fresh.getIdToken().getJwtToken();
          void setAwsCredentialsWithToken(idToken).then(() => {
            setState(s => ({
              ...s,
              isAuthenticated: true,
              idToken,
              identityId: (AWS.config.credentials as any)?.identityId,
            }));
            scheduleRefresh(cUser, fresh);
          });
        } else {
          cUser.refreshSession(fresh.getRefreshToken(), (e2, newSession) => {
            if (e2 || !newSession) return;
            const idToken = newSession.getIdToken().getJwtToken();
            void setAwsCredentialsWithToken(idToken).then(() => {
              setState(s => ({
                ...s,
                isAuthenticated: true,
                idToken,
                identityId: (AWS.config.credentials as any)?.identityId,
              }));
              scheduleRefresh(cUser, newSession);
            });
          });
        }
      });
    }, inMs);
  }, [setAwsCredentialsWithToken]);

  useEffect(() => {
    let cancelled = false;
    const bootstrap = async () => {
      try {
        const currentUser = userPool.getCurrentUser();
        if (!currentUser) {
          if (!cancelled) setReady(true);
          return;
        }
        currentUser.getSession(async (err: Error | null, session: CognitoUserSession) => {
          if (cancelled) return;
          if (err || !session || !session.isValid()) {
            setReady(true);
            return;
          }
          const idToken = session.getIdToken().getJwtToken();
          await setAwsCredentialsWithToken(idToken);
          setState({
            isAuthenticated: true,
            idToken,
            identityId: (AWS.config.credentials as any)?.identityId,
            userEmail: currentUser.getUsername(),
          });
          scheduleRefresh(currentUser, session);
          setReady(true);
        });
      } catch {
        if (!cancelled) setReady(true);
      }
    };
    void bootstrap();
    return () => {
      cancelled = true;
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current as any);
    };
  }, [scheduleRefresh, setAwsCredentialsWithToken, userPool]);

  const signIn = useCallback(async (email: string, password: string) => {
    const session: CognitoUserSession = await new Promise((resolve, reject) => {
      const user = new CognitoUser({ Username: email, Pool: userPool });
      const authDetails = new AuthenticationDetails({ Username: email, Password: password });
      user.authenticateUser(authDetails, {
        onSuccess: (result) => resolve(result),
        onFailure: reject,
        newPasswordRequired: () => reject(new Error('Password change required')),
      });
    });

    const idToken = session.getIdToken().getJwtToken();
    const provider = `cognito-idp.${region}.amazonaws.com/${userPoolId}`;

    AWS.config.credentials = new AWS.CognitoIdentityCredentials({
      IdentityPoolId: identityPoolId,
      Logins: { [provider]: idToken },
    });
    (AWS.config.credentials as any)?.clearCachedId?.();
    await (AWS.config.credentials as AWS.Credentials).getPromise();

    setState({
      isAuthenticated: true,
      idToken,
      identityId: (AWS.config.credentials as any).identityId,
      userEmail: email,
    });

    const currentUser = userPool.getCurrentUser();
    if (currentUser) scheduleRefresh(currentUser, session);
    setReady(true);
  }, [scheduleRefresh, userPool]);

  const signOut = useCallback(async () => {
    try {
      const currentUser = userPool.getCurrentUser();
      currentUser?.signOut();
    } catch {}
    if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current as any);
    setState({ isAuthenticated: false });
    (AWS.config.credentials as any)?.clearCachedId?.();
    AWS.config.credentials = undefined as any;
    setReady(true);
  }, [userPool]);

  const getAwsCredentials = useCallback(async () => {
    const creds = AWS.config.credentials as AWS.Credentials | undefined;
    if (creds && !creds.needsRefresh()) return creds;
    if (creds) await creds.getPromise();
    return AWS.config.credentials as AWS.Credentials;
  }, []);

  const authFetch = useCallback(async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers || {});
    const token = state.idToken;
    if (token) headers.set('Authorization', `Bearer ${token}`);
    headers.set('Accept', 'application/json');
    if (!headers.has('Content-Type') && init?.body) {
      headers.set('Content-Type', 'application/json');
    }
    const res = await fetch(input, { ...init, headers, credentials: 'omit' });
    return res;
  }, [state.idToken]);

  const value = useMemo<AuthContextType>(() => ({
    state, ready, signIn, signOut, getAwsCredentials, authFetch
  }), [state, ready, signIn, signOut, getAwsCredentials, authFetch]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
