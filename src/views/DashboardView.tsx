import { useMemo } from 'react';
import {
  PhoneIncoming,
  PhoneCall,
  AlertCircle,
  Clock,
  Bot,
  ArrowRight,
  Mic,
  FileText,
  Settings,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { useWorkspace } from '../lib/workspaceStore';
import {
  computeAnalytics,
  formatDateTime,
  formatDuration,
  LANGUAGE_SHORT,
} from '../lib/domain';
import { VoiceVisualizer } from '../components/VoiceVisualizer';

export type NavRoute =
  | 'dashboard'
  | 'agents'
  | 'live'
  | 'numbers'
  | 'knowledge'
  | 'calls'
  | 'analytics'
  | 'settings';

interface DashboardViewProps {
  onNavigate: (route: NavRoute) => void;
  onTestAgent: (agentId: string) => void;
  onTestRingFlow?: () => void;
}

export function DashboardView({ onNavigate, onTestAgent, onTestRingFlow }: DashboardViewProps) {
  const { business, agents, phoneNumbers, knowledgeBases, calls, integrations } =
    useWorkspace();

  const stats = useMemo(() => computeAnalytics(calls), [calls]);
  const activeAgents = agents.filter((a) => a.status === 'active');
  const connectedNumbers = phoneNumbers.filter((p) => p.status === 'connected');
  const exotelIntegration = integrations.find((i) => i.id === 'exotel');
  const geminiIntegration = integrations.find((i) => i.id === 'gemini');
  const recentCalls = calls.slice(0, 6);

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-muted-token mb-1">
            {business.answerMode === 'ai_immediate'
              ? 'AI answers immediately · English · Kannada · Hindi'
              : `Rings you ${business.ringTimeoutSeconds ?? 15}s first, then AI continues · EN · KN · HI`}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            {business.name}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {onTestRingFlow && (
            <button
              type="button"
              onClick={onTestRingFlow}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#3978FF] hover:bg-[#2d66e6] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <PhoneIncoming className="w-4 h-4" />
              Try Ring-First Call
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('live')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl surface-card hover:bg-[var(--bg-elevated)] text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Mic className="w-4 h-4" />
            Test Voice Agent
          </button>
          <button
            type="button"
            onClick={() => onNavigate('agents')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl surface-card hover:bg-[var(--bg-elevated)] text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Bot className="w-4 h-4" />
            Agent Studio
          </button>
        </div>
      </div>

      {/* Honest Configuration Banner when Exotel is not configured */}
      {exotelIntegration && !exotelIntegration.configured && (
        <div className="surface-card rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-[#F59E0B] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-semibold">
                Exotel credentials required for live phone calls
              </h2>
              <p className="text-xs text-muted-token mt-1 max-w-2xl">
                Metrics reflect real recorded sessions only. Browser Gemini Live voice testing is{' '}
                {geminiIntegration?.configured ? 'ready now' : 'awaiting GEMINI_API_KEY'}.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" />
            Setup Guide
          </button>
        </div>
      )}

      {/* Primary KPI Grid — 100% real computed data */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-muted-token mb-3">
            <span className="text-xs font-medium">Total Calls</span>
            <PhoneIncoming className="w-4 h-4 text-[#3978FF]" />
          </div>
          <p className="font-mono-num text-2xl sm:text-3xl font-semibold">
            {stats.totalCalls}
          </p>
          <p className="text-xs text-muted-token mt-1.5">
            {stats.answeredCalls} answered · {stats.failedCalls} failed
          </p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-muted-token mb-3">
            <span className="text-xs font-medium">Call Minutes</span>
            <Clock className="w-4 h-4 text-[#36D9FF]" />
          </div>
          <p className="font-mono-num text-2xl sm:text-3xl font-semibold">
            {stats.totalMinutes}
          </p>
          <p className="text-xs text-muted-token mt-1.5">
            Recorded across all sessions
          </p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-muted-token mb-3">
            <span className="text-xs font-medium">Avg Duration</span>
            <PhoneCall className="w-4 h-4 text-[#22C55E]" />
          </div>
          <p className="font-mono-num text-2xl sm:text-3xl font-semibold">
            {formatDuration(stats.averageDurationSeconds)}
          </p>
          <p className="text-xs text-muted-token mt-1.5">
            {stats.handoffCount} human handoff(s)
          </p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-muted-token mb-3">
            <span className="text-xs font-medium">Active Agents</span>
            <Bot className="w-4 h-4 text-[#8257FF]" />
          </div>
          <p className="font-mono-num text-2xl sm:text-3xl font-semibold">
            {activeAgents.length}
          </p>
          <p className="text-xs text-muted-token mt-1.5">
            {connectedNumbers.length} connected · {knowledgeBases.length} KB docs
          </p>
        </div>
      </div>

      {/* Main Split: Call Volume Chart + Active Voice Engine */}
      <div className="grid lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 surface-card rounded-2xl p-6 flex flex-col">
          <div className="flex items-start justify-between gap-3 mb-5">
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold">Call Volume Trend</h2>
              <p className="text-xs text-muted-token mt-0.5">
                Real recorded conversations grouped by day
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="text-xs font-medium text-[#3978FF] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 pt-0.5 cursor-pointer"
            >
              Analytics
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {stats.byDay.length === 0 ? (
            <div className="flex-1 min-h-[220px] flex flex-col items-center justify-center text-center px-4">
              <p className="text-sm font-medium mb-1">No call activity recorded yet</p>
              <p className="text-xs text-muted-token max-w-sm mb-4">
                Start a browser voice test or conversation session to generate real call logs, AI summaries, and analytics trends.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('live')}
                className="px-4 py-2 rounded-lg bg-[#3978FF] hover:bg-[#2d66e6] text-white text-xs font-semibold cursor-pointer"
              >
                Start First Test Call
              </button>
            </div>
          ) : (
            <div className="flex-1 min-h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={stats.byDay}>
                  <defs>
                    <linearGradient id="dashCallGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3978FF" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#3978FF" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(146,156,179,0.14)" />
                  <XAxis dataKey="date" tick={{ fill: '#929CB3', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: '#929CB3', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#101A33',
                      border: '1px solid rgba(146,156,179,0.2)',
                      borderRadius: '10px',
                      color: '#F6F8FF',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="calls"
                    name="Total Calls"
                    stroke="#3978FF"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#dashCallGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="answered"
                    name="Answered"
                    stroke="#22C55E"
                    strokeWidth={1.75}
                    fillOpacity={0}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 surface-card rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-base font-semibold">Voice Engine</h2>
            <p className="text-xs text-muted-token mt-0.5 mb-4">
              {activeAgents[0]
                ? `Default agent: ${activeAgents[0].name}`
                : 'No active AI agent yet'}
            </p>
            <VoiceVisualizer state="idle" size="md" />
          </div>

          <div className="space-y-2 mt-5 pt-4 border-t border-[var(--border-subtle)]">
            {activeAgents[0] ? (
              <button
                type="button"
                onClick={() => onTestAgent(activeAgents[0].id)}
                className="w-full py-2.5 rounded-xl bg-[#3978FF] hover:bg-[#2d66e6] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                Call {activeAgents[0].name}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('agents')}
                className="w-full py-2.5 rounded-xl bg-[#3978FF] hover:bg-[#2d66e6] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                Create AI Agent
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('knowledge')}
              className="w-full py-2 rounded-xl surface-elevated hover:bg-[var(--bg-elevated)]/80 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              Upload Knowledge Base ({knowledgeBases.length})
            </button>
          </div>
        </div>
      </div>

      {/* Recent Calls Table */}
      <div className="surface-card rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <h2 className="font-display text-base font-semibold">Recent Calls</h2>
          <button
            type="button"
            onClick={() => onNavigate('calls')}
            className="text-xs font-medium text-[#3978FF] hover:underline cursor-pointer"
          >
            View all
          </button>
        </div>

        {recentCalls.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-muted-token">
            No calls yet. Completed live tests and verified inbound calls will appear here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-left text-xs text-muted-token">
                  <th className="py-3 px-6 font-medium">Caller</th>
                  <th className="py-3 px-4 font-medium">Agent</th>
                  <th className="py-3 px-4 font-medium">Language</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Duration</th>
                  <th className="py-3 px-6 font-medium text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {recentCalls.map((call) => (
                  <tr key={call.id} className="hover:bg-[var(--bg-elevated)]/40 transition-colors">
                    <td className="py-3 px-6 font-medium">{call.callerNumber}</td>
                    <td className="py-3 px-4 text-muted-token">{call.agentName || call.agentId}</td>
                    <td className="py-3 px-4 text-muted-token">{LANGUAGE_SHORT[call.language]}</td>
                    <td className="py-3 px-4">
                      <span
                        className={
                          call.status === 'Completed'
                            ? 'text-[#22C55E] font-medium'
                            : call.status === 'Failed' || call.status === 'Rejected'
                              ? 'text-[#EF4444] font-medium'
                              : 'text-[#F59E0B] font-medium'
                        }
                      >
                        {call.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num">
                      {formatDuration(call.durationSeconds)}
                    </td>
                    <td className="py-3 px-6 text-right text-xs text-muted-token font-mono-num">
                      {formatDateTime(call.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
