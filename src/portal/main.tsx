/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Entry point AISLADO del portal del paciente (PSI-25). NO importa App.tsx,
// supabaseClient, sync ni el gate de clave maestra: el portal es una
// superficie pública sin sesión, servida por `portal.html` (bundle propio).

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import PortalApp from "./PortalApp";
import "../index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PortalApp />
  </StrictMode>,
);
