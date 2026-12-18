/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  /** Base URL of the `go` edge function, e.g. https://<ref>.supabase.co/functions/v1/go */
  readonly VITE_GO_URL?: string;
}
