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
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      analytics_daily_totals: {
        Row: {
          avg_duration_seconds: number
          bounce_rate: number
          created_at: string
          day: string
          page_views: number
          source: string
          views_per_visit: number
          visitors: number
        }
        ComputedFields: never
        Insert: {
          avg_duration_seconds?: number
          bounce_rate?: number
          created_at?: string
          day: string
          page_views?: number
          source?: string
          views_per_visit?: number
          visitors?: number
        }
        Update: {
          avg_duration_seconds?: number
          bounce_rate?: number
          created_at?: string
          day?: string
          page_views?: number
          source?: string
          views_per_visit?: number
          visitors?: number
        }
        Relationships: []
      }
      analytics_page_views: {
        Row: {
          city: string | null
          country: string | null
          created_at: string
          device_type: string | null
          id: string
          is_authenticated: boolean
          path: string
          referrer: string | null
          session_id: string
          tenant_id: string | null
          visitor_id: string
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          country?: string | null
          created_at?: string
          device_type?: string | null
          id?: string
          is_authenticated?: boolean
          path: string
          referrer?: string | null
          session_id: string
          tenant_id?: string | null
          visitor_id: string
        }
        Update: {
          city?: string | null
          country?: string | null
          created_at?: string
          device_type?: string | null
          id?: string
          is_authenticated?: boolean
          path?: string
          referrer?: string | null
          session_id?: string
          tenant_id?: string | null
          visitor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "analytics_page_views_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      analytics_reference_lists: {
        Row: {
          created_at: string
          id: string
          kind: string
          label: string
          period_end: string | null
          period_start: string | null
          source: string
          value: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: string
          label: string
          period_end?: string | null
          period_start?: string | null
          source?: string
          value?: number
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          label?: string
          period_end?: string | null
          period_start?: string | null
          source?: string
          value?: number
        }
        Relationships: []
      }
      announcement_reactions: {
        Row: {
          announcement_id: string
          created_at: string
          id: string
          reaction: string
          tenant_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          announcement_id: string
          created_at?: string
          id?: string
          reaction?: string
          tenant_id?: string | null
          user_id: string
        }
        Update: {
          announcement_id?: string
          created_at?: string
          id?: string
          reaction?: string
          tenant_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcement_reactions_announcement_id_fkey"
            columns: ["announcement_id"]
            isOneToOne: false
            referencedRelation: "announcements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "announcement_reactions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      announcements: {
        Row: {
          category: string | null
          content: string
          created_at: string
          created_by: string | null
          expiry_date: string | null
          id: string
          is_published: boolean | null
          publish_date: string | null
          target_audience: string | null
          tenant_id: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          content: string
          created_at?: string
          created_by?: string | null
          expiry_date?: string | null
          id?: string
          is_published?: boolean | null
          publish_date?: string | null
          target_audience?: string | null
          tenant_id?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          category?: string | null
          content?: string
          created_at?: string
          created_by?: string | null
          expiry_date?: string | null
          id?: string
          is_published?: boolean | null
          publish_date?: string | null
          target_audience?: string | null
          tenant_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcements_created_by_profiles_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "announcements_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      app_feedback: {
        Row: {
          acknowledged_at: string | null
          acknowledged_by: string | null
          admin_response: string | null
          comment: string | null
          created_at: string
          id: string
          rating: number
          tenant_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          acknowledged_at?: string | null
          acknowledged_by?: string | null
          admin_response?: string | null
          comment?: string | null
          created_at?: string
          id?: string
          rating: number
          tenant_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          acknowledged_at?: string | null
          acknowledged_by?: string | null
          admin_response?: string | null
          comment?: string | null
          created_at?: string
          id?: string
          rating?: number
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_feedback_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      app_settings: {
        Row: {
          id: string
          key: string
          tenant_id: string | null
          updated_at: string
          updated_by: string | null
          value: Json | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          key: string
          tenant_id?: string | null
          updated_at?: string
          updated_by?: string | null
          value?: Json | null
        }
        Update: {
          id?: string
          key?: string
          tenant_id?: string | null
          updated_at?: string
          updated_by?: string | null
          value?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "app_settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_records: {
        Row: {
          check_in_method: string | null
          checked_in_at: string | null
          created_at: string
          id: string
          member_id: string
          session_id: string
          tenant_id: string | null
        }
        ComputedFields: never
        Insert: {
          check_in_method?: string | null
          checked_in_at?: string | null
          created_at?: string
          id?: string
          member_id: string
          session_id: string
          tenant_id?: string | null
        }
        Update: {
          check_in_method?: string | null
          checked_in_at?: string | null
          created_at?: string
          id?: string
          member_id?: string
          session_id?: string
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "attendance_records_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_records_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "attendance_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_records_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_session_reports: {
        Row: {
          notes: string
          session_id: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          notes: string
          session_id: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          notes?: string
          session_id?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_session_reports_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: true
            referencedRelation: "attendance_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_session_reports_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_sessions: {
        Row: {
          created_at: string
          created_by: string | null
          female_count: number
          id: string
          male_count: number
          notes: string | null
          report_saved: boolean
          session_date: string
          session_type: Database["public"]["Enums"]["session_type"]
          status: string
          tenant_id: string | null
          title: string | null
          total_count: number
          unit: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          female_count?: number
          id?: string
          male_count?: number
          notes?: string | null
          report_saved?: boolean
          session_date: string
          session_type: Database["public"]["Enums"]["session_type"]
          status?: string
          tenant_id?: string | null
          title?: string | null
          total_count?: number
          unit?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          female_count?: number
          id?: string
          male_count?: number
          notes?: string | null
          report_saved?: boolean
          session_date?: string
          session_type?: Database["public"]["Enums"]["session_type"]
          status?: string
          tenant_id?: string | null
          title?: string | null
          total_count?: number
          unit?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_sessions_created_by_profiles_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "attendance_sessions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          created_at: string
          details: Json | null
          entity_id: string | null
          entity_type: string
          id: string
          tenant_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          details?: Json | null
          entity_id?: string | null
          entity_type: string
          id?: string
          tenant_id?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          details?: Json | null
          entity_id?: string | null
          entity_type?: string
          id?: string
          tenant_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      birthday_message_log: {
        Row: {
          channel: string
          created_at: string
          error: string | null
          id: string
          member_id: string
          sent_on: string
          status: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          channel: string
          created_at?: string
          error?: string | null
          id?: string
          member_id: string
          sent_on?: string
          status?: string
          tenant_id: string
        }
        Update: {
          channel?: string
          created_at?: string
          error?: string | null
          id?: string
          member_id?: string
          sent_on?: string
          status?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "birthday_message_log_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "birthday_message_log_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      birthday_message_settings: {
        Row: {
          channels: string[]
          created_at: string
          email_body: string
          email_subject: string
          enabled: boolean
          in_app_template: string
          send_hour_local: number
          sms_template: string
          tenant_id: string
          updated_at: string
          updated_by: string | null
          whatsapp_template: string
        }
        ComputedFields: never
        Insert: {
          channels?: string[]
          created_at?: string
          email_body?: string
          email_subject?: string
          enabled?: boolean
          in_app_template?: string
          send_hour_local?: number
          sms_template?: string
          tenant_id: string
          updated_at?: string
          updated_by?: string | null
          whatsapp_template?: string
        }
        Update: {
          channels?: string[]
          created_at?: string
          email_body?: string
          email_subject?: string
          enabled?: boolean
          in_app_template?: string
          send_hour_local?: number
          sms_template?: string
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
          whatsapp_template?: string
        }
        Relationships: [
          {
            foreignKeyName: "birthday_message_settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      books_of_the_month: {
        Row: {
          author: string
          cover_image_url: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_active: boolean
          month: string
          purchase_url: string | null
          tenant_id: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          author: string
          cover_image_url?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          month: string
          purchase_url?: string | null
          tenant_id?: string | null
          title: string
        }
        Update: {
          author?: string
          cover_image_url?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          month?: string
          purchase_url?: string | null
          tenant_id?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "books_of_the_month_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      call_log: {
        Row: {
          billable_minutes: number | null
          call_type: string | null
          caller_id: string | null
          created_at: string
          delivery_status: string | null
          delivery_updated_at: string | null
          duration_seconds: number | null
          id: string
          member_id: string | null
          notes: string | null
          provider: string | null
          provider_call_id: string | null
          recipient_phone: string
          reference_id: string | null
          reference_type: string | null
          status: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          billable_minutes?: number | null
          call_type?: string | null
          caller_id?: string | null
          created_at?: string
          delivery_status?: string | null
          delivery_updated_at?: string | null
          duration_seconds?: number | null
          id?: string
          member_id?: string | null
          notes?: string | null
          provider?: string | null
          provider_call_id?: string | null
          recipient_phone: string
          reference_id?: string | null
          reference_type?: string | null
          status?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          billable_minutes?: number | null
          call_type?: string | null
          caller_id?: string | null
          created_at?: string
          delivery_status?: string | null
          delivery_updated_at?: string | null
          duration_seconds?: number | null
          id?: string
          member_id?: string | null
          notes?: string | null
          provider?: string | null
          provider_call_id?: string | null
          recipient_phone?: string
          reference_id?: string | null
          reference_type?: string | null
          status?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "call_log_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "call_log_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      call_minute_alerts: {
        Row: {
          created_at: string
          delivered_at: string | null
          id: string
          kind: string
          minutes_left: number
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          delivered_at?: string | null
          id?: string
          kind: string
          minutes_left: number
          tenant_id: string
        }
        Update: {
          created_at?: string
          delivered_at?: string | null
          id?: string
          kind?: string
          minutes_left?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "call_minute_alerts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      call_minute_topups: {
        Row: {
          amount: number
          confirmed_by: string | null
          created_at: string
          created_by: string | null
          currency: string
          id: string
          method: string
          minutes: number
          paid_at: string | null
          reference: string | null
          reversed_units: number
          status: string
          stripe_session_id: string | null
          tenant_id: string
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          amount?: number
          confirmed_by?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          method?: string
          minutes: number
          paid_at?: string | null
          reference?: string | null
          reversed_units?: number
          status?: string
          stripe_session_id?: string | null
          tenant_id: string
          unit_price?: number
        }
        Update: {
          amount?: number
          confirmed_by?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          method?: string
          minutes?: number
          paid_at?: string | null
          reference?: string | null
          reversed_units?: number
          status?: string
          stripe_session_id?: string | null
          tenant_id?: string
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "call_minute_topups_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      certificate_templates: {
        Row: {
          accent_color: string
          background_color: string
          background_image_url: string | null
          centre_name: string | null
          church_name: string
          created_at: string
          crest_image_url: string | null
          custom_message: string | null
          dean_signature_url: string | null
          id: string
          logo_url: string | null
          name_color: string | null
          signatory_name: string
          signatory_title: string
          tenant_id: string
          text_color: string | null
          text_positions: Json | null
          training_type: string
          updated_at: string
          wofbi_logo_url: string | null
        }
        ComputedFields: never
        Insert: {
          accent_color?: string
          background_color?: string
          background_image_url?: string | null
          centre_name?: string | null
          church_name?: string
          created_at?: string
          crest_image_url?: string | null
          custom_message?: string | null
          dean_signature_url?: string | null
          id?: string
          logo_url?: string | null
          name_color?: string | null
          signatory_name?: string
          signatory_title?: string
          tenant_id: string
          text_color?: string | null
          text_positions?: Json | null
          training_type: string
          updated_at?: string
          wofbi_logo_url?: string | null
        }
        Update: {
          accent_color?: string
          background_color?: string
          background_image_url?: string | null
          centre_name?: string | null
          church_name?: string
          created_at?: string
          crest_image_url?: string | null
          custom_message?: string | null
          dean_signature_url?: string | null
          id?: string
          logo_url?: string | null
          name_color?: string | null
          signatory_name?: string
          signatory_title?: string
          tenant_id?: string
          text_color?: string | null
          text_positions?: Json | null
          training_type?: string
          updated_at?: string
          wofbi_logo_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "certificate_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      child_checkins: {
        Row: {
          child_id: string
          created_at: string
          dropoff_at: string
          dropoff_parent_member_id: string
          dropoff_worker_user_id: string
          failed_release_attempts: number
          id: string
          notes: string | null
          override_reason: string | null
          pickup_adult_member_id: string | null
          pickup_at: string | null
          pickup_delegation_id: string | null
          pickup_method: string | null
          pickup_worker_user_id: string | null
          pin_code_hash: string
          release_locked_until: string | null
          service_date: string
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          child_id: string
          created_at?: string
          dropoff_at?: string
          dropoff_parent_member_id: string
          dropoff_worker_user_id: string
          failed_release_attempts?: number
          id?: string
          notes?: string | null
          override_reason?: string | null
          pickup_adult_member_id?: string | null
          pickup_at?: string | null
          pickup_delegation_id?: string | null
          pickup_method?: string | null
          pickup_worker_user_id?: string | null
          pin_code_hash: string
          release_locked_until?: string | null
          service_date?: string
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          child_id?: string
          created_at?: string
          dropoff_at?: string
          dropoff_parent_member_id?: string
          dropoff_worker_user_id?: string
          failed_release_attempts?: number
          id?: string
          notes?: string | null
          override_reason?: string | null
          pickup_adult_member_id?: string | null
          pickup_at?: string | null
          pickup_delegation_id?: string | null
          pickup_method?: string | null
          pickup_worker_user_id?: string | null
          pin_code_hash?: string
          release_locked_until?: string | null
          service_date?: string
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "child_checkins_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "child_checkins_dropoff_parent_member_id_fkey"
            columns: ["dropoff_parent_member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "child_checkins_pickup_adult_member_id_fkey"
            columns: ["pickup_adult_member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "child_checkins_pickup_delegation_id_fkey"
            columns: ["pickup_delegation_id"]
            isOneToOne: false
            referencedRelation: "child_pickup_delegations"
            referencedColumns: ["id"]
          },
        ]
      }
      child_code_keys: {
        Row: {
          created_at: string
          id: boolean
          key: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: boolean
          key: string
        }
        Update: {
          created_at?: string
          id?: boolean
          key?: string
        }
        Relationships: []
      }
      child_guardians: {
        Row: {
          can_pickup: boolean
          child_id: string
          created_at: string
          id: string
          member_id: string
          relationship: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          can_pickup?: boolean
          child_id: string
          created_at?: string
          id?: string
          member_id: string
          relationship?: string | null
          tenant_id: string
        }
        Update: {
          can_pickup?: boolean
          child_id?: string
          created_at?: string
          id?: string
          member_id?: string
          relationship?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "child_guardians_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "child_guardians_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      child_pickup_delegations: {
        Row: {
          child_id: string
          code_hash: string
          created_at: string
          delegate_name: string
          delegate_phone: string | null
          expires_at: string
          id: string
          issued_by_member_id: string
          tenant_id: string
          used_at: string | null
          used_by_worker_user_id: string | null
          valid_on: string
        }
        ComputedFields: never
        Insert: {
          child_id: string
          code_hash: string
          created_at?: string
          delegate_name: string
          delegate_phone?: string | null
          expires_at: string
          id?: string
          issued_by_member_id: string
          tenant_id: string
          used_at?: string | null
          used_by_worker_user_id?: string | null
          valid_on: string
        }
        Update: {
          child_id?: string
          code_hash?: string
          created_at?: string
          delegate_name?: string
          delegate_phone?: string | null
          expires_at?: string
          id?: string
          issued_by_member_id?: string
          tenant_id?: string
          used_at?: string | null
          used_by_worker_user_id?: string | null
          valid_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "child_pickup_delegations_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "child_pickup_delegations_issued_by_member_id_fkey"
            columns: ["issued_by_member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      children: {
        Row: {
          age_group: string | null
          allergies: string | null
          archived_at: string | null
          consent_medical_emergency: boolean
          consent_notes: string | null
          consent_pastoral_contact: boolean
          consent_photos: boolean
          created_at: string
          date_of_birth: string | null
          first_name: string
          gender: string | null
          id: string
          is_active: boolean
          last_name: string
          medical_notes: string | null
          notes: string | null
          parent_consent_at: string | null
          parent_consent_given_by: string | null
          parent_consent_ip_hash: string | null
          parental_consent_at: string | null
          parental_consent_by: string | null
          parental_consent_given: boolean
          photo_url: string | null
          primary_guardian_member_id: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          age_group?: string | null
          allergies?: string | null
          archived_at?: string | null
          consent_medical_emergency?: boolean
          consent_notes?: string | null
          consent_pastoral_contact?: boolean
          consent_photos?: boolean
          created_at?: string
          date_of_birth?: string | null
          first_name: string
          gender?: string | null
          id?: string
          is_active?: boolean
          last_name: string
          medical_notes?: string | null
          notes?: string | null
          parent_consent_at?: string | null
          parent_consent_given_by?: string | null
          parent_consent_ip_hash?: string | null
          parental_consent_at?: string | null
          parental_consent_by?: string | null
          parental_consent_given?: boolean
          photo_url?: string | null
          primary_guardian_member_id: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          age_group?: string | null
          allergies?: string | null
          archived_at?: string | null
          consent_medical_emergency?: boolean
          consent_notes?: string | null
          consent_pastoral_contact?: boolean
          consent_photos?: boolean
          created_at?: string
          date_of_birth?: string | null
          first_name?: string
          gender?: string | null
          id?: string
          is_active?: boolean
          last_name?: string
          medical_notes?: string | null
          notes?: string | null
          parent_consent_at?: string | null
          parent_consent_given_by?: string | null
          parent_consent_ip_hash?: string | null
          parental_consent_at?: string | null
          parental_consent_by?: string | null
          parental_consent_given?: boolean
          photo_url?: string | null
          primary_guardian_member_id?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "children_parent_consent_given_by_fkey"
            columns: ["parent_consent_given_by"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "children_parental_consent_by_fkey"
            columns: ["parental_consent_by"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "children_primary_guardian_member_id_fkey"
            columns: ["primary_guardian_member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      church_attendance_reports: {
        Row: {
          adult_female: number
          adult_male: number
          cars: number
          children: number
          converts: number
          created_at: string
          first_timers: number
          id: string
          notes: string | null
          recorded_by: string | null
          service_date: string
          service_type: string
          teens: number
          tenant_id: string | null
          testimonies: number
          title: string | null
          total_attendance: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          adult_female?: number
          adult_male?: number
          cars?: number
          children?: number
          converts?: number
          created_at?: string
          first_timers?: number
          id?: string
          notes?: string | null
          recorded_by?: string | null
          service_date: string
          service_type?: string
          teens?: number
          tenant_id?: string | null
          testimonies?: number
          title?: string | null
          total_attendance?: number
          updated_at?: string
        }
        Update: {
          adult_female?: number
          adult_male?: number
          cars?: number
          children?: number
          converts?: number
          created_at?: string
          first_timers?: number
          id?: string
          notes?: string | null
          recorded_by?: string | null
          service_date?: string
          service_type?: string
          teens?: number
          tenant_id?: string | null
          testimonies?: number
          title?: string | null
          total_attendance?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "church_attendance_reports_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      church_units: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "church_units_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      consent_events: {
        Row: {
          consent_type: string
          granted: boolean
          id: string
          ip_hash: string | null
          member_id: string | null
          occurred_at: string
          source: string
          tenant_id: string | null
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          consent_type: string
          granted: boolean
          id?: string
          ip_hash?: string | null
          member_id?: string | null
          occurred_at?: string
          source?: string
          tenant_id?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          consent_type?: string
          granted?: boolean
          id?: string
          ip_hash?: string | null
          member_id?: string | null
          occurred_at?: string
          source?: string
          tenant_id?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "consent_events_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consent_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      contacts: {
        Row: {
          created_at: string
          created_by: string | null
          email: string | null
          first_name: string | null
          id: string
          last_name: string | null
          notes: string | null
          phone: string | null
          source: string
          tags: string[]
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          email?: string | null
          first_name?: string | null
          id?: string
          last_name?: string | null
          notes?: string | null
          phone?: string | null
          source?: string
          tags?: string[]
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          email?: string | null
          first_name?: string | null
          id?: string
          last_name?: string | null
          notes?: string | null
          phone?: string | null
          source?: string
          tags?: string[]
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contacts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      course_registrations: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          course_id: string
          exam_link_sent_at: string | null
          id: string
          member_id: string
          registered_at: string
          registration_email_sent_at: string | null
          registration_origin: string | null
          session_id: string | null
          status: string
          student_number: string | null
          tenant_id: string | null
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          course_id: string
          exam_link_sent_at?: string | null
          id?: string
          member_id: string
          registered_at?: string
          registration_email_sent_at?: string | null
          registration_origin?: string | null
          session_id?: string | null
          status?: string
          student_number?: string | null
          tenant_id?: string | null
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          course_id?: string
          exam_link_sent_at?: string | null
          id?: string
          member_id?: string
          registered_at?: string
          registration_email_sent_at?: string | null
          registration_origin?: string | null
          session_id?: string | null
          status?: string
          student_number?: string | null
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "course_registrations_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "exam_titles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_registrations_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_registrations_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "exam_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_registrations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      data_export_requests: {
        Row: {
          approved_at: string | null
          created_at: string
          downloaded_at: string | null
          expires_at: string | null
          id: string
          member_id: string | null
          reason: string | null
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          tenant_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          created_at?: string
          downloaded_at?: string | null
          expires_at?: string | null
          id?: string
          member_id?: string | null
          reason?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          tenant_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          approved_at?: string | null
          created_at?: string
          downloaded_at?: string | null
          expires_at?: string | null
          id?: string
          member_id?: string | null
          reason?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      documents: {
        Row: {
          created_at: string
          description: string | null
          file_name: string
          file_path: string
          file_size: number | null
          id: string
          mime_type: string | null
          related_id: string | null
          related_table: string | null
          tenant_id: string | null
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          file_name: string
          file_path: string
          file_size?: number | null
          id?: string
          mime_type?: string | null
          related_id?: string | null
          related_table?: string | null
          tenant_id?: string | null
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          description?: string | null
          file_name?: string
          file_path?: string
          file_size?: number | null
          id?: string
          mime_type?: string | null
          related_id?: string | null
          related_table?: string | null
          tenant_id?: string | null
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "documents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      domifort_api_tokens: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          label: string
          last_used_at: string | null
          request_count: number
          revoked_at: string | null
          signing_secret_hash: string
          signing_secret_prefix: string
          token_hash: string
          token_prefix: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          label: string
          last_used_at?: string | null
          request_count?: number
          revoked_at?: string | null
          signing_secret_hash: string
          signing_secret_prefix: string
          token_hash: string
          token_prefix: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          label?: string
          last_used_at?: string | null
          request_count?: number
          revoked_at?: string | null
          signing_secret_hash?: string
          signing_secret_prefix?: string
          token_hash?: string
          token_prefix?: string
        }
        Relationships: []
      }
      domifort_bookings: {
        Row: {
          amount_minor: number | null
          booking_end: string | null
          booking_start: string | null
          created_at: string
          currency: string | null
          customer_email: string | null
          customer_name: string | null
          customer_phone: string | null
          external_ref: string
          id: string
          location: string | null
          payload: NonNullable<Json>
          received_at: string
          service_type: string | null
          source_token_id: string | null
          status: string | null
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_minor?: number | null
          booking_end?: string | null
          booking_start?: string | null
          created_at?: string
          currency?: string | null
          customer_email?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          external_ref: string
          id?: string
          location?: string | null
          payload: NonNullable<Json>
          received_at?: string
          service_type?: string | null
          source_token_id?: string | null
          status?: string | null
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          amount_minor?: number | null
          booking_end?: string | null
          booking_start?: string | null
          created_at?: string
          currency?: string | null
          customer_email?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          external_ref?: string
          id?: string
          location?: string | null
          payload?: NonNullable<Json>
          received_at?: string
          service_type?: string | null
          source_token_id?: string | null
          status?: string | null
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "domifort_bookings_source_token_id_fkey"
            columns: ["source_token_id"]
            isOneToOne: false
            referencedRelation: "domifort_api_tokens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "domifort_bookings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      domifort_ingest_log: {
        Row: {
          auth_valid: boolean
          error: string | null
          external_ref: string | null
          id: string
          ip: string | null
          payload_size: number | null
          received_at: string
          signature_valid: boolean
          status_code: number
          token_id: string | null
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          auth_valid?: boolean
          error?: string | null
          external_ref?: string | null
          id?: string
          ip?: string | null
          payload_size?: number | null
          received_at?: string
          signature_valid?: boolean
          status_code: number
          token_id?: string | null
          user_agent?: string | null
        }
        Update: {
          auth_valid?: boolean
          error?: string | null
          external_ref?: string | null
          id?: string
          ip?: string | null
          payload_size?: number | null
          received_at?: string
          signature_valid?: boolean
          status_code?: number
          token_id?: string | null
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "domifort_ingest_log_token_id_fkey"
            columns: ["token_id"]
            isOneToOne: false
            referencedRelation: "domifort_api_tokens"
            referencedColumns: ["id"]
          },
        ]
      }
      driver_availability: {
        Row: {
          available_date: string
          created_at: string
          driver_member_id: string | null
          driver_unit: string
          driver_user_id: string
          id: string
          notes: string | null
          pickup_area_address: string
          pickup_area_postcode: string | null
          seats_available: number
          service_type: string | null
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          available_date: string
          created_at?: string
          driver_member_id?: string | null
          driver_unit: string
          driver_user_id: string
          id?: string
          notes?: string | null
          pickup_area_address: string
          pickup_area_postcode?: string | null
          seats_available?: number
          service_type?: string | null
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          available_date?: string
          created_at?: string
          driver_member_id?: string | null
          driver_unit?: string
          driver_user_id?: string
          id?: string
          notes?: string | null
          pickup_area_address?: string
          pickup_area_postcode?: string | null
          seats_available?: number
          service_type?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
          tenant_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
          tenant_id?: string | null
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "email_send_log_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      erasure_requests: {
        Row: {
          archive_id: string | null
          completed_at: string | null
          created_at: string
          id: string
          member_id: string | null
          reason: string | null
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          tenant_id: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          archive_id?: string | null
          completed_at?: string | null
          created_at?: string
          id?: string
          member_id?: string | null
          reason?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          tenant_id: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          archive_id?: string | null
          completed_at?: string | null
          created_at?: string
          id?: string
          member_id?: string | null
          reason?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "erasure_requests_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "erasure_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      event_reactions: {
        Row: {
          created_at: string
          event_id: string
          id: string
          reaction: string
          tenant_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          reaction?: string
          tenant_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          reaction?: string
          tenant_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_reactions_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_reactions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      event_registrations: {
        Row: {
          created_at: string
          event_id: string
          guest_email: string | null
          guest_name: string | null
          id: string
          member_id: string | null
          status: string | null
          tenant_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          guest_email?: string | null
          guest_name?: string | null
          id?: string
          member_id?: string | null
          status?: string | null
          tenant_id?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          event_id?: string
          guest_email?: string | null
          guest_name?: string | null
          id?: string
          member_id?: string | null
          status?: string | null
          tenant_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_registrations_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_registrations_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_registrations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          audience: string
          capacity: number | null
          category: string | null
          created_at: string
          created_by: string | null
          description: string | null
          end_time: string | null
          event_date: string
          event_mode: string
          id: string
          is_public: boolean | null
          is_recurring: boolean
          location: string | null
          recurrence_end_date: string | null
          recurrence_frequency: string | null
          recurrence_parent_id: string | null
          reminder_days_before: number[] | null
          reminder_hours_before: number[] | null
          reminder_sent: boolean
          requires_registration: boolean | null
          start_time: string | null
          tenant_id: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audience?: string
          capacity?: number | null
          category?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_time?: string | null
          event_date: string
          event_mode?: string
          id?: string
          is_public?: boolean | null
          is_recurring?: boolean
          location?: string | null
          recurrence_end_date?: string | null
          recurrence_frequency?: string | null
          recurrence_parent_id?: string | null
          reminder_days_before?: number[] | null
          reminder_hours_before?: number[] | null
          reminder_sent?: boolean
          requires_registration?: boolean | null
          start_time?: string | null
          tenant_id?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          audience?: string
          capacity?: number | null
          category?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_time?: string | null
          event_date?: string
          event_mode?: string
          id?: string
          is_public?: boolean | null
          is_recurring?: boolean
          location?: string | null
          recurrence_end_date?: string | null
          recurrence_frequency?: string | null
          recurrence_parent_id?: string | null
          reminder_days_before?: number[] | null
          reminder_hours_before?: number[] | null
          reminder_sent?: boolean
          requires_registration?: boolean | null
          start_time?: string | null
          tenant_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_recurrence_parent_id_fkey"
            columns: ["recurrence_parent_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_answers: {
        Row: {
          attempt_id: string
          created_at: string
          id: string
          is_correct: boolean | null
          question_id: string
          question_snapshot: Json | null
          selected_answer: string | null
          tenant_id: string | null
        }
        ComputedFields: never
        Insert: {
          attempt_id: string
          created_at?: string
          id?: string
          is_correct?: boolean | null
          question_id: string
          question_snapshot?: Json | null
          selected_answer?: string | null
          tenant_id?: string | null
        }
        Update: {
          attempt_id?: string
          created_at?: string
          id?: string
          is_correct?: boolean | null
          question_id?: string
          question_snapshot?: Json | null
          selected_answer?: string | null
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exam_answers_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "exam_attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "exam_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_answers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_attempts: {
        Row: {
          certificate_issued: boolean | null
          completed_at: string | null
          created_at: string
          id: string
          member_id: string
          passed: boolean | null
          retake_allowed: boolean
          score: number | null
          session_id: string | null
          started_at: string
          subject_id: string | null
          subject_snapshot: Json | null
          tenant_id: string | null
          total_points: number | null
          training_type: string
        }
        ComputedFields: never
        Insert: {
          certificate_issued?: boolean | null
          completed_at?: string | null
          created_at?: string
          id?: string
          member_id: string
          passed?: boolean | null
          retake_allowed?: boolean
          score?: number | null
          session_id?: string | null
          started_at?: string
          subject_id?: string | null
          subject_snapshot?: Json | null
          tenant_id?: string | null
          total_points?: number | null
          training_type: string
        }
        Update: {
          certificate_issued?: boolean | null
          completed_at?: string | null
          created_at?: string
          id?: string
          member_id?: string
          passed?: boolean | null
          retake_allowed?: boolean
          score?: number | null
          session_id?: string | null
          started_at?: string
          subject_id?: string | null
          subject_snapshot?: Json | null
          tenant_id?: string | null
          total_points?: number | null
          training_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_attempts_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_attempts_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "exam_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_attempts_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "exam_subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_attempts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_marking_changes: {
        Row: {
          changed_at: string
          changed_by: string
          id: string
          subject_id: string | null
          tenant_id: string
          training_type: string | null
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          changed_by: string
          id?: string
          subject_id?: string | null
          tenant_id: string
          training_type?: string | null
        }
        Update: {
          changed_at?: string
          changed_by?: string
          id?: string
          subject_id?: string | null
          tenant_id?: string
          training_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exam_marking_changes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_question_answers: {
        Row: {
          correct_answer: string
          question_id: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          correct_answer: string
          question_id: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          correct_answer?: string
          question_id?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_question_answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: true
            referencedRelation: "exam_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_question_answers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_questions: {
        Row: {
          answer_count: number
          created_at: string
          created_by: string | null
          id: string
          option_a: string
          option_b: string
          option_c: string
          option_d: string
          points: number
          question_text: string
          question_type: string
          session_id: string | null
          sort_order: number
          subject_id: string | null
          tenant_id: string | null
          training_type: string
        }
        ComputedFields: never
        Insert: {
          answer_count?: number
          created_at?: string
          created_by?: string | null
          id?: string
          option_a: string
          option_b: string
          option_c: string
          option_d: string
          points?: number
          question_text: string
          question_type?: string
          session_id?: string | null
          sort_order?: number
          subject_id?: string | null
          tenant_id?: string | null
          training_type: string
        }
        Update: {
          answer_count?: number
          created_at?: string
          created_by?: string | null
          id?: string
          option_a?: string
          option_b?: string
          option_c?: string
          option_d?: string
          points?: number
          question_text?: string
          question_type?: string
          session_id?: string | null
          sort_order?: number
          subject_id?: string | null
          tenant_id?: string | null
          training_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_questions_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "exam_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_questions_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "exam_subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_questions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_session_courses: {
        Row: {
          exam_title: string
          id: string
          session_id: string
          sort_order: number
          tenant_id: string | null
        }
        ComputedFields: never
        Insert: {
          exam_title: string
          id?: string
          session_id: string
          sort_order?: number
          tenant_id?: string | null
        }
        Update: {
          exam_title?: string
          id?: string
          session_id?: string
          sort_order?: number
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exam_session_courses_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "exam_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_session_courses_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_sessions: {
        Row: {
          allow_reregistration: boolean
          auto_open_exams: boolean
          auto_schedule: boolean
          created_at: string
          created_by: string | null
          description: string | null
          ended_at: string | null
          ends_on: string | null
          id: string
          name: string
          pass_mark_percentage: number
          started_at: string | null
          starts_on: string | null
          status: string
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allow_reregistration?: boolean
          auto_open_exams?: boolean
          auto_schedule?: boolean
          created_at?: string
          created_by?: string | null
          description?: string | null
          ended_at?: string | null
          ends_on?: string | null
          id?: string
          name: string
          pass_mark_percentage?: number
          started_at?: string | null
          starts_on?: string | null
          status?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          allow_reregistration?: boolean
          auto_open_exams?: boolean
          auto_schedule?: boolean
          created_at?: string
          created_by?: string | null
          description?: string | null
          ended_at?: string | null
          ends_on?: string | null
          id?: string
          name?: string
          pass_mark_percentage?: number
          started_at?: string | null
          starts_on?: string | null
          status?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_sessions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_subjects: {
        Row: {
          code: string | null
          course_id: string
          created_at: string
          description: string | null
          grade_classifications: Json | null
          id: string
          is_active: boolean
          is_open: boolean
          lecturer_id: string | null
          name: string
          pass_mark_percentage: number
          randomize_questions: boolean
          session_id: string | null
          sort_order: number
          tenant_id: string | null
          time_limit_minutes: number | null
        }
        ComputedFields: never
        Insert: {
          code?: string | null
          course_id: string
          created_at?: string
          description?: string | null
          grade_classifications?: Json | null
          id?: string
          is_active?: boolean
          is_open?: boolean
          lecturer_id?: string | null
          name: string
          pass_mark_percentage?: number
          randomize_questions?: boolean
          session_id?: string | null
          sort_order?: number
          tenant_id?: string | null
          time_limit_minutes?: number | null
        }
        Update: {
          code?: string | null
          course_id?: string
          created_at?: string
          description?: string | null
          grade_classifications?: Json | null
          id?: string
          is_active?: boolean
          is_open?: boolean
          lecturer_id?: string | null
          name?: string
          pass_mark_percentage?: number
          randomize_questions?: boolean
          session_id?: string | null
          sort_order?: number
          tenant_id?: string | null
          time_limit_minutes?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "exam_subjects_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "exam_titles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_subjects_lecturer_id_fkey"
            columns: ["lecturer_id"]
            isOneToOne: false
            referencedRelation: "lecturers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_subjects_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "exam_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_subjects_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_titles: {
        Row: {
          course_code: string | null
          created_at: string
          created_by: string | null
          description: string | null
          exams_open: boolean
          grade_classifications: Json | null
          id: string
          is_active: boolean
          letter_grade_bands: Json | null
          name: string
          pass_mark_percentage: number
          registration_open: boolean
          send_certificate_email: boolean
          send_result_email: boolean
          starting_number: number
          tenant_id: string | null
        }
        ComputedFields: never
        Insert: {
          course_code?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          exams_open?: boolean
          grade_classifications?: Json | null
          id?: string
          is_active?: boolean
          letter_grade_bands?: Json | null
          name: string
          pass_mark_percentage?: number
          registration_open?: boolean
          send_certificate_email?: boolean
          send_result_email?: boolean
          starting_number?: number
          tenant_id?: string | null
        }
        Update: {
          course_code?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          exams_open?: boolean
          grade_classifications?: Json | null
          id?: string
          is_active?: boolean
          letter_grade_bands?: Json | null
          name?: string
          pass_mark_percentage?: number
          registration_open?: boolean
          send_certificate_email?: boolean
          send_result_email?: boolean
          starting_number?: number
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exam_titles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      first_timers: {
        Row: {
          created_at: string
          email: string | null
          first_name: string
          follow_up_assigned_to: string | null
          follow_up_status:
            | Database["public"]["Enums"]["followup_status"]
            | null
          how_heard: string | null
          id: string
          last_name: string
          member_id: string | null
          notes: string | null
          phone: string | null
          prayer_request: string | null
          tenant_id: string | null
          updated_at: string
          visit_date: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          first_name: string
          follow_up_assigned_to?: string | null
          follow_up_status?:
            | Database["public"]["Enums"]["followup_status"]
            | null
          how_heard?: string | null
          id?: string
          last_name: string
          member_id?: string | null
          notes?: string | null
          phone?: string | null
          prayer_request?: string | null
          tenant_id?: string | null
          updated_at?: string
          visit_date?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          first_name?: string
          follow_up_assigned_to?: string | null
          follow_up_status?:
            | Database["public"]["Enums"]["followup_status"]
            | null
          how_heard?: string | null
          id?: string
          last_name?: string
          member_id?: string | null
          notes?: string | null
          phone?: string | null
          prayer_request?: string | null
          tenant_id?: string | null
          updated_at?: string
          visit_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "first_timers_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "first_timers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      followup_message_templates: {
        Row: {
          channel: string
          created_at: string
          delay_hours: number
          followup_type: string
          id: string
          is_active: boolean
          message_template: string
          sort_order: number
          subject: string | null
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          channel?: string
          created_at?: string
          delay_hours?: number
          followup_type: string
          id?: string
          is_active?: boolean
          message_template: string
          sort_order?: number
          subject?: string | null
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          channel?: string
          created_at?: string
          delay_hours?: number
          followup_type?: string
          id?: string
          is_active?: boolean
          message_template?: string
          sort_order?: number
          subject?: string | null
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "followup_message_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      followup_referral_updates: {
        Row: {
          author_id: string | null
          created_at: string
          id: string
          referral_id: string
          status_change:
            | Database["public"]["Enums"]["followup_referral_status"]
            | null
          tenant_id: string
          update_text: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          created_at?: string
          id?: string
          referral_id: string
          status_change?:
            | Database["public"]["Enums"]["followup_referral_status"]
            | null
          tenant_id: string
          update_text: string
        }
        Update: {
          author_id?: string | null
          created_at?: string
          id?: string
          referral_id?: string
          status_change?:
            | Database["public"]["Enums"]["followup_referral_status"]
            | null
          tenant_id?: string
          update_text?: string
        }
        Relationships: [
          {
            foreignKeyName: "followup_referral_updates_referral_id_fkey"
            columns: ["referral_id"]
            isOneToOne: false
            referencedRelation: "followup_referrals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followup_referral_updates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      followup_referrals: {
        Row: {
          assigned_leader_id: string | null
          created_at: string
          followup_id: string
          id: string
          member_id: string | null
          notes: string | null
          referral_type: Database["public"]["Enums"]["followup_referral_type"]
          referred_by: string | null
          status: Database["public"]["Enums"]["followup_referral_status"]
          target_unit_name: string | null
          target_wsf_centre_id: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_leader_id?: string | null
          created_at?: string
          followup_id: string
          id?: string
          member_id?: string | null
          notes?: string | null
          referral_type: Database["public"]["Enums"]["followup_referral_type"]
          referred_by?: string | null
          status?: Database["public"]["Enums"]["followup_referral_status"]
          target_unit_name?: string | null
          target_wsf_centre_id?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          assigned_leader_id?: string | null
          created_at?: string
          followup_id?: string
          id?: string
          member_id?: string | null
          notes?: string | null
          referral_type?: Database["public"]["Enums"]["followup_referral_type"]
          referred_by?: string | null
          status?: Database["public"]["Enums"]["followup_referral_status"]
          target_unit_name?: string | null
          target_wsf_centre_id?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "followup_referrals_followup_id_fkey"
            columns: ["followup_id"]
            isOneToOne: false
            referencedRelation: "followups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followup_referrals_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followup_referrals_target_wsf_centre_id_fkey"
            columns: ["target_wsf_centre_id"]
            isOneToOne: false
            referencedRelation: "wsf_centres"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followup_referrals_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      followup_scheduled_messages: {
        Row: {
          channel: Database["public"]["Enums"]["followup_message_channel"]
          created_at: string
          created_by: string | null
          error_message: string | null
          followup_id: string
          id: string
          member_id: string | null
          message: string
          recipient_email: string | null
          recipient_name: string | null
          recipient_phone: string | null
          scheduled_at: string | null
          sent_at: string | null
          status: Database["public"]["Enums"]["followup_message_status"]
          subject: string | null
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          channel: Database["public"]["Enums"]["followup_message_channel"]
          created_at?: string
          created_by?: string | null
          error_message?: string | null
          followup_id: string
          id?: string
          member_id?: string | null
          message: string
          recipient_email?: string | null
          recipient_name?: string | null
          recipient_phone?: string | null
          scheduled_at?: string | null
          sent_at?: string | null
          status?: Database["public"]["Enums"]["followup_message_status"]
          subject?: string | null
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          channel?: Database["public"]["Enums"]["followup_message_channel"]
          created_at?: string
          created_by?: string | null
          error_message?: string | null
          followup_id?: string
          id?: string
          member_id?: string | null
          message?: string
          recipient_email?: string | null
          recipient_name?: string | null
          recipient_phone?: string | null
          scheduled_at?: string | null
          sent_at?: string | null
          status?: Database["public"]["Enums"]["followup_message_status"]
          subject?: string | null
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "followup_scheduled_messages_followup_id_fkey"
            columns: ["followup_id"]
            isOneToOne: false
            referencedRelation: "followups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followup_scheduled_messages_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followup_scheduled_messages_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      followups: {
        Row: {
          assigned_to: string | null
          completed_date: string | null
          created_at: string
          created_by: string | null
          description: string | null
          due_date: string | null
          followup_type: Database["public"]["Enums"]["followup_type"]
          id: string
          member_id: string | null
          notes: string | null
          priority: string | null
          status: Database["public"]["Enums"]["followup_status"]
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          completed_date?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          followup_type: Database["public"]["Enums"]["followup_type"]
          id?: string
          member_id?: string | null
          notes?: string | null
          priority?: string | null
          status?: Database["public"]["Enums"]["followup_status"]
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          completed_date?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          followup_type?: Database["public"]["Enums"]["followup_type"]
          id?: string
          member_id?: string | null
          notes?: string | null
          priority?: string | null
          status?: Database["public"]["Enums"]["followup_status"]
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "followups_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followups_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      internal_job_tokens: {
        Row: {
          created_at: string
          name: string
          token: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          name: string
          token: string
        }
        Update: {
          created_at?: string
          name?: string
          token?: string
        }
        Relationships: []
      }
      inventory_categories: {
        Row: {
          created_at: string
          default_frequency_days: number | null
          description: string | null
          id: string
          name: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          default_frequency_days?: number | null
          description?: string | null
          id?: string
          name: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          default_frequency_days?: number | null
          description?: string | null
          id?: string
          name?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_categories_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_checklists: {
        Row: {
          created_at: string
          id: string
          item_id: string
          position: number
          prompt: string
          required: boolean
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          item_id: string
          position?: number
          prompt: string
          required?: boolean
          tenant_id: string
        }
        Update: {
          created_at?: string
          id?: string
          item_id?: string
          position?: number
          prompt?: string
          required?: boolean
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_checklists_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_checklists_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_inspection_responses: {
        Row: {
          checklist_item_id: string | null
          comment: string | null
          created_at: string
          id: string
          inspection_id: string
          position: number
          prompt_snapshot: string
          result: Database["public"]["Enums"]["inventory_response_result"]
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          checklist_item_id?: string | null
          comment?: string | null
          created_at?: string
          id?: string
          inspection_id: string
          position?: number
          prompt_snapshot: string
          result: Database["public"]["Enums"]["inventory_response_result"]
          tenant_id: string
        }
        Update: {
          checklist_item_id?: string | null
          comment?: string | null
          created_at?: string
          id?: string
          inspection_id?: string
          position?: number
          prompt_snapshot?: string
          result?: Database["public"]["Enums"]["inventory_response_result"]
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_inspection_responses_checklist_item_id_fkey"
            columns: ["checklist_item_id"]
            isOneToOne: false
            referencedRelation: "inventory_checklists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_inspection_responses_inspection_id_fkey"
            columns: ["inspection_id"]
            isOneToOne: false
            referencedRelation: "inventory_inspections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_inspection_responses_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_inspections: {
        Row: {
          created_at: string
          id: string
          inspected_at: string
          inspected_by: string | null
          item_id: string
          notes: string | null
          overall_result: Database["public"]["Enums"]["inventory_inspection_result"]
          signature_name: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          inspected_at?: string
          inspected_by?: string | null
          item_id: string
          notes?: string | null
          overall_result: Database["public"]["Enums"]["inventory_inspection_result"]
          signature_name?: string | null
          tenant_id: string
        }
        Update: {
          created_at?: string
          id?: string
          inspected_at?: string
          inspected_by?: string | null
          item_id?: string
          notes?: string | null
          overall_result?: Database["public"]["Enums"]["inventory_inspection_result"]
          signature_name?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_inspections_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_inspections_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_items: {
        Row: {
          category: string | null
          category_id: string | null
          condition: Database["public"]["Enums"]["inventory_condition"]
          created_at: string
          created_by: string | null
          id: string
          inspection_frequency_days: number | null
          last_inspected_at: string | null
          location: string | null
          name: string
          next_due_at: string | null
          notes: string | null
          photo_url: string | null
          purchase_date: string | null
          requires_inspection: boolean
          serial_number: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          category_id?: string | null
          condition?: Database["public"]["Enums"]["inventory_condition"]
          created_at?: string
          created_by?: string | null
          id?: string
          inspection_frequency_days?: number | null
          last_inspected_at?: string | null
          location?: string | null
          name: string
          next_due_at?: string | null
          notes?: string | null
          photo_url?: string | null
          purchase_date?: string | null
          requires_inspection?: boolean
          serial_number?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          category?: string | null
          category_id?: string | null
          condition?: Database["public"]["Enums"]["inventory_condition"]
          created_at?: string
          created_by?: string | null
          id?: string
          inspection_frequency_days?: number | null
          last_inspected_at?: string | null
          location?: string | null
          name?: string
          next_due_at?: string | null
          notes?: string | null
          photo_url?: string | null
          purchase_date?: string | null
          requires_inspection?: boolean
          serial_number?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_items_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "inventory_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_items_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      lecturer_qc_checks: {
        Row: {
          check_date: string
          class_recorded: boolean | null
          conducted_test: boolean | null
          content_focus_note: string | null
          content_focus_score: number | null
          created_at: string
          created_by: string | null
          exam_subject_id: string | null
          exam_title_id: string | null
          finished_on_time: number | null
          general_observations: string | null
          id: string
          introduced_self: boolean | null
          lecturer_id: string
          orderliness_note: string | null
          orderliness_score: number | null
          qa_observations: string | null
          qc_member_id: string | null
          qc_member_name: string | null
          recording_submitted: boolean | null
          session_id: string | null
          started_on_time: number | null
          student_avg_rating: number | null
          tenant_id: string
          tier: string | null
          total_score: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          check_date?: string
          class_recorded?: boolean | null
          conducted_test?: boolean | null
          content_focus_note?: string | null
          content_focus_score?: number | null
          created_at?: string
          created_by?: string | null
          exam_subject_id?: string | null
          exam_title_id?: string | null
          finished_on_time?: number | null
          general_observations?: string | null
          id?: string
          introduced_self?: boolean | null
          lecturer_id: string
          orderliness_note?: string | null
          orderliness_score?: number | null
          qa_observations?: string | null
          qc_member_id?: string | null
          qc_member_name?: string | null
          recording_submitted?: boolean | null
          session_id?: string | null
          started_on_time?: number | null
          student_avg_rating?: number | null
          tenant_id: string
          tier?: string | null
          total_score?: number | null
          updated_at?: string
        }
        Update: {
          check_date?: string
          class_recorded?: boolean | null
          conducted_test?: boolean | null
          content_focus_note?: string | null
          content_focus_score?: number | null
          created_at?: string
          created_by?: string | null
          exam_subject_id?: string | null
          exam_title_id?: string | null
          finished_on_time?: number | null
          general_observations?: string | null
          id?: string
          introduced_self?: boolean | null
          lecturer_id?: string
          orderliness_note?: string | null
          orderliness_score?: number | null
          qa_observations?: string | null
          qc_member_id?: string | null
          qc_member_name?: string | null
          recording_submitted?: boolean | null
          session_id?: string | null
          started_on_time?: number | null
          student_avg_rating?: number | null
          tenant_id?: string
          tier?: string | null
          total_score?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lecturer_qc_checks_exam_subject_id_fkey"
            columns: ["exam_subject_id"]
            isOneToOne: false
            referencedRelation: "exam_subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lecturer_qc_checks_exam_title_id_fkey"
            columns: ["exam_title_id"]
            isOneToOne: false
            referencedRelation: "exam_titles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lecturer_qc_checks_lecturer_id_fkey"
            columns: ["lecturer_id"]
            isOneToOne: false
            referencedRelation: "lecturers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lecturer_qc_checks_qc_member_id_fkey"
            columns: ["qc_member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lecturer_qc_checks_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "exam_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      lecturer_ratings: {
        Row: {
          class_atmosphere: string | null
          comments: string | null
          course_id: string | null
          created_at: string
          delivery: string | null
          have_again: string | null
          id: string
          lecturer_id: string
          level: string | null
          member_id: string | null
          overall_rating: number | null
          session_description: string | null
          session_id: string | null
          subject_id: string | null
          submitted_by: string
          tenant_id: string
          test_quality: string | null
          time_keeping: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          class_atmosphere?: string | null
          comments?: string | null
          course_id?: string | null
          created_at?: string
          delivery?: string | null
          have_again?: string | null
          id?: string
          lecturer_id: string
          level?: string | null
          member_id?: string | null
          overall_rating?: number | null
          session_description?: string | null
          session_id?: string | null
          subject_id?: string | null
          submitted_by: string
          tenant_id: string
          test_quality?: string | null
          time_keeping?: string | null
          updated_at?: string
        }
        Update: {
          class_atmosphere?: string | null
          comments?: string | null
          course_id?: string | null
          created_at?: string
          delivery?: string | null
          have_again?: string | null
          id?: string
          lecturer_id?: string
          level?: string | null
          member_id?: string | null
          overall_rating?: number | null
          session_description?: string | null
          session_id?: string | null
          subject_id?: string | null
          submitted_by?: string
          tenant_id?: string
          test_quality?: string | null
          time_keeping?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lecturer_ratings_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "exam_titles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lecturer_ratings_lecturer_id_fkey"
            columns: ["lecturer_id"]
            isOneToOne: false
            referencedRelation: "lecturers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lecturer_ratings_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lecturer_ratings_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "exam_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lecturer_ratings_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "exam_subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lecturer_ratings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      lecturers: {
        Row: {
          active: boolean
          created_at: string
          id: string
          lecturer_type: string | null
          level: string | null
          name: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          lecturer_type?: string | null
          level?: string | null
          name: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          lecturer_type?: string | null
          level?: string | null
          name?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lecturers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      life_event_requests: {
        Row: {
          approval_route: string[]
          assigned_owner_id: string | null
          assigned_pastor_ids: string[]
          completed_at: string | null
          completed_by: string | null
          created_at: string
          created_by: string
          event_date: string | null
          final_approved_at: string | null
          final_approved_by: string | null
          id: string
          member_id: string | null
          notes: string | null
          pastor_requested: boolean
          pastoral_care_id: string | null
          rejected_at: string | null
          rejected_by: string | null
          rejection_reason: string | null
          route_user_ids: string[]
          stage: Database["public"]["Enums"]["life_event_stage"]
          stage1_approved_at: string | null
          stage1_approved_by: string | null
          stage1_note: string | null
          subject_name: string
          subtype: Database["public"]["Enums"]["life_event_subtype"]
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approval_route?: string[]
          assigned_owner_id?: string | null
          assigned_pastor_ids?: string[]
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by: string
          event_date?: string | null
          final_approved_at?: string | null
          final_approved_by?: string | null
          id?: string
          member_id?: string | null
          notes?: string | null
          pastor_requested?: boolean
          pastoral_care_id?: string | null
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          route_user_ids?: string[]
          stage?: Database["public"]["Enums"]["life_event_stage"]
          stage1_approved_at?: string | null
          stage1_approved_by?: string | null
          stage1_note?: string | null
          subject_name: string
          subtype: Database["public"]["Enums"]["life_event_subtype"]
          tenant_id: string
          updated_at?: string
        }
        Update: {
          approval_route?: string[]
          assigned_owner_id?: string | null
          assigned_pastor_ids?: string[]
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by?: string
          event_date?: string | null
          final_approved_at?: string | null
          final_approved_by?: string | null
          id?: string
          member_id?: string | null
          notes?: string | null
          pastor_requested?: boolean
          pastoral_care_id?: string | null
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          route_user_ids?: string[]
          stage?: Database["public"]["Enums"]["life_event_stage"]
          stage1_approved_at?: string | null
          stage1_approved_by?: string | null
          stage1_note?: string | null
          subject_name?: string
          subtype?: Database["public"]["Enums"]["life_event_subtype"]
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "life_event_requests_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "life_event_requests_pastoral_care_id_fkey"
            columns: ["pastoral_care_id"]
            isOneToOne: false
            referencedRelation: "pastoral_care"
            referencedColumns: ["id"]
          },
        ]
      }
      member_claim_invites: {
        Row: {
          claimed_at: string | null
          created_at: string
          created_by: string | null
          email: string | null
          expires_at: string
          id: string
          member_id: string
          phone: string | null
          tenant_id: string
          token: string
        }
        ComputedFields: never
        Insert: {
          claimed_at?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          expires_at?: string
          id?: string
          member_id: string
          phone?: string | null
          tenant_id: string
          token: string
        }
        Update: {
          claimed_at?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          expires_at?: string
          id?: string
          member_id?: string
          phone?: string | null
          tenant_id?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_claim_invites_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_claim_invites_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      member_status_history: {
        Row: {
          changed_at: string
          changed_by: string | null
          id: string
          member_id: string
          new_status: string
          previous_status: string | null
          tenant_id: string | null
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          changed_by?: string | null
          id?: string
          member_id: string
          new_status: string
          previous_status?: string | null
          tenant_id?: string | null
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          id?: string
          member_id?: string
          new_status?: string
          previous_status?: string | null
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "member_status_history_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_status_history_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      members: {
        Row: {
          address: string | null
          attended_foundation_school: boolean | null
          baptized_by_immersion: boolean | null
          bcc_completed: boolean | null
          bfc_completed: boolean | null
          church_unit: string | null
          city: string | null
          consent_marketing: boolean
          consent_pastoral_contact: boolean
          consent_photos: boolean
          consent_third_party_sharing: boolean
          consent_updated_at: string | null
          created_at: string
          data_retention_reviewed_at: string | null
          date_of_birth: string | null
          email: string | null
          email_added_by_leader: boolean
          emergency_contact_name: string | null
          emergency_contact_phone: string | null
          first_name: string
          gdpr_consent: boolean | null
          gdpr_consent_date: string | null
          gender: Database["public"]["Enums"]["gender_type"] | null
          holy_spirit_baptism: boolean | null
          how_did_you_hear: string | null
          id: string
          last_name: string
          lcc_completed: boolean | null
          ldc_completed: boolean | null
          live_work_in_city: boolean | null
          membership_date: string | null
          membership_status: Database["public"]["Enums"]["membership_status"]
          nationality: string | null
          notes: string | null
          occupation: string | null
          phone: string | null
          phone_added_by_leader: boolean
          photo_url: string | null
          postcode: string | null
          preferred_contact_modes: string | null
          source: string | null
          tenant_id: string | null
          updated_at: string
          user_id: string | null
          water_baptism: boolean | null
          winners_satellite: boolean | null
          wofbi_highest_level: string | null
          workers_in_training: boolean | null
          worshipped_at_other_wci: boolean | null
          worshipped_before: boolean | null
          worshipped_when_where: string | null
          would_like_to_join: boolean | null
          wsf_centre_id: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          attended_foundation_school?: boolean | null
          baptized_by_immersion?: boolean | null
          bcc_completed?: boolean | null
          bfc_completed?: boolean | null
          church_unit?: string | null
          city?: string | null
          consent_marketing?: boolean
          consent_pastoral_contact?: boolean
          consent_photos?: boolean
          consent_third_party_sharing?: boolean
          consent_updated_at?: string | null
          created_at?: string
          data_retention_reviewed_at?: string | null
          date_of_birth?: string | null
          email?: string | null
          email_added_by_leader?: boolean
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          first_name: string
          gdpr_consent?: boolean | null
          gdpr_consent_date?: string | null
          gender?: Database["public"]["Enums"]["gender_type"] | null
          holy_spirit_baptism?: boolean | null
          how_did_you_hear?: string | null
          id?: string
          last_name: string
          lcc_completed?: boolean | null
          ldc_completed?: boolean | null
          live_work_in_city?: boolean | null
          membership_date?: string | null
          membership_status?: Database["public"]["Enums"]["membership_status"]
          nationality?: string | null
          notes?: string | null
          occupation?: string | null
          phone?: string | null
          phone_added_by_leader?: boolean
          photo_url?: string | null
          postcode?: string | null
          preferred_contact_modes?: string | null
          source?: string | null
          tenant_id?: string | null
          updated_at?: string
          user_id?: string | null
          water_baptism?: boolean | null
          winners_satellite?: boolean | null
          wofbi_highest_level?: string | null
          workers_in_training?: boolean | null
          worshipped_at_other_wci?: boolean | null
          worshipped_before?: boolean | null
          worshipped_when_where?: string | null
          would_like_to_join?: boolean | null
          wsf_centre_id?: string | null
        }
        Update: {
          address?: string | null
          attended_foundation_school?: boolean | null
          baptized_by_immersion?: boolean | null
          bcc_completed?: boolean | null
          bfc_completed?: boolean | null
          church_unit?: string | null
          city?: string | null
          consent_marketing?: boolean
          consent_pastoral_contact?: boolean
          consent_photos?: boolean
          consent_third_party_sharing?: boolean
          consent_updated_at?: string | null
          created_at?: string
          data_retention_reviewed_at?: string | null
          date_of_birth?: string | null
          email?: string | null
          email_added_by_leader?: boolean
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          first_name?: string
          gdpr_consent?: boolean | null
          gdpr_consent_date?: string | null
          gender?: Database["public"]["Enums"]["gender_type"] | null
          holy_spirit_baptism?: boolean | null
          how_did_you_hear?: string | null
          id?: string
          last_name?: string
          lcc_completed?: boolean | null
          ldc_completed?: boolean | null
          live_work_in_city?: boolean | null
          membership_date?: string | null
          membership_status?: Database["public"]["Enums"]["membership_status"]
          nationality?: string | null
          notes?: string | null
          occupation?: string | null
          phone?: string | null
          phone_added_by_leader?: boolean
          photo_url?: string | null
          postcode?: string | null
          preferred_contact_modes?: string | null
          source?: string | null
          tenant_id?: string | null
          updated_at?: string
          user_id?: string | null
          water_baptism?: boolean | null
          winners_satellite?: boolean | null
          wofbi_highest_level?: string | null
          workers_in_training?: boolean | null
          worshipped_at_other_wci?: boolean | null
          worshipped_before?: boolean | null
          worshipped_when_where?: string | null
          would_like_to_join?: boolean | null
          wsf_centre_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_members_wsf_centre"
            columns: ["wsf_centre_id"]
            isOneToOne: false
            referencedRelation: "wsf_centres"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "members_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          content: string
          created_at: string
          id: string
          is_read: boolean | null
          recipient_id: string | null
          sender_id: string
          subject: string | null
          tenant_id: string | null
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          is_read?: boolean | null
          recipient_id?: string | null
          sender_id: string
          subject?: string | null
          tenant_id?: string | null
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          is_read?: boolean | null
          recipient_id?: string | null
          sender_id?: string
          subject?: string | null
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "messages_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          is_read: boolean
          message: string | null
          reference_id: string | null
          reference_type: string | null
          tenant_id: string | null
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_read?: boolean
          message?: string | null
          reference_id?: string | null
          reference_type?: string | null
          tenant_id?: string | null
          title: string
          type?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_read?: boolean
          message?: string | null
          reference_id?: string | null
          reference_type?: string | null
          tenant_id?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      pastor_availability: {
        Row: {
          created_at: string
          created_by: string | null
          end_time: string
          id: string
          location: string | null
          modes: string[]
          pastor_user_id: string
          slot_minutes: number
          specific_date: string | null
          start_time: string
          tenant_id: string
          unavailable: boolean
          updated_at: string
          video_link: string | null
          weekday: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          end_time?: string
          id?: string
          location?: string | null
          modes?: string[]
          pastor_user_id: string
          slot_minutes?: number
          specific_date?: string | null
          start_time?: string
          tenant_id: string
          unavailable?: boolean
          updated_at?: string
          video_link?: string | null
          weekday?: number | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          end_time?: string
          id?: string
          location?: string | null
          modes?: string[]
          pastor_user_id?: string
          slot_minutes?: number
          specific_date?: string | null
          start_time?: string
          tenant_id?: string
          unavailable?: boolean
          updated_at?: string
          video_link?: string | null
          weekday?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "pastor_availability_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      pastoral_appointment_reminders: {
        Row: {
          appointment_id: string
          kind: string
          sent_at: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          appointment_id: string
          kind: string
          sent_at?: string
          tenant_id: string
        }
        Update: {
          appointment_id?: string
          kind?: string
          sent_at?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pastoral_appointment_reminders_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "pastoral_appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pastoral_appointment_reminders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      pastoral_appointments: {
        Row: {
          booked_by: string | null
          cancel_reason: string | null
          cancelled_by: string | null
          created_at: string
          ends_at: string
          id: string
          location: string | null
          member_id: string
          member_name: string
          mode: string
          pastor_name: string
          pastor_user_id: string
          reason: string | null
          starts_at: string
          status: string
          tenant_id: string
          updated_at: string
          video_link: string | null
        }
        ComputedFields: never
        Insert: {
          booked_by?: string | null
          cancel_reason?: string | null
          cancelled_by?: string | null
          created_at?: string
          ends_at: string
          id?: string
          location?: string | null
          member_id: string
          member_name?: string
          mode: string
          pastor_name?: string
          pastor_user_id: string
          reason?: string | null
          starts_at: string
          status?: string
          tenant_id: string
          updated_at?: string
          video_link?: string | null
        }
        Update: {
          booked_by?: string | null
          cancel_reason?: string | null
          cancelled_by?: string | null
          created_at?: string
          ends_at?: string
          id?: string
          location?: string | null
          member_id?: string
          member_name?: string
          mode?: string
          pastor_name?: string
          pastor_user_id?: string
          reason?: string | null
          starts_at?: string
          status?: string
          tenant_id?: string
          updated_at?: string
          video_link?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pastoral_appointments_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pastoral_appointments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      pastoral_booking_checks: {
        Row: {
          attempts: number
          created_at: string
          email: string
          email_code_hash: string
          expires_at: string
          id: string
          name: string
          phone: string | null
          phone_code_hash: string | null
          secret_hash: string
          tenant_id: string
          verified: boolean
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          email: string
          email_code_hash: string
          expires_at?: string
          id?: string
          name: string
          phone?: string | null
          phone_code_hash?: string | null
          secret_hash: string
          tenant_id: string
          verified?: boolean
        }
        Update: {
          attempts?: number
          created_at?: string
          email?: string
          email_code_hash?: string
          expires_at?: string
          id?: string
          name?: string
          phone?: string | null
          phone_code_hash?: string | null
          secret_hash?: string
          tenant_id?: string
          verified?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "pastoral_booking_checks_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      pastoral_care: {
        Row: {
          assigned_to: string | null
          care_type: Database["public"]["Enums"]["pastoral_care_type"]
          confidential: boolean | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          member_id: string | null
          resolution_notes: string | null
          status: Database["public"]["Enums"]["pastoral_care_status"]
          subject: string
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          care_type: Database["public"]["Enums"]["pastoral_care_type"]
          confidential?: boolean | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          member_id?: string | null
          resolution_notes?: string | null
          status?: Database["public"]["Enums"]["pastoral_care_status"]
          subject: string
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          care_type?: Database["public"]["Enums"]["pastoral_care_type"]
          confidential?: boolean | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          member_id?: string | null
          resolution_notes?: string | null
          status?: Database["public"]["Enums"]["pastoral_care_status"]
          subject?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pastoral_care_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pastoral_care_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      pastoral_public_appointments: {
        Row: {
          booked_by: string | null
          cancel_reason: string | null
          cancelled_by: string | null
          created_at: string
          email: string
          ends_at: string
          id: string
          location: string | null
          member_id: string | null
          member_name: string
          mode: string
          pastor_name: string
          pastor_user_id: string
          phone: string | null
          reason: string | null
          starts_at: string
          status: string
          tenant_id: string
          updated_at: string
          video_link: string | null
        }
        ComputedFields: never
        Insert: {
          booked_by?: string | null
          cancel_reason?: string | null
          cancelled_by?: string | null
          created_at?: string
          email: string
          ends_at: string
          id?: string
          location?: string | null
          member_id?: string | null
          member_name: string
          mode: string
          pastor_name: string
          pastor_user_id: string
          phone?: string | null
          reason?: string | null
          starts_at: string
          status?: string
          tenant_id: string
          updated_at?: string
          video_link?: string | null
        }
        Update: {
          booked_by?: string | null
          cancel_reason?: string | null
          cancelled_by?: string | null
          created_at?: string
          email?: string
          ends_at?: string
          id?: string
          location?: string | null
          member_id?: string | null
          member_name?: string
          mode?: string
          pastor_name?: string
          pastor_user_id?: string
          phone?: string | null
          reason?: string | null
          starts_at?: string
          status?: string
          tenant_id?: string
          updated_at?: string
          video_link?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pastoral_public_appointments_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pastoral_public_appointments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      pastoral_public_reminders: {
        Row: {
          appointment_id: string
          kind: string
          sent_at: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          appointment_id: string
          kind: string
          sent_at?: string
          tenant_id: string
        }
        Update: {
          appointment_id?: string
          kind?: string
          sent_at?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pastoral_public_reminders_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "pastoral_public_appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pastoral_public_reminders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      pending_tenant_owners: {
        Row: {
          created_at: string
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          tenant_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pending_tenant_owners_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      personal_note_overrides: {
        Row: {
          created_at: string
          expires_at: string | null
          mode: string
          reason: string | null
          set_by: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at?: string | null
          mode: string
          reason?: string | null
          set_by?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string | null
          mode?: string
          reason?: string | null
          set_by?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      personal_note_subscriptions: {
        Row: {
          cancel_at_period_end: boolean
          created_at: string
          current_period_end: string | null
          status: string
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cancel_at_period_end?: boolean
          created_at?: string
          current_period_end?: string | null
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          cancel_at_period_end?: boolean
          created_at?: string
          current_period_end?: string | null
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      personal_notes_plan: {
        Row: {
          amount_minor: number
          billing_interval: string
          currency: string
          id: boolean
          is_enabled: boolean
          trial_days: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          amount_minor?: number
          billing_interval?: string
          currency?: string
          id?: boolean
          is_enabled?: boolean
          trial_days?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          amount_minor?: number
          billing_interval?: string
          currency?: string
          id?: boolean
          is_enabled?: boolean
          trial_days?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      personal_reading_check_bank: {
        Row: {
          correct_index: number
          day_number: number
          id: number
          options: NonNullable<Json>
          plan_id: string
          prompt: string
          reference: string | null
        }
        ComputedFields: never
        Insert: {
          correct_index: number
          day_number: number
          id: number
          options: NonNullable<Json>
          plan_id: string
          prompt: string
          reference?: string | null
        }
        Update: {
          correct_index?: number
          day_number?: number
          id?: number
          options?: NonNullable<Json>
          plan_id?: string
          prompt?: string
          reference?: string | null
        }
        Relationships: []
      }
      personal_reading_checks: {
        Row: {
          day_number: number
          is_open: boolean
          issued_on: string
          plan_id: string
          question_ids: number[]
          tries: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          day_number: number
          is_open?: boolean
          issued_on: string
          plan_id: string
          question_ids: number[]
          tries?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          day_number?: number
          is_open?: boolean
          issued_on?: string
          plan_id?: string
          question_ids?: number[]
          tries?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "personal_reading_checks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      personal_reading_choices: {
        Row: {
          chosen_at: string
          plan_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chosen_at?: string
          plan_id: string
          user_id: string
        }
        Update: {
          chosen_at?: string
          plan_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "personal_reading_choices_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      personal_reading_days: {
        Row: {
          completed_on: string
          created_at: string
          day_number: number
          plan_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_on: string
          created_at?: string
          day_number: number
          plan_id: string
          user_id: string
        }
        Update: {
          completed_on?: string
          created_at?: string
          day_number?: number
          plan_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "personal_reading_days_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      personal_scoreboard_names: {
        Row: {
          created_at: string
          nickname: string
          nickname_key: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          nickname: string
          nickname_key: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          nickname?: string
          nickname_key?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "personal_scoreboard_names_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      personal_scoreboard_removed_names: {
        Row: {
          nickname: string
          nickname_key: string
          removed_at: string
          removed_by: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          nickname: string
          nickname_key: string
          removed_at?: string
          removed_by?: string | null
          user_id?: string | null
        }
        Update: {
          nickname?: string
          nickname_key?: string
          removed_at?: string
          removed_by?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      personal_trivia_attempts: {
        Row: {
          correct_count: number
          created_at: string
          duration_seconds: number | null
          id: string
          quiz_date: string
          score: number
          total_count: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          correct_count: number
          created_at?: string
          duration_seconds?: number | null
          id?: string
          quiz_date: string
          score: number
          total_count: number
          user_id: string
        }
        Update: {
          correct_count?: number
          created_at?: string
          duration_seconds?: number | null
          id?: string
          quiz_date?: string
          score?: number
          total_count?: number
          user_id?: string
        }
        Relationships: []
      }
      personal_trivia_bank: {
        Row: {
          correct_index: number
          explanation: string | null
          id: number
          options: NonNullable<Json>
          prompt: string
          reference: string | null
        }
        ComputedFields: never
        Insert: {
          correct_index: number
          explanation?: string | null
          id: number
          options: NonNullable<Json>
          prompt: string
          reference?: string | null
        }
        Update: {
          correct_index?: number
          explanation?: string | null
          id?: number
          options?: NonNullable<Json>
          prompt?: string
          reference?: string | null
        }
        Relationships: []
      }
      personal_trivia_streaks: {
        Row: {
          current_streak: number
          last_played_date: string | null
          longest_streak: number
          quizzes_completed: number
          total_points: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          current_streak?: number
          last_played_date?: string | null
          longest_streak?: number
          quizzes_completed?: number
          total_points?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          current_streak?: number
          last_played_date?: string | null
          longest_streak?: number
          quizzes_completed?: number
          total_points?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      pickup_locations: {
        Row: {
          address: string
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          latitude: number | null
          longitude: number | null
          name: string
          notes: string | null
          postcode: string | null
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          latitude?: number | null
          longitude?: number | null
          name: string
          notes?: string | null
          postcode?: string | null
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          address?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          latitude?: number | null
          longitude?: number | null
          name?: string
          notes?: string | null
          postcode?: string | null
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pickup_locations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_alerts: {
        Row: {
          active: boolean
          created_at: string
          created_by: string
          expires_at: string | null
          id: string
          message: string
          tenant_id: string | null
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          created_by: string
          expires_at?: string | null
          id?: string
          message: string
          tenant_id?: string | null
          title?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          created_by?: string
          expires_at?: string | null
          id?: string
          message?: string
          tenant_id?: string | null
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_alerts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      preteen_attendance_records: {
        Row: {
          checked_in_at: string
          checked_in_by: string | null
          checked_out_at: string | null
          checked_out_by: string | null
          created_at: string
          duration_minutes: number | null
          id: string
          preteen_id: string
          session_id: string
          source: string
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          checked_in_at?: string
          checked_in_by?: string | null
          checked_out_at?: string | null
          checked_out_by?: string | null
          created_at?: string
          duration_minutes?: number | null
          id?: string
          preteen_id: string
          session_id: string
          source?: string
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          checked_in_at?: string
          checked_in_by?: string | null
          checked_out_at?: string | null
          checked_out_by?: string | null
          created_at?: string
          duration_minutes?: number | null
          id?: string
          preteen_id?: string
          session_id?: string
          source?: string
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "preteen_attendance_records_preteen_id_fkey"
            columns: ["preteen_id"]
            isOneToOne: false
            referencedRelation: "preteens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "preteen_attendance_records_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "preteen_attendance_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      preteen_attendance_sessions: {
        Row: {
          created_at: string
          created_by: string | null
          end_time: string | null
          id: string
          late_after: string | null
          notes: string | null
          qr_token: string
          session_date: string
          session_type: string | null
          start_time: string | null
          status: string
          tenant_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          end_time?: string | null
          id?: string
          late_after?: string | null
          notes?: string | null
          qr_token?: string
          session_date: string
          session_type?: string | null
          start_time?: string | null
          status?: string
          tenant_id: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          end_time?: string | null
          id?: string
          late_after?: string | null
          notes?: string | null
          qr_token?: string
          session_date?: string
          session_type?: string | null
          start_time?: string | null
          status?: string
          tenant_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      preteen_self_enrolments: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          claim_hash: string | null
          created_at: string
          expires_at: string
          failed_attempts: number
          id: string
          preteen_id: string
          requested_at: string
          session_id: string | null
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          claim_hash?: string | null
          created_at?: string
          expires_at?: string
          failed_attempts?: number
          id?: string
          preteen_id: string
          requested_at?: string
          session_id?: string | null
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          claim_hash?: string | null
          created_at?: string
          expires_at?: string
          failed_attempts?: number
          id?: string
          preteen_id?: string
          requested_at?: string
          session_id?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "preteen_self_enrolments_preteen_id_fkey"
            columns: ["preteen_id"]
            isOneToOne: false
            referencedRelation: "preteens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "preteen_self_enrolments_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "preteen_attendance_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      preteens: {
        Row: {
          access_pin_hash: string | null
          attendance_consent: boolean
          attendance_consent_at: string | null
          attendance_consent_by: string | null
          created_at: string
          data_processing_consent: boolean
          data_processing_consent_at: string | null
          data_processing_consent_by: string | null
          date_of_birth: string | null
          first_name: string
          gender: string | null
          id: string
          is_active: boolean
          last_name: string
          notes: string | null
          photo_url: string | null
          primary_guardian_member_id: string
          self_pin_hash: string | null
          self_pin_set_at: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_pin_hash?: string | null
          attendance_consent?: boolean
          attendance_consent_at?: string | null
          attendance_consent_by?: string | null
          created_at?: string
          data_processing_consent?: boolean
          data_processing_consent_at?: string | null
          data_processing_consent_by?: string | null
          date_of_birth?: string | null
          first_name: string
          gender?: string | null
          id?: string
          is_active?: boolean
          last_name: string
          notes?: string | null
          photo_url?: string | null
          primary_guardian_member_id: string
          self_pin_hash?: string | null
          self_pin_set_at?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          access_pin_hash?: string | null
          attendance_consent?: boolean
          attendance_consent_at?: string | null
          attendance_consent_by?: string | null
          created_at?: string
          data_processing_consent?: boolean
          data_processing_consent_at?: string | null
          data_processing_consent_by?: string | null
          date_of_birth?: string | null
          first_name?: string
          gender?: string | null
          id?: string
          is_active?: boolean
          last_name?: string
          notes?: string | null
          photo_url?: string | null
          primary_guardian_member_id?: string
          self_pin_hash?: string | null
          self_pin_set_at?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "preteens_primary_guardian_member_id_fkey"
            columns: ["primary_guardian_member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      pricing_cost_inputs: {
        Row: {
          created_at: string
          created_by: string | null
          currency: string
          effective_from: string
          id: string
          metric: string
          notes: string | null
          target_margin_pct: number
          unit_cost: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          currency?: string
          effective_from?: string
          id?: string
          metric: string
          notes?: string | null
          target_margin_pct?: number
          unit_cost?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          currency?: string
          effective_from?: string
          id?: string
          metric?: string
          notes?: string | null
          target_margin_pct?: number
          unit_cost?: number
          updated_at?: string
        }
        Relationships: []
      }
      pricing_plans: {
        Row: {
          allow_overage_ai: boolean
          allow_overage_email: boolean
          allow_overage_member: boolean
          allow_overage_sms: boolean
          allow_overage_storage: boolean
          allow_overage_whatsapp: boolean
          base_price_annual: number
          base_price_monthly: number
          created_at: string
          currency: string
          description: string | null
          feature_flags: NonNullable<Json>
          id: string
          included_ai_calls: number
          included_call_minutes: number
          included_email: number
          included_members: number
          included_sms: number
          included_storage_mb: number
          included_whatsapp: number
          is_active: boolean
          is_public: boolean
          name: string
          overage_price_ai_call: number
          overage_price_call_minute: number
          overage_price_email: number
          overage_price_member: number
          overage_price_sms: number
          overage_price_storage_gb: number
          overage_price_whatsapp: number
          setup_fee: number
          slug: string
          sort_order: number
          stripe_price_id_annual: string | null
          stripe_price_id_monthly: string | null
          stripe_product_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allow_overage_ai?: boolean
          allow_overage_email?: boolean
          allow_overage_member?: boolean
          allow_overage_sms?: boolean
          allow_overage_storage?: boolean
          allow_overage_whatsapp?: boolean
          base_price_annual?: number
          base_price_monthly?: number
          created_at?: string
          currency?: string
          description?: string | null
          feature_flags?: NonNullable<Json>
          id?: string
          included_ai_calls?: number
          included_call_minutes?: number
          included_email?: number
          included_members?: number
          included_sms?: number
          included_storage_mb?: number
          included_whatsapp?: number
          is_active?: boolean
          is_public?: boolean
          name: string
          overage_price_ai_call?: number
          overage_price_call_minute?: number
          overage_price_email?: number
          overage_price_member?: number
          overage_price_sms?: number
          overage_price_storage_gb?: number
          overage_price_whatsapp?: number
          setup_fee?: number
          slug: string
          sort_order?: number
          stripe_price_id_annual?: string | null
          stripe_price_id_monthly?: string | null
          stripe_product_id?: string | null
          updated_at?: string
        }
        Update: {
          allow_overage_ai?: boolean
          allow_overage_email?: boolean
          allow_overage_member?: boolean
          allow_overage_sms?: boolean
          allow_overage_storage?: boolean
          allow_overage_whatsapp?: boolean
          base_price_annual?: number
          base_price_monthly?: number
          created_at?: string
          currency?: string
          description?: string | null
          feature_flags?: NonNullable<Json>
          id?: string
          included_ai_calls?: number
          included_call_minutes?: number
          included_email?: number
          included_members?: number
          included_sms?: number
          included_storage_mb?: number
          included_whatsapp?: number
          is_active?: boolean
          is_public?: boolean
          name?: string
          overage_price_ai_call?: number
          overage_price_call_minute?: number
          overage_price_email?: number
          overage_price_member?: number
          overage_price_sms?: number
          overage_price_storage_gb?: number
          overage_price_whatsapp?: number
          setup_fee?: number
          slug?: string
          sort_order?: number
          stripe_price_id_annual?: string | null
          stripe_price_id_monthly?: string | null
          stripe_product_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          mfa_prompt_snoozed_until: string | null
          tenant_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          mfa_prompt_snoozed_until?: string | null
          tenant_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          mfa_prompt_snoozed_until?: string | null
          tenant_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      public_endpoint_rate_limits: {
        Row: {
          count: number
          created_at: string
          endpoint: string
          id: string
          ip_hash: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          count?: number
          created_at?: string
          endpoint: string
          id?: string
          ip_hash: string
          window_start?: string
        }
        Update: {
          count?: number
          created_at?: string
          endpoint?: string
          id?: string
          ip_hash?: string
          window_start?: string
        }
        Relationships: []
      }
      purged_data_archives: {
        Row: {
          created_at: string
          data: NonNullable<Json>
          expires_at: string
          id: string
          purged_at: string
          purged_by: string
          status: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data: NonNullable<Json>
          expires_at?: string
          id?: string
          purged_at?: string
          purged_by: string
          status?: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          data?: NonNullable<Json>
          expires_at?: string
          id?: string
          purged_at?: string
          purged_by?: string
          status?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "purged_data_archives_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          tenant_id: string | null
          updated_at: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          tenant_id?: string | null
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
          tenant_id?: string | null
          updated_at?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      retention_policies: {
        Row: {
          created_at: string
          data_category: string
          description: string | null
          enabled: boolean
          id: string
          last_run_at: string | null
          last_run_deleted_count: number | null
          max_days: number
          min_days: number
          retention_days: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data_category: string
          description?: string | null
          enabled?: boolean
          id?: string
          last_run_at?: string | null
          last_run_deleted_count?: number | null
          max_days?: number
          min_days?: number
          retention_days: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          data_category?: string
          description?: string | null
          enabled?: boolean
          id?: string
          last_run_at?: string | null
          last_run_deleted_count?: number | null
          max_days?: number
          min_days?: number
          retention_days?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "retention_policies_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      scheduled_communications: {
        Row: {
          audience_source: string | null
          channel: string
          created_at: string | null
          created_by: string | null
          error_message: string | null
          filters: Json | null
          id: string
          message: string
          scheduled_at: string
          sent_at: string | null
          status: string
          subject: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          audience_source?: string | null
          channel: string
          created_at?: string | null
          created_by?: string | null
          error_message?: string | null
          filters?: Json | null
          id?: string
          message: string
          scheduled_at: string
          sent_at?: string | null
          status?: string
          subject?: string | null
          tenant_id: string
        }
        Update: {
          audience_source?: string | null
          channel?: string
          created_at?: string | null
          created_by?: string | null
          error_message?: string | null
          filters?: Json | null
          id?: string
          message?: string
          scheduled_at?: string
          sent_at?: string | null
          status?: string
          subject?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "scheduled_communications_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      sermon_note_folders: {
        Row: {
          created_at: string
          id: string
          name: string
          sort_order: number
          tenant_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          sort_order?: number
          tenant_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          sort_order?: number
          tenant_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sermon_note_folders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      sermon_notes: {
        Row: {
          category: string | null
          content: string
          created_at: string
          folder_id: string | null
          id: string
          service_date: string
          speaker: string | null
          tenant_id: string | null
          title: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          content: string
          created_at?: string
          folder_id?: string | null
          id?: string
          service_date?: string
          speaker?: string | null
          tenant_id?: string | null
          title?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          category?: string | null
          content?: string
          created_at?: string
          folder_id?: string | null
          id?: string
          service_date?: string
          speaker?: string | null
          tenant_id?: string | null
          title?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sermon_notes_folder_id_fkey"
            columns: ["folder_id"]
            isOneToOne: false
            referencedRelation: "sermon_note_folders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sermon_notes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      sla_templates: {
        Row: {
          body_html: string
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          title: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          body_html: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          title?: string
          updated_at?: string
          version: number
        }
        Update: {
          body_html?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          title?: string
          updated_at?: string
          version?: number
        }
        Relationships: []
      }
      sms_credit_ledger: {
        Row: {
          created_at: string
          delta: number
          id: string
          reason: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          delta: number
          id?: string
          reason: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          delta?: number
          id?: string
          reason?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sms_credit_ledger_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      sms_log: {
        Row: {
          channel: string
          created_at: string
          delivery_status: string | null
          delivery_updated_at: string | null
          error_message: string | null
          id: string
          media_url: string | null
          message: string
          message_sid: string | null
          recipient_member_id: string | null
          recipient_phone: string
          reference_id: string | null
          sender_id: string | null
          sms_type: string
          status: string
          tenant_id: string | null
          units: number
        }
        ComputedFields: never
        Insert: {
          channel?: string
          created_at?: string
          delivery_status?: string | null
          delivery_updated_at?: string | null
          error_message?: string | null
          id?: string
          media_url?: string | null
          message: string
          message_sid?: string | null
          recipient_member_id?: string | null
          recipient_phone: string
          reference_id?: string | null
          sender_id?: string | null
          sms_type?: string
          status?: string
          tenant_id?: string | null
          units?: number
        }
        Update: {
          channel?: string
          created_at?: string
          delivery_status?: string | null
          delivery_updated_at?: string | null
          error_message?: string | null
          id?: string
          media_url?: string | null
          message?: string
          message_sid?: string | null
          recipient_member_id?: string | null
          recipient_phone?: string
          reference_id?: string | null
          sender_id?: string | null
          sms_type?: string
          status?: string
          tenant_id?: string | null
          units?: number
        }
        Relationships: [
          {
            foreignKeyName: "sms_log_recipient_member_id_fkey"
            columns: ["recipient_member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sms_log_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      sms_topups: {
        Row: {
          amount: number
          confirmed_by: string | null
          created_at: string
          created_by: string | null
          currency: string
          id: string
          method: string
          notes: string | null
          paid_at: string | null
          quantity: number
          reference: string | null
          reversed_units: number
          status: string
          stripe_session_id: string | null
          tenant_id: string
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          amount: number
          confirmed_by?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          method?: string
          notes?: string | null
          paid_at?: string | null
          quantity: number
          reference?: string | null
          reversed_units?: number
          status?: string
          stripe_session_id?: string | null
          tenant_id: string
          unit_price: number
        }
        Update: {
          amount?: number
          confirmed_by?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          method?: string
          notes?: string | null
          paid_at?: string | null
          quantity?: number
          reference?: string | null
          reversed_units?: number
          status?: string
          stripe_session_id?: string | null
          tenant_id?: string
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "sms_topups_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
          tenant_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
          tenant_id?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "suppressed_emails_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      teen_attendance_records: {
        Row: {
          checked_in_at: string
          checked_in_by: string | null
          checked_out_at: string | null
          checked_out_by: string | null
          created_at: string
          duration_minutes: number | null
          id: string
          session_id: string
          source: string
          status: string
          teen_id: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          checked_in_at?: string
          checked_in_by?: string | null
          checked_out_at?: string | null
          checked_out_by?: string | null
          created_at?: string
          duration_minutes?: number | null
          id?: string
          session_id: string
          source?: string
          status?: string
          teen_id: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          checked_in_at?: string
          checked_in_by?: string | null
          checked_out_at?: string | null
          checked_out_by?: string | null
          created_at?: string
          duration_minutes?: number | null
          id?: string
          session_id?: string
          source?: string
          status?: string
          teen_id?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "teen_attendance_records_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "teen_attendance_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teen_attendance_records_teen_id_fkey"
            columns: ["teen_id"]
            isOneToOne: false
            referencedRelation: "teens"
            referencedColumns: ["id"]
          },
        ]
      }
      teen_attendance_sessions: {
        Row: {
          created_at: string
          created_by: string | null
          end_time: string | null
          id: string
          late_after: string | null
          notes: string | null
          qr_token: string
          session_date: string
          session_type: string | null
          start_time: string | null
          status: string
          tenant_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          end_time?: string | null
          id?: string
          late_after?: string | null
          notes?: string | null
          qr_token?: string
          session_date: string
          session_type?: string | null
          start_time?: string | null
          status?: string
          tenant_id: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          end_time?: string | null
          id?: string
          late_after?: string | null
          notes?: string | null
          qr_token?: string
          session_date?: string
          session_type?: string | null
          start_time?: string | null
          status?: string
          tenant_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      teen_self_enrolments: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          claim_hash: string | null
          created_at: string
          expires_at: string
          failed_attempts: number
          id: string
          requested_at: string
          session_id: string | null
          status: string
          teen_id: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          claim_hash?: string | null
          created_at?: string
          expires_at?: string
          failed_attempts?: number
          id?: string
          requested_at?: string
          session_id?: string | null
          status?: string
          teen_id: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          claim_hash?: string | null
          created_at?: string
          expires_at?: string
          failed_attempts?: number
          id?: string
          requested_at?: string
          session_id?: string | null
          status?: string
          teen_id?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "teen_self_enrolments_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "teen_attendance_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teen_self_enrolments_teen_id_fkey"
            columns: ["teen_id"]
            isOneToOne: false
            referencedRelation: "teens"
            referencedColumns: ["id"]
          },
        ]
      }
      teens: {
        Row: {
          access_pin_hash: string | null
          attendance_consent: boolean
          attendance_consent_at: string | null
          attendance_consent_by: string | null
          created_at: string
          data_processing_consent: boolean
          data_processing_consent_at: string | null
          data_processing_consent_by: string | null
          date_of_birth: string | null
          first_name: string
          gender: string | null
          id: string
          is_active: boolean
          last_name: string
          notes: string | null
          photo_url: string | null
          primary_guardian_member_id: string
          self_pin_hash: string | null
          self_pin_set_at: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_pin_hash?: string | null
          attendance_consent?: boolean
          attendance_consent_at?: string | null
          attendance_consent_by?: string | null
          created_at?: string
          data_processing_consent?: boolean
          data_processing_consent_at?: string | null
          data_processing_consent_by?: string | null
          date_of_birth?: string | null
          first_name: string
          gender?: string | null
          id?: string
          is_active?: boolean
          last_name: string
          notes?: string | null
          photo_url?: string | null
          primary_guardian_member_id: string
          self_pin_hash?: string | null
          self_pin_set_at?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          access_pin_hash?: string | null
          attendance_consent?: boolean
          attendance_consent_at?: string | null
          attendance_consent_by?: string | null
          created_at?: string
          data_processing_consent?: boolean
          data_processing_consent_at?: string | null
          data_processing_consent_by?: string | null
          date_of_birth?: string | null
          first_name?: string
          gender?: string | null
          id?: string
          is_active?: boolean
          last_name?: string
          notes?: string | null
          photo_url?: string | null
          primary_guardian_member_id?: string
          self_pin_hash?: string | null
          self_pin_set_at?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "teens_primary_guardian_member_id_fkey"
            columns: ["primary_guardian_member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_api_keys: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          key_hash: string | null
          key_prefix: string | null
          label: string
          last_used_at: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          key_hash?: string | null
          key_prefix?: string | null
          label?: string
          last_used_at?: string | null
          tenant_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          key_hash?: string | null
          key_prefix?: string | null
          label?: string
          last_used_at?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_api_keys_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_invitations: {
        Row: {
          accepted_at: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          invited_by: string
          role: string
          status: string
          tenant_id: string
          token: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          invited_by: string
          role?: string
          status?: string
          tenant_id: string
          token?: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string
          role?: string
          status?: string
          tenant_id?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_invitations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_invoices: {
        Row: {
          bill_to: NonNullable<Json>
          created_at: string
          created_by: string | null
          currency: string
          document_type: string
          due_date: string | null
          id: string
          invoice_number: string
          issue_date: string
          line_items: NonNullable<Json>
          notes: string | null
          payment_id: string | null
          pdf_url: string | null
          sent_at: string | null
          sent_to: string | null
          sms_topup_id: string | null
          source: string | null
          status: string
          subscription_id: string | null
          subtotal: number
          tax_amount: number
          tenant_id: string
          terms: string | null
          total: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bill_to?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          currency?: string
          document_type: string
          due_date?: string | null
          id?: string
          invoice_number: string
          issue_date?: string
          line_items?: NonNullable<Json>
          notes?: string | null
          payment_id?: string | null
          pdf_url?: string | null
          sent_at?: string | null
          sent_to?: string | null
          sms_topup_id?: string | null
          source?: string | null
          status?: string
          subscription_id?: string | null
          subtotal?: number
          tax_amount?: number
          tenant_id: string
          terms?: string | null
          total?: number
          updated_at?: string
        }
        Update: {
          bill_to?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          currency?: string
          document_type?: string
          due_date?: string | null
          id?: string
          invoice_number?: string
          issue_date?: string
          line_items?: NonNullable<Json>
          notes?: string | null
          payment_id?: string | null
          pdf_url?: string | null
          sent_at?: string | null
          sent_to?: string | null
          sms_topup_id?: string | null
          source?: string | null
          status?: string
          subscription_id?: string | null
          subtotal?: number
          tax_amount?: number
          tenant_id?: string
          terms?: string | null
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_invoices_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "tenant_payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_invoices_sms_topup_id_fkey"
            columns: ["sms_topup_id"]
            isOneToOne: false
            referencedRelation: "sms_topups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_invoices_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "tenant_subscriptions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_invoices_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_memberships: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["tenant_role"]
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["tenant_role"]
          tenant_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["tenant_role"]
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_memberships_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_overage_charges: {
        Row: {
          amount: number
          created_at: string
          currency: string
          id: string
          invoice_id: string | null
          metric: string
          notes: string | null
          period_end: string
          period_start: string
          quantity: number
          status: string
          stripe_invoice_item_id: string | null
          tenant_id: string
          unit_price: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string
          currency?: string
          id?: string
          invoice_id?: string | null
          metric: string
          notes?: string | null
          period_end: string
          period_start: string
          quantity?: number
          status?: string
          stripe_invoice_item_id?: string | null
          tenant_id: string
          unit_price?: number
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string
          id?: string
          invoice_id?: string | null
          metric?: string
          notes?: string | null
          period_end?: string
          period_start?: string
          quantity?: number
          status?: string
          stripe_invoice_item_id?: string | null
          tenant_id?: string
          unit_price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_overage_charges_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "tenant_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_overage_charges_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_owner_provisioning: {
        Row: {
          email: string
          expires_at: string
        }
        ComputedFields: never
        Insert: {
          email: string
          expires_at?: string
        }
        Update: {
          email?: string
          expires_at?: string
        }
        Relationships: []
      }
      tenant_payments: {
        Row: {
          amount: number
          confirmed_by: string | null
          created_at: string
          currency: string
          id: string
          includes_setup_fee: boolean
          notes: string | null
          payment_date: string
          payment_method: string | null
          recorded_by: string | null
          reference: string | null
          status: string
          stripe_payment_intent_id: string | null
          subscription_id: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          confirmed_by?: string | null
          created_at?: string
          currency?: string
          id?: string
          includes_setup_fee?: boolean
          notes?: string | null
          payment_date?: string
          payment_method?: string | null
          recorded_by?: string | null
          reference?: string | null
          status?: string
          stripe_payment_intent_id?: string | null
          subscription_id?: string | null
          tenant_id: string
        }
        Update: {
          amount?: number
          confirmed_by?: string | null
          created_at?: string
          currency?: string
          id?: string
          includes_setup_fee?: boolean
          notes?: string | null
          payment_date?: string
          payment_method?: string | null
          recorded_by?: string | null
          reference?: string | null
          status?: string
          stripe_payment_intent_id?: string | null
          subscription_id?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_payments_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "tenant_subscriptions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_payments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_sla_signatures: {
        Row: {
          created_at: string
          id: string
          ip_address: unknown
          merged_body_html: string
          signed_at: string
          signed_by_email: string | null
          signed_by_name: string
          signed_by_user_id: string
          template_version: number
          tenant_id: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          ip_address?: unknown
          merged_body_html: string
          signed_at?: string
          signed_by_email?: string | null
          signed_by_name: string
          signed_by_user_id: string
          template_version: number
          tenant_id: string
          user_agent?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          ip_address?: unknown
          merged_body_html?: string
          signed_at?: string
          signed_by_email?: string | null
          signed_by_name?: string
          signed_by_user_id?: string
          template_version?: number
          tenant_id?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tenant_sla_signatures_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_subscriptions: {
        Row: {
          amount: number
          billing_cycle: string
          billing_interval: string
          created_at: string
          currency: string
          grace_period_days: number
          id: string
          is_active: boolean
          next_due_date: string
          payment_mode: string
          pricing_plan_id: string | null
          setup_fee_amount: number
          setup_fee_paid: boolean
          setup_fee_paid_at: string | null
          stripe_customer_id: string | null
          stripe_price_id: string | null
          stripe_subscription_id: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          billing_cycle?: string
          billing_interval?: string
          created_at?: string
          currency?: string
          grace_period_days?: number
          id?: string
          is_active?: boolean
          next_due_date: string
          payment_mode?: string
          pricing_plan_id?: string | null
          setup_fee_amount?: number
          setup_fee_paid?: boolean
          setup_fee_paid_at?: string | null
          stripe_customer_id?: string | null
          stripe_price_id?: string | null
          stripe_subscription_id?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          amount?: number
          billing_cycle?: string
          billing_interval?: string
          created_at?: string
          currency?: string
          grace_period_days?: number
          id?: string
          is_active?: boolean
          next_due_date?: string
          payment_mode?: string
          pricing_plan_id?: string | null
          setup_fee_amount?: number
          setup_fee_paid?: boolean
          setup_fee_paid_at?: string | null
          stripe_customer_id?: string | null
          stripe_price_id?: string | null
          stripe_subscription_id?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_subscriptions_pricing_plan_id_fkey"
            columns: ["pricing_plan_id"]
            isOneToOne: false
            referencedRelation: "pricing_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_subscriptions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_usage_counters: {
        Row: {
          created_at: string
          currency: string
          id: string
          included: number
          metric: string
          overage_amount: number
          overage_units: number
          period_end: string
          period_start: string
          tenant_id: string
          updated_at: string
          used: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency?: string
          id?: string
          included?: number
          metric: string
          overage_amount?: number
          overage_units?: number
          period_end: string
          period_start: string
          tenant_id: string
          updated_at?: string
          used?: number
        }
        Update: {
          created_at?: string
          currency?: string
          id?: string
          included?: number
          metric?: string
          overage_amount?: number
          overage_units?: number
          period_end?: string
          period_start?: string
          tenant_id?: string
          updated_at?: string
          used?: number
        }
        Relationships: [
          {
            foreignKeyName: "tenant_usage_counters_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenants: {
        Row: {
          archived_at: string | null
          archived_by: string | null
          billing_currency: string
          call_empty_alert_sent_at: string | null
          call_low_alert_sent_at: string | null
          call_low_alert_settings: NonNullable<Json>
          call_minute_price_override: number | null
          call_minutes_balance: number
          call_minutes_limit_monthly: number
          certificate_code: string | null
          created_at: string
          created_by: string | null
          id: string
          is_archived: boolean
          logo_url: string | null
          member_limit: number
          name: string
          plan_tier: string
          pricing_plan_id: string | null
          renewal_reminder_days: number
          settings: Json | null
          setup_complete: boolean
          slug: string
          sms_credit_balance: number
          sms_cycle_start: string | null
          sms_limit_monthly: number
          sms_low_threshold: number
          sms_unit_price_override: number | null
          storage_limit_mb: number
          subscription_status: string
          timezone: string
          updated_at: string
          whatsapp_limit_monthly: number
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          archived_by?: string | null
          billing_currency?: string
          call_empty_alert_sent_at?: string | null
          call_low_alert_sent_at?: string | null
          call_low_alert_settings?: NonNullable<Json>
          call_minute_price_override?: number | null
          call_minutes_balance?: number
          call_minutes_limit_monthly?: number
          certificate_code?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_archived?: boolean
          logo_url?: string | null
          member_limit?: number
          name: string
          plan_tier?: string
          pricing_plan_id?: string | null
          renewal_reminder_days?: number
          settings?: Json | null
          setup_complete?: boolean
          slug: string
          sms_credit_balance?: number
          sms_cycle_start?: string | null
          sms_limit_monthly?: number
          sms_low_threshold?: number
          sms_unit_price_override?: number | null
          storage_limit_mb?: number
          subscription_status?: string
          timezone?: string
          updated_at?: string
          whatsapp_limit_monthly?: number
        }
        Update: {
          archived_at?: string | null
          archived_by?: string | null
          billing_currency?: string
          call_empty_alert_sent_at?: string | null
          call_low_alert_sent_at?: string | null
          call_low_alert_settings?: NonNullable<Json>
          call_minute_price_override?: number | null
          call_minutes_balance?: number
          call_minutes_limit_monthly?: number
          certificate_code?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_archived?: boolean
          logo_url?: string | null
          member_limit?: number
          name?: string
          plan_tier?: string
          pricing_plan_id?: string | null
          renewal_reminder_days?: number
          settings?: Json | null
          setup_complete?: boolean
          slug?: string
          sms_credit_balance?: number
          sms_cycle_start?: string | null
          sms_limit_monthly?: number
          sms_low_threshold?: number
          sms_unit_price_override?: number | null
          storage_limit_mb?: number
          subscription_status?: string
          timezone?: string
          updated_at?: string
          whatsapp_limit_monthly?: number
        }
        Relationships: [
          {
            foreignKeyName: "tenants_pricing_plan_id_fkey"
            columns: ["pricing_plan_id"]
            isOneToOne: false
            referencedRelation: "pricing_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      testimonies: {
        Row: {
          action: string
          created_at: string
          god_did: string
          id: string
          member_name: string | null
          share_publicly: boolean
          situation: string
          tenant_id: string
          title: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          god_did: string
          id?: string
          member_name?: string | null
          share_publicly?: boolean
          situation: string
          tenant_id: string
          title: string
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          god_did?: string
          id?: string
          member_name?: string | null
          share_publicly?: boolean
          situation?: string
          tenant_id?: string
          title?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "testimonies_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      training_attendees: {
        Row: {
          attended: boolean
          certificate_number: string | null
          completed: boolean
          created_at: string
          decision_at: string | null
          decision_by: string | null
          decision_notes: string | null
          id: string
          member_id: string
          not_completed_reason: string | null
          signpost_status: string
          signposted_at: string | null
          signposted_by: string | null
          tenant_id: string
          training_report_id: string
          training_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attended?: boolean
          certificate_number?: string | null
          completed?: boolean
          created_at?: string
          decision_at?: string | null
          decision_by?: string | null
          decision_notes?: string | null
          id?: string
          member_id: string
          not_completed_reason?: string | null
          signpost_status?: string
          signposted_at?: string | null
          signposted_by?: string | null
          tenant_id: string
          training_report_id: string
          training_type: string
          updated_at?: string
        }
        Update: {
          attended?: boolean
          certificate_number?: string | null
          completed?: boolean
          created_at?: string
          decision_at?: string | null
          decision_by?: string | null
          decision_notes?: string | null
          id?: string
          member_id?: string
          not_completed_reason?: string | null
          signpost_status?: string
          signposted_at?: string | null
          signposted_by?: string | null
          tenant_id?: string
          training_report_id?: string
          training_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "training_attendees_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "training_attendees_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "training_attendees_training_report_id_fkey"
            columns: ["training_report_id"]
            isOneToOne: false
            referencedRelation: "training_reports"
            referencedColumns: ["id"]
          },
        ]
      }
      training_completions: {
        Row: {
          certificate_number: string
          certificate_url: string | null
          completion_date: string
          created_at: string
          grade_classification: string | null
          id: string
          issued_by: string | null
          member_id: string
          notes: string | null
          sent_by: string | null
          sent_to_student_at: string | null
          student_number: string | null
          tenant_id: string | null
          training_type: string
        }
        ComputedFields: never
        Insert: {
          certificate_number: string
          certificate_url?: string | null
          completion_date?: string
          created_at?: string
          grade_classification?: string | null
          id?: string
          issued_by?: string | null
          member_id: string
          notes?: string | null
          sent_by?: string | null
          sent_to_student_at?: string | null
          student_number?: string | null
          tenant_id?: string | null
          training_type: string
        }
        Update: {
          certificate_number?: string
          certificate_url?: string | null
          completion_date?: string
          created_at?: string
          grade_classification?: string | null
          id?: string
          issued_by?: string | null
          member_id?: string
          notes?: string | null
          sent_by?: string | null
          sent_to_student_at?: string | null
          student_number?: string | null
          tenant_id?: string | null
          training_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "training_completions_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "training_completions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      training_reports: {
        Row: {
          created_at: string
          female: number
          holy_ghost_baptism: number
          id: string
          male: number
          notes: string | null
          recorded_by: string | null
          session_date: string
          tenant_id: string | null
          title: string | null
          total_attendance: number
          training_type: string
          updated_at: string
          water_baptism: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          female?: number
          holy_ghost_baptism?: number
          id?: string
          male?: number
          notes?: string | null
          recorded_by?: string | null
          session_date: string
          tenant_id?: string | null
          title?: string | null
          total_attendance?: number
          training_type: string
          updated_at?: string
          water_baptism?: number
        }
        Update: {
          created_at?: string
          female?: number
          holy_ghost_baptism?: number
          id?: string
          male?: number
          notes?: string | null
          recorded_by?: string | null
          session_date?: string
          tenant_id?: string | null
          title?: string | null
          total_attendance?: number
          training_type?: string
          updated_at?: string
          water_baptism?: number
        }
        Relationships: [
          {
            foreignKeyName: "training_reports_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      transportation: {
        Row: {
          assigned_at: string | null
          assigned_driver: string | null
          assigned_to: string | null
          auto_matched: boolean
          checked_in_at: string | null
          checkin_notes: string | null
          created_at: string
          destination: string | null
          driver_phone: string | null
          driver_user_id: string | null
          id: string
          journey_type: string
          member_id: string | null
          nearest_pickup_location_id: string | null
          no_show_at: string | null
          notes: string | null
          notified_at: string | null
          passenger_acknowledged_at: string | null
          passengers: number | null
          picked_up_at: string | null
          pickup_address: string
          pickup_location_description: string | null
          pickup_order: number | null
          pickup_postcode: string | null
          pickup_time: string | null
          request_date: string
          return_date: string | null
          return_time: string | null
          service_type: string | null
          status: Database["public"]["Enums"]["transport_status"]
          tenant_id: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string | null
          assigned_driver?: string | null
          assigned_to?: string | null
          auto_matched?: boolean
          checked_in_at?: string | null
          checkin_notes?: string | null
          created_at?: string
          destination?: string | null
          driver_phone?: string | null
          driver_user_id?: string | null
          id?: string
          journey_type?: string
          member_id?: string | null
          nearest_pickup_location_id?: string | null
          no_show_at?: string | null
          notes?: string | null
          notified_at?: string | null
          passenger_acknowledged_at?: string | null
          passengers?: number | null
          picked_up_at?: string | null
          pickup_address: string
          pickup_location_description?: string | null
          pickup_order?: number | null
          pickup_postcode?: string | null
          pickup_time?: string | null
          request_date: string
          return_date?: string | null
          return_time?: string | null
          service_type?: string | null
          status?: Database["public"]["Enums"]["transport_status"]
          tenant_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          assigned_at?: string | null
          assigned_driver?: string | null
          assigned_to?: string | null
          auto_matched?: boolean
          checked_in_at?: string | null
          checkin_notes?: string | null
          created_at?: string
          destination?: string | null
          driver_phone?: string | null
          driver_user_id?: string | null
          id?: string
          journey_type?: string
          member_id?: string | null
          nearest_pickup_location_id?: string | null
          no_show_at?: string | null
          notes?: string | null
          notified_at?: string | null
          passenger_acknowledged_at?: string | null
          passengers?: number | null
          picked_up_at?: string | null
          pickup_address?: string
          pickup_location_description?: string | null
          pickup_order?: number | null
          pickup_postcode?: string | null
          pickup_time?: string | null
          request_date?: string
          return_date?: string | null
          return_time?: string | null
          service_type?: string | null
          status?: Database["public"]["Enums"]["transport_status"]
          tenant_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "transportation_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transportation_nearest_pickup_location_id_fkey"
            columns: ["nearest_pickup_location_id"]
            isOneToOne: false
            referencedRelation: "pickup_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transportation_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      trivia_answers: {
        Row: {
          attempt_id: string
          created_at: string
          id: string
          is_correct: boolean
          question_id: string
          selected_index: number | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          attempt_id: string
          created_at?: string
          id?: string
          is_correct?: boolean
          question_id: string
          selected_index?: number | null
          tenant_id: string
        }
        Update: {
          attempt_id?: string
          created_at?: string
          id?: string
          is_correct?: boolean
          question_id?: string
          selected_index?: number | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trivia_answers_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "trivia_attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trivia_answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "trivia_questions"
            referencedColumns: ["id"]
          },
        ]
      }
      trivia_attempt_starts: {
        Row: {
          id: string
          player_key: string
          quiz_id: string
          started_at: string
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          player_key: string
          quiz_id: string
          started_at?: string
          tenant_id: string
          user_id: string
        }
        Update: {
          id?: string
          player_key?: string
          quiz_id?: string
          started_at?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: []
      }
      trivia_attempts: {
        Row: {
          completed_at: string
          correct_count: number
          created_at: string
          display_name: string | null
          duration_seconds: number
          id: string
          player_key: string
          player_kind: string
          preteen_id: string | null
          quiz_id: string
          score: number
          teen_id: string | null
          tenant_id: string
          total_count: number
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          completed_at?: string
          correct_count?: number
          created_at?: string
          display_name?: string | null
          duration_seconds?: number
          id?: string
          player_key: string
          player_kind?: string
          preteen_id?: string | null
          quiz_id: string
          score?: number
          teen_id?: string | null
          tenant_id: string
          total_count?: number
          user_id?: string | null
        }
        Update: {
          completed_at?: string
          correct_count?: number
          created_at?: string
          display_name?: string | null
          duration_seconds?: number
          id?: string
          player_key?: string
          player_kind?: string
          preteen_id?: string | null
          quiz_id?: string
          score?: number
          teen_id?: string | null
          tenant_id?: string
          total_count?: number
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trivia_attempts_quiz_id_fkey"
            columns: ["quiz_id"]
            isOneToOne: false
            referencedRelation: "trivia_quizzes"
            referencedColumns: ["id"]
          },
        ]
      }
      trivia_questions: {
        Row: {
          active: boolean
          audience: string
          correct_index: number
          created_at: string
          created_by: string | null
          difficulty: string
          explanation: string | null
          id: string
          options: NonNullable<Json>
          prompt: string
          reference: string | null
          source: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          audience?: string
          correct_index?: number
          created_at?: string
          created_by?: string | null
          difficulty?: string
          explanation?: string | null
          id?: string
          options?: NonNullable<Json>
          prompt: string
          reference?: string | null
          source?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          audience?: string
          correct_index?: number
          created_at?: string
          created_by?: string | null
          difficulty?: string
          explanation?: string | null
          id?: string
          options?: NonNullable<Json>
          prompt?: string
          reference?: string | null
          source?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      trivia_quiz_questions: {
        Row: {
          created_at: string
          id: string
          position: number
          question_id: string
          quiz_id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          position?: number
          question_id: string
          quiz_id: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          id?: string
          position?: number
          question_id?: string
          quiz_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trivia_quiz_questions_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "trivia_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trivia_quiz_questions_quiz_id_fkey"
            columns: ["quiz_id"]
            isOneToOne: false
            referencedRelation: "trivia_quizzes"
            referencedColumns: ["id"]
          },
        ]
      }
      trivia_quizzes: {
        Row: {
          audience: string
          created_at: string
          ends_on: string
          id: string
          kind: string
          starts_on: string
          tenant_id: string
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audience?: string
          created_at?: string
          ends_on: string
          id?: string
          kind?: string
          starts_on: string
          tenant_id: string
          title?: string | null
          updated_at?: string
        }
        Update: {
          audience?: string
          created_at?: string
          ends_on?: string
          id?: string
          kind?: string
          starts_on?: string
          tenant_id?: string
          title?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      trivia_streaks: {
        Row: {
          created_at: string
          current_streak: number
          display_name: string | null
          id: string
          last_played_on: string | null
          longest_streak: number
          player_key: string
          player_kind: string
          preteen_id: string | null
          teen_id: string | null
          tenant_id: string
          total_points: number
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          current_streak?: number
          display_name?: string | null
          id?: string
          last_played_on?: string | null
          longest_streak?: number
          player_key: string
          player_kind?: string
          preteen_id?: string | null
          teen_id?: string | null
          tenant_id: string
          total_points?: number
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          current_streak?: number
          display_name?: string | null
          id?: string
          last_played_on?: string | null
          longest_streak?: number
          player_key?: string
          player_kind?: string
          preteen_id?: string | null
          teen_id?: string | null
          tenant_id?: string
          total_points?: number
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      trustpilot_reviews: {
        Row: {
          body: string
          created_at: string
          display_order: number
          id: string
          is_published: boolean
          review_date: string | null
          review_url: string | null
          reviewer_location: string | null
          reviewer_name: string
          stars: number
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          display_order?: number
          id?: string
          is_published?: boolean
          review_date?: string | null
          review_url?: string | null
          reviewer_location?: string | null
          reviewer_name: string
          stars?: number
          title?: string | null
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          display_order?: number
          id?: string
          is_published?: boolean
          review_date?: string | null
          review_url?: string | null
          reviewer_location?: string | null
          reviewer_name?: string
          stars?: number
          title?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      trustpilot_settings: {
        Row: {
          created_at: string
          id: boolean
          is_enabled: boolean
          overall_score: number | null
          profile_url: string | null
          review_url: string | null
          total_reviews: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: boolean
          is_enabled?: boolean
          overall_score?: number | null
          profile_url?: string | null
          review_url?: string | null
          total_reviews?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: boolean
          is_enabled?: boolean
          overall_score?: number | null
          profile_url?: string | null
          review_url?: string | null
          total_reviews?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      unit_join_requests: {
        Row: {
          created_at: string
          decline_reason: string | null
          id: string
          member_id: string
          request_type: string
          requested_by: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          tenant_id: string
          unit_name: string | null
          updated_at: string
          wsf_centre_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decline_reason?: string | null
          id?: string
          member_id: string
          request_type: string
          requested_by?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          tenant_id: string
          unit_name?: string | null
          updated_at?: string
          wsf_centre_id?: string | null
        }
        Update: {
          created_at?: string
          decline_reason?: string | null
          id?: string
          member_id?: string
          request_type?: string
          requested_by?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          tenant_id?: string
          unit_name?: string | null
          updated_at?: string
          wsf_centre_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "unit_join_requests_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "unit_join_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "unit_join_requests_wsf_centre_id_fkey"
            columns: ["wsf_centre_id"]
            isOneToOne: false
            referencedRelation: "wsf_centres"
            referencedColumns: ["id"]
          },
        ]
      }
      unit_leader_assignments: {
        Row: {
          created_at: string
          id: string
          tenant_id: string
          unit_name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          tenant_id: string
          unit_name: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          tenant_id?: string
          unit_name?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "unit_leader_assignments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      unit_task_assignments: {
        Row: {
          acknowledged_at: string | null
          completed_at: string | null
          created_at: string
          id: string
          member_id: string
          status: string
          task_id: string
          tenant_id: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          acknowledged_at?: string | null
          completed_at?: string | null
          created_at?: string
          id?: string
          member_id: string
          status?: string
          task_id: string
          tenant_id: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          acknowledged_at?: string | null
          completed_at?: string | null
          created_at?: string
          id?: string
          member_id?: string
          status?: string
          task_id?: string
          tenant_id?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "unit_task_assignments_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "unit_task_assignments_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "unit_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "unit_task_assignments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      unit_task_comments: {
        Row: {
          assignment_id: string | null
          author_id: string
          body: string
          created_at: string
          id: string
          task_id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          assignment_id?: string | null
          author_id: string
          body: string
          created_at?: string
          id?: string
          task_id: string
          tenant_id: string
        }
        Update: {
          assignment_id?: string | null
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          task_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "unit_task_comments_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "unit_task_assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "unit_task_comments_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "unit_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "unit_task_comments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      unit_task_groups: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          service_date: string
          service_type: string
          tenant_id: string
          title: string | null
          unit_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          service_date: string
          service_type: string
          tenant_id: string
          title?: string | null
          unit_name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          service_date?: string
          service_type?: string
          tenant_id?: string
          title?: string | null
          unit_name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "unit_task_groups_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      unit_tasks: {
        Row: {
          created_at: string
          created_by: string
          description: string | null
          due_date: string | null
          group_id: string | null
          id: string
          priority: string
          service_date: string | null
          service_type: string | null
          status: string
          tenant_id: string
          title: string
          unit_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          description?: string | null
          due_date?: string | null
          group_id?: string | null
          id?: string
          priority?: string
          service_date?: string | null
          service_type?: string | null
          status?: string
          tenant_id: string
          title: string
          unit_name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string | null
          due_date?: string | null
          group_id?: string | null
          id?: string
          priority?: string
          service_date?: string | null
          service_type?: string | null
          status?: string
          tenant_id?: string
          title?: string
          unit_name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "unit_tasks_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "unit_task_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "unit_tasks_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          tenant_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          tenant_id?: string | null
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          tenant_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      user_tour_completions: {
        Row: {
          completed_at: string
          tour_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string
          tour_id: string
          user_id: string
        }
        Update: {
          completed_at?: string
          tour_id?: string
          user_id?: string
        }
        Relationships: []
      }
      wofbi_application_forms: {
        Row: {
          created_at: string
          enabled: boolean
          fields: NonNullable<Json>
          id: string
          intro_text: string | null
          tenant_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled?: boolean
          fields?: NonNullable<Json>
          id?: string
          intro_text?: string | null
          tenant_id: string
          title?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          fields?: NonNullable<Json>
          id?: string
          intro_text?: string | null
          tenant_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "wofbi_application_forms_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      wofbi_applications: {
        Row: {
          answers: NonNullable<Json>
          course_id: string | null
          created_at: string
          email: string
          first_name: string
          id: string
          last_name: string
          member_id: string | null
          notes: string | null
          phone: string | null
          registration_origin: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          session_id: string | null
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answers?: NonNullable<Json>
          course_id?: string | null
          created_at?: string
          email: string
          first_name: string
          id?: string
          last_name: string
          member_id?: string | null
          notes?: string | null
          phone?: string | null
          registration_origin?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          session_id?: string | null
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          answers?: NonNullable<Json>
          course_id?: string | null
          created_at?: string
          email?: string
          first_name?: string
          id?: string
          last_name?: string
          member_id?: string | null
          notes?: string | null
          phone?: string | null
          registration_origin?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          session_id?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "wofbi_applications_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "exam_titles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wofbi_applications_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wofbi_applications_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "exam_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wofbi_applications_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      wofbi_attendance_records: {
        Row: {
          checked_in_at: string
          checked_out_at: string | null
          created_at: string
          duration_minutes: number | null
          id: string
          member_id: string
          punctuality_note: string | null
          punctuality_rating: number | null
          registration_id: string
          session_id: string
          source: string
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          checked_in_at?: string
          checked_out_at?: string | null
          created_at?: string
          duration_minutes?: number | null
          id?: string
          member_id: string
          punctuality_note?: string | null
          punctuality_rating?: number | null
          registration_id: string
          session_id: string
          source?: string
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          checked_in_at?: string
          checked_out_at?: string | null
          created_at?: string
          duration_minutes?: number | null
          id?: string
          member_id?: string
          punctuality_note?: string | null
          punctuality_rating?: number | null
          registration_id?: string
          session_id?: string
          source?: string
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "wofbi_attendance_records_registration_id_fkey"
            columns: ["registration_id"]
            isOneToOne: false
            referencedRelation: "course_registrations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wofbi_attendance_records_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "wofbi_attendance_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      wofbi_attendance_sessions: {
        Row: {
          course_id: string
          created_at: string
          created_by: string | null
          id: string
          late_after: string | null
          notes: string | null
          qr_token: string
          scheduled_close_at: string | null
          scheduled_open_at: string | null
          session_date: string
          session_id: string | null
          status: string
          subject_id: string | null
          tenant_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          late_after?: string | null
          notes?: string | null
          qr_token?: string
          scheduled_close_at?: string | null
          scheduled_open_at?: string | null
          session_date: string
          session_id?: string | null
          status?: string
          subject_id?: string | null
          tenant_id: string
          title: string
          updated_at?: string
        }
        Update: {
          course_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          late_after?: string | null
          notes?: string | null
          qr_token?: string
          scheduled_close_at?: string | null
          scheduled_open_at?: string | null
          session_date?: string
          session_id?: string | null
          status?: string
          subject_id?: string | null
          tenant_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "wofbi_attendance_sessions_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "exam_titles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wofbi_attendance_sessions_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "exam_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wofbi_attendance_sessions_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "exam_subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      wofbi_course_reports: {
        Row: {
          content: NonNullable<Json>
          course_id: string
          created_at: string
          created_by: string | null
          id: string
          session_id: string | null
          status: string
          tenant_id: string
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content?: NonNullable<Json>
          course_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          session_id?: string | null
          status?: string
          tenant_id: string
          title?: string | null
          updated_at?: string
        }
        Update: {
          content?: NonNullable<Json>
          course_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          session_id?: string | null
          status?: string
          tenant_id?: string
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "wofbi_course_reports_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "exam_titles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wofbi_course_reports_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "exam_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wofbi_course_reports_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      wofbi_feedback_forms: {
        Row: {
          created_at: string
          enabled: boolean
          fields: NonNullable<Json>
          id: string
          intro_text: string | null
          tenant_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled?: boolean
          fields?: NonNullable<Json>
          id?: string
          intro_text?: string | null
          tenant_id: string
          title?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          fields?: NonNullable<Json>
          id?: string
          intro_text?: string | null
          tenant_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "wofbi_feedback_forms_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      wofbi_feedback_responses: {
        Row: {
          answers: NonNullable<Json>
          course_id: string | null
          created_at: string
          id: string
          member_id: string | null
          registration_id: string | null
          session_id: string | null
          submitted_at: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answers?: NonNullable<Json>
          course_id?: string | null
          created_at?: string
          id?: string
          member_id?: string | null
          registration_id?: string | null
          session_id?: string | null
          submitted_at?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          answers?: NonNullable<Json>
          course_id?: string | null
          created_at?: string
          id?: string
          member_id?: string | null
          registration_id?: string | null
          session_id?: string | null
          submitted_at?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "wofbi_feedback_responses_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wofbi_feedback_responses_registration_id_fkey"
            columns: ["registration_id"]
            isOneToOne: true
            referencedRelation: "course_registrations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wofbi_feedback_responses_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "exam_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wofbi_feedback_responses_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      wsf_attendance: {
        Row: {
          centre_id: string
          created_at: string
          id: string
          meeting_date: string
          member_id: string
          notes: string | null
          present: boolean | null
          recorded_by: string | null
          tenant_id: string | null
        }
        ComputedFields: never
        Insert: {
          centre_id: string
          created_at?: string
          id?: string
          meeting_date: string
          member_id: string
          notes?: string | null
          present?: boolean | null
          recorded_by?: string | null
          tenant_id?: string | null
        }
        Update: {
          centre_id?: string
          created_at?: string
          id?: string
          meeting_date?: string
          member_id?: string
          notes?: string | null
          present?: boolean | null
          recorded_by?: string | null
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "wsf_attendance_centre_id_fkey"
            columns: ["centre_id"]
            isOneToOne: false
            referencedRelation: "wsf_centres"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wsf_attendance_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wsf_attendance_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      wsf_attendance_reports: {
        Row: {
          centre_id: string
          children: number
          created_at: string
          female: number
          first_timers: number
          held_at_home_cell: boolean
          id: string
          male: number
          meeting_date: string
          notes: string | null
          reported_by: string | null
          tenant_id: string | null
          testimonies: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          centre_id: string
          children?: number
          created_at?: string
          female?: number
          first_timers?: number
          held_at_home_cell?: boolean
          id?: string
          male?: number
          meeting_date: string
          notes?: string | null
          reported_by?: string | null
          tenant_id?: string | null
          testimonies?: number
          updated_at?: string
        }
        Update: {
          centre_id?: string
          children?: number
          created_at?: string
          female?: number
          first_timers?: number
          held_at_home_cell?: boolean
          id?: string
          male?: number
          meeting_date?: string
          notes?: string | null
          reported_by?: string | null
          tenant_id?: string | null
          testimonies?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "wsf_attendance_reports_centre_id_fkey"
            columns: ["centre_id"]
            isOneToOne: false
            referencedRelation: "wsf_centres"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wsf_attendance_reports_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      wsf_centres: {
        Row: {
          address: string | null
          city: string | null
          coverage_postcodes: string | null
          created_at: string
          host_member_id: string | null
          host_name: string | null
          id: string
          is_active: boolean | null
          leader_id: string | null
          location: string | null
          meeting_day: string | null
          meeting_time: string | null
          name: string
          postcode: string | null
          tenant_id: string | null
          updated_at: string
          zone_id: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          city?: string | null
          coverage_postcodes?: string | null
          created_at?: string
          host_member_id?: string | null
          host_name?: string | null
          id?: string
          is_active?: boolean | null
          leader_id?: string | null
          location?: string | null
          meeting_day?: string | null
          meeting_time?: string | null
          name: string
          postcode?: string | null
          tenant_id?: string | null
          updated_at?: string
          zone_id?: string | null
        }
        Update: {
          address?: string | null
          city?: string | null
          coverage_postcodes?: string | null
          created_at?: string
          host_member_id?: string | null
          host_name?: string | null
          id?: string
          is_active?: boolean | null
          leader_id?: string | null
          location?: string | null
          meeting_day?: string | null
          meeting_time?: string | null
          name?: string
          postcode?: string | null
          tenant_id?: string | null
          updated_at?: string
          zone_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "wsf_centres_leader_id_fkey"
            columns: ["leader_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wsf_centres_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wsf_centres_zone_id_fkey"
            columns: ["zone_id"]
            isOneToOne: false
            referencedRelation: "wsf_zones"
            referencedColumns: ["id"]
          },
        ]
      }
      wsf_zones: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "wsf_zones_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      youth_checkin_link_keys: {
        Row: {
          created_at: string
          kind: string
          link_key: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          kind: string
          link_key?: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          kind?: string
          link_key?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "youth_checkin_link_keys_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _create_billing_doc: {
        Args: {
          _currency: string
          _items: Json
          _notes: string
          _payment: string
          _source: string
          _status: string
          _sub: string
          _tenant: string
          _topup: string
          _total: number
          _type: string
        }
        Returns: string
      }
      accept_tenant_invitation: {
        Args: { _invitation_id: string }
        Returns: undefined
      }
      accept_tenant_invitation_by_token: {
        Args: { _allow_email_mismatch?: boolean; _token: string }
        Returns: {
          tenant_slug: string
        }[]
      }
      account_disabled: { Args: { _user_id: string }; Returns: boolean }
      add_call_minutes_for_topup: {
        Args: { _session_id: string }
        Returns: number
      }
      add_member_unit: {
        Args: { _member: string; _unit: string }
        Returns: undefined
      }
      add_sms_credits_for_topup: {
        Args: { _session_id: string }
        Returns: number
      }
      admin_adjust_sms_credits: {
        Args: { _delta: number; _tenant_id: string }
        Returns: number
      }
      admin_personal_notes_users: {
        Args: {
          _limit?: number
          _offset?: number
          _search?: string
          _state?: string
        }
        Returns: {
          cancel_at_period_end: boolean
          church_names: string[]
          current_period_end: string
          email: string
          email_confirmed: boolean
          full_name: string
          has_billing_account: boolean
          note_count: number
          override_mode: string
          override_reason: string
          override_until: string
          plan_state: string
          signed_up_at: string
          total_count: number
          user_id: string
        }[]
      }
      admin_remove_scoreboard_nickname: {
        Args: { _user_id: string }
        Returns: string
      }
      admin_scoreboard_nicknames: {
        Args: { _limit?: number; _offset?: number; _search?: string }
        Returns: {
          email: string
          joined_at: string
          nickname: string
          total_count: number
          user_id: string
        }[]
      }
      altar_ministry_user_ids: {
        Args: { _tenant_id: string }
        Returns: string[]
      }
      announcement_like_count: {
        Args: { _announcement_id: string }
        Returns: number
      }
      announcement_like_stats: {
        Args: { _since?: string; _tenant_id: string }
        Returns: {
          announcement_id: string
          day: string
          likes: number
        }[]
      }
      announcement_report_list: {
        Args: { _tenant_id: string }
        Returns: {
          created_at: string
          id: string
          is_published: boolean
          publish_date: string
          target_audience: string
          title: string
        }[]
      }
      announcement_visible_to_me: {
        Args: { _audience: string; _tenant_id: string }
        Returns: boolean
      }
      approve_course_registration: {
        Args: { _registration_id: string }
        Returns: {
          id: string
          status: string
          student_number: string
        }[]
      }
      approve_join_request: {
        Args: { p_request_id: string }
        Returns: undefined
      }
      archive_child: { Args: { _child_id: string }; Returns: undefined }
      attendance_session_note: {
        Args: { _session_id: string }
        Returns: string
      }
      audit_label_for_table: { Args: { _t: string }; Returns: string }
      audit_module_for_table: { Args: { _t: string }; Returns: string }
      auto_link_member_by_email:
        | { Args: { _email: string; _user_id: string }; Returns: string }
        | {
            Args: { _email: string; _tenant_id?: string; _user_id: string }
            Returns: string
          }
      auto_manage_exam_sessions: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      auto_manage_wofbi_sessions: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      book_pastoral_appointment: {
        Args: {
          _member_id?: string
          _mode: string
          _pastor_user_id: string
          _reason?: string
          _starts_at: string
          _tenant_id: string
        }
        Returns: string
      }
      call_cycle_start: { Args: { _tenant_id: string }; Returns: string }
      call_minute_price_for_tenant: {
        Args: { _tenant_id: string }
        Returns: number
      }
      call_minutes_used: { Args: { _tenant_id: string }; Returns: number }
      call_usage_monthly: {
        Args: { _since: string; _tenant_id: string }
        Returns: {
          calls: number
          connected: number
          failed: number
          minutes: number
          month_key: string
          seconds: number
        }[]
      }
      can_admin_member_photo_folder: {
        Args: { _folder: string }
        Returns: boolean
      }
      can_manage_unit_task: {
        Args: { _task_id: string; _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      can_read_traffic: { Args: { _tenant_id: string }; Returns: boolean }
      can_view_member_photo_folder: {
        Args: { _folder: string }
        Returns: boolean
      }
      can_write_sermon_notes: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      cancel_call_bank_topup: {
        Args: { _topup_id: string }
        Returns: undefined
      }
      cancel_pastoral_appointment: {
        Args: { _appointment_id: string; _reason?: string }
        Returns: undefined
      }
      cancel_sms_bank_topup: { Args: { _topup_id: string }; Returns: undefined }
      cancel_subscription_bank_payment: {
        Args: { _payment_id: string }
        Returns: boolean
      }
      cancel_verified_pastoral_appointment: {
        Args: { _appointment: string; _check: string; _secret: string }
        Returns: undefined
      }
      cascade_delete_bible_school_records: {
        Args: { _course_id?: string; _member_id: string }
        Returns: Json
      }
      check_and_bump_rate_limit: {
        Args: {
          _endpoint: string
          _ip_hash: string
          _limit: number
          _window_minutes?: number
        }
        Returns: boolean
      }
      check_tenant_storage_quota: {
        Args: { _added_bytes?: number; _tenant_id: string }
        Returns: boolean
      }
      checkin_child: {
        Args: { _child_id: string; _parent_member_id: string; _pin: string }
        Returns: {
          child_id: string
          created_at: string
          dropoff_at: string
          dropoff_parent_member_id: string
          dropoff_worker_user_id: string
          failed_release_attempts: number
          id: string
          notes: string | null
          override_reason: string | null
          pickup_adult_member_id: string | null
          pickup_at: string | null
          pickup_delegation_id: string | null
          pickup_method: string | null
          pickup_worker_user_id: string | null
          pin_code_hash: string
          release_locked_until: string | null
          service_date: string
          status: string
          tenant_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "child_checkins"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      checkins_matching_pin: {
        Args: { _checkin_ids: string[]; _pin: string }
        Returns: string[]
      }
      child_code_seal: { Args: { _hash: string }; Returns: string }
      child_is_archived: { Args: { _child_id: string }; Returns: boolean }
      child_is_current: { Args: { _child_id: string }; Returns: boolean }
      children_church_family_search: {
        Args: { _tenant_id: string; _term: string }
        Returns: Json
      }
      choose_personal_reading_plan: {
        Args: { _plan: string }
        Returns: undefined
      }
      claim_member: { Args: { _token: string }; Returns: Json }
      clone_exam_subjects_to_session: {
        Args: {
          p_course_id: string
          p_from_session: string
          p_include_questions?: boolean
          p_tenant_id: string
          p_to_session: string
        }
        Returns: Json
      }
      confirm_call_bank_topup: { Args: { _topup_id: string }; Returns: number }
      confirm_sms_bank_topup: {
        Args: { _notes?: string; _topup_id: string }
        Returns: number
      }
      confirm_subscription_bank_payment: {
        Args: { _notes?: string; _payment_id: string }
        Returns: boolean
      }
      consume_sms_credits: {
        Args: { _n: number; _tenant_id: string }
        Returns: number
      }
      count_pending_join_requests_for_user: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: number
      }
      create_tenant_owner: {
        Args: { p_tenant_id: string; p_user_id: string }
        Returns: undefined
      }
      crypt_pin: { Args: { _pin: string }; Returns: string }
      current_user_in_tenant_text: {
        Args: { _tenant: string }
        Returns: boolean
      }
      decline_join_request: {
        Args: { p_reason?: string; p_request_id: string }
        Returns: undefined
      }
      delete_bible_school_application_only: {
        Args: { _application_id: string }
        Returns: Json
      }
      delete_bible_school_registration_only: {
        Args: { _registration_id: string }
        Returns: Json
      }
      dispatch_followup_notice: {
        Args: {
          _actor: string
          _event: string
          _id: string
          _status?: string
          _tenant: string
        }
        Returns: undefined
      }
      dispatch_new_tenant_notice: {
        Args: { _tenant: string }
        Returns: undefined
      }
      dispatch_pastoral_appointment_notice: {
        Args: {
          _actor: string
          _appointment_id: string
          _event: string
          _tenant_id: string
        }
        Returns: undefined
      }
      dispatch_pastoral_assignment_notice: {
        Args: { _case_id: string; _new: boolean; _tenant_id: string }
        Returns: undefined
      }
      dispatch_pastoral_record_notice: {
        Args: {
          _actor: string
          _event: string
          _kind: string
          _record_id: string
          _tenant_id: string
        }
        Returns: undefined
      }
      ensure_church_unit: {
        Args: { _name: string; _tenant: string }
        Returns: undefined
      }
      ensure_trivia_quizzes: {
        Args: { _tenant_id: string }
        Returns: undefined
      }
      event_visible_to_me: {
        Args: { _audience: string; _tenant_id: string }
        Returns: boolean
      }
      expire_stale_followup_messages: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      get_active_church_unit_names: {
        Args: { _tenant_slug?: string }
        Returns: {
          id: string
          name: string
        }[]
      }
      get_active_wsf_centre_names: {
        Args: { _tenant_slug?: string }
        Returns: {
          id: string
          name: string
        }[]
      }
      get_billing_bank_details: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_dashboard_stats: { Args: { _tenant_id: string }; Returns: Json }
      get_exam_questions_safe: {
        Args: { _subject_id?: string; _training_type?: string }
        Returns: {
          answer_count: number
          id: string
          option_a: string
          option_b: string
          option_c: string
          option_d: string
          points: number
          question_text: string
          question_type: string
          sort_order: number
          subject_id: string
          tenant_id: string
          training_type: string
        }[]
      }
      get_exam_questions_with_answers: {
        Args: {
          _subject_id?: string
          _tenant_id: string
          _training_type?: string
        }
        Returns: {
          answer_count: number
          correct_answer: string
          created_at: string
          id: string
          option_a: string
          option_b: string
          option_c: string
          option_d: string
          points: number
          question_text: string
          question_type: string
          sort_order: number
          subject_id: string
          tenant_id: string
          training_type: string
        }[]
      }
      get_invitation_details: {
        Args: { _token: string }
        Returns: {
          email: string
          expired: boolean
          role: string
          status: string
          tenant_id: string
          tenant_name: string
          tenant_slug: string
        }[]
      }
      get_preteen_open_checkins: {
        Args: { _qr_token: string }
        Returns: {
          preteen_id: string
        }[]
      }
      get_preteen_session_by_token: {
        Args: { _qr_token: string }
        Returns: {
          id: string
          session_date: string
          status: string
          tenant_id: string
          title: string
        }[]
      }
      get_public_consent_settings: {
        Args: { _tenant_id: string }
        Returns: {
          key: string
          value: Json
        }[]
      }
      get_public_courses_for_tenant: {
        Args: { _tenant_id: string }
        Returns: {
          description: string
          id: string
          name: string
        }[]
      }
      get_public_wofbi_application_form: {
        Args: { _tenant_id: string }
        Returns: {
          enabled: boolean
          fields: Json
          intro_text: string
          title: string
        }[]
      }
      get_teen_open_checkins: {
        Args: { _qr_token: string }
        Returns: {
          teen_id: string
        }[]
      }
      get_teen_session_by_token: {
        Args: { _qr_token: string }
        Returns: {
          id: string
          session_date: string
          status: string
          tenant_id: string
          title: string
        }[]
      }
      get_tenant_by_slug: {
        Args: { _slug: string }
        Returns: {
          id: string
          logo_url: string
          name: string
          settings: Json
          slug: string
        }[]
      }
      get_tenant_message_usage: {
        Args: { _tenant_id: string }
        Returns: {
          sms_count: number
          whatsapp_count: number
        }[]
      }
      get_tenant_storage_usage_mb: {
        Args: { _tenant_id: string }
        Returns: number
      }
      get_traffic_by_tenant: {
        Args: { _from: string; _to: string }
        Returns: {
          page_views: number
          tenant_id: string
          tenant_name: string
          visitors: number
        }[]
      }
      get_traffic_countries: {
        Args: {
          _from: string
          _limit?: number
          _tenant_id: string
          _to: string
        }
        Returns: {
          country: string
          visitors: number
        }[]
      }
      get_traffic_devices: {
        Args: { _from: string; _tenant_id: string; _to: string }
        Returns: {
          device: string
          visitors: number
        }[]
      }
      get_traffic_locations: {
        Args: {
          _from: string
          _limit?: number
          _tenant_id: string
          _to: string
        }
        Returns: {
          city: string
          country: string
          page_views: number
          visitors: number
        }[]
      }
      get_traffic_series: {
        Args: { _from: string; _tenant_id: string; _to: string }
        Returns: {
          day: string
          page_views: number
          visitors: number
        }[]
      }
      get_traffic_sources: {
        Args: {
          _from: string
          _limit?: number
          _tenant_id: string
          _to: string
        }
        Returns: {
          source: string
          visitors: number
        }[]
      }
      get_traffic_summary: {
        Args: { _from: string; _tenant_id: string; _to: string }
        Returns: {
          avg_duration_seconds: number
          bounce_rate: number
          page_views: number
          views_per_visit: number
          visitors: number
        }[]
      }
      get_traffic_top_pages: {
        Args: {
          _from: string
          _limit?: number
          _tenant_id: string
          _to: string
        }
        Returns: {
          page_views: number
          path: string
          visitors: number
        }[]
      }
      get_training_attendee_candidates: {
        Args: { _tenant_id: string }
        Returns: {
          email: string
          first_name: string
          id: string
          last_name: string
        }[]
      }
      get_trivia_leaderboard: {
        Args: {
          _audience?: string
          _limit?: number
          _scope?: string
          _tenant_id: string
        }
        Returns: {
          current_streak: number
          display_name: string
          player_key: string
          player_kind: string
          plays: number
          points: number
        }[]
      }
      get_trivia_quiz_safe: {
        Args: { _quiz_id: string; _tenant_id: string }
        Returns: {
          difficulty: string
          options: Json
          prompt: string
          q_position: number
          question_id: string
          reference: string
        }[]
      }
      get_upcoming_birthdays: {
        Args: { _days_ahead?: number; _tenant_id: string }
        Returns: {
          church_unit: string
          date_of_birth: string
          email: string
          first_name: string
          id: string
          last_name: string
          phone: string
          photo_url: string
        }[]
      }
      has_role:
        | {
            Args: {
              _role: Database["public"]["Enums"]["app_role"]
              _user_id: string
            }
            Returns: boolean
          }
        | {
            Args: {
              _role: Database["public"]["Enums"]["app_role"]
              _tenant_id: string
              _user_id: string
            }
            Returns: boolean
          }
      holds_super_admin_role: { Args: { _user_id: string }; Returns: boolean }
      invitation_sender_allowed: {
        Args: { _invited_by: string; _role: string; _tenant_id: string }
        Returns: boolean
      }
      is_admin: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      is_altar_ministry_leader: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      is_altar_ministry_member: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      is_assigned_referral_leader_for_member: {
        Args: { _member_id: string; _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      is_assigned_unit_task: {
        Args: { _task_id: string; _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      is_child_active_today: {
        Args: { _child_id: string; _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      is_child_co_parent: {
        Args: { _child_id: string; _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      is_child_primary_guardian: {
        Args: { _child_id: string; _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      is_children_church_leader: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      is_children_church_member: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      is_followup_team_member: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      is_home_cell_leader_for_centre: {
        Args: { _centre_id: string; _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      is_inventory_manager: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      is_life_event_approver: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      is_pastoral_staff: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      is_registered_bible_school_student: {
        Args: { _course_id: string; _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      is_reports_officer: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      is_teens_unit_leader: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      is_teens_unit_member: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      is_tenant_admin: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      is_tenant_owner: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      is_training_rep_leader: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      is_training_rep_member: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      is_transport_staff: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      is_transport_unit_member: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      is_unit_leader_for_member: {
        Args: { _church_unit: string; _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      is_unit_leader_for_session: {
        Args: { _tenant_id: string; _unit: string; _user_id: string }
        Returns: boolean
      }
      is_wsf_leader_for_centre: {
        Args: { _centre_id: string; _user_id: string }
        Returns: boolean
      }
      is_wsf_leader_for_session: {
        Args: { _tenant_id: string; _unit: string; _user_id: string }
        Returns: boolean
      }
      join_personal_scoreboard: { Args: { _nickname: string }; Returns: string }
      jsonb_diff: {
        Args: { _ignore?: string[]; _new: Json; _old: Json }
        Returns: Json
      }
      leave_personal_scoreboard: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      life_event_can_submit_for: {
        Args: { _member_id: string; _tenant_id: string }
        Returns: boolean
      }
      life_event_care_status: {
        Args: { _stage: Database["public"]["Enums"]["life_event_stage"] }
        Returns: Database["public"]["Enums"]["pastoral_care_status"]
      }
      life_event_label: { Args: { _subtype: string }; Returns: string }
      life_event_route_for: {
        Args: { _exclude: string; _member_id: string; _tenant_id: string }
        Returns: {
          kind: string
          label: string
          user_id: string
        }[]
      }
      life_event_route_options: {
        Args: { _member_id: string; _tenant_id: string }
        Returns: {
          kind: string
          label: string
        }[]
      }
      list_child_guardians: {
        Args: { _child_id: string; _tenant_id: string }
        Returns: {
          can_pickup: boolean
          child_id: string
          email: string
          first_name: string
          id: string
          last_name: string
          member_id: string
          phone: string
          relationship: string
        }[]
      }
      list_consented_preteens_for_session: {
        Args: { _qr_token: string }
        Returns: {
          first_name: string
          has_self_pin: boolean
          id: string
          last_name: string
        }[]
      }
      list_consented_teens_for_session: {
        Args: { _qr_token: string }
        Returns: {
          first_name: string
          has_self_pin: boolean
          id: string
          last_name: string
        }[]
      }
      list_open_preteen_sessions: {
        Args: { _link_key?: string; _tenant_slug: string }
        Returns: {
          id: string
          qr_token: string
          session_date: string
          start_time: string
          title: string
        }[]
      }
      list_open_teen_sessions: {
        Args: { _link_key?: string; _tenant_slug: string }
        Returns: {
          id: string
          qr_token: string
          session_date: string
          start_time: string
          title: string
        }[]
      }
      list_open_wofbi_sessions: {
        Args: { _tenant_slug: string }
        Returns: {
          course_name: string
          id: string
          qr_token: string
          session_date: string
          title: string
        }[]
      }
      log_wofbi_activity: {
        Args: {
          _action: string
          _details?: Json
          _entity_id?: string
          _entity_type: string
          _message?: string
          _tenant_id: string
          _title?: string
        }
        Returns: Json
      }
      manage_public_pastoral_appointment: {
        Args: { _appointment_id: string; _reason?: string; _status: string }
        Returns: undefined
      }
      mark_personal_reading_day: {
        Args: { _day: number; _plan: string }
        Returns: undefined
      }
      member_eligible_for_session: {
        Args: { _member_id: string; _session_id: string }
        Returns: boolean
      }
      mfa_satisfied: { Args: Record<PropertyKey, never>; Returns: boolean }
      my_admin_tenant_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      my_attempted_subject: { Args: { _subject_id: string }; Returns: boolean }
      my_children_church_tenant_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      my_course: { Args: { _course_id: string }; Returns: boolean }
      my_followup_team_tenant_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      my_is_admin_everywhere: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      my_led_wsf_centre_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      my_pricing_plan_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      my_referred_member_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      my_removed_scoreboard_nickname: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      my_scoreboard_nickname: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      my_tenant_ids: { Args: Record<PropertyKey, never>; Returns: string[] }
      my_tenant_ids_with_role: {
        Args: { _role: Database["public"]["Enums"]["app_role"] }
        Returns: string[]
      }
      my_wsf_centre: { Args: { _centre_id: string }; Returns: boolean }
      next_invoice_number: {
        Args: { _doc_type: string; _tenant_id: string }
        Returns: string
      }
      next_student_number: {
        Args: {
          _completion_date: string
          _course_id: string
          _tenant_id: string
        }
        Returns: string
      }
      notify_all_users:
        | {
            Args: {
              _message: string
              _reference_id?: string
              _reference_type?: string
              _title: string
              _type?: string
            }
            Returns: undefined
          }
        | {
            Args: {
              _message: string
              _reference_id?: string
              _reference_type?: string
              _tenant_id?: string
              _title: string
              _type?: string
            }
            Returns: undefined
          }
      password_recently_confirmed: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      pastor_can_manage_own_times: {
        Args: { _tenant_id: string }
        Returns: boolean
      }
      pastor_candidate_options: {
        Args: { _search?: string; _tenant_id: string }
        Returns: {
          full_name: string
          user_id: string
        }[]
      }
      pastor_open_slots: {
        Args: { _from: string; _tenant_id: string; _to: string }
        Returns: {
          ends_at: string
          location: string
          modes: string[]
          pastor_name: string
          pastor_user_id: string
          slot_date: string
          slot_time: string
          starts_at: string
        }[]
      }
      pastor_slots_internal: {
        Args: { _from: string; _tenant_id: string; _to: string }
        Returns: {
          ends_at: string
          location: string
          modes: string[]
          pastor_user_id: string
          slot_date: string
          slot_time: string
          starts_at: string
          video_link: string
        }[]
      }
      pastoral_link_ok: { Args: { _value: string }; Returns: boolean }
      pastoral_member_options: {
        Args: { _search?: string; _tenant_id: string }
        Returns: {
          first_name: string
          id: string
          last_name: string
        }[]
      }
      pastoral_new_meeting_link: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      pastoral_person_name: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: string
      }
      pastoral_tz: { Args: { _tenant_id: string }; Returns: string }
      person_in_tenant: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      personal_reading_plan_length: { Args: { _plan: string }; Returns: number }
      personal_reading_summary: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      personal_scoreboard: {
        Args: { _period?: string }
        Returns: {
          is_me: boolean
          nickname: string
          place: number
          points: number
        }[]
      }
      preteen_checkin: {
        Args: { _pin?: string; _preteen_id: string; _qr_token: string }
        Returns: Json
      }
      preteen_self_approve: { Args: { _enrolment_id: string }; Returns: Json }
      preteen_self_check_enrolment: {
        Args: { _enrolment_id: string }
        Returns: Json
      }
      preteen_self_checkin: {
        Args: { _pin: string; _preteen_id: string; _qr_token: string }
        Returns: Json
      }
      preteen_self_reject: { Args: { _enrolment_id: string }; Returns: Json }
      preteen_self_request_enrolment: {
        Args: { _preteen_id: string; _qr_token: string }
        Returns: Json
      }
      preteen_self_set_pin: {
        Args: { _claim?: string; _enrolment_id: string; _pin: string }
        Returns: Json
      }
      public_pastoral_slots: {
        Args: { _from: string; _tenant_id: string; _to: string }
        Returns: {
          ends_at: string
          modes: string[]
          pastor_name: string
          pastor_user_id: string
          slot_date: string
          slot_time: string
          starts_at: string
        }[]
      }
      purge_old_analytics_page_views: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      register_walkin_family: {
        Args: {
          _children: Json
          _consent?: Json
          _parent: Json
          _tenant_id: string
        }
        Returns: Json
      }
      release_child: {
        Args: {
          _adult_member_id?: string
          _checkin_id: string
          _delegation_code?: string
          _method: string
          _notes?: string
          _override_reason?: string
          _pin?: string
        }
        Returns: {
          child_id: string
          created_at: string
          dropoff_at: string
          dropoff_parent_member_id: string
          dropoff_worker_user_id: string
          failed_release_attempts: number
          id: string
          notes: string | null
          override_reason: string | null
          pickup_adult_member_id: string | null
          pickup_at: string | null
          pickup_delegation_id: string | null
          pickup_method: string | null
          pickup_worker_user_id: string | null
          pin_code_hash: string
          release_locked_until: string | null
          service_date: string
          status: string
          tenant_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "child_checkins"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      remove_member_unit: {
        Args: { _member: string; _unit: string }
        Returns: undefined
      }
      request_call_bank_topup: {
        Args: { _minutes: number; _tenant_id: string }
        Returns: {
          amount: number
          confirmed_by: string | null
          created_at: string
          created_by: string | null
          currency: string
          id: string
          method: string
          minutes: number
          paid_at: string | null
          reference: string | null
          reversed_units: number
          status: string
          stripe_session_id: string | null
          tenant_id: string
          unit_price: number
        }
        SetofOptions: {
          from: "*"
          to: "call_minute_topups"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      request_sms_bank_topup: {
        Args: { _quantity: number; _tenant_id: string }
        Returns: {
          amount: number
          confirmed_by: string | null
          created_at: string
          created_by: string | null
          currency: string
          id: string
          method: string
          notes: string | null
          paid_at: string | null
          quantity: number
          reference: string | null
          reversed_units: number
          status: string
          stripe_session_id: string | null
          tenant_id: string
          unit_price: number
        }
        SetofOptions: {
          from: "*"
          to: "sms_topups"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      request_subscription_bank_payment: {
        Args: { _tenant_id: string }
        Returns: {
          amount: number
          confirmed_by: string | null
          created_at: string
          currency: string
          id: string
          includes_setup_fee: boolean
          notes: string | null
          payment_date: string
          payment_method: string | null
          recorded_by: string | null
          reference: string | null
          status: string
          stripe_payment_intent_id: string | null
          subscription_id: string | null
          tenant_id: string
        }
        SetofOptions: {
          from: "*"
          to: "tenant_payments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      reserve_public_pastoral_appointment: {
        Args: {
          _check: string
          _mode: string
          _pastor: string
          _reason: string
          _secret: string
          _start: string
        }
        Returns: string
      }
      reset_checkin_pin: {
        Args: { _checkin_id: string; _pin: string }
        Returns: undefined
      }
      resolve_exam_session_for_course: {
        Args: { _course_id: string; _on_date: string; _tenant_id: string }
        Returns: string
      }
      reverse_topup_for_refund: {
        Args: { _fraction: number; _kind: string; _session_id: string }
        Returns: number
      }
      rpc_probe_blocked: {
        Args: { _fn: string; _user_id: string }
        Returns: boolean
      }
      search_tenant_members_for_guardian: {
        Args: { _q: string; _tenant_id: string }
        Returns: {
          email: string
          first_name: string
          id: string
          last_name: string
        }[]
      }
      send_renewal_reminders: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      session_account_disabled: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      session_open_for_self_checkin: {
        Args: { _session_id: string }
        Returns: boolean
      }
      set_billing_bank_details: { Args: { _text: string }; Returns: undefined }
      sms_cycle_start_for: { Args: { _tenant_id: string }; Returns: string }
      sms_media_uploaded_by: {
        Args: { _path: string; _user_id: string }
        Returns: boolean
      }
      sms_unit_price_for_tenant: {
        Args: { _tenant_id: string }
        Returns: number
      }
      sms_units_used: {
        Args: { _channel: string; _since: string; _tenant_id: string }
        Returns: number
      }
      start_personal_reading_check: {
        Args: { _day: number; _plan: string }
        Returns: Json
      }
      start_personal_trivia: { Args: Record<PropertyKey, never>; Returns: Json }
      start_trivia_attempt: {
        Args: {
          _child_id?: string
          _player_kind?: string
          _quiz_id: string
          _tenant_id: string
        }
        Returns: undefined
      }
      submit_life_event: {
        Args: {
          _event_date: string
          _member_id: string
          _notes: string
          _pastor_requested: boolean
          _route: string[]
          _subject_name: string
          _subtype: Database["public"]["Enums"]["life_event_subtype"]
          _tenant_id: string
        }
        Returns: string
      }
      submit_personal_reading_check: {
        Args: { _answers: Json; _day: number; _plan: string }
        Returns: Json
      }
      submit_personal_trivia: {
        Args: { _answers: Json; _duration_seconds?: number; _quiz_date: string }
        Returns: Json
      }
      submit_trivia_attempt: {
        Args: {
          _answers: Json
          _child_id?: string
          _duration_seconds?: number
          _player_kind?: string
          _quiz_id: string
          _tenant_id: string
        }
        Returns: Json
      }
      suspended_tenant_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      task_is_in_user_unit: {
        Args: { _task_id: string; _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      teen_checkin: {
        Args: { _pin?: string; _qr_token: string; _teen_id: string }
        Returns: Json
      }
      teen_self_approve: { Args: { _enrolment_id: string }; Returns: Json }
      teen_self_check_enrolment: {
        Args: { _enrolment_id: string }
        Returns: Json
      }
      teen_self_checkin: {
        Args: { _pin: string; _qr_token: string; _teen_id: string }
        Returns: Json
      }
      teen_self_reject: { Args: { _enrolment_id: string }; Returns: Json }
      teen_self_request_enrolment: {
        Args: { _qr_token: string; _teen_id: string }
        Returns: Json
      }
      teen_self_set_pin: {
        Args: { _claim?: string; _enrolment_id: string; _pin: string }
        Returns: Json
      }
      tenant_is_suspended: { Args: { _tenant_id: string }; Returns: boolean }
      traffic_live_days: {
        Args: { _from: string; _to: string }
        Returns: {
          day: string
        }[]
      }
      unmark_personal_reading_day: {
        Args: { _day: number; _plan: string }
        Returns: undefined
      }
      update_own_member_profile:
        | {
            Args: {
              _address?: string
              _city?: string
              _date_of_birth?: string
              _email?: string
              _emergency_contact_name?: string
              _emergency_contact_phone?: string
              _first_name?: string
              _gender?: string
              _last_name?: string
              _member_id: string
              _notes?: string
              _phone?: string
              _photo_url?: string
              _postcode?: string
            }
            Returns: undefined
          }
        | {
            Args: {
              _address?: string
              _attended_foundation_school?: boolean
              _baptized_by_immersion?: boolean
              _bcc_completed?: boolean
              _bfc_completed?: boolean
              _church_unit?: string
              _city?: string
              _date_of_birth?: string
              _email?: string
              _emergency_contact_name?: string
              _emergency_contact_phone?: string
              _first_name?: string
              _gender?: string
              _holy_spirit_baptism?: boolean
              _how_did_you_hear?: string
              _last_name?: string
              _lcc_completed?: boolean
              _ldc_completed?: boolean
              _live_work_in_city?: boolean
              _member_id: string
              _membership_status?: string
              _nationality?: string
              _notes?: string
              _occupation?: string
              _phone?: string
              _photo_url?: string
              _postcode?: string
              _preferred_contact_modes?: string
              _water_baptism?: boolean
              _winners_satellite?: boolean
              _wofbi_highest_level?: string
              _workers_in_training?: boolean
              _worshipped_at_other_wci?: boolean
              _worshipped_before?: boolean
              _worshipped_when_where?: string
              _would_like_to_join?: boolean
              _wsf_centre_id?: string
            }
            Returns: undefined
          }
      update_pastoral_appointment: {
        Args: {
          _appointment_id: string
          _location?: string
          _status: string
          _video_link?: string
        }
        Returns: undefined
      }
      upsert_own_member_profile: {
        Args: {
          p_address?: string
          p_attended_foundation_school?: boolean
          p_baptized_by_immersion?: boolean
          p_bcc_completed?: boolean
          p_bfc_completed?: boolean
          p_church_unit?: string
          p_city?: string
          p_date_of_birth?: string
          p_email?: string
          p_emergency_contact_name?: string
          p_emergency_contact_phone?: string
          p_first_name: string
          p_gdpr_consent?: boolean
          p_gender?: string
          p_holy_spirit_baptism?: boolean
          p_how_did_you_hear?: string
          p_last_name: string
          p_lcc_completed?: boolean
          p_ldc_completed?: boolean
          p_live_work_in_city?: boolean
          p_membership_status?: string
          p_nationality?: string
          p_notes?: string
          p_occupation?: string
          p_phone?: string
          p_postcode?: string
          p_preferred_contact_modes?: string
          p_tenant_id: string
          p_water_baptism?: boolean
          p_winners_satellite?: boolean
          p_wofbi_highest_level?: string
          p_worshipped_at_other_wci?: boolean
          p_worshipped_before?: boolean
          p_worshipped_when_where?: string
          p_would_like_to_join?: boolean
          p_wsf_centre_id?: string
        }
        Returns: string
      }
      user_belongs_to_tenant: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      user_can_view_attendance_session: {
        Args: {
          _session_id: string
          _session_type: Database["public"]["Enums"]["session_type"]
          _tenant_id: string
          _unit: string
        }
        Returns: boolean
      }
      user_has_tenant_access: { Args: { _tenant_id: string }; Returns: boolean }
      user_has_verified_mfa: { Args: { _user_id: string }; Returns: boolean }
      user_is_followup_unit_member: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      user_is_unit_member: {
        Args: { _tenant_id: string; _unit_name: string; _user_id: string }
        Returns: boolean
      }
      user_leads_unit: {
        Args: { _tenant_id: string; _unit_name: string; _user_id: string }
        Returns: boolean
      }
      users_with_mfa: {
        Args: { _tenant_id: string }
        Returns: {
          user_id: string
        }[]
      }
      verify_pastoral_booking_check: {
        Args: {
          _email_code: string
          _id: string
          _phone_code: string
          _secret: string
        }
        Returns: boolean
      }
      wofbi_checkin: {
        Args: { _confirm_checkout?: boolean; _qr_token: string }
        Returns: Json
      }
      write_audit: {
        Args: {
          _action: string
          _details: Json
          _entity_id: string
          _entity_type: string
          _tenant_id: string
        }
        Returns: undefined
      }
      youth_checkin_link_key: {
        Args: { _kind: string; _tenant_id: string }
        Returns: string
      }
    }
    Enums: {
      app_role:
        | "super_admin"
        | "admin"
        | "unit_leader"
        | "member"
        | "wsf_leader"
        | "reports_officer"
      followup_message_channel: "sms" | "email"
      followup_message_status:
        | "draft"
        | "scheduled"
        | "sent"
        | "failed"
        | "cancelled"
      followup_referral_status:
        | "pending"
        | "contacted"
        | "engaged"
        | "joined"
        | "declined"
        | "closed"
      followup_referral_type: "unit_leader" | "home_cell_leader"
      followup_status: "Pending" | "In Progress" | "Completed" | "Overdue"
      followup_type:
        | "First Timer"
        | "New Convert"
        | "Absentee"
        | "General"
        | "Pastoral"
        | "Visitor"
      gender_type: "Male" | "Female"
      inventory_condition: "good" | "fair" | "poor" | "out_of_service"
      inventory_inspection_result: "pass" | "fail" | "needs_attention"
      inventory_response_result: "pass" | "fail" | "na"
      life_event_stage:
        | "awaiting_leader"
        | "awaiting_altar_ministry"
        | "approved"
        | "rejected"
        | "completed"
      life_event_subtype:
        | "childbirth"
        | "naming_dedication"
        | "marriage"
        | "bereavement"
      membership_status:
        | "Active"
        | "Inactive"
        | "New Convert"
        | "First Timer"
        | "Visitor"
        | "Bible School"
      pastoral_care_status: "Open" | "In Progress" | "Resolved" | "Closed"
      pastoral_care_type:
        | "Counselling"
        | "Visitation"
        | "Prayer Request"
        | "Hospital Visit"
        | "Bereavement"
        | "Marriage"
        | "Financial Support"
        | "Other"
        | "Life Event"
      session_type:
        | "Sunday Service"
        | "Midweek Service"
        | "Special Program"
        | "Unit Meeting"
        | "Home Cell Meeting"
        | "Other"
      tenant_role: "owner" | "admin" | "member"
      transport_status:
        | "Pending"
        | "Confirmed"
        | "Completed"
        | "Cancelled"
        | "Notified"
        | "Checked In"
        | "Picked Up"
        | "No-Show"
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
      app_role: [
        "super_admin",
        "admin",
        "unit_leader",
        "member",
        "wsf_leader",
        "reports_officer",
      ],
      followup_message_channel: ["sms", "email"],
      followup_message_status: [
        "draft",
        "scheduled",
        "sent",
        "failed",
        "cancelled",
      ],
      followup_referral_status: [
        "pending",
        "contacted",
        "engaged",
        "joined",
        "declined",
        "closed",
      ],
      followup_referral_type: ["unit_leader", "home_cell_leader"],
      followup_status: ["Pending", "In Progress", "Completed", "Overdue"],
      followup_type: [
        "First Timer",
        "New Convert",
        "Absentee",
        "General",
        "Pastoral",
        "Visitor",
      ],
      gender_type: ["Male", "Female"],
      inventory_condition: ["good", "fair", "poor", "out_of_service"],
      inventory_inspection_result: ["pass", "fail", "needs_attention"],
      inventory_response_result: ["pass", "fail", "na"],
      life_event_stage: [
        "awaiting_leader",
        "awaiting_altar_ministry",
        "approved",
        "rejected",
        "completed",
      ],
      life_event_subtype: [
        "childbirth",
        "naming_dedication",
        "marriage",
        "bereavement",
      ],
      membership_status: [
        "Active",
        "Inactive",
        "New Convert",
        "First Timer",
        "Visitor",
        "Bible School",
      ],
      pastoral_care_status: ["Open", "In Progress", "Resolved", "Closed"],
      pastoral_care_type: [
        "Counselling",
        "Visitation",
        "Prayer Request",
        "Hospital Visit",
        "Bereavement",
        "Marriage",
        "Financial Support",
        "Other",
        "Life Event",
      ],
      session_type: [
        "Sunday Service",
        "Midweek Service",
        "Special Program",
        "Unit Meeting",
        "Home Cell Meeting",
        "Other",
      ],
      tenant_role: ["owner", "admin", "member"],
      transport_status: [
        "Pending",
        "Confirmed",
        "Completed",
        "Cancelled",
        "Notified",
        "Checked In",
        "Picked Up",
        "No-Show",
      ],
    },
  },
} as const
