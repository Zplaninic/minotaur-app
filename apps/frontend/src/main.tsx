import "@fontsource-variable/figtree";
import "@fontsource-variable/red-hat-display";
import "./tokens.css";
import "./global.css";
import "./stackedTables.css";

import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createAppQueryClient } from "./api/queryClient";
import { AppNotices } from "./features/pwa/AppNotices";
import { createAppRouter } from "./routes/router";

const queryClient = createAppQueryClient();
const router = createAppRouter({ queryClient });

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("Root element #root is missing from index.html");
}

createRoot(rootElement).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <AppNotices />
    </QueryClientProvider>
  </StrictMode>,
);
