/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Wrapper de fetch que adjunta el token de sesión de Supabase (si lo hay) para
// que el backend pueda autorizar las llamadas a la IA. En modo local (sin
// Supabase) funciona como un fetch normal.

import { supabase } from "./supabaseClient";

export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers || {});
  if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");

  if (supabase) {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (token) headers.set("Authorization", `Bearer ${token}`);
  }

  return fetch(input, { ...init, headers });
}
