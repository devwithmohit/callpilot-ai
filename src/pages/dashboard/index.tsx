import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { PageLayout } from "@/layouts";
import { Badge, Button, Card } from "@/components";
import {
  getAllConversations,
  getMyPlaybook,
  listClientCommitments,
  listClientMemories,
  listClientOpportunities,
  listPostCallReports,
} from "@/lib";
import { ChatConversation } from "@/types";
import {
  ClientCommitment,
  ClientMemoryRecord,
  MyPlaybook,
  OpportunityRecord,
  PostCallReport,
} from "@/lib/sales-hud";
import {
  ArrowRightIcon,
  BookOpenIcon,
  CheckCircle2Icon,
  HistoryIcon,
  LightbulbIcon,
  PhoneCallIcon,
  SparklesIcon,
  UsersIcon,
} from "lucide-react";
import moment from "moment";
import { PLAYBOOK_FIELDS } from "../playbook";
import { invoke } from "@tauri-apps/api/core";

export default function Dashboard() {
  const navigate = useNavigate();
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [clients, setClients] = useState<ClientMemoryRecord[]>([]);
  const [opportunities, setOpportunities] = useState<OpportunityRecord[]>([]);
  const [commitments, setCommitments] = useState<ClientCommitment[]>([]);
  const [reports, setReports] = useState<PostCallReport[]>([]);
  const [playbook, setPlaybook] = useState<MyPlaybook | null>(null);

  useEffect(() => {
    getAllConversations().then(setConversations).catch(() => {});
    listClientMemories().then(setClients).catch(() => {});
    listClientOpportunities().then(setOpportunities).catch(() => {});
    listClientCommitments().then(setCommitments).catch(() => {});
    listPostCallReports().then(setReports).catch(() => {});
    getMyPlaybook().then(setPlaybook).catch(() => {});
  }, []);

  const playbookFilled = playbook
    ? [
        playbook.professionalIntro,
        playbook.technicalBackground,
        playbook.verifiedSkills,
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
        playbook.previousExperience,
        playbook.faqs,
        playbook.commonObjections,
        playbook.trialOptions,
        playbook.neverPromiseClaims,
      ].filter((v) => Boolean(v?.trim())).length
    : 0;

  const pendingCommitments = commitments.filter((c) => c.status === "pending");

  const handleStartLiveSession = async () => {
    try {
      await invoke("show_main_window", { hideDashboard: true });
    } catch {
      navigate("/");
    }
  };

  return (
    <PageLayout
      title="CallPilot AI"
      description="Operational command center for your live calls, client memory, active opportunities, and pending commitments."
      rightSlot={
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            size="sm"
            variant="outline"
            onClick={() => navigate("/clients")}
            className="gap-1.5"
          >
            <SparklesIcon className="w-3.5 h-3.5 text-primary" />
            Prepare for Meeting
          </Button>
          <Button
            size="sm"
            onClick={handleStartLiveSession}
            className="gap-1.5"
          >
            <PhoneCallIcon className="w-3.5 h-3.5" />
            Start Live Session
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
            <p className="text-xl font-bold">
              {playbookFilled} / {PLAYBOOK_FIELDS.length}
            </p>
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
              <span>Active Opportunities</span>
              <LightbulbIcon className="w-4 h-4 text-primary" />
            </div>
            <p className="text-xl font-bold">{opportunities.length}</p>
            <Link
              to="/opportunities"
              className="text-[11px] text-primary hover:underline inline-flex items-center gap-1"
            >
              Evaluate Fit <ArrowRightIcon className="w-3 h-3" />
            </Link>
          </Card>

          <Card className="p-4 shadow-none space-y-1">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Calls & Reports</span>
              <HistoryIcon className="w-4 h-4 text-primary" />
            </div>
            <p className="text-xl font-bold">
              {conversations.length}{" "}
              <span className="text-xs font-normal text-muted-foreground">
                ({reports.length} analyzed)
              </span>
            </p>
            <Link
              to="/chats"
              className="text-[11px] text-primary hover:underline inline-flex items-center gap-1"
            >
              View Call History <ArrowRightIcon className="w-3 h-3" />
            </Link>
          </Card>
        </div>

        {/* Main 2-Column Operational Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Client Overview */}
          <Card className="p-4 space-y-3 shadow-none">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Client Overview</h3>
              <Link to="/clients" className="text-xs text-primary hover:underline">
                All clients
              </Link>
            </div>
            {clients.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Add a client profile to generate Pre-Call Briefs and track conversations.
              </p>
            ) : (
              <div className="space-y-2">
                {clients.slice(0, 5).map((c) => (
                  <Link
                    key={c.id}
                    to={`/clients/${c.id}`}
                    className="flex items-center justify-between p-2.5 rounded border border-border/50 hover:bg-muted/40 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">
                        {c.clientName || c.clientCompany}
                      </p>
                      <p className="text-[11px] text-muted-foreground truncate">
                        {c.clientCompany}
                        {c.callGoal ? ` · Goal: ${c.callGoal}` : ""}
                      </p>
                    </div>
                    <ArrowRightIcon className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                  </Link>
                ))}
              </div>
            )}
          </Card>

          {/* Active Opportunities */}
          <Card className="p-4 space-y-3 shadow-none">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Active Opportunities</h3>
              <Link
                to="/opportunities"
                className="text-xs text-primary hover:underline"
              >
                Open Opportunities
              </Link>
            </div>
            {opportunities.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Classify client problems and run 15-point feasibility assessments from Opportunities.
              </p>
            ) : (
              <div className="space-y-2">
                {opportunities.slice(0, 4).map((opp) => (
                  <Link
                    key={opp.id}
                    to={`/clients/${opp.clientId}`}
                    className="block p-2.5 rounded border border-border/50 hover:bg-muted/40 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold truncate">
                        {opp.title}
                      </span>
                      <Badge variant="outline" className="text-[9px]">
                        {opp.category.replace("_", " ")}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground line-clamp-1">
                      {opp.problemStatement}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </Card>

          {/* Recent Activity */}
          <Card className="p-4 space-y-3 shadow-none">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Recent Call Activity</h3>
              <Link to="/chats" className="text-xs text-primary hover:underline">
                See all
              </Link>
            </div>
            {conversations.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No calls recorded yet. Click Start Live Session to begin.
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

          {/* Pending Commitments */}
          <Card className="p-4 space-y-3 shadow-none">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Pending Commitments</h3>
              <Badge variant="outline" className="text-[10px]">
                {pendingCommitments.length} open
              </Badge>
            </div>
            {pendingCommitments.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No pending commitments. Track commitments inside each Client workspace.
              </p>
            ) : (
              <div className="space-y-2">
                {pendingCommitments.slice(0, 5).map((cm) => (
                  <Link
                    key={cm.id}
                    to={`/clients/${cm.clientId}`}
                    className="flex items-start gap-2 p-2.5 rounded border border-border/50 hover:bg-muted/40 text-xs"
                  >
                    <CheckCircle2Icon className="w-3.5 h-3.5 text-amber-500 mt-0.5 flex-shrink-0" />
                    <div className="min-w-0">
                      <span className="font-semibold">
                        [{cm.owner === "me" ? "Me" : "Client"}]{" "}
                      </span>
                      <span>{cm.description}</span>
                    </div>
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
