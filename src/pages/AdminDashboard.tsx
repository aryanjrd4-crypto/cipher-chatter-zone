import { useEffect, useRef, useState } from 'react';
import type { Json } from '@/integrations/supabase/types';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  BarChart3, Check, Copy, Download, Eye, EyeOff, FileText, FileUp, Globe, Loader2,
  LogOut, PhoneOff, RefreshCw, ShieldCheck, Sparkles, Trash2, Video,
} from 'lucide-react';
import { Layout } from '@/components/layout/Layout';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { AdminLoginDialog } from '@/components/admin/AdminLoginDialog';
import { appSupabase as supabase } from '@/integrations/supabase/app-client';
import { toast } from 'sonner';

type AdminPost = { id: string; title: string; anonymous_id: string; created_at: string; view_count: number };
type PostViewEvent = { id: string; post_id: string; anonymous_id: string; viewed_at: string; posts: { title: string } | null };
type SiteVisit = { id: string; anonymous_id: string; path: string; visited_at: string };
type Insights = {
  daily: { day: string; visits: number; ciphers: number }[];
  hourly: { hour: number; visits: number }[];
  pages: { path: string; visits: number }[];
  top_posts: { id: string; title: string; view_count: number }[];
  posts_daily: { day: string; posts: number }[];
  visitors: { total_visits: number; unique_ciphers: number; returning_ciphers: number };
};

const formatTime = (value: string) => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
const cipher = (value: string) => `Cipher#${value.replace(/-/g, '').slice(0, 8).toUpperCase()}`;

