export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      agent_runs: {
        Row: {
          agent_code: string
          findings: number
          finished_at: string | null
          id: string
          started_at: string
          status: string
          summary: string | null
        }
        ComputedFields: never
        Insert: {
          agent_code: string
          findings?: number
          finished_at?: string | null
          id?: string
          started_at?: string
          status: string
          summary?: string | null
        }
        Update: {
          agent_code?: string
          findings?: number
          finished_at?: string | null
          id?: string
          started_at?: string
          status?: string
          summary?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agent_runs_agent_code_fkey"
            columns: ["agent_code"]
            isOneToOne: false
            referencedRelation: "security_agents"
            referencedColumns: ["code"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor: string | null
          at: string
          hash: string
          id: number
          payload: NonNullable<Json>
          prev_hash: string | null
          target: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor?: string | null
          at?: string
          hash?: string
          id?: never
          payload?: NonNullable<Json>
          prev_hash?: string | null
          target?: string | null
        }
        Update: {
          action?: string
          actor?: string | null
          at?: string
          hash?: string
          id?: never
          payload?: NonNullable<Json>
          prev_hash?: string | null
          target?: string | null
        }
        Relationships: []
      }
      backup_jobs: {
        Row: {
          checksum: string | null
          finished_at: string | null
          id: string
          notes: string | null
          restore_test_passed: boolean | null
          restore_tested_at: string | null
          size_bytes: number | null
          started_at: string
          status: string
          verification: string
        }
        ComputedFields: never
        Insert: {
          checksum?: string | null
          finished_at?: string | null
          id?: string
          notes?: string | null
          restore_test_passed?: boolean | null
          restore_tested_at?: string | null
          size_bytes?: number | null
          started_at?: string
          status: string
          verification?: string
        }
        Update: {
          checksum?: string | null
          finished_at?: string | null
          id?: string
          notes?: string | null
          restore_test_passed?: boolean | null
          restore_tested_at?: string | null
          size_bytes?: number | null
          started_at?: string
          status?: string
          verification?: string
        }
        Relationships: []
      }
      health_checks: {
        Row: {
          checked_at: string
          component: string
          detail: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          checked_at?: string
          component: string
          detail?: string | null
          status: string
        }
        Update: {
          checked_at?: string
          component?: string
          detail?: string | null
          status?: string
        }
        Relationships: []
      }
      incidents: {
        Row: {
          closed_at: string | null
          created_at: string
          id: string
          opened_at: string
          ref: string
          severity: Database["public"]["Enums"]["severity"]
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          created_at?: string
          id?: string
          opened_at?: string
          ref: string
          severity?: Database["public"]["Enums"]["severity"]
          status?: string
          title: string
        }
        Update: {
          closed_at?: string | null
          created_at?: string
          id?: string
          opened_at?: string
          ref?: string
          severity?: Database["public"]["Enums"]["severity"]
          status?: string
          title?: string
        }
        Relationships: []
      }
      ip_blocks: {
        Row: {
          created_at: string
          created_by: string | null
          enforced: boolean
          expires_at: string | null
          id: string
          ip: unknown
          reason: string
          revoked_at: string | null
          scope: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          enforced?: boolean
          expires_at?: string | null
          id?: string
          ip: unknown
          reason: string
          revoked_at?: string | null
          scope?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          enforced?: boolean
          expires_at?: string | null
          id?: string
          ip?: unknown
          reason?: string
          revoked_at?: string | null
          scope?: string
        }
        Relationships: []
      }
      security_agents: {
        Row: {
          code: string
          configured: boolean
          findings_count: number
          heartbeat_at: string | null
          last_result: string | null
          last_run_at: string | null
          mission: string
          name: string
          next_run_at: string | null
          sort_order: number
          state: string
        }
        ComputedFields: never
        Insert: {
          code: string
          configured?: boolean
          findings_count?: number
          heartbeat_at?: string | null
          last_result?: string | null
          last_run_at?: string | null
          mission: string
          name: string
          next_run_at?: string | null
          sort_order?: number
          state?: string
        }
        Update: {
          code?: string
          configured?: boolean
          findings_count?: number
          heartbeat_at?: string | null
          last_result?: string | null
          last_run_at?: string | null
          mission?: string
          name?: string
          next_run_at?: string | null
          sort_order?: number
          state?: string
        }
        Relationships: []
      }
      security_events: {
        Row: {
          action_taken: string | null
          actor: string | null
          approx_country: string | null
          approx_lat: number | null
          approx_lon: number | null
          category: string
          created_at: string
          description: string
          details: NonNullable<Json>
          external_id: string | null
          id: string
          incident_id: string | null
          ip: unknown
          occurred_at: string
          severity: Database["public"]["Enums"]["severity"]
          source: string
          status: string
        }
        ComputedFields: never
        Insert: {
          action_taken?: string | null
          actor?: string | null
          approx_country?: string | null
          approx_lat?: number | null
          approx_lon?: number | null
          category: string
          created_at?: string
          description: string
          details?: NonNullable<Json>
          external_id?: string | null
          id?: string
          incident_id?: string | null
          ip?: unknown
          occurred_at?: string
          severity?: Database["public"]["Enums"]["severity"]
          source: string
          status?: string
        }
        Update: {
          action_taken?: string | null
          actor?: string | null
          approx_country?: string | null
          approx_lat?: number | null
          approx_lon?: number | null
          category?: string
          created_at?: string
          description?: string
          details?: NonNullable<Json>
          external_id?: string | null
          id?: string
          incident_id?: string | null
          ip?: unknown
          occurred_at?: string
          severity?: Database["public"]["Enums"]["severity"]
          source?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "security_events_incident_id_fkey"
            columns: ["incident_id"]
            isOneToOne: false
            referencedRelation: "incidents"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_act: { Args: { _user_id: string }; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_staff: { Args: { _user_id: string }; Returns: boolean }
      verify_audit_chain: {
        Args: Record<PropertyKey, never>
        Returns: {
          broken_at: number
          total: number
        }[]
      }
    }
    Enums: {
      app_role: "admin" | "operator" | "analyst"
      severity: "info" | "low" | "medium" | "high" | "critical"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "operator", "analyst"],
      severity: ["info", "low", "medium", "high", "critical"],
    },
  },
} as const
