import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { httpBatchLink } from "@trpc/client";
import { trpc } from "./lib/trpc";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import "./styles/wideReaderOverrides.css";
import { Auth0Provider } from "@auth0/auth0-react";
import "./styles/simulationThemeOverrides.css";
import superjson from "superjson";

const AUTH0_DOMAIN = import.meta.env.VITE_AUTH0_DOMAIN;
const AUTH0_CLIENT_ID = import.meta.env.VITE_AUTH0_CLIENT_ID;

const queryClient = new QueryClient();

const trpcClient = trpc.createClient({
  links: [
    httpBatchLink({
      transformer: superjson,
      url: "/api/trpc",
    }),
  ],
});

createRoot(document.getElementById("root")!).render(
  <trpc.Provider client={trpcClient} queryClient={queryClient}>
    <QueryClientProvider client={queryClient}>
      <Auth0Provider
        domain={AUTH0_DOMAIN!}
        clientId={AUTH0_CLIENT_ID!}
        authorizationParams={{
          redirect_uri: typeof window !== "undefined" ? window.location.origin : undefined,
        }}
        cacheLocation="localstorage"
        useRefreshTokens={true}
        
      >
        <App />
      </Auth0Provider>
    </QueryClientProvider>
  </trpc.Provider>
);
