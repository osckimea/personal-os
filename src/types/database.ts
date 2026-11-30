/**
 * Database types.
 *
 * TEMPORARY hand-written subset covering the tables used in Phase 0.
 * Once the Supabase project is linked, regenerate the full file with:
 *
 *   npm run db:types
 *
 * and do not edit it by hand afterwards.
 */
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          display_name: string | null;
          timezone: string;
          preferences: Json;
          onboarded_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          display_name?: string | null;
          timezone?: string;
          preferences?: Json;
          onboarded_at?: string | null;
        };
        Update: {
          display_name?: string | null;
          timezone?: string;
          preferences?: Json;
          onboarded_at?: string | null;
        };
        Relationships: [];
      };
      categories: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          color: string | null;
          is_default: boolean;
          position: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          color?: string | null;
          is_default?: boolean;
          position?: number;
        };
        Update: {
          name?: string;
          color?: string | null;
          position?: number;
        };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: { [_ in never]: never };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
