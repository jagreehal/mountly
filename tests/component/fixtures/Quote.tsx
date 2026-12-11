import { useToolResult } from "../../../packages/mcp-apps/src/react/index";

interface Result {
  structuredContent: { total: number; currency: string };
}

export function Quote() {
  const quote = useToolResult<Result>()?.structuredContent;
  return (
    <section data-testid="quote">
      <h1>Total due</h1>
      <p data-testid="total">
        {quote?.total ?? "—"} {quote?.currency ?? ""}
      </p>
    </section>
  );
}
