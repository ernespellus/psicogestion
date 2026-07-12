/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { createClient, SupabaseClient } from "@supabase/supabase-js";

// Frontend Supabase client (uses the public anon key). Row Level Security on the
// database guarantees that each authenticated user only ever sees their own rows.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

// The app works fully offline against the local cache. Supabase is optional:
// if env vars are missing we run in "local only" mode and never try to sync.
export const supabaseEnabled = Boolean(url && anonKey);

export const supabase: SupabaseClient | null = supabaseEnabled
  ? createClient(url as string, anonKey as string, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        storageKey: "psico_supabase_auth",
      },
    })
  : null;

/** Returns the authenticated user id, or null when offline / not signed in. */
export async function getUserId(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  return data.user?.id ?? null;
}
