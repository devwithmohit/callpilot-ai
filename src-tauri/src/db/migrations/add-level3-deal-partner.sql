-- Migration 6: Level 3 Intelligent Deal Partner (18-field Playbook, Living Client Profile, Layer 3 Omnichannel Interactions, Opportunities, Commitments, Research, Drafts)

-- 1. Expand my_playbook to full 18 verified fields
ALTER TABLE my_playbook ADD COLUMN verified_skills TEXT NOT NULL DEFAULT '';
ALTER TABLE my_playbook ADD COLUMN previous_experience TEXT NOT NULL DEFAULT '';

-- 2. Expand client_memories to full Layer 2 Living Client Profile
ALTER TABLE client_memories ADD COLUMN designation TEXT NOT NULL DEFAULT '';
ALTER TABLE client_memories ADD COLUMN country TEXT NOT NULL DEFAULT '';
ALTER TABLE client_memories ADD COLUMN timezone TEXT NOT NULL DEFAULT '';
ALTER TABLE client_memories ADD COLUMN business_model TEXT NOT NULL DEFAULT '';
ALTER TABLE client_memories ADD COLUMN linkedin_url TEXT NOT NULL DEFAULT '';
ALTER TABLE client_memories ADD COLUMN company_services TEXT NOT NULL DEFAULT '';
ALTER TABLE client_memories ADD COLUMN business_objectives TEXT NOT NULL DEFAULT '';
ALTER TABLE client_memories ADD COLUMN current_workflows TEXT NOT NULL DEFAULT '';
ALTER TABLE client_memories ADD COLUMN existing_tech_stack TEXT NOT NULL DEFAULT '';
ALTER TABLE client_memories ADD COLUMN operational_challenges TEXT NOT NULL DEFAULT '';
ALTER TABLE client_memories ADD COLUMN constraints TEXT NOT NULL DEFAULT '';
ALTER TABLE client_memories ADD COLUMN automation_opportunities TEXT NOT NULL DEFAULT '';
ALTER TABLE client_memories ADD COLUMN competitors TEXT NOT NULL DEFAULT '';
ALTER TABLE client_memories ADD COLUMN business_priorities TEXT NOT NULL DEFAULT '';
ALTER TABLE client_memories ADD COLUMN communication_preferences TEXT NOT NULL DEFAULT '';
ALTER TABLE client_memories ADD COLUMN discussed_topics TEXT NOT NULL DEFAULT '';
ALTER TABLE client_memories ADD COLUMN relationship_context TEXT NOT NULL DEFAULT '';
ALTER TABLE client_memories ADD COLUMN questions_concerns TEXT NOT NULL DEFAULT '';
ALTER TABLE client_memories ADD COLUMN deal_stage TEXT NOT NULL DEFAULT '1';
ALTER TABLE client_memories ADD COLUMN previous_meeting_outcomes TEXT NOT NULL DEFAULT '';
ALTER TABLE client_memories ADD COLUMN opportunity_status TEXT NOT NULL DEFAULT 'Unknown';
ALTER TABLE client_memories ADD COLUMN proposed_solutions TEXT NOT NULL DEFAULT '';
ALTER TABLE client_memories ADD COLUMN technical_feasibility TEXT NOT NULL DEFAULT '';
ALTER TABLE client_memories ADD COLUMN commercial_value TEXT NOT NULL DEFAULT '';
ALTER TABLE client_memories ADD COLUMN unknown_requirements TEXT NOT NULL DEFAULT '';
ALTER TABLE client_memories ADD COLUMN follow_up_actions TEXT NOT NULL DEFAULT '';

-- 3. Layer 3: Omnichannel Client Interaction Memory (strict client_id isolation)
CREATE TABLE IF NOT EXISTS client_interactions (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    source_type TEXT NOT NULL DEFAULT 'manual_note',
    sender TEXT NOT NULL DEFAULT '',
    title TEXT NOT NULL DEFAULT '',
    content TEXT NOT NULL DEFAULT '',
    confidence TEXT NOT NULL DEFAULT 'high',
    verification_status TEXT NOT NULL DEFAULT 'client_statement',
    source_ref TEXT NOT NULL DEFAULT '',
    occurred_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (client_id) REFERENCES client_memories(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_client_interactions_client ON client_interactions(client_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_client_interactions_source ON client_interactions(client_id, source_type);

-- 4. Opportunity Discovery & 15-Point Solution Feasibility Assessments
CREATE TABLE IF NOT EXISTS client_opportunities (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'direct_fit',
    problem_statement TEXT NOT NULL DEFAULT '',
    proposed_solution TEXT NOT NULL DEFAULT '',
    feasibility_status TEXT NOT NULL DEFAULT 'needs_discovery',
    commercial_value TEXT NOT NULL DEFAULT '',
    assessment_json TEXT NOT NULL DEFAULT '{}',
    next_step TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (client_id) REFERENCES client_memories(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_client_opportunities_client ON client_opportunities(client_id, updated_at DESC);

-- 5. Pending Commitments & Follow-Up Actions
CREATE TABLE IF NOT EXISTS client_commitments (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    conversation_id TEXT NOT NULL DEFAULT '',
    owner TEXT NOT NULL DEFAULT 'me',
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending',
    due_date TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (client_id) REFERENCES client_memories(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_client_commitments_client ON client_commitments(client_id, status, updated_at DESC);

-- 6. Selective Anonymized Web Research & Verification Records
CREATE TABLE IF NOT EXISTS research_records (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL DEFAULT '',
    query TEXT NOT NULL DEFAULT '',
    anonymized_query TEXT NOT NULL DEFAULT '',
    source_title TEXT NOT NULL DEFAULT '',
    source_url TEXT NOT NULL DEFAULT '',
    publication_date TEXT NOT NULL DEFAULT '',
    supporting_evidence TEXT NOT NULL DEFAULT '',
    ai_analysis TEXT NOT NULL DEFAULT '',
    assumptions TEXT NOT NULL DEFAULT '',
    retrieved_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_research_records_client ON research_records(client_id, retrieved_at DESC);

-- 7. Draft Messages (Read -> Analyze -> Draft -> User Approval to Send)
CREATE TABLE IF NOT EXISTS draft_messages (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    channel TEXT NOT NULL DEFAULT 'email',
    subject TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'draft',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (client_id) REFERENCES client_memories(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_draft_messages_client ON draft_messages(client_id, updated_at DESC);
