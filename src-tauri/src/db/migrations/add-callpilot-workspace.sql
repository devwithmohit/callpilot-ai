-- Global My Company Playbook (single-row 'default')
CREATE TABLE IF NOT EXISTS my_playbook (
    id TEXT PRIMARY KEY,
    professional_intro TEXT NOT NULL DEFAULT '',
    technical_background TEXT NOT NULL DEFAULT '',
    services_offered TEXT NOT NULL DEFAULT '',
    target_industries TEXT NOT NULL DEFAULT '',
    ideal_client_profile TEXT NOT NULL DEFAULT '',
    value_proposition TEXT NOT NULL DEFAULT '',
    pricing_conditions TEXT NOT NULL DEFAULT '',
    scope_limitations TEXT NOT NULL DEFAULT '',
    delivery_capabilities TEXT NOT NULL DEFAULT '',
    delivery_timelines TEXT NOT NULL DEFAULT '',
    portfolio_projects TEXT NOT NULL DEFAULT '',
    verified_case_studies TEXT NOT NULL DEFAULT '',
    faqs TEXT NOT NULL DEFAULT '',
    common_objections TEXT NOT NULL DEFAULT '',
    trial_options TEXT NOT NULL DEFAULT '',
    never_promise_claims TEXT NOT NULL DEFAULT '',
    updated_at INTEGER NOT NULL
);

-- Expand client_memories with full 16-field per-client execution profile
ALTER TABLE client_memories ADD COLUMN website TEXT NOT NULL DEFAULT '';
ALTER TABLE client_memories ADD COLUMN industry TEXT NOT NULL DEFAULT '';
ALTER TABLE client_memories ADD COLUMN client_role TEXT NOT NULL DEFAULT '';
ALTER TABLE client_memories ADD COLUMN initial_context TEXT NOT NULL DEFAULT '';
ALTER TABLE client_memories ADD COLUMN client_requirements TEXT NOT NULL DEFAULT '';
ALTER TABLE client_memories ADD COLUMN budget_info TEXT NOT NULL DEFAULT '';
ALTER TABLE client_memories ADD COLUMN decision_authority TEXT NOT NULL DEFAULT '';
ALTER TABLE client_memories ADD COLUMN previous_objections TEXT NOT NULL DEFAULT '';
ALTER TABLE client_memories ADD COLUMN client_interests TEXT NOT NULL DEFAULT '';
ALTER TABLE client_memories ADD COLUMN my_previous_commitments TEXT NOT NULL DEFAULT '';
ALTER TABLE client_memories ADD COLUMN last_conversation_summary TEXT NOT NULL DEFAULT '';

-- Structured Post-Call Intelligence & Communication Coaching reports
CREATE TABLE IF NOT EXISTS post_call_reports (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    client_id TEXT NOT NULL DEFAULT '',
    call_mode TEXT NOT NULL DEFAULT 'universal',
    executive_summary TEXT NOT NULL DEFAULT '',
    requirements TEXT NOT NULL DEFAULT '',
    pain_points TEXT NOT NULL DEFAULT '',
    budget_timeline TEXT NOT NULL DEFAULT '',
    objections TEXT NOT NULL DEFAULT '',
    unanswered_questions TEXT NOT NULL DEFAULT '',
    decisions_made TEXT NOT NULL DEFAULT '',
    commitments TEXT NOT NULL DEFAULT '',
    next_steps TEXT NOT NULL DEFAULT '',
    follow_up_email TEXT NOT NULL DEFAULT '',
    next_meeting_prep TEXT NOT NULL DEFAULT '',
    coaching_json TEXT NOT NULL DEFAULT '{}',
    raw_markdown TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_post_call_reports_conversation ON post_call_reports(conversation_id);
CREATE INDEX IF NOT EXISTS idx_post_call_reports_client ON post_call_reports(client_id, created_at DESC);
