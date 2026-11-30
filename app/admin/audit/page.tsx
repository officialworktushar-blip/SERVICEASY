import Link from 'next/link';
import { PageHeader } from '@/components/shared/state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { requireAdmin } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { adminAuditQuerySchema } from '@/lib/validation';
import { formatDateTime, titleCase } from '@/lib/utils';

export const metadata = { title: 'Audit Log' };
export const dynamic = 'force-dynamic';

type SearchParams = Record<string, string | string[] | undefined>;

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function AdminAuditPage({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin();
  const parsed = adminAuditQuerySchema.safeParse({
    action: firstValue(searchParams.action) || undefined,
    entityType: firstValue(searchParams.entityType) || undefined,
    from: firstValue(searchParams.from) || undefined,
    to: firstValue(searchParams.to) || undefined,
    q: firstValue(searchParams.q) || undefined
  });
  const filters = parsed.success ? parsed.data : adminAuditQuerySchema.parse({});

  const supabase = createClient();
  const { data } = await supabase
    .from('audit_logs')
    .select('id, admin_id, action, entity_type, entity_id, changes, created_at')
    .order('created_at', { ascending: false })
    .limit(500);

  const allLogs = data ?? [];
  const needle = filters.q?.toLowerCase();
  const logs = allLogs.filter((log) => {
    if (filters.action && log.action !== filters.action) return false;
    if (filters.entityType && log.entity_type !== filters.entityType) return false;
    if (filters.from && log.created_at.slice(0, 10) < filters.from) return false;
    if (filters.to && log.created_at.slice(0, 10) > filters.to) return false;
    if (!needle) return true;
    return [log.action, log.entity_type, log.entity_id || '', JSON.stringify(log.changes)]
      .join(' ')
      .toLowerCase()
      .includes(needle);
  });

  const adminIds = [...new Set(allLogs.map((log) => log.admin_id).filter((id): id is string => Boolean(id)))];
  const { data: profiles } = adminIds.length
    ? await supabase.from('profiles').select('id, full_name, phone').in('id', adminIds)
    : { data: [] };
  const profileMap = new Map((profiles ?? []).map((row) => [row.id, row]));
  const actions = [...new Set(allLogs.map((log) => log.action))].sort();
  const entityTypes = [...new Set(allLogs.map((log) => log.entity_type))].sort();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit Log"
        description="Every admin action, filtered by actor, action, entity and date."
      />

      <Card>
        <CardHeader>
          <CardTitle>Filters</CardTitle>
          <CardDescription>Showing {logs.length} of the latest {allLogs.length} recorded actions.</CardDescription>
        </CardHeader>
        <CardContent>
          <form method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Input name="q" defaultValue={filters.q || ''} placeholder="Search details" aria-label="Search details" />
            <select
              name="action"
              className="h-10 rounded-md border border-navy-200 bg-white px-3 text-sm"
              defaultValue={filters.action || ''}
              aria-label="Action"
            >
              <option value="">All actions</option>
              {actions.map((action) => (
                <option key={action} value={action}>{titleCase(action)}</option>
              ))}
            </select>
            <select
              name="entityType"
              className="h-10 rounded-md border border-navy-200 bg-white px-3 text-sm"
              defaultValue={filters.entityType || ''}
              aria-label="Entity type"
            >
              <option value="">All entities</option>
              {entityTypes.map((entity) => (
                <option key={entity} value={entity}>{titleCase(entity)}</option>
              ))}
            </select>
            <Input type="date" name="from" defaultValue={filters.from || ''} aria-label="From date" />
            <div className="flex gap-2">
              <Input type="date" name="to" defaultValue={filters.to || ''} aria-label="To date" />
              <Button type="submit">Apply</Button>
              <Button type="button" variant="ghost" asChild>
                <Link href="/admin/audit">Clear</Link>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Actions</CardTitle>
          <CardDescription>Most recent activity first.</CardDescription>
        </CardHeader>
        <CardContent>
          {logs.length === 0 ? (
            <p className="text-sm text-navy-400">No audit entries match these filters.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Admin</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Entity</TableHead>
                  <TableHead>Changes</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.map((log) => {
                  const profile = log.admin_id ? profileMap.get(log.admin_id) : null;
                  return (
                    <TableRow key={log.id}>
                      <TableCell className="whitespace-nowrap text-xs text-navy-400">
                        {formatDateTime(log.created_at)}
                      </TableCell>
                      <TableCell>
                        <p className="font-semibold">{profile?.full_name || 'Unknown admin'}</p>
                        <p className="text-xs text-navy-400">{profile?.phone || log.admin_id || 'System'}</p>
                      </TableCell>
                      <TableCell><Badge variant="secondary">{titleCase(log.action)}</Badge></TableCell>
                      <TableCell>
                        <p className="font-medium">{titleCase(log.entity_type)}</p>
                        <p className="font-mono text-xs text-navy-400">{log.entity_id?.slice(0, 8) || '—'}</p>
                      </TableCell>
                      <TableCell className="max-w-md">
                        <code className="block max-h-24 overflow-auto whitespace-pre-wrap break-all text-xs text-navy-500">
                          {JSON.stringify(log.changes)}
                        </code>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
