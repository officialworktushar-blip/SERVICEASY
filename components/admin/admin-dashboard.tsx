'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { z } from 'zod';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  BadgeCheck,
  Ban,
  BellRing,
  CheckCircle2,
  Clock3,
  CreditCard,
  Radio,
  Users,
  Volume2,
  VolumeX
} from 'lucide-react';
import { PageHeader, StatusBadge } from '@/components/shared/state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { createClient } from '@/lib/supabase/client';
import { cn, formatCurrency, formatDateTime, relativeTime, titleCase } from '@/lib/utils';

export type AdminDashboardData = {
  categories: { id: string; name: string }[];
  today: {
    bookings: number;
    revenue: number;
    refunded: number;
    bookingFees: number;
    activeTrips: number;
    completed: number;
    cancelled: number;
    noAmbulance: number;
    pendingVendors: number;
    approvedVendors: number;
    pendingAmbulances: number;
    verifiedAmbulances: number;
    onlineAmbulances: number;
  };
  bookingsByDay: { date: string; bookings: number }[];
  bookingsByCategory: { name: string; bookings: number }[];
  hourlyDemand: { hour: string; bookings: number }[];
  recentBookings: {
    id: string;
    trackingToken: string;
    customerName: string;
    categoryName: string;
    status: string;
    estimate: number;
    createdAt: string;
  }[];
  alerts: {
    id: string;
    kind: 'long_search' | 'new_booking' | 'pending_vendor' | 'pending_ambulance';
    title: string;
    detail: string;
    href: string;
    createdAt: string;
  }[];
  generatedAt: number;
};

const bookingInsertSchema = z.object({
  id: z.string().uuid(),
  tracking_token: z.string().min(8),
  customer_name: z.string().trim().min(1),
  category_id: z.string().uuid(),
  status: z.string().min(1),
  estimated_fare: z.number().nonnegative(),
  created_at: z.string()
});

const chartColors = ['#d7263d', '#f59e0b', '#2563eb', '#10b981', '#7c3aed', '#0891b2'];

