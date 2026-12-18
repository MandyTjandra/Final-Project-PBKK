import {
  BrewRecipe,
  CoffeeBean,
  CreateBeanInput,
  CreateRecipeInput,
  PaginationMeta,
  RatioCalculationResult,
  Review,
  UpdateBeanInput,
  UpdateRecipeInput,
  User,
} from '../types';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';
export const API_ORIGIN = API_BASE.replace(/\/api\/?$/, '');

export function resolveMediaUrl(url?: string): string {
  if (!url) return 'https://images.unsplash.com/photo-1587734195503-904fca47e0e9?w=600';
  if (url.startsWith('/')) return `${API_ORIGIN}${url}`;
  return url;
}

function getAuthHeader(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  const token = localStorage.getItem('brewlab_access_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function clearLocalSession() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem('brewlab_access_token');
  localStorage.removeItem('brewlab_refresh_token');
  localStorage.removeItem('brewlab_user');
}

let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  const refreshToken = localStorage.getItem('brewlab_refresh_token');
  if (!refreshToken) return null;

  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch(`${API_BASE}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        });
        if (!res.ok) {
          clearLocalSession();
          return null;
        }
        const tokens = (await res.json()) as { accessToken?: string; refreshToken?: string };
        if (tokens.accessToken) {
          localStorage.setItem('brewlab_access_token', tokens.accessToken);
        }
        if (tokens.refreshToken) {
          localStorage.setItem('brewlab_refresh_token', tokens.refreshToken);
        }
        return tokens.accessToken ?? null;
      } catch {
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
  }

  return refreshPromise;
}

async function fetchWithAuth(input: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  const authHeader = getAuthHeader();
  if (authHeader.Authorization && !headers.has('Authorization')) {
    headers.set('Authorization', authHeader.Authorization);
  }

  let res = await fetch(input, { ...init, headers });

  if (res.status === 401 && typeof window !== 'undefined' && localStorage.getItem('brewlab_refresh_token')) {
    const newAccessToken = await refreshAccessToken();
    if (newAccessToken) {
      const retryHeaders = new Headers(init.headers);
      retryHeaders.set('Authorization', `Bearer ${newAccessToken}`);
      res = await fetch(input, { ...init, headers: retryHeaders });
    }
  }

  return res;
}

async function parseError(res: Response, fallback: string): Promise<string> {
  const err = await res.json().catch(() => ({ message: fallback }));
  if (Array.isArray(err.message)) {
    return err.message.join(', ');
  }
  return err.message || fallback;
}

export const api = {
  // Auth
  async register(data: { email: string; password: string; name: string; role?: string }) {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      throw new Error(await parseError(res, 'Registration failed'));
    }
    const result = await res.json();
    if (result.accessToken) {
      localStorage.setItem('brewlab_access_token', result.accessToken);
      localStorage.setItem('brewlab_refresh_token', result.refreshToken);
      localStorage.setItem('brewlab_user', JSON.stringify(result.user));
    }
    return result;
  },

  async login(data: { email: string; password: string }) {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      throw new Error(await parseError(res, 'Invalid email or password'));
    }
    const result = await res.json();
    if (result.accessToken) {
      localStorage.setItem('brewlab_access_token', result.accessToken);
      localStorage.setItem('brewlab_refresh_token', result.refreshToken);
      localStorage.setItem('brewlab_user', JSON.stringify(result.user));
    }
    return result;
  },

  async getMe(): Promise<User | null> {
    try {
      const res = await fetchWithAuth(`${API_BASE}/auth/me`);
      if (!res.ok) return null;
      return res.json();
    } catch {
      return null;
    }
  },

  async logout() {
    try {
      if (typeof window !== 'undefined' && localStorage.getItem('brewlab_access_token')) {
        await fetchWithAuth(`${API_BASE}/auth/logout`, { method: 'POST' });
      }
    } catch {
      // Best-effort server logout
    } finally {
      clearLocalSession();
    }
  },

  // Beans
  async getBeans(params?: {
    search?: string;
    roastLevel?: string;
    process?: string;
    page?: number;
    limit?: number;
  }): Promise<{ data: CoffeeBean[]; meta: PaginationMeta }> {
    const query = new URLSearchParams();
    if (params?.search) query.append('search', params.search);
    if (params?.roastLevel) query.append('roastLevel', params.roastLevel);
    if (params?.process) query.append('process', params.process);
    if (params?.page) query.append('page', String(params.page));
    if (params?.limit) query.append('limit', String(params.limit));

    const res = await fetch(`${API_BASE}/beans?${query.toString()}`);
    if (!res.ok) throw new Error('Failed to fetch coffee beans');
    return res.json();
  },

  async getBeanById(id: string): Promise<CoffeeBean> {
    const res = await fetch(`${API_BASE}/beans/${id}`);
    if (!res.ok) throw new Error('Coffee bean not found');
    return res.json();
  },

  async createBean(data: CreateBeanInput): Promise<CoffeeBean> {
    const res = await fetchWithAuth(`${API_BASE}/beans`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      throw new Error(await parseError(res, 'Failed to create bean'));
    }
    return res.json();
  },

  async updateBean(id: string, data: UpdateBeanInput): Promise<CoffeeBean> {
    const res = await fetchWithAuth(`${API_BASE}/beans/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      throw new Error(await parseError(res, 'Failed to update bean'));
    }
    return res.json();
  },

  async updateBeanStock(id: string, stockGrams: number): Promise<CoffeeBean> {
    const res = await fetchWithAuth(`${API_BASE}/beans/${id}/stock`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stockGrams }),
    });
    if (!res.ok) {
      throw new Error(await parseError(res, 'Failed to update stock'));
    }
    return res.json();
  },

  async deleteBean(id: string): Promise<void> {
    const res = await fetchWithAuth(`${API_BASE}/beans/${id}`, {
      method: 'DELETE',
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to delete bean'));
  },

  // Recipes
  async getRecipes(params?: {
    search?: string;
    method?: string;
    difficulty?: string;
    favoritesOnly?: boolean;
    mineOnly?: boolean;
    page?: number;
    limit?: number;
  }): Promise<{ data: BrewRecipe[]; meta: PaginationMeta }> {
    const query = new URLSearchParams();
    if (params?.search) query.append('search', params.search);
    if (params?.method) query.append('method', params.method);
    if (params?.difficulty) query.append('difficulty', params.difficulty);
    if (params?.favoritesOnly) query.append('favoritesOnly', 'true');
    if (params?.mineOnly) query.append('mineOnly', 'true');
    if (params?.page) query.append('page', String(params.page));
    if (params?.limit) query.append('limit', String(params.limit));

    const res = await fetchWithAuth(`${API_BASE}/recipes?${query.toString()}`);
    if (!res.ok) throw new Error('Failed to fetch recipes');
    return res.json();
  },

  async getRecipeById(id: string): Promise<BrewRecipe> {
    const res = await fetchWithAuth(`${API_BASE}/recipes/${id}`);
    if (!res.ok) throw new Error(await parseError(res, 'Recipe not found'));
    return res.json();
  },

  async createRecipe(data: CreateRecipeInput): Promise<BrewRecipe> {
    const res = await fetchWithAuth(`${API_BASE}/recipes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      throw new Error(await parseError(res, 'Failed to create recipe'));
    }
    return res.json();
  },

  async updateRecipe(id: string, data: UpdateRecipeInput): Promise<BrewRecipe> {
    const res = await fetchWithAuth(`${API_BASE}/recipes/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      throw new Error(await parseError(res, 'Failed to update recipe'));
    }
    return res.json();
  },

  async deleteRecipe(id: string): Promise<void> {
    const res = await fetchWithAuth(`${API_BASE}/recipes/${id}`, {
      method: 'DELETE',
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to delete recipe'));
  },

  async toggleFavorite(recipeId: string): Promise<{ favorited: boolean; totalFavorites: number }> {
    const res = await fetchWithAuth(`${API_BASE}/recipes/${recipeId}/favorite`, {
      method: 'POST',
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to toggle favorite'));
    return res.json();
  },

  async sendWeeklyDigest(): Promise<{ sent: boolean; recipient: string; recipesIncluded: number }> {
    const res = await fetchWithAuth(`${API_BASE}/recipes/digest`, {
      method: 'POST',
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to send weekly digest'));
    return res.json();
  },

  async calculateRatio(data: {
    coffeeDoseGrams: number;
    targetRatio?: number;
    method: string;
  }): Promise<RatioCalculationResult> {
    const res = await fetch(`${API_BASE}/recipes/calculate-ratio`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('Failed to calculate ratio');
    return res.json();
  },

  // Reviews
  async addReview(recipeId: string, rating: number, comment?: string): Promise<Review> {
    const res = await fetchWithAuth(`${API_BASE}/recipes/${recipeId}/reviews`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rating, comment }),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to post review'));
    return res.json();
  },

  async deleteReview(recipeId: string, reviewId: string): Promise<void> {
    const res = await fetchWithAuth(`${API_BASE}/recipes/${recipeId}/reviews/${reviewId}`, {
      method: 'DELETE',
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to delete review'));
  },

  // File Upload
  async uploadImage(file: File): Promise<{ url: string; fileName: string }> {
    const formData = new FormData();
    formData.append('file', file);

    const res = await fetchWithAuth(`${API_BASE}/uploads/image`, {
      method: 'POST',
      body: formData,
    });

    if (!res.ok) {
      throw new Error(await parseError(res, 'Failed to upload image'));
    }

    return res.json();
  },
};
