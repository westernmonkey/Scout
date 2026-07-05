import React from "react";
import { createRoot } from "react-dom/client";
import { QueueResultsApp } from "./QueueResults";
import "./results.css";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueueResultsApp />
  </React.StrictMode>,
);
