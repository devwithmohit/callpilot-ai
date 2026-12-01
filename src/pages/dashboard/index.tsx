import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { PageLayout } from "@/layouts";
import { Badge, Button, Card } from "@/components";
import {
  getAllConversations,
  getMyPlaybook,
  listClientMemories,
  listPostCallReports,
} from "@/lib";
import { ChatConversation } from "@/types";
import { ClientMemoryRecord, MyPlaybook, PostCallReport } from "@/lib/sales-hud";
import {
  ArrowRightIcon,
  BookOpenIcon,
  CheckCircle2Icon,
  FileTextIcon,
  HistoryIcon,
  SparklesIcon,
  UsersIcon,
} from "lucide-react";
import moment from "moment";

export default function Dashboard() {
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [clients, setClients] = useState<ClientMemoryRecord[]>([]);
  const [reports, setReports] = useState<PostCallReport[]>([]);
  const [playbook, setPlaybook] = useState<MyPlaybook | null>(null);

  useEffect(() => {
    getAllConversations().then(setConversations).catch(() => {});
    listClientMemories().then(setClients).catch(() => {});
    listPostCallReports().then(setReports).catch(() => {});
    getMyPlaybook().then(setPlaybook).catch(() => {});
  }, []);

  const playbookFilled = playbook
    ? [
        playbook.professionalIntro,
        playbook.technicalBackground,
        playbook.servicesOffered,
        playbook.targetIndustries,
        playbook.idealClientProfile,
        playbook.valueProposition,
        playbook.pricingConditions,
        playbook.scopeLimitations,
        playbook.deliveryCapabilities,
        playbook.deliveryTimelines,
        playbook.portfolioProjects,
        playbook.verifiedCaseStudies,
        playbook.faqs,
        playbook.commonObjections,
        playbook.trialOptions,
        playbook.neverPromiseClaims,
      ].filter((v) => Boolean(v?.trim())).length
    : 0;

  const recentCommitments = clients.filter((c) =>
    Boolean(c.myPreviousCommitments?.trim())
  );

  const recentCoaching = reports.flatMap((r) =>
    [
      ...(r.coaching.professionalEnglish || []),
      ...(r.coaching.handlingOfObjections || []),
      ...(r.coaching.missedOpportunities || []),
    ].map((note) => ({
      note,
      conversationId: r.conversationId,
      createdAt: r.createdAt,
    }))
  );

  return (
    <PageLayout
      title="CallPilot AI"
      description="Operational command center for your live calls, client memory, playbook readiness, and post-call follow-ups."
      rightSlot={
        <div className="flex items-center gap-2">
          <Button asChild size="sm" variant="outline">
            <Link to="/playbook">Edit Playbook</Link>
          </Button>
          <Button asChild size="sm">
            <Link to="/clients">Manage Clients</Link>
          </Button>
        </div>
      }
    >
      <div className="space-y-6 pb-8">
        {/* Top Operational Summary Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <Card className="p-4 shadow-none space-y-1">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Playbook Readiness</span>
              <BookOpenIcon className="w-4 h-4 text-primary" />
            </div>
            <p className="text-xl font-bold">{playbookFilled} / 16</p>
            <Link
              to="/playbook"
              className="text-[11px] text-primary hover:underline inline-flex items-center gap-1"
            >
              Update Playbook <ArrowRightIcon className="w-3 h-3" />
            </Link>
          </Card>

          <Card className="p-4 shadow-none space-y-1">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Client Profiles</span>
              <UsersIcon className="w-4 h-4 text-primary" />
            </div>
            <p className="text-xl font-bold">{clients.length}</p>
            <Link
              to="/clients"
              className="text-[11px] text-primary hover:underline inline-flex items-center gap-1"
            >
              Open Clients <ArrowRightIcon className="w-3 h-3" />
            </Link>
          </Card>

          <Card className="p-4 shadow-none space-y-1">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Recorded Calls</span>
              <HistoryIcon className="w-4 h-4 text-primary" />
            </div>
            <p className="text-xl font-bold">{conversations.length}</p>
            <Link
              to="/chats"
              className="text-[11px] text-primary hover:underline inline-flex items-center gap-1"
            >
              View Call History <ArrowRightIcon className="w-3 h-3" />
            </Link>
          </Card>

          <Card className="p-4 shadow-none space-y-1">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Post-Call Reports</span>
              <FileTextIcon className="w-4 h-4 text-primary" />
            </div>
            <p className="text-xl font-bold">{reports.length}</p>
            <Link
              to="/insights"
              className="text-[11px] text-primary hover:underline inline-flex items-center gap-1"
            >
              Communication Insights <ArrowRightIcon className="w-3 h-3" />
            </Link>
          </Card>
        </div>

        {/* Main 2-Column Operational Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Recent Call Sessions */}
          <Card className="p-4 space-y-3 shadow-none">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Recent Call Sessions</h3>
              <Link
                to="/chats"
                className="text-xs text-primary hover:underline"
              >
                See all
              </Link>
            </div>
            {conversations.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No calls recorded yet. Start system audio capture in the overlay.
              </p>
            ) : (
              <div className="space-y-2">
                {conversations.slice(0, 5).map((conv) => (
                  <Link
                    key={conv.id}
                    to={`/chats/view/${conv.id}`}
                    className="flex items-center justify-between p-2.5 rounded border border-border/50 hover:bg-muted/40 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate">
                        {conv.title || "Untitled Call"}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {conv.messages.length} turns ·{" "}
                        {moment(conv.updatedAt).fromNow()}
                      </p>
                    </div>
                    <ArrowRightIcon className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                  </Link>
                ))}
              </div>
            )}
          </Card>

          {/* Pending Follow-Ups & Next Steps */}
          <Card className="p-4 space-y-3 shadow-none">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">
                Recent Post-Call Summaries & Next Steps
              </h3>
              <Badge variant="outline" className="text-[10px]">
                {reports.length} reports
              </Badge>
            </div>
            {reports.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Click <strong>End Call & Analyze</strong> in the overlay after a call to generate summaries and follow-up emails.
              </p>
            ) : (
              <div className="space-y-2">
                {reports.slice(0, 4).map((rep) => (
                  <Link
                    key={rep.id}
                    to={`/chats/view/${rep.conversationId}`}
                    className="block p-2.5 rounded border border-border/50 hover:bg-muted/40 space-y-1"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <Badge variant="outline" className="text-[9px]">
                        {rep.callMode}
                      </Badge>
                      <span className="text-muted-foreground">
                        {moment(rep.createdAt).fromNow()}
                      </span>
                    </div>
                    <p className="text-xs line-clamp-2">
                      {rep.nextSteps || rep.executiveSummary}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </Card>

          {/* Active Clients & Commitments */}
          <Card className="p-4 space-y-3 shadow-none">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">
                Active Clients & Commitments
              </h3>
              <Link
                to="/clients"
                className="text-xs text-primary hover:underline"
              >
                Manage
              </Link>
            </div>
            {recentCommitments.length === 0 && clients.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Add a client profile to track pain points, budgets, and commitments across calls.
              </p>
            ) : (
              <div className="space-y-2">
                {(recentCommitments.length > 0 ? recentCommitments : clients)
                  .slice(0, 4)
                  .map((c) => (
                    <div
                      key={c.id}
                      className="p-2.5 rounded border border-border/50 space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold">
                          {c.clientName || c.clientCompany}
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          {c.clientCompany}
                        </span>
                      </div>
                      {c.myPreviousCommitments ? (
                        <p className="text-[11px] text-muted-foreground flex items-start gap-1">
                          <CheckCircle2Icon className="w-3 h-3 text-emerald-500 mt-0.5 flex-shrink-0" />
                          <span className="line-clamp-2">
                            {c.myPreviousCommitments}
                          </span>
                        </p>
                      ) : (
                        <p className="text-[11px] text-muted-foreground line-clamp-1">
                          {c.callGoal || c.clientPainPoints || "No commitments yet"}
                        </p>
                      )}
                    </div>
                  ))}
              </div>
            )}
          </Card>

          {/* Recent Evidence-Based Coaching */}
          <Card className="p-4 space-y-3 shadow-none">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold flex items-center gap-1.5">
                <SparklesIcon className="w-3.5 h-3.5 text-primary" />
                Recent Communication Coaching
              </h3>
              <Link
                to="/insights"
                className="text-xs text-primary hover:underline"
              >
                All insights
              </Link>
            </div>
            {recentCoaching.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Transcript-backed coaching notes will appear here after your first analyzed call.
              </p>
            ) : (
              <div className="space-y-2">
                {recentCoaching.slice(0, 4).map((item, idx) => (
                  <Link
                    key={`${item.conversationId}-${idx}`}
                    to={`/chats/view/${item.conversationId}`}
                    className="block p-2.5 rounded border border-border/50 hover:bg-muted/40 text-xs leading-relaxed"
                  >
                    {item.note}
                  </Link>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </PageLayout>
  );
}
