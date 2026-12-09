export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      assets: {
        Row: {
          archived_at: string | null
          code: string
          commissioned_at: string | null
          created_at: string
          criticality: string
          id: string
          location_id: string
          model: string | null
          name: string
          serial: string | null
          status: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          code: string
          commissioned_at?: string | null
          created_at?: string
          criticality: string
          id?: string
          location_id: string
          model?: string | null
          name: string
          serial?: string | null
          status: string
          workspace_id: string
        }
        Update: {
          archived_at?: string | null
          code?: string
          commissioned_at?: string | null
          created_at?: string
          criticality?: string
          id?: string
          location_id?: string
          model?: string | null
          name?: string
          serial?: string | null
          status?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assets_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assets_workspace_id_location_id_fkey"
            columns: ["workspace_id", "location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      checklist_items: {
        Row: {
          created_at: string
          done_at: string | null
          done_by: string | null
          id: string
          label: string
          position: number
          required: boolean
          work_order_id: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          done_at?: string | null
          done_by?: string | null
          id?: string
          label: string
          position: number
          required?: boolean
          work_order_id: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          done_at?: string | null
          done_by?: string | null
          id?: string
          label?: string
          position?: number
          required?: boolean
          work_order_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "checklist_items_workspace_id_done_by_fkey"
            columns: ["workspace_id", "done_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["workspace_id", "user_id"]
          },
          {
            foreignKeyName: "checklist_items_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checklist_items_workspace_id_work_order_id_fkey"
            columns: ["workspace_id", "work_order_id"]
            isOneToOne: false
            referencedRelation: "work_orders"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      downtime_coverage: {
        Row: {
          asset_id: string
          confirmed_by: string
          created_at: string
          ended_at: string
          id: string
          started_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          asset_id: string
          confirmed_by: string
          created_at?: string
          ended_at: string
          id?: string
          started_at: string
          workspace_id: string
        }
        Update: {
          asset_id?: string
          confirmed_by?: string
          created_at?: string
          ended_at?: string
          id?: string
          started_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "downtime_coverage_workspace_id_asset_id_fkey"
            columns: ["workspace_id", "asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "downtime_coverage_workspace_id_confirmed_by_fkey"
            columns: ["workspace_id", "confirmed_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["workspace_id", "user_id"]
          },
          {
            foreignKeyName: "downtime_coverage_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      downtime_events: {
        Row: {
          asset_id: string
          created_at: string
          ended_at: string | null
          id: string
          reason: string
          started_at: string
          work_order_id: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          asset_id: string
          created_at?: string
          ended_at?: string | null
          id?: string
          reason: string
          started_at: string
          work_order_id?: string | null
          workspace_id: string
        }
        Update: {
          asset_id?: string
          created_at?: string
          ended_at?: string | null
          id?: string
          reason?: string
          started_at?: string
          work_order_id?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "downtime_events_workspace_id_asset_id_fkey"
            columns: ["workspace_id", "asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "downtime_events_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "downtime_events_workspace_id_work_order_id_asset_id_fkey"
            columns: ["workspace_id", "work_order_id", "asset_id"]
            isOneToOne: false
            referencedRelation: "work_orders"
            referencedColumns: ["workspace_id", "id", "asset_id"]
          },
        ]
      }
      locations: {
        Row: {
          archived_at: string | null
          code: string
          created_at: string
          id: string
          name: string
          parent_id: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          code: string
          created_at?: string
          id?: string
          name: string
          parent_id?: string | null
          workspace_id: string
        }
        Update: {
          archived_at?: string | null
          code?: string
          created_at?: string
          id?: string
          name?: string
          parent_id?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "locations_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "locations_workspace_id_parent_id_fkey"
            columns: ["workspace_id", "parent_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      membership_changes: {
        Row: {
          active: boolean
          actor_id: string
          created_at: string
          id: string
          member_id: string
          previous_active: boolean | null
          previous_role: Database["public"]["Enums"]["workspace_role"] | null
          role: Database["public"]["Enums"]["workspace_role"]
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          active: boolean
          actor_id: string
          created_at?: string
          id?: string
          member_id: string
          previous_active?: boolean | null
          previous_role?: Database["public"]["Enums"]["workspace_role"] | null
          role: Database["public"]["Enums"]["workspace_role"]
          workspace_id: string
        }
        Update: {
          active?: boolean
          actor_id?: string
          created_at?: string
          id?: string
          member_id?: string
          previous_active?: boolean | null
          previous_role?: Database["public"]["Enums"]["workspace_role"] | null
          role?: Database["public"]["Enums"]["workspace_role"]
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "membership_changes_workspace_id_actor_id_fkey"
            columns: ["workspace_id", "actor_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["workspace_id", "user_id"]
          },
          {
            foreignKeyName: "membership_changes_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "membership_changes_workspace_id_member_id_fkey"
            columns: ["workspace_id", "member_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["workspace_id", "user_id"]
          },
        ]
      }
      memberships: {
        Row: {
          active: boolean
          created_at: string
          revision: number
          role: Database["public"]["Enums"]["workspace_role"]
          user_id: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          revision?: number
          role: Database["public"]["Enums"]["workspace_role"]
          user_id: string
          workspace_id: string
        }
        Update: {
          active?: boolean
          created_at?: string
          revision?: number
          role?: Database["public"]["Enums"]["workspace_role"]
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "memberships_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "memberships_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      parts: {
        Row: {
          archived_at: string | null
          code: string
          created_at: string
          id: string
          low_stock: boolean | null
          name: string
          on_hand: number
          reorder_point: number
          unit: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          code: string
          created_at?: string
          id?: string
          low_stock?: never
          name: string
          on_hand?: number
          reorder_point?: number
          unit: string
          workspace_id: string
        }
        Update: {
          archived_at?: string | null
          code?: string
          created_at?: string
          id?: string
          low_stock?: never
          name?: string
          on_hand?: number
          reorder_point?: number
          unit?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "parts_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      pm_generation_runs: {
        Row: {
          actor_id: string
          already_generated: number
          blocked_plans: number
          created_at: string
          generated: number
          id: string
          remaining: number
          through_date: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          already_generated: number
          blocked_plans: number
          created_at?: string
          generated: number
          id?: string
          remaining: number
          through_date: string
          workspace_id: string
        }
        Update: {
          actor_id?: string
          already_generated?: number
          blocked_plans?: number
          created_at?: string
          generated?: number
          id?: string
          remaining?: number
          through_date?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pm_generation_runs_workspace_id_actor_id_fkey"
            columns: ["workspace_id", "actor_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["workspace_id", "user_id"]
          },
          {
            foreignKeyName: "pm_generation_runs_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      pm_plans: {
        Row: {
          active: boolean
          asset_id: string
          assignee_id: string | null
          checklist_template: NonNullable<Json>
          created_at: string
          id: string
          interval_days: number
          next_due_at: string
          revision: number
          title: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          asset_id: string
          assignee_id?: string | null
          checklist_template?: NonNullable<Json>
          created_at?: string
          id?: string
          interval_days: number
          next_due_at: string
          revision?: number
          title: string
          workspace_id: string
        }
        Update: {
          active?: boolean
          asset_id?: string
          assignee_id?: string | null
          checklist_template?: NonNullable<Json>
          created_at?: string
          id?: string
          interval_days?: number
          next_due_at?: string
          revision?: number
          title?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pm_plans_workspace_id_asset_id_fkey"
            columns: ["workspace_id", "asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "pm_plans_workspace_id_assignee_id_fkey"
            columns: ["workspace_id", "assignee_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["workspace_id", "user_id"]
          },
          {
            foreignKeyName: "pm_plans_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name: string
          user_id: string
        }
        Update: {
          created_at?: string
          display_name?: string
          user_id?: string
        }
        Relationships: []
      }
      stock_movements: {
        Row: {
          actor_id: string
          balance_after: number | null
          created_at: string
          delta: number
          id: string
          idempotency_key: string
          kind: string
          part_id: string
          reason: string
          work_order_id: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          balance_after?: number | null
          created_at?: string
          delta: number
          id?: string
          idempotency_key: string
          kind?: string
          part_id: string
          reason: string
          work_order_id?: string | null
          workspace_id: string
        }
        Update: {
          actor_id?: string
          balance_after?: number | null
          created_at?: string
          delta?: number
          id?: string
          idempotency_key?: string
          kind?: string
          part_id?: string
          reason?: string
          work_order_id?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_workspace_id_actor_id_fkey"
            columns: ["workspace_id", "actor_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["workspace_id", "user_id"]
          },
          {
            foreignKeyName: "stock_movements_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_workspace_id_part_id_fkey"
            columns: ["workspace_id", "part_id"]
            isOneToOne: false
            referencedRelation: "parts"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "stock_movements_workspace_id_work_order_id_fkey"
            columns: ["workspace_id", "work_order_id"]
            isOneToOne: false
            referencedRelation: "work_orders"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      work_order_events: {
        Row: {
          actor_id: string
          created_at: string
          event_type: string
          from_status: Database["public"]["Enums"]["work_order_status"] | null
          id: string
          note: string | null
          order_id: string
          to_status: Database["public"]["Enums"]["work_order_status"] | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          event_type: string
          from_status?: Database["public"]["Enums"]["work_order_status"] | null
          id?: string
          note?: string | null
          order_id: string
          to_status?: Database["public"]["Enums"]["work_order_status"] | null
          workspace_id: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          event_type?: string
          from_status?: Database["public"]["Enums"]["work_order_status"] | null
          id?: string
          note?: string | null
          order_id?: string
          to_status?: Database["public"]["Enums"]["work_order_status"] | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_order_events_workspace_id_actor_id_fkey"
            columns: ["workspace_id", "actor_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["workspace_id", "user_id"]
          },
          {
            foreignKeyName: "work_order_events_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_order_events_workspace_id_order_id_fkey"
            columns: ["workspace_id", "order_id"]
            isOneToOne: false
            referencedRelation: "work_orders"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      work_orders: {
        Row: {
          asset_id: string
          assignee_id: string | null
          code: string
          completed_at: string | null
          created_at: string
          created_by: string
          description: string | null
          due_at: string | null
          id: string
          pm_plan_id: string | null
          priority: Database["public"]["Enums"]["work_order_priority"]
          revision: number
          scheduled_for: string | null
          started_at: string | null
          status: Database["public"]["Enums"]["work_order_status"]
          submitted_at: string | null
          title: string
          type: Database["public"]["Enums"]["work_order_type"]
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          asset_id: string
          assignee_id?: string | null
          code: string
          completed_at?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          due_at?: string | null
          id?: string
          pm_plan_id?: string | null
          priority: Database["public"]["Enums"]["work_order_priority"]
          revision?: number
          scheduled_for?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["work_order_status"]
          submitted_at?: string | null
          title: string
          type: Database["public"]["Enums"]["work_order_type"]
          workspace_id: string
        }
        Update: {
          asset_id?: string
          assignee_id?: string | null
          code?: string
          completed_at?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          due_at?: string | null
          id?: string
          pm_plan_id?: string | null
          priority?: Database["public"]["Enums"]["work_order_priority"]
          revision?: number
          scheduled_for?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["work_order_status"]
          submitted_at?: string | null
          title?: string
          type?: Database["public"]["Enums"]["work_order_type"]
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_orders_workspace_id_asset_id_fkey"
            columns: ["workspace_id", "asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "work_orders_workspace_id_assignee_id_fkey"
            columns: ["workspace_id", "assignee_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["workspace_id", "user_id"]
          },
          {
            foreignKeyName: "work_orders_workspace_id_created_by_fkey"
            columns: ["workspace_id", "created_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["workspace_id", "user_id"]
          },
          {
            foreignKeyName: "work_orders_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_orders_workspace_id_pm_plan_id_asset_id_fkey"
            columns: ["workspace_id", "pm_plan_id", "asset_id"]
            isOneToOne: false
            referencedRelation: "pm_plans"
            referencedColumns: ["workspace_id", "id", "asset_id"]
          },
        ]
      }
      workspaces: {
        Row: {
          created_at: string
          id: string
          name: string
          timezone: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          timezone?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          timezone?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_existing_workspace_member: {
        Args: {
          account_email: string
          initial_name: string
          next_role: Database["public"]["Enums"]["workspace_role"]
          target_workspace: string
        }
        Returns: string
      }
      add_work_order_checklist: {
        Args: {
          expected: number
          is_required: boolean
          item_label: string
          target: string
        }
        Returns: undefined
      }
      archive_inventory_part: {
        Args: { target: string; target_workspace: string }
        Returns: undefined
      }
      change_workspace_member: {
        Args: {
          expected: number
          next_active: boolean
          next_role: Database["public"]["Enums"]["workspace_role"]
          target_member: string
          target_workspace: string
        }
        Returns: undefined
      }
      close_downtime: {
        Args: {
          finished: string
          target_asset: string
          target_event: string
          target_workspace: string
        }
        Returns: undefined
      }
      generate_due_pm: { Args: { target_workspace: string }; Returns: string }
      operational_metrics: {
        Args: {
          from_day: string
          snapshot_at?: string
          target_asset?: string
          target_location?: string
          target_workspace: string
          to_day: string
        }
        Returns: Json
      }
      record_downtime: {
        Args: {
          began: string
          confirm_coverage?: boolean
          explanation?: string
          finished?: string
          linked_order?: string
          target_asset: string
          target_workspace: string
        }
        Returns: string
      }
      record_stock_movement: {
        Args: {
          movement_kind: string
          movement_reason: string
          quantity_text: string
          request_key: string
          target_order?: string
          target_part: string
          target_workspace: string
        }
        Returns: string
      }
      save_inventory_part: {
        Args: { details: Json; target?: string; target_workspace: string }
        Returns: string
      }
      save_pm_plan: {
        Args: {
          details: Json
          expected?: number
          target?: string
          target_workspace: string
        }
        Returns: string
      }
      save_profile_name: {
        Args: { new_name: string; target_workspace: string }
        Returns: undefined
      }
      save_work_order: {
        Args: {
          details: Json
          expected?: number
          target?: string
          target_workspace: string
        }
        Returns: string
      }
      save_workspace_settings: {
        Args: {
          new_name: string
          new_timezone: string
          target_workspace: string
        }
        Returns: undefined
      }
      set_work_order_checklist: {
        Args: {
          checklist_item: string
          done: boolean
          expected: number
          target: string
        }
        Returns: undefined
      }
      team_workload: {
        Args: { target_workspace: string }
        Returns: {
          assignee_id: string
          total: number
        }[]
      }
      transition_work_order: {
        Args: {
          expected: number
          next_status: Database["public"]["Enums"]["work_order_status"]
          reason?: string
          target: string
        }
        Returns: undefined
      }
      workspace_local_time: {
        Args: { local_value: string; target_workspace: string }
        Returns: string
      }
    }
    Enums: {
      work_order_priority: "low" | "medium" | "high" | "urgent"
      work_order_status:
        | "open"
        | "in_progress"
        | "on_hold"
        | "review"
        | "completed"
        | "cancelled"
      work_order_type: "corrective" | "preventive" | "inspection"
      workspace_role: "admin" | "supervisor" | "technician"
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
      work_order_priority: ["low", "medium", "high", "urgent"],
      work_order_status: [
        "open",
        "in_progress",
        "on_hold",
        "review",
        "completed",
        "cancelled",
      ],
      work_order_type: ["corrective", "preventive", "inspection"],
      workspace_role: ["admin", "supervisor", "technician"],
    },
  },
} as const
