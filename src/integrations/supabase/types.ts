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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      ai_clones: {
        Row: {
          created_at: string
          enabled: boolean
          id: string
          label: string
          owner_id: string
          simulation_acknowledged: boolean
          subject: string
          visibility: string
        }
        Insert: {
          created_at?: string
          enabled?: boolean
          id?: string
          label: string
          owner_id: string
          simulation_acknowledged: boolean
          subject?: string
          visibility?: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          id?: string
          label?: string
          owner_id?: string
          simulation_acknowledged?: boolean
          subject?: string
          visibility?: string
        }
        Relationships: []
      }
      answers: {
        Row: {
          answer: string
          question_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          answer: string
          question_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          answer?: string
          question_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      audit_events: {
        Row: {
          action: string
          actor_id: string
          created_at: string
          entity_id: string | null
          evidence: Json
          id: string
        }
        Insert: {
          action: string
          actor_id: string
          created_at?: string
          entity_id?: string | null
          evidence?: Json
          id?: string
        }
        Update: {
          action?: string
          actor_id?: string
          created_at?: string
          entity_id?: string | null
          evidence?: Json
          id?: string
        }
        Relationships: []
      }
      consent_history: {
        Row: {
          after: Json | null
          before: Json | null
          created_at: string
          id: string
          operation: string
          user_id: string
        }
        Insert: {
          after?: Json | null
          before?: Json | null
          created_at?: string
          id?: string
          operation: string
          user_id: string
        }
        Update: {
          after?: Json | null
          before?: Json | null
          created_at?: string
          id?: string
          operation?: string
          user_id?: string
        }
        Relationships: []
      }
      consents: {
        Row: {
          accepted: boolean
          ai: boolean
          clone_learning: boolean
          spotify: boolean
          updated_at: string
          user_id: string
          version: string
          voice: boolean
        }
        Insert: {
          accepted?: boolean
          ai?: boolean
          clone_learning?: boolean
          spotify?: boolean
          updated_at?: string
          user_id: string
          version?: string
          voice?: boolean
        }
        Update: {
          accepted?: boolean
          ai?: boolean
          clone_learning?: boolean
          spotify?: boolean
          updated_at?: string
          user_id?: string
          version?: string
          voice?: boolean
        }
        Relationships: []
      }
      couples: {
        Row: {
          created_at: string
          created_by: string
          id: string
          name: string
        }
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          name?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      entries: {
        Row: {
          body: string
          couple_id: string | null
          created_at: string
          id: string
          kind: string
          owner_id: string
          payload: Json
          shared: boolean
          title: string
        }
        Insert: {
          body?: string
          couple_id?: string | null
          created_at?: string
          id?: string
          kind: string
          owner_id: string
          payload?: Json
          shared?: boolean
          title?: string
        }
        Update: {
          body?: string
          couple_id?: string | null
          created_at?: string
          id?: string
          kind?: string
          owner_id?: string
          payload?: Json
          shared?: boolean
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "entries_couple_id_fkey"
            columns: ["couple_id"]
            isOneToOne: false
            referencedRelation: "couples"
            referencedColumns: ["id"]
          },
        ]
      }
      heart_agreements: {
        Row: {
          activity: string
          created_at: string
          due_on: string
          id: string
          owner_id: string
          week_id: string
        }
        Insert: {
          activity: string
          created_at?: string
          due_on: string
          id?: string
          owner_id: string
          week_id: string
        }
        Update: {
          activity?: string
          created_at?: string
          due_on?: string
          id?: string
          owner_id?: string
          week_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "heart_agreements_week_id_fkey"
            columns: ["week_id"]
            isOneToOne: false
            referencedRelation: "heart_weeks"
            referencedColumns: ["id"]
          },
        ]
      }
      heart_approvals: {
        Row: {
          created_at: string
          rule_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          rule_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          rule_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "heart_approvals_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "heart_rules"
            referencedColumns: ["id"]
          },
        ]
      }
      heart_controls: {
        Row: {
          couple_id: string
          created_at: string
          id: string
          owner_id: string
          paused: boolean
          seq: number
        }
        Insert: {
          couple_id: string
          created_at?: string
          id?: string
          owner_id: string
          paused: boolean
          seq?: never
        }
        Update: {
          couple_id?: string
          created_at?: string
          id?: string
          owner_id?: string
          paused?: boolean
          seq?: never
        }
        Relationships: [
          {
            foreignKeyName: "heart_controls_couple_id_fkey"
            columns: ["couple_id"]
            isOneToOne: false
            referencedRelation: "couples"
            referencedColumns: ["id"]
          },
        ]
      }
      heart_ledger: {
        Row: {
          agreement_id: string | null
          category: string
          created_at: string
          delta: number
          id: string
          owner_id: string
          redemption_id: string | null
          week_id: string | null
        }
        Insert: {
          agreement_id?: string | null
          category: string
          created_at?: string
          delta: number
          id?: string
          owner_id: string
          redemption_id?: string | null
          week_id?: string | null
        }
        Update: {
          agreement_id?: string | null
          category?: string
          created_at?: string
          delta?: number
          id?: string
          owner_id?: string
          redemption_id?: string | null
          week_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "heart_ledger_agreement_id_fkey"
            columns: ["agreement_id"]
            isOneToOne: false
            referencedRelation: "heart_agreements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "heart_ledger_redemption_id_fkey"
            columns: ["redemption_id"]
            isOneToOne: false
            referencedRelation: "heart_redemptions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "heart_ledger_week_id_fkey"
            columns: ["week_id"]
            isOneToOne: false
            referencedRelation: "heart_weeks"
            referencedColumns: ["id"]
          },
        ]
      }
      heart_outcomes: {
        Row: {
          agreement_id: string
          created_at: string
          explanation: string
          id: string
          owner_id: string
          reason: string
          seq: number
          status: string
        }
        Insert: {
          agreement_id: string
          created_at?: string
          explanation?: string
          id?: string
          owner_id: string
          reason: string
          seq?: never
          status: string
        }
        Update: {
          agreement_id?: string
          created_at?: string
          explanation?: string
          id?: string
          owner_id?: string
          reason?: string
          seq?: never
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "heart_outcomes_agreement_id_fkey"
            columns: ["agreement_id"]
            isOneToOne: false
            referencedRelation: "heart_agreements"
            referencedColumns: ["id"]
          },
        ]
      }
      heart_redemptions: {
        Row: {
          cost: number
          created_at: string
          id: string
          kind: string
          owner_id: string
          reward_id: string
          tier: number
        }
        Insert: {
          cost: number
          created_at?: string
          id?: string
          kind: string
          owner_id: string
          reward_id: string
          tier: number
        }
        Update: {
          cost?: number
          created_at?: string
          id?: string
          kind?: string
          owner_id?: string
          reward_id?: string
          tier?: number
        }
        Relationships: [
          {
            foreignKeyName: "heart_redemptions_reward_id_fkey"
            columns: ["reward_id"]
            isOneToOne: false
            referencedRelation: "heart_rewards"
            referencedColumns: ["id"]
          },
        ]
      }
      heart_requests: {
        Row: {
          created_at: string
          input_hash: string
          operation: string
          owner_id: string
          request_id: string
          result_id: string
        }
        Insert: {
          created_at?: string
          input_hash: string
          operation: string
          owner_id: string
          request_id: string
          result_id: string
        }
        Update: {
          created_at?: string
          input_hash?: string
          operation?: string
          owner_id?: string
          request_id?: string
          result_id?: string
        }
        Relationships: []
      }
      heart_rewards: {
        Row: {
          active: boolean
          cost: number
          created_at: string
          id: string
          kind: string
          owner_id: string
          perfect_required: number
          previous_reward_id: string | null
          tier: number
        }
        Insert: {
          active?: boolean
          cost: number
          created_at?: string
          id?: string
          kind: string
          owner_id: string
          perfect_required: number
          previous_reward_id?: string | null
          tier: number
        }
        Update: {
          active?: boolean
          cost?: number
          created_at?: string
          id?: string
          kind?: string
          owner_id?: string
          perfect_required?: number
          previous_reward_id?: string | null
          tier?: number
        }
        Relationships: [
          {
            foreignKeyName: "heart_rewards_previous_reward_id_fkey"
            columns: ["previous_reward_id"]
            isOneToOne: false
            referencedRelation: "heart_rewards"
            referencedColumns: ["id"]
          },
        ]
      }
      heart_rules: {
        Row: {
          activities: string[]
          bonus: number
          couple_id: string
          created_at: string
          created_by: string | null
          earning_mode: string
          effective_on: string
          id: string
          points: number
          reward_mode: string
          strictness: string
          target: number
        }
        Insert: {
          activities: string[]
          bonus: number
          couple_id: string
          created_at?: string
          created_by?: string | null
          earning_mode?: string
          effective_on: string
          id?: string
          points: number
          reward_mode?: string
          strictness?: string
          target: number
        }
        Update: {
          activities?: string[]
          bonus?: number
          couple_id?: string
          created_at?: string
          created_by?: string | null
          earning_mode?: string
          effective_on?: string
          id?: string
          points?: number
          reward_mode?: string
          strictness?: string
          target?: number
        }
        Relationships: [
          {
            foreignKeyName: "heart_rules_couple_id_fkey"
            columns: ["couple_id"]
            isOneToOne: false
            referencedRelation: "couples"
            referencedColumns: ["id"]
          },
        ]
      }
      heart_weeks: {
        Row: {
          completed: number | null
          couple_id: string
          created_at: string
          exempt: number | null
          finalized_at: string | null
          id: string
          owner_id: string
          perfect: boolean | null
          planned: number | null
          rule_id: string
          week_start: string
        }
        Insert: {
          completed?: number | null
          couple_id: string
          created_at?: string
          exempt?: number | null
          finalized_at?: string | null
          id?: string
          owner_id: string
          perfect?: boolean | null
          planned?: number | null
          rule_id: string
          week_start: string
        }
        Update: {
          completed?: number | null
          couple_id?: string
          created_at?: string
          exempt?: number | null
          finalized_at?: string | null
          id?: string
          owner_id?: string
          perfect?: boolean | null
          planned?: number | null
          rule_id?: string
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "heart_weeks_couple_id_fkey"
            columns: ["couple_id"]
            isOneToOne: false
            referencedRelation: "couples"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "heart_weeks_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "heart_rules"
            referencedColumns: ["id"]
          },
        ]
      }
      intelligence_runs: {
        Row: {
          ai_draft: boolean
          clone_id: string | null
          created_at: string
          id: string
          model: string
          module: string
          output: Json
          owner_id: string
          record_ids: string[]
          visibility: string
        }
        Insert: {
          ai_draft?: boolean
          clone_id?: string | null
          created_at?: string
          id?: string
          model?: string
          module: string
          output: Json
          owner_id: string
          record_ids?: string[]
          visibility?: string
        }
        Update: {
          ai_draft?: boolean
          clone_id?: string | null
          created_at?: string
          id?: string
          model?: string
          module?: string
          output?: Json
          owner_id?: string
          record_ids?: string[]
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "intelligence_runs_clone_id_fkey"
            columns: ["clone_id"]
            isOneToOne: false
            referencedRelation: "ai_clones"
            referencedColumns: ["id"]
          },
        ]
      }
      invitations: {
        Row: {
          accepted_at: string | null
          couple_id: string
          created_by: string
          email: string
          expires_at: string
          id: string
          token: string
        }
        Insert: {
          accepted_at?: string | null
          couple_id: string
          created_by: string
          email: string
          expires_at?: string
          id?: string
          token?: string
        }
        Update: {
          accepted_at?: string | null
          couple_id?: string
          created_by?: string
          email?: string
          expires_at?: string
          id?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "invitations_couple_id_fkey"
            columns: ["couple_id"]
            isOneToOne: false
            referencedRelation: "couples"
            referencedColumns: ["id"]
          },
        ]
      }
      members: {
        Row: {
          couple_id: string
          display_name: string
          joined_at: string
          user_id: string
        }
        Insert: {
          couple_id: string
          display_name: string
          joined_at?: string
          user_id: string
        }
        Update: {
          couple_id?: string
          display_name?: string
          joined_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "members_couple_id_fkey"
            columns: ["couple_id"]
            isOneToOne: false
            referencedRelation: "couples"
            referencedColumns: ["id"]
          },
        ]
      }
      memory_artifacts: {
        Row: {
          created_at: string
          id: string
          kind: string
          object_path: string
          owner_id: string
          page_count: number
          sha256: string
          source_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          kind: string
          object_path: string
          owner_id: string
          page_count: number
          sha256: string
          source_id: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          object_path?: string
          owner_id?: string
          page_count?: number
          sha256?: string
          source_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "memory_artifacts_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "memory_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      memory_corrections: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          kind: string
          record_id: string
          revision: number
        }
        Insert: {
          author_id: string
          body: string
          created_at?: string
          id?: string
          kind: string
          record_id: string
          revision?: number
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          kind?: string
          record_id?: string
          revision?: number
        }
        Relationships: [
          {
            foreignKeyName: "memory_corrections_record_id_fkey"
            columns: ["record_id"]
            isOneToOne: false
            referencedRelation: "memory_records"
            referencedColumns: ["id"]
          },
        ]
      }
      memory_records: {
        Row: {
          body: string
          certainty: string
          claim_type: string
          confidence: string | null
          conflict_key: string
          created_at: string
          evidence_kind: string
          id: string
          media_unavailable: boolean
          occurred_on: string | null
          owner_id: string
          page_from: number | null
          page_to: number | null
          people: string[]
          review_status: string
          sensitivity: string
          source_author: string
          source_entry_ids: string[]
          source_id: string
          topics: string[]
          updated_at: string
          visibility: string
        }
        Insert: {
          body: string
          certainty?: string
          claim_type: string
          confidence?: string | null
          conflict_key?: string
          created_at?: string
          evidence_kind?: string
          id?: string
          media_unavailable?: boolean
          occurred_on?: string | null
          owner_id: string
          page_from?: number | null
          page_to?: number | null
          people?: string[]
          review_status?: string
          sensitivity?: string
          source_author?: string
          source_entry_ids?: string[]
          source_id: string
          topics?: string[]
          updated_at?: string
          visibility?: string
        }
        Update: {
          body?: string
          certainty?: string
          claim_type?: string
          confidence?: string | null
          conflict_key?: string
          created_at?: string
          evidence_kind?: string
          id?: string
          media_unavailable?: boolean
          occurred_on?: string | null
          owner_id?: string
          page_from?: number | null
          page_to?: number | null
          people?: string[]
          review_status?: string
          sensitivity?: string
          source_author?: string
          source_entry_ids?: string[]
          source_id?: string
          topics?: string[]
          updated_at?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "memory_records_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "memory_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      memory_sources: {
        Row: {
          artifact_status: string
          context_role: string
          created_at: string
          id: string
          origin_note: string
          owner_id: string
          page_count: number | null
          period_end: string | null
          period_start: string | null
          perspective: string
          previous_source_id: string | null
          source_kind: string
          supplied_by: string | null
          title: string
          visibility: string
        }
        Insert: {
          artifact_status?: string
          context_role?: string
          created_at?: string
          id?: string
          origin_note?: string
          owner_id: string
          page_count?: number | null
          period_end?: string | null
          period_start?: string | null
          perspective?: string
          previous_source_id?: string | null
          source_kind?: string
          supplied_by?: string | null
          title: string
          visibility?: string
        }
        Update: {
          artifact_status?: string
          context_role?: string
          created_at?: string
          id?: string
          origin_note?: string
          owner_id?: string
          page_count?: number | null
          period_end?: string | null
          period_start?: string | null
          perspective?: string
          previous_source_id?: string | null
          source_kind?: string
          supplied_by?: string | null
          title?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "memory_sources_previous_source_id_fkey"
            columns: ["previous_source_id"]
            isOneToOne: false
            referencedRelation: "memory_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      push_config: {
        Row: {
          created_at: string
          id: number
          vapid_private: string
          vapid_public: string
        }
        Insert: {
          created_at?: string
          id: number
          vapid_private: string
          vapid_public: string
        }
        Update: {
          created_at?: string
          id?: number
          vapid_private?: string
          vapid_public?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          updated_at: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          updated_at?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          updated_at?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          bio: string
          created_at: string
          display_name: string
          id: string
        }
        Insert: {
          bio?: string
          created_at?: string
          display_name?: string
          id: string
        }
        Update: {
          bio?: string
          created_at?: string
          display_name?: string
          id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      genesis_consented: { Args: { who: string }; Returns: boolean }
      genesis_create_pair: { Args: { pair_name: string }; Returns: string }
      genesis_delete_data: { Args: never; Returns: undefined }
      genesis_duel: {
        Args: { action_name: string; duel_id?: string; text_value?: string }
        Returns: string
      }
      genesis_heart_action: {
        Args: { input?: Json; operation: string; request_uuid: string }
        Returns: string
      }
      genesis_heart_ready: {
        Args: { pair: string; who: string }
        Returns: boolean
      }
      genesis_import_archive: {
        Args: {
          artifacts: Json
          previous_uuid?: string
          records: Json
          source_uuid: string
          working: boolean
        }
        Returns: string
      }
      genesis_import_archive_package: {
        Args: {
          artifacts: Json
          previous_uuid?: string
          records: Json
          source_uuid: string
          working: boolean
        }
        Returns: string
      }
      genesis_invite: { Args: { partner_email: string }; Returns: string }
      genesis_join: { Args: { invite_token: string }; Returns: string }
      genesis_learning_ready: { Args: never; Returns: boolean }
      genesis_log_security_event: {
        Args: { event_kind: string }
        Returns: undefined
      }
      genesis_member: { Args: { pair: string; who: string }; Returns: boolean }
      genesis_save_chat_insights: {
        Args: { insights: Json; source_uuid: string }
        Returns: string
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const