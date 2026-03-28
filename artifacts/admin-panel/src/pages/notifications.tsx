import { useState } from "react";
import { useAdminSendNotification, useAdminListNotifications, getAdminListNotificationsQueryKey, customFetch } from "@workspace/api-client-react";
import type { SendNotificationRequestSegment, NotificationResult } from "@workspace/api-client-react";
import { getAuthRequestOptions } from "@/lib/utils";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import { Bell, Send, Users, ShoppingBag, AlertCircle, RefreshCcw, Clock, Flame, Smartphone } from "lucide-react";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

type Notif = { id: number; title: string; body: string; segment: string; sentCount: number; failedCount: number; fcmSent: number; fcmFailed: number; expoSent: number; expoFailed: number; channel: string; createdAt: string };

const SEGMENTS: { value: SendNotificationRequestSegment; label: string; icon: React.ComponentType<{ className?: string }>; desc: string }[] = [
  { value: 'all', label: 'All Users', icon: Users, desc: 'Send to all registered users' },
  { value: 'cart_abandoners', label: 'Cart Abandoners', icon: ShoppingBag, desc: 'Users with items in cart but no order' },
  { value: 'new_users', label: 'New Users', icon: AlertCircle, desc: 'Users who registered recently' },
  { value: 'repeat_buyers', label: 'Repeat Buyers', icon: RefreshCcw, desc: 'Users who placed multiple orders' },
];

const TEMPLATES = [
  { title: '🔥 Flash Sale!', body: 'Hurry! Up to 50% off on all accessories. Limited time only!' },
  { title: '📦 New Arrivals', body: 'Check out our latest phones and accessories. Fresh stock added!' },
  { title: '💰 Exclusive Deal', body: 'Use code SAVE20 to get 20% off your next order!' },
  { title: '🛒 Abandoned Cart', body: 'You left items in your cart! Complete your purchase before they sell out.' },
];

interface PushStatus {
  fcmEnabled: boolean;
  fcmTokenCount: number;
  expoTokenCount: number;
}

