from __future__ import annotations

from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=80)
    email: str = Field(..., min_length=5, max_length=120)
    password: str = Field(..., min_length=6, max_length=128)


class LoginRequest(BaseModel):
    email: str
    password: str


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str = Field(..., min_length=6, max_length=128)


class PasswordResetRequestModel(BaseModel):
    email: str


class PasswordResetConfirmModel(BaseModel):
    email: str
    code: str
    new_password: str = Field(..., min_length=6, max_length=128)


class WorkspaceCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=60)
    niche: str = "AI Automation & Tech"
    brand_handle: str = "@MYBRAND"
    accent_color: str = "#C8FF00"


class AdminUserRoleRequest(BaseModel):
    role: str  # admin | user


class AdminCreateUserRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=80)
    email: str = Field(..., min_length=5, max_length=120)
    password: str = Field(..., min_length=6, max_length=128)
    role: str = "user"  # user | admin
    auto_approve: bool = True


class SettingsUpdateRequest(BaseModel):
    updates: Dict[str, str]


class TestConnectionRequest(BaseModel):
    provider: str
    overrides: Dict[str, str] = Field(default_factory=dict)


class HookCreateRequest(BaseModel):
    hook_text: str = Field(..., min_length=3)
    category: str = "General"
    language: str = "en"
    outlier_multiplier: float = 10.0
    is_winner: bool = True


class TopicCreateRequest(BaseModel):
    topic: str = Field(..., min_length=3)
    niche: str = "AI Automation & Tech"
    language: str = "en"
    outlier_score: float = 10.0
    notes: str = ""


class TopicStatusUpdate(BaseModel):
    status: str


class LessonCreateRequest(BaseModel):
    lesson_text: str = Field(..., min_length=3)
    category: str = "hook"
    impact: str = "high"


class ResearchOutlierCreate(BaseModel):
    account_handle: str
    title: str
    views: int
    avg_views: int
    extracted_hook: str
    platform: str = "Instagram"


class YouTubeResearchRequest(BaseModel):
    query: str
    max_results: int = 8


class ReelCreateRequest(BaseModel):
    topic: Optional[str] = None
    topic_id: Optional[int] = None
    hook_id: Optional[int] = None
    custom_hook: Optional[str] = None
    niche: str = "AI Automation & Tech"
    language: str = "en"
    style: str = "motion_cards"  # motion_cards | blocky_3d | stick_figures | linocut | cats
    cta_keyword: str = "AGENT"
    platforms: List[str] = Field(default_factory=lambda: ["instagram", "facebook_reels", "tiktok", "youtube_shorts"])
    scheduled_date: Optional[str] = None
    scheduled_time: str = "19:00"
    bgm_mood: Optional[str] = None
    auto_send_telegram: bool = True


class ReelEditRequest(BaseModel):
    title: Optional[str] = None
    caption: Optional[str] = None
    hook_used: Optional[str] = None
    cta_keyword: Optional[str] = None
    scheduled_date: Optional[str] = None
    scheduled_time: Optional[str] = None
    platforms: Optional[List[str]] = None
    bgm_mood: Optional[str] = None
    bgm_volume: Optional[float] = None
    scenes: Optional[List[Dict[str, Any]]] = None


class ReelApproveRequest(BaseModel):
    action: str = "approve"  # approve | reject | publish_now
    scheduled_date: Optional[str] = None
    scheduled_time: Optional[str] = None
    platforms: Optional[List[str]] = None


class ReelAnalyticsUpdate(BaseModel):
    views: int = 0
    shares: int = 0
    saves: int = 0
    follows: int = 0
    hit_threshold_views: int = 50000
