import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import App from "./App";
import { config } from "./config/env";
import "./index.css";

const root = document.getElementById("root");
if (!root) throw new Error("Falta el elemento #root");

document.title = config.appTitle;

createRoot(root).render(
  <StrictMode>
    <App title={config.appTitle} />
  </StrictMode>
);
