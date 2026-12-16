// ========================================
// 사용자 타입
// ========================================

export type SystemRole = 'USER' | 'TESTER' | 'ADMIN';

export interface User {
  id: string;
  email: string;
  name: string;
  profile_image?: string | null;
  email_verified?: boolean;
  theme?: 'dark' | 'light';
  provider?: 'email' | 'google';
  system_role?: SystemRole;
  personal_space_enabled?: boolean;
}

// ========================================
// Admin 관련 타입
// ========================================

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  profile_image: string | null;
  email_verified: boolean;
  auth_provider: string;
  system_role: SystemRole;
  board_count: number;
  last_login_at: string | null;
  created_at: string;
  has_personal_board?: boolean;
}

export interface AdminUserDetail extends AdminUser {
  boards: AdminBoardSummary[];
  // Personal Board fields
  has_personal_board?: boolean;
  personal_board_id?: string | null;
  personal_board_created_at?: string | null;
  personal_board_task_count?: number | null;
  personal_board_event_count?: number | null;
}

export interface AdminBoardSummary {
  id: string;
  name: string;
  description: string | null;
  owner: {
    id: string;
    name: string;
    email: string;
    profile_image: string | null;
  };
  tier: BoardTier;
  board_type?: BoardType;
  member_count: number;
  task_count: number;
  subscription_status: SubscriptionStatus | null;
  trial_ends_at: string | null;
  created_at: string;
}

export interface AdminBoardDetail extends AdminBoardSummary {
  members: {
    id: string;
    name: string;
    email: string;
    profile_image: string | null;
    role: BoardRole;
    joined_at: string;
  }[];
  // Personal Board fields
  personal_event_count?: number | null;
  last_activity_at?: string | null;
}

export interface AdminStatistics {
  total_users: number;
  active_users: number;
  total_boards: number;
  trial_boards: number;
  standard_boards: number;
  premium_boards: number;
  active_subscriptions: number;
  // Personal Board metrics (P1)
  personal_boards?: number;
  personal_board_adoption?: number;
  active_personal_boards?: number;
}

export interface AdminSubscription {
  id: string;
  board_id: string;
  board_name: string;
  owner: {
    id: string;
    name: string;
    email: string;
    profile_image: string | null;
  };
  status: SubscriptionStatus;
  plan: string | null;
  price: number | null;
  seat_count: number | null;
  trial_ends_at: string | null;
  current_period_end: string | null;
  created_at: string;
}

// ========================================
// 역할 타입
// ========================================

export type BoardRole = 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER';
/** @deprecated Use BoardRole instead */
export type Role = BoardRole;

export type BoardType = 'TEAM' | 'PERSONAL';

// ========================================
// 구독 관련 타입
// ========================================

export type SubscriptionStatus = 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'SUSPENDED' | 'CANCELED';

export interface Subscription {
  id?: string;
  status: SubscriptionStatus;
  plan: string | null;
  billing_cycle?: 'MONTHLY' | 'YEARLY' | null;
  price?: number | null;
  seat_count?: number;
  price_per_seat?: number | null;
  trial_ends_at: string | null;
  current_period_start?: string | null;
  current_period_end: string | null;
  billable_member_count?: number;
  member_limit?: number;
  next_payment_at?: string | null;
  created_at?: string;
  cancel_requested_at?: string | null;
  past_due_since?: string | null;
  days_past_due?: number | null;
  days_until_suspension?: number | null;
}

// ========================================
// 보드 관련 타입
// ========================================

export type BoardTier = 'TRIAL' | 'STANDARD' | 'PREMIUM' | 'ORG_MANAGED';

export interface OrgBoardCandidate {
  user_id: string;
  name: string;
  email: string;
  profile_image: string | null;
  department: string | null;
  position: string | null;
}

export interface BoardOwner {
  id: string;
  name: string;
  email: string;
  profile_image: string | null;
}

export interface BoardSubscription {
  status: SubscriptionStatus;
  plan: string | null;
  trial_ends_at: string | null;
  current_period_end: string | null;
}

export interface MemberPreview {
  id: string;
  name: string;
  profile_image: string | null;
}

export interface Board {
  id: string;
  name: string;
  description?: string | null;
  background_gradient?: string | null;
  board_type?: BoardType;
  owner?: BoardOwner;
  role?: BoardRole;
  my_role?: BoardRole;
  is_starred: boolean;
  member_count: number;
  task_count?: number;
  completed_tasks?: number;
  members?: MemberPreview[];
  subscription: BoardSubscription;
  tier?: BoardTier;
  trial_ends_at?: string | null;
  selected_milestone_id?: string | null;
  /** 화면 복잡도 — 시간 묶음 깊이. 1=안 묶음 / 2=주기 / 3=단계▸주기 (useBoardFeatures) */
  ui_level?: number | null;
  /** 레벨과 무관한 직교 옵션(쉼표 구분): members,review,timeblock,jira */
  ui_options?: string | null;
  organization_id?: string | null;
  organization_name?: string | null;
  is_org_member_viewer?: boolean;
  has_pending_join_request?: boolean;
  created_at: string;
  updated_at?: string;
}

