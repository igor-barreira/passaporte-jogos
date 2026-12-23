import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import App from "./App";
import { ErrorBoundary } from "./ErrorScreen";
import { useStore } from "./store/store";
import { initSync, syncNow } from "./store/sync";

initSync();
useStore.getState().init().then(() => syncNow());

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
