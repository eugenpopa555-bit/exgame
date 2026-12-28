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
      activity_audit: {
        Row: {
          action: string
          actor_id: string
          claim_id: string | null
          created_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          claim_id?: string | null
          created_at?: string
          id?: string
        }
        Update: {
          action?: string
          actor_id?: string
          claim_id?: string | null
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_audit_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "activity_claims"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_claims: {
        Row: {
          decided_at: string | null
          decided_by: string | null
          delivery_reference: string | null
          diamonds: number
          ff_uid: string
          id: string
          requested_at: string
          status: string
          user_id: string
          wallet_banked: boolean
        }
        ComputedFields: never
        Insert: {
          decided_at?: string | null
          decided_by?: string | null
          delivery_reference?: string | null
          diamonds?: number
          ff_uid: string
          id?: string
          requested_at?: string
          status?: string
          user_id: string
          wallet_banked?: boolean
        }
        Update: {
          decided_at?: string | null
          decided_by?: string | null
          delivery_reference?: string | null
          diamonds?: number
          ff_uid?: string
          id?: string
          requested_at?: string
          status?: string
          user_id?: string
          wallet_banked?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "activity_claims_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_days: {
        Row: {
          day: string
          seconds: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          day: string
          seconds?: number
          user_id: string
        }
        Update: {
          day?: string
          seconds?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_days_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_presence: {
        Row: {
          seen_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          seen_at?: string
          user_id: string
        }
        Update: {
          seen_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_presence_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ad_entry_rewards: {
        Row: {
          coins: number
          created_at: string
          day: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          coins: number
          created_at?: string
          day: string
          user_id: string
        }
        Update: {
          coins?: number
          created_at?: string
          day?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ad_entry_rewards_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ad_settings: {
        Row: {
          daily_cap: number
          enabled: boolean
          entry_coins: number
          entry_enabled: boolean
          entry_interstitial: boolean
          every_games: number
          id: number
          interstitial_unit: string
          min_gap_seconds: number
          places: string[]
          rewarded_unit: string
          updated_at: string
          web_enabled: boolean
          web_publisher_id: string
          web_slot_after_game: string
        }
        ComputedFields: never
        Insert: {
          daily_cap?: number
          enabled?: boolean
          entry_coins?: number
          entry_enabled?: boolean
          entry_interstitial?: boolean
          every_games?: number
          id?: number
          interstitial_unit?: string
          min_gap_seconds?: number
          places?: string[]
          rewarded_unit?: string
          updated_at?: string
          web_enabled?: boolean
          web_publisher_id?: string
          web_slot_after_game?: string
        }
        Update: {
          daily_cap?: number
          enabled?: boolean
          entry_coins?: number
          entry_enabled?: boolean
          entry_interstitial?: boolean
          every_games?: number
          id?: number
          interstitial_unit?: string
          min_gap_seconds?: number
          places?: string[]
          rewarded_unit?: string
          updated_at?: string
          web_enabled?: boolean
          web_publisher_id?: string
          web_slot_after_game?: string
        }
        Relationships: []
      }
      ai_messages: {
        Row: {
          attachments: NonNullable<Json>
          body: string
          created_at: string
          id: string
          liked: boolean
          role: string
          thread_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attachments?: NonNullable<Json>
          body?: string
          created_at?: string
          id?: string
          liked?: boolean
          role: string
          thread_id: string
          user_id: string
        }
        Update: {
          attachments?: NonNullable<Json>
          body?: string
          created_at?: string
          id?: string
          liked?: boolean
          role?: string
          thread_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "ai_threads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_messages_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_thread_locks: {
        Row: {
          blocked_until: string | null
          code_hash: string
          failed: number
          thread_id: string
        }
        ComputedFields: never
        Insert: {
          blocked_until?: string | null
          code_hash: string
          failed?: number
          thread_id: string
        }
        Update: {
          blocked_until?: string | null
          code_hash?: string
          failed?: number
          thread_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_thread_locks_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: true
            referencedRelation: "ai_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_thread_unlocks: {
        Row: {
          expires_at: string
          session_id: string
          thread_id: string
        }
        ComputedFields: never
        Insert: {
          expires_at: string
          session_id: string
          thread_id: string
        }
        Update: {
          expires_at?: string
          session_id?: string
          thread_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_thread_unlocks_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "ai_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_threads: {
        Row: {
          archived: boolean
          created_at: string
          id: string
          locked: boolean
          pinned: boolean
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived?: boolean
          created_at?: string
          id?: string
          locked?: boolean
          pinned?: boolean
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          archived?: boolean
          created_at?: string
          id?: string
          locked?: boolean
          pinned?: boolean
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_threads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_voice_tickets: {
        Row: {
          consumed_at: string | null
          created_at: string
          expires_at: string
          guest: boolean
          token: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          consumed_at?: string | null
          created_at?: string
          expires_at: string
          guest?: boolean
          token?: string
          user_id: string
        }
        Update: {
          consumed_at?: string | null
          created_at?: string
          expires_at?: string
          guest?: boolean
          token?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_voice_tickets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      api_sync_logs: {
        Row: {
          created_at: string
          endpoint: string
          id: string
          message: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          endpoint: string
          id?: string
          message?: string | null
          status: string
        }
        Update: {
          created_at?: string
          endpoint?: string
          id?: string
          message?: string | null
          status?: string
        }
        Relationships: []
      }
      app_feedback: {
        Row: {
          body: string
          created_at: string
          device: string | null
          id: string
          kind: string
          round: number
          stars: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          device?: string | null
          id?: string
          kind: string
          round?: number
          stars?: number | null
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          device?: string | null
          id?: string
          kind?: string
          round?: number
          stars?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_feedback_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      app_online_sessions: {
        Row: {
          seen_at: string
          session_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          seen_at?: string
          session_id: string
          user_id: string
        }
        Update: {
          seen_at?: string
          session_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_online_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      app_releases: {
        Row: {
          channel: string
          created_at: string
          id: string
          path: string
          size_bytes: number
          uploaded_by: string
          version_code: number
          version_name: string
        }
        ComputedFields: never
        Insert: {
          channel?: string
          created_at?: string
          id?: string
          path: string
          size_bytes: number
          uploaded_by: string
          version_code: number
          version_name: string
        }
        Update: {
          channel?: string
          created_at?: string
          id?: string
          path?: string
          size_bytes?: number
          uploaded_by?: string
          version_code?: number
          version_name?: string
        }
        Relationships: []
      }
      audit_logs: {
        Row: {
          action: string
          admin_id: string
          created_at: string
          details: Json | null
          id: string
          target: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          admin_id: string
          created_at?: string
          details?: Json | null
          id?: string
          target?: string | null
        }
        Update: {
          action?: string
          admin_id?: string
          created_at?: string
          details?: Json | null
          id?: string
          target?: string | null
        }
        Relationships: []
      }
      card_catalog: {
        Row: {
          card: string
          pos: number
          rarity: string
        }
        ComputedFields: never
        Insert: {
          card: string
          pos: number
          rarity: string
        }
        Update: {
          card?: string
          pos?: number
          rarity?: string
        }
        Relationships: []
      }
      card_chest_opens: {
        Row: {
          card: string
          coins: number
          cost: number
          created_at: string
          day: string
          duplicate: boolean
          id: string
          kind: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          card: string
          coins?: number
          cost?: number
          created_at?: string
          day: string
          duplicate?: boolean
          id?: string
          kind: string
          user_id: string
        }
        Update: {
          card?: string
          coins?: number
          cost?: number
          created_at?: string
          day?: string
          duplicate?: boolean
          id?: string
          kind?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "card_chest_opens_card_fkey"
            columns: ["card"]
            isOneToOne: false
            referencedRelation: "card_catalog"
            referencedColumns: ["card"]
          },
        ]
      }
      card_chest_settings: {
        Row: {
          album_diamonds: number
          album_enabled: boolean
          album_stock: number
          enabled: boolean
          id: number
          pct_epic: number
          pct_legend: number
          pct_rare: number
          price_three: number
          price_two: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          album_diamonds?: number
          album_enabled?: boolean
          album_stock?: number
          enabled?: boolean
          id?: number
          pct_epic?: number
          pct_legend?: number
          pct_rare?: number
          price_three?: number
          price_two?: number
          updated_at?: string
        }
        Update: {
          album_diamonds?: number
          album_enabled?: boolean
          album_stock?: number
          enabled?: boolean
          id?: number
          pct_epic?: number
          pct_legend?: number
          pct_rare?: number
          price_three?: number
          price_two?: number
          updated_at?: string
        }
        Relationships: []
      }
      card_set_rewards: {
        Row: {
          coins: number
          created_at: string
          diamonds: number
          set_name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          coins?: number
          created_at?: string
          diamonds?: number
          set_name: string
          user_id: string
        }
        Update: {
          coins?: number
          created_at?: string
          diamonds?: number
          set_name?: string
          user_id?: string
        }
        Relationships: []
      }
      chat_preferences: {
        Row: {
          archived: boolean
          favorite: boolean
          hidden: boolean
          peer_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived?: boolean
          favorite?: boolean
          hidden?: boolean
          peer_id: string
          user_id: string
        }
        Update: {
          archived?: boolean
          favorite?: boolean
          hidden?: boolean
          peer_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_preferences_peer_id_fkey"
            columns: ["peer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_preferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_reports: {
        Row: {
          created_at: string
          id: string
          kind: string
          message_id: string | null
          reason: string
          reporter_id: string
          response: string | null
          status: string
          target_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: string
          message_id?: string | null
          reason: string
          reporter_id: string
          response?: string | null
          status?: string
          target_id: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          message_id?: string | null
          reason?: string
          reporter_id?: string
          response?: string | null
          status?: string
          target_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_reports_target_id_fkey"
            columns: ["target_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      clan_invites: {
        Row: {
          clan_id: string
          created_at: string
          created_by: string
          expires_at: string
          id: string
          revoked: boolean
          token: string
        }
        ComputedFields: never
        Insert: {
          clan_id: string
          created_at?: string
          created_by: string
          expires_at: string
          id?: string
          revoked?: boolean
          token: string
        }
        Update: {
          clan_id?: string
          created_at?: string
          created_by?: string
          expires_at?: string
          id?: string
          revoked?: boolean
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "clan_invites_clan_id_fkey"
            columns: ["clan_id"]
            isOneToOne: false
            referencedRelation: "clans"
            referencedColumns: ["id"]
          },
        ]
      }
      clan_join_requests: {
        Row: {
          clan_id: string
          created_at: string
          id: string
          invited_by: string
          responded_at: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          clan_id: string
          created_at?: string
          id?: string
          invited_by: string
          responded_at?: string | null
          status?: string
          user_id: string
        }
        Update: {
          clan_id?: string
          created_at?: string
          id?: string
          invited_by?: string
          responded_at?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "clan_join_requests_clan_id_fkey"
            columns: ["clan_id"]
            isOneToOne: false
            referencedRelation: "clans"
            referencedColumns: ["id"]
          },
        ]
      }
      clan_members: {
        Row: {
          clan_id: string
          created_at: string
          last_read_at: string
          role: string
          status: Database["public"]["Enums"]["member_status"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          clan_id: string
          created_at?: string
          last_read_at?: string
          role?: string
          status?: Database["public"]["Enums"]["member_status"]
          user_id: string
        }
        Update: {
          clan_id?: string
          created_at?: string
          last_read_at?: string
          role?: string
          status?: Database["public"]["Enums"]["member_status"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "clan_members_clan_id_fkey"
            columns: ["clan_id"]
            isOneToOne: false
            referencedRelation: "clans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clan_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      clan_message_likes: {
        Row: {
          message_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          message_id: string
          user_id: string
        }
        Update: {
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "clan_message_likes_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clan_message_likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      clan_wars: {
        Row: {
          accepted_at: string | null
          closed_at: string | null
          created_at: string
          format: string
          from_clan_id: string
          from_closed: boolean
          from_ready: boolean
          from_result: string | null
          id: string
          lobby_closed: boolean
          lobby_deleted_at: string | null
          requested_by: string | null
          roster: NonNullable<Json>
          rules: string
          status: string
          to_clan_id: string | null
          to_closed: boolean
          to_ready: boolean
          to_result: string | null
          to_roster: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          closed_at?: string | null
          created_at?: string
          format?: string
          from_clan_id: string
          from_closed?: boolean
          from_ready?: boolean
          from_result?: string | null
          id?: string
          lobby_closed?: boolean
          lobby_deleted_at?: string | null
          requested_by?: string | null
          roster?: NonNullable<Json>
          rules?: string
          status?: string
          to_clan_id?: string | null
          to_closed?: boolean
          to_ready?: boolean
          to_result?: string | null
          to_roster?: NonNullable<Json>
        }
        Update: {
          accepted_at?: string | null
          closed_at?: string | null
          created_at?: string
          format?: string
          from_clan_id?: string
          from_closed?: boolean
          from_ready?: boolean
          from_result?: string | null
          id?: string
          lobby_closed?: boolean
          lobby_deleted_at?: string | null
          requested_by?: string | null
          roster?: NonNullable<Json>
          rules?: string
          status?: string
          to_clan_id?: string | null
          to_closed?: boolean
          to_ready?: boolean
          to_result?: string | null
          to_roster?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "clan_wars_from_clan_id_fkey"
            columns: ["from_clan_id"]
            isOneToOne: false
            referencedRelation: "clans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clan_wars_to_clan_id_fkey"
            columns: ["to_clan_id"]
            isOneToOne: false
            referencedRelation: "clans"
            referencedColumns: ["id"]
          },
        ]
      }
      clans: {
        Row: {
          announcement: string | null
          api_checked_at: string | null
          api_status: string
          capacity: number | null
          captain_id: string | null
          captain_match: boolean | null
          created_at: string
          guild_id: string
          id: string
          leader_id: string
          leader_note: string | null
          level: number | null
          logo_url: string | null
          member_num: number | null
          name: string | null
          points: number | null
          points_status: string
          points_updated_at: string | null
          region: string
          require_leader_approval: boolean
          slogan: string | null
          status: Database["public"]["Enums"]["clan_status"]
        }
        ComputedFields: never
        Insert: {
          announcement?: string | null
          api_checked_at?: string | null
          api_status?: string
          capacity?: number | null
          captain_id?: string | null
          captain_match?: boolean | null
          created_at?: string
          guild_id: string
          id?: string
          leader_id: string
          leader_note?: string | null
          level?: number | null
          logo_url?: string | null
          member_num?: number | null
          name?: string | null
          points?: number | null
          points_status?: string
          points_updated_at?: string | null
          region: string
          require_leader_approval?: boolean
          slogan?: string | null
          status?: Database["public"]["Enums"]["clan_status"]
        }
        Update: {
          announcement?: string | null
          api_checked_at?: string | null
          api_status?: string
          capacity?: number | null
          captain_id?: string | null
          captain_match?: boolean | null
          created_at?: string
          guild_id?: string
          id?: string
          leader_id?: string
          leader_note?: string | null
          level?: number | null
          logo_url?: string | null
          member_num?: number | null
          name?: string | null
          points?: number | null
          points_status?: string
          points_updated_at?: string | null
          region?: string
          require_leader_approval?: boolean
          slogan?: string | null
          status?: Database["public"]["Enums"]["clan_status"]
        }
        Relationships: []
      }
      coin_ledger: {
        Row: {
          amount: number
          created_at: string
          id: string
          kind: string
          room_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          kind: string
          room_id?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          kind?: string
          room_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "coin_ledger_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "draughts_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coin_ledger_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      coin_wallets: {
        Row: {
          balance: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          balance?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "coin_wallets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dash_sessions: {
        Row: {
          finished_at: string | null
          id: string
          real_prizes: boolean
          rules_version: number
          score: number | null
          seed: number
          started_at: string
          ticks: number | null
          user_id: string
          verified: boolean | null
        }
        ComputedFields: never
        Insert: {
          finished_at?: string | null
          id?: string
          real_prizes?: boolean
          rules_version?: number
          score?: number | null
          seed: number
          started_at?: string
          ticks?: number | null
          user_id: string
          verified?: boolean | null
        }
        Update: {
          finished_at?: string | null
          id?: string
          real_prizes?: boolean
          rules_version?: number
          score?: number | null
          seed?: number
          started_at?: string
          ticks?: number | null
          user_id?: string
          verified?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "dash_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      device_login_hints: {
        Row: {
          device_key: string
          ff_uid: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          device_key: string
          ff_uid: string
          updated_at?: string
          user_id: string
        }
        Update: {
          device_key?: string
          ff_uid?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "device_login_hints_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      direct_message_likes: {
        Row: {
          message_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          message_id: string
          user_id: string
        }
        Update: {
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "direct_message_likes_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "direct_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "direct_message_likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      direct_messages: {
        Row: {
          body: string
          created_at: string
          deleted: boolean
          edited_at: string | null
          id: string
          image_path: string | null
          read_at: string | null
          recipient_id: string
          reply_to: string | null
          sender_id: string
          voice_ms: number | null
          voice_wave: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          deleted?: boolean
          edited_at?: string | null
          id?: string
          image_path?: string | null
          read_at?: string | null
          recipient_id: string
          reply_to?: string | null
          sender_id: string
          voice_ms?: number | null
          voice_wave?: string | null
        }
        Update: {
          body?: string
          created_at?: string
          deleted?: boolean
          edited_at?: string | null
          id?: string
          image_path?: string | null
          read_at?: string | null
          recipient_id?: string
          reply_to?: string | null
          sender_id?: string
          voice_ms?: number | null
          voice_wave?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "direct_messages_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "direct_messages_reply_to_fkey"
            columns: ["reply_to"]
            isOneToOne: false
            referencedRelation: "direct_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "direct_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      draughts_members: {
        Row: {
          avatar: string | null
          joined_at: string
          nickname: string | null
          ready: boolean
          role: string
          room_id: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avatar?: string | null
          joined_at?: string
          nickname?: string | null
          ready?: boolean
          role: string
          room_id: string
          status?: string
          user_id: string
        }
        Update: {
          avatar?: string | null
          joined_at?: string
          nickname?: string | null
          ready?: boolean
          role?: string
          room_id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "draughts_members_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "draughts_rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      draughts_messages: {
        Row: {
          body: string
          created_at: string
          id: string
          nickname: string | null
          room_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          nickname?: string | null
          room_id: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          nickname?: string | null
          room_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "draughts_messages_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "draughts_rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      draughts_robot_matches: {
        Row: {
          black_ms: number
          created_at: string
          id: string
          level: string
          prize_id: string | null
          reward_eligible: boolean
          state: NonNullable<Json>
          status: string
          turn_at: string
          user_id: string
          version: number
          white_ms: number
        }
        ComputedFields: never
        Insert: {
          black_ms?: number
          created_at?: string
          id?: string
          level?: string
          prize_id?: string | null
          reward_eligible?: boolean
          state: NonNullable<Json>
          status?: string
          turn_at?: string
          user_id: string
          version?: number
          white_ms?: number
        }
        Update: {
          black_ms?: number
          created_at?: string
          id?: string
          level?: string
          prize_id?: string | null
          reward_eligible?: boolean
          state?: NonNullable<Json>
          status?: string
          turn_at?: string
          user_id?: string
          version?: number
          white_ms?: number
        }
        Relationships: [
          {
            foreignKeyName: "draughts_robot_matches_prize_id_fkey"
            columns: ["prize_id"]
            isOneToOne: false
            referencedRelation: "game_prizes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draughts_robot_matches_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      draughts_rooms: {
        Row: {
          black_id: string | null
          black_ms: number
          created_at: string
          draw_by: string | null
          host_id: string
          id: string
          result: string | null
          stake: number
          stake_state: string
          state: NonNullable<Json>
          status: string
          turn_at: string | null
          updated_at: string
          version: number
          white_ms: number
          winner_id: string | null
        }
        ComputedFields: never
        Insert: {
          black_id?: string | null
          black_ms?: number
          created_at?: string
          draw_by?: string | null
          host_id: string
          id?: string
          result?: string | null
          stake?: number
          stake_state?: string
          state?: NonNullable<Json>
          status?: string
          turn_at?: string | null
          updated_at?: string
          version?: number
          white_ms?: number
          winner_id?: string | null
        }
        Update: {
          black_id?: string | null
          black_ms?: number
          created_at?: string
          draw_by?: string | null
          host_id?: string
          id?: string
          result?: string | null
          stake?: number
          stake_state?: string
          state?: NonNullable<Json>
          status?: string
          turn_at?: string | null
          updated_at?: string
          version?: number
          white_ms?: number
          winner_id?: string | null
        }
        Relationships: []
      }
      entry_replays: {
        Row: {
          admin_id: string
          chests: number
          created_at: string
          cubes: number
          day: string
          id: string
          outfits: number
          spins: number
          trainings: number
        }
        ComputedFields: never
        Insert: {
          admin_id: string
          chests?: number
          created_at?: string
          cubes?: number
          day: string
          id?: string
          outfits?: number
          spins?: number
          trainings?: number
        }
        Update: {
          admin_id?: string
          chests?: number
          created_at?: string
          cubes?: number
          day?: string
          id?: string
          outfits?: number
          spins?: number
          trainings?: number
        }
        Relationships: []
      }
      entry_spin_cards: {
        Row: {
          card: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          card: string
          created_at?: string
          user_id: string
        }
        Update: {
          card?: string
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      entry_spin_planned: {
        Row: {
          content: string | null
          created_at: string
          outcome: string
          turn: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content?: string | null
          created_at?: string
          outcome: string
          turn?: number
          user_id: string
        }
        Update: {
          content?: string | null
          created_at?: string
          outcome?: string
          turn?: number
          user_id?: string
        }
        Relationships: []
      }
      entry_spin_settings: {
        Row: {
          enabled: boolean
          id: number
          paid_cost: number
          pct_box: number
          pct_five: number
          pct_one: number
          pct_ten: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          id?: number
          paid_cost?: number
          pct_box?: number
          pct_five?: number
          pct_one?: number
          pct_ten?: number
          updated_at?: string
        }
        Update: {
          enabled?: boolean
          id?: number
          paid_cost?: number
          pct_box?: number
          pct_five?: number
          pct_one?: number
          pct_ten?: number
          updated_at?: string
        }
        Relationships: []
      }
      entry_spins: {
        Row: {
          badge: string | null
          badge_days: number | null
          card: string | null
          cost: number
          created_at: string
          day: string
          diamonds: number
          id: string
          kind: string
          outcome: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          badge?: string | null
          badge_days?: number | null
          card?: string | null
          cost?: number
          created_at?: string
          day: string
          diamonds?: number
          id?: string
          kind: string
          outcome: string
          user_id: string
        }
        Update: {
          badge?: string | null
          badge_days?: number | null
          card?: string | null
          cost?: number
          created_at?: string
          day?: string
          diamonds?: number
          id?: string
          kind?: string
          outcome?: string
          user_id?: string
        }
        Relationships: []
      }
      exai_accounts: {
        Row: {
          blocked: boolean
          created_at: string
          email: string
          google_sub: string
          id: string
          last_seen_at: string
          name: string | null
          picture: string | null
        }
        ComputedFields: never
        Insert: {
          blocked?: boolean
          created_at?: string
          email: string
          google_sub: string
          id?: string
          last_seen_at?: string
          name?: string | null
          picture?: string | null
        }
        Update: {
          blocked?: boolean
          created_at?: string
          email?: string
          google_sub?: string
          id?: string
          last_seen_at?: string
          name?: string | null
          picture?: string | null
        }
        Relationships: []
      }
      exai_book_state: {
        Row: {
          account_id: string
          book_id: number
          chapter: number
          marks: NonNullable<Json>
          notes: NonNullable<Json>
          para: number
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          book_id: number
          chapter?: number
          marks?: NonNullable<Json>
          notes?: NonNullable<Json>
          para?: number
          title?: string
          updated_at?: string
        }
        Update: {
          account_id?: string
          book_id?: number
          chapter?: number
          marks?: NonNullable<Json>
          notes?: NonNullable<Json>
          para?: number
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exai_book_state_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exai_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      exai_calendar_deliveries: {
        Row: {
          available_at: string
          created_at: string
          device_id: string
          id: string
          occurrence_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          available_at?: string
          created_at?: string
          device_id: string
          id?: string
          occurrence_id: string
          status?: string
        }
        Update: {
          available_at?: string
          created_at?: string
          device_id?: string
          id?: string
          occurrence_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "exai_calendar_deliveries_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "exai_calendar_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exai_calendar_deliveries_occurrence_id_fkey"
            columns: ["occurrence_id"]
            isOneToOne: false
            referencedRelation: "exai_calendar_occurrences"
            referencedColumns: ["id"]
          },
        ]
      }
      exai_calendar_devices: {
        Row: {
          account_id: string
          created_at: string
          id: string
          platform: string
          token: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          created_at?: string
          id?: string
          platform: string
          token: string
        }
        Update: {
          account_id?: string
          created_at?: string
          id?: string
          platform?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "exai_calendar_devices_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exai_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      exai_calendar_events: {
        Row: {
          account_id: string
          created_at: string
          id: string
          kind: string
          lead_minutes: number
          next_at: string | null
          notes: string
          occurrence_index: number
          repeat: string
          revision: number
          sound: boolean
          source_message_id: string | null
          starts_local: string
          timezone: string
          title: string
          vibration: boolean
        }
        ComputedFields: never
        Insert: {
          account_id: string
          created_at?: string
          id?: string
          kind?: string
          lead_minutes?: number
          next_at?: string | null
          notes?: string
          occurrence_index?: number
          repeat?: string
          revision?: number
          sound?: boolean
          source_message_id?: string | null
          starts_local: string
          timezone: string
          title: string
          vibration?: boolean
        }
        Update: {
          account_id?: string
          created_at?: string
          id?: string
          kind?: string
          lead_minutes?: number
          next_at?: string | null
          notes?: string
          occurrence_index?: number
          repeat?: string
          revision?: number
          sound?: boolean
          source_message_id?: string | null
          starts_local?: string
          timezone?: string
          title?: string
          vibration?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "exai_calendar_events_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exai_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exai_calendar_events_source_message_id_fkey"
            columns: ["source_message_id"]
            isOneToOne: true
            referencedRelation: "exai_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      exai_calendar_occurrences: {
        Row: {
          completed_at: string | null
          dismissed_at: string | null
          event_id: string
          id: string
          popup_at: string
          revision: number
          starts_at: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          dismissed_at?: string | null
          event_id: string
          id?: string
          popup_at: string
          revision: number
          starts_at: string
        }
        Update: {
          completed_at?: string | null
          dismissed_at?: string | null
          event_id?: string
          id?: string
          popup_at?: string
          revision?: number
          starts_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exai_calendar_occurrences_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "exai_calendar_events"
            referencedColumns: ["id"]
          },
        ]
      }
      exai_chats: {
        Row: {
          account_id: string
          archived: boolean
          created_at: string
          id: string
          pinned: boolean
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          archived?: boolean
          created_at?: string
          id?: string
          pinned?: boolean
          title: string
          updated_at?: string
        }
        Update: {
          account_id?: string
          archived?: boolean
          created_at?: string
          id?: string
          pinned?: boolean
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exai_chats_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exai_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      exai_feedback: {
        Row: {
          account_id: string | null
          body: string
          created_at: string
          device: string
          email: string
          id: string
          kind: string
          lang: string
          name: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          body: string
          created_at?: string
          device?: string
          email: string
          id?: string
          kind: string
          lang?: string
          name?: string | null
          status?: string
        }
        Update: {
          account_id?: string | null
          body?: string
          created_at?: string
          device?: string
          email?: string
          id?: string
          kind?: string
          lang?: string
          name?: string | null
          status?: string
        }
        Relationships: []
      }
      exai_films: {
        Row: {
          account_id: string
          bible: string
          chain: boolean
          created_at: string
          done: number
          job_id: string | null
          job_started_at: string | null
          message_id: string
          photos: NonNullable<Json>
          progress: number
          reason: string | null
          scenes: NonNullable<Json>
          state: string
          step: string
          title: string
          total: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          bible?: string
          chain?: boolean
          created_at?: string
          done?: number
          job_id?: string | null
          job_started_at?: string | null
          message_id: string
          photos?: NonNullable<Json>
          progress?: number
          reason?: string | null
          scenes?: NonNullable<Json>
          state?: string
          step?: string
          title?: string
          total: number
          updated_at?: string
        }
        Update: {
          account_id?: string
          bible?: string
          chain?: boolean
          created_at?: string
          done?: number
          job_id?: string | null
          job_started_at?: string | null
          message_id?: string
          photos?: NonNullable<Json>
          progress?: number
          reason?: string | null
          scenes?: NonNullable<Json>
          state?: string
          step?: string
          title?: string
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exai_films_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exai_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exai_films_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: true
            referencedRelation: "exai_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      exai_live_cache: {
        Row: {
          expires_at: string
          key: string
          payload: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          expires_at: string
          key: string
          payload: NonNullable<Json>
        }
        Update: {
          expires_at?: string
          key?: string
          payload?: NonNullable<Json>
        }
        Relationships: []
      }
      exai_login_codes: {
        Row: {
          account_id: string
          challenge: string | null
          code_hash: string
          expires_at: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          challenge?: string | null
          code_hash: string
          expires_at: string
        }
        Update: {
          account_id?: string
          challenge?: string | null
          code_hash?: string
          expires_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exai_login_codes_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exai_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      exai_media_files: {
        Row: {
          account_id: string
          category: string
          chat_id: string | null
          created_at: string
          deleted_at: string | null
          expired_at: string | null
          expires_at: string | null
          favorite: boolean
          id: string
          message_id: string | null
          mime: string
          name: string
          path: string
          purged_at: string | null
          size_bytes: number
        }
        ComputedFields: never
        Insert: {
          account_id: string
          category?: string
          chat_id?: string | null
          created_at?: string
          deleted_at?: string | null
          expired_at?: string | null
          expires_at?: string | null
          favorite?: boolean
          id?: string
          message_id?: string | null
          mime?: string
          name: string
          path: string
          purged_at?: string | null
          size_bytes?: number
        }
        Update: {
          account_id?: string
          category?: string
          chat_id?: string | null
          created_at?: string
          deleted_at?: string | null
          expired_at?: string | null
          expires_at?: string | null
          favorite?: boolean
          id?: string
          message_id?: string | null
          mime?: string
          name?: string
          path?: string
          purged_at?: string | null
          size_bytes?: number
        }
        Relationships: [
          {
            foreignKeyName: "exai_media_files_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exai_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exai_media_files_chat_id_fkey"
            columns: ["chat_id"]
            isOneToOne: false
            referencedRelation: "exai_chats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exai_media_files_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "exai_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      exai_messages: {
        Row: {
          attachments: NonNullable<Json>
          body: string
          chat_id: string
          created_at: string
          id: string
          liked: boolean
          role: string
        }
        ComputedFields: never
        Insert: {
          attachments?: NonNullable<Json>
          body: string
          chat_id: string
          created_at?: string
          id?: string
          liked?: boolean
          role: string
        }
        Update: {
          attachments?: NonNullable<Json>
          body?: string
          chat_id?: string
          created_at?: string
          id?: string
          liked?: boolean
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "exai_messages_chat_id_fkey"
            columns: ["chat_id"]
            isOneToOne: false
            referencedRelation: "exai_chats"
            referencedColumns: ["id"]
          },
        ]
      }
      exai_search_keys: {
        Row: {
          key_value: string
          provider: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          key_value: string
          provider: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          key_value?: string
          provider?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      exai_sessions: {
        Row: {
          account_id: string
          created_at: string
          expires_at: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          created_at?: string
          expires_at: string
          token_hash: string
        }
        Update: {
          account_id?: string
          created_at?: string
          expires_at?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "exai_sessions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exai_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      exai_video_jobs: {
        Row: {
          account_id: string
          created_at: string
          job_id: string | null
          message_id: string
          path: string | null
          progress: number
          state: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          created_at?: string
          job_id?: string | null
          message_id: string
          path?: string | null
          progress?: number
          state?: string
          updated_at?: string
        }
        Update: {
          account_id?: string
          created_at?: string
          job_id?: string | null
          message_id?: string
          path?: string | null
          progress?: number
          state?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exai_video_jobs_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exai_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exai_video_jobs_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: true
            referencedRelation: "exai_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      ff_api_keys: {
        Row: {
          activated_at: string
          created_at: string
          created_by: string | null
          id: string
          key_value: string
          label: string
        }
        ComputedFields: never
        Insert: {
          activated_at?: string
          created_at?: string
          created_by?: string | null
          id?: string
          key_value: string
          label: string
        }
        Update: {
          activated_at?: string
          created_at?: string
          created_by?: string | null
          id?: string
          key_value?: string
          label?: string
        }
        Relationships: []
      }
      flame_cycles: {
        Row: {
          created_at: string
          rewarded_at: string | null
          start_day: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          rewarded_at?: string | null
          start_day: string
          user_id: string
        }
        Update: {
          created_at?: string
          rewarded_at?: string | null
          start_day?: string
          user_id?: string
        }
        Relationships: []
      }
      flame_wardrobes: {
        Row: {
          owned: string[]
          pose: string
          updated_at: string
          user_id: string
          worn: string[]
        }
        ComputedFields: never
        Insert: {
          owned?: string[]
          pose?: string
          updated_at?: string
          user_id: string
          worn?: string[]
        }
        Update: {
          owned?: string[]
          pose?: string
          updated_at?: string
          user_id?: string
          worn?: string[]
        }
        Relationships: []
      }
      friendships: {
        Row: {
          addressee_id: string
          created_at: string
          id: string
          requester_id: string
          responded_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          addressee_id: string
          created_at?: string
          id?: string
          requester_id: string
          responded_at?: string | null
          status?: string
        }
        Update: {
          addressee_id?: string
          created_at?: string
          id?: string
          requester_id?: string
          responded_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "friendships_addressee_id_fkey"
            columns: ["addressee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "friendships_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      game_plays: {
        Row: {
          first_played_at: string
          game_id: string
          last_broadcast_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          first_played_at?: string
          game_id: string
          last_broadcast_at?: string | null
          user_id: string
        }
        Update: {
          first_played_at?: string
          game_id?: string
          last_broadcast_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "game_plays_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      game_prizes: {
        Row: {
          created_at: string
          delivered_at: string | null
          delivered_by: string | null
          diamonds: number
          ff_uid: string | null
          game: string
          id: string
          nickname: string | null
          prize_label: string | null
          source_key: string
          status: string
          user_id: string
          wallet_banked: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          delivered_at?: string | null
          delivered_by?: string | null
          diamonds: number
          ff_uid?: string | null
          game: string
          id?: string
          nickname?: string | null
          prize_label?: string | null
          source_key: string
          status?: string
          user_id: string
          wallet_banked?: boolean
        }
        Update: {
          created_at?: string
          delivered_at?: string | null
          delivered_by?: string | null
          diamonds?: number
          ff_uid?: string | null
          game?: string
          id?: string
          nickname?: string | null
          prize_label?: string | null
          source_key?: string
          status?: string
          user_id?: string
          wallet_banked?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "game_prizes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      game_reward_controls: {
        Row: {
          daily_limit_usd: number
          delivery_verified: boolean
          diamond_enabled: boolean
          diamond_prize: number
          id: boolean
          updated_at: string
          wheel_enabled: boolean
        }
        ComputedFields: never
        Insert: {
          daily_limit_usd?: number
          delivery_verified?: boolean
          diamond_enabled?: boolean
          diamond_prize?: number
          id?: boolean
          updated_at?: string
          wheel_enabled?: boolean
        }
        Update: {
          daily_limit_usd?: number
          delivery_verified?: boolean
          diamond_enabled?: boolean
          diamond_prize?: number
          id?: boolean
          updated_at?: string
          wheel_enabled?: boolean
        }
        Relationships: []
      }
      game_reward_orders: {
        Row: {
          budget_day: string | null
          created_at: string
          diamonds: number
          ff_region: string
          ff_uid: string
          game: string
          id: string
          lease_id: string | null
          max_price_usd: number | null
          product_id: string | null
          source_id: string
          status: string
          supplier_order_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          budget_day?: string | null
          created_at?: string
          diamonds: number
          ff_region: string
          ff_uid: string
          game: string
          id?: string
          lease_id?: string | null
          max_price_usd?: number | null
          product_id?: string | null
          source_id: string
          status?: string
          supplier_order_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          budget_day?: string | null
          created_at?: string
          diamonds?: number
          ff_region?: string
          ff_uid?: string
          game?: string
          id?: string
          lease_id?: string | null
          max_price_usd?: number | null
          product_id?: string | null
          source_id?: string
          status?: string
          supplier_order_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "game_reward_orders_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      game_reward_spending: {
        Row: {
          day: string
          reserved_usd: number
        }
        ComputedFields: never
        Insert: {
          day: string
          reserved_usd?: number
        }
        Update: {
          day?: string
          reserved_usd?: number
        }
        Relationships: []
      }
      game_schedules: {
        Row: {
          always_open: boolean
          days: number[]
          enabled: boolean
          game: string
          mode: string
          open_from: string
          open_until: string
          reward_mode: string
          updated_at: string
          visible: boolean
        }
        ComputedFields: never
        Insert: {
          always_open?: boolean
          days?: number[]
          enabled?: boolean
          game: string
          mode?: string
          open_from?: string
          open_until?: string
          reward_mode?: string
          updated_at?: string
          visible?: boolean
        }
        Update: {
          always_open?: boolean
          days?: number[]
          enabled?: boolean
          game?: string
          mode?: string
          open_from?: string
          open_until?: string
          reward_mode?: string
          updated_at?: string
          visible?: boolean
        }
        Relationships: []
      }
      gaming_reminder_events: {
        Row: {
          created_at: string
          event_key: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_key: string
          user_id: string
        }
        Update: {
          created_at?: string
          event_key?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gaming_reminder_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      guest_translate_link: {
        Row: {
          daily_limit: number
          enabled: boolean
          id: number
          key: string | null
          owner_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          daily_limit?: number
          enabled?: boolean
          id?: number
          key?: string | null
          owner_id?: string | null
          updated_at?: string
        }
        Update: {
          daily_limit?: number
          enabled?: boolean
          id?: number
          key?: string | null
          owner_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "guest_translate_link_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      guild_join_intents: {
        Row: {
          clan_id: string | null
          clan_name: string
          created_at: string
          guild_id: string
          id: string
          region: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          clan_id?: string | null
          clan_name: string
          created_at?: string
          guild_id: string
          id?: string
          region: string
          status?: string
          user_id: string
        }
        Update: {
          clan_id?: string | null
          clan_name?: string
          created_at?: string
          guild_id?: string
          id?: string
          region?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "guild_join_intents_clan_id_fkey"
            columns: ["clan_id"]
            isOneToOne: false
            referencedRelation: "clans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guild_join_intents_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      information_categories: {
        Row: {
          created_at: string
          id: string
          name: string
          sort: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          sort?: number
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          sort?: number
        }
        Relationships: []
      }
      jump_sessions: {
        Row: {
          finished_at: string | null
          id: string
          real_prizes: boolean
          rules_version: number
          score: number | null
          seed: number
          started_at: string
          ticks: number | null
          user_id: string
          verified: boolean | null
        }
        ComputedFields: never
        Insert: {
          finished_at?: string | null
          id?: string
          real_prizes?: boolean
          rules_version?: number
          score?: number | null
          seed: number
          started_at?: string
          ticks?: number | null
          user_id: string
          verified?: boolean | null
        }
        Update: {
          finished_at?: string | null
          id?: string
          real_prizes?: boolean
          rules_version?: number
          score?: number | null
          seed?: number
          started_at?: string
          ticks?: number | null
          user_id?: string
          verified?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "jump_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      kw_lobby_messages: {
        Row: {
          body: string
          created_at: string
          id: string
          image_path: string | null
          user_id: string
          voice_ms: number | null
          voice_wave: string | null
          war_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          image_path?: string | null
          user_id: string
          voice_ms?: number | null
          voice_wave?: string | null
          war_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          image_path?: string | null
          user_id?: string
          voice_ms?: number | null
          voice_wave?: string | null
          war_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "kw_lobby_messages_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kw_lobby_messages_war_id_fkey"
            columns: ["war_id"]
            isOneToOne: false
            referencedRelation: "clan_wars"
            referencedColumns: ["id"]
          },
        ]
      }
      kw_messages: {
        Row: {
          author_name: string | null
          body: string
          clan_id: string | null
          created_at: string
          id: string
          user_id: string
          war_id: string
        }
        ComputedFields: never
        Insert: {
          author_name?: string | null
          body: string
          clan_id?: string | null
          created_at?: string
          id?: string
          user_id: string
          war_id: string
        }
        Update: {
          author_name?: string | null
          body?: string
          clan_id?: string | null
          created_at?: string
          id?: string
          user_id?: string
          war_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "kw_messages_war_id_fkey"
            columns: ["war_id"]
            isOneToOne: false
            referencedRelation: "clan_wars"
            referencedColumns: ["id"]
          },
        ]
      }
      kw_participants: {
        Row: {
          clan_id: string
          created_at: string
          invited_by: string
          nickname: string | null
          role: string
          status: string
          user_id: string
          war_id: string
        }
        ComputedFields: never
        Insert: {
          clan_id: string
          created_at?: string
          invited_by: string
          nickname?: string | null
          role?: string
          status?: string
          user_id: string
          war_id: string
        }
        Update: {
          clan_id?: string
          created_at?: string
          invited_by?: string
          nickname?: string | null
          role?: string
          status?: string
          user_id?: string
          war_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "kw_participants_clan_id_fkey"
            columns: ["clan_id"]
            isOneToOne: false
            referencedRelation: "clans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kw_participants_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kw_participants_war_id_fkey"
            columns: ["war_id"]
            isOneToOne: false
            referencedRelation: "clan_wars"
            referencedColumns: ["id"]
          },
        ]
      }
      lucky_wheel_spins: {
        Row: {
          diamonds: number
          gift_diamonds: number | null
          segment: number
          spun_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          diamonds: number
          gift_diamonds?: number | null
          segment: number
          spun_at: string
          user_id: string
        }
        Update: {
          diamonds?: number
          gift_diamonds?: number | null
          segment?: number
          spun_at?: string
          user_id?: string
        }
        Relationships: []
      }
      message_reports: {
        Row: {
          created_at: string
          id: string
          message_id: string
          reason: string | null
          reporter_id: string
          resolved: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message_id: string
          reason?: string | null
          reporter_id: string
          resolved?: boolean
        }
        Update: {
          created_at?: string
          id?: string
          message_id?: string
          reason?: string | null
          reporter_id?: string
          resolved?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "message_reports_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          body: string | null
          clan_id: string
          created_at: string
          deleted: boolean
          edited_at: string | null
          id: string
          image_path: string | null
          pinned: boolean
          reply_to: string | null
          user_id: string
          voice_ms: number | null
          voice_wave: string | null
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          clan_id: string
          created_at?: string
          deleted?: boolean
          edited_at?: string | null
          id?: string
          image_path?: string | null
          pinned?: boolean
          reply_to?: string | null
          user_id: string
          voice_ms?: number | null
          voice_wave?: string | null
        }
        Update: {
          body?: string | null
          clan_id?: string
          created_at?: string
          deleted?: boolean
          edited_at?: string | null
          id?: string
          image_path?: string | null
          pinned?: boolean
          reply_to?: string | null
          user_id?: string
          voice_ms?: number | null
          voice_wave?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "messages_clan_id_fkey"
            columns: ["clan_id"]
            isOneToOne: false
            referencedRelation: "clans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_reply_to_fkey"
            columns: ["reply_to"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      mission_days: {
        Row: {
          created_at: string
          day: string
          ex_claimed_at: string | null
          ff_checked_at: string | null
          ff_claimed_at: string | null
          ff_games: number | null
          ff_games_base: number | null
          ff_kills: number | null
          ff_kills_base: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day: string
          ex_claimed_at?: string | null
          ff_checked_at?: string | null
          ff_claimed_at?: string | null
          ff_games?: number | null
          ff_games_base?: number | null
          ff_kills?: number | null
          ff_kills_base?: number | null
          user_id: string
        }
        Update: {
          created_at?: string
          day?: string
          ex_claimed_at?: string | null
          ff_checked_at?: string | null
          ff_claimed_at?: string | null
          ff_games?: number | null
          ff_games_base?: number | null
          ff_kills?: number | null
          ff_kills_base?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mission_days_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      music_favorites: {
        Row: {
          channel_title: string
          created_at: string
          title: string
          user_id: string
          video_id: string
        }
        ComputedFields: never
        Insert: {
          channel_title: string
          created_at?: string
          title: string
          user_id: string
          video_id: string
        }
        Update: {
          channel_title?: string
          created_at?: string
          title?: string
          user_id?: string
          video_id?: string
        }
        Relationships: []
      }
      music_playlist: {
        Row: {
          id: boolean
          playlist_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          playlist_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          id?: boolean
          playlist_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "music_playlist_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      nexus_request_slots: {
        Row: {
          minute: string
          requests: number
        }
        ComputedFields: never
        Insert: {
          minute: string
          requests: number
        }
        Update: {
          minute?: string
          requests?: number
        }
        Relationships: []
      }
      notifications: {
        Row: {
          actor_id: string | null
          actor_name: string | null
          body_ro: string | null
          body_ru: string | null
          clan_id: string | null
          clan_name: string | null
          created_at: string
          friendship_id: string | null
          id: string
          image_path: string | null
          link_label: string | null
          link_url: string | null
          race_room_id: string | null
          read: boolean
          request_id: string | null
          social_item_id: string | null
          social_kind: string | null
          type: string
          user_id: string
          war_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_name?: string | null
          body_ro?: string | null
          body_ru?: string | null
          clan_id?: string | null
          clan_name?: string | null
          created_at?: string
          friendship_id?: string | null
          id?: string
          image_path?: string | null
          link_label?: string | null
          link_url?: string | null
          race_room_id?: string | null
          read?: boolean
          request_id?: string | null
          social_item_id?: string | null
          social_kind?: string | null
          type: string
          user_id: string
          war_id?: string | null
        }
        Update: {
          actor_id?: string | null
          actor_name?: string | null
          body_ro?: string | null
          body_ru?: string | null
          clan_id?: string | null
          clan_name?: string | null
          created_at?: string
          friendship_id?: string | null
          id?: string
          image_path?: string | null
          link_label?: string | null
          link_url?: string | null
          race_room_id?: string | null
          read?: boolean
          request_id?: string | null
          social_item_id?: string | null
          social_kind?: string | null
          type?: string
          user_id?: string
          war_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_clan_id_fkey"
            columns: ["clan_id"]
            isOneToOne: false
            referencedRelation: "clans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_friendship_id_fkey"
            columns: ["friendship_id"]
            isOneToOne: false
            referencedRelation: "friendships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_race_room_id_fkey"
            columns: ["race_room_id"]
            isOneToOne: false
            referencedRelation: "race_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "clan_join_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_social_item_id_fkey"
            columns: ["social_item_id"]
            isOneToOne: false
            referencedRelation: "social_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_war_id_fkey"
            columns: ["war_id"]
            isOneToOne: false
            referencedRelation: "clan_wars"
            referencedColumns: ["id"]
          },
        ]
      }
      online_minutes: {
        Row: {
          minute: string
          sessions: number
          users: number
        }
        ComputedFields: never
        Insert: {
          minute: string
          sessions: number
          users: number
        }
        Update: {
          minute?: string
          sessions?: number
          users?: number
        }
        Relationships: []
      }
      outfit_spin_planned: {
        Row: {
          created_at: string
          diamonds: number | null
          garment: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          diamonds?: number | null
          garment?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          diamonds?: number | null
          garment?: string | null
          user_id?: string
        }
        Relationships: []
      }
      outfit_spin_settings: {
        Row: {
          cost_second: number
          cost_third: number
          d110_enabled: boolean
          d110_stock: number
          d572_enabled: boolean
          d572_stock: number
          d999_enabled: boolean
          d999_stock: number
          enabled: boolean
          id: number
          pct_clothes: number
          pct_d110: number
          pct_d572: number
          pct_d999: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cost_second?: number
          cost_third?: number
          d110_enabled?: boolean
          d110_stock?: number
          d572_enabled?: boolean
          d572_stock?: number
          d999_enabled?: boolean
          d999_stock?: number
          enabled?: boolean
          id?: number
          pct_clothes?: number
          pct_d110?: number
          pct_d572?: number
          pct_d999?: number
          updated_at?: string
        }
        Update: {
          cost_second?: number
          cost_third?: number
          d110_enabled?: boolean
          d110_stock?: number
          d572_enabled?: boolean
          d572_stock?: number
          d999_enabled?: boolean
          d999_stock?: number
          enabled?: boolean
          id?: number
          pct_clothes?: number
          pct_d110?: number
          pct_d572?: number
          pct_d999?: number
          updated_at?: string
        }
        Relationships: []
      }
      outfit_spins: {
        Row: {
          coins: number
          cost: number
          created_at: string
          day: string
          diamonds: number
          id: string
          kind: string
          outcome: string
          turn: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          coins?: number
          cost?: number
          created_at?: string
          day: string
          diamonds?: number
          id?: string
          kind: string
          outcome: string
          turn: number
          user_id: string
        }
        Update: {
          coins?: number
          cost?: number
          created_at?: string
          day?: string
          diamonds?: number
          id?: string
          kind?: string
          outcome?: string
          turn?: number
          user_id?: string
        }
        Relationships: []
      }
      password_reset_requests: {
        Row: {
          approved_at: string | null
          attempts: number
          code: string | null
          code_hash: string | null
          created_at: string
          expires_at: string | null
          ff_uid: string
          id: string
          mode: string
          nickname: string | null
          secret_hash: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          attempts?: number
          code?: string | null
          code_hash?: string | null
          created_at?: string
          expires_at?: string | null
          ff_uid: string
          id?: string
          mode?: string
          nickname?: string | null
          secret_hash: string
          status?: string
          user_id: string
        }
        Update: {
          approved_at?: string | null
          attempts?: number
          code?: string | null
          code_hash?: string | null
          created_at?: string
          expires_at?: string | null
          ff_uid?: string
          id?: string
          mode?: string
          nickname?: string | null
          secret_hash?: string
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      perf_errors: {
        Row: {
          at: string
          id: number
          message: string
          name: string
        }
        ComputedFields: never
        Insert: {
          at?: string
          id?: never
          message: string
          name: string
        }
        Update: {
          at?: string
          id?: never
          message?: string
          name?: string
        }
        Relationships: []
      }
      perf_minutes: {
        Row: {
          b0: number
          b1: number
          b2: number
          b3: number
          b4: number
          calls: number
          errors: number
          max_ms: number
          minute: string
          name: string
          total_ms: number
        }
        ComputedFields: never
        Insert: {
          b0?: number
          b1?: number
          b2?: number
          b3?: number
          b4?: number
          calls?: number
          errors?: number
          max_ms?: number
          minute: string
          name: string
          total_ms?: number
        }
        Update: {
          b0?: number
          b1?: number
          b2?: number
          b3?: number
          b4?: number
          calls?: number
          errors?: number
          max_ms?: number
          minute?: string
          name?: string
          total_ms?: number
        }
        Relationships: []
      }
      piano_attempts: {
        Row: {
          last_started_at: string
          real_prizes: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          last_started_at?: string
          real_prizes?: boolean
          user_id: string
        }
        Update: {
          last_started_at?: string
          real_prizes?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "piano_attempts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      player_badges: {
        Row: {
          expires_at: string
          kind: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          expires_at: string
          kind: string
          updated_at?: string
          user_id: string
        }
        Update: {
          expires_at?: string
          kind?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_badges_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      player_cards: {
        Row: {
          card: string
          copies: number
          first_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          card: string
          copies?: number
          first_at?: string
          user_id: string
        }
        Update: {
          card?: string
          copies?: number
          first_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_cards_card_fkey"
            columns: ["card"]
            isOneToOne: false
            referencedRelation: "card_catalog"
            referencedColumns: ["card"]
          },
        ]
      }
      player_follows: {
        Row: {
          created_at: string
          followed_id: string
          follower_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          followed_id: string
          follower_id: string
        }
        Update: {
          created_at?: string
          followed_id?: string
          follower_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_follows_followed_id_fkey"
            columns: ["followed_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_follows_follower_id_fkey"
            columns: ["follower_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      player_socials: {
        Row: {
          handle: string
          platform: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          handle: string
          platform: string
          updated_at?: string
          user_id: string
        }
        Update: {
          handle?: string
          platform?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_socials_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      prize_wallet_ledger: {
        Row: {
          activity_claim_id: string | null
          amount: number
          created_at: string
          entry_spin_id: string | null
          id: string
          kind: string
          prize_id: string | null
          ticket_exchange_id: string | null
          user_id: string
          withdrawal_id: string | null
        }
        ComputedFields: never
        Insert: {
          activity_claim_id?: string | null
          amount: number
          created_at?: string
          entry_spin_id?: string | null
          id?: string
          kind: string
          prize_id?: string | null
          ticket_exchange_id?: string | null
          user_id: string
          withdrawal_id?: string | null
        }
        Update: {
          activity_claim_id?: string | null
          amount?: number
          created_at?: string
          entry_spin_id?: string | null
          id?: string
          kind?: string
          prize_id?: string | null
          ticket_exchange_id?: string | null
          user_id?: string
          withdrawal_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "prize_wallet_ledger_activity_claim_id_fkey"
            columns: ["activity_claim_id"]
            isOneToOne: true
            referencedRelation: "activity_claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prize_wallet_ledger_entry_spin_id_fkey"
            columns: ["entry_spin_id"]
            isOneToOne: false
            referencedRelation: "entry_spins"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prize_wallet_ledger_prize_id_fkey"
            columns: ["prize_id"]
            isOneToOne: true
            referencedRelation: "game_prizes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prize_wallet_ledger_ticket_exchange_id_fkey"
            columns: ["ticket_exchange_id"]
            isOneToOne: false
            referencedRelation: "ticket_exchanges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prize_wallet_ledger_withdrawal_id_fkey"
            columns: ["withdrawal_id"]
            isOneToOne: false
            referencedRelation: "prize_withdrawals"
            referencedColumns: ["id"]
          },
        ]
      }
      prize_wallets: {
        Row: {
          balance: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance?: number
          user_id: string
        }
        Update: {
          balance?: number
          user_id?: string
        }
        Relationships: []
      }
      prize_withdrawals: {
        Row: {
          amount: number
          assigned_admin: string | null
          avatar: string | null
          created_at: string
          decided_at: string | null
          ff_uid: string
          id: string
          nickname: string | null
          reference: string | null
          region: string
          request_key: string
          status: string
          user_id: string
          win_post_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          assigned_admin?: string | null
          avatar?: string | null
          created_at?: string
          decided_at?: string | null
          ff_uid: string
          id?: string
          nickname?: string | null
          reference?: string | null
          region: string
          request_key: string
          status?: string
          user_id: string
          win_post_id?: string | null
        }
        Update: {
          amount?: number
          assigned_admin?: string | null
          avatar?: string | null
          created_at?: string
          decided_at?: string | null
          ff_uid?: string
          id?: string
          nickname?: string | null
          reference?: string | null
          region?: string
          request_key?: string
          status?: string
          user_id?: string
          win_post_id?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          banned: boolean
          banner_path: string | null
          created_at: string
          ff_checked_at: string | null
          ff_clan_data: Json | null
          ff_guild_id: string | null
          ff_level: number | null
          ff_nickname: string | null
          ff_region: string | null
          ff_status: string
          ff_sync_after: string | null
          ff_uid: string | null
          id: string
          lang: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          banned?: boolean
          banner_path?: string | null
          created_at?: string
          ff_checked_at?: string | null
          ff_clan_data?: Json | null
          ff_guild_id?: string | null
          ff_level?: number | null
          ff_nickname?: string | null
          ff_region?: string | null
          ff_status?: string
          ff_sync_after?: string | null
          ff_uid?: string | null
          id: string
          lang?: string
        }
        Update: {
          avatar_url?: string | null
          banned?: boolean
          banner_path?: string | null
          created_at?: string
          ff_checked_at?: string | null
          ff_clan_data?: Json | null
          ff_guild_id?: string | null
          ff_level?: number | null
          ff_nickname?: string | null
          ff_region?: string | null
          ff_status?: string
          ff_sync_after?: string | null
          ff_uid?: string | null
          id?: string
          lang?: string
        }
        Relationships: []
      }
      push_deliveries: {
        Row: {
          attempts: number
          available_at: string
          body_ro: string | null
          body_ru: string | null
          chat_message_id: string | null
          chat_source: string | null
          clan_id: string | null
          created_at: string
          destination_path: string | null
          event_key: string
          id: string
          image_path: string | null
          kind: string
          lease_id: string | null
          message_id: string | null
          public_image_url: string | null
          social_notification_id: string | null
          status: string
          token: string
          user_id: string
          voice_call_id: string | null
          war_id: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          available_at?: string
          body_ro?: string | null
          body_ru?: string | null
          chat_message_id?: string | null
          chat_source?: string | null
          clan_id?: string | null
          created_at?: string
          destination_path?: string | null
          event_key: string
          id?: string
          image_path?: string | null
          kind: string
          lease_id?: string | null
          message_id?: string | null
          public_image_url?: string | null
          social_notification_id?: string | null
          status?: string
          token: string
          user_id: string
          voice_call_id?: string | null
          war_id?: string | null
        }
        Update: {
          attempts?: number
          available_at?: string
          body_ro?: string | null
          body_ru?: string | null
          chat_message_id?: string | null
          chat_source?: string | null
          clan_id?: string | null
          created_at?: string
          destination_path?: string | null
          event_key?: string
          id?: string
          image_path?: string | null
          kind?: string
          lease_id?: string | null
          message_id?: string | null
          public_image_url?: string | null
          social_notification_id?: string | null
          status?: string
          token?: string
          user_id?: string
          voice_call_id?: string | null
          war_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "push_deliveries_social_notification_id_fkey"
            columns: ["social_notification_id"]
            isOneToOne: false
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_deliveries_token_fkey"
            columns: ["token"]
            isOneToOne: false
            referencedRelation: "push_devices"
            referencedColumns: ["token"]
          },
          {
            foreignKeyName: "push_deliveries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_deliveries_voice_call_id_fkey"
            columns: ["voice_call_id"]
            isOneToOne: false
            referencedRelation: "voice_calls"
            referencedColumns: ["id"]
          },
        ]
      }
      push_devices: {
        Row: {
          token: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_devices_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      puzzle_sessions: {
        Row: {
          finished_at: string | null
          id: string
          moves: number | null
          real_prizes: boolean
          rules_version: number
          score: number | null
          seed: number
          started_at: string
          user_id: string
          verified: boolean | null
        }
        ComputedFields: never
        Insert: {
          finished_at?: string | null
          id?: string
          moves?: number | null
          real_prizes?: boolean
          rules_version?: number
          score?: number | null
          seed: number
          started_at?: string
          user_id: string
          verified?: boolean | null
        }
        Update: {
          finished_at?: string | null
          id?: string
          moves?: number | null
          real_prizes?: boolean
          rules_version?: number
          score?: number | null
          seed?: number
          started_at?: string
          user_id?: string
          verified?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "puzzle_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      race_messages: {
        Row: {
          author_name: string | null
          body: string
          created_at: string
          id: string
          room_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          author_name?: string | null
          body: string
          created_at?: string
          id?: string
          room_id: string
          user_id: string
        }
        Update: {
          author_name?: string | null
          body?: string
          created_at?: string
          id?: string
          room_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "race_messages_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "race_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "race_messages_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      race_results: {
        Row: {
          created_at: string
          finish_image_path: string | null
          id: string
          players: NonNullable<Json>
          room_id: string
          starts_at: string
          winner_id: string
          winner_name: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          finish_image_path?: string | null
          id?: string
          players: NonNullable<Json>
          room_id: string
          starts_at: string
          winner_id: string
          winner_name?: string | null
        }
        Update: {
          created_at?: string
          finish_image_path?: string | null
          id?: string
          players?: NonNullable<Json>
          room_id?: string
          starts_at?: string
          winner_id?: string
          winner_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "race_results_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "race_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "race_results_winner_id_fkey"
            columns: ["winner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      race_room_members: {
        Row: {
          avatar: string | null
          created_at: string
          finished_at: string | null
          inviter_name: string | null
          nickname: string | null
          ready_at: string | null
          role: string
          room_id: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avatar?: string | null
          created_at?: string
          finished_at?: string | null
          inviter_name?: string | null
          nickname?: string | null
          ready_at?: string | null
          role: string
          room_id: string
          status: string
          user_id: string
        }
        Update: {
          avatar?: string | null
          created_at?: string
          finished_at?: string | null
          inviter_name?: string | null
          nickname?: string | null
          ready_at?: string | null
          role?: string
          room_id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "race_room_members_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "race_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "race_room_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      race_rooms: {
        Row: {
          created_at: string
          host_id: string
          id: string
          starts_at: string | null
          status: string
          winner_id: string | null
          winner_name: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          host_id: string
          id?: string
          starts_at?: string | null
          status?: string
          winner_id?: string | null
          winner_name?: string | null
        }
        Update: {
          created_at?: string
          host_id?: string
          id?: string
          starts_at?: string | null
          status?: string
          winner_id?: string | null
          winner_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "race_rooms_host_id_fkey"
            columns: ["host_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      racing_attempts: {
        Row: {
          last_started_at: string
          real_prizes: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          last_started_at?: string
          real_prizes?: boolean
          user_id: string
        }
        Update: {
          last_started_at?: string
          real_prizes?: boolean
          user_id?: string
        }
        Relationships: []
      }
      racing_sessions: {
        Row: {
          collected: number | null
          finished_at: string | null
          id: string
          real_prizes: boolean
          rules_version: number
          seed: number
          sim_ms: number | null
          started_at: string
          user_id: string
          verified: boolean | null
        }
        ComputedFields: never
        Insert: {
          collected?: number | null
          finished_at?: string | null
          id?: string
          real_prizes?: boolean
          rules_version?: number
          seed: number
          sim_ms?: number | null
          started_at?: string
          user_id: string
          verified?: boolean | null
        }
        Update: {
          collected?: number | null
          finished_at?: string | null
          id?: string
          real_prizes?: boolean
          rules_version?: number
          seed?: number
          sim_ms?: number | null
          started_at?: string
          user_id?: string
          verified?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "racing_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limit_hits: {
        Row: {
          bucket: string
          hits: number
          key: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          hits?: number
          key: string
        }
        Update: {
          bucket?: string
          hits?: number
          key?: string
        }
        Relationships: []
      }
      reaction_training_planned: {
        Row: {
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      reaction_trainings: {
        Row: {
          avg_ms: number
          created_at: string
          day: string
          hits: number
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avg_ms: number
          created_at?: string
          day: string
          hits: number
          id?: string
          user_id: string
        }
        Update: {
          avg_ms?: number
          created_at?: string
          day?: string
          hits?: number
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      rounds: {
        Row: {
          created_at: string
          ends_at: string
          id: string
          prize_diamonds: number
          starts_at: string
          status: string
          timezone: string
          title_ro: string
          title_ru: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ends_at: string
          id?: string
          prize_diamonds: number
          starts_at: string
          status?: string
          timezone?: string
          title_ro: string
          title_ru: string
        }
        Update: {
          created_at?: string
          ends_at?: string
          id?: string
          prize_diamonds?: number
          starts_at?: string
          status?: string
          timezone?: string
          title_ro?: string
          title_ru?: string
        }
        Relationships: []
      }
      runner_sessions: {
        Row: {
          finished_at: string | null
          id: string
          real_prizes: boolean
          rules_version: number
          score: number | null
          seed: number
          started_at: string
          ticks: number | null
          user_id: string
          verified: boolean | null
        }
        ComputedFields: never
        Insert: {
          finished_at?: string | null
          id?: string
          real_prizes?: boolean
          rules_version?: number
          score?: number | null
          seed: number
          started_at?: string
          ticks?: number | null
          user_id: string
          verified?: boolean | null
        }
        Update: {
          finished_at?: string | null
          id?: string
          real_prizes?: boolean
          rules_version?: number
          score?: number | null
          seed?: number
          started_at?: string
          ticks?: number | null
          user_id?: string
          verified?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "runner_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sandbox_reward_attempts: {
        Row: {
          code: string
          created_at: string
          diamonds: number
          id: string
          status: string
          supplier_order_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code?: string
          created_at?: string
          diamonds?: number
          id?: string
          status?: string
          supplier_order_id?: string | null
          user_id: string
        }
        Update: {
          code?: string
          created_at?: string
          diamonds?: number
          id?: string
          status?: string
          supplier_order_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sandbox_reward_attempts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      search_shortcuts: {
        Row: {
          created_at: string
          id: string
          title: string
          url: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          title: string
          url: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          title?: string
          url?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "search_shortcuts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sensi_profiles: {
        Row: {
          created_at: string
          data: NonNullable<Json>
          id: string
          name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data: NonNullable<Json>
          id?: string
          name: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sensi_profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sensy_booster_settings: {
        Row: {
          data: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          data: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Update: {
          data?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sensy_booster_settings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_products: {
        Row: {
          active: boolean
          available: boolean
          created_at: string
          diamonds: number
          id: string
          image_path: string | null
          name: string
          price_eur: number | null
          price_usd: number | null
          region: string
          sku: string
          sort: number
          supplier_cost_usd: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          available?: boolean
          created_at?: string
          diamonds: number
          id?: string
          image_path?: string | null
          name: string
          price_eur?: number | null
          price_usd?: number | null
          region?: string
          sku: string
          sort?: number
          supplier_cost_usd: number
        }
        Update: {
          active?: boolean
          available?: boolean
          created_at?: string
          diamonds?: number
          id?: string
          image_path?: string | null
          name?: string
          price_eur?: number | null
          price_usd?: number | null
          region?: string
          sku?: string
          sort?: number
          supplier_cost_usd?: number
        }
        Relationships: []
      }
      site_settings: {
        Row: {
          ai_credit_pause: boolean
          ai_daily_limits: boolean
          announcement_ro: string
          announcement_ru: string
          feedback_round: number
          hero_height: number | null
          hero_image_path: string | null
          hero_width: number | null
          id: number
          maintenance_enabled: boolean
          rules_ro: string
          rules_ru: string
          updated_at: string
          visitor_auth_required: boolean
          winter_enabled: boolean
        }
        ComputedFields: never
        Insert: {
          ai_credit_pause?: boolean
          ai_daily_limits?: boolean
          announcement_ro?: string
          announcement_ru?: string
          feedback_round?: number
          hero_height?: number | null
          hero_image_path?: string | null
          hero_width?: number | null
          id?: number
          maintenance_enabled?: boolean
          rules_ro?: string
          rules_ru?: string
          updated_at?: string
          visitor_auth_required?: boolean
          winter_enabled?: boolean
        }
        Update: {
          ai_credit_pause?: boolean
          ai_daily_limits?: boolean
          announcement_ro?: string
          announcement_ru?: string
          feedback_round?: number
          hero_height?: number | null
          hero_image_path?: string | null
          hero_width?: number | null
          id?: number
          maintenance_enabled?: boolean
          rules_ro?: string
          rules_ru?: string
          updated_at?: string
          visitor_auth_required?: boolean
          winter_enabled?: boolean
        }
        Relationships: []
      }
      social_alert_events: {
        Row: {
          actor_id: string
          item_id: string
          kind: string
          recipient_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          item_id: string
          kind: string
          recipient_id: string
        }
        Update: {
          actor_id?: string
          item_id?: string
          kind?: string
          recipient_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_alert_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_alert_events_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "social_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_alert_events_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      social_blocks: {
        Row: {
          blocked_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          blocked_id: string
          user_id: string
        }
        Update: {
          blocked_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_blocks_blocked_id_fkey"
            columns: ["blocked_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_blocks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      social_comment_likes: {
        Row: {
          comment_id: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comment_id: string
          created_at?: string
          user_id: string
        }
        Update: {
          comment_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_comment_likes_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "social_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_comment_likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      social_comments: {
        Row: {
          body: string
          created_at: string
          deleted: boolean
          edited_at: string | null
          id: string
          item_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          deleted?: boolean
          edited_at?: string | null
          id?: string
          item_id: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          deleted?: boolean
          edited_at?: string | null
          id?: string
          item_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_comments_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "social_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_comments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      social_interactions: {
        Row: {
          created_at: string
          item_id: string
          kind: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          item_id: string
          kind: string
          user_id: string
        }
        Update: {
          created_at?: string
          item_id?: string
          kind?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_interactions_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "social_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_interactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      social_items: {
        Row: {
          bytes: number
          created_at: string
          description: string
          expires_at: string | null
          id: string
          kind: string
          media_path: string
          mime: string
          published_at: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bytes: number
          created_at?: string
          description?: string
          expires_at?: string | null
          id?: string
          kind: string
          media_path: string
          mime: string
          published_at?: string | null
          status?: string
          user_id: string
        }
        Update: {
          bytes?: number
          created_at?: string
          description?: string
          expires_at?: string | null
          id?: string
          kind?: string
          media_path?: string
          mime?: string
          published_at?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_items_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      social_reports: {
        Row: {
          created_at: string
          id: string
          item_id: string
          reason: string
          resolved: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          item_id: string
          reason: string
          resolved?: boolean
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          item_id?: string
          reason?: string
          resolved?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_reports_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "social_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_reports_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      social_story_views: {
        Row: {
          item_id: string
          viewed_at: string
          viewer_id: string
        }
        ComputedFields: never
        Insert: {
          item_id: string
          viewed_at?: string
          viewer_id: string
        }
        Update: {
          item_id?: string
          viewed_at?: string
          viewer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_story_views_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "social_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_story_views_viewer_id_fkey"
            columns: ["viewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sponsors: {
        Row: {
          category_id: string | null
          created_at: string
          description: string | null
          facebook: string | null
          id: string
          instagram: string | null
          name: string
          role: string | null
          sort: number
          telegram: string | null
          tiktok: string | null
          vk: string | null
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          created_at?: string
          description?: string | null
          facebook?: string | null
          id?: string
          instagram?: string | null
          name: string
          role?: string | null
          sort?: number
          telegram?: string | null
          tiktok?: string | null
          vk?: string | null
        }
        Update: {
          category_id?: string | null
          created_at?: string
          description?: string | null
          facebook?: string | null
          id?: string
          instagram?: string | null
          name?: string
          role?: string | null
          sort?: number
          telegram?: string | null
          tiktok?: string | null
          vk?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sponsors_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "information_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      support_messages: {
        Row: {
          body: string
          created_at: string
          id: string
          image_path: string | null
          kind: string
          sender: string
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          id?: string
          image_path?: string | null
          kind?: string
          sender: string
          ticket_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          image_path?: string | null
          kind?: string
          sender?: string
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_messages_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          admin_id: string | null
          ai_replies: number
          code: string | null
          code_attempts: number
          code_expires_at: string | null
          created_at: string
          ff_uid: string
          id: string
          images: number
          ip_hash: string | null
          lang: string
          nickname: string | null
          secret_hash: string
          status: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          admin_id?: string | null
          ai_replies?: number
          code?: string | null
          code_attempts?: number
          code_expires_at?: string | null
          created_at?: string
          ff_uid: string
          id?: string
          images?: number
          ip_hash?: string | null
          lang?: string
          nickname?: string | null
          secret_hash: string
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          admin_id?: string | null
          ai_replies?: number
          code?: string | null
          code_attempts?: number
          code_expires_at?: string | null
          created_at?: string
          ff_uid?: string
          id?: string
          images?: number
          ip_hash?: string | null
          lang?: string
          nickname?: string | null
          secret_hash?: string
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      swing_sessions: {
        Row: {
          autopilot: boolean
          finished_at: string | null
          id: string
          real_prizes: boolean
          rules_version: number
          score: number | null
          seed: number
          started_at: string
          ticks: number | null
          user_id: string
          verified: boolean | null
        }
        ComputedFields: never
        Insert: {
          autopilot?: boolean
          finished_at?: string | null
          id?: string
          real_prizes?: boolean
          rules_version?: number
          score?: number | null
          seed: number
          started_at?: string
          ticks?: number | null
          user_id: string
          verified?: boolean | null
        }
        Update: {
          autopilot?: boolean
          finished_at?: string | null
          id?: string
          real_prizes?: boolean
          rules_version?: number
          score?: number | null
          seed?: number
          started_at?: string
          ticks?: number | null
          user_id?: string
          verified?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "swing_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      telegram_deliveries: {
        Row: {
          attempts: number
          available_at: string
          body_ro: string
          body_ru: string
          chat_id: number
          chat_message_id: string | null
          chat_source: string | null
          created_at: string
          destination_path: string | null
          event_key: string
          id: string
          image_path: string | null
          lease_id: string | null
          link_label: string | null
          link_url: string | null
          missed_call_id: string | null
          notification_id: string | null
          public_image_url: string | null
          race_result_id: string | null
          send_started_at: string | null
          status: string
          user_id: string
          war_id: string | null
          withdrawal_id: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          available_at?: string
          body_ro: string
          body_ru: string
          chat_id: number
          chat_message_id?: string | null
          chat_source?: string | null
          created_at?: string
          destination_path?: string | null
          event_key: string
          id?: string
          image_path?: string | null
          lease_id?: string | null
          link_label?: string | null
          link_url?: string | null
          missed_call_id?: string | null
          notification_id?: string | null
          public_image_url?: string | null
          race_result_id?: string | null
          send_started_at?: string | null
          status?: string
          user_id: string
          war_id?: string | null
          withdrawal_id?: string | null
        }
        Update: {
          attempts?: number
          available_at?: string
          body_ro?: string
          body_ru?: string
          chat_id?: number
          chat_message_id?: string | null
          chat_source?: string | null
          created_at?: string
          destination_path?: string | null
          event_key?: string
          id?: string
          image_path?: string | null
          lease_id?: string | null
          link_label?: string | null
          link_url?: string | null
          missed_call_id?: string | null
          notification_id?: string | null
          public_image_url?: string | null
          race_result_id?: string | null
          send_started_at?: string | null
          status?: string
          user_id?: string
          war_id?: string | null
          withdrawal_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "telegram_deliveries_missed_call_id_fkey"
            columns: ["missed_call_id"]
            isOneToOne: false
            referencedRelation: "voice_calls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "telegram_deliveries_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "telegram_deliveries_race_result_id_fkey"
            columns: ["race_result_id"]
            isOneToOne: false
            referencedRelation: "race_results"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "telegram_deliveries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "telegram_deliveries_war_id_fkey"
            columns: ["war_id"]
            isOneToOne: false
            referencedRelation: "clan_wars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "telegram_deliveries_withdrawal_id_fkey"
            columns: ["withdrawal_id"]
            isOneToOne: false
            referencedRelation: "prize_withdrawals"
            referencedColumns: ["id"]
          },
        ]
      }
      telegram_greeting_control: {
        Row: {
          id: boolean
          lease_until: string | null
          pause_reason: string | null
          paused: boolean
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          lease_until?: string | null
          pause_reason?: string | null
          paused?: boolean
        }
        Update: {
          id?: boolean
          lease_until?: string | null
          pause_reason?: string | null
          paused?: boolean
        }
        Relationships: []
      }
      telegram_greeting_images: {
        Row: {
          created_at: string
          greeting_date: string
          image_path: string | null
          kind: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          greeting_date: string
          image_path?: string | null
          kind: string
          status?: string
        }
        Update: {
          created_at?: string
          greeting_date?: string
          image_path?: string | null
          kind?: string
          status?: string
        }
        Relationships: []
      }
      telegram_link_tokens: {
        Row: {
          expires_at: string
          token_hash: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          expires_at: string
          token_hash: string
          user_id: string
        }
        Update: {
          expires_at?: string
          token_hash?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "telegram_link_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      telegram_links: {
        Row: {
          chat_id: number
          linked_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chat_id: number
          linked_at?: string
          user_id: string
        }
        Update: {
          chat_id?: number
          linked_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "telegram_links_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      temp_password_offers: {
        Row: {
          consumed_at: string | null
          created_at: string
          created_by: string
          expires_at: string
          ff_uid: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          consumed_at?: string | null
          created_at?: string
          created_by: string
          expires_at: string
          ff_uid: string
          id?: string
          user_id: string
        }
        Update: {
          consumed_at?: string | null
          created_at?: string
          created_by?: string
          expires_at?: string
          ff_uid?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      ticket_cube_planned: {
        Row: {
          tickets: number
          turn: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          tickets: number
          turn?: number
          user_id: string
        }
        Update: {
          tickets?: number
          turn?: number
          user_id?: string
        }
        Relationships: []
      }
      ticket_cube_settings: {
        Row: {
          enabled: boolean
          exchange_diamonds: number
          exchange_tickets: number
          id: number
          pct_five: number
          pct_four: number
          pct_three: number
          pct_two: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          exchange_diamonds?: number
          exchange_tickets?: number
          id?: number
          pct_five?: number
          pct_four?: number
          pct_three?: number
          pct_two?: number
          updated_at?: string
        }
        Update: {
          enabled?: boolean
          exchange_diamonds?: number
          exchange_tickets?: number
          id?: number
          pct_five?: number
          pct_four?: number
          pct_three?: number
          pct_two?: number
          updated_at?: string
        }
        Relationships: []
      }
      ticket_cube_spins: {
        Row: {
          created_at: string
          day: string
          id: string
          kind: string
          tickets: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day: string
          id?: string
          kind: string
          tickets: number
          user_id: string
        }
        Update: {
          created_at?: string
          day?: string
          id?: string
          kind?: string
          tickets?: number
          user_id?: string
        }
        Relationships: []
      }
      ticket_exchanges: {
        Row: {
          created_at: string
          diamonds: number
          id: string
          tickets: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          diamonds: number
          id?: string
          tickets: number
          user_id: string
        }
        Update: {
          created_at?: string
          diamonds?: number
          id?: string
          tickets?: number
          user_id?: string
        }
        Relationships: []
      }
      ticket_wallets: {
        Row: {
          balance: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          balance?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      translate_rooms: {
        Row: {
          code: string
          created_at: string
          expires_at: string
          guest_lang: string
          host_id: string | null
          host_lang: string
          joined_at: string | null
          secret: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          expires_at: string
          guest_lang: string
          host_id?: string | null
          host_lang: string
          joined_at?: string | null
          secret?: string
        }
        Update: {
          code?: string
          created_at?: string
          expires_at?: string
          guest_lang?: string
          host_id?: string | null
          host_lang?: string
          joined_at?: string | null
          secret?: string
        }
        Relationships: [
          {
            foreignKeyName: "translate_rooms_host_id_fkey"
            columns: ["host_id"]
            isOneToOne: false
            referencedRelation: "profiles"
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
      voice_calls: {
        Row: {
          accepted_at: string | null
          caller_id: string
          caller_joined_at: string | null
          caller_seen: string
          connected_at: string | null
          created_at: string
          ended_at: string | null
          id: string
          media_kind: string
          recipient_id: string
          recipient_joined_at: string | null
          recipient_seen: string
          status: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          caller_id: string
          caller_joined_at?: string | null
          caller_seen?: string
          connected_at?: string | null
          created_at?: string
          ended_at?: string | null
          id?: string
          media_kind?: string
          recipient_id: string
          recipient_joined_at?: string | null
          recipient_seen?: string
          status?: string
        }
        Update: {
          accepted_at?: string | null
          caller_id?: string
          caller_joined_at?: string | null
          caller_seen?: string
          connected_at?: string | null
          created_at?: string
          ended_at?: string | null
          id?: string
          media_kind?: string
          recipient_id?: string
          recipient_joined_at?: string | null
          recipient_seen?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "voice_calls_caller_id_fkey"
            columns: ["caller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "voice_calls_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      wheel_gifts: {
        Row: {
          claimed_at: string | null
          claimed_by: string | null
          created_at: string
          diamonds: number
          ff_uid: string
        }
        ComputedFields: never
        Insert: {
          claimed_at?: string | null
          claimed_by?: string | null
          created_at?: string
          diamonds: number
          ff_uid: string
        }
        Update: {
          claimed_at?: string | null
          claimed_by?: string | null
          created_at?: string
          diamonds?: number
          ff_uid?: string
        }
        Relationships: [
          {
            foreignKeyName: "wheel_gifts_claimed_by_fkey"
            columns: ["claimed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      wheel_prize_slots: {
        Row: {
          day: string
          diamonds: number
          slot: number
          winner_id: string | null
          won_at: string | null
        }
        ComputedFields: never
        Insert: {
          day: string
          diamonds: number
          slot: number
          winner_id?: string | null
          won_at?: string | null
        }
        Update: {
          day?: string
          diamonds?: number
          slot?: number
          winner_id?: string | null
          won_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "wheel_prize_slots_winner_id_fkey"
            columns: ["winner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      winners: {
        Row: {
          clan_id: string
          confirmed_at: string | null
          created_at: string
          id: string
          period_end: string | null
          period_start: string | null
          points: number | null
          prize_diamonds: number
          round_id: string | null
          status: Database["public"]["Enums"]["winner_status"]
        }
        ComputedFields: never
        Insert: {
          clan_id: string
          confirmed_at?: string | null
          created_at?: string
          id?: string
          period_end?: string | null
          period_start?: string | null
          points?: number | null
          prize_diamonds: number
          round_id?: string | null
          status?: Database["public"]["Enums"]["winner_status"]
        }
        Update: {
          clan_id?: string
          confirmed_at?: string | null
          created_at?: string
          id?: string
          period_end?: string | null
          period_start?: string | null
          points?: number | null
          prize_diamonds?: number
          round_id?: string | null
          status?: Database["public"]["Enums"]["winner_status"]
        }
        Relationships: [
          {
            foreignKeyName: "winners_clan_id_fkey"
            columns: ["clan_id"]
            isOneToOne: false
            referencedRelation: "clans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "winners_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      xsolla_orders: {
        Row: {
          amount: number
          created_at: string
          currency: string
          delivery_status: string
          diamonds: number
          id: string
          paid_at: string | null
          payment_method: string | null
          product_id: string
          product_image_path: string | null
          product_name: string | null
          receipt_url: string | null
          recipient_region: string | null
          recipient_uid: string
          sandbox: boolean
          status: string
          updated_at: string
          user_id: string
          xsolla_order_id: number | null
          xsolla_transaction_id: number | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          currency?: string
          delivery_status?: string
          diamonds: number
          id?: string
          paid_at?: string | null
          payment_method?: string | null
          product_id: string
          product_image_path?: string | null
          product_name?: string | null
          receipt_url?: string | null
          recipient_region?: string | null
          recipient_uid: string
          sandbox?: boolean
          status?: string
          updated_at?: string
          user_id: string
          xsolla_order_id?: number | null
          xsolla_transaction_id?: number | null
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string
          delivery_status?: string
          diamonds?: number
          id?: string
          paid_at?: string | null
          payment_method?: string | null
          product_id?: string
          product_image_path?: string | null
          product_name?: string | null
          receipt_url?: string | null
          recipient_region?: string | null
          recipient_uid?: string
          sandbox?: boolean
          status?: string
          updated_at?: string
          user_id?: string
          xsolla_order_id?: number | null
          xsolla_transaction_id?: number | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      activity_claim: { Args: Record<PropertyKey, never>; Returns: string }
      activity_decide: {
        Args: { _id: string; _reference: string; _status: string }
        Returns: undefined
      }
      activity_status: { Args: Record<PropertyKey, never>; Returns: Json }
      activity_streak: { Args: { _user: string }; Returns: number }
      activity_tick: { Args: Record<PropertyKey, never>; Returns: Json }
      activity_today: { Args: Record<PropertyKey, never>; Returns: string }
      ad_entry_claim: { Args: { _user: string }; Returns: Json }
      admin_entry_replay: { Args: { _admin: string }; Returns: Json }
      admin_perf_overview: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_wallet_audit: {
        Args: { _admin: string; _uid: string }
        Returns: Json
      }
      admin_wallet_repair: {
        Args: { _admin: string; _target: string }
        Returns: number
      }
      admin_wheel_gift: {
        Args: { _admin: string; _diamonds: number; _target: string }
        Returns: Json
      }
      admin_wheel_reset: {
        Args: {
          _admin: string
          _event: string
          _notify: boolean
          _target: string
        }
        Returns: Json
      }
      ai_file_can_read: { Args: { p_path: string }; Returns: boolean }
      ai_message_like: {
        Args: { p_liked: boolean; p_message: string }
        Returns: boolean
      }
      ai_thread_can_read: { Args: { p_thread: string }; Returns: boolean }
      ai_thread_code: {
        Args: { p_action: string; p_code?: string; p_thread: string }
        Returns: string
      }
      ai_thread_session: { Args: Record<PropertyKey, never>; Returns: string }
      begin_sandbox_reward_attempt: {
        Args: Record<PropertyKey, never>
        Returns: {
          code: string
          created_at: string
          diamonds: number
          id: string
          status: string
          supplier_order_id: string | null
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "sandbox_reward_attempts"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      can_chat_race: {
        Args: { _room: string; _user: string }
        Returns: boolean
      }
      can_enter_kw: { Args: { _user: string; _war: string }; Returns: boolean }
      can_see_profile: {
        Args: { _target: string; _viewer: string }
        Returns: boolean
      }
      card_chest_open: { Args: { _paid: boolean }; Returns: Json }
      card_chest_pick: {
        Args: { _epic: number; _legend: number; _rare: number; _roll: number }
        Returns: string
      }
      card_chest_status: { Args: Record<PropertyKey, never>; Returns: Json }
      card_duplicate_coins: { Args: { _rarity: string }; Returns: number }
      card_set_claim: { Args: { _set: string }; Returns: Json }
      card_set_coins: { Args: { _set: string }; Returns: number }
      chat_alert_allowed: {
        Args: { _message: string; _source: string; _user: string }
        Returns: boolean
      }
      chat_media_valid: { Args: { _path: string }; Returns: boolean }
      chat_preference: {
        Args: { _action: string; _peer: string }
        Returns: undefined
      }
      chat_report: {
        Args: {
          _kind: string
          _message?: string
          _reason: string
          _target: string
        }
        Returns: string
      }
      chat_report_decide: {
        Args: { _ban: boolean; _id: string; _response: string }
        Returns: undefined
      }
      claim_game_affiliations: {
        Args: { _force?: boolean; _limit?: number; _user?: string }
        Returns: {
          avatar_url: string | null
          banned: boolean
          banner_path: string | null
          created_at: string
          ff_checked_at: string | null
          ff_clan_data: Json | null
          ff_guild_id: string | null
          ff_level: number | null
          ff_nickname: string | null
          ff_region: string | null
          ff_status: string
          ff_sync_after: string | null
          ff_uid: string | null
          id: string
          lang: string
        }[]
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_game_reward_checks: {
        Args: Record<PropertyKey, never>
        Returns: {
          budget_day: string | null
          created_at: string
          diamonds: number
          ff_region: string
          ff_uid: string
          game: string
          id: string
          lease_id: string | null
          max_price_usd: number | null
          product_id: string | null
          source_id: string
          status: string
          supplier_order_id: string | null
          updated_at: string
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "game_reward_orders"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_phone_push: {
        Args: { _limit: number }
        Returns: {
          attempts: number
          body_ro: string
          body_ru: string
          id: string
          kind: string
          lang: string
          lease_id: string
          token: string
          war_id: string
        }[]
      }
      claim_sandbox_reward_attempt: { Args: { _id: string }; Returns: boolean }
      claim_telegram_alerts: {
        Args: Record<PropertyKey, never>
        Returns: {
          attempts: number
          body_ro: string
          body_ru: string
          chat_id: number
          id: string
          lang: string
          lease_id: string
          war_id: string
        }[]
      }
      claim_telegram_greeting: {
        Args: { _date: string; _kind: string }
        Returns: boolean
      }
      clan_member_counts: {
        Args: Record<PropertyKey, never>
        Returns: {
          clan_id: string
          members: number
        }[]
      }
      clan_message_like: { Args: { _id: string }; Returns: boolean }
      close_verified_robot: {
        Args: { _caller: string; _match: string }
        Returns: Json
      }
      coin_move: {
        Args: { _amount: number; _kind: string; _room: string; _user: string }
        Returns: number
      }
      commit_verified_robot: {
        Args: {
          _black_ms: number
          _caller: string
          _match: string
          _state: Json
          _version: number
          _white_ms: number
        }
        Returns: Json
      }
      consume_password_reset: {
        Args: { _code: string; _hash: string; _id: string; _secret: string }
        Returns: Json
      }
      consume_telegram_link: {
        Args: { _chat: number; _hash: string }
        Returns: boolean
      }
      create_race_room: { Args: Record<PropertyKey, never>; Returns: string }
      create_telegram_reset: {
        Args: { _code: string; _secret: string; _uid: string }
        Returns: Json
      }
      dash_status: { Args: Record<PropertyKey, never>; Returns: Json }
      dm_allowed: { Args: { _a: string; _b: string }; Returns: boolean }
      dm_delete: { Args: { _id: string }; Returns: undefined }
      dm_edit: { Args: { _body: string; _id: string }; Returns: undefined }
      dm_inbox: {
        Args: Record<PropertyKey, never>
        Returns: {
          avatar: string
          clan_name: string
          last_at: string
          last_body: string
          last_mine: boolean
          level: number
          nickname: string
          peer_id: string
          unread: number
        }[]
      }
      dm_like: { Args: { _id: string }; Returns: boolean }
      dm_mark_read: { Args: { _peer: string }; Returns: undefined }
      dm_peer: {
        Args: { _peer: string }
        Returns: {
          allowed: boolean
          avatar: string
          clan_name: string
          id: string
          level: number
          nickname: string
        }[]
      }
      dm_photo_access: {
        Args: { _path: string; _upload?: boolean }
        Returns: boolean
      }
      dm_send: {
        Args: { _body: string; _reply?: string; _to: string }
        Returns: string
      }
      dm_send_photo: {
        Args: { _body?: string; _path: string; _reply?: string; _to: string }
        Returns: string
      }
      dm_send_voice: {
        Args: {
          _ms: number
          _path: string
          _reply?: string
          _to: string
          _wave: string
        }
        Returns: string
      }
      draughts_access: { Args: { _room: string }; Returns: boolean }
      draughts_action: {
        Args: {
          _action: string
          _body?: string
          _room?: string
          _target?: string
        }
        Returns: string
      }
      draughts_coin_match: { Args: { _stake: number }; Returns: string }
      draughts_commit: {
        Args: {
          _caller: string
          _room: string
          _start?: boolean
          _state: Json
          _version: number
        }
        Returns: boolean
      }
      draughts_history_access: { Args: { _room: string }; Returns: boolean }
      draughts_my_rooms: { Args: Record<PropertyKey, never>; Returns: Json }
      end_race_room: { Args: { _room: string }; Returns: string }
      enqueue_scheduled_gaming_alerts: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      entry_gifts_waiting: { Args: Record<PropertyKey, never>; Returns: Json }
      entry_spin_pick: {
        Args: {
          _box: number
          _five: number
          _one: number
          _roll: number
          _ten: number
        }
        Returns: string
      }
      entry_spin_skip: { Args: Record<PropertyKey, never>; Returns: undefined }
      entry_spin_status: { Args: Record<PropertyKey, never>; Returns: Json }
      entry_spin_take: { Args: { _paid: boolean }; Returns: Json }
      exai_calendar_action: {
        Args: { _action: string; _id: string; _owner: string }
        Returns: boolean
      }
      exai_calendar_claim: {
        Args: Record<PropertyKey, never>
        Returns: {
          delivery_id: string
          occurrence_id: string
          platform: string
          sound: boolean
          token: string
          vibration: boolean
        }[]
      }
      exai_calendar_edit: {
        Args: { _draft: Json; _id: string; _owner: string; _revision: number }
        Returns: {
          account_id: string
          created_at: string
          id: string
          kind: string
          lead_minutes: number
          next_at: string | null
          notes: string
          occurrence_index: number
          repeat: string
          revision: number
          sound: boolean
          source_message_id: string | null
          starts_local: string
          timezone: string
          title: string
          vibration: boolean
        }[]
        SetofOptions: {
          from: "*"
          to: "exai_calendar_events"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      exai_calendar_materialize: { Args: { _owner?: string }; Returns: number }
      exai_claim_expired_images: {
        Args: { _limit: number }
        Returns: {
          id: string
          path: string
        }[]
      }
      exai_media_category: { Args: { _mime: string }; Returns: string }
      expire_unanswered_calls: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      finish_race_room: { Args: { _room: string }; Returns: string }
      finish_telegram_greeting: {
        Args: { _date: string; _kind: string; _path?: string; _reason?: string }
        Returns: undefined
      }
      flame_outfit_wear: { Args: { _items: string[] }; Returns: Json }
      flame_pose_set: { Args: { _pose: string }; Returns: string }
      forget_device_login_hint: {
        Args: { _device_key: string }
        Returns: undefined
      }
      game_has_real_prizes: { Args: { _game: string }; Returns: boolean }
      game_is_open: { Args: { _game: string }; Returns: boolean }
      game_is_unlimited: { Args: { _game: string }; Returns: boolean }
      game_play_counts: {
        Args: Record<PropertyKey, never>
        Returns: {
          game_id: string
          players: number
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      invite_race_player: {
        Args: { _role: string; _room: string; _user: string }
        Returns: string
      }
      is_active_member: {
        Args: { _clan: string; _user: string }
        Returns: boolean
      }
      is_clan_leader: {
        Args: { _clan: string; _user: string }
        Returns: boolean
      }
      is_race_member: {
        Args: { _room: string; _user: string }
        Returns: boolean
      }
      jump_status: { Args: Record<PropertyKey, never>; Returns: Json }
      kw_lobby_can_close: { Args: { _war: string }; Returns: boolean }
      kw_lobby_delete: { Args: { _war: string }; Returns: undefined }
      kw_lobby_photo_access: {
        Args: { _path: string; _upload?: boolean }
        Returns: boolean
      }
      kw_lobby_read: { Args: { _war: string }; Returns: Json }
      kw_lobby_send: {
        Args: { _body: string; _war: string }
        Returns: undefined
      }
      kw_lobby_send_photo: {
        Args: { _body?: string; _path: string; _war: string }
        Returns: undefined
      }
      kw_lobby_send_voice: {
        Args: { _ms: number; _path: string; _war: string; _wave: string }
        Returns: undefined
      }
      kw_lobby_set_closed: {
        Args: { _closed: boolean; _war: string }
        Returns: undefined
      }
      leave_race_room: { Args: { _room: string }; Returns: string }
      lucky_wheel_status: { Args: Record<PropertyKey, never>; Returns: Json }
      maintenance_status: { Args: Record<PropertyKey, never>; Returns: boolean }
      mark_game_prize_delivered: { Args: { _id: string }; Returns: undefined }
      missed_call_delivery_allowed: {
        Args: { _call: string; _user: string }
        Returns: boolean
      }
      mission_counts: { Args: { _user: string }; Returns: Json }
      mission_pay: {
        Args: { _coins: number; _group: string; _user: string }
        Returns: number
      }
      move_race_seat: {
        Args: { _role: string; _room: string }
        Returns: string
      }
      music_community_tracks: {
        Args: { p_offset?: number }
        Returns: {
          channel_title: string
          favorites_count: number
          title: string
          video_id: string
        }[]
      }
      nexus_take_request_slot: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      outfit_spin_coins: { Args: { _roll: number }; Returns: number }
      outfit_spin_pick:
        | {
            Args: {
              _clothes: number
              _d110: number
              _d572: number
              _roll: number
            }
            Returns: string
          }
        | {
            Args: {
              _clothes: number
              _d110: number
              _d572: number
              _d999: number
              _roll: number
            }
            Returns: string
          }
      outfit_spin_status: { Args: Record<PropertyKey, never>; Returns: Json }
      outfit_spin_take: { Args: { _paid: boolean }; Returns: Json }
      perf_record: { Args: { _rows: Json }; Returns: undefined }
      perf_sample_online: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      player_follow_state: {
        Args: { _uid?: string; _user?: string }
        Returns: {
          followers: number
          following: boolean
          player_id: string
          self: boolean
        }[]
      }
      player_social_link: {
        Args: { _uid?: string; _user?: string }
        Returns: {
          handle: string
          platform: string
          player_id: string
          self: boolean
        }[]
      }
      puzzle_status: { Args: Record<PropertyKey, never>; Returns: Json }
      queue_global_phone_push: {
        Args: { _event: string; _ro: string; _ru: string }
        Returns: number
      }
      race_invite_candidates: {
        Args: { _room: string }
        Returns: {
          avatar: string
          level: number
          nickname: string
          relation: string
          role: string
          status: string
          user_id: string
        }[]
      }
      race_online_candidates: {
        Args: { _room: string }
        Returns: {
          avatar: string
          level: number
          nickname: string
          relation: string
          role: string
          status: string
          user_id: string
        }[]
      }
      racing_status: { Args: Record<PropertyKey, never>; Returns: Json }
      rate_limit_take: {
        Args: { _key: string; _limit: number; _seconds: number }
        Returns: boolean
      }
      reaction_training_finish: {
        Args: { _avg_ms: number; _hits: number }
        Returns: Json
      }
      reaction_training_status: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      read_device_login_hint: { Args: { _device_key: string }; Returns: string }
      reconcile_game_memberships: {
        Args: { _user?: string }
        Returns: undefined
      }
      record_game_play: { Args: { _game: string }; Returns: boolean }
      record_game_prize: {
        Args: {
          _diamonds: number
          _game: string
          _source: string
          _user: string
        }
        Returns: string
      }
      register_push_device: { Args: { _token: string }; Returns: undefined }
      release_telegram_alerts: { Args: { _leases: string[] }; Returns: number }
      remember_device_login: {
        Args: { _device_key: string }
        Returns: undefined
      }
      report_piano_voucher: {
        Args: { _crowns: number; _score: number; _song_id: string }
        Returns: Json
      }
      report_racing_prize: { Args: { _collected: number }; Returns: Json }
      reserve_game_reward: {
        Args: { _id: string; _price: number; _product: string }
        Returns: string
      }
      respond_race_invite: {
        Args: { _accept: boolean; _room: string }
        Returns: string
      }
      reward_wheel_status: { Args: Record<PropertyKey, never>; Returns: Json }
      runner_status: { Args: Record<PropertyKey, never>; Returns: Json }
      save_verified_game_account: {
        Args: {
          _checked_at: string
          _guild: Json
          _guild_id: string
          _level: number
          _nickname: string
          _uid: string
          _user: string
        }
        Returns: boolean
      }
      send_global_announcement: {
        Args: { _admin: string; _event: string; _ro: string; _ru: string }
        Returns: {
          queued: number
          recipients: number
        }[]
      }
      send_global_announcement_with_image: {
        Args: {
          _admin: string
          _event: string
          _image?: string
          _ro: string
          _ru: string
        }
        Returns: {
          queued: number
          recipients: number
        }[]
      }
      send_global_announcement_with_link: {
        Args: {
          _admin: string
          _event: string
          _image?: string
          _link_label?: string
          _link_url?: string
          _ro: string
          _ru: string
        }
        Returns: {
          queued: number
          recipients: number
        }[]
      }
      send_race_message: {
        Args: { _body: string; _room: string }
        Returns: string
      }
      set_race_ready: {
        Args: { _ready: boolean; _room: string }
        Returns: string
      }
      set_wheel_reward_delivery: {
        Args: { _enabled: boolean }
        Returns: undefined
      }
      settle_dash: {
        Args: {
          _caller: string
          _score: number
          _session: string
          _ticks: number
        }
        Returns: Json
      }
      settle_jump: {
        Args: {
          _caller: string
          _score: number
          _session: string
          _ticks: number
        }
        Returns: Json
      }
      settle_puzzle: {
        Args: {
          _caller: string
          _moves: number
          _score: number
          _session: string
        }
        Returns: Json
      }
      settle_racing: {
        Args: {
          _caller: string
          _collected: number
          _ms: number
          _session: string
        }
        Returns: Json
      }
      settle_runner: {
        Args: {
          _caller: string
          _score: number
          _session: string
          _ticks: number
        }
        Returns: Json
      }
      settle_swing: {
        Args: {
          _caller: string
          _score: number
          _session: string
          _ticks: number
        }
        Returns: Json
      }
      shared_player_profile: {
        Args: { _uid: string }
        Returns: {
          avatar: string
          banner: string
          clan_name: string
          level: number
          nickname: string
          region: string
          uid: string
        }[]
      }
      social_action: {
        Args: { _action: string; _body?: string; _id: string }
        Returns: Json
      }
      social_active: { Args: { _user: string }; Returns: boolean }
      social_author: { Args: { _user: string }; Returns: Json }
      social_begin: {
        Args: { _bytes: number; _kind: string; _mime: string }
        Returns: Json
      }
      social_comment_delete: { Args: { _id: string }; Returns: undefined }
      social_comment_edit: {
        Args: { _body: string; _id: string }
        Returns: undefined
      }
      social_comment_like: { Args: { _id: string }; Returns: boolean }
      social_delivery_allowed: {
        Args: { _notification: string; _user: string }
        Returns: boolean
      }
      social_edit_post: {
        Args: { _description: string; _id: string }
        Returns: undefined
      }
      social_emit: {
        Args: { _actor: string; _item: string; _kind: string }
        Returns: undefined
      }
      social_mark_story_view: { Args: { _id: string }; Returns: undefined }
      social_mark_view: { Args: { _id: string }; Returns: undefined }
      social_moderate: {
        Args: { _remove: boolean; _report: string }
        Returns: undefined
      }
      social_publish: {
        Args: { _description: string; _id: string }
        Returns: string
      }
      social_read: {
        Args: { _before?: string; _id?: string; _kind: string }
        Returns: Json
      }
      social_read_comments: {
        Args: { _before?: string; _item: string }
        Returns: Json
      }
      social_repost_delivery_media: {
        Args: { _notification: string; _user: string }
        Returns: Json
      }
      social_story_viewers: {
        Args: { _id: string }
        Returns: {
          avatar: string
          level: number
          liked: boolean
          nickname: string
          user_id: string
          viewed_at: string
        }[]
      }
      social_view_count: { Args: { _id: string }; Returns: number }
      social_visible: { Args: { _id: string; _user: string }; Returns: boolean }
      spin_lucky_wheel: { Args: Record<PropertyKey, never>; Returns: Json }
      spin_reward_wheel: { Args: Record<PropertyKey, never>; Returns: Json }
      start_dash: { Args: Record<PropertyKey, never>; Returns: Json }
      start_jump: { Args: Record<PropertyKey, never>; Returns: Json }
      start_piano_attempt: { Args: Record<PropertyKey, never>; Returns: Json }
      start_puzzle: { Args: Record<PropertyKey, never>; Returns: Json }
      start_race_room: { Args: { _room: string }; Returns: string }
      start_racing_attempt: { Args: Record<PropertyKey, never>; Returns: Json }
      start_runner: { Args: Record<PropertyKey, never>; Returns: Json }
      start_swing: { Args: Record<PropertyKey, never>; Returns: Json }
      start_verified_robot: {
        Args: { _caller: string; _initial: Json; _level?: string }
        Returns: Json
      }
      support_consume_code: {
        Args: { _code: string; _secret: string; _ticket: string }
        Returns: Json
      }
      support_issue_code: {
        Args: { _admin: string; _code: string; _ticket: string }
        Returns: string
      }
      swing_status: { Args: Record<PropertyKey, never>; Returns: Json }
      sync_verified_captain: {
        Args: { _captain: string; _clan: string }
        Returns: boolean
      }
      temp_password_offer_claim: { Args: { _ff_uid: string }; Returns: string }
      temp_password_offer_pending: {
        Args: { _ff_uid: string }
        Returns: boolean
      }
      temp_password_offer_put: {
        Args: { _admin: string; _ff_uid: string; _user: string }
        Returns: string
      }
      ticket_cube_pick: {
        Args: {
          _five: number
          _four: number
          _roll: number
          _three: number
          _two: number
        }
        Returns: number
      }
      ticket_cube_status: { Args: Record<PropertyKey, never>; Returns: Json }
      ticket_cube_take: { Args: Record<PropertyKey, never>; Returns: Json }
      ticket_exchange: { Args: { _lots: number }; Returns: Json }
      touch_app_online: {
        Args: { _active?: boolean; _session: string }
        Returns: undefined
      }
      unregister_push_device: { Args: { _token: string }; Returns: undefined }
      voice_call: {
        Args: { _action: string; _id?: string; _peer?: string }
        Returns: Json
      }
      voice_delivery_allowed: {
        Args: { _call: string; _user: string }
        Returns: boolean
      }
      voice_history: {
        Args: { _peer: string }
        Returns: {
          accepted_at: string | null
          caller_id: string
          caller_joined_at: string | null
          caller_seen: string
          connected_at: string | null
          created_at: string
          ended_at: string | null
          id: string
          media_kind: string
          recipient_id: string
          recipient_joined_at: string | null
          recipient_seen: string
          status: string
        }[]
        SetofOptions: {
          from: "*"
          to: "voice_calls"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      voice_native_decline: {
        Args: { _call: string; _user: string }
        Returns: boolean
      }
      voice_session: {
        Args: { _action: string; _id?: string; _kind?: string; _peer?: string }
        Returns: Json
      }
      wallet_bank: { Args: { _prize: string }; Returns: boolean }
      wallet_bank_all: { Args: Record<PropertyKey, never>; Returns: number }
      wallet_bank_reward: {
        Args: { _prize: string; _source: string }
        Returns: boolean
      }
      wallet_credit_pending: { Args: { _user: string }; Returns: number }
      wallet_decide: {
        Args: { _action: string; _id: string; _reference?: string }
        Returns: boolean
      }
      wallet_link_win_post: {
        Args: { _item: string; _withdrawal: string }
        Returns: boolean
      }
      wallet_players: {
        Args: { _offset?: number; _query?: string }
        Returns: Json
      }
      wallet_summary: { Args: Record<PropertyKey, never>; Returns: Json }
      wallet_withdraw: {
        Args: { _amount: number; _key: string; _uid: string }
        Returns: string
      }
      withdrawal_telegram_allowed: {
        Args: { _chat: number; _user: string; _withdrawal: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "superadmin"
      clan_status: "pending" | "approved" | "rejected" | "suspended"
      member_status: "pending" | "active" | "removed"
      winner_status: "pending" | "confirmed" | "delivered"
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
      app_role: ["superadmin"],
      clan_status: ["pending", "approved", "rejected", "suspended"],
      member_status: ["pending", "active", "removed"],
      winner_status: ["pending", "confirmed", "delivered"],
    },
  },
} as const
