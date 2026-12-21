import { useMemo, useState } from 'react';
import { Phone, Search, Trash2, X, Star, Calendar } from 'lucide-react';
import { useWorkspace } from '../lib/workspaceStore';
import {
  formatDateTime,
  formatDuration,
  LANGUAGE_SHORT,
  type CallRecord,
  type LanguageCode,
} from '../lib/domain';

export function CallsView() {
  const { calls, agents, appointments, rateCall, deleteCall, updateAppointmentStatus } =
    useWorkspace();

  const [tab, setTab] = useState<'calls' | 'appointments'>('calls');
  const [search, setSearch] = useState('');
  const [agentFilter, setAgentFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [languageFilter, setLanguageFilter] = useState<'all' | LanguageCode>('all');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | '7d' | '30d'>('all');
  const [selectedCall, setSelectedCall] = useState<CallRecord | null>(null);

  const filteredCalls = useMemo(() => {
    const now = Date.now();
    return calls.filter((call) => {
      if (agentFilter !== 'all' && call.agentId !== agentFilter) return false;
      if (statusFilter !== 'all' && call.status !== statusFilter) return false;
      if (languageFilter !== 'all' && call.language !== languageFilter) return false;
      if (dateFilter !== 'all' && typeof call.createdAt === 'string') {
        const ts = new Date(call.createdAt).getTime();
        const diffDays = (now - ts) / 86_400_000;
        if (dateFilter === 'today' && diffDays > 1) return false;
        if (dateFilter === '7d' && diffDays > 7) return false;
        if (dateFilter === '30d' && diffDays > 30) return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        const haystack = `${call.callerNumber} ${call.agentName || ''} ${call.summary || ''}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [calls, agentFilter, statusFilter, languageFilter, dateFilter, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">Call History & Records</h1>
          <p className="text-sm text-muted-token mt-1">
            Review recorded calls, AI summaries, consent-gated transcripts, and booked appointments
          </p>
        </div>

        <div className="inline-flex items-center p-1 surface-card rounded-xl">
          <button
            type="button"
            onClick={() => setTab('calls')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
              tab === 'calls' ? 'bg-[#3978FF] text-white' : 'text-muted-token'
            }`}
          >
            Calls ({calls.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('appointments')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
              tab === 'appointments' ? 'bg-[#3978FF] text-white' : 'text-muted-token'
            }`}
          >
            Appointments ({appointments.length})
          </button>
        </div>
      </div>

      {tab === 'appointments' ? (
        <div className="surface-card rounded-2xl overflow-hidden">
          {appointments.length === 0 ? (
            <div className="p-12 text-center">
              <Calendar className="w-7 h-7 text-muted-token mx-auto mb-3" />
              <p className="text-sm font-semibold mb-1">No appointment requests yet</p>
              <p className="text-xs text-muted-token">
                When callers book via AI tool calling in the Live Voice Console, requests appear here for confirmation.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-left text-xs text-muted-token">
                    <th className="py-3 px-6 font-medium">Caller</th>
                    <th className="py-3 px-4 font-medium">Requested Slot</th>
                    <th className="py-3 px-4 font-medium">Reason</th>
                    <th className="py-3 px-6 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {appointments.map((appt) => (
                    <tr key={appt.id}>
                      <td className="py-3 px-6 font-medium">
                        {appt.customerName}
                        {appt.contact && (
                          <div className="text-xs text-muted-token font-mono-num">{appt.contact}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono-num">
                        {appt.requestedDate} · {appt.requestedTime}
                      </td>
                      <td className="py-3 px-4 text-muted-token">{appt.reason || '—'}</td>
                      <td className="py-3 px-6 text-right">
                        <select
                          aria-label={`Appointment status for ${appt.customerName}`}
                          value={appt.status}
                          onChange={(e) =>
                            void updateAppointmentStatus(
                              appt.id,
                              e.target.value as 'pending' | 'confirmed' | 'cancelled'
                            )
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs"
                        >
                          <option value="pending">Pending</option>
                          <option value="confirmed">Confirmed</option>
                          <option value="cancelled">Cancelled</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Filters */}
          <div className="surface-card rounded-2xl p-4 grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-muted-token absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search caller or summary..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs focus:outline-none focus:border-[#3978FF]"
              />
            </div>
            <select
              aria-label="Filter by date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value as typeof dateFilter)}
              className="px-3 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs"
            >
              <option value="all">All dates</option>
              <option value="today">Today</option>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
            </select>
            <select
              aria-label="Filter by agent"
              value={agentFilter}
              onChange={(e) => setAgentFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs"
            >
              <option value="all">All agents</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs"
            >
              <option value="all">All statuses</option>
              <option value="Completed">Completed</option>
              <option value="Handoff Requested">Handoff Requested</option>
              <option value="Failed">Failed</option>
            </select>
            <select
              aria-label="Filter by language"
              value={languageFilter}
              onChange={(e) => setLanguageFilter(e.target.value as typeof languageFilter)}
              className="px-3 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs"
            >
              <option value="all">All languages</option>
              <option value="en">English</option>
              <option value="kn">Kannada</option>
              <option value="hi">Hindi</option>
            </select>
          </div>

          <div className="surface-card rounded-2xl overflow-hidden">
            {filteredCalls.length === 0 ? (
              <div className="p-12 text-center">
                <Phone className="w-7 h-7 text-muted-token mx-auto mb-3" />
                <p className="text-sm font-semibold mb-1">No matching calls found</p>
                <p className="text-xs text-muted-token">
                  Save a call from the Live Voice Console or connect Exotel for inbound phone history.
                </p>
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
                      <th className="py-3 px-4 font-medium">Summary</th>
                      <th className="py-3 px-4 font-medium text-right">Duration</th>
                      <th className="py-3 px-6 font-medium text-right">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {filteredCalls.map((call) => (
                      <tr
                        key={call.id}
                        onClick={() => setSelectedCall(call)}
                        className="hover:bg-[var(--bg-elevated)]/40 cursor-pointer transition-colors"
                      >
                        <td className="py-3 px-6 font-medium">{call.callerNumber}</td>
                        <td className="py-3 px-4 text-muted-token">{call.agentName || call.agentId}</td>
                        <td className="py-3 px-4 text-muted-token">{LANGUAGE_SHORT[call.language]}</td>
                        <td className="py-3 px-4">
                          <span
                            className={
                              call.status === 'Completed'
                                ? 'text-[#22C55E] font-medium text-xs'
                                : call.status === 'Handoff Requested'
                                  ? 'text-[#F59E0B] font-medium text-xs'
                                  : 'text-[#EF4444] font-medium text-xs'
                            }
                          >
                            {call.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs text-muted-token max-w-xs truncate">
                          {call.summary || 'No summary'}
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
        </>
      )}

      {/* Call Detail Modal */}
      {selectedCall && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="surface-card rounded-2xl max-w-xl w-full p-6 max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-[var(--border-subtle)]">
              <div>
                <h2 className="font-display text-lg font-bold">{selectedCall.callerNumber}</h2>
                <p className="text-xs text-muted-token mt-0.5 font-mono-num">
                  {selectedCall.agentName} · {LANGUAGE_SHORT[selectedCall.language]} ·{' '}
                  {formatDuration(selectedCall.durationSeconds)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCall(null)}
                aria-label="Close call details"
                className="p-1.5 rounded-lg hover:bg-[var(--bg-elevated)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="py-5 space-y-5 text-sm">
              <div>
                <p className="text-xs text-muted-token mb-1">AI Summary</p>
                <p className="leading-relaxed">{selectedCall.summary || 'No summary recorded.'}</p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="surface-elevated rounded-xl p-3">
                  <p className="text-muted-token">Transcript Consent</p>
                  <p className="font-semibold mt-0.5">
                    {selectedCall.consentGranted ? 'Granted' : 'Not granted'}
                  </p>
                </div>
                <div className="surface-elevated rounded-xl p-3">
                  <p className="text-muted-token">Audio Recording</p>
                  <p className="font-semibold mt-0.5">
                    {selectedCall.recordingEnabled ? 'Enabled' : 'Disabled by default'}
                  </p>
                </div>
              </div>

              {selectedCall.consentGranted && selectedCall.transcript && (
                <div>
                  <p className="text-xs text-muted-token mb-2">Transcript</p>
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {selectedCall.transcript.map((t, i) => (
                      <div key={i} className="surface-elevated rounded-lg p-2.5 text-xs">
                        <span className="font-semibold capitalize mr-2">{t.role}:</span>
                        <span>{t.text}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <p className="text-xs text-muted-token mb-2">Call quality feedback</p>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => {
                        void rateCall(selectedCall.id, star);
                        setSelectedCall({ ...selectedCall, feedbackRating: star });
                      }}
                      aria-label={`Rate ${star} stars`}
                      className="p-1 cursor-pointer"
                    >
                      <Star
                        className={`w-5 h-5 ${
                          (selectedCall.feedbackRating || 0) >= star
                            ? 'text-[#F59E0B] fill-[#F59E0B]'
                            : 'text-muted-token'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--border-subtle)] flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  void deleteCall(selectedCall.id);
                  setSelectedCall(null);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#EF4444] hover:underline cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Record
              </button>
              <button
                type="button"
                onClick={() => setSelectedCall(null)}
                className="px-4 py-2 rounded-xl surface-elevated text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