export type JoinRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface BoardJoinRequest {
  id: string;
  board_id: string;
  requester: {
    id: string;
    name: string;
    email: string;
    profile_image: string | null;
  };
  status: JoinRequestStatus;
  message: string | null;
  reviewed_by: {
    id: string;
    name: string;
  } | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface BoardTierInfo {
  tier: BoardTier;
  trial_ends_at: string | null;
  can_access_schedule: boolean;
  can_access_milestone: boolean;
  /** 백엔드 TierInfo 에는 없는 필드 — 미지정이면 접근 가능으로 본다 */
  can_access_statistics?: boolean;
  can_access_slack: boolean;
}

export interface BoardLimits {
  task_limit: number | null;
  current_task_count: number;
  can_create_task: boolean;
}

// ========================================
// 멤버 타입
// ========================================

export interface BoardMember {
  id: string;
  user: User;
  role: BoardRole;
  joined_at: string;
  invited_by?: { id: string; name: string } | null;
  assignee_color?: string | null;
  job_role?: JobRoleInfo | null;
  github_login?: string | null;
}

// ========================================
// 직군(JobRole) 타입
// ========================================

export interface JobRoleInfo {
  id: string;
  name: string;
  color?: string | null;
  icon?: string | null;
}

export interface JobRole extends JobRoleInfo {
  display_order?: number | null;
  member_count?: number;
  created_at?: string;
}

// ========================================
// 외주(BoardContractor) 타입
// ========================================

export interface ContractorPeriod {
  id: string;
  start_date?: string | null;
  end_date?: string | null;
}

export interface ContractorInfo {
  id: string;
  name: string;
  color?: string | null;
  // 대표(현재) 기간 — periods 에서 파생, 하위호환 표시용
  start_date?: string | null;
  end_date?: string | null;
  // 전체 계약 기간 이력 (start_date ASC)
  periods?: ContractorPeriod[];
  // 파생 상태: active / upcoming / expired / none
  status?: 'active' | 'upcoming' | 'expired' | 'none' | string;
  manager_member_id?: string | null;
  manager_name?: string | null;
  job_role?: JobRoleInfo | null;
  // 워크로드 뷰 숨김 여부 (더이상 진행하지 않는 외주)
  hidden?: boolean;
}

export interface BoardContractor extends ContractorInfo {
  display_order?: number | null;
  manager_user_id?: string | null;
  created_at?: string;
  updated_at?: string;
}

// ========================================
// 블록 타입
// ========================================

export type BlockType = 'FIXED' | 'CUSTOM';
export type FixedBlockType = 'FEATURE' | 'TASK' | 'DONE' | null;

export interface Block {
  id: string;
  name: string;
  type: BlockType;
  fixed_type: FixedBlockType;
  color: string | null;
  position: number;
  show_progress_bar?: boolean;
  milestone_id?: string | null;
  milestone_title?: string | null;
  /** 미러 컬럼이면 대응 JIRA 상태 id. 메인 보드에서는 숨긴다(JIRA 뷰 전용). */
  jira_status_id?: string | null;
}

// ========================================
// 태그 타입
// ========================================

export interface Tag {
  id: string;
  name: string;
  color: string;
  created_at?: string;
}

// ========================================
// 담당자 타입
// ========================================

export interface Assignee {
  id: string;
  name: string;
  email: string;
  profile_image: string | null;
}

// ========================================
// Feature 타입
// ========================================

export type FeatureStatus = 'ACTIVE' | 'COMPLETED';

export interface Feature {
  id: string;
  title: string;
  description?: string;
  color: string;
  assignee: Assignee | null;
  start_date: string | null;
  due_date: string | null;
  status: FeatureStatus;
  total_tasks: number;
  completed_tasks: number;
  progress_percentage: number;
  position: number;
  tags: Tag[];
  inbox?: boolean;
  created_by?: { id: string; name: string };
  created_at?: string;
  updated_at?: string;
  completed_at?: string | null;
}

export interface FeatureDeleteRequest {
  task_migrations?: Array<{
    task_id: string;
    target_feature_id: string;
  }>;
}

// ========================================
// 마인드맵 타입 (보드당 1건 — nodes + edges JSON 문서)
// ========================================

/**
 * 마인드맵 노드.
 * - kind="feature": 실제 Feature 노드. feature_id + 좌표만 저장하고, 제목/색/진행률은 렌더 시 features에서 live 조회.
 * - kind="memo": 자유 메모 노드. label/color를 자체 저장.
 */
export interface MindMapNode {
  id: string;
  kind: 'feature' | 'memo';
  x: number;
  y: number;
  feature_id?: string;
  label?: string;
  color?: string;
  width?: number;
  height?: number;
  /** 위치 이동 잠금 (드래그 비활성) */
  locked?: boolean;
}

export interface MindMapEdge {
  id: string;
  source: string;
  target: string;
  source_handle?: string | null;
  target_handle?: string | null;
}

export interface MindMapDocument {
  nodes: MindMapNode[];
  edges: MindMapEdge[];
  /** 펼쳐진(하위 Task 노드를 노출 중인) Feature id 목록 */
  expanded_features?: string[];
  /** 서버 문서 revision (응답 전용, 저장 행이 없으면 0) — 동시 편집 덮어쓰기 방지용 */
  revision?: number;
}

// ========================================
// 마인드맵 외부 공유 타입 (보드당 1건 — 읽기 전용 공개 링크)
// ========================================

export interface MindMapShareSettings {
  enabled: boolean;
  /** 공개 링크 코드 (base62). 공유를 켠 적 없으면 null */
  share_code: string | null;
  show_tasks: boolean;
  show_assignees: boolean;
  show_memos: boolean;
  /** 만료 시각 (UTC ISO). null=무기한 */
  expires_at: string | null;
}

export interface SharedMindMapMilestoneRef {
  id: string;
  title: string;
  idx: number;
}

/** 공개 스냅샷의 피처 — 옵션(show_assignees=false)이면 assignee 필드 자체가 없다 */
export interface SharedMindMapFeature {
  id: string;
  title: string;
  color: string;
  status: FeatureStatus;
  total_tasks: number;
  completed_tasks: number;
  progress_percentage: number;
  position: number;
  milestones: SharedMindMapMilestoneRef[];
  assignee?: { id: string; name: string } | null;
}

export interface SharedMindMapTask {
  id: string;
  feature_id: string;
  title: string;
  completed: boolean;
  milestone_id?: string | null;
  position: number;
  feature_position?: number;
  assignees?: { id: string; name: string }[];
}

/** GET /public/mindmaps/{shareCode} 응답 — 레이아웃 + 서버에서 정제된 콘텐츠 스냅샷 */
export interface SharedMindMapSnapshot {
  board_name: string;
  layout: MindMapDocument;
  features: SharedMindMapFeature[];
  tasks: SharedMindMapTask[];
  milestones: SharedMindMapMilestoneRef[];
  generated_at: string;
}

// ========================================
// 미니 칸반 타입 (보드당 1건 — 캔버스 노드 좌표 JSON 문서)
// ========================================

/**
 * 미니 칸반 노드.
 * - kind="block": 블록 hub 노드. block_id + 좌표만 저장. 이름/색/태스크는 렌더 시 라이브 조회.
 * - kind="task": 태스크 노드(3열 미니 칸반). task_id + 좌표만 저장.
 *   태스크/체크리스트/진행률은 렌더 시 라이브 조회하고, TODO/DOING/DONE 3열은 날짜로 파생한다.
 */
export interface MiniKanbanNode {
  id: string;
  kind: 'block' | 'task';
  x: number;
  y: number;
  block_id?: string;
  task_id?: string;
}

export interface MiniKanbanDocument {
  nodes: MiniKanbanNode[];
  /** 접힌(파생 태스크 노드를 숨긴) 블록 hub id 목록 */
  collapsed_blocks?: string[];
}

// ========================================
// Task 타입
// ========================================

export interface Task {
  id: string;
  feature_id: string;
  feature_title: string;
  feature_color: string;
  block_id: string;
  block_name?: string;
  /** 이 태스크가 배정된 마일스톤 (피처가 마일스톤에 속하지 않으면 null) */
  milestone_id?: string | null;
  /** 보드 내 태스크 순번 (사람이 읽는 키의 숫자부) */
  task_number?: number | null;
  /** 사람이 읽는 불변 키 (예: STORY-42). 링크 공유·표시용 */
  task_key?: string | null;
  title: string;
  description?: string;
  // v7.0: Task.assignee 제거 - ChecklistItem.assignee로 대체
  start_date: string | null; // 시작일 (위클리 스케줄용)
  due_date: string | null;
  baseline_start_date: string | null;
  baseline_due_date: string | null;
  estimated_minutes: number | null;
  completed: boolean;
  position: number;
  /** 피처(서브태스크 리스트) 내 표시 순서 — position은 칸반 블록 내 순서 */
  feature_position?: number;
  tags: Tag[];
  checklist_total?: number;
  checklist_completed?: number;
  assignees?: { id: string; name: string }[];
  checklist_version?: number; // 체크리스트 변경 감지용 버전
  created_by?: { id: string; name: string };
  created_at?: string;
  updated_at?: string;
  completed_at?: string | null;
  /** JIRA에서 pull된 QA 상태 (읽기전용). null=QA 흐름 밖(개발 소유) */
  qa_state?: 'REVIEW' | 'VERIFIED' | 'REJECTED' | null;
  /** 살아있는 JIRA 이슈 링크가 있으면 그 키(TBTRP-294). 설명은 JIRA가 소유 → 읽기 전용 */
  jira_issue_key?: string | null;
  /** 이 태스크에 적용된 체크리스트 프리셋 (해제하면 null, 항목은 유지) */
  preset_id?: string | null;
  /** 담긴 스프린트 — 카드의 "스프린트 밖" 경고용. 백로그면 null/생략 */
  sprint_id?: string | null;
  sprint_seq?: number | null;
  sprint_start_date?: string | null;
  sprint_end_date?: string | null;
}

// ========================================
// 태스크 의존성 타입 (FS: Finish-to-Start)
// ========================================

export interface TaskDependency {
  id: string;
  predecessor_id: string;
  successor_id: string;
  dependency_type: string;
  created_at: string;
}

// ========================================
// 마일스톤 타입
// ========================================

export interface MilestoneFeatureInfo {
  id: string;
  title: string;
  color: string;
  total_tasks: number;
  completed_tasks: number;
  /** 체크리스트 기준 집계 (마일스톤 스코프) */
  total_items?: number;
  completed_items?: number;
  overdue_items?: number;
  unassigned_items?: number;
  /** 체크리스트 기준 진행률 */
  progress_percentage: number;
  is_primary: boolean;
}

export interface Milestone {
  id: string;
  title: string;
  description?: string;
  start_date: string;
  end_date: string;
  feature_count: number;
  /** 체크리스트 기준 진행률 */
  progress_percentage: number;
  /** 마일스톤 스코프 집계 (태스크·체크리스트·지연·미배정) */
  total_tasks?: number;
  completed_tasks?: number;
  total_items?: number;
  completed_items?: number;
  overdue_items?: number;
  unassigned_items?: number;
  /** 보드 생성 시 자동 생성된 기본 마일스톤 여부. true(미편집)면 overdue 경고를 숨긴다. */
  is_default?: boolean;
  features?: MilestoneFeatureInfo[];
  created_by?: { id: string; name: string };
  created_at?: string;
  default_hours_per_day?: number;
}

// ========================================
// 마일스톤 인원 할당 타입
// ========================================

export type MilestoneAllocationStatus = 'OVER' | 'UNDER' | 'NORMAL';

export interface MilestoneAllocation {
  id: string;
  milestone_id: string;
  member: {
    id: string;
    name: string;
    profile_image: string | null;
  };
  working_days: number;
  total_allocated_hours: number;
  actual_worked_hours?: number;
  difference?: number;
  status?: MilestoneAllocationStatus;
}

// ========================================
// 체크리스트 타입
// ========================================

export interface ChecklistItem {
  id: string;
  title: string;
  completed: boolean;
  assignee?: {
    id: string;
    name: string;
    profile_image: string | null;
  } | null;
  contractor?: ContractorInfo | null;
  start_date: string | null;
  due_date: string | null;
  done_date: string | null;
  position: number;
  created_at?: string;
  completed_at?: string | null;
  /**
   * 이 항목에 달린 댓글 수 — 행의 💬 뱃지에 쓴다.
   * 목록 조회에만 실려 오므로, 단건 갱신 때는 기존 값을 유지한다.
   */
  comment_count?: number;
  /** 실제 귀속 스프린트(지정 ?? 태스크). 백로그면 null. */
  sprint_id?: string | null;
  sprint_seq?: number | null;
  /** true면 태스크와 다른 스프린트로 직접 보낸 줄 — 화면은 이 예외에만 칩을 붙인다. */
  sprint_overridden?: boolean;
}

export interface Checklist {
  total: number;
  completed: number;
  items: ChecklistItem[];
}

// ========================================
// 체크리스트 프리셋 (보드 단위 템플릿)
// ========================================

export interface ChecklistPresetItem {
  id: string;
  title: string;
  /** 적용 시 담당자로 지정할 보드 멤버 user id (미배정이면 null) */
  assignee_id: string | null;
  sort_order: number;
}

export interface ChecklistPreset {
  id: string;
  name: string;
  icon: string | null;
  item_count: number;
  items: ChecklistPresetItem[];
  created_at: string;
  updated_at: string;
}

// ========================================
// 스프린트 타입 (마일스톤 안의 선택형 스프린트)
// ========================================

export type SprintColumnKind = 'START' | 'MIDDLE' | 'END';
/** 스프린트 상태는 저장되지 않는다 — 오늘 날짜와 버킷 기간으로 서버가 파생한다. */
export type SprintState = 'PAST' | 'CURRENT' | 'FUTURE';

// 카드 안쪽에 나열되는 체크리스트 한 줄. 담기 대상이 아니라 표시·토글 대상이다.
export interface SprintChecklistLine {
  id: string;
  title: string;
  completed: boolean;
  position: number;
  due_date: string | null;
  assignee?: {
    id: string;
    name: string;
    profile_image: string | null;
  } | null;
  contractor?: {
    id: string;
    name: string;
    color: string | null;
    manager_user_id: string | null;
    manager_name: string | null;
  } | null;
  // ── 줄의 스프린트 귀속 ──
  sprint_id?: string | null; // 실제 귀속(지정 ?? 태스크). 백로그면 null
  sprint_seq?: number | null; // "S{n}" 표기용
  sprint_overridden?: boolean; // true면 태스크와 다른 스프린트로 직접 보낸 줄
}

/** 홈 카드에 붙는 "다른 스프린트로 보낸 줄" 요약 — "S3에 2줄" 배지 재료. */
export interface SprintSliceCount {
  sprint_id: string;
  sprint_seq: number | null;
  total: number;
  done: number;
}

/**
 * 스프린트 카드 = 태스크 1건. 담기/컬럼 이동의 단위이자 게이지의 분모다.
 * 체크리스트는 카드 안쪽에 진척(checklist_done/checklist_total)과 목록으로 붙는다 —
 * 태스크가 담긴 뒤 항목이 추가돼도 담기 조작 없이 이 집계에 자동 반영된다.
 * (타입명은 기존 호출부 호환을 위해 SprintItemCard를 유지)
 */
export interface SprintItemCard {
  id: string; // = task_id
  title: string; // = task_title
  completed: boolean; // 스프린트 상의 완료 = END(Done) 컬럼 도달
  sprint_column_id: string | null; // null이면 백로그(미담김)
  position: number;
  due_date: string | null;
  start_date: string | null; // 진행 현황 4구간 분류용(진행 중 판정)
  done_date: string | null; // Done 컬럼 도달일
  completed_at: string | null; // Done 컬럼 도달 시각(오늘 완료 판정 소스)
  carry_over_count?: number; // 이월 횟수 — 0이면 처음 담긴 뒤 옮겨진 적 없는 태스크
  // 귀속 스프린트(버킷) id. null이면 미배정(백로그).
  sprint_id?: string | null;
  sprint_seq?: number | null; // 귀속 스프린트 회차 — "S{n}" 표기용
  feature_id: string | null;
  feature_title: string | null;
  feature_color: string | null;
  feature_created_at: string | null; // Feature 생성 순서 정렬용
  task_id: string | null;
  task_title: string | null;
  task_key?: string | null; // 사람이 읽는 키 (STORY-42)
  // ── 체크리스트 롤업 (카드 안쪽 표시용) ──
  checklist_done: number;
  checklist_total: number;
  checklist_items?: SprintChecklistLine[];
  // ── 줄 단위 스프린트 분배 ──
  // partial=true면 태스크의 홈은 다른 스프린트(또는 백로그)이고 이 카드는 "이 스프린트로 보낸 줄"만 담는다.
  // id는 "{taskId}@{sprintId}"라 홈 카드와 다르며, 컬럼 이동·빼기 조작은 홈 카드에서만 한다.
  partial?: boolean;
  home_sprint_id?: string | null;
  foreign_line_counts?: SprintSliceCount[]; // 홈 카드 전용
  // ── JIRA 뷰 전용 (컬럼=JIRA 상태 그루핑용) ──
  block_id?: string | null; // 부모 Task의 현재 칸반 블록 = 매핑된 JIRA 상태(push 시 최신)
  qa_state?: 'REVIEW' | 'VERIFIED' | 'REJECTED' | null; // JIRA pull QA 상태 (읽기전용)
  jira_issue_key?: string | null; // 연동된 JIRA 이슈 키(QASA-123), 미연동이면 null
  jira_status_id?: string | null; // 마지막 pull 시점의 실제 JIRA 상태 id (미러링 컬럼 배치용)
  // 대표 담당자 = 체크리스트 담당자 중 첫 번째. 담당자가 여럿이면 assignees를 쓴다.
  assignee?: {
    id: string;
    name: string;
    profile_image: string | null;
  } | null;
  // 대표 외주 담당(있으면). 구성원 뷰에서 manager_user_id 컬럼으로 라우팅한다.
  contractor?: {
    id: string;
    name: string;
    color: string | null;
    manager_user_id: string | null; // 관리 담당 내부 멤버의 user id (컬럼 라우팅 키)
    manager_name: string | null;
  } | null;
  // 태스크 카드에는 담당자가 여럿 붙을 수 있다(체크리스트 담당자 합집합).
  // 구성원 뷰에서는 이 목록의 각 멤버 컬럼에 카드가 나타난다.
  assignees?: { id: string; name: string; profile_image: string | null }[];
  contractors?: {
    id: string;
    name: string;
    color: string | null;
    manager_user_id: string | null;
    manager_name: string | null;
  }[];
}

/**
 * 스프린트 = 마일스톤 기간을 N등분한 버킷. 종료 개념이 없고,
 * done/total은 동결 스냅샷이 아니라 라이브 체크리스트 집계다.
 */
export interface SprintInfo {
  id: string;
  name: string;
  sequence_no: number;
  state: SprintState; // 오늘 날짜 기준 서버 파생값
  start_date: string | null;
  end_date: string | null;
  done: number;
  total: number;
  progress_percentage: number;
}

export interface SprintGauge {
  done: number;
  total: number;
  percentage: number; // done / total (Done 포함) — 역설 해소 게이지
}

export interface SprintColumn {
  id: string;
  name: string;
  kind: SprintColumnKind; // START(Sprint)·END(Done) 고정 앵커, MIDDLE 자유
  position: number;
  color: string | null;
  items: SprintItemCard[];
}

// JIRA 뷰(컬럼=JIRA 상태) 전용 — 스프린트 담김 여부와 무관한 "보드 전체" JIRA 연동 Task.
// 카드 단위가 체크리스트가 아니라 Task(=JIRA 이슈 1건)이며, done/total은 그 Task의 체크리스트 진행도.
export interface SprintJiraTask {
  task_id: string;
  task_title: string | null;
  jira_issue_key: string; // 연동 이슈 키 (항상 존재 — 링크된 Task만 내려옴)
  qa_state?: 'REVIEW' | 'VERIFIED' | 'REJECTED' | null; // JIRA pull QA 상태 (읽기전용)
  block_id: string | null; // 현재 칸반 블록(미러 컬럼 배치 키)
  jira_status_id: string | null; // 마지막 pull 시점의 JIRA 상태 id (매뉴얼 매핑 배치 키)
  feature_id: string | null; // 피쳐 칩 필터용
  assignees: { id: string; name: string; profile_image: string | null }[]; // 체크리스트 담당자(중복 제거)
  done: number; // 완료 체크리스트 수
  total: number; // 전체 체크리스트 수
  linked_at: string | null; // 이 이슈가 BRIDGE 보드에 링크된 시각 — 신규 뱃지 판정 기준
  jira_deleted?: boolean; // JIRA에서 원본 이슈가 삭제되어 연동이 끊긴 카드 (Task는 보존)
  jira_issue_type?: string | null; // JIRA 이슈 타입 이름 — utils/jira.ts가 표식으로 해석
  jira_priority?: string | null; // JIRA 우선순위 이름 — utils/jira.ts가 표식으로 해석
  /** JIRA fields.updated — 이슈가 JIRA에서 마지막으로 움직인 시각(linked_at과 다른 축). */
  jira_updated_at?: string | null;
}

// 보드 피쳐 요약 — 담기 후보 목록(board_features)에 사용. 태스크가 0개인 피쳐도
// 업무 리스트에 세워 "첫 태스크 생성 → 담기"의 진입점이 되게 한다.
export interface SprintFeatureInfo {
  id: string;
  title: string;
  color: string | null;
  status: 'ACTIVE' | 'COMPLETED' | null;
  created_at: string | null; // 생성 순서 정렬용
}

export interface SprintBoard {
  sprint_enabled: boolean;
  /** 미배정 태스크를 보드를 열 때 자동으로 담는가(레벨 1·기간 안 나눈 마일스톤). true면 빼기가 무의미하다. */
  auto_adopt?: boolean;
  /** 오늘 날짜가 속한 버킷. 마일스톤 기간 밖이면 null. */
  current_sprint: SprintInfo | null;
  sprints: SprintInfo[]; // 전체 버킷 (sequence_no 오름차순)
  gauge: SprintGauge; // current_sprint 기준
  columns: SprintColumn[]; // 동적 컬럼 (position 순, 앞뒤 고정 + 중간 자유)
  // 컬럼 items에는 모든 스프린트의 카드가 담겨 온다 — sprint_id로 선택 버킷을 걸러 쓴다.
  backlog: SprintItemCard[]; // 미배정 태스크만
  // 보드의 피쳐 전체 (인박스 제외) — 이 마일스톤에 태스크가 없는 피쳐도 리스트에 서도록 내려온다.
  board_features?: SprintFeatureInfo[];
  // JIRA 미연동 보드면 없음/빈 배열. JIRA 뷰는 스프린트 컬럼이 아니라 이 보드 전체 목록을 집계한다.
  jira_tasks?: SprintJiraTask[];
  // 이 사용자가 JIRA 뷰를 마지막으로 확인한 시각. 이보다 나중에 linked_at된 이슈 = 신규.
  // null이면 판정 불가(멤버십 없음 등) → 신규 0건으로 취급한다.
  jira_last_seen_at?: string | null;
  // 이 마일스톤의 활성 JIRA 스코프. null/없음 = 보드 전체(기존 동작).
  // 스코프가 있으면 jira_tasks가 서버에서 이미 그 소속만으로 걸러져 내려온다.
  jira_scope?: {
    milestone_id: string;
    jql: string | null;
    // null = 보드 기본 프로젝트(JQL 스코프), non-null = 전용 프로젝트 스코프
    project_key: string | null;
    // 전용 미러 컬럼 셋업됨 — JIRA 뷰 미러 판정에 OR로 얹는다
    mirror_ready: boolean;
    task_count: number;
    last_claimed_at: string | null;
  } | null;
}

// ========================================
// 초대 링크 타입
// ========================================

export interface InviteLink {
  id: string;
  code: string;
  role: 'ADMIN' | 'MEMBER' | 'VIEWER';
  max_uses: number | null;
  used_count: number;
  expires_at: string | null;
  is_active: boolean;
  created_by: { id: string; name: string };
  created_at: string;
}

// ========================================
// 초대 결과 타입
// ========================================

export interface InviteResult {
  type: 'DIRECT_ADD' | 'EMAIL_SENT';
  member?: BoardMember; // DIRECT_ADD인 경우
  email?: string; // EMAIL_SENT인 경우
  role?: string; // EMAIL_SENT인 경우
}

// ========================================
// 댓글 타입
// ========================================

export interface CommentAttachment {
  id: string;
  file_name: string;
  url: string;
  thumbnail_url: string | null;
  content_type: string;
  file_size: number;
  created_at: string;
}

export interface CommentReactionUser {
  id: string;
  name: string;
}

export interface CommentReaction {
  emoji: string;
  image_url: string | null;
  is_custom: boolean;
  count: number;
  users: CommentReactionUser[];
}

export interface BoardCustomEmoji {
  id: string;
  name: string;
  image_url: string;
  content_type: string;
}

export interface BoardResource {
  id: string;
  title: string;
  url: string;
  description?: string | null;
  favicon_url?: string | null;
  display_order: number;
  created_by_name?: string | null;
  created_at: string;
}

export interface TaskComment {
  id: string;
  task_id: string;
  author: {
    id: string;
    name: string;
    profile_image: string | null;
  };
  content: string;
  mentions: string[];
  attachments: CommentAttachment[];
  reactions: CommentReaction[];
  parent_id: string | null;
  parent_author_name: string | null;
  /** 이 댓글이 달린 체크리스트 항목. null이면 태스크에 직접 단 댓글 */
  checklist_item_id?: string | null;
  /** 칩에 표시할 항목 제목. 항목을 찾지 못하면 null */
  checklist_item_title?: string | null;
  /** 항목이 휴지통에 있으면 true — 칩에 취소선을 긋고 클릭을 막는다 */
  checklist_item_deleted?: boolean | null;
  created_at: string;
  updated_at: string;
}

export interface TaskCommentListResponse {
  comments: TaskComment[];
  total_count: number;
}

// ========================================
// 활동 로그 타입
// ========================================

export type ActivityAction =
  | 'BOARD_CREATED'
  | 'BOARD_UPDATED'
  | 'BLOCK_CREATED'
  | 'BLOCK_UPDATED'
  | 'BLOCK_DELETED'
  | 'BLOCK_REORDERED'
  | 'FEATURE_CREATED'
  | 'FEATURE_UPDATED'
  | 'FEATURE_DELETED'
  | 'FEATURE_COMPLETED'
  | 'TASK_CREATED'
  | 'TASK_UPDATED'
  | 'TASK_DELETED'
  | 'TASK_MOVED'
  | 'TASK_COMPLETED'
  | 'TASK_REOPENED'
  | 'CHECKLIST_CREATED'
  | 'CHECKLIST_CHECKED'
  | 'CHECKLIST_RENAMED'
  | 'CHECKLIST_REASSIGNED'
  | 'CHECKLIST_RESCHEDULED'
  | 'CHECKLIST_MOVED'
  | 'CHECKLIST_MERGED'
  | 'CHECKLIST_DELETED'
  | 'TAG_CREATED'
  | 'TAG_DELETED'
  | 'MEMBER_INVITED'
  | 'MEMBER_JOINED'
  | 'MEMBER_LEFT'
  | 'MEMBER_REMOVED'
  | 'MEMBER_ROLE_CHANGED'
  | 'SUBSCRIPTION_STARTED'
  | 'SUBSCRIPTION_PLAN_CHANGED'
  | 'SUBSCRIPTION_CANCELED';

export interface ActivityLog {
  id: string;
  user: {
    id: string;
    name: string;
    profile_image: string | null;
  };
  action: ActivityAction | string;
  target_type: string;
  target_id: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

// ========================================
// 알림(Notification) 타입
// ========================================

export type NotificationType = 'COMMENT_MENTION' | 'CHECKLIST_ASSIGNED' | 'TASK_COMMENT';

export interface NotificationItem {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  board_id: string;
  board_name: string | null;
  task_id: string | null;
  comment_id: string | null;
  sender: {
    id: string;
    name: string | null;
    profile_image: string | null;
  };
  read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface NotificationListResponse {
  notifications: NotificationItem[];
  unread_count: number;
  has_more: boolean;
  next_cursor: string | null;
}

export interface UnreadCountResponse {
  unread_count: number;
}

export interface NotificationPreferences {
  id: string | null;
  board_id: string;
  comment_mention_enabled: boolean;
  checklist_assigned_enabled: boolean;
  task_comment_enabled: boolean;
  slack_comment_mention_enabled: boolean;
  slack_checklist_assigned_enabled: boolean;
  slack_task_comment_enabled: boolean;
  discord_comment_mention_enabled: boolean;
  discord_checklist_assigned_enabled: boolean;
  discord_task_comment_enabled: boolean;
  discord_meeting_memo_shared_enabled: boolean;
  discord_note_comment_mention_enabled: boolean;
  created_at: string | null;
  updated_at: string | null;
}

// ========================================
// 데일리 스탠드업 설정
// ========================================

export interface StandupConfig {
  id: string;
  board_id: string;
  enabled: boolean;
  send_hour_utc: number;
  send_minute_utc: number;
  timezone: string;
  language: string;
  last_sent_at: string | null;
  created_at: string;
  updated_at: string;
}

// ========================================
// 요금제 타입
// ========================================

export interface PricingPlan {
  id: string;
  name: string;
  min_members: number;
  max_members: number;
  monthly_price: number;
  yearly_price: number;
  yearly_monthly_price: number;
  discount_percentage: number;
}

export interface SeatPricing {
  price_per_seat: {
    monthly: number;
    yearly: number;
  };
  seat_count: number;
  estimated_price: {
    monthly: number;
    yearly: number;
  };
}

// ========================================
// 필터 옵션 타입
// ========================================

export interface FilterOptions {
  keyword: string;
  members: string[];
  features: string[];
  tags: string[];
  cardStatus: string[];
  dueDate: string[];
}

// ========================================
// 드래그 아이템 타입
// ========================================

export interface DragItem {
  type: 'task';
  taskId: string;
  currentBlock: string;
}

export interface BlockDragItem {
  type: 'block';
  blockId: string;
  position: number;
}

// ========================================
// API 에러 타입
// ========================================

export interface ApiError {
  code: string;
  message: string;
  timestamp: string;
}

// 에러 코드 상수
export const ERROR_CODES = {
  // 공통
  C001: '잘못된 입력값',
  C002: '서버 오류',
  // 인증
  A001: '이미 사용 중인 이메일',
  A002: '이메일/비밀번호 불일치',
  A003: '유효하지 않은 토큰',
  A004: '만료된 토큰',
  A005: '인증 필요',
  // 사용자
  U001: '사용자 없음',
  // 보드
  B001: '보드 없음',
  B002: '보드 접근 권한 없음',
  B003: '보드 정지 상태',
  B004: 'Premium 기능 필요',
  // 블록
  BL001: '블록 없음',
  BL002: '고정 블록 삭제 불가',
  BL003: '고정 블록 수정 불가',
  // Feature
  F001: 'Feature 없음',
  // Task
  T001: 'Task 없음',
  T002: 'Task 이동 불가 블록',
  T003: 'Task 제한 초과 (Standard 보드 10개 제한)',
  // 태그
  TG001: '태그 없음',
  TG002: '이미 존재하는 태그',
  // 체크리스트
  CL001: '체크리스트 항목 없음',
  // 멤버
  M001: '멤버 없음',
  M002: '이미 멤버임',
  M003: 'Owner 내보내기 불가',
  M004: 'Owner 역할 변경 불가',
  // 초대
  I001: '초대 링크 없음',
  I002: '만료된 초대 링크',
  I003: '유효하지 않은 초대 링크',
  // 구독
  S001: '구독 정보 없음',
  S002: '체험 기간 만료',
  S003: '결제 필요',
  S004: '멤버 수 제한 초과',
  // 알림
  N001: '알림 없음',
} as const;

// ========================================
// 통계 시스템 타입 (Statistics & Productivity)
// ========================================

/**
 * 가중치 레벨 - 보드별로 커스텀 설정 가능
 * 예: Low(0.5), Medium(1.0), High(1.5), Critical(2.0)
 */
export interface WeightLevel {
  id: string;
  name: string;
  weight: number;
  color: string;
  position: number;
  is_default?: boolean;
}

/**
 * 보드의 가중치 설정
 */
export interface BoardWeightSettings {
  board_id: string;
  levels: WeightLevel[];
  default_level_id: string;
}

/**
 * Task에 적용된 가중치 정보
 */
export interface TaskWeight {
  task_id: string;
  weight_level_id: string;
  weight_level?: WeightLevel;
}

/**
 * 통계 필터 옵션
 */
export interface StatisticsFilter {
  start_date: string | null;
  end_date: string | null;
  milestone_ids: string[];
  feature_ids: string[];
  member_ids: string[];
  tag_ids: string[];
}

/**
 * 시간 블록 통계 정보
 */
export interface TimeBlockStatistics {
  total_minutes: number;
  completed_minutes: number;
  incomplete_minutes: number;
  block_count: number;
}

/**
 * Feature 내 Task별 시간 정보
 */
export interface FeatureTaskTime {
  task_id: string;
  task_title: string;
  minutes: number;
  percentage: number;
}

/**
 * 구성원별 통계
 */
export interface MemberStatistics {
  member: {
    id: string;
    name: string;
    profile_image: string | null;
  };
  total_minutes: number;
  completed_minutes: number;
  task_count: number;
  completed_task_count: number;
  impact_score: number;
  by_feature: {
    feature_id: string;
    feature_title: string;
    feature_color: string;
    minutes: number;
    tasks?: FeatureTaskTime[];
  }[];
}

/**
 * Feature별 통계
 */
export interface FeatureStatistics {
  feature: {
    id: string;
    title: string;
    color: string;
  };
  total_minutes: number;
  completed_minutes: number;
  task_count: number;
  completed_task_count: number;
  progress_percentage: number;
  by_member: {
    member_id: string;
    member_name: string;
    minutes: number;
  }[];
}

/**
 * Milestone별 통계
 */
export interface MilestoneStatistics {
  milestone: {
    id: string;
    title: string;
    start_date: string;
    end_date: string;
  };
  total_minutes: number;
  completed_minutes: number;
  feature_count: number;
  completed_feature_count: number;
  progress_percentage: number;
  by_feature: FeatureStatistics[];
}

/**
 * 태그별 통계
 */
export interface TagStatistics {
  tag: {
    id: string;
    name: string;
    color: string;
  };
  total_minutes: number;
  task_count: number;
}

/**
 * 임팩트 점수 통계
 * Impact Score = Σ (Task 사용 시간 × Task Weight)
 */
export interface ImpactStatistics {
  total_impact_score: number;
  by_member: {
    member_id: string;
    member_name: string;
    profile_image: string | null;
    impact_score: number;
    weighted_minutes: number;
  }[];
  by_weight_level: {
    level: WeightLevel;
    total_minutes: number;
    task_count: number;
  }[];
}

/**
 * 요약 대시보드 KPI
 */
export interface StatisticsSummary {
  // 시간 기반
  total_work_minutes: number;
  completed_work_minutes: number;
  incomplete_work_minutes: number;

  // 작업 기반
  total_tasks: number;
  completed_tasks: number;
  incomplete_tasks: number;

  // Feature 기반
  total_features: number;
  completed_features: number;
  average_feature_progress: number;

  // 집중도 (완료 시간 / 전체 시간)
  focus_rate: number;

  // 기간 정보
  period_start: string;
  period_end: string;
}

/**
 * 전체 통계 응답
 */
export interface BoardStatistics {
  summary: StatisticsSummary;
  by_member: MemberStatistics[];
  by_feature: FeatureStatistics[];
  by_milestone: MilestoneStatistics[];
  by_tag: TagStatistics[];
  impact: ImpactStatistics;

  // 일별 트렌드 (차트용)
  daily_trend: {
    date: string;
    total_minutes: number;
    completed_minutes: number;
    task_completed_count: number;
  }[];
}

/**
 * 개인 통계 (Member용 - 본인 데이터만)
 */
export interface PersonalStatistics {
  summary: {
    total_work_minutes: number;
    completed_work_minutes: number;
    total_tasks: number;
    completed_tasks: number;
    impact_score: number;
  };
  by_feature: {
    feature_id: string;
    feature_title: string;
    feature_color: string;
    minutes: number;
    task_count: number;
  }[];
  by_tag: {
    tag_id: string;
    tag_name: string;
    tag_color: string;
    minutes: number;
  }[];
  top_tasks: {
    task_id: string;
    task_title: string;
    feature_title: string;
    minutes: number;
  }[];
  daily_trend: {
    date: string;
    minutes: number;
  }[];
}

/**
 * 통계 뷰 타입
 */
export type StatisticsViewType =
  | 'overview' // 요약 대시보드
  | 'individual' // 개인 생산성
  | 'team' // 팀 생산성
  | 'work' // 작업 분석
  | 'impact' // 임팩트 분석
  | 'management'; // 관리 대시보드

// ========================================
// AI 주간 보고서 타입
// ========================================

export type ReportType = 'TEAM' | 'PERSONAL';

export interface WeeklyReport {
  id: string;
  report_type: ReportType;
  target_user_id: string | null;
  period_start: string;
  period_end: string;
  content: string;
  data_snapshot: string | null;
  generated_by: string;
  generated_by_name: string;
  created_at: string;
}

export interface ReportMeeting {
  title: string;
  date: string;
  start_time?: string;
  end_time?: string;
  memo?: string;
  has_transcript: boolean;
  participants: string[];
  created_by?: string; // only in team reports
}

export interface PersonalReportData {
  board_name: string;
  period: { start: string; end: string };
  user_name: string;
  features: PersonalReportFeature[];
  meetings?: ReportMeeting[];
  summary: {
    total_minutes: number;
    completed_checklists: number;
    total_checklists: number;
    total_comments: number;
    total_meetings?: number;
  };
}

export interface PersonalReportFeature {
  title: string;
  status: string;
  progress: string;
  tasks: PersonalReportTask[];
}

export interface PersonalReportTask {
  title: string;
  block: string;
  completed: boolean;
  checklists?: { title: string; completed: boolean }[];
  time_minutes?: number;
  time_details?: { date: string; minutes: number }[];
  comments?: { content: string }[];
}

export interface TeamReportData {
  board_name: string;
  period: { start: string; end: string };
  statistics: {
    summary: {
      total_work_minutes: number;
      completed_work_minutes: number;
      total_tasks: number;
      completed_tasks: number;
      total_features: number;
      completed_features: number;
      average_feature_progress: number;
      focus_rate: number;
    };
    by_member: Array<{
      member: { id: string; name: string; profile_image: string };
      total_minutes: number;
      completed_minutes: number;
      task_count: number;
      completed_task_count: number;
      impact_score: number;
    }>;
    by_feature: Array<{
      feature: { id: string; title: string; color: string };
      total_minutes: number;
      task_count: number;
      completed_task_count: number;
      progress_percentage: number;
    }>;
  };
  management: {
    milestone_health: Array<{
      milestone: { title: string; end_date: string };
      progress_percentage: number;
      status: string;
      days_remaining: number;
      days_overdue: number;
    }>;
    delayed_items: {
      bottleneck_summary: {
        total_overdue_features: number;
        total_stagnant_tasks: number;
        total_stuck_checklists: number;
      };
      overdue_features: Array<{
        feature_title: string;
        days_overdue: number;
        assignee?: { name: string };
        progress_percentage: number;
      }>;
      stagnant_tasks: Array<{
        task_title: string;
        feature_title: string;
        days_in_block: number;
        block_name: string;
        assignee?: { name: string };
      }>;
    };
    summary: {
      overall_health_score: number;
      total_delayed_items: number;
      total_members: number;
    };
  };
  comments: Array<{
    author: string;
    task_title: string;
    content: string;
    created_at: string;
  }>;
  meetings?: ReportMeeting[];
}

export interface WeeklyReportListItem {
  id: string;
  report_type: ReportType;
  target_user_id: string | null;
  target_user_name: string | null;
  period_start: string;
  period_end: string;
  generated_by_name: string;
  created_at: string;
}

// ========================================
// 데일리 체크리스트 타입
// ========================================

/**
 * 오늘의 체크리스트에 항목이 들어온 경로.
 * - DERIVED: 항목 기간(start_date~due_date)이 그 날짜를 덮어서 자동 포함
 * - OVERDUE: 마감이 지난 미완료 항목 (지연)
 * - PINNED : 기간과 무관하게 사용자가 그 날로 당겨온 항목
 * - ADHOC  : 원본 체크리스트 없이 그 날만 존재하는 임시 항목
 */
export type DailyChecklistSource = 'DERIVED' | 'OVERDUE' | 'PINNED' | 'ADHOC';

/**
 * 오늘의 체크리스트 항목
 *
 * 별도로 담아둔 목록이 아니라 "내 체크리스트를 그 날짜로 거른 결과"다.
 * 서버가 `기간 파생 + 핀 - 제외`를 병합해서 내려준다.
 */
export interface DailyChecklistItem {
  id: string;
  checklist_item_id: string | null; // 원본 체크리스트 ID (삭제된 경우 null)
  title: string; // 체크리스트 제목 (원본 삭제 시 백업용)
  assignee: {
    id: string;
    name: string;
    profile_image: string | null;
  };
  assigned_date: string; // 할당 날짜 (yyyy-MM-dd)
  position: number; // 우선순위 순서
  completed: boolean; // 원본 체크리스트 완료 상태
  task: {
    id: string;
    title: string;
  } | null;
  feature: {
    id: string;
    title: string;
    color: string;
  } | null;
  created_at: string;
  start_date?: string | null; // 항목 기간 시작 (뱃지 표시용)
  due_date?: string | null; // 항목 마감 (뱃지 표시용)
  source?: DailyChecklistSource; // 이 항목이 오늘 목록에 있는 이유
  pinned?: boolean; // 사용자가 이 날짜로 직접 당겨온 항목인지 (순서 변경 가능 여부)
}

/**
 * 멤버별 데일리 체크리스트 컬럼
 */
export interface DailyChecklistColumn {
  user: {
    id: string;
    name: string;
    profile_image: string | null;
  };
  items: DailyChecklistItem[];
}

/**
 * 데일리 체크리스트 응답
 */
export interface DailyChecklistResponse {
  date: string;
  columns: DailyChecklistColumn[];
}

// ==================== Management Dashboard Types ====================

/**
 * 마일스톤 헬스 상태
 */
export type MilestoneHealthStatus = 'ON_TRACK' | 'SLOW' | 'AT_RISK' | 'OVERDUE';

/**
 * 멤버 생산성 상태
 */
export type MemberProductivityStatus = 'NORMAL' | 'OVERWORKED' | 'RELAXED';

/**
 * 마일스톤 정보
 */
export interface MilestoneInfo {
  id: string;
  title: string;
  description: string | null;
  start_date: string;
  end_date: string;
}

/**
 * 속도 정보
 */
export interface VelocityInfo {
  average_tasks_per_day: number;
  tasks_remaining: number;
  tasks_completed: number;
  tasks_total: number;
  required_velocity: number;
  // 시간 기반 메트릭
  estimated_total_minutes: number | null;
  actual_total_minutes: number | null;
  remaining_estimated_minutes: number | null;
  average_minutes_per_day: number | null;
  required_minutes_per_day: number | null;
  time_efficiency: number | null; // 실제/예상 * 100
}

/**
 * 번다운 차트 데이터 포인트
 */
export interface BurndownPoint {
  date: string;
  ideal_remaining: number;
  actual_remaining: number;
  // 시간 기반 번다운 (분 단위)
  ideal_remaining_minutes: number | null;
  actual_remaining_minutes: number | null;
}

/**
 * Feature 요약
 */
export interface FeatureSummary {
  total_features: number;
  completed_features: number;
  at_risk_features: number;
}

/**
 * 마일스톤 내 Task 정보 (예상 시간 설정용)
 * 담당자는 Task가 아닌 ChecklistItem들의 담당자 목록
 */
export interface MilestoneTask {
  task_id: string;
  task_title: string;
  feature_id: string;
  feature_title: string;
  feature_color: string;
  assignees: ManagementMemberInfo[]; // ChecklistItem 담당자들 (중복 제거)
  current_block: string;
  is_completed: boolean;
  estimated_minutes: number | null;
  actual_minutes: number | null;
  start_date: string | null;
  due_date: string | null;
}

/**
 * 마일스톤 헬스
 */
export interface MilestoneHealth {
  milestone: MilestoneInfo;
  progress_percentage: number;
  estimated_completion_date: string | null;
  status: MilestoneHealthStatus;
  days_remaining: number;
  days_overdue: number;
  velocity: VelocityInfo;
  burndown: BurndownPoint[];
  feature_summary: FeatureSummary;
  tasks: MilestoneTask[];
}

/**
 * 멤버 정보 (관리용)
 */
export interface ManagementMemberInfo {
  id: string;
  name: string;
  profile_image: string | null;
  role?: string;
}

/**
 * 진행 중 Task 상세
 */
export interface InProgressTask {
  task_id: string;
  task_title: string;
  feature_id: string;
  feature_title: string;
  feature_color: string;
  current_block: string;
  days_in_progress: number;
  start_date: string | null;
  due_date: string | null;
  checklist_total: number;
  checklist_completed: number;
  // 시간 기반 메트릭
  estimated_minutes: number | null;
  actual_minutes: number | null;
  time_efficiency: number | null;
}

/**
 * 막힌 체크리스트 항목
 */
export interface StuckChecklistItem {
  checklist_id: string;
  checklist_title: string;
  task_id: string;
  task_title: string;
  feature_title: string;
  days_stuck: number;
  created_at: string;
}

/**
 * 최근 완료 Task
 */
export interface RecentCompletedTask {
  task_id: string;
  task_title: string;
  feature_title: string;
  completed_at: string;
  days_to_complete: number;
}

/**
 * 멤버 생산성
 */
export interface MemberProductivity {
  member: ManagementMemberInfo;
  assigned_tasks: number;
  completed_tasks: number;
  in_progress_tasks: number;
  completion_rate: number;
  total_checklists: number;
  completed_checklists: number;
  checklist_completion_rate: number;
  status: MemberProductivityStatus;
  in_progress_task_details: InProgressTask[];
  stuck_checklists: StuckChecklistItem[];
  recent_completed_tasks: RecentCompletedTask[];
  // 시간 기반 메트릭
  total_estimated_minutes: number | null;
  total_actual_minutes: number | null;
  time_efficiency: number | null;
  average_minutes_per_day: number | null;
  // ChecklistItem 담당자 기준 새 필드
  assigned_task_details?: InProgressTask[];
  all_checklist_details?: MemberChecklistInfo[];
  in_progress_checklist_details?: MemberChecklistInfo[];
}

/**
 * 멤버 체크리스트 정보 (모든 체크리스트 / 진행 중 체크리스트 표시용)
 */
export interface MemberChecklistInfo {
  checklist_id: string;
  checklist_title: string;
  task_id: string;
  task_title: string;
  feature_id: string;
  feature_title: string;
  feature_color: string;
  is_completed: boolean;
  created_at: string | null;
  completed_at: string | null;
}

/**
 * 마감 초과 Feature
 */
export interface OverdueFeature {
  feature_id: string;
  feature_title: string;
  feature_color: string;
  due_date: string;
  days_overdue: number;
  assignee: ManagementMemberInfo | null;
  progress_percentage: number;
  tasks_remaining: number;
}

/**
 * 정체 Task
 */
export interface StagnantTask {
  task_id: string;
  task_title: string;
  feature_id: string;
  feature_title: string;
  feature_color: string;
  current_block: string;
  block_name: string;
  days_in_block: number;
  assignee: ManagementMemberInfo | null;
  due_date: string | null;
  is_overdue: boolean;
}

/**
 * 막힌 체크리스트
 */
export interface StuckChecklist {
  checklist_id: string;
  checklist_title: string;
  task_id: string;
  task_title: string;
  feature_id: string;
  feature_title: string;
  feature_color: string;
  days_stuck: number;
  assignee: ManagementMemberInfo | null;
  due_date: string | null;
}

/**
 * 멤버 병목
 */
export interface MemberBottleneck {
  member: ManagementMemberInfo;
  delayed_item_count: number;
  overdue_tasks: number;
  stuck_checklists: number;
}

/**
 * 블록 병목
 */
export interface BlockBottleneck {
  block_id: string;
  block_name: string;
  stuck_task_count: number;
  average_days_stuck: number;
}

/**
 * 병목 요약
 */
export interface BottleneckSummary {
  most_delayed_member: MemberBottleneck | null;
  most_problematic_block: BlockBottleneck | null;
  total_overdue_features: number;
  total_stagnant_tasks: number;
  total_stuck_checklists: number;
}

/**
 * 지연 항목
 */
export interface DelayedItems {
  overdue_features: OverdueFeature[];
  stagnant_tasks: StagnantTask[];
  stuck_checklists: StuckChecklist[];
  bottleneck_summary: BottleneckSummary;
}

/**
 * 관리 요약
 */
export interface ManagementSummary {
  total_milestones: number;
  on_track_milestones: number;
  at_risk_milestones: number;
  overdue_milestones: number;
  total_members: number;
  members_on_track: number;
  members_needing_attention: number;
  total_delayed_items: number;
  overall_health_score: number;
}

/**
 * 관리 설정
 */
export interface ManagementSettings {
  stagnant_task_days_threshold: number;
  stuck_checklist_days_threshold: number;
}

/**
 * 관리 통계 응답
 */
export interface ManagementStatistics {
  milestone_health: MilestoneHealth[];
  team_productivity: MemberProductivity[];
  delayed_items: DelayedItems;
  summary: ManagementSummary;
  settings: ManagementSettings;
}

// ========================================
// 문의사항 타입
// ========================================

export type InquiryStatus = 'PENDING' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';

export interface InquiryAttachment {
  id: string;
  original_file_name: string;
  url: string;
  thumbnail_url: string | null;
  content_type: string;
  file_size: number;
}

export type InquiryReplyType = 'ADMIN' | 'USER';

export interface InquiryReply {
  id: string;
  admin: {
    id: string;
    name: string;
    email: string;
    profile_image: string | null;
  } | null;
  user: {
    id: string;
    name: string;
    email: string;
    profile_image: string | null;
  } | null;
  reply_type: InquiryReplyType;
  content: string;
  created_at: string;
}

export interface InquirySummary {
  id: string;
  title: string;
  status: InquiryStatus;
  user: {
    id: string;
    name: string;
    email: string;
    profile_image: string | null;
  };
  reply_count: number;
  attachment_count: number;
  has_new_reply: boolean;
  created_at: string;
  updated_at: string;
}

export interface InquiryDetail {
  id: string;
  title: string;
  content: string;
  status: InquiryStatus;
  user: {
    id: string;
    name: string;
    email: string;
    profile_image: string | null;
  };
  attachments: InquiryAttachment[];
  replies: InquiryReply[];
  created_at: string;
  updated_at: string;
}

export interface InquiryListResponse {
  inquiries: InquirySummary[];
  total: number;
  page: number;
  size: number;
}

// ========================================
// WebSocket Events
// ========================================

export type BoardEventType =
  | 'FEATURE_CREATED'
  | 'FEATURE_UPDATED'
  | 'FEATURE_DELETED'
  | 'FEATURE_RESTORED'
  | 'FEATURES_REORDERED'
  | 'TASK_CREATED'
  | 'TASK_UPDATED'
  | 'TASK_DELETED'
  | 'TASK_MOVED'
  | 'TASK_RESTORED'
  | 'TASKS_REORDERED'
  | 'BLOCK_CREATED'
  | 'BLOCK_UPDATED'
  | 'BLOCK_DELETED'
  | 'BLOCKS_REORDERED'
  | 'BLOCK_VISIBILITY_CHANGED'
  | 'JOB_ROLE_UPDATED'
  | 'COMMENT_CREATED'
  | 'COMMENT_UPDATED'
  | 'COMMENT_DELETED'
  | 'COMMENT_REACTION_TOGGLED'
  | 'CHECKLIST_CREATED'
  | 'CHECKLIST_UPDATED'
  | 'CHECKLIST_DELETED'
  | 'CHECKLIST_RESTORED'
  | 'CHECKLIST_TOGGLED'
  | 'CHECKLIST_MOVED'
  | 'SPRINT_UPDATED'
  | 'SCHEDULE_CREATED'
  | 'SCHEDULE_UPDATED'
  | 'SCHEDULE_DELETED'
  | 'MEETING_CREATED'
  | 'MEETING_UPDATED'
  | 'MEETING_DELETED'
  | 'TRANSCRIPTION_PROGRESS'
  | 'BOARD_UPDATED'
  | 'MEMBER_JOINED'
  | 'MEMBER_LEFT'
  | 'MEMBER_UPDATED'
  | 'NOTIFICATION_CREATED'
  | 'MINDMAP_UPDATED'
  | 'ISSUE_REPORT_CHANGED'
  | 'INQUIRY_REPLIED'
  | 'NOTE_COMMENT_CREATED'
  | 'NOTE_COMMENT_UPDATED'
  | 'NOTE_COMMENT_DELETED'
  | 'NOTE_COMMENT_RESOLVED'
  | 'NOTE_COMMENT_REACTION_TOGGLED'
  | 'PRESENCE_JOINED'
  | 'PRESENCE_LEFT';

export interface BoardWebSocketEvent {
  type: BoardEventType;
  board_id: string;
  user_id: string;
  user_name: string;
  /** 이벤트를 유발한 탭의 X-Client-Id 에코 — 자기 탭 이벤트 스킵용 (스케줄러 등 서버 발신은 null) */
  client_id?: string | null;
  timestamp: string;
  data: unknown;
}

// ========================================
// Monitoring Types
// ========================================

export interface MonitoringJvmMetrics {
  heap_used: number;
  heap_max: number;
  heap_usage_percent: number;
  non_heap_used: number;
  live_threads: number;
  peak_threads: number;
  gc_pause_count: number;
  gc_pause_total_ms: number;
}

export interface MonitoringHikariMetrics {
  active_connections: number;
  idle_connections: number;
  pending_connections: number;
  total_connections: number;
  max_connections: number;
  usage_percent: number;
}

export interface MonitoringEndpointMetric {
  endpoint: string;
  http_method: string;
  request_count: number;
  avg_response_ms: number;
  max_response_ms: number;
  p95_response_ms: number;
  error_count: number;
}

export interface MonitoringErrorEndpoint {
  endpoint: string;
  http_method: string;
  error_count: number;
  request_count: number;
  error_rate: number;
  status_codes: Record<string, number>;
}

export interface MonitoringApiMetrics {
  total_requests: number;
  total_errors: number;
  error_rate: number;
  avg_response_ms: number;
  top_slowest_endpoints: MonitoringEndpointMetric[];
  top_error_endpoints: MonitoringErrorEndpoint[];
}

export interface MonitoringEc2Metrics {
  cpu_utilization: number;
  network_in: number;
  network_out: number;
}

export interface MonitoringRdsMetrics {
  cpu_utilization: number;
  database_connections: number;
  freeable_memory_mb: number;
  read_iops: number;
  write_iops: number;
}

export interface MonitoringCloudWatchMetrics {
  ec2: MonitoringEc2Metrics | null;
  rds: MonitoringRdsMetrics | null;
}

export interface MonitoringDashboard {
  jvm: MonitoringJvmMetrics;
  hikari: MonitoringHikariMetrics;
  api: MonitoringApiMetrics;
  cloud_watch: MonitoringCloudWatchMetrics | null;
  server_time: string;
}

export interface MonitoringApiMetricSnapshot {
  endpoint: string;
  http_method: string;
  snapshot_time: string;
  request_count: number;
  avg_response_ms: number;
  max_response_ms: number;
  p95_response_ms: number;
  p99_response_ms: number;
  error_count: number;
  error_rate: number;
}

export interface MonitoringAlertConfig {
  slack_webhook_url: string;
  enabled: boolean;
  thresholds: Record<string, number>;
  alert_email_recipients: string[];
}

export interface MonitoringAiUsageByBoard {
  board_id: string;
  board_name: string;
  input_tokens: number;
  output_tokens: number;
  estimated_cost_usd: number;
  call_count: number;
}

export interface MonitoringAiUsageByFeature {
  feature_type: string;
  input_tokens: number;
  output_tokens: number;
  estimated_cost_usd: number;
  call_count: number;
}

export interface MonitoringAiUsageDailyTrend {
  date: string;
  input_tokens: number;
  output_tokens: number;
  estimated_cost_usd: number;
  call_count: number;
}

export interface MonitoringAiUsageMetrics {
  total_calls: number;
  total_input_tokens: number;
  total_output_tokens: number;
  total_estimated_cost_usd: number;
  by_board: MonitoringAiUsageByBoard[];
  by_feature: MonitoringAiUsageByFeature[];
  daily_trend: MonitoringAiUsageDailyTrend[];
}

// OpenAI 계정 빌링
export interface OpenAIDailyCost {
  date: string;
  amount_usd: number;
}

export interface OpenAIModelUsage {
  model: string;
  input_tokens: number;
  output_tokens: number;
  requests: number;
}

export interface OpenAIBilling {
  connected: boolean;
  total_cost_usd: number | null;
  daily_costs: OpenAIDailyCost[];
  model_usage: OpenAIModelUsage[];
}

// ========================================
// AI Credits
// ========================================

export interface AiCredits {
  monthly_credits: number;
  monthly_used: number;
  purchased_credits: number;
  total_available: number;
  reset_date: string | null;
  warning_level: 'LOW' | 'CRITICAL' | 'EXHAUSTED' | null;
}

export interface AiCreditPurchaseRequest {
  credit_amount: number;
  amount: number;
}

export interface AiCreditPurchaseResult {
  purchase_id: string;
  credit_amount: number;
  total_amount: number;
  updated_credits: AiCredits;
}

export interface AiCreditPurchaseHistory {
  id: string;
  credit_amount: number;
  total_amount: number;
  status: string;
  created_at: string;
}

export interface AiCreditUsageHistory {
  id: string;
  user_id: string;
  user_name: string;
  feature_type: string;
  credits_used: number;
  created_at: string;
}

// ========================================
// 개인 일정 (Personal Event)
// ========================================

export interface PersonalEvent {
  id: string;
  title: string;
  description?: string | null;
  event_date: string;
  end_date?: string | null;
  start_time?: string | null;
  end_time?: string | null;
  color: string;
  all_day: boolean;
  recurrence_rule?: string | null;
  recurrence_group_id?: string | null;
  recurrence_end_date?: string | null;
  recurrence_days_of_week?: string | null;
  event_type: 'CALENDAR' | 'SCHEDULE';
  created_at: string;
  updated_at?: string;
}

// ─── Personal Task (v9.0 MySpace) ───

export type PersonalTaskStatus = 'TODO' | 'IN_PROGRESS' | 'DONE' | 'ARCHIVED';
export type PersonalTaskPriority = 'NONE' | 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

/** 백로그 항목이 무엇으로 승격됐는지 */
export type PersonalTaskPromotionType = 'TIMEBLOCK' | 'TASK' | 'CHECKLIST_ITEM';
export type HabitFrequency = 'DAILY' | 'WEEKDAY' | 'WEEKEND' | 'CUSTOM';
export type HabitImportance = 'HIGH' | 'MEDIUM';

export interface PersonalTask {
  id: string;
  title: string;
  description?: string | null;
  status: PersonalTaskStatus;
  priority: PersonalTaskPriority;
  due_date: string | null;
  category: string | null;
  color: string | null;
  position: number;
  completed_at: string | null;
  created_at: string;
  updated_at: string | null;
  /** 백로그: 어느 보드에서 적었나. null이면 마이스페이스 전역 항목 */
  board_id?: string | null;
  promoted_type?: PersonalTaskPromotionType | null;
  promoted_ref_id?: string | null;
  promoted_at?: string | null;
  /** 승격 결과를 카드에 보여줄 이름 (블록명 · 태스크 제목 · 시각) */
  promoted_label?: string | null;
}

export interface PersonalHabit {
  id: string;
  title: string;
  description?: string | null;
  icon: string | null;
  color: string;
  frequency_type: HabitFrequency;
  frequency_days: string | null;
  target_count: number;
  unit: string | null;
  importance: HabitImportance;
  current_streak: number;
  best_streak: number;
  position: number;
  is_active: boolean;
  created_at: string;
  updated_at: string | null;
}

export interface PersonalHabitLog {
  id: string;
  log_date: string;
  completed_count: number;
  is_completed: boolean;
  note: string | null;
}

export interface HabitTodayItem {
  habit_id: string;
  title: string;
  icon: string | null;
  color: string;
  target_count: number;
  completed_count: number;
  is_completed: boolean;
  unit: string | null;
  current_streak: number;
  importance: HabitImportance;
  frequency_type: HabitFrequency;
  frequency_days: string | null;
  weekly_target: number;
  weekly_completed: number;
}

export interface HabitWeeklyRow {
  habit_id: string;
  title: string;
  icon: string | null;
  color: string;
  days: HabitDayStatus[];
}

export interface HabitDayStatus {
  date: string;
  completed_count: number;
  target_count: number;
  is_completed: boolean;
}

export interface HabitWeeklyMatrix {
  habits: HabitWeeklyRow[];
  start_date: string;
  end_date: string;
}

export interface PersonalOverviewData {
  all_tasks: PersonalTask[];
  all_habits: PersonalHabit[];
  habits_today: HabitTodayItem[];
  weekly_matrix: HabitWeeklyMatrix;
  today_events: PersonalEvent[];
  due_today_tasks: PersonalTask[];
  in_progress_tasks: PersonalTask[];
  task_completion_rate: number;
  habit_completion_rate: number;
  active_task_count: number;
  completed_today_count: number;
}

export interface PersonalDashboardToday {
  due_today_tasks: PersonalTask[];
  in_progress_tasks: PersonalTask[];
  personal_events: PersonalEvent[];
  habits_today: HabitTodayItem[];
  task_completion_rate: number;
  habit_completion_rate: number;
  active_task_count: number;
  completed_today_count: number;
}

// ========================================
// Organization (조직)
// ========================================

export type OrgRole = 'OWNER' | 'ADMIN' | 'MEMBER';
export type ContractType = 'FULL_TIME' | 'CONTRACT' | 'INTERN' | 'PART_TIME';
export type WorkStatus = 'ACTIVE' | 'ON_LEAVE' | 'RESIGNED';
export type LeaveCategory = 'ANNUAL' | 'SICK' | 'REFRESH' | 'OTHER';
export type LeaveDurationType = 'FULL_DAY' | 'AM_HALF' | 'PM_HALF';
export type LeaveStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELED';

export interface OrganizationOwnerInfo {
  id: string;
  name: string;
  email?: string;
  profile_image?: string | null;
}

export interface OrganizationSimple {
  id: string;
  name: string;
  description?: string | null;
  logo_url?: string | null;
  owner: OrganizationOwnerInfo;
  member_count: number;
  board_count: number;
  my_role: OrgRole;
  created_at: string;
  current_plan?: string; // "FREE" | "TEAM"
  subscription_status?: string; // "TRIAL" | "ACTIVE" | "PAST_DUE" | "SUSPENDED" | "CANCELED"
  trial_ends_at?: string | null; // ISO8601
  can_create_org_board?: boolean;
  can_access_hr_features?: boolean;
  hr_system_enabled?: boolean;
  auto_board_access_enabled?: boolean;
}

export interface OrganizationDetail extends OrganizationSimple {
  updated_at?: string;
  my_member_id?: string;
}

export interface OrgDepartment {
  id: string;
  name: string;
  display_order: number;
  parent_department_id: string | null;
  leader_id: string | null;
  leader_name: string | null;
  leader_profile_image: string | null;
  description: string | null;
  created_at: string;
}

export interface OrgJobGroup {
  id: string;
  name: string;
  display_order: number;
  created_at: string;
}

export interface OrgPosition {
  id: string;
  name: string;
  display_order: number;
  created_at: string;
}

export interface OrgTitle {
  id: string;
  name: string;
  display_order: number;
  created_at: string;
}

export interface OrgGrade {
  id: string;
  name: string;
  display_order: number;
  created_at: string;
}

export interface OrgStructureSettings {
  departments_enabled: boolean;
  job_groups_enabled: boolean;
  positions_enabled: boolean;
  titles_enabled: boolean;
  grades_enabled: boolean;
}

export interface OrgStructureData {
  settings: OrgStructureSettings;
  departments: OrgDepartment[];
  job_groups: OrgJobGroup[];
  positions: OrgPosition[];
  titles: OrgTitle[];
  grades: OrgGrade[];
}

export interface OrgMemberUserInfo {
  id: string;
  name: string;
  email: string;
  profile_image?: string | null;
}

export interface OrgMemberDepartmentInfo {
  id: string;
  name: string;
}

export interface OrgMemberJobGroupInfo {
  id: string;
  name: string;
}

export interface OrgMemberPositionInfo {
  id: string;
  name: string;
}

export interface OrgMemberTitleInfo {
  id: string;
  name: string;
}

export interface OrgMemberGradeInfo {
  id: string;
  name: string;
}

export interface OrgMemberConcurrentDeptInfo {
  id: string;
  department: OrgMemberDepartmentInfo;
  position?: OrgMemberPositionInfo | null;
  display_order: number;
}

export interface OrgMemberSimple {
  id: string;
  user: OrgMemberUserInfo;
  role: OrgRole;
  department?: OrgMemberDepartmentInfo | null;
  job_group?: OrgMemberJobGroupInfo | null;
  position?: OrgMemberPositionInfo | null;
  title?: OrgMemberTitleInfo | null;
  grade?: OrgMemberGradeInfo | null;
  job_title?: string | null;
  contract_type: ContractType;
  work_status: WorkStatus;
  hire_date?: string | null;
  joined_at: string;
}

export interface OrgMemberDetail extends OrgMemberSimple {
  employee_id?: string | null;
  phone?: string | null;
  birth_date?: string | null;
  bio?: string | null;
  tenure_months: number;
  invited_by?: OrgMemberUserInfo | null;
  concurrent_depts?: OrgMemberConcurrentDeptInfo[] | null;
}

// Member Detail - Board Info
export interface OrgMemberBoard {
  id: string;
  name: string;
  description?: string | null;
  owner_name: string;
  member_count: number;
  created_at: string;
}

// Organization Member History
export interface OrgMemberHistoryItem {
  id: string;
  department_id: string | null;
  department_name: string | null;
  position_id: string | null;
  position_name: string | null;
  title_id: string | null;
  title_name: string | null;
  grade_id: string | null;
  grade_name: string | null;
  job_group_id: string | null;
  job_group_name: string | null;
  job_title: string | null;
  effective_start_date: string;
  effective_end_date: string | null;
  duration_months: number | null;
  description: string | null;
  source: 'AUTO' | 'MANUAL';
  created_by_id: string | null;
  created_at: string;
}

export interface OrgMemberHistoryCreateRequest {
  effective_start_date?: string;
  department_id?: string | null;
  position_id?: string | null;
  title_id?: string | null;
  grade_id?: string | null;
  job_group_id?: string | null;
  job_title?: string | null;
  description?: string | null;
}

export interface OrgMemberPageResponse {
  content: OrgMemberSimple[];
  total_elements: number;
  total_pages: number;
  page: number;
  size: number;
}

export interface OrgMemberInviteResult {
  type: 'direct_add' | 'email_sent';
  member?: OrgMemberSimple;
  email?: string;
  role?: OrgRole;
}

export interface OrgMemberRemoveResult {
  removed_member: {
    id: string;
    name: string;
  };
  cascade_removed_from_boards: Array<{
    board_id: string;
    board_name: string;
  }>;
}

export interface OrgInviteLink {
  id: string;
  code: string;
  role: OrgRole;
  max_uses?: number | null;
  used_count: number;
  expires_at?: string | null;
  is_active: boolean;
  invite_url?: string;
  created_at: string;
}

export interface OrgInvitePublicInfo {
  organization_name: string;
  logo_url?: string | null;
  member_count: number;
  role: OrgRole;
}

// ========================================
// Organization Announcement & Activity
// ========================================

export interface OrgAnnouncement {
  id: string;
  author_name: string;
  author_profile_image: string | null;
  title: string;
  content: string | null;
  is_pinned: boolean;
  comment_count: number;
  attachments?: OrgAnnouncementAttachment[];
  created_at: string;
  updated_at: string;
}

export interface OrgAnnouncementAttachment {
  id: string;
  file_name: string;
  url: string;
  thumbnail_url: string | null;
  content_type: string;
  file_size: number;
  created_at: string;
}

export interface OrgAnnouncementListResponse {
  announcements: OrgAnnouncement[];
  has_more: boolean;
  next_cursor: string | null;
}

export interface OrgAnnouncementComment {
  id: string;
  announcement_id: string;
  author_name: string;
  author_profile_image: string | null;
  content: string;
  created_at: string;
  updated_at: string;
}

export interface OrgAnnouncementCommentListResponse {
  comments: OrgAnnouncementComment[];
  total_count: number;
}

export type OrgActivityType =
  | 'MEMBER_JOINED'
  | 'MEMBER_LEFT'
  | 'MEMBER_ROLE_CHANGED'
  | 'BOARD_ADDED'
  | 'BOARD_REMOVED'
  | 'BOARD_CREATED'
  | 'LEAVE_APPROVED'
  | 'LEAVE_REJECTED'
  | 'ANNOUNCEMENT_POSTED'
  | 'ANNIVERSARY_CELEBRATED';

export interface OrgActivity {
  id: string;
  actor_name: string;
  activity_type: OrgActivityType;
  target_name: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

export interface OrgActivityListResponse {
  activities: OrgActivity[];
  has_more: boolean;
  next_cursor: string | null;
}

export interface OrgBoardSimple {
  id: string;
  name: string;
  description?: string | null;
  owner: { id: string; name: string };
  member_count: number;
  tier?: string;
  created_at: string;
  total_minutes: number;
  monthly_minutes: number;
  members: Array<{
    id: string;
    name: string;
    profile_image: string | null;
  }>;
  weekly_times: Array<{
    week_start: string;
    minutes: number;
  }>;
}

export interface OrgBoardEligibilityCheck {
  board_id: string;
  board_name: string;
  is_eligible: boolean;
  total_members: number;
  non_org_members: Array<{
    user_id: string;
    name: string;
    email: string;
  }>;
}

// ========================================
// Leave (휴가)
// ========================================

export interface LeavePolicy {
  id: string;
  name: string;
  leave_category: LeaveCategory;
  default_days: number;
  is_paid: boolean;
  requires_approval: boolean;
  description?: string | null;
  display_order?: number;
  is_active: boolean;
  created_at: string;
}

export interface LeaveBalance {
  id: string;
  policy_id: string;
  policy_name: string;
  leave_category: LeaveCategory;
  year: number;
  total_days: number;
  used_days: number;
  remaining: number;
  is_active: boolean;
}

export interface LeaveRequestRequester {
  member_id: string;
  name: string;
  email: string;
  department_name?: string | null;
}

export interface LeaveRequestReviewer {
  member_id: string;
  name: string;
}

export interface LeaveRequestPolicyInfo {
  id: string;
  name: string;
  leave_category: LeaveCategory;
}

export interface LeaveRequestResponse {
  id: string;
  requester: LeaveRequestRequester;
  policy: LeaveRequestPolicyInfo;
  start_date: string;
  end_date: string;
  duration_type: LeaveDurationType;
  total_days: number;
  reason?: string | null;
  status: LeaveStatus;
  reviewer?: LeaveRequestReviewer | null;
  reviewed_at?: string | null;
  review_comment?: string | null;
  created_at: string;
}

export interface LeaveRequestPageResponse {
  content: LeaveRequestResponse[];
  total_elements: number;
  total_pages: number;
  page: number;
  size: number;
}

// ─── Leave Balance Adjustments ───

export type LeaveAdjustmentType = 'GRANT' | 'REVOKE' | 'MANUAL_ADJUST' | 'ANNUAL_INIT';

export interface LeaveBalanceAdjustmentResponse {
  id: string;
  member_name: string | null;
  member_email: string | null;
  policy_name: string;
  leave_category: LeaveCategory;
  adjustment_type: LeaveAdjustmentType;
  days: number;
  previous_total: number;
  new_total: number;
  reason: string;
  granted_by_name: string | null;
  created_at: string;
}

export interface LeaveAdjustmentPageResponse {
  content: LeaveBalanceAdjustmentResponse[];
  total_elements: number;
  total_pages: number;
  page: number;
  size: number;
}

// ─── Organization Onboarding ───

export interface OnboardingTemplateSummary {
  id: string;
  name: string;
  description: string | null;
  auto_assign: boolean;
  target_department: { id: string; name: string } | null;
  target_job_group: { id: string; name: string } | null;
  is_active: boolean;
  item_count: number;
  display_order: number;
}

export interface OnboardingTemplateDetail extends OnboardingTemplateSummary {
  items: OnboardingTemplateItemDetail[];
}

export interface OnboardingTemplateItemDetail {
  id: string;
  title: string;
  description: string | null;
  due_day_offset: number | null;
  assignee_role: string | null;
  display_order: number;
}

export interface OnboardingInstanceSummary {
  id: string;
  member_id: string;
  member_name: string;
  member_profile_image_url: string | null;
  template_name: string;
  total_items: number;
  completed_items: number;
  progress_percent: number;
  status: string;
  started_at: string;
  next_item: { title: string; due_date: string | null } | null;
}

export interface OnboardingInstanceItemDetail {
  id: string;
  title: string;
  description: string | null;
  due_date: string | null;
  assignee_id: string | null;
  assignee_name: string | null;
  is_completed: boolean;
  completed_at: string | null;
  completed_by_name: string | null;
  display_order: number;
}

export interface OnboardingToggleResult {
  is_completed: boolean;
  completed_at: string | null;
  instance_progress: {
    completed_items: number;
    total_items: number;
    progress_percent: number;
    status: string;
  };
}

// ─── Organization Chart ───

export interface OrgChartMemberNode {
  id: string;
  user_name: string;
  profile_image_url: string | null;
  job_title: string | null;
  contract_type: string | null;
  work_status: string | null;
  manager_id: string | null;
  job_group_id: string | null;
  job_group_name: string | null;
  reports: OrgChartMemberNode[];
}

export interface OrgChartLeaderInfo {
  member_id: string;
  user_name: string;
  profile_image_url: string | null;
  job_title: string | null;
}

export interface OrgChartDepartmentNode {
  id: string;
  name: string;
  description: string | null;
  display_order: number;
  parent_department_id: string | null;
  member_count: number;
  total_member_count: number;
  child_dept_count: number;
  leader: OrgChartLeaderInfo | null;
  children: OrgChartDepartmentNode[];
  members: OrgChartMemberNode[];
}

export interface OrgChartData {
  organization_name: string;
  total_members: number;
  departments: OrgChartDepartmentNode[];
  unassigned: OrgChartMemberNode[];
}

// ─── Organization Insights ───

export interface OrgInsightsSummary {
  period: { start_date: string; end_date: string };
  total_work_minutes: number;
  previous_total_work_minutes: number;
  change_percentage: number;
  active_members: number;
  total_members: number;
  completed_tasks: number;
  active_boards: number;
  total_boards: number;
}

export interface OrgMemberContribution {
  member: {
    id: string;
    user_id: string;
    name: string;
    profile_image: string | null;
    department: string | null;
    job_group: string | null;
    job_title: string | null;
  };
  total_work_minutes: number;
  previous_work_minutes: number;
  change_percentage: number;
  completed_tasks: number;
  activity_count: number;
  primary_board: { id: string; name: string } | null;
  board_breakdown: {
    board_id: string;
    board_name: string;
    work_minutes: number;
    percentage: number;
  }[];
}

export interface OrgMemberContributionDetail {
  member: {
    id: string;
    name: string;
    profile_image: string | null;
    department: string | null;
    job_group: string | null;
    job_title: string | null;
  };
  total_work_minutes: number;
  completed_tasks: number;
  activity_count: number;
  board_details: {
    board_id: string;
    board_name: string;
    work_minutes: number;
    completed_tasks: number;
    top_features: { id: string; title: string; work_minutes: number }[];
  }[];
  weekly_trend: {
    week_start: string;
    work_minutes: number;
    completed_tasks: number;
  }[];
}

export interface OrgBoardResource {
  board: { id: string; name: string; owner_name: string };
  total_work_minutes: number;
  org_share_percentage: number;
  contributor_count: number;
  completed_tasks: number;
  feature_progress: number;
  top_contributors: {
    member_id: string;
    name: string;
    profile_image: string | null;
    work_minutes: number;
    percentage: number;
  }[];
  weekly_trend: { week_start: string; work_minutes: number }[];
}

export interface OrgBoardResourceResponse {
  boards: OrgBoardResource[];
  resource_distribution: {
    total_work_minutes: number;
    weekly_trend: {
      week_start: string;
      boards: { board_id: string; board_name: string; work_minutes: number }[];
    }[];
  };
}

// ─── Organization Anniversary & Celebrations ───

export type AnniversaryType = 'BIRTHDAY' | 'HIRE_ANNIVERSARY';
export type NotifyTiming = 'SAME_DAY' | 'DAY_BEFORE' | 'THREE_DAYS_BEFORE';
export type AnniversaryDashboardRange = 'THIS_WEEK' | 'THIS_MONTH';

export interface AnniversaryItem {
  member_id: string;
  member_name: string;
  profile_image_url: string | null;
  department_name: string | null;
  type: AnniversaryType;
  date: string;
  years: number | null;
  message_count: number;
}

export interface UpcomingAnniversaries {
  today: AnniversaryItem[];
  this_week: AnniversaryItem[];
  this_month: AnniversaryItem[];
}

export interface CelebrationMessage {
  id: string;
  author_name: string;
  author_profile_image_url: string | null;
  message: string;
  created_at: string;
}

export interface AnniversarySettings {
  id: string;
  birthday_enabled: boolean;
  hire_anniversary_enabled: boolean;
  notify_timing: NotifyTiming;
  dashboard_range: AnniversaryDashboardRange;
}

// ─── Organization 1:1 Meeting Notes ───

export type OneOnOneRecurrenceType = 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY' | 'NONE';

export interface OneOnOneMemberInfo {
  id: string;
  user_id: string;
  name: string;
  profile_image_url: string | null;
  job_title: string | null;
  department_name: string | null;
}

export interface OneOnOneSummary {
  id: string;
  member_a: OneOnOneMemberInfo;
  member_b: OneOnOneMemberInfo;
  recurrence_type: OneOnOneRecurrenceType | null;
  recurrence_day: number | null;
  next_meeting_date: string | null;
  active: boolean;
  meeting_count: number;
  created_at: string;
}

export interface OneOnOneActionItemDetail {
  id: string;
  title: string;
  assignee_id: string | null;
  assignee_name: string | null;
  completed: boolean;
  completed_at: string | null;
  display_order: number;
}

export interface OneOnOneMeetingDetail {
  id: string;
  meeting_date: string;
  agenda: string | null;
  notes: string | null;
  action_items: OneOnOneActionItemDetail[];
  created_by_name: string;
  created_at: string;
}

export interface OneOnOneMeetingListResponse {
  meetings: OneOnOneMeetingDetail[];
  next_cursor: string | null;
  has_more: boolean;
}

export interface OneOnOneOpenActionItem {
  id: string;
  title: string;
  assignee_name: string | null;
  meeting_date: string;
  created_at: string;
}

// ─── Organization Attendance & Time Tracking ───

export type AttendanceStatus =
  'PRESENT' | 'ABSENT' | 'ON_LEAVE' | 'HALF_DAY' | 'WEEKEND' | 'HOLIDAY';

export interface AttendanceRecordDetail {
  id: string;
  record_date: string;
  clock_in: string | null;
  clock_out: string | null;
  work_minutes: number | null;
  status: AttendanceStatus;
  is_late: boolean;
  is_auto_clocked_out: boolean;
  note: string | null;
  leave_info: {
    policy_name: string;
    duration_type: string;
  } | null;
}

export interface AttendanceMonthlySummary {
  total_work_days: number;
  present_days: number;
  leave_days: number;
  absent_days: number;
  late_count: number;
  total_work_minutes: number;
  avg_work_minutes_per_day: number;
  overtime_minutes: number;
}

export interface AttendanceMyRecordsResponse {
  summary: AttendanceMonthlySummary;
  records: AttendanceRecordDetail[];
}

export interface AttendanceMyTodayRecord {
  clock_in: string | null;
  clock_out: string | null;
  status: AttendanceStatus;
  elapsed_minutes: number | null;
  work_minutes: number | null;
}

export interface AttendanceTodayStatus {
  present_count: number;
  absent_count: number;
  on_leave_count: number;
  full_day_leave_count: number;
  am_half_leave_count: number;
  pm_half_leave_count: number;
  total_active_members: number;
  my_record: AttendanceMyTodayRecord | null;
}

export interface AttendanceTeamMemberSummary {
  member_id: string;
  member_name: string;
  department_name: string | null;
  total_work_minutes: number;
  avg_work_minutes_per_day: number;
  late_count: number;
  overtime_minutes: number;
  present_days: number;
  leave_days: number;
  absent_days: number;
}

export interface AttendanceTeamSummaryResponse {
  members: AttendanceTeamMemberSummary[];
}

export interface AttendancePolicyResponse {
  id: string;
  standard_hours: number;
  core_time_start: string | null;
  core_time_end: string | null;
  late_threshold: string | null;
  auto_clock_out: boolean;
  auto_clock_out_time: string;
  weekend_days: string;
}

export interface AttendanceHolidayResponse {
  id: string;
  holiday_date: string;
  name: string;
  is_recurring: boolean;
}

// ─── Today Members (attendance modal) ───

export interface AttendancePresentMember {
  member_id: string;
  name: string;
  profile_image: string | null;
  department_name: string | null;
  clock_in: string | null;
  clock_out: string | null;
  elapsed_minutes: number | null;
  late: boolean;
}

export interface AttendanceAbsentMember {
  member_id: string;
  name: string;
  profile_image: string | null;
  department_name: string | null;
}

export interface AttendanceLeaveMember {
  member_id: string;
  name: string;
  profile_image: string | null;
  department_name: string | null;
  duration_type: 'FULL_DAY' | 'AM_HALF' | 'PM_HALF';
}

export interface AttendanceTodayMembers {
  present_members: AttendancePresentMember[];
  absent_members: AttendanceAbsentMember[];
  leave_members: AttendanceLeaveMember[];
}

// ========================================
// Cross-Domain Integration (v10.0)
// ========================================

// Feature #2: 통합 투데이 뷰
export interface BoardTaskItem {
  type: 'CHECKLIST' | 'DAILY_CHECKLIST' | 'MEETING';
  checklist_item_id?: string;
  daily_checklist_id?: string;
  meeting_id?: string;
  title: string;
  task_title?: string;
  feature_title?: string;
  feature_color?: string;
  due_date?: string | null;
  is_completed?: boolean;
  start_time?: string;
  end_time?: string;
}

export interface BoardTaskGroup {
  board_id: string;
  board_name: string;
  board_emoji?: string;
  items: BoardTaskItem[];
  pending_count: number;
  completed_today_count: number;
}

export interface BoardTasksData {
  boards: BoardTaskGroup[];
  total_pending: number;
  total_completed_today: number;
}

// Feature #3: 크로스 캘린더
export interface UnifiedCalendarEvent {
  source: 'MEETING' | 'SCHEDULE_BLOCK' | 'ANNIVERSARY' | 'LEAVE';
  board_id?: string;
  board_name?: string;
  org_id?: string;
  org_name?: string;
  meeting_id?: string;
  schedule_block_id?: string;
  title: string;
  task_title?: string;
  event_date: string;
  end_date?: string;
  start_time?: string;
  end_time?: string;
  color: string;
  anniversary_type?: string;
  leave_type?: string;
}

export interface UnifiedCalendarData {
  personal_events: PersonalEvent[];
  board_events: UnifiedCalendarEvent[];
  org_events: UnifiedCalendarEvent[];
}

// Feature #7: 오늘의 축하
export interface CelebrationItem {
  org_id: string;
  org_name: string;
  member_user_id: string;
  member_name: string;
  member_profile_image?: string | null;
  type: 'BIRTHDAY' | 'HIRE_ANNIVERSARY';
  message_template: string;
  can_send_message: boolean;
  already_sent: boolean;
}

export interface CelebrationsData {
  celebrations: CelebrationItem[];
}

// ===== OKR Types =====

export interface OkrCycle {
  id: string;
  organization_id: string;
  name: string;
  cycle_type: string; // QUARTERLY | HALF_YEARLY | YEARLY | CUSTOM
  start_date: string;
  end_date: string;
  status: string; // PLANNING | ACTIVE | REVIEW | CLOSED
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface OkrObjective {
  id: string;
  cycle_id: string;
  organization_id: string;
  title: string;
  description: string | null;
  level: string; // COMPANY | DEPARTMENT | INDIVIDUAL
  department_id: string | null;
  department_name: string | null;
  owner: OkrMemberInfo | null;
  parent_objective_id: string | null;
  progress: number;
  confidence: string; // ON_TRACK | AT_RISK | OFF_TRACK
  sort_order: number;
  key_results: OkrKeyResult[];
  children: OkrObjective[];
  created_at: string;
  updated_at: string;
}

export interface OkrKeyResult {
  id: string;
  objective_id: string;
  title: string;
  description: string | null;
  metric_type: string; // PERCENTAGE | NUMBER | CURRENCY | BOOLEAN | MILESTONE
  start_value: number;
  target_value: number;
  current_value: number;
  unit: string | null;
  owner: OkrMemberInfo | null;
  weight: number;
  linked_board_id: string | null;
  sort_order: number;
  last_checkin_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface OkrCheckIn {
  id: string;
  key_result_id: string;
  previous_value: number;
  new_value: number;
  confidence: string;
  note: string | null;
  author: OkrMemberInfo;
  created_at: string;
}

export interface OkrMemberInfo {
  id: string;
  user_name: string;
  profile_image_url: string | null;
}

export interface OkrTreeData {
  cycle: OkrCycle;
  overall_progress: number;
  total_objectives: number;
  total_key_results: number;
  objectives: OkrObjective[];
}

// ===== Org Subscription Types =====

export type OrgPlan = 'FREE' | 'TEAM';

export interface OrgSubscription {
  id: string;
  organization_id: string;
  plan: OrgPlan;
  status: string;
  billing_cycle: string | null;
  seat_count: number;
  active_member_count: number;
  price_per_seat: number;
  total_price: number;
  currency: string;
  current_period_start: string | null;
  current_period_end: string | null;
  next_payment_at: string | null;
  trial_ends_at: string | null;
  board_limit: number;
  board_count: number;
  member_limit: number;
  can_access_premium_board_features: boolean;
  can_access_hr_features: boolean;
  can_read_hr_data: boolean;
  can_create_org_board: boolean;
  trial_used: boolean;
  cancel_requested_at?: string | null;
  // AI Credit Pool
  monthly_ai_credits?: number;
  monthly_credits_used?: number;
  total_available_credits?: number;
  credits_reset_date?: string | null;
  credit_warning_level?: 'LOW' | 'CRITICAL' | 'EXHAUSTED' | null;
}

export interface MigrationPreview {
  current_total_monthly: number;
  new_monthly: number;
  credit_from_existing: number;
  first_payment: number;
  unique_members: number;
}

// ===== Photo Gallery (v14.0) =====

export type PhotoShareLinkType = 'VIEW' | 'UPLOAD';
export type PhotoShareLinkStatus = 'ACTIVE' | 'EXPIRED' | 'REVOKED';

export interface PhotoShareLink {
  id: string;
  link_type: PhotoShareLinkType;
  token: string;
  /** 갤러리 전체 링크는 필드가 생략됨 (Jackson non_null) */
  tab_id?: string | null;
  tab_name: string | null;
  title: string | null;
  /** 링크 미리보기(OG) 카드 이미지. 미지정 시 필드 생략됨 (Jackson non_null) */
  og_image_url?: string | null;
  expires_at: string | null;
  revoked_at: string | null;
  last_accessed_at: string | null;
  access_count: number;
  created_by: {
    id: string;
    name: string;
    email: string;
    profile_image_url: string | null;
  } | null;
  created_at: string;
  status: PhotoShareLinkStatus;
}

export interface PhotoShareLinkCreatePayload {
  tab_id?: string | null;
  link_type: PhotoShareLinkType;
  expires_in_days?: number | null;
  title?: string | null;
}

export interface OrgPhotoTab {
  id: string;
  name: string;
  description: string | null;
  photo_count: number;
  cover_photo_url: string | null;
  sort_order: number;
  is_shared: boolean;
  share_token: string | null;
  is_upload_enabled: boolean;
  upload_token: string | null;
  upload_token_expires_at: string | null;
  created_by: {
    id: string;
    name: string;
    email: string;
    profile_image_url: string | null;
  };
  created_at: string;
}

export interface OrgPhoto {
  id: string;
  tab_id: string;
  s3_key: string;
  thumbnail_key: string | null;
  url: string;
  thumbnail_url: string | null;
  original_filename: string;
  file_size: number;
  content_type: string;
  width: number | null;
  height: number | null;
  caption: string | null;
  uploaded_by: {
    id: string;
    name: string;
    email: string;
    profile_image_url: string | null;
  };
  created_at: string;
}

export interface OrgPhotoPage {
  photos: OrgPhoto[];
  next_cursor: string | null;
  has_next: boolean;
  total_count: number;
}

export interface SharedGalleryInfo {
  gallery_title: string | null;
  organization_name: string;
  organization_logo_url: string | null;
  albums: SharedAlbumSummary[];
  total_photo_count: number;
}

export interface SharedAlbumSummary {
  id: string;
  name: string;
  description: string | null;
  photo_count: number;
  cover_photo_url: string | null;
}

export interface UploadAlbumInfo {
  album_name: string;
  album_description: string | null;
  organization_name: string;
  organization_logo_url: string | null;
  expires_at: string;
}

export interface GalleryUploadInfo {
  organization_name: string;
  organization_logo_url: string | null;
  albums: SharedAlbumSummary[];
  expires_at: string;
}

/** @deprecated kept for per-album share backward compat */
export interface SharedAlbumInfo {
  album_name: string;
  album_description: string | null;
  photo_count: number;
  cover_photo_url: string | null;
  organization_name: string;
  organization_logo_url: string | null;
}

export interface SharedPhotoItem {
  id: string;
  url: string;
  thumbnail_url: string | null;
  original_filename: string;
  file_size: number;
  content_type: string;
  width: number | null;
  height: number | null;
  caption: string | null;
  created_at: string;
}

export interface SharedPhotoPage {
  photos: SharedPhotoItem[];
  next_cursor: string | null;
  has_next: boolean;
  total_count: number;
}

// ========================================
// Trash (휴지통)
// ========================================

export interface TrashFeatureItem {
  id: string;
  title: string;
  description: string | null;
  total_tasks: number;
  completed_tasks: number;
  deleted_at: string;
  deleted_by: string | null;
}

export interface TrashTaskItem {
  id: string;
  title: string;
  feature_id: string | null;
  feature_title: string | null;
  deleted_at: string;
  deleted_by: string | null;
  part_of_deleted_feature: boolean;
}

export interface TrashChecklistItemEntry {
  id: string;
  title: string;
  task_id: string | null;
  task_title: string | null;
  deleted_at: string;
  deleted_by: string | null;
  part_of_deleted_parent: boolean;
}

export interface TrashListResponse {
  features: TrashFeatureItem[];
  tasks: TrashTaskItem[];
  checklist_items: TrashChecklistItemEntry[];
  retention_days: number;
}

// ========================================
// Image Vote (자료실 플로우 보드 Top3 투표)
// ========================================

export interface ImageVoteCandidateInput {
  node_id?: string;
  image_url: string;
  label?: string | null;
}

export interface ImageVoteCreated {
  id: string;
  /** 투표용 토큰 (/vote/:token) */
  token: string;
  /** 결과 조회·종료용 관리 토큰 (/vote-results/:adminToken) */
  admin_token: string;
}

/** 노트별 투표 목록 항목 (보드 MEMBER 이상 전용 — 관리 토큰 포함) */
export interface ImageVoteSummary {
  id: string;
  title: string;
  token: string;
  admin_token: string;
  closed: boolean;
  created_at: string;
  closed_at?: string | null;
  created_by_name?: string | null;
  total_ballots: number;
  candidate_count: number;
  preview_image_urls: string[];
}

export interface PublicImageVoteCandidate {
  id: string;
  image_url: string;
  label: string | null;
}

export interface PublicImageVoteResult {
  candidate_id: string;
  points: number;
  first_count: number;
  second_count: number;
  third_count: number;
}

export interface PublicImageVoteMyBallot {
  voter_name: string;
  first_candidate_id: string;
  second_candidate_id: string;
  third_candidate_id: string;
}

export interface PublicImageVote {
  title: string;
  closed: boolean;
  created_at: string;
  candidates: PublicImageVoteCandidate[];
  total_ballots: number;
  results: PublicImageVoteResult[];
  my_ballot: PublicImageVoteMyBallot | null;
}

export interface ImageVoteBallotDetail {
  voter_name: string;
  first_candidate_id: string;
  second_candidate_id: string;
  third_candidate_id: string;
  voted_at: string | null;
}

/** 관리 토큰으로 조회하는 결과 뷰 */
export interface AdminImageVote {
  title: string;
  closed: boolean;
  created_at: string;
  closed_at: string | null;
  /** 투표용 공개 토큰 (투표 링크 재복사용) */
  token: string;
  candidates: PublicImageVoteCandidate[];
  total_ballots: number;
  results: PublicImageVoteResult[];
  ballots: ImageVoteBallotDetail[];
}

// ========================================
// Issue Report (보드 제보함)
// ========================================

export type IssueReportKind = 'BUG' | 'IMPROVEMENT' | 'QUESTION';
export type IssueReportSeverity = 'HIGH' | 'NORMAL' | 'LOW';
/** SNOOZED 는 기한이 지나면 서버가 NEW 로 내려준다 */
export type IssueReportStatus = 'NEW' | 'ACCEPTED' | 'MERGED' | 'SNOOZED' | 'DECLINED';
export type IssueReportSource = 'WEB' | 'SLACK_SHORTCUT';

export interface IssueReportAttachment {
  url: string;
  thumbnail_url?: string;
  content_type?: string;
}

/** Jackson non_null — 값이 없는 필드는 키째 빠진다(undefined). `=== null` 비교 금지. */
export interface IssueReport {
  id: string;
  report_number: number;
  title: string;
  body?: string;
  kind: IssueReportKind;
  severity: IssueReportSeverity;
  status: IssueReportStatus;
  source: IssueReportSource;
  reporter_id?: string;
  reporter_name?: string;
  slack_permalink?: string;
  attachments?: IssueReportAttachment[];
  task_id?: string;
  task_key?: string;
  task_title?: string;
  /** 받아들인 제보가 들어간 '{마일스톤}_이슈' 태스크의 체크리스트 항목 */
  checklist_item_id?: string;
  triaged_by_name?: string;
  triaged_at?: string;
  snooze_until?: string;
  decline_reason?: string;
  created_at: string;
}

export interface IssueReportList {
  reports: IssueReport[];
  open_count: number;
}

export interface IssueReportDuplicateTask {
  task_id: string;
  task_key?: string;
  title: string;
}

/** AI 추천 — 근거가 없으면 필드가 빠진다 */
export interface IssueReportSuggestion {
  feature_id?: string;
  feature_title?: string;
  assignee_id?: string;
  assignee_name?: string;
  duplicates: IssueReportDuplicateTask[];
  reason?: string;
}

export interface IssueReportAcceptResult {
  report: IssueReport;
  task_id: string;
  task_key?: string;
  /** '{마일스톤명}_이슈' */
  task_title: string;
  checklist_item_id: string;
  sprint_name?: string;
}
