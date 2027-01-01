export interface WorkspaceItem {
  id: number;
  user_id: number;
  name: string;
  niche: string;
  brand_handle: string;
  accent_color: string;
  is_default: number;
  is_active?: number;
  created_at: string;
}

export interface SchedulerRunItem {
  id: number;
  user_id: number;
  job_name: string;
  run_date: string;
  status: string;
  summary: string;
  created_at: string;
}

export interface SchedulerStatus {
  running: boolean;
  started_at: string;
  last_tick_at: string;
  telegram_polls: number;
  telegram_connected?: boolean;
  telegram_synced_events?: number;
  telegram_last_ok_at?: string;
  telegram_last_error?: string;
  autopilot_runs: number;
  auto_publishes: number;
  metrics_syncs: number;
  backups_created: number;
  last_event: string;
  backups_count: number;
  recent_runs: SchedulerRunItem[];
}

export interface SystemWorkflowNode {
  key: string;
  num: string;
  label: string;
  bn: string;
  schedule: string;
  status: 'completed' | 'running' | 'failed' | 'skipped' | 'pending';
  metric: string;
  message: string;
  last_run_at: string;
  error_message: string;
  diagnosis?: ErrorDiagnosis | null;
  logs: SchedulerRunItem[];
}

export interface SystemWorkflowResponse {
  engine_running: boolean;
  started_at: string;
  last_tick_at: string;
  last_event: string;
  failed_count: number;
  nodes: SystemWorkflowNode[];
}

export interface BackupItem {
  filename: string;
  size_kb: number;
  created_at: string;
}

export interface UserProfile {
  id: number;
  full_name: string;
  email: string;
  role: 'admin' | 'user';
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
  last_login_at: string;
}

export interface DynamicAiCredential {
  id: string;
  name: string;
  provider_type: string;
  api_key: string;
  configured: boolean;
  base_url: string;
  voice_id: string;
  default_model: string;
  image_model?: string;
  voice_model?: string;
  capabilities: Array<'text' | 'image' | 'voice'>;
  supported_capabilities?: Array<'text' | 'image' | 'voice'>;
  enabled: boolean;
  status: string;
  is_legacy?: boolean;
}

export interface LiveProviderModelItem {
  id: string;
  name?: string;
  label: string;
  sublabel?: string;
  price?: string;
  is_free?: boolean;
  context?: string;
  modalities?: Array<'text' | 'image' | 'voice'>;
}

export interface LiveProviderModelsResponse {
  ok: boolean;
  provider_type: string;
  live_fetched: boolean;
  cached?: boolean;
  total: number;
  counts?: { text: number; image: number; voice: number };
  models: {
    text?: LiveProviderModelItem[];
    image?: LiveProviderModelItem[];
    voice?: LiveProviderModelItem[];
  };
  error?: string;
}

export interface ProviderCatalogEntry {
  id: string;
  name: string;
  tagline: string;
  capabilities: Array<'text' | 'image' | 'voice'>;
  requires_key: boolean;
  supports_base_url: boolean;
  default_base_url: string;
  key_placeholder: string;
  docs_url: string;
  models: Partial<Record<'text' | 'image' | 'voice', Array<{ id: string; label: string }>>>;
}

export interface AgentRoleRouting {
  primary_cred: string;
  primary_model: string;
  fallback_cred: string;
  fallback_model: string;
  use_local_fallback: boolean;
}

export interface AgentModelRoute {
  requested_provider: string;
  requested_model: string;
  active_provider: string;
  active_name?: string;
  active_model: string;
  fallback_label?: string;
  using_fallback: boolean;
}

export interface TtsVoiceOption {
  id: string;
  name: string;
  gender: string;
  accent: string;
  languages: string;
  label: string;
  preview_url?: string;
}

export interface TtsVoicesCatalog {
  edge_tts: {
    en: TtsVoiceOption[];
    bn: TtsVoiceOption[];
    speeds: Array<{ id: string; label: string }>;
  };
  elevenlabs: {
    live_fetched: boolean;
    en: TtsVoiceOption[];
    bn: TtsVoiceOption[];
    models: Array<{ id: string; label: string }>;
  };
  openai_tts: {
    en: TtsVoiceOption[];
    bn: TtsVoiceOption[];
    models: Array<{ id: string; label: string }>;
  };
}

export interface IntelligenceStage {
  key: string;
  num: string;
  label: string;
  bn: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  metric: string;
  detail: string;
}

export interface CompetitorBrand {
  id: string;
  handle: string;
  platform: string;
  focus: string;
  enabled: boolean;
}

export interface SkillEvolutionItem {
  id: number;
  skill_id: string;
  skill_name: string;
  action: 'create' | 'update' | 'rolled_back';
  version_before: number;
  version_after: number;
  old_instruction: string;
  new_instruction: string;
  reason: string;
  win_rate_pct: number;
  applied: number | boolean;
  created_at: string;
}

export interface IntelligenceRun {
  id: number;
  status: 'running' | 'completed' | 'failed';
  current_stage: number;
  progress: number;
  steps: IntelligenceStage[];
  summary: Record<string, any>;
  tokens_in: number;
  tokens_out: number;
  tokens_saved_pct: number;
  estimated_cost_usd: number;
  engine_used: string;
  skipped_unchanged: number;
  created_at: string;
  updated_at: string;
}

