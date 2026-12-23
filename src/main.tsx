import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import App from "./App";
import { ErrorBoundary } from "./ErrorScreen";
import { useStore } from "./store/store";
import { initSync, syncNow } from "./store/sync";
import { cloudBoot } from "./cloud/cloud";
import { initDragScroll } from "./lib/dragScroll";
import { initPwa } from "./lib/pwa";

initSync();
initDragScroll();
initPwa();
useStore.getState().init().then(() => { cloudBoot(); syncNow(); });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
