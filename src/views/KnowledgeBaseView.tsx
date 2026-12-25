import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Upload, FileText, Trash2, Search, Plus } from 'lucide-react';
import { useWorkspace } from '../lib/workspaceStore';
import { chunkText, retrieveRelevantChunks, safeId, type KnowledgeChunk } from '../lib/domain';
import { readJsonResponse } from '../lib/safeFetch';

export function KnowledgeBaseView() {
  const { knowledgeBases, agents, addKnowledgeDoc, updateKnowledgeDoc, deleteKnowledgeDoc } =
    useWorkspace();

  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [manualTitle, setManualTitle] = useState('');
  const [manualText, setManualText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const allChunks: KnowledgeChunk[] = knowledgeBases.flatMap((d) => d.chunks ?? []);
  const searchResults = searchQuery.trim()
    ? retrieveRelevantChunks(allChunks, searchQuery.trim(), 5)
    : [];

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploading(true);
    setError('');
    setSuccess('');

    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/v1/knowledge/extract', {
        method: 'POST',
        body: formData,
      });
      const parsed = await readJsonResponse<{
        fileName?: string;
        mimeType?: string;
        sizeBytes?: number;
        excerpt?: string;
        chunks?: string[];
        chunkCount?: number;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data) {
        setError(parsed.errorText || 'Could not process uploaded file.');
        return;
      }
      const data = parsed.data;

      const docId = safeId('kb');
      const chunkObjects: KnowledgeChunk[] = (data.chunks ?? []).map((text, idx) => ({
        id: `${docId}_c${idx}`,
        docId,
        docTitle: file.name,
        text,
        index: idx,
      }));

      await addKnowledgeDoc({
        id: docId,
        title: file.name.replace(/\.[^.]+$/, ''),
        fileName: data.fileName || file.name,
        mimeType: data.mimeType || file.type,
        sizeBytes: data.sizeBytes || file.size,
        status: 'indexed',
        chunkCount: chunkObjects.length,
        excerpt: data.excerpt || '',
        chunks: chunkObjects,
        assignedAgentIds: agents.map((a) => a.id),
      });
      setSuccess(`Indexed "${file.name}" into ${chunkObjects.length} retrievable chunk(s).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleAddManualFaq = async (e: FormEvent) => {
    e.preventDefault();
    if (manualTitle.trim().length < 2 || manualText.trim().length < 10) {
      setError('Enter a title and at least 10 characters of FAQ or business text.');
      return;
    }
    setError('');
    setSuccess('');
    const docId = safeId('kb');
    const rawChunks = chunkText(manualText.trim(), 700, 100);
    const chunkObjects: KnowledgeChunk[] = rawChunks.map((text, idx) => ({
      id: `${docId}_c${idx}`,
      docId,
      docTitle: manualTitle.trim(),
      text,
      index: idx,
    }));

    await addKnowledgeDoc({
      id: docId,
      title: manualTitle.trim(),
      fileName: `${manualTitle.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_')}.txt`,
      mimeType: 'text/plain',
      sizeBytes: new Blob([manualText]).size,
      status: 'indexed',
      chunkCount: chunkObjects.length,
      excerpt: manualText.trim().slice(0, 1200),
      chunks: chunkObjects,
      assignedAgentIds: agents.map((a) => a.id),
    });
    setManualTitle('');
    setManualText('');
    setSuccess(`Added FAQ entry with ${chunkObjects.length} indexed chunk(s).`);
  };

  const toggleAgentAssignment = async (docId: string, agentId: string, current: string[]) => {
    const next = current.includes(agentId)
      ? current.filter((id) => id !== agentId)
      : [...current, agentId];
    await updateKnowledgeDoc(docId, { assignedAgentIds: next });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">Knowledge Base</h1>
          <p className="text-sm text-muted-token mt-1">
            Upload PDF, TXT, DOCX, or CSV documents for retrieval-grounded AI answers
          </p>
        </div>

        <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#3978FF] hover:bg-[#2d66e6] text-white text-sm font-semibold cursor-pointer whitespace-nowrap shrink-0">
          <Upload className="w-4 h-4" />
          {uploading ? 'Processing file...' : 'Upload Document'}
          <input
            type="file"
            accept=".pdf,.txt,.docx,.csv,.md"
            onChange={(e) => void handleFileUpload(e)}
            className="hidden"
            disabled={uploading}
          />
        </label>
      </div>

      {error && (
        <div role="alert" className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-[#EF4444]">
          {error}
        </div>
      )}
      {success && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-[#22C55E]">
          {success}
        </div>
      )}

      {/* Quick FAQ / Policy Entry */}
      <form onSubmit={handleAddManualFaq} className="surface-card rounded-2xl p-6 space-y-4">
        <h2 className="font-display text-base font-semibold">Add FAQ or Business Information</h2>
        <div className="grid sm:grid-cols-12 gap-4">
          <div className="sm:col-span-4">
            <label htmlFor="kb-title" className="block text-xs font-medium text-muted-token mb-1.5">
              Title
            </label>
            <input
              id="kb-title"
              type="text"
              value={manualTitle}
              onChange={(e) => setManualTitle(e.target.value)}
              placeholder="e.g. Clinic Consultation Fees"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[#3978FF]"
            />
          </div>
          <div className="sm:col-span-8">
            <label htmlFor="kb-body" className="block text-xs font-medium text-muted-token mb-1.5">
              Verified content (English, Kannada, or Hindi)
            </label>
            <textarea
              id="kb-body"
              rows={2}
              value={manualText}
              onChange={(e) => setManualText(e.target.value)}
              placeholder="e.g. General consultation is ₹500. Open Mon-Sat 9 AM to 7 PM IST."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[#3978FF]"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl surface-elevated hover:bg-[var(--bg-elevated)]/80 text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Index FAQ Entry
          </button>
        </div>
      </form>

      {/* Retrieval Search Tester */}
      {allChunks.length > 0 && (
        <div className="surface-card rounded-2xl p-6 space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-muted-token absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Test retrieval: search indexed knowledge chunks..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[#3978FF]"
            />
          </div>
          {searchResults.length > 0 && (
            <div className="space-y-2">
              {searchResults.map((chunk) => (
                <div key={chunk.id} className="surface-elevated rounded-xl p-3.5 text-xs">
                  <p className="font-semibold text-[#36D9FF] mb-1">{chunk.docTitle}</p>
                  <p className="text-[var(--text-primary)] leading-relaxed">{chunk.text}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Document List */}
      <div className="surface-card rounded-2xl overflow-hidden">
        {knowledgeBases.length === 0 ? (
          <div className="p-12 text-center">
            <FileText className="w-7 h-7 text-muted-token mx-auto mb-3" />
            <p className="text-sm font-semibold mb-1">No documents indexed yet</p>
            <p className="text-xs text-muted-token">
              Upload a PDF, CSV, TXT, or DOCX file, or add verified FAQs above so your agents answer accurately without hallucinating.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {knowledgeBases.map((doc) => (
              <div key={doc.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5">
                    <h3 className="text-sm font-semibold truncate">{doc.title}</h3>
                    <span className="text-xs text-[#22C55E] font-medium capitalize">
                      {doc.status}
                    </span>
                  </div>
                  <p className="text-xs text-muted-token mt-0.5 font-mono-num">
                    {doc.fileName} · {doc.chunkCount} chunks · {Math.max(1, Math.round((doc.sizeBytes || 0) / 1024))} KB
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <span className="text-[11px] text-muted-token">Assigned agents:</span>
                    {agents.map((agent) => {
                      const assigned = doc.assignedAgentIds.includes(agent.id);
                      return (
                        <button
                          key={agent.id}
                          type="button"
                          onClick={() =>
                            void toggleAgentAssignment(doc.id, agent.id, doc.assignedAgentIds)
                          }
                          className={`px-2 py-0.5 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
                            assigned
                              ? 'bg-[#3978FF]/20 text-[#3978FF]'
                              : 'surface-elevated text-muted-token'
                          }`}
                        >
                          {agent.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void deleteKnowledgeDoc(doc.id)}
                  aria-label={`Delete ${doc.title}`}
                  className="p-2 rounded-lg hover:bg-red-500/15 text-muted-token hover:text-[#EF4444] self-start sm:self-center cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