export default function Notifications() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const reqOpts = getAuthRequestOptions();

  const { data, isLoading } = useAdminListNotifications({ request: reqOpts });
  const sendNotif = useAdminSendNotification({ request: reqOpts, mutation: { onSuccess: () => qc.invalidateQueries({ queryKey: getAdminListNotificationsQueryKey() }) } });

  const { data: pushStatus } = useQuery<PushStatus>({
    queryKey: ['push-status'],
    queryFn: () => customFetch<PushStatus>('/api/admin/notifications/status', reqOpts),
    staleTime: 60000,
  });

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [segment, setSegment] = useState<SendNotificationRequestSegment>('all');
  const [scheduled, setScheduled] = useState('');
  const [result, setResult] = useState<NotificationResult | null>(null);

  const handleSend = () => {
    if (!title || !body) return;
    sendNotif.mutate({ data: { title, body, segment, scheduledAt: scheduled || undefined } }, {
      onSuccess: (res) => {
        setResult(res);
        setTitle('');
        setBody('');
        setScheduled('');
        toast({ title: `Notification sent to ${res.sent} users` });
      },
    });
  };

  const applyTemplate = (t: typeof TEMPLATES[0]) => {
    setTitle(t.title);
    setBody(t.body);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Push Notifications</h1>
        <p className="text-muted-foreground text-sm mt-1">Send targeted push notifications to your customers</p>
      </div>

      {/* FCM + Expo Status */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className={`bg-card border rounded-2xl p-4 flex items-center gap-3 ${pushStatus?.fcmEnabled ? 'border-orange-500/30' : 'border-border'}`}>
          <Flame className={`w-5 h-5 shrink-0 ${pushStatus?.fcmEnabled ? 'text-orange-400' : 'text-muted-foreground'}`} />
          <div>
            <p className="text-xs text-muted-foreground">Firebase FCM</p>
            <p className="text-sm font-medium text-white">{pushStatus?.fcmEnabled ? 'Connected' : 'Not Configured'}</p>
          </div>
          <span className={`ml-auto text-xs px-2 py-0.5 rounded-full border ${pushStatus?.fcmEnabled ? 'bg-green-500/10 text-green-400 border-green-500/20' : 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20'}`}>
            {pushStatus?.fcmEnabled ? 'Active' : 'Add Key'}
          </span>
        </div>
        <div className="bg-card border border-border rounded-2xl p-4 flex items-center gap-3">
          <Flame className="w-5 h-5 shrink-0 text-primary" />
          <div>
            <p className="text-xs text-muted-foreground">FCM Tokens</p>
            <p className="text-sm font-medium text-white">{pushStatus?.fcmTokenCount ?? '—'} devices</p>
          </div>
        </div>
        <div className="bg-card border border-border rounded-2xl p-4 flex items-center gap-3">
          <Smartphone className="w-5 h-5 shrink-0 text-primary" />
          <div>
            <p className="text-xs text-muted-foreground">Expo Tokens</p>
            <p className="text-sm font-medium text-white">{pushStatus?.expoTokenCount ?? '—'} devices</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-4">
          <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
            <h3 className="text-white font-semibold flex items-center gap-2">
              <Bell className="w-4 h-4 text-primary" /> Compose Notification
            </h3>

            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Quick Templates</label>
              <div className="grid grid-cols-2 gap-2">
                {TEMPLATES.map(t => (
                  <button key={t.title} onClick={() => applyTemplate(t)} className="text-left p-2.5 bg-background border border-border rounded-xl hover:border-primary/50 transition-colors">
                    <p className="text-white text-xs font-medium truncate">{t.title}</p>
                    <p className="text-muted-foreground text-xs truncate mt-0.5">{t.body.slice(0, 40)}...</p>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Title</label>
              <input
                type="text"
                placeholder="Notification title..."
                value={title}
                onChange={e => setTitle(e.target.value)}
                maxLength={100}
                className="w-full bg-background border border-border rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Message</label>
              <textarea
                placeholder="Write your notification message..."
                value={body}
                onChange={e => setBody(e.target.value)}
                rows={3}
                maxLength={300}
                className="w-full bg-background border border-border rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-primary resize-none"
              />
              <p className="text-muted-foreground text-xs text-right mt-1">{body.length}/300</p>
            </div>

            <div>
              <label className="text-xs text-muted-foreground mb-2 block">Target Segment</label>
              <div className="space-y-2">
                {SEGMENTS.map(s => (
                  <label key={s.value} className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${segment === s.value ? 'border-primary bg-primary/5' : 'border-border hover:border-border/80'}`}>
                    <input type="radio" value={s.value} checked={segment === s.value} onChange={() => setSegment(s.value)} className="hidden" />
                    <s.icon className={`w-4 h-4 ${segment === s.value ? 'text-primary' : 'text-muted-foreground'}`} />
                    <div>
                      <p className="text-white text-sm font-medium">{s.label}</p>
                      <p className="text-muted-foreground text-xs">{s.desc}</p>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs text-muted-foreground mb-1 block flex items-center gap-1">
                <Clock className="w-3 h-3" /> Schedule (optional)
              </label>
              <input
                type="datetime-local"
                value={scheduled}
                onChange={e => setScheduled(e.target.value)}
                className="w-full bg-background border border-border rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-primary"
              />
            </div>

            {result && (
              <div className="bg-green-500/10 border border-green-500/20 rounded-xl p-3">
                <p className="text-green-400 text-sm">✓ {result.message}</p>
              </div>
            )}

            <button
              onClick={handleSend}
              disabled={!title || !body || sendNotif.isPending}
              className="w-full bg-primary hover:bg-primary/90 text-primary-foreground py-2.5 rounded-xl text-sm font-medium flex items-center justify-center gap-2 disabled:opacity-50 shadow-lg shadow-primary/20 transition-all"
            >
              <Send className="w-4 h-4" />
              {sendNotif.isPending ? 'Sending...' : scheduled ? 'Schedule Notification' : 'Send Now'}
            </button>
          </div>
        </div>

        <div className="bg-card border border-border rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-border">
            <h3 className="text-white font-semibold">History</h3>
          </div>
          {isLoading ? <LoadingState /> : !(data as Notif[] | undefined)?.length ? (
            <EmptyState title="No notifications sent yet" description="Your notification history will appear here." />
          ) : (
            <div className="divide-y divide-border max-h-[600px] overflow-y-auto">
              {(data as Notif[]).map(n => (
                <div key={n.id} className="px-5 py-4">
                  <div className="flex justify-between items-start">
                    <div>
                      <p className="text-white text-sm font-medium">{n.title}</p>
                      <p className="text-muted-foreground text-xs mt-0.5 line-clamp-2">{n.body}</p>
                    </div>
                    <span className="text-xs bg-primary/10 text-primary border border-primary/20 px-2 py-0.5 rounded-full shrink-0 ml-3">{n.segment}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2">
                    <span className="text-xs text-green-400">✓ {n.sentCount} sent</span>
                    {n.failedCount > 0 && <span className="text-xs text-red-400">✗ {n.failedCount} failed</span>}
                    {(n.fcmSent > 0 || n.fcmFailed > 0) && (
                      <span className="text-xs text-orange-400 flex items-center gap-1">
                        <Flame className="w-3 h-3" />
                        FCM {n.fcmSent}/{n.fcmSent + n.fcmFailed}
                        {n.channel === 'topic' && ' (topic)'}
                      </span>
                    )}
                    {(n.expoSent > 0 || n.expoFailed > 0) && (
                      <span className="text-xs text-blue-400 flex items-center gap-1">
                        <Smartphone className="w-3 h-3" />
                        Expo {n.expoSent}/{n.expoSent + n.expoFailed}
                      </span>
                    )}
                    <span className="text-xs text-muted-foreground">{new Date(n.createdAt).toLocaleString()}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
