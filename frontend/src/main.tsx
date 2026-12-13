import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { DeleteConfirmationProvider } from "./DeleteConfirmation";
import "./style.css";
import "./login.css";
import "./notes.css";
import "./planner.css";
import "./sheets.css";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <DeleteConfirmationProvider>
      <App />
    </DeleteConfirmationProvider>
  </React.StrictMode>,
);
