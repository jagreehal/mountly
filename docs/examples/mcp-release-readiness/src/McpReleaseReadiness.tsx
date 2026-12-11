import { useState } from "react";
import { useMcpApp, useToolResult } from "mountly-mcp/react";
import { ReleaseReadiness } from "./ReleaseReadiness";
import type { DecisionState, ReleaseDecision, ReleaseToolResult } from "./types";

export function McpReleaseReadiness() {
  const mcp = useMcpApp();
  const report = useToolResult<ReleaseToolResult>()?.structuredContent;
  const [decisionState, setDecisionState] = useState<DecisionState>("idle");

  async function recordDecision(decision: ReleaseDecision): Promise<void> {
    if (!report) return;
    setDecisionState("saving");
    try {
      const response = await mcp.callServerTool({
        name: "record_release_decision",
        arguments: { releaseId: report.releaseId, decision },
      });
      setDecisionState(response.isError ? "error" : decision === "approve" ? "approved" : "held");
    } catch {
      setDecisionState("error");
    }
  }

  return (
    <main className="mcp-release-view">
      {report ? (
        <ReleaseReadiness report={report} decisionState={decisionState} onDecide={recordDecision} />
      ) : (
        <div className="awaiting" role="status">
          <span />
          Waiting for release signals…
        </div>
      )}
    </main>
  );
}
