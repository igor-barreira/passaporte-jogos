import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import App from "./App";
import { ErrorBoundary } from "./ErrorScreen";
import { useStore } from "./store/store";
import { initSync, syncNow } from "./store/sync";
import { cloudBoot } from "./cloud/cloud";
import { initDragScroll } from "./lib/dragScroll";
import { applyTheme, bootTheme } from "./lib/theme";
import { initPwa } from "./lib/pwa";

bootTheme();
initSync();
initDragScroll();
initPwa();
const myColor = (st: ReturnType<typeof useStore.getState>) => st.s.players.find((p) => p.id === "me")?.color;
useStore.subscribe((st, prev) => { if (st.ready && (st.s !== prev.s || !prev.ready)) applyTheme(myColor(st)); });
useStore.getState().init().then(() => { cloudBoot(); syncNow(); });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
