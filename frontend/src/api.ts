import type {
  HealthData,
  HookItem,
  LessonItem,
  ReelItem,
  ResearchOutlier,
  SettingItem,
  TopicItem,
  UserProfile,
} from './types';

const TOKEN_KEY = 'reelforge_auth_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options?.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await fetch(url, {
    credentials: 'include',
    ...options,
    headers,
  });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const data = await res.json();
      msg = data.detail || data.message || msg;
    } catch {
      const txt = await res.text();
      if (txt) msg = txt;
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export const api = {
  // Auth & VPS Security
  register: (data: { full_name: string; email: string; password: string }) =>
    request<{ token: string; user: UserProfile; message: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  login: (data: { email: string; password: string }) =>
    request<{ token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  me: () => request<{ user: UserProfile; pending_users: number }>('/api/auth/me'),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  changePassword: (data: { current_password: string; new_password: string }) =>
    request<{ ok: boolean; message: string }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // Admin User Approval Management
  getAdminUsers: () => request<{ items: UserProfile[] }>('/api/admin/users'),
  approveUser: (id: number) => request<UserProfile>(`/api/admin/users/${id}/approve`, { method: 'POST' }),
  rejectUser: (id: number) => request<UserProfile>(`/api/admin/users/${id}/reject`, { method: 'POST' }),
  setUserRole: (id: number, role: 'admin' | 'user') =>
    request<UserProfile>(`/api/admin/users/${id}/role`, { method: 'POST', body: JSON.stringify({ role }) }),
  deleteUser: (id: number) => request<{ deleted: number }>(`/api/admin/users/${id}`, { method: 'DELETE' }),

  // Health
  getHealth: () => request<HealthData>('/api/health'),

  // Settings / API Vault
  getSettings: () => request<{ items: SettingItem[] }>('/api/settings'),
  updateSettings: (updates: Record<string, string>) =>
    request<{ items: SettingItem[] }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify({ updates }),
    }),
  resetSettingsDefaults: () =>
    request<{ items: SettingItem[] }>('/api/settings/reset-defaults', {
      method: 'POST',
    }),
  testConnection: (provider: string) =>
    request<{ ok: boolean; message: string }>('/api/settings/test', {
      method: 'POST',
      body: JSON.stringify({ provider }),
    }),

  // Hooks
  getHooks: () => request<{ items: HookItem[] }>('/api/hooks'),
  createHook: (data: {
    hook_text: string;
    category: string;
    language: string;
    outlier_multiplier: number;
    is_winner: boolean;
  }) => request<HookItem>('/api/hooks', { method: 'POST', body: JSON.stringify(data) }),
  deleteHook: (id: number) => request<{ deleted: number }>(`/api/hooks/${id}`, { method: 'DELETE' }),

  // Topics / Content Map
  getTopics: () => request<{ items: TopicItem[] }>('/api/topics'),
  createTopic: (data: {
    topic: string;
    niche: string;
    language: string;
    outlier_score: number;
    notes: string;
  }) => request<TopicItem>('/api/topics', { method: 'POST', body: JSON.stringify(data) }),
  patchTopicStatus: (id: number, status: string) =>
    request<TopicItem>(`/api/topics/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  deleteTopic: (id: number) => request<{ deleted: number }>(`/api/topics/${id}`, { method: 'DELETE' }),

  // Lessons
  getLessons: () => request<{ items: LessonItem[] }>('/api/lessons'),
  createLesson: (data: { lesson_text: string; category: string; impact: string }) =>
    request<LessonItem>('/api/lessons', { method: 'POST', body: JSON.stringify(data) }),
  deleteLesson: (id: number) => request<{ deleted: number }>(`/api/lessons/${id}`, { method: 'DELETE' }),

  // Research Outliers
  getResearch: () => request<{ items: ResearchOutlier[] }>('/api/research'),
  addResearch: (data: {
    account_handle: string;
    title: string;
    views: number;
    avg_views: number;
    extracted_hook: string;
    platform: string;
  }) => request<ResearchOutlier>('/api/research', { method: 'POST', body: JSON.stringify(data) }),
  scanYouTube: (query: string, max_results = 6) =>
    request<{ ok: boolean; mode: string; message?: string; items: ResearchOutlier[] }>('/api/research/youtube', {
      method: 'POST',
      body: JSON.stringify({ query, max_results }),
    }),
  promoteOutlier: (id: number) =>
    request<{ promoted: boolean }>(`/api/research/${id}/promote`, { method: 'POST' }),

  // Reels Pipeline
  getReels: () => request<{ items: ReelItem[] }>('/api/reels'),
  getReel: (id: number) => request<ReelItem>(`/api/reels/${id}`),
  generateReel: (payload: {
    topic?: string;
    topic_id?: number;
    hook_id?: number;
    custom_hook?: string;
    niche: string;
    language: string;
    style: string;
    cta_keyword: string;
    platforms: string[];
    scheduled_time: string;
    auto_send_telegram: boolean;
  }) => request<ReelItem>('/api/reels/generate', { method: 'POST', body: JSON.stringify(payload) }),
  approveReel: (
    id: number,
    payload: { action: 'approve' | 'reject'; scheduled_time?: string; platforms?: string[] }
  ) => request<ReelItem>(`/api/reels/${id}/approve`, { method: 'POST', body: JSON.stringify(payload) }),
  sendTelegram: (id: number) =>
    request<{ sent: boolean; reason?: string }>(`/api/reels/${id}/telegram`, { method: 'POST' }),
  submitAnalytics: (
    id: number,
    payload: { views: number; shares: number; saves: number; follows: number; hit_threshold_views: number }
  ) => request<ReelItem>(`/api/reels/${id}/analytics`, { method: 'POST', body: JSON.stringify(payload) }),
  deleteReel: (id: number) => request<{ deleted: number }>(`/api/reels/${id}`, { method: 'DELETE' }),
};
