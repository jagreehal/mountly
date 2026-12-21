import { useState } from "react";
// tests/fixtures/vite-widget/src/index.ts
var src_default = {
	mount(container) {
		useState(0);
		container.textContent = "widget";
	},
	unmount() {}
};
export { src_default as default };