export interface PipelineLinkedReel {
  id: number;
  title: string;
  status: string;
  cover_path: string;
  video_path: string;
  scheduled_date: string;
  scheduled_time: string;
  views: number;
  verdict: string;
  scenes_count: number;
  scenes?: ReelScene[];
}

export interface GeneratedScriptItem {
  order: number;
  topic_id?: number | null;
  hook_id?: number | null;
  title: string;
  topic: string;
  hook: string;
  script_beats?: string[];
  cta_keyword?: string;
  language?: string;
  outlier_score?: number;
  pipeline_status?: 'queued' | 'made' | 'archived';
  pipeline_position?: number | null;
  estimated_date?: string;
  estimated_generate_time?: string;
  estimated_publish_time?: string;
  linked_reel?: PipelineLinkedReel | null;
}

export interface PipelineQueueItem {
  position: number;
  id: number;
  title: string;
  topic: string;
  hook: string;
  hook_id?: number | null;
  hook_source: 'paired' | 'matched_bank' | 'auto_craft';
  script_beats: string[];
  cta_keyword: string;
  niche: string;
  language: string;
  outlier_score: number;
  notes: string;
  status: string;
  source_run_id?: number | null;
  source_badge: string;
  queue_order: number;
  score: number;
  created_at: string;
  estimated_date: string;
  estimated_generate_time: string;
  estimated_publish_time: string;
  estimated_slot_label: string;
  estimated_day_offset: number;
}

export interface PipelineCompletedItem {
  id: number;
  title: string;
  topic: string;
  hook: string;
  script_beats: string[];
  cta_keyword: string;
  niche: string;
  language: string;
  outlier_score: number;
  source_run_id?: number | null;
  source_badge: string;
  status: string;
  created_at: string;
  linked_reel?: PipelineLinkedReel | null;
}

export interface PipelineQueueResponse {
  autopilot_enabled: boolean;
  autopilot_frequency: string;
  active_slots: Array<{
    id: string;
    label: string;
    enabled: boolean;
    generate_time: string;
    publish_time: string;
    platforms: string[];
    language: string;
    style: string;
  }>;
  queued_count: number;
  completed_count: number;
  queued: PipelineQueueItem[];
  completed: PipelineCompletedItem[];
}

export interface IntelligenceOverview {
  latest_run: IntelligenceRun | null;
  recent_runs?: IntelligenceRun[];
  pipeline_queue?: PipelineQueueResponse;
  evolutions: SkillEvolutionItem[];
  brands: CompetitorBrand[];
  auto_evolve_mode: string;
  analysis_filters?: {
    min_own_views: number;
    max_video_age_days: number;
    target_region: string;
    region_name: string;
    region_inferred?: boolean;
    peer_stage?: string;
  };
  schedule_cycle?: {
    interval_days: number;
    run_time: string;
    manual_only: boolean;
    last_run_at: string;
    last_run_date: string;
    last_label: string;
    last_time: string;
    next_run_date: string;
    next_label: string;
    next_run_time: string;
    elapsed_days: number;
    remaining_days: number;
    remaining_hours: number;
    progress_pct: number;
    due_now: boolean;
    planned_scripts: number;
    slots_per_day: number;
  };
}

export interface HealthData {
  status: string;
  ffmpeg_available: boolean;
  active_llm: { provider: string; model: string };
  agent_models?: Record<string, AgentModelRoute>;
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
  title?: string;
  hook_text?: string;
  script_outline?: string;
  source_run_id?: number | null;
  queue_order?: number;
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

export interface ExecutionNode {
  key: string;
  num: string;
  label: string;
  bn: string;
  agent: string;
  status: 'completed' | 'running' | 'failed' | 'skipped' | 'pending';
  message: string;
  duration_ms: number;
  engine: string;
  timestamp: string;
  meta: Record<string, unknown>;
}

export interface ErrorDiagnosis {
  category: string;
  title_en: string;
  title_bn: string;
  fix_en: string;
  fix_bn: string;
  fix_tab: TabKey;
}

export interface WorkflowExecution {
  id: number;
  title: string;
  topic: string;
  style: string;
  language: string;
  status: string;
  progress: number;
  current_step: string;
  failed_node: string;
  error_message: string;
  error_diagnosis?: ErrorDiagnosis | null;
  total_duration_ms: number;
  nodes: ExecutionNode[];
  logs: PipelineLog[];
  created_at: string;
  updated_at: string;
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
  scheduled_date?: string;
  scheduled_time: string;
  bgm_mood?: string;
  bgm_volume?: number;
  metrics_synced_at?: string;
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
  execution_nodes?: ExecutionNode[];
  failed_node?: string;
  error_diagnosis?: ErrorDiagnosis | null;
  total_duration_ms?: number;
}

export type TabKey = 'dashboard' | 'studio' | 'calendar' | 'executions' | 'strategy' | 'approvals' | 'analytics' | 'settings' | 'admin';
