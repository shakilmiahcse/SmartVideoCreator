import type {
  BackupItem,
  AgentRoleRouting,
  CompetitorBrand,
  DynamicAiCredential,
  HealthData,
  HookItem,
  IntelligenceOverview,
  IntelligenceRun,
  LessonItem,
  PipelineQueueResponse,
  ProviderCatalogEntry,
  ReelItem,
  ReelScene,
  ResearchOutlier,
  SchedulerRunItem,
  SchedulerStatus,
  SettingItem,
  SystemWorkflowResponse,
  TopicItem,
  TtsVoicesCatalog,
  UserProfile,
  WorkflowExecution,
  WorkspaceItem,
} from './types';

const TOKEN_KEY = 'reelforge_auth_token';
const WORKSPACE_KEY = 'reelforge_workspace_id';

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

export function getStoredWorkspaceId(): number | null {
  const raw = localStorage.getItem(WORKSPACE_KEY);
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function setStoredWorkspaceId(id: number | null): void {
  if (id && id > 0) {
    localStorage.setItem(WORKSPACE_KEY, String(id));
  } else {
    localStorage.removeItem(WORKSPACE_KEY);
  }
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const token = getStoredToken();
  const wsId = getStoredWorkspaceId();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options?.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (wsId) {
    headers['X-Workspace-Id'] = String(wsId);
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
  requestPasswordReset: (email: string) =>
    request<{ ok: boolean; delivered_via_telegram?: boolean; message: string }>('/api/auth/request-reset', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  confirmPasswordReset: (data: { email: string; code: string; new_password: string }) =>
    request<{ ok: boolean; message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // Admin User Approval Management & Backups
  getAdminUsers: () => request<{ items: UserProfile[] }>('/api/admin/users'),
  adminCreateUser: (data: {
    full_name: string;
    email: string;
    password: string;
    role: 'user' | 'admin';
    auto_approve: boolean;
  }) => request<UserProfile>('/api/admin/users', { method: 'POST', body: JSON.stringify(data) }),
  approveUser: (id: number) => request<UserProfile>(`/api/admin/users/${id}/approve`, { method: 'POST' }),
  rejectUser: (id: number) => request<UserProfile>(`/api/admin/users/${id}/reject`, { method: 'POST' }),
  setUserRole: (id: number, role: 'admin' | 'user') =>
    request<UserProfile>(`/api/admin/users/${id}/role`, { method: 'POST', body: JSON.stringify({ role }) }),
  deleteUser: (id: number) => request<{ deleted: number }>(`/api/admin/users/${id}`, { method: 'DELETE' }),
  adminGenerateResetCode: (id: number) =>
    request<{ email: string; code: string; expires_minutes: number }>(`/api/admin/users/${id}/reset-code`, {
      method: 'POST',
    }),
  getBackups: () =>
    request<{
      items: BackupItem[];
      policy?: {
        backup_retention_days: number;
        backup_max_local_files: number;
        backup_delete_local_after_drive: boolean;
        gdrive_retention_days: number;
        gdrive_folder_name: string;
      };
      gdrive?: {
        connected: boolean;
        account_email: string;
        folder_name: string;
        app_ready: boolean;
        redirect_uri: string;
        items: Array<{ id: string; filename: string; size_kb: number; created_at: string; web_link: string }>;
        error?: string;
      };
    }>('/api/admin/backups'),
  backupNow: () =>
    request<
      BackupItem & {
        total_backups: number;
        pruned_local?: number;
        gdrive_uploaded?: boolean;
        gdrive_pruned?: number;
        gdrive_error?: string;
      }
    >('/api/admin/backups/now', { method: 'POST' }),
  updateBackupPolicy: (data: {
    backup_retention_days: number;
    backup_max_local_files: number;
    backup_delete_local_after_drive: boolean;
    gdrive_retention_days: number;
    gdrive_folder_name: string;
  }) => request<{ ok: boolean }>('/api/admin/backups/policy', { method: 'PUT', body: JSON.stringify(data) }),
  pruneBackupsNow: () =>
    request<{ ok: boolean; local_deleted: number; gdrive_deleted: number; remaining_local: number }>(
      '/api/admin/backups/prune',
      { method: 'POST' }
    ),
  deleteLocalBackup: (filename: string) =>
    request<{ ok: boolean; deleted: string }>(`/api/admin/backups/${encodeURIComponent(filename)}`, {
      method: 'DELETE',
    }),
  startGdriveOAuth: (data?: { gdrive_client_id?: string; gdrive_client_secret?: string }) =>
    request<{ needs_app_setup?: boolean; auth_url?: string; redirect_uri: string }>('/api/oauth/gdrive/start', {
      method: 'POST',
      body: JSON.stringify(data || {}),
    }),
  disconnectGdrive: () => request<{ ok: boolean }>('/api/oauth/gdrive/disconnect', { method: 'POST' }),

  // Multi-Brand Workspaces
  getWorkspaces: () => request<{ items: WorkspaceItem[] }>('/api/workspaces'),
  createWorkspace: (data: { name: string; niche: string; brand_handle: string; accent_color: string }) =>
    request<WorkspaceItem>('/api/workspaces', { method: 'POST', body: JSON.stringify(data) }),
  toggleWorkspaceActive: (id: number, is_active?: boolean) =>
    request<{ ok: boolean; workspace: WorkspaceItem; is_active: boolean; message: string }>(
      `/api/workspaces/${id}/toggle`,
      { method: 'PATCH', body: JSON.stringify(is_active === undefined ? {} : { is_active }) }
    ),
  deleteWorkspace: (id: number) => request<{ deleted: number }>(`/api/workspaces/${id}`, { method: 'DELETE' }),

  // 24/7 Scheduler & Live Metrics Sync
  getSchedulerStatus: () => request<SchedulerStatus>('/api/scheduler/status'),
  getSystemWorkflow: () => request<SystemWorkflowResponse>('/api/scheduler/workflow'),
  triggerSystemNode: (jobKey: string) =>
    request<{ ok: boolean; message: string; reel_id?: number }>(`/api/scheduler/trigger/${jobKey}`, {
      method: 'POST',
    }),
  getExecutions: (params?: { status?: string; search?: string; limit?: number }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.search) qs.set('search', params.search);
    if (params?.limit) qs.set('limit', String(params.limit));
    const q = qs.toString();
    return request<{
      items: WorkflowExecution[];
      scheduler_runs: SchedulerRunItem[];
      summary: { total: number; success: number; failed: number; running: number };
    }>(`/api/executions${q ? `?${q}` : ''}`);
  },
  syncLiveMetrics: () =>
    request<{
      ok: boolean;
      connected_sources: string[];
      updated_reels: number;
      new_lessons: number;
      synced_at: string;
      message: string;
    }>('/api/analytics/sync-live', { method: 'POST' }),

  // 3-Day Dual-Analytics & Hermes Skill Evolution
  getIntelligenceOverview: () => request<IntelligenceOverview>('/api/intelligence/overview'),
  getScriptPipeline: () => request<PipelineQueueResponse>('/api/intelligence/pipeline'),
  reorderPipelineTopic: (topicId: number, action: 'top' | 'up' | 'down') =>
    request<{ ok: boolean; pipeline: PipelineQueueResponse }>(
      `/api/intelligence/pipeline/${topicId}/reorder`,
      { method: 'POST', body: JSON.stringify({ action }) }
    ),
  setPipelineOrder: (ordered_ids: number[]) =>
    request<{ ok: boolean; pipeline: PipelineQueueResponse }>('/api/intelligence/pipeline/order', {
      method: 'POST',
      body: JSON.stringify({ ordered_ids }),
    }),
  updatePipelineTopic: (
    topicId: number,
    data: {
      title?: string;
      topic?: string;
      hook?: string;
      script_beats?: string[];
      cta_keyword?: string;
      language?: string;
    }
  ) =>
    request<{ ok: boolean; pipeline: PipelineQueueResponse }>(`/api/intelligence/pipeline/${topicId}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  deletePipelineTopic: (topicId: number) =>
    request<{ ok: boolean; pipeline: PipelineQueueResponse }>(`/api/intelligence/pipeline/${topicId}`, {
      method: 'DELETE',
    }),
  startIntelligenceRun: () => request<{ run_id: number; status: string }>('/api/intelligence/run', { method: 'POST' }),
  getIntelligenceRun: (runId: number) => request<IntelligenceRun>(`/api/intelligence/runs/${runId}`),
  saveCompetitorBrands: (brands: CompetitorBrand[]) =>
    request<{ ok: boolean; brands: CompetitorBrand[] }>('/api/intelligence/brands', {
      method: 'POST',
      body: JSON.stringify({ brands }),
    }),
  rollbackSkillEvolution: (evoId: number) =>
    request<{ ok: boolean; message: string }>(`/api/intelligence/evolutions/${evoId}/rollback`, {
      method: 'POST',
    }),
  uploadBrandLogo: async (file: File) => {
    const fd = new FormData();
    fd.append('logo', file);
    const token = getStoredToken();
    const wsId = getStoredWorkspaceId();
    const res = await fetch('/api/brand/logo', {
      method: 'POST',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(wsId ? { 'X-Workspace-Id': String(wsId) } : {}),
      },
      body: fd,
    });
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const j = await res.json();
        msg = j.detail || msg;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }
    return (await res.json()) as { ok: boolean; brand_logo_path: string };
  },
  deleteBrandLogo: () => request<{ ok: boolean; brand_logo_path: string }>('/api/brand/logo', { method: 'DELETE' }),
  autoScanBrand: (data: {
    source_type: 'website' | 'facebook_page';
    source_url?: string;
    language: 'en' | 'bn';
    seed_topics?: boolean;
  }) =>
    request<{
      ok: boolean;
      brand_name: string;
      logo_imported: boolean;
      added_topics: number;
      added_hooks: number;
      sources_count: number;
      engine_used: string;
      updates: Record<string, string>;
    }>('/api/brand/auto-scan', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  resetBrandBlank: () => request<{ ok: boolean }>('/api/brand/reset-blank', { method: 'POST' }),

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
  testConnection: (provider: string, overrides?: Record<string, string>) =>
    request<{ ok: boolean; message: string }>('/api/settings/test', {
      method: 'POST',
      body: JSON.stringify({ provider, overrides: overrides || {} }),
    }),
  getAiCredentials: () =>
    request<{
      credentials: DynamicAiCredential[];
      catalog: Record<string, ProviderCatalogEntry>;
      routing: Record<string, AgentRoleRouting>;
      priorities?: { text: string[]; image: string[]; voice: string[] };
    }>('/api/ai-credentials'),
  getTtsVoices: () => request<TtsVoicesCatalog>('/api/tts/voices'),
  testAiCredential: (data: {
    id?: string;
    name: string;
    provider_type: string;
    api_key: string;
    base_url?: string;
    voice_id?: string;
    default_model?: string;
  }) =>
    request<{ ok: boolean; message: string }>('/api/ai-credentials/test', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  saveAiCredential: (data: {
    id?: string;
    name: string;
    provider_type: string;
    api_key: string;
    base_url?: string;
    voice_id?: string;
    default_model?: string;
    image_model?: string;
    voice_model?: string;
    enabled_capabilities?: Array<'text' | 'image' | 'voice'>;
    enabled?: boolean;
    skip_verify?: boolean;
  }) =>
    request<{ ok: boolean; credentials: DynamicAiCredential[] }>('/api/ai-credentials', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  getLiveProviderModels: (params: { provider_type: string; cred_id?: string; base_url?: string; force?: boolean }) => {
    const qs = new URLSearchParams({ provider_type: params.provider_type });
    if (params.cred_id) qs.set('cred_id', params.cred_id);
    if (params.base_url) qs.set('base_url', params.base_url);
    if (params.force) qs.set('force', 'true');
    return request<import('./types').LiveProviderModelsResponse>(`/api/ai-credentials/live-models?${qs.toString()}`);
  },
  deleteAiCredential: (credId: string) =>
    request<{ ok: boolean; credentials: DynamicAiCredential[] }>(`/api/ai-credentials/${encodeURIComponent(credId)}`, {
      method: 'DELETE',
    }),
  toggleAiCredential: (credId: string, enabled: boolean) =>
    request<{ ok: boolean; enabled: boolean; credentials: DynamicAiCredential[] }>(
      `/api/ai-credentials/${encodeURIComponent(credId)}/toggle`,
      {
        method: 'PATCH',
        body: JSON.stringify({ enabled }),
      }
    ),
  saveAiCredentialPriority: (orderedIds: string[], capability?: 'text' | 'image' | 'voice') =>
    request<{
      ok: boolean;
      credentials: DynamicAiCredential[];
      priorities?: { text: string[]; image: string[]; voice: string[] };
    }>('/api/ai-credentials/priority', {
      method: 'POST',
      body: JSON.stringify({ ordered_ids: orderedIds, capability }),
    }),
  getOAuthStatus: () =>
    request<{
      youtube: { app_ready: boolean; redirect_uri: string };
      meta: { app_ready: boolean; redirect_uri: string };
      instagram: { app_ready: boolean; redirect_uri: string };
      tiktok: { app_ready: boolean; redirect_uri: string };
    }>('/api/oauth/status'),
  startYouTubeOAuth: (data?: {
    youtube_client_id?: string;
    youtube_client_secret?: string;
    oauth_app_id?: string;
    app_label?: string;
  }) =>
    request<{ needs_app_setup?: boolean; auth_url?: string; redirect_uri: string }>('/api/oauth/youtube/start', {
      method: 'POST',
      body: JSON.stringify(data || {}),
    }),
  startMetaOAuth: (data?: {
    meta_app_id?: string;
    meta_app_secret?: string;
    oauth_app_id?: string;
    app_label?: string;
  }) =>
    request<{ needs_app_setup?: boolean; auth_url?: string; redirect_uri: string }>('/api/oauth/meta/start', {
      method: 'POST',
      body: JSON.stringify(data || {}),
    }),
  startInstagramOAuth: (data?: {
    instagram_app_id?: string;
    instagram_app_secret?: string;
    oauth_app_id?: string;
    app_label?: string;
  }) =>
    request<{ needs_app_setup?: boolean; auth_url?: string; redirect_uri: string }>('/api/oauth/instagram/start', {
      method: 'POST',
      body: JSON.stringify(data || {}),
    }),
  getMetaPages: () =>
    request<{
      items: Array<{
        id: string;
        name: string;
        category: string;
        picture: string;
        ig_id: string;
        ig_username: string;
        ig_picture: string;
      }>;
      selected_page_id: string;
      selected_ig_id: string;
    }>('/api/oauth/meta/pages'),
  selectMetaPage: (page_id: string) =>
    request<{ ok: boolean; page_name: string; ig_username: string; message: string }>('/api/oauth/meta/select-page', {
      method: 'POST',
      body: JSON.stringify({ page_id }),
    }),
  startTikTokOAuth: (data?: {
    tiktok_client_key?: string;
    tiktok_client_secret?: string;
    oauth_app_id?: string;
    app_label?: string;
  }) =>
    request<{ needs_app_setup?: boolean; auth_url?: string; redirect_uri: string }>('/api/oauth/tiktok/start', {
      method: 'POST',
      body: JSON.stringify(data || {}),
    }),

  // Hooks
  getHooks: (params?: { page?: number; page_size?: number; search?: string; language?: string; category?: string }) => {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.page_size) qs.set('page_size', String(params.page_size));
    if (params?.search) qs.set('search', params.search);
    if (params?.language) qs.set('language', params.language);
    if (params?.category) qs.set('category', params.category);
    const q = qs.toString();
    return request<{ items: HookItem[]; total: number; page: number; page_size: number; total_pages: number }>(
      `/api/hooks${q ? `?${q}` : ''}`
    );
  },
  suggestHooksForTopic: (topic: string, language: string) => {
    const qs = new URLSearchParams({ topic, language });
    return request<{
      mode: 'matched_bank' | 'ai_tailor';
      recommended_hook: { id: number; hook_text: string; category: string; matched_keywords: string[] } | null;
      matched_count: number;
      items: Array<HookItem & { match_score: number; is_matched: boolean; matched_keywords: string[] }>;
    }>(`/api/hooks/suggest?${qs.toString()}`);
  },
  createHook: (data: {
    hook_text: string;
    category: string;
    language: string;
    outlier_multiplier: number;
    is_winner: boolean;
  }) => request<HookItem>('/api/hooks', { method: 'POST', body: JSON.stringify(data) }),
  updateHook: (
    id: number,
    data: { hook_text?: string; category?: string; language?: string; outlier_multiplier?: number }
  ) => request<HookItem>(`/api/hooks/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteHook: (id: number) => request<{ deleted: number }>(`/api/hooks/${id}`, { method: 'DELETE' }),

  // Topics / Content Map
  getTopics: (params?: { page?: number; page_size?: number; search?: string; status?: string; language?: string }) => {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.page_size) qs.set('page_size', String(params.page_size));
    if (params?.search) qs.set('search', params.search);
    if (params?.status) qs.set('status', params.status);
    if (params?.language) qs.set('language', params.language);
    const q = qs.toString();
    return request<{ items: TopicItem[]; total: number; page: number; page_size: number; total_pages: number }>(
      `/api/topics${q ? `?${q}` : ''}`
    );
  },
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
  getResearch: (params?: { page?: number; page_size?: number; search?: string; platform?: string }) => {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.page_size) qs.set('page_size', String(params.page_size));
    if (params?.search) qs.set('search', params.search);
    if (params?.platform) qs.set('platform', params.platform);
    const q = qs.toString();
    return request<{ items: ResearchOutlier[]; total: number; page: number; page_size: number; total_pages: number }>(
      `/api/research${q ? `?${q}` : ''}`
    );
  },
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
  getReels: (params?: { page?: number; page_size?: number; search?: string; status?: string; style?: string; language?: string; verdict?: string }) => {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.page_size) qs.set('page_size', String(params.page_size));
    if (params?.search) qs.set('search', params.search);
    if (params?.status) qs.set('status', params.status);
    if (params?.style) qs.set('style', params.style);
    if (params?.language) qs.set('language', params.language);
    if (params?.verdict) qs.set('verdict', params.verdict);
    const q = qs.toString();
    return request<{ items: ReelItem[]; total: number; page: number; page_size: number; total_pages: number }>(
      `/api/reels${q ? `?${q}` : ''}`
    );
  },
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
    scheduled_date?: string;
    scheduled_time: string;
    bgm_mood?: string;
    auto_send_telegram: boolean;
  }) => request<ReelItem>('/api/reels/generate', { method: 'POST', body: JSON.stringify(payload) }),
  editReel: (
    id: number,
    payload: {
      title?: string;
      caption?: string;
      hook_used?: string;
      cta_keyword?: string;
      scheduled_date?: string;
      scheduled_time?: string;
      platforms?: string[];
      bgm_mood?: string;
      bgm_volume?: number;
      scenes?: ReelScene[];
    }
  ) =>
    request<
      ReelItem & {
        social_sync?: {
          attempted: boolean;
          synced: string[];
          failed: Record<string, string>;
          unsupported: Record<string, string>;
        };
      }
    >(`/api/reels/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  rerenderReel: (id: number) =>
    request<{ ok: boolean; reel_id: number; message: string }>(`/api/reels/${id}/rerender`, { method: 'POST' }),
  retryReel: (id: number) => request<ReelItem>(`/api/reels/${id}/retry`, { method: 'POST' }),
  duplicateReel: (id: number) => request<ReelItem>(`/api/reels/${id}/duplicate`, { method: 'POST' }),
  approveReel: (
    id: number,
    payload: {
      action: 'approve' | 'reject' | 'unschedule';
      scheduled_date?: string;
      scheduled_time?: string;
      platforms?: string[];
    }
  ) => request<ReelItem>(`/api/reels/${id}/approve`, { method: 'POST', body: JSON.stringify(payload) }),
  publishReelNow: (id: number) => request<ReelItem>(`/api/reels/${id}/publish-now`, { method: 'POST' }),
  retryReelPublish: (id: number, channels?: string[]) =>
    request<ReelItem>(`/api/reels/${id}/retry-publish`, {
      method: 'POST',
      body: JSON.stringify(channels ? { channels } : {}),
    }),
  dismissPublishErrors: (id: number) =>
    request<ReelItem>(`/api/reels/${id}/dismiss-publish-errors`, { method: 'POST' }),
  uploadReelCover: async (
    id: number,
    file: File
  ): Promise<
    ReelItem & {
      social_sync?: {
        attempted: boolean;
        synced: string[];
        failed: Record<string, string>;
        unsupported: Record<string, string>;
      };
    }
  > => {
    const fd = new FormData();
    fd.append('cover', file);
    const token = getStoredToken();
    const wsId = getStoredWorkspaceId();
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (wsId) headers['X-Workspace-Id'] = String(wsId);
    const res = await fetch(`/api/reels/${id}/cover`, {
      method: 'POST',
      credentials: 'include',
      headers,
      body: fd,
    });
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        msg = (await res.json()).detail || msg;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }
    return res.json() as Promise<ReelItem>;
  },
  sendTelegramDailyReport: () =>
    request<{ ok: boolean; sent: boolean; message: string }>('/api/telegram/send-daily-report', { method: 'POST' }),
  sendTelegram: (id: number) =>
    request<{ sent: boolean; reason?: string }>(`/api/reels/${id}/telegram`, { method: 'POST' }),
  syncTelegram: () =>
    request<{ ok: boolean; imported_videos: number; approvals_processed: number; message: string }>(
      '/api/telegram/sync',
      { method: 'POST' }
    ),
  uploadDirectVideo: async (formData: FormData): Promise<ReelItem> => {
    const token = getStoredToken();
    const wsId = getStoredWorkspaceId();
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (wsId) headers['X-Workspace-Id'] = String(wsId);
    const res = await fetch('/api/reels/upload', {
      method: 'POST',
      credentials: 'include',
      headers,
      body: formData,
    });
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const d = await res.json();
        msg = d.detail || msg;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }
    return res.json() as Promise<ReelItem>;
  },
  submitAnalytics: (
    id: number,
    payload: { views: number; shares: number; saves: number; follows: number; hit_threshold_views: number }
  ) => request<ReelItem>(`/api/reels/${id}/analytics`, { method: 'POST', body: JSON.stringify(payload) }),
  deleteReel: (id: number, deleteRemote = true) =>
    request<{
      deleted: number;
      social_delete?: {
        attempted: boolean;
        deleted: string[];
        failed: Record<string, string>;
        unsupported: Record<string, string>;
      };
    }>(`/api/reels/${id}?delete_remote=${deleteRemote ? 'true' : 'false'}`, { method: 'DELETE' }),

  // Global Multi-Account Social Vault + Multi-App OAuth + AI Error Coach
  getSocialAccounts: () =>
    request<{
      workspace_id: number;
      accounts: Array<{ id: string; platform: string; name: string; external_id: string; avatar?: string; created_at: string }>;
      assigned: Record<string, string>;
      oauth_apps?: Array<{ id: string; provider: string; label: string; client_id_masked: string; created_at: string }>;
    }>('/api/social-accounts'),
  assignSocialAccount: (platform: string, account_id: string) =>
    request<{ ok: boolean; platform: string; workspace_id: number; account_id: string; account_name: string; message: string }>(
      '/api/social-accounts/assign',
      { method: 'POST', body: JSON.stringify({ platform, account_id }) }
    ),
  deleteSocialAccount: (account_id: string) =>
    request<{ ok: boolean; deleted?: string; message: string }>(`/api/social-accounts/${encodeURIComponent(account_id)}`, {
      method: 'DELETE',
    }),
  deleteOAuthApp: (app_id: string) =>
    request<{ ok: boolean; deleted?: string; message: string }>(`/api/oauth-apps/${encodeURIComponent(app_id)}`, {
      method: 'DELETE',
    }),
  assistError: (payload: {
    error_message?: string;
    question?: string;
    context?: string;
    provider?: string;
    language?: 'en' | 'bn';
  }) =>
    request<{
      ok: boolean;
      engine: string;
      ai_powered: boolean;
      health_status?: string;
      what_went_wrong: string;
      fix_steps: string[];
      quick_tip: string;
    }>('/api/ai/assist-error', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Global Multi-Bot & Multi-User 2-Way Telegram Vault
  getTelegramBots: () =>
    request<{
      workspace_id: number;
      assigned_bot_id: string;
      bots: Array<{
        id: string;
        name: string;
        bot_username: string;
        token_masked: string;
        enabled: boolean;
        two_way_ai: boolean;
        users: Array<{
          id: string;
          name: string;
          chat_id: string;
          role: 'admin' | 'approver' | 'viewer';
          active: boolean;
          tg_name?: string;
          tg_username?: string;
          avatar_url?: string;
        }>;
        created_at: string;
      }>;
    }>('/api/telegram-bots'),
  saveTelegramBot: (payload: {
    id?: string;
    name: string;
    bot_token?: string;
    enabled?: boolean;
    two_way_ai?: boolean;
    users: Array<{
      id?: string;
      name: string;
      chat_id: string;
      role: 'admin' | 'approver' | 'viewer';
      active: boolean;
      tg_name?: string;
      tg_username?: string;
      avatar_url?: string;
    }>;
  }) =>
    request<{
      ok: boolean;
      bot_id: string;
      name: string;
      bot_username: string;
      message: string;
    }>('/api/telegram-bots', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  lookupTelegramUser: (payload: { bot_id?: string; bot_token?: string; chat_id: string }) =>
    request<{
      ok: boolean;
      chat_id?: string;
      tg_name?: string;
      tg_username?: string;
      avatar_url?: string;
      message?: string;
    }>('/api/telegram-bots/lookup-user', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  syncTelegramBotProfiles: (bot_id: string) =>
    request<{ ok: boolean; synced_count: number; message: string }>(
      `/api/telegram-bots/${encodeURIComponent(bot_id)}/sync-profiles`,
      { method: 'POST' }
    ),
  assignTelegramBot: (bot_id: string) =>
    request<{ ok: boolean; workspace_id: number; bot_id: string; message: string }>('/api/telegram-bots/assign', {
      method: 'POST',
      body: JSON.stringify({ bot_id }),
    }),
  deleteTelegramBot: (bot_id: string) =>
    request<{ ok: boolean; deleted?: string; message: string }>(`/api/telegram-bots/${encodeURIComponent(bot_id)}`, {
      method: 'DELETE',
    }),
  pingTelegramBot: (bot_id: string) =>
    request<{ ok: boolean; sent_count: number; message: string }>(
      `/api/telegram-bots/${encodeURIComponent(bot_id)}/ping`,
      { method: 'POST' }
    ),

  // Business-Grade: Activity Audit Trail, AI Cost Guard & Client Approval Share Links
  getAuditLogs: (params?: { scope?: 'workspace' | 'all'; source?: string; limit?: number }) => {
    const qs = new URLSearchParams();
    if (params?.scope) qs.set('scope', params.scope);
    if (params?.source) qs.set('source', params.source);
    if (params?.limit) qs.set('limit', String(params.limit));
    return request<{
      total: number;
      by_source: Record<string, number>;
      items: Array<{
        id: number;
        workspace_id: number;
        actor_name: string;
        source: 'web' | 'telegram' | 'client_link' | 'system' | string;
        action: string;
        entity_type: string;
        entity_id: string;
        summary: string;
        meta: Record<string, unknown>;
        created_at: string;
      }>;
    }>(`/api/audit-logs${qs.toString() ? `?${qs.toString()}` : ''}`);
  },
  getCostGuardSummary: () =>
    request<{
      month: string;
      spent_usd: number;
      workspace_spent_usd: number;
      budget_cap_usd: number;
      alert_pct: number;
      hard_stop: boolean;
      used_pct: number;
      status: 'ok' | 'warning' | 'exceeded';
      total_calls: number;
      total_tokens: number;
      input_tokens: number;
      output_tokens: number;
      by_provider: Array<{ provider: string; calls: number; tokens: number; cost_usd: number }>;
      by_task: Array<{ task: string; cost_usd: number }>;
      daily_trend: Array<{ date: string; cost_usd: number }>;
    }>('/api/cost-guard/summary'),
  updateCostGuardConfig: (payload: { budget_cap_usd?: number; alert_pct?: number; hard_stop?: boolean }) =>
    request<{
      month: string;
      spent_usd: number;
      budget_cap_usd: number;
      alert_pct: number;
      hard_stop: boolean;
      used_pct: number;
      status: 'ok' | 'warning' | 'exceeded';
    }>('/api/cost-guard/config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  createReelShareLink: (reelId: number, payload?: { client_name?: string; expires_days?: number }) =>
    request<{
      ok: boolean;
      token: string;
      share_path: string;
      reel_id: number;
      client_name: string;
      expires_at: string;
      status: string;
    }>(`/api/reels/${reelId}/share-link`, {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }),
  listReelShareLinks: (reelId: number) =>
    request<{
      items: Array<{
        id: number;
        token: string;
        share_path: string;
        reel_id: number;
        client_name: string;
        expires_at: string;
        expired: boolean;
        status: 'pending' | 'approved' | 'changes_requested' | string;
        client_comment: string;
        responded_at: string;
        created_at: string;
      }>;
    }>(`/api/reels/${reelId}/share-links`),
  getPublicSharePreview: async (token: string) => {
    const res = await fetch(`/api/public/share/${encodeURIComponent(token)}`);
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        msg = (await res.json()).detail || msg;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }
    return res.json() as Promise<{
      token: string;
      expired: boolean;
      expires_at: string;
      status: 'pending' | 'approved' | 'changes_requested' | string;
      client_name: string;
      client_comment: string;
      responded_at: string;
      brand: { name: string; handle: string; logo_url: string; accent_color: string };
      reel: {
        id: number;
        title: string;
        hook_used: string;
        caption: string;
        cta_keyword: string;
        language: string;
        duration_sec: number;
        video_url: string;
        cover_url: string;
        platforms: string[];
        scheduled_date: string;
        scheduled_time: string;
        reel_status: string;
      };
    }>;
  },
  submitPublicShareResponse: async (
    token: string,
    payload: { decision: 'approved' | 'changes_requested'; comment?: string; reviewer_name?: string }
  ) => {
    const res = await fetch(`/api/public/share/${encodeURIComponent(token)}/respond`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        msg = (await res.json()).detail || msg;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }
    return res.json() as Promise<{
      ok: boolean;
      status: string;
      client_name: string;
      client_comment: string;
      responded_at: string;
    }>;
  },
};
