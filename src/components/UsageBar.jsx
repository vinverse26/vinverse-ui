import { useAppState } from "../platform/AppState.jsx";
import { formatTokenCount, formatUsd, USAGE_MODEL } from "../platform/usage.js";

export default function UsageBar() {
  const { usage } = useAppState();
  const reported = usage.reportedRequests > 0;
  const tokens = reported
    ? `${formatTokenCount(usage.inputTokens)} in · ${formatTokenCount(usage.outputTokens)} out`
    : "not reported";
  const cost = reported ? formatUsd(usage.costUsd) : "not reported";
  const missed = usage.unreportedRequests
    ? ` · ${usage.unreportedRequests} request${usage.unreportedRequests === 1 ? "" : "s"} did not report usage`
    : "";

  return (
    <footer className="usage-bar">
      <p>
        <strong>Usage</strong> Tokens {tokens} · Cost {cost}
        {missed}
      </p>
      <p className="usage-basis">
        {USAGE_MODEL}
        {reported ? ` · ${usage.basis}` : " · cost is not estimated until the gateway reports tokens"}
      </p>
    </footer>
  );
}
