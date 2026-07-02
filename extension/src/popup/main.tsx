import React from "react";
import { createRoot } from "react-dom/client";
import { PopupApp } from "./Popup";
import "./popup.css";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <PopupApp />
  </React.StrictMode>,
);
