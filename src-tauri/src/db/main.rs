use tauri_plugin_sql::{Migration, MigrationKind};

/// Returns all database migrations
pub fn migrations() -> Vec<Migration> {
    vec![
        // Migration 1: Create system_prompts table with indexes and triggers
        Migration {
            version: 1,
            description: "create_system_prompts_table",
            sql: include_str!("migrations/system-prompts.sql"),
            kind: MigrationKind::Up,
        },
        // Migration 2: Create chat history tables (conversations and messages)
        Migration {
            version: 2,
            description: "create_chat_history_tables",
            sql: include_str!("migrations/chat-history.sql"),
            kind: MigrationKind::Up,
        },
        // Migration 3: Add speaker source attribution column to messages
        Migration {
            version: 3,
            description: "add_message_source_column",
            sql: include_str!("migrations/add-message-source.sql"),
            kind: MigrationKind::Up,
        },
        // Migration 4: Create client_memories table for Layer 2 per-client execution memory
        Migration {
            version: 4,
            description: "create_client_memories_table",
            sql: include_str!("migrations/add-client-memory.sql"),
            kind: MigrationKind::Up,
        },
        // Migration 5: Add my_playbook, expanded client_memories columns, and post_call_reports
        Migration {
            version: 5,
            description: "add_callpilot_workspace_tables",
            sql: include_str!("migrations/add-callpilot-workspace.sql"),
            kind: MigrationKind::Up,
        },
        // Migration 6: Level 3 Intelligent Deal Partner tables and expanded Living Client Profile
        Migration {
            version: 6,
            description: "add_level3_deal_partner_tables",
            sql: include_str!("migrations/add-level3-deal-partner.sql"),
            kind: MigrationKind::Up,
        },
    ]
}
