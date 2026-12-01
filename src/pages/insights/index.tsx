import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { PageLayout } from "@/layouts";
import { Badge, Card } from "@/components";
import { listPostCallReports } from "@/lib";
import { CommunicationCoaching, PostCallReport } from "@/lib/sales-hud";
import { ExternalLinkIcon, SparklesIcon } from "lucide-react";
import moment from "moment";

const COACHING_DIMENSIONS: Array<{
  key: keyof CommunicationCoaching;
  title: string;
  description: string;
}> = [
  {
    key: "answerRelevance",
    title: "Answer Relevance",
    description: "Whether your answers directly addressed what the client asked.",
  },
  {
    key: "clarityOfCommunication",
    title: "Clarity of Communication",
    description: "Conciseness, structure, and ease of understanding.",
  },
  {
    key: "activeListening",
    title: "Active Listening",
    description: "Acknowledging client cues and following up on their words.",
  },
  {
    key: "professionalEnglish",
    title: "Professional English",
    description: "Natural, confident phrasing improvements based on your transcript.",
  },
  {
    key: "explanationOfServiceValue",
    title: "Explanation of Service Value",
    description: "Connecting technical capabilities to client outcomes.",
  },
  {
    key: "handlingOfObjections",
    title: "Handling of Objections",
    description: "Addressing concerns calmly without over-promising.",
  },
  {
    key: "missedOpportunities",
    title: "Missed Opportunities",
    description: "Discovery questions or closing moments that could have gone further.",
  },
];

export default function Insights() {
  const [reports, setReports] = useState<PostCallReport[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    listPostCallReports()
      .then((data) => setReports(data))
      .finally(() => setLoading(false));
  }, []);

  return (
    <PageLayout
      title="Communication Insights"
      description="Evidence-based coaching drawn directly from your real call transcripts. Every observation cites what was actually said."
    >
      {loading ? (
        <p className="text-xs text-muted-foreground py-6">Loading insights...</p>
      ) : reports.length === 0 ? (
        <Card className="p-6 text-sm text-muted-foreground shadow-none">
          No post-call analyses yet. Finish a call in the overlay and click{" "}
          <strong>End Call & Analyze</strong> to generate evidence-based coaching.
        </Card>
      ) : (
        <div className="space-y-4 pb-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {COACHING_DIMENSIONS.map((dim) => {
              const items = reports.flatMap((r) =>
                (r.coaching[dim.key] || []).map((obs) => ({
                  obs,
                  conversationId: r.conversationId,
                  createdAt: r.createdAt,
                }))
              );

              return (
                <Card key={dim.key} className="p-4 space-y-2.5 shadow-none">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold flex items-center gap-1.5">
                        <SparklesIcon className="w-3.5 h-3.5 text-primary" />
                        {dim.title}
                      </h3>
                      <p className="text-[11px] text-muted-foreground">
                        {dim.description}
                      </p>
                    </div>
                    <Badge variant="outline" className="text-[10px]">
                      {items.length} notes
                    </Badge>
                  </div>

                  {items.length === 0 ? (
                    <p className="text-xs text-muted-foreground italic">
                      No observations recorded for this dimension yet.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {items.slice(0, 6).map((item, idx) => (
                        <li
                          key={`${item.conversationId}-${idx}`}
                          className="text-xs bg-muted/30 rounded p-2 border border-border/40 space-y-1"
                        >
                          <p className="leading-relaxed">{item.obs}</p>
                          <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                            <span>{moment(item.createdAt).fromNow()}</span>
                            <Link
                              to={`/chats/view/${item.conversationId}`}
                              className="inline-flex items-center gap-1 text-primary hover:underline"
                            >
                              View call <ExternalLinkIcon className="w-2.5 h-2.5" />
                            </Link>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              );
            })}
          </div>
        </div>
      )}
    </PageLayout>
  );
}
