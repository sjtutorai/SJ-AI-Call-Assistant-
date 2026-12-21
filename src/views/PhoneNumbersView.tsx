import { useState, type FormEvent } from 'react';
import { Phone, Plus, Trash2, AlertCircle } from 'lucide-react';
import { useWorkspace } from '../lib/workspaceStore';

export function PhoneNumbersView() {
  const { phoneNumbers, agents, integrations, addPhoneNumber, updatePhoneNumber, deletePhoneNumber } =
    useWorkspace();
  const exotel = integrations.find((i) => i.id === 'exotel');

  const [number, setNumber] = useState('');
  const [label, setLabel] = useState('');
  const [assignedAgentId, setAssignedAgentId] = useState(agents[0]?.id || '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = number.trim();
    if (cleaned.length < 8 || !/^[+0-9\s\-()]+$/.test(cleaned)) {
      setError('Enter a valid Indian phone number (e.g. +91 80XXXXXXXX).');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await addPhoneNumber({ number: cleaned, label: label.trim() || 'Inbound Line', assignedAgentId });
      setNumber('');
      setLabel('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register number.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold">Phone Numbers</h1>
        <p className="text-sm text-muted-token mt-1">
          Register eligible Indian Exotel numbers and route incoming calls to your AI agents
        </p>
      </div>

      <div className="surface-card rounded-2xl p-5 flex items-start gap-3">
        <AlertCircle
          className={`w-5 h-5 shrink-0 mt-0.5 ${
            exotel?.configured ? 'text-[#22C55E]' : 'text-[#F59E0B]'
          }`}
        />
        <div className="text-xs leading-relaxed">
          <p className="font-semibold text-sm text-[var(--text-primary)] mb-1">
            {exotel?.configured
              ? 'Exotel Telephony Configured'
              : 'Exotel Provider Configuration Required'}
          </p>
          <p className="text-muted-token">
            {exotel?.configured
              ? 'Configure your ExoPhone incoming webhook URL to /api/v1/webhooks/telephony/incoming with HMAC signature header x-exotel-signature.'
              : 'Numbers added here are saved in Pending Configuration status until EXOTEL_API_KEY, EXOTEL_API_TOKEN, EXOTEL_ACCOUNT_SID, EXOTEL_SUBDOMAIN, and EXOTEL_WEBHOOK_SECRET are configured on the backend.'}
          </p>
        </div>
      </div>

      <form onSubmit={handleAdd} className="surface-card rounded-2xl p-6 grid sm:grid-cols-12 gap-4 items-end">
        <div className="sm:col-span-4">
          <label htmlFor="pn-number" className="block text-xs font-medium text-muted-token mb-1.5">
            Phone number
          </label>
          <input
            id="pn-number"
            type="tel"
            value={number}
            onChange={(e) => setNumber(e.target.value)}
            placeholder="+91 80 4000 0000"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm font-mono-num focus:outline-none focus:border-[#3978FF]"
          />
        </div>
        <div className="sm:col-span-3">
          <label htmlFor="pn-label" className="block text-xs font-medium text-muted-token mb-1.5">
            Line label
          </label>
          <input
            id="pn-label"
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Main Reception"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[#3978FF]"
          />
        </div>
        <div className="sm:col-span-3">
          <label htmlFor="pn-agent" className="block text-xs font-medium text-muted-token mb-1.5">
            Assign AI agent
          </label>
          <select
            id="pn-agent"
            value={assignedAgentId}
            onChange={(e) => setAssignedAgentId(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[#3978FF]"
          >
            <option value="">Unassigned</option>
            {agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#3978FF] hover:bg-[#2d66e6] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add
          </button>
        </div>
        {error && <p className="sm:col-span-12 text-xs text-[#EF4444]">{error}</p>}
      </form>

      <div className="surface-card rounded-2xl overflow-hidden">
        {phoneNumbers.length === 0 ? (
          <div className="p-12 text-center">
            <Phone className="w-7 h-7 text-muted-token mx-auto mb-3" />
            <p className="text-sm font-semibold mb-1">No phone numbers registered</p>
            <p className="text-xs text-muted-token">
              Add an Exotel ExoPhone above to prepare incoming call routing.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-left text-xs text-muted-token">
                  <th className="py-3 px-6 font-medium">Number</th>
                  <th className="py-3 px-4 font-medium">Label</th>
                  <th className="py-3 px-4 font-medium">Assigned Agent</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-6 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {phoneNumbers.map((pn) => (
                  <tr key={pn.id}>
                    <td className="py-3 px-6 font-mono-num font-medium">{pn.number}</td>
                    <td className="py-3 px-4 text-muted-token">{pn.label || '—'}</td>
                    <td className="py-3 px-4">
                      <select
                        aria-label={`Assign agent for ${pn.number}`}
                        value={pn.assignedAgentId || ''}
                        onChange={(e) =>
                          void updatePhoneNumber(pn.id, { assignedAgentId: e.target.value })
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs"
                      >
                        <option value="">Unassigned</option>
                        {agents.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-xs font-medium ${
                          pn.status === 'connected' ? 'text-[#22C55E]' : 'text-[#F59E0B]'
                        }`}
                      >
                        {pn.status === 'connected'
                          ? 'Connected'
                          : pn.status === 'pending_configuration'
                            ? 'Pending Exotel Setup'
                            : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-3 px-6 text-right">
                      <button
                        type="button"
                        onClick={() => void deletePhoneNumber(pn.id)}
                        aria-label={`Remove ${pn.number}`}
                        className="p-2 rounded-lg hover:bg-red-500/15 text-muted-token hover:text-[#EF4444] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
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
