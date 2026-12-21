import { useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  LineChart,
  Line,
} from 'recharts';
import { useWorkspace } from '../lib/workspaceStore';
import { computeAnalytics, formatDuration } from '../lib/domain';

const PIE_COLORS = ['#3978FF', '#36D9FF', '#8257FF'];

export function AnalyticsView() {
  const { calls } = useWorkspace();
  const stats = useMemo(() => computeAnalytics(calls), [calls]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold">Analytics</h1>
        <p className="text-sm text-muted-token mt-1">
          Real call volume, language distribution, agent usage, and handoff metrics
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card rounded-2xl p-5">
          <p className="text-xs text-muted-token">Incoming / Test Calls</p>
          <p className="font-mono-num text-2xl font-semibold mt-1">{stats.totalCalls}</p>
        </div>
        <div className="surface-card rounded-2xl p-5">
          <p className="text-xs text-muted-token">Answered</p>
          <p className="font-mono-num text-2xl font-semibold text-[#22C55E] mt-1">
            {stats.answeredCalls}
          </p>
        </div>
        <div className="surface-card rounded-2xl p-5">
          <p className="text-xs text-muted-token">Avg Duration</p>
          <p className="font-mono-num text-2xl font-semibold mt-1">
            {formatDuration(stats.averageDurationSeconds)}
          </p>
        </div>
        <div className="surface-card rounded-2xl p-5">
          <p className="text-xs text-muted-token">Human Handoffs</p>
          <p className="font-mono-num text-2xl font-semibold text-[#F59E0B] mt-1">
            {stats.handoffCount}
          </p>
        </div>
      </div>

      {stats.totalCalls === 0 ? (
        <div className="surface-card rounded-2xl p-14 text-center">
          <p className="text-sm font-semibold mb-1">No analytics data yet</p>
          <p className="text-xs text-muted-token max-w-md mx-auto">
            Analytics charts populate automatically from real saved call records—no fabricated percentages or placeholder volumes are displayed.
          </p>
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 surface-card rounded-2xl p-6">
            <h2 className="font-display text-base font-semibold mb-4">Calls Over Time</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={stats.byDay}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(146,156,179,0.14)" />
                  <XAxis dataKey="date" tick={{ fill: '#929CB3', fontSize: 11 }} axisLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: '#929CB3', fontSize: 11 }} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#101A33',
                      border: '1px solid rgba(146,156,179,0.2)',
                      borderRadius: '10px',
                      color: '#F6F8FF',
                      fontSize: '12px',
                    }}
                  />
                  <Line type="monotone" dataKey="calls" name="Total" stroke="#3978FF" strokeWidth={2.5} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="answered" name="Answered" stroke="#22C55E" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-5 surface-card rounded-2xl p-6">
            <h2 className="font-display text-base font-semibold mb-4">By Language</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={stats.byLanguage.filter((l) => l.count > 0)}
                    dataKey="count"
                    nameKey="language"
                    innerRadius={52}
                    outerRadius={84}
                    paddingAngle={4}
                  >
                    {stats.byLanguage
                      .filter((l) => l.count > 0)
                      .map((entry, idx) => (
                        <Cell key={entry.code} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#101A33',
                      border: '1px solid rgba(146,156,179,0.2)',
                      borderRadius: '10px',
                      color: '#F6F8FF',
                      fontSize: '12px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-12 surface-card rounded-2xl p-6">
            <h2 className="font-display text-base font-semibold mb-4">Calls by AI Agent</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.byAgent}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(146,156,179,0.14)" />
                  <XAxis dataKey="agentName" tick={{ fill: '#929CB3', fontSize: 11 }} axisLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: '#929CB3', fontSize: 11 }} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#101A33',
                      border: '1px solid rgba(146,156,179,0.2)',
                      borderRadius: '10px',
                      color: '#F6F8FF',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" name="Calls" fill="#8257FF" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