function dayKey(value: Date) {
  return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, '0')}-${String(value.getUTCDate()).padStart(2, '0')}`;
}

function isAudioContextClass(value: unknown): value is typeof AudioContext {
  return typeof value === 'function';
}

function getWebkitAudioContext(value: object): typeof AudioContext | null {
  if (!('webkitAudioContext' in value)) return null;
  const candidate: unknown = value.webkitAudioContext;
  return isAudioContextClass(candidate) ? candidate : null;
}

function createAudioContext() {
  const AudioContextClass = window.AudioContext ?? getWebkitAudioContext(window);
  if (!AudioContextClass) return null;

  try {
    return new AudioContextClass();
  } catch {
    return null;
  }
}

function playChime(context: AudioContext | null) {
  if (!context) return false;

  try {
    if (context.state === 'suspended') void context.resume();
    const start = context.currentTime;
    const notes = [784, 988];
    notes.forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start + index * 0.18);
      gain.gain.exponentialRampToValueAtTime(0.18, start + index * 0.18 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + index * 0.18 + 0.16);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(start + index * 0.18);
      oscillator.stop(start + index * 0.18 + 0.18);
    });
    return true;
  } catch {
    return false;
  }
}

export function AdminDashboard({ data, serverNow }: { data: AdminDashboardData; serverNow: number }) {
  const [now, setNow] = useState(serverNow);
  const [recent, setRecent] = useState(data.recentBookings);
  const [today, setToday] = useState(data.today);
  const [daily, setDaily] = useState(data.bookingsByDay);
  const [categories, setCategories] = useState(data.bookingsByCategory);
  const [hourly, setHourly] = useState(data.hourlyDemand);
  const [alerts, setAlerts] = useState(data.alerts);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [soundWarning, setSoundWarning] = useState<string | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const soundEnabledRef = useRef(soundEnabled);
  const categoryNames = useMemo(
    () => new Map(data.categories.map((row) => [row.id, row.name])),
    [data.categories]
  );
  const categoryNamesRef = useRef(categoryNames);
  categoryNamesRef.current = categoryNames;

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 5000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(
    () => () => {
      const context = audioContextRef.current;
      if (context && context.state !== 'closed') void context.close().catch(() => undefined);
    },
    []
  );

  function enableSound() {
    const context = audioContextRef.current ?? createAudioContext();
    if (!context) {
      setSoundWarning('This browser does not support booking alert sounds.');
      return false;
    }
    audioContextRef.current = context;
    void context.resume().catch(() => undefined);
    return true;
  }

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel('admin-dashboard-bookings')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'bookings' },
        (payload) => {
          const parsed = bookingInsertSchema.safeParse(payload.new);
          if (!parsed.success) return;

          const booking = parsed.data;
          const created = new Date(booking.created_at);
          const key = dayKey(created);
          const categoryName = categoryNamesRef.current.get(booking.category_id) || 'Ambulance';

          setRecent((current) => [
            {
              id: booking.id,
              trackingToken: booking.tracking_token,
              customerName: booking.customer_name,
              categoryName,
              status: booking.status,
              estimate: booking.estimated_fare,
              createdAt: booking.created_at
            },
            ...current.filter((row) => row.id !== booking.id)
          ].slice(0, 8));

          setToday((current) => ({
            ...current,
            bookings: current.bookings + 1,
            activeTrips: ['accepted', 'on_the_way', 'arrived', 'picked_up'].includes(booking.status)
              ? current.activeTrips + 1
              : current.activeTrips
          }));

          setDaily((current) =>
            current.map((row) => (row.date === key ? { ...row, bookings: row.bookings + 1 } : row))
          );
          setCategories((current) => {
            const existing = current.find((row) => row.name === categoryName);
            if (!existing) return [...current, { name: categoryName, bookings: 1 }];
            return current.map((row) =>
              row.name === categoryName ? { ...row, bookings: row.bookings + 1 } : row
            );
          });
          setHourly((current) =>
            current.map((row) =>
              row.hour === `${String(created.getUTCHours()).padStart(2, '0')}:00`
                ? { ...row, bookings: row.bookings + 1 }
                : row
            )
          );
          const nextAlert: AdminDashboardData['alerts'][number] = {
            id: `new-${booking.id}`,
            kind: 'new_booking',
            title: 'New booking received',
            detail: `${booking.customer_name} · ${categoryName}`,
            href: `/admin/bookings/${booking.id}`,
            createdAt: booking.created_at
          };
          setAlerts((current) => [nextAlert, ...current.filter((row) => row.id !== nextAlert.id)].slice(0, 20));

          if (soundEnabledRef.current && !playChime(audioContextRef.current)) {
            setSoundWarning('Browser audio is blocked. Tap Sound off, then Sound on to allow booking alerts.');
          }
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, []);

  const kpis = [
    { label: "Today's bookings", value: String(today.bookings), icon: Activity, tone: 'text-emergency' },
    { label: 'Revenue today', value: formatCurrency(today.revenue), icon: CreditCard, tone: 'text-emerald-600' },
    { label: 'Fees collected', value: formatCurrency(today.bookingFees), icon: CheckCircle2, tone: 'text-blue-600' },
    { label: 'Active trips', value: String(today.activeTrips), icon: Radio, tone: 'text-emergency' },
    { label: 'Cancelled today', value: String(today.cancelled), icon: Ban, tone: 'text-navy' },
    { label: 'No ambulance found', value: String(today.noAmbulance), icon: AlertTriangle, tone: 'text-emergency' },
    { label: 'Vendors pending', value: String(today.pendingVendors), icon: Users, tone: 'text-amber-600' },
    { label: 'Vendors approved', value: String(today.approvedVendors), icon: CheckCircle2, tone: 'text-emerald-600' },
    { label: 'Ambulances pending', value: String(today.pendingAmbulances), icon: Clock3, tone: 'text-amber-600' },
    { label: 'Ambulances verified', value: String(today.verifiedAmbulances), icon: BadgeCheck, tone: 'text-blue-600' },
    { label: 'Ambulances online', value: String(today.onlineAmbulances), icon: Radio, tone: 'text-emerald-600' },
    { label: 'Refunds today', value: formatCurrency(today.refunded), icon: CreditCard, tone: 'text-navy' }
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description="Live overview of bookings, dispatches, revenue and operational alerts."
        action={
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-pressed={soundEnabled}
            onClick={() => {
              const next = !soundEnabled;
              if (next && !enableSound()) return;
              soundEnabledRef.current = next;
              setSoundEnabled(next);
              setSoundWarning(null);
            }}
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            {soundEnabled ? 'Sound on' : 'Sound off'}
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label}>
              <CardContent className="flex items-center justify-between gap-4 p-5">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-navy-400">{item.label}</p>
                  <p className="mt-2 text-2xl font-bold">{item.value}</p>
                </div>
                <Icon className={cn('h-7 w-7', item.tone)} />
              </CardContent>
            </Card>
          );
        })}
      </div>

      {soundWarning && (
        <Card className="border-amber-200 bg-amber-50">
          <CardContent className="p-4 text-sm text-amber-900">{soundWarning}</CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Operational alerts</CardTitle>
          <CardDescription>Pending approvals, long searches and newly received bookings.</CardDescription>
        </CardHeader>
        <CardContent>
          {alerts.length === 0 ? (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-100 bg-emerald-50 p-4 text-sm text-emerald-800">
              <CheckCircle2 className="h-5 w-5" />
              No active alerts. Dispatch is looking healthy.
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {alerts.slice(0, 9).map((alert) => (
                <Link
                  key={alert.id}
                  href={alert.href}
                  className="flex gap-3 rounded-lg border border-navy-100 p-4 transition hover:bg-surface"
                >
                  {alert.kind === 'new_booking' ? (
                    <BellRing className="h-5 w-5 shrink-0 text-emergency" />
                  ) : alert.kind === 'long_search' ? (
                    <Clock3 className="h-5 w-5 shrink-0 text-blue-600" />
                  ) : (
                    <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{alert.title}</p>
                    <p className="mt-1 truncate text-xs text-navy-400">{alert.detail}</p>
                    <p className="mt-1 text-xs text-navy-400">{relativeTime(alert.createdAt, now)}</p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Bookings trend</CardTitle>
            <CardDescription>Bookings created over the last 30 days.</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={daily} margin={{ left: -20, right: 8, top: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e8ecf1" />
                <XAxis dataKey="date" tickFormatter={(value: string) => value.slice(5)} tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area type="monotone" dataKey="bookings" stroke="#d7263d" fill="#fde8eb" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Demand by hour</CardTitle>
            <CardDescription>When customers requested an ambulance over 30 days.</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hourly} margin={{ left: -20, right: 8, top: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e8ecf1" />
                <XAxis dataKey="hour" tick={{ fontSize: 10 }} interval={3} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="bookings" fill="#2563eb" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Recent bookings</CardTitle>
            <CardDescription>Updates automatically as new requests arrive.</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Customer</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Estimate</TableHead>
                  <TableHead>Created</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recent.map((booking) => (
                  <TableRow key={booking.id}>
                    <TableCell>
                      <Link className="font-semibold hover:underline" href={`/admin/bookings/${booking.id}`}>
                        {booking.customerName}
                      </Link>
                      <p className="font-mono text-xs text-navy-400">{booking.trackingToken.slice(0, 8)}</p>
                    </TableCell>
                    <TableCell>{booking.categoryName}</TableCell>
                    <TableCell><StatusBadge status={booking.status} /></TableCell>
                    <TableCell>{formatCurrency(booking.estimate)}</TableCell>
                    <TableCell className="text-xs text-navy-400">{relativeTime(booking.createdAt, now)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Bookings by category</CardTitle>
            <CardDescription>Share of requests in the last 30 days.</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {categories.length === 0 ? (
              <p className="text-sm text-navy-400">No bookings in this period.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categories}
                    dataKey="bookings"
                    nameKey="name"
                    cx="50%"
                    cy="45%"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={2}
                  >
                    {categories.map((row, index) => (
                      <Cell key={row.name} fill={chartColors[index % chartColors.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Today at a glance</CardTitle>
          <CardDescription>Last refreshed {formatDateTime(new Date(now).toISOString())}.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Badge variant="success">{today.completed} completed</Badge>
          <Badge variant="secondary">{today.cancelled} cancelled</Badge>
          <Badge variant="emergency">{titleCase('no_ambulance_found')}: {today.noAmbulance}</Badge>
          <Badge variant="warning">{today.pendingVendors} vendors pending approval</Badge>
          <Badge variant="warning">{today.pendingAmbulances} ambulances pending verification</Badge>
          <Badge variant="success">{today.onlineAmbulances} ambulances online</Badge>
        </CardContent>
      </Card>
    </div>
  );
}
