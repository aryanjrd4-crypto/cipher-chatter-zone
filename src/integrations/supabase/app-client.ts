import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from './client';
import type { Json } from './types';

type Row = Record<string, unknown>;
type Relation = {
  foreignKeyName: string;
  columns: string[];
  isOneToOne?: boolean;
  referencedRelation: string;
  referencedColumns: string[];
};
type Table<Fields extends Row, Relationships extends Relation[] = []> = {
  Row: Fields;
  Insert: Partial<Fields>;
  Update: Partial<Fields>;
  Relationships: Relationships;
};
type EmptyArgs = Record<string, never>;

type PostRow = Row & {
  id: string;
  anonymous_id: string;
  title: string;
  content: string | null;
  category: string | null;
  upvotes: number;
  downvotes: number;
  comment_count: number;
  created_at: string;
  updated_at: string;
  view_count: number;
  share_count: number;
};

type CommentRow = Row & {
  id: string;
  post_id: string;
  parent_id: string | null;
  anonymous_id: string;
  content: string;
  upvotes: number;
  downvotes: number;
  created_at: string;
};

type PostRelation = [{
  foreignKeyName: string;
  columns: ['post_id'];
  isOneToOne: false;
  referencedRelation: 'posts';
  referencedColumns: ['id'];
}];

export type AppDatabase = {
  public: {
    Tables: {
      posts: Table<PostRow>;
      comments: Table<CommentRow, [
        {
          foreignKeyName: 'comments_post_id_fkey';
          columns: ['post_id'];
          isOneToOne: false;
          referencedRelation: 'posts';
          referencedColumns: ['id'];
        },
        {
          foreignKeyName: 'comments_parent_id_fkey';
          columns: ['parent_id'];
          isOneToOne: false;
          referencedRelation: 'comments';
          referencedColumns: ['id'];
        },
      ]>;
      votes: Table<Row & {
        id: string;
        anonymous_id: string;
        post_id: string | null;
        comment_id: string | null;
        vote_type: number;
        created_at: string;
      }>;
      post_views: Table<Row & {
        id: string;
        post_id: string;
        anonymous_id: string;
        viewed_at: string;
      }, PostRelation>;
      post_view_events: Table<Row & {
        id: string;
        post_id: string;
        anonymous_id: string;
        viewed_at: string;
      }, PostRelation>;
      post_shares: Table<Row & {
        id: string;
        post_id: string;
        anonymous_id: string;
        shared_at: string;
      }, PostRelation>;
      reactions: Table<Row & {
        id: string;
        post_id: string | null;
        comment_id: string | null;
        anonymous_id: string;
        emoji: string;
        created_at: string;
      }>;
      bookmarks: Table<Row & {
        id: string;
        anonymous_id: string;
        post_id: string;
        created_at: string;
      }, PostRelation>;
      reports: Table<Row & {
        id: string;
        anonymous_id: string;
        post_id: string | null;
        comment_id: string | null;
        reason: string;
        details: string | null;
        created_at: string;
      }>;
      notifications: Table<Row & {
        id: string;
        anonymous_id: string;
        type: string;
        post_id: string | null;
        comment_id: string | null;
        actor_anonymous_id: string | null;
        payload: Json | null;
        read: boolean;
        created_at: string;
      }>;
      chat_rooms: Table<Row & {
        id: string;
        name: string;
        description: string | null;
        is_active: boolean;
        created_at: string;
      }>;
      chat_messages: Table<Row & {
        id: string;
        room_id: string;
        anonymous_id: string;
        content: string;
        parent_id: string | null;
        has_effect: string | null;
        created_at: string;
        image_url: string | null;
      }>;
      message_reads: Table<Row & {
        id: string;
        message_id: string;
        anonymous_id: string;
        read_at: string;
      }>;
      room_presence: Table<Row & {
        id: string;
        room_id: string;
        anonymous_id: string;
        is_typing: boolean;
        last_seen: string;
      }>;
      voice_rooms: Table<Row & {
        id: string;
        name: string;
        description: string | null;
        category: string | null;
        max_participants: number;
        host_anonymous_id: string;
        is_public: boolean;
        is_active: boolean;
        created_at: string;
      }>;
      video_rooms: Table<Row & {
        id: string;
        name: string;
        description: string | null;
        category: string | null;
        max_participants: number;
        host_anonymous_id: string;
        is_public: boolean;
        is_active: boolean;
        camera_required: boolean;
        created_at: string;
        room_type: string;
        invite_code: string | null;
        is_locked: boolean;
      }>;
      site_visits: Table<Row & {
        id: string;
        anonymous_id: string;
        path: string;
        visited_at: string;
      }>;
      admin_actions: Table<Row & {
        id: string;
        action_type: string;
        target_room_id: string | null;
        target_post_id: string | null;
        details: Json | null;
        created_at: string;
      }>;
      profiles: Table<Row & {
        id: string;
        display_name: string | null;
        avatar_url: string | null;
        preferences: Json;
        created_at: string;
        updated_at: string;
      }>;
      user_roles: Table<Row & {
        id: string;
        user_id: string;
        role: 'admin' | 'moderator' | 'user';
      }>;
      admin_invite_limits: Table<Row & {
        id: number;
        last_sent_at: string;
      }>;
    };
    Views: Record<string, never>;
    Functions: {
      is_admin: { Args: EmptyArgs; Returns: boolean };
      record_site_visit: { Args: { p_anonymous_id: string; p_path: string }; Returns: undefined };
      record_post_view: { Args: { p_post_id: string; p_anonymous_id: string }; Returns: undefined };
      get_post_analytics: {
        Args: { p_post_id: string };
        Returns: Array<{ total_views: number; unique_viewers: number; views_24h: number; views_7d: number; total_shares: number }>;
      };
      get_post_view_timeline: { Args: { p_post_id: string }; Returns: Array<{ view_date: string; views: number }> };
      delete_own_post: { Args: { p_post_id: string; p_anonymous_id: string }; Returns: boolean };
      admin_delete_post: { Args: { p_post_id: string }; Returns: boolean };
      get_admin_analytics_summary: {
        Args: EmptyArgs;
        Returns: Array<{ total_posts: number; total_views: number; total_site_visits: number; visits_24h: number; unique_visitors: number }>;
      };
      get_admin_insights: { Args: EmptyArgs; Returns: Json };
      record_admin_action: {
        Args: { p_action_type: string; p_target_room_id?: string | null; p_target_post_id?: string | null; p_details?: Json };
        Returns: undefined;
      };
      reserve_admin_invite: { Args: EmptyArgs; Returns: boolean };
    };
    Enums: { app_role: 'admin' | 'moderator' | 'user' };
    CompositeTypes: Record<string, never>;
  };
};

// Cloud-generated types are currently empty, so app queries use this project-owned schema adapter.
export const appSupabase = supabase as unknown as SupabaseClient<AppDatabase>;