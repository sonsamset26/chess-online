import { useState, useEffect, useCallback } from 'react';
import { getApiUrl } from '../utils/apiUrl';

export interface AuthUser {
  id?: string;
  username: string;
  eloRating: number;
  avatarUrl?: string;
  token: string;
}

export function clearSessionLocalStorage(includeAuth: boolean) {
  if (typeof window === 'undefined') return;
  localStorage.removeItem('chess_active_online_match');
  localStorage.removeItem('chess_active_mode');
  localStorage.removeItem('chess_bot_game');
  if (includeAuth) {
    localStorage.removeItem('chess_token');
    localStorage.removeItem('chess_user');
    localStorage.removeItem('chess_active_tournament_id');
  }
}

export function useAuthSession() {
  const [user, setUser] = useState<AuthUser | null>(null);

  // Hydrate auth session from localStorage and sync profile (with silent refresh on 401)
  useEffect(() => {
    let cancelled = false;

    const hydrate = async () => {
      try {
        const savedUser = localStorage.getItem('chess_user');
        let token = localStorage.getItem('chess_token');
        if (!savedUser || !token) return;

        const parsed = JSON.parse(savedUser);
        if (!cancelled) {
          setUser({ ...parsed, token });
        }

        const apiUrl = getApiUrl();
        let res = await fetch(`${apiUrl}/api/v1/auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        // If the 2h access token expired, silently rotate via the 7d httpOnly refreshToken cookie
        if (res.status === 401) {
          const refreshRes = await fetch(`${apiUrl}/api/v1/auth/refresh`, {
            method: 'POST',
            credentials: 'include',
          });
          if (refreshRes.ok) {
            const refreshData = await refreshRes.json();
            const newToken = refreshData?.data?.accessToken || refreshData?.data?.token;
            if (refreshData?.success && newToken) {
              token = newToken;
              localStorage.setItem('chess_token', newToken);
              res = await fetch(`${apiUrl}/api/v1/auth/me`, {
                headers: { Authorization: `Bearer ${newToken}` },
              });
            }
          } else if (refreshRes.status === 401 || refreshRes.status === 403) {
            // Only clear session on explicit auth rejection; preserve on 5xx / network errors (e.g. cold start)
            if (!cancelled) {
              clearSessionLocalStorage(true);
              setUser(null);
            }
            return;
          }
        }

        if (!res.ok || cancelled) return;

        const resData = await res.json();
        if (resData.success && resData.data?.user && !cancelled) {
          const u = resData.data.user;
          setUser((prev) => {
            if (!prev) return null;
            const updated: AuthUser = {
              ...prev,
              id: u.id || prev.id,
              token: token || prev.token,
              username: u.username || prev.username,
              avatarUrl: u.avatarUrl,
              eloRating: u.eloRating ?? prev.eloRating,
            };
            localStorage.setItem('chess_user', JSON.stringify(updated));
            return updated;
          });
        }
      } catch (err) {
        console.error('Error hydrating auth session:', err);
      }
    };

    hydrate();
    return () => {
      cancelled = true;
    };
  }, []);

  const updateUserElo = useCallback((newElo: number) => {
    setUser((prev) => {
      if (!prev) return null;
      const updated = { ...prev, eloRating: newElo };
      if (typeof window !== 'undefined') {
        localStorage.setItem('chess_user', JSON.stringify(updated));
      }
      return updated;
    });
  }, []);

  return {
    user,
    setUser,
    updateUserElo,
  };
}
