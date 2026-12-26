export interface UserProfile {
  id: number;
  full_name: string;
  email: string;
  role: 'admin' | 'user';
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
  last_login_at: string;
}

export interface HealthData {
  status: string;
  ffmpeg_available: boolean;
  active_llm: { provider: string; model: string };
  tts_provider: string;
  image_provider: string;
  configured_api_count: number;
  configured_apis: string[];
  stats: {
    total_reels: number;
    ready_approval: number;
    published_reels: number;
    hooks_count: number;
    topics_pending: number;
    lessons_count: number;
    total_views: number;
    pending_users?: number;
  };
}

export interface SettingItem {
  key: string;
  value: string;
  configured: boolean;
  category: string;
  secret: boolean;
  label: string;
  recommended?: string;
  default_value?: string;
  updated_at: string;
}

export interface HookItem {
  id: number;
  hook_text: string;
  category: string;
  language: string;
  outlier_multiplier: number;
  is_winner: number;
  times_used: number;
  created_at: string;
}

export interface TopicItem {
  id: number;
  topic: string;
  niche: string;
  status: string;
  language: string;
  outlier_score: number;
  notes: string;
  created_at: string;
}

export interface LessonItem {
  id: number;
  lesson_text: string;
  category: string;
  impact: string;
  source_reel_id?: number;
  created_at: string;
}

export interface ResearchOutlier {
  id: number;
  account_handle: string;
  title: string;
  views: number;
  avg_views: number;
  multiplier: number;
  extracted_hook: string;
  platform: string;
  imported_to_bank: number;
  created_at: string;
}

export interface ReelScene {
  step_label: string;
  headline: string;
  bullet_points: string[];
  narration: string;
  visual_prompt: string;
  metric_badge: string;
}

export interface FactCheckItem {
  claim: string;
  status: 'verified' | 'rewritten';
  reason: string;
  rewritten_claim: string;
}

export interface FrameCheckItem {
  scene: number;
  status: string;
  engine: string;
  note: string;
}

export interface PipelineLog {
  id: number;
  agent_name: string;
  status: string;
  message: string;
  meta: Record<string, unknown>;
  created_at: string;
}

export interface ReelItem {
  id: number;
  title: string;
  topic: string;
  niche: string;
  language: string;
  style: string;
  hook_used: string;
  script: {
    title?: string;
    cover_headline?: string;
    hook?: string;
    caption?: string;
    scenes?: ReelScene[];
  };
  fact_checks: FactCheckItem[];
  frame_checks: FrameCheckItem[];
  caption: string;
  cta_keyword: string;
  status: 'queued' | 'running' | 'ready_for_approval' | 'published' | 'rejected' | 'failed';
  current_step: string;
  progress: number;
  video_path: string;
  cover_path: string;
  audio_path: string;
  duration_sec: number;
  platforms: string[];
  scheduled_time: string;
  approval_status: string;
  telegram_sent: number;
  publish_result: Record<string, unknown>;
  views: number;
  shares: number;
  saves: number;
  follows: number;
  verdict: string;
  ab_hooks: string[];
  error_message: string;
  created_at: string;
  updated_at: string;
  logs?: PipelineLog[];
}

export type TabKey = 'dashboard' | 'studio' | 'strategy' | 'approvals' | 'analytics' | 'settings' | 'admin';
