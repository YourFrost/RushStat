"use client";
import { createClient, SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

export const supabaseConfigured = () =>
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);

/** Lazy: must only be called from effects/handlers (never at import or during SSR). */
export function supabase(): SupabaseClient {
  if (!client) {
    client = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    );
  }
  return client;
}

export interface DbMatch {
  id: string;
  tournament: string;
  team_a: string;
  team_b: string;
  best_of: 1 | 3 | 5;
  starts_at: string;
  status: "upcoming" | "finished";
  winner: "A" | "B" | null;
  score_a: number | null;
  score_b: number | null;
}

export interface DbPrediction {
  id: string;
  group_id: string;
  user_id: string;
  match_id: string;
  pick: "A" | "B";
  score_a: number | null;
  score_b: number | null;
}

export interface LeaderRow {
  user_id: string;
  display_name: string;
  played: number;
  points: number;
}