export default function AdminDashboard() {
  const queryClient = useQueryClient();
  const [isAdmin, setIsAdmin] = useState(false);
  const [checking, setChecking] = useState(true);
  const [loginOpen, setLoginOpen] = useState(false);
  const [showCodes, setShowCodes] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminPost | null>(null);
  const [search, setSearch] = useState('');
  const [backupBusy, setBackupBusy] = useState(false);
  const [preparedBackup, setPreparedBackup] = useState<{ blob: Blob; filename: string } | null>(null);
  const [restoreFile, setRestoreFile] = useState<File | null>(null);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const backupInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    const checkAdmin = async () => {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) {
        if (active) { setIsAdmin(false); setChecking(false); }
        return;
      }
      const { data } = await supabase.rpc('is_admin');
      if (active) { setIsAdmin(data === true); setChecking(false); }
    };
    void checkAdmin();
    const { data: listener } = supabase.auth.onAuthStateChange(() => {
      window.setTimeout(() => void checkAdmin(), 0);
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, []);

  const { data: summary } = useQuery({
    queryKey: ['admin-analytics-summary'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_admin_analytics_summary');
      if (error) throw error;
      const summaryRow = data && data.length > 0 ? data[0] : null;
      return summaryRow ?? { total_posts: 0, total_views: 0, total_site_visits: 0, visits_24h: 0, unique_visitors: 0 };
    }, enabled: isAdmin, refetchInterval: 30_000,
  });
  const { data: posts = [], isLoading: postsLoading } = useQuery({
    queryKey: ['admin-posts'],
    queryFn: async () => {
      const { data, error } = await supabase.from('posts').select('id,title,anonymous_id,created_at,view_count').order('created_at', { ascending: false }).limit(100);
      if (error) throw error;
      return (data ?? []) as AdminPost[];
    }, enabled: isAdmin, refetchInterval: 30_000,
  });
  const { data: postViews = [], isLoading: viewsLoading } = useQuery({
    queryKey: ['admin-post-view-events'],
    queryFn: async () => {
      const { data, error } = await supabase.from('post_view_events').select('id,post_id,anonymous_id,viewed_at,posts(title)').order('viewed_at', { ascending: false }).limit(100);
      if (error) throw error;
      return (data ?? []) as unknown as PostViewEvent[];
    }, enabled: isAdmin, refetchInterval: 30_000,
  });
  const { data: legacyViews = [] } = useQuery({
    queryKey: ['admin-legacy-post-views'],
    queryFn: async () => {
      const { data, error } = await supabase.from('post_views').select('id,post_id,anonymous_id,viewed_at').order('viewed_at', { ascending: false }).limit(100);
      if (error) throw error;
      return data ?? [];
    }, enabled: isAdmin,
  });
  const { data: siteVisits = [], isLoading: visitsLoading } = useQuery({
    queryKey: ['admin-site-visits'],
    queryFn: async () => {
      const { data, error } = await supabase.from('site_visits').select('id,anonymous_id,path,visited_at').order('visited_at', { ascending: false }).limit(100);
      if (error) throw error;
      return (data ?? []) as SiteVisit[];
    }, enabled: isAdmin, refetchInterval: 30_000,
  });
  const { data: insights } = useQuery({
    queryKey: ['admin-insights'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_admin_insights');
      if (error) throw error;
      return data as unknown as Insights;
    }, enabled: isAdmin, refetchInterval: 60_000,
  });
  // Rotate the UTC-hour buckets into the admin's local time zone so the
  // peak-hours chart reads in the times the admin actually thinks in.
  const utcHourly = insights?.hourly ?? [];
  const tzOffset = Math.round(-new Date().getTimezoneOffset() / 60);
  const localHours = utcHourly.map((_, hour) => utcHourly[((hour - tzOffset) % 24 + 24) % 24]?.visits ?? 0);
  const { data: rooms = [], isLoading: roomsLoading } = useQuery({
    queryKey: ['admin-video-rooms'],
    queryFn: async () => {
      const { data, error } = await supabase.from('video_rooms').select('*').order('created_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    }, enabled: isAdmin, refetchInterval: 10_000,
  });
  const { data: roomActions = [] } = useQuery({
    queryKey: ['admin-action-log'],
    queryFn: async () => {
      const { data, error } = await supabase.from('admin_actions').select('*').order('created_at', { ascending: false }).limit(30);
      if (error) throw error;
      return data ?? [];
    }, enabled: isAdmin,
  });

  const refreshReports = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin-analytics-summary'] }),
      queryClient.invalidateQueries({ queryKey: ['admin-posts'] }),
      queryClient.invalidateQueries({ queryKey: ['admin-post-view-events'] }),
      queryClient.invalidateQueries({ queryKey: ['admin-legacy-post-views'] }),
      queryClient.invalidateQueries({ queryKey: ['admin-site-visits'] }),
      queryClient.invalidateQueries({ queryKey: ['admin-insights'] }),
      queryClient.invalidateQueries({ queryKey: ['admin-action-log'] }),
      queryClient.invalidateQueries({ queryKey: ['posts'] }),
    ]);
  };
  const logAction = async (action: string, roomId?: string, postId?: string, details: Json = {}) => {
    const { error } = await supabase.rpc('record_admin_action', {
      p_action_type: action, p_target_room_id: roomId ?? null, p_target_post_id: postId ?? null, p_details: details,
    });
    if (error) toast.error('The action could not be recorded.');
  };
  const deletePost = async () => {
    if (!deleteTarget) return;
    const { data, error } = await supabase.rpc('admin_delete_post', { p_post_id: deleteTarget.id });
    if (error || !data) { toast.error('Post could not be deleted.'); return; }
    toast.success('Post deleted.');
    setDeleteTarget(null);
    await refreshReports();
  };
  const endCall = async (id: string) => {
    const { error } = await supabase.from('video_rooms').update({ is_active: false }).eq('id', id);
    if (error) { toast.error('The call could not be ended.'); return; }
    await logAction('end_call', id);
    toast.success('Call ended.');
    await queryClient.invalidateQueries({ queryKey: ['admin-video-rooms'] });
  };
  const resetCode = async (id: string) => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes = crypto.getRandomValues(new Uint8Array(8));
    const code = Array.from(bytes, (byte) => chars[byte % chars.length]).join('');
    const { error } = await supabase.from('video_rooms').update({ invite_code: code }).eq('id', id);
    if (error) { toast.error('Cipher code could not be reset.'); return; }
    await logAction('reset_code', id);
    toast.success('Cipher code reset.');
    await queryClient.invalidateQueries({ queryKey: ['admin-video-rooms'] });
  };
  const deleteRoom = async (id: string) => {
    const { error } = await supabase.from('video_rooms').delete().eq('id', id);
    if (error) { toast.error('Room could not be deleted.'); return; }
    await logAction('delete_room', id);
    toast.success('Room deleted.');
    await queryClient.invalidateQueries({ queryKey: ['admin-video-rooms'] });
  };
  const copyCode = async (code: string, id: string) => {
    await navigator.clipboard.writeText(code);
    setCopied(id);
    window.setTimeout(() => setCopied(null), 1800);
  };

  const prepareBackup = async () => {
    if (preparedBackup) {
      const url = URL.createObjectURL(preparedBackup.blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = preparedBackup.filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
      setPreparedBackup(null);
      return;
    }
    setBackupBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('admin-backup', { body: { operation: 'export' } });
      if (error || !data?.backup) throw error ?? new Error('Backup unavailable');
      const blob = new Blob([JSON.stringify(data.backup, null, 2)], { type: 'application/json;charset=utf-8' });
      const date = new Date().toISOString().slice(0, 10);
      setPreparedBackup({ blob, filename: `cipher-chatter-backup-${date}.json` });
      toast.success('Backup is ready to save.');
    } catch {
      toast.error('Could not prepare the backup. Check admin sign-in and try again.');
    } finally {
      setBackupBusy(false);
    }
  };

  const selectBackupFile = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      toast.error('Backup files must be 15 MB or smaller.');
      if (backupInput.current) backupInput.current.value = '';
      return;
    }
    setRestoreFile(file);
    setRestoreOpen(true);
  };

  const restoreBackup = async () => {
    if (!restoreFile) return;
    setBackupBusy(true);
    try {
      const backup = JSON.parse(await restoreFile.text()) as unknown;
      const { data, error } = await supabase.functions.invoke('admin-backup', { body: { operation: 'import', backup } });
      if (error) throw error;
      const added = Object.values((data?.restored ?? {}) as Record<string, number>).reduce((sum, count) => sum + count, 0);
      toast.success(added > 0 ? `Backup added ${added.toLocaleString()} new records.` : 'Backup checked; all records were already present.');
      setRestoreOpen(false);
      setRestoreFile(null);
      if (backupInput.current) backupInput.current.value = '';
      await queryClient.invalidateQueries();
    } catch {
      toast.error('The backup could not be restored. Check the file and try again.');
    } finally {
      setBackupBusy(false);
    }
  };

  if (checking) return <Layout wide><div className="flex justify-center py-24"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div></Layout>;
  if (!isAdmin) return <Layout wide>
    <section className="mx-auto max-w-md py-12 text-center space-y-4">
      <ShieldCheck className="mx-auto h-10 w-10 text-primary" />
      <h1 className="text-xl font-semibold">Restricted admin access</h1>
      <p className="text-sm text-muted-foreground">Sign in with the approved admin account to open private reports and moderation.</p>
      <Button onClick={() => setLoginOpen(true)} className="gap-2"><ShieldCheck className="h-4 w-4" /> Admin sign in</Button>
      <AdminLoginDialog open={loginOpen} onOpenChange={setLoginOpen} onLogin={() => setIsAdmin(true)} />
    </section>
  </Layout>;

  const matchedPosts = posts.filter((post) => `${post.title} ${post.anonymous_id}`.toLowerCase().includes(search.toLowerCase()));
  const events = [
    ...postViews.map((view) => ({ id: view.id, postId: view.post_id, visitor: view.anonymous_id, at: view.viewed_at, title: view.posts?.title ?? 'Post unavailable' })),
    ...legacyViews.map((view) => ({ id: `legacy-${view.id}`, postId: view.post_id, visitor: view.anonymous_id, at: view.viewed_at, title: posts.find((post) => post.id === view.post_id)?.title ?? 'Earlier post' })),
  ].sort((left, right) => new Date(right.at).getTime() - new Date(left.at).getTime()).slice(0, 150);

  return <Layout wide>
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="mb-1 flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" />
            <h1 className="text-2xl font-bold text-gradient-cyan">Cipher Admin</h1>
          </div>
          <p className="text-sm text-muted-foreground">Anonymous traffic, post views, and moderation</p>
          <Badge variant="outline" className="mt-2 border-primary/30 text-primary">Private · Cipher IDs only</Badge>
        </div>
        <Button variant="outline" size="sm" className="gap-2 text-xs" onClick={async () => { await supabase.auth.signOut(); setIsAdmin(false); }}>
          <LogOut className="h-3.5 w-3.5" /> Logout Admin
        </Button>
      </header>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric icon={FileText} label="Posts" value={summary?.total_posts ?? 0} />
        <Metric icon={Eye} label="Post views" value={summary?.total_views ?? 0} />
        <Metric icon={Globe} label="Visits · 24h" value={summary?.visits_24h ?? 0} />
        <Metric icon={BarChart3} label="Unique ciphers" value={summary?.unique_visitors ?? 0} />
      </section>

      <Tabs defaultValue="posts" className="space-y-4">
        <TabsList className="grid h-auto w-full grid-cols-3 gap-1 bg-secondary/70 p-1 sm:grid-cols-6">
          <TabsTrigger value="posts" className="px-2 py-2 text-xs">Posts</TabsTrigger>
          <TabsTrigger value="views" className="px-2 py-2 text-xs">Views</TabsTrigger>
          <TabsTrigger value="visits" className="px-2 py-2 text-xs">Visits</TabsTrigger>
          <TabsTrigger value="rooms" className="px-2 py-2 text-xs">Rooms</TabsTrigger>
          <TabsTrigger value="insights" className="px-2 py-2 text-xs">Insights</TabsTrigger>
          <TabsTrigger value="backup" className="px-2 py-2 text-xs">Backup</TabsTrigger>
        </TabsList>

        <TabsContent value="posts" className="space-y-3">
          <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find by post title or Cipher ID" aria-label="Search posts" />
          {postsLoading ? <Loading /> : matchedPosts.length === 0 ? <Empty text="No posts found." /> : matchedPosts.map((post) => <article key={post.id} className="glass flex flex-wrap items-center gap-3 rounded-xl p-4">
            <div className="min-w-0 flex-1">
              <Link to={`/post/${post.id}`} className="break-words text-sm font-medium text-foreground hover:text-primary">{post.title}</Link>
              <p className="mt-1 text-xs text-muted-foreground">{cipher(post.anonymous_id)} · {formatTime(post.created_at)}</p>
            </div>
            <Badge variant="outline" className="gap-1"><Eye className="h-3 w-3" />{post.view_count}</Badge>
            <Button variant="ghost" size="icon" aria-label={`Delete post ${post.title}`} title="Delete post" className="text-destructive hover:text-destructive" onClick={() => setDeleteTarget(post)}>
              <Trash2 className="h-4 w-4" />
            </Button>
          </article>)}
          <p className="text-center text-xs text-muted-foreground">Showing up to the 100 newest posts.</p>
        </TabsContent>

        <TabsContent value="views" className="space-y-3">
          <div className="glass rounded-xl p-4"><h2 className="text-sm font-semibold">Post view history</h2><p className="mt-1 text-xs text-muted-foreground">Each new visit to a post is logged with its anonymous Cipher ID and time.</p></div>
          {viewsLoading ? <Loading /> : events.length === 0 ? <Empty text="No post view events recorded yet." /> : events.map((event) => <article key={event.id} className="glass flex flex-wrap items-start justify-between gap-3 rounded-xl p-4">
            <div className="min-w-0 flex-1">
              <Link to={`/post/${event.postId}`} className="break-words text-sm font-medium hover:text-primary">{event.title}</Link>
              <p className="mt-1 font-mono text-xs text-primary">{cipher(event.visitor)}</p>
            </div>
            <time className="text-xs text-muted-foreground">{formatTime(event.at)}</time>
          </article>)}
          <p className="text-center text-xs text-muted-foreground">Showing up to 150 newest visits; earlier totals remain counted.</p>
        </TabsContent>

        <TabsContent value="visits" className="space-y-3">
          <div className="glass rounded-xl p-4"><h2 className="text-sm font-semibold">Website visit history</h2><p className="mt-1 text-xs text-muted-foreground">Only page paths, anonymous Cipher IDs, and visit times are stored.</p></div>
          {visitsLoading ? <Loading /> : siteVisits.length === 0 ? <Empty text="No site visits recorded yet." /> : siteVisits.map((visit) => <article key={visit.id} className="glass flex flex-wrap items-center justify-between gap-3 rounded-xl p-4">
            <div><p className="font-mono text-xs text-primary">{cipher(visit.anonymous_id)}</p><p className="mt-1 text-sm">{visit.path}</p></div>
            <time className="text-xs text-muted-foreground">{formatTime(visit.visited_at)}</time>
          </article>)}
          <p className="text-center text-xs text-muted-foreground">Showing up to the 100 most recent page visits.</p>
        </TabsContent>

        <TabsContent value="rooms" className="space-y-3">
          <div className="flex items-center gap-2 text-xs text-muted-foreground"><Video className="h-4 w-4 text-primary" />{rooms.length} rooms · {rooms.filter((room) => room.is_active).length} active</div>
          {roomsLoading ? <Loading /> : rooms.length === 0 ? <Empty text="No video rooms exist yet." /> : rooms.map((room) => <article key={room.id} className="glass rounded-xl p-4 space-y-3">
            <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="truncate text-sm font-semibold">{room.name}</h3><p className="mt-1 text-xs text-muted-foreground">{room.room_type} · {room.category} · {room.is_active ? 'Active' : 'Ended'}</p></div><Badge variant="outline">{room.is_locked ? 'Locked' : 'Open'}</Badge></div>
            {room.invite_code && <div className="flex items-center gap-2 rounded-lg bg-secondary/50 px-3 py-2 font-mono text-xs"><span>Cipher code</span><span className="text-primary">{showCodes[room.id] ? room.invite_code : '••••••••'}</span><Button variant="ghost" size="icon" className="ml-auto h-7 w-7" aria-label="Toggle code visibility" onClick={() => setShowCodes((state) => ({ ...state, [room.id]: !state[room.id] }))}>{showCodes[room.id] ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}</Button>{showCodes[room.id] && <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Copy cipher code" onClick={() => void copyCode(room.invite_code ?? '', room.id)}>{copied === room.id ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}</Button>}</div>}
            <div className="flex flex-wrap gap-2">{room.is_active && <Button variant="outline" size="sm" className="gap-1.5 text-xs" onClick={() => void endCall(room.id)}><PhoneOff className="h-3.5 w-3.5" />End call</Button>}{room.invite_code && <Button variant="outline" size="sm" className="gap-1.5 text-xs" onClick={() => void resetCode(room.id)}><RefreshCw className="h-3.5 w-3.5" />Reset code</Button>}<Button variant="outline" size="sm" className="gap-1.5 text-xs text-destructive" onClick={() => void deleteRoom(room.id)}><Trash2 className="h-3.5 w-3.5" />Delete room</Button></div>
          </article>)}
          <div className="glass rounded-xl p-4 space-y-2"><h2 className="text-sm font-semibold">Admin activity</h2>{roomActions.length === 0 ? <p className="text-xs text-muted-foreground">No admin actions recorded.</p> : roomActions.map((action) => <p key={action.id} className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground"><span>{action.action_type.replace(/_/g, ' ')}</span><time>{formatTime(action.created_at)}</time></p>)}</div>
        </TabsContent>

        <TabsContent value="insights" className="space-y-3">
          <div className="glass rounded-xl p-4"><h2 className="text-sm font-semibold">Audience insights</h2><p className="mt-1 text-xs text-muted-foreground">Usage patterns built only from page paths, anonymous Cipher IDs, and timestamps — never identities.</p></div>
          <section className="grid grid-cols-3 gap-3">
            <Metric icon={Globe} label="Total visits" value={insights?.visitors.total_visits ?? 0} />
            <Metric icon={BarChart3} label="Unique ciphers" value={insights?.visitors.unique_ciphers ?? 0} />
            <Metric icon={Sparkles} label="Returning ciphers" value={insights?.visitors.returning_ciphers ?? 0} />
          </section>
          <div className="glass rounded-xl p-4 space-y-2">
            <h2 className="text-sm font-semibold">Daily visits · last 14 days</h2>
            <BarChart values={(insights?.daily ?? []).map((day) => day.visits)} labels={(insights?.daily ?? []).map((day) => day.day.slice(5))} />
          </div>
          <div className="glass rounded-xl p-4 space-y-2">
            <h2 className="text-sm font-semibold">Peak hours · your local time</h2>
            <BarChart values={localHours} labels={localHours.map((_, hour) => (hour % 3 === 0 ? String(hour) : ''))} />
          </div>
          <div className="glass rounded-xl p-4 space-y-2">
            <h2 className="text-sm font-semibold">Most visited sections</h2>
            {(insights?.pages ?? []).length === 0 ? <p className="text-xs text-muted-foreground">No visits recorded yet.</p> : (insights?.pages ?? []).map((page) => (
              <div key={page.path} className="flex items-center justify-between gap-3 text-xs">
                <span className="truncate text-foreground">{page.path}</span>
                <Badge variant="outline" className="gap-1"><Eye className="h-3 w-3" />{page.visits}</Badge>
              </div>
            ))}
          </div>
          <div className="glass rounded-xl p-4 space-y-2">
            <h2 className="text-sm font-semibold">Most viewed posts</h2>
            {(insights?.top_posts ?? []).length === 0 ? <p className="text-xs text-muted-foreground">No posts yet.</p> : (insights?.top_posts ?? []).map((post) => (
              <div key={post.id} className="flex items-center justify-between gap-3 text-xs">
                <Link to={`/post/${post.id}`} className="min-w-0 truncate hover:text-primary">{post.title || 'Untitled'}</Link>
                <Badge variant="outline" className="gap-1"><Eye className="h-3 w-3" />{post.view_count}</Badge>
              </div>
            ))}
          </div>
          <div className="glass rounded-xl p-4 space-y-2">
            <h2 className="text-sm font-semibold">New posts per day · last 14 days</h2>
            <BarChart values={(insights?.posts_daily ?? []).map((day) => day.posts)} labels={(insights?.posts_daily ?? []).map((day) => day.day.slice(5))} />
          </div>
        </TabsContent>

        <TabsContent value="backup" className="space-y-4">
          <section className="glass rounded-xl p-5">
            <div className="flex items-start gap-3">
              <div className="rounded-lg border border-primary/20 bg-primary/10 p-2 text-primary"><Download className="h-4 w-4" /></div>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold">Admin data backup</h2>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Save posts, conversations, rooms, and anonymous activity to a dated JSON file.</p>
              </div>
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button onClick={() => void prepareBackup()} disabled={backupBusy} className="gap-2">
                {backupBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                {backupBusy ? 'Preparing…' : preparedBackup ? 'Download backup' : 'Prepare backup'}
              </Button>
              <Button variant="outline" onClick={() => backupInput.current?.click()} disabled={backupBusy} className="gap-2">
                <FileUp className="h-4 w-4" /> Upload backup
              </Button>
              <input
                ref={backupInput}
                type="file"
                accept=".json,application/json"
                className="hidden"
                aria-label="Choose a Cipher backup file"
                onChange={(event) => selectBackupFile(event.target.files?.[0])}
              />
            </div>
            {preparedBackup && <p className="mt-3 text-xs text-primary">Backup ready · {(preparedBackup.blob.size / 1024 / 1024).toFixed(2)} MB</p>}
          </section>

          <div className="glass rounded-xl p-4 text-xs leading-relaxed text-muted-foreground">
            <p><span className="font-medium text-foreground">Upload behavior:</span> adds records that are not already present; it never deletes or overwrites current records.</p>
            <p className="mt-2">Backups include anonymous IDs and visit history. Admin sign-in details and uploaded image files are not included. Keep downloaded backup files private.</p>
          </div>
        </TabsContent>
      </Tabs>
    </motion.div>

    <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
      <AlertDialogContent className="glass-strong">
        <AlertDialogHeader><AlertDialogTitle>Delete this post?</AlertDialogTitle><AlertDialogDescription>This permanently removes the post and its comments, reactions, and view history.</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={(event) => { event.preventDefault(); void deletePost(); }} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Delete post</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    <AlertDialog open={restoreOpen} onOpenChange={(open) => {
      if (!open && !backupBusy) {
        setRestoreOpen(false);
        setRestoreFile(null);
        if (backupInput.current) backupInput.current.value = '';
      }
    }}>
      <AlertDialogContent className="glass-strong">
        <AlertDialogHeader>
          <AlertDialogTitle>Upload this backup?</AlertDialogTitle>
          <AlertDialogDescription>
            {restoreFile?.name} will be checked and missing records added. Existing records will not be changed or removed.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={backupBusy}>Cancel</AlertDialogCancel>
          <AlertDialogAction disabled={backupBusy} onClick={(event) => { event.preventDefault(); void restoreBackup(); }}>
            {backupBusy ? 'Restoring…' : 'Add backup data'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </Layout>;
}

function Metric({ icon: Icon, label, value }: { icon: typeof Eye; label: string; value: number }) {
  return <div className="glass rounded-xl p-4"><Icon className="mb-2 h-4 w-4 text-primary" /><p className="text-xl font-semibold">{value.toLocaleString()}</p><p className="text-xs text-muted-foreground">{label}</p></div>;
}

function BarChart({ values, labels }: { values: number[]; labels?: string[] }) {
  const max = Math.max(1, ...values);
  return (
    <div>
      <div className="flex h-24 items-end gap-1">
        {values.map((value, index) => (
          <div key={index} className="flex-1 rounded-t-sm bg-primary/25 transition-colors hover:bg-primary/60" style={{ height: `${Math.max(4, (value / max) * 100)}%` }} title={`${value}`} />
        ))}
      </div>
      {labels && labels.length > 0 && (
        <div className="mt-1 flex gap-1 text-[9px] text-muted-foreground">
          {labels.map((label, index) => <span key={index} className="min-w-0 flex-1 truncate text-center">{label}</span>)}
        </div>
      )}
    </div>
  );
}

function Loading() { return <div className="flex justify-center py-12"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>; }
function Empty({ text }: { text: string }) { return <div className="glass rounded-xl p-10 text-center text-sm text-muted-foreground">{text}</div>; }