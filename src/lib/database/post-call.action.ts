import { getDatabase } from "./config";
import type {
  CallMode,
  CommunicationCoaching,
  PostCallReport,
} from "@/lib/sales-hud";

interface DbPostCallReport {
  id: string;
  conversation_id: string;
  client_id: string;
  call_mode: string;
  executive_summary: string;
  requirements: string;
  pain_points: string;
  budget_timeline: string;
  objections: string;
  unanswered_questions: string;
  decisions_made: string;
  commitments: string;
  next_steps: string;
  follow_up_email: string;
  next_meeting_prep: string;
  coaching_json: string;
  raw_markdown: string;
  created_at: number;
}

const EMPTY_COACHING: CommunicationCoaching = {
  answerRelevance: [],
  clarityOfCommunication: [],
  activeListening: [],
  professionalEnglish: [],
  explanationOfServiceValue: [],
  handlingOfObjections: [],
  missedOpportunities: [],
};

function mapReportRow(row: DbPostCallReport): PostCallReport {
  let coaching = { ...EMPTY_COACHING };
  try {
    const parsed = JSON.parse(row.coaching_json || "{}");
    coaching = { ...EMPTY_COACHING, ...parsed };
  } catch {
    // Keep empty fallback
  }

  return {
    id: row.id,
    conversationId: row.conversation_id,
    clientId: row.client_id,
    callMode: (row.call_mode as CallMode) || "universal",
    executiveSummary: row.executive_summary,
    requirements: row.requirements,
    painPoints: row.pain_points,
    budgetTimeline: row.budget_timeline,
    objections: row.objections,
    unansweredQuestions: row.unanswered_questions,
    decisionsMade: row.decisions_made,
    commitments: row.commitments,
    nextSteps: row.next_steps,
    followUpEmail: row.follow_up_email,
    nextMeetingPrep: row.next_meeting_prep,
    coaching,
    rawMarkdown: row.raw_markdown,
    createdAt: row.created_at,
  };
}

export async function savePostCallReport(
  report: PostCallReport
): Promise<PostCallReport> {
  const db = await getDatabase();
  const createdAt = report.createdAt || Date.now();
  await db.execute(
    `INSERT INTO post_call_reports (
      id, conversation_id, client_id, call_mode,
      executive_summary, requirements, pain_points, budget_timeline,
      objections, unanswered_questions, decisions_made, commitments,
      next_steps, follow_up_email, next_meeting_prep, coaching_json,
      raw_markdown, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      executive_summary = excluded.executive_summary,
      requirements = excluded.requirements,
      pain_points = excluded.pain_points,
      budget_timeline = excluded.budget_timeline,
      objections = excluded.objections,
      unanswered_questions = excluded.unanswered_questions,
      decisions_made = excluded.decisions_made,
      commitments = excluded.commitments,
      next_steps = excluded.next_steps,
      follow_up_email = excluded.follow_up_email,
      next_meeting_prep = excluded.next_meeting_prep,
      coaching_json = excluded.coaching_json,
      raw_markdown = excluded.raw_markdown`,
    [
      report.id,
      report.conversationId,
      report.clientId ?? "",
      report.callMode ?? "universal",
      report.executiveSummary ?? "",
      report.requirements ?? "",
      report.painPoints ?? "",
      report.budgetTimeline ?? "",
      report.objections ?? "",
      report.unansweredQuestions ?? "",
      report.decisionsMade ?? "",
      report.commitments ?? "",
      report.nextSteps ?? "",
      report.followUpEmail ?? "",
      report.nextMeetingPrep ?? "",
      JSON.stringify(report.coaching ?? EMPTY_COACHING),
      report.rawMarkdown ?? "",
      createdAt,
    ]
  );
  return { ...report, createdAt };
}

export async function listPostCallReports(): Promise<PostCallReport[]> {
  const db = await getDatabase();
  const rows = await db.select<DbPostCallReport[]>(
    "SELECT * FROM post_call_reports ORDER BY created_at DESC"
  );
  return rows.map(mapReportRow);
}

export async function getPostCallReportByConversationId(
  conversationId: string
): Promise<PostCallReport | null> {
  if (!conversationId) return null;
  const db = await getDatabase();
  const rows = await db.select<DbPostCallReport[]>(
    "SELECT * FROM post_call_reports WHERE conversation_id = ? ORDER BY created_at DESC LIMIT 1",
    [conversationId]
  );
  return rows.length > 0 ? mapReportRow(rows[0]) : null;
}
