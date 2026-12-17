import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { DESIGN_TOKENS } from "@estante/shared";
import { assets } from "./assets";
import "./styles/editorial.css";

const root = document.documentElement;
for (const [name, value] of Object.entries(DESIGN_TOKENS.colors)) {
  const cssName = name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
  root.style.setProperty(`--brand-${cssName}`, value);
}
root.style.setProperty("--font-primary", `"${DESIGN_TOKENS.typography.families.primary}", Georgia, serif`);
root.style.setProperty("--font-detail", `"${DESIGN_TOKENS.typography.families.detail}", monospace`);
root.style.setProperty("--bg-jardim", `url("${assets.backgrounds.siteJardim}")`);

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
