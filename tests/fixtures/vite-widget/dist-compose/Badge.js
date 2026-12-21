import { createElement } from "react";
// tests/fixtures/vite-widget/src/Badge.tsx
function Badge() {
	return createElement("span", { "data-testid": "badge" }, "badge");
}
export { Badge };
