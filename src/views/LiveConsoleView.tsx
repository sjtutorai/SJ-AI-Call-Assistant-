import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Mic,
  MicOff,
  PhoneOff,
  Send,
  Volume2,
  Save,
  Wrench,
  AlertCircle,
} from 'lucide-react';
import { useWorkspace } from '../lib/workspaceStore';
import {
  LANGUAGE_SHORT,
  safeId,
  type KnowledgeChunk,
  type TranscriptEntry,
  type VoiceVisualizerState,
} from '../lib/domain';
import { VoiceVisualizer } from '../components/VoiceVisualizer';

interface LiveConsoleViewProps {
  initialAgentId?: string | null;
}

function pcmFloat32ToBase64(input: Float32Array): string {
  const buffer = new ArrayBuffer(input.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < input.length; i += 1) {
    const s = Math.max(-1, Math.min(1, input[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64PcmToFloat32(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(new ArrayBuffer(int16.length * 4));
  for (let i = 0; i < int16.length; i += 1) {
    float32[i] = int16[i] / 0x8000;
  }
  return float32;
}

export function LiveConsoleView({ initialAgentId }: LiveConsoleViewProps) {
  const {
    agents,
    business,
    knowledgeBases,
    addCallRecord,
    addAppointment,
  } = useWorkspace();

  const [selectedAgentId, setSelectedAgentId] = useState(
    initialAgentId || agents.find((a) => a.status === 'active')?.id || agents[0]?.id || ''
  );
  const selectedAgent = agents.find((a) => a.id === selectedAgentId) || agents[0];

  const [mode, setMode] = useState<'chat' | 'live_audio'>('chat');
  const [vizState, setVizState] = useState<VoiceVisualizerState>('idle');
  const [amplitude, setAmplitude] = useState(0.2);
  const [liveConnected, setLiveConnected] = useState(false);
  const [consentGranted, setConsentGranted] = useState(false);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [savingCall, setSavingCall] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [handoffFlag, setHandoffFlag] = useState(false);

  const startedAtRef = useRef<number>(Date.now());
  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);

  // Collect all chunks assigned to selected agent (or unassigned global org docs)
  const relevantChunks: KnowledgeChunk[] = knowledgeBases
    .filter(
      (doc) =>
        doc.status === 'indexed' &&
        (doc.assignedAgentIds.length === 0 ||
          (selectedAgent && doc.assignedAgentIds.includes(selectedAgent.id)))
    )
    .flatMap((doc) => doc.chunks ?? []);

  useEffect(() => {
    if (initialAgentId && agents.some((a) => a.id === initialAgentId)) {
      setSelectedAgentId(initialAgentId);
    }
  }, [initialAgentId, agents]);

  const stopLiveAudio = () => {
    try {
      wsRef.current?.send(JSON.stringify({ type: 'stop' }));
      wsRef.current?.close();
    } catch {
      // Ignore close race
    }
    wsRef.current = null;
    processorRef.current?.disconnect();
    processorRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    void inputCtxRef.current?.close();
    void outputCtxRef.current?.close();
    inputCtxRef.current = null;
    outputCtxRef.current = null;
    setLiveConnected(false);
    setVizState('disconnected');
    setAmplitude(0.12);
  };

  useEffect(() => {
    return () => {
      stopLiveAudio();
    };
  }, []);

  const startLiveAudio = async () => {
    if (!selectedAgent) return;
    setErrorMsg('');
    setSavedNotice('');
    setVizState('thinking');
    startedAtRef.current = Date.now();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/live`);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'start',
            agent: selectedAgent,
            business,
            knowledgeChunks: relevantChunks,
          })
        );
      };

      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data as string) as {
          type: string;
          data?: string;
          role?: 'caller' | 'agent';
          text?: string;
          error?: string;
        };

        if (msg.type === 'ready') {
          setLiveConnected(true);
          setVizState('listening');
          const source = inputCtx.createMediaStreamSource(stream);
          const processor = inputCtx.createScriptProcessor(4096, 1, 1);
          processorRef.current = processor;
          source.connect(processor);
          processor.connect(inputCtx.destination);
          processor.onaudioprocess = (e) => {
            const pcm = e.inputBuffer.getChannelData(0);
            let sum = 0;
            for (let i = 0; i < pcm.length; i += 1) sum += pcm[i] * pcm[i];
            const rms = Math.sqrt(sum / pcm.length);
            setAmplitude(Math.min(1, rms * 6));
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'audio', data: pcmFloat32ToBase64(pcm) }));
            }
          };
          return;
        }

        if (msg.type === 'audio' && msg.data && outputCtxRef.current) {
          setVizState('speaking');
          const floats = base64PcmToFloat32(msg.data);
          const buf = outputCtxRef.current.createBuffer(1, floats.length, 24000);
          buf.copyToChannel(floats, 0);
          const src = outputCtxRef.current.createBufferSource();
          src.buffer = buf;
          src.connect(outputCtxRef.current.destination);
          const startAt = Math.max(outputCtxRef.current.currentTime, nextStartTimeRef.current);
          src.start(startAt);
          nextStartTimeRef.current = startAt + buf.duration;
          setAmplitude(0.7);
          return;
        }

        if (msg.type === 'transcript' && msg.text) {
          setTranscript((prev) => [
            ...prev,
            {
              role: msg.role || 'agent',
              text: msg.text || '',
              timestamp: new Date().toLocaleTimeString(),
            },
          ]);
          return;
        }

        if (msg.type === 'turn_complete' || msg.type === 'interrupted') {
          if (msg.type === 'interrupted' && outputCtxRef.current) {
            nextStartTimeRef.current = outputCtxRef.current.currentTime;
          }
          setVizState('listening');
          return;
        }

        if (msg.type === 'error') {
          setErrorMsg(msg.error || 'Gemini Live connection error.');
          stopLiveAudio();
          return;
        }

        if (msg.type === 'closed') {
          setLiveConnected(false);
          setVizState('disconnected');
        }
      };

      ws.onerror = () => {
        setErrorMsg('WebSocket error connecting to /ws/live. Try Guided Voice Chat mode.');
        stopLiveAudio();
      };
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Microphone permission denied or unavailable. Use Guided Voice Chat below.'
      );
      setVizState('disconnected');
    }
  };

  const speakWithTts = async (text: string) => {
    if (!selectedAgent) return;
    try {
      setVizState('speaking');
      setAmplitude(0.68);
      const res = await fetch('/api/v1/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: text.slice(0, 350),
          voice: selectedAgent.voiceName,
          language: selectedAgent.defaultLanguage,
        }),
      });
      const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
      if (res.ok && data.audioBase64) {
        const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
        audio.onended = () => {
          setVizState('idle');
          setAmplitude(0.2);
        };
        await audio.play();
        return;
      }
    } catch {
      // Non-fatal preview fallback
    }
    setVizState('idle');
    setAmplitude(0.2);
  };

  const handleSendMessage = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedAgent || !inputText.trim() || sending) return;

    const text = inputText.trim();
    if (transcript.length === 0) startedAtRef.current = Date.now();
    setInputText('');
    setErrorMsg('');
    setSavedNotice('');

    const callerEntry: TranscriptEntry = {
      role: 'caller',
      text,
      timestamp: new Date().toLocaleTimeString(),
    };
    const nextHistory = [...transcript, callerEntry];
    setTranscript(nextHistory);
    setSending(true);
    setVizState('thinking');

    try {
      const res = await fetch('/api/v1/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: transcript
            .filter((t) => t.role === 'caller' || t.role === 'agent')
            .slice(-14)
            .map((t) => ({ role: t.role, text: t.text })),
          agent: selectedAgent,
          business,
          knowledgeChunks: relevantChunks,
        }),
      });

      const data = (await res.json()) as {
        reply?: string;
        executedTools?: Array<{ name: string; summary: string }>;
        createdAppointment?: {
          customerName: string;
          contact?: string;
          requestedDate: string;
          requestedTime: string;
          reason?: string;
          agentId?: string;
        } | null;
        handoffTriggered?: boolean;
        error?: string;
      };

      if (!res.ok) {
        setErrorMsg(data.error || 'Agent conversation request failed.');
        setVizState('disconnected');
        return;
      }

      const additions: TranscriptEntry[] = [];
      for (const tool of data.executedTools ?? []) {
        additions.push({
          role: 'tool',
          toolName: tool.name,
          text: tool.summary,
          timestamp: new Date().toLocaleTimeString(),
        });
      }

      if (data.createdAppointment) {
        await addAppointment({
          customerName: data.createdAppointment.customerName,
          contact: data.createdAppointment.contact || '',
          requestedDate: data.createdAppointment.requestedDate,
          requestedTime: data.createdAppointment.requestedTime,
          reason: data.createdAppointment.reason || '',
          agentId: selectedAgent.id,
        });
      }

      if (data.handoffTriggered) {
        setHandoffFlag(true);
      }

      additions.push({
        role: 'agent',
        text: data.reply || 'I heard you.',
        timestamp: new Date().toLocaleTimeString(),
      });

      setTranscript((prev) => [...prev, ...additions]);
      setVizState('idle');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach AI backend.');
      setVizState('disconnected');
    } finally {
      setSending(false);
    }
  };

  const handleSaveCallSession = async () => {
    if (!selectedAgent || transcript.length === 0) return;
    setSavingCall(true);
    setErrorMsg('');
    try {
      const durationSeconds = Math.max(
        5,
        Math.round((Date.now() - startedAtRef.current) / 1000)
      );
      let summary = `Test conversation with ${selectedAgent.name} (${transcript.length} events).`;
      let sentiment: 'positive' | 'neutral' | 'negative' = 'neutral';
      let detectedLanguage = selectedAgent.defaultLanguage;

      try {
        const res = await fetch('/api/v1/ai/summarize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            transcript: transcript.map((t) => ({ role: t.role, text: t.text })),
            language: selectedAgent.defaultLanguage,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            summary?: string;
            sentiment?: 'positive' | 'neutral' | 'negative';
            detectedLanguage?: 'en' | 'kn' | 'hi';
          };
          if (data.summary) summary = data.summary;
          if (data.sentiment) sentiment = data.sentiment;
          if (data.detectedLanguage) detectedLanguage = data.detectedLanguage;
        }
      } catch {
        // Fallback summary already set
      }

      await addCallRecord({
        id: safeId('call'),
        callerNumber: 'Browser Test Caller',
        calledNumber: selectedAgent.name,
        agentId: selectedAgent.id,
        agentName: selectedAgent.name,
        source: mode === 'live_audio' ? 'gemini_live_test' : 'gemini_voice_chat',
        status: handoffFlag ? 'Handoff Requested' : 'Completed',
        language: detectedLanguage,
        durationSeconds,
        summary,
        transcript: consentGranted ? transcript : undefined,
        consentGranted,
        recordingEnabled: false,
        handoffRequested: handoffFlag,
        sentiment,
      });

      setSavedNotice('Call saved to Call History with AI summary.');
      setTranscript([]);
      setHandoffFlag(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save call record.');
    } finally {
      setSavingCall(false);
    }
  };

  if (!selectedAgent) {
    return (
      <div className="surface-card rounded-2xl p-12 text-center">
        <p className="text-sm font-semibold mb-2">No AI agents available</p>
        <p className="text-xs text-muted-token">
          Create an AI agent in AI Agent Studio before starting a live test call.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">Live Voice Console</h1>
          <p className="text-sm text-muted-token mt-1">
            Real Gemini conversation engine with backend tool calling and knowledge retrieval
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select agent to test"
            value={selectedAgent.id}
            onChange={(e) => setSelectedAgentId(e.target.value)}
            className="px-3 py-2 rounded-xl surface-card text-sm focus:outline-none focus:border-[#3978FF]"
          >
            {agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({LANGUAGE_SHORT[a.defaultLanguage]})
              </option>
            ))}
          </select>

          <div className="inline-flex items-center p-1 surface-card rounded-xl">
            <button
              type="button"
              onClick={() => {
                stopLiveAudio();
                setVizState('idle');
                setMode('chat');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                mode === 'chat' ? 'bg-[#3978FF] text-white' : 'text-muted-token'
              }`}
            >
              Guided Voice Chat
            </button>
            <button
              type="button"
              onClick={() => setMode('live_audio')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                mode === 'live_audio' ? 'bg-[#3978FF] text-white' : 'text-muted-token'
              }`}
            >
              Gemini Live Mic
            </button>
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Visualizer & Controls */}
        <div className="lg:col-span-5 surface-card rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="font-display text-base font-semibold">{selectedAgent.name}</h2>
                <p className="text-xs text-muted-token">
                  {selectedAgent.personality} · {selectedAgent.voiceName} · {relevantChunks.length} KB chunks
                </p>
              </div>
              {handoffFlag && (
                <span className="text-xs font-semibold text-[#F59E0B]">Handoff Requested</span>
              )}
            </div>

            <VoiceVisualizer state={vizState} amplitude={amplitude} size="lg" />
          </div>

          <div className="space-y-4 mt-6 pt-5 border-t border-[var(--border-subtle)]">
            <label className="flex items-start gap-2.5 text-xs text-muted-token cursor-pointer">
              <input
                type="checkbox"
                checked={consentGranted}
                onChange={(e) => setConsentGranted(e.target.checked)}
                className="mt-0.5 accent-[#3978FF]"
              />
              <span>
                Caller consented to store transcript text for review (audio recording remains off by default).
              </span>
            </label>

            {mode === 'live_audio' ? (
              <div className="flex gap-2">
                {!liveConnected ? (
                  <button
                    type="button"
                    onClick={() => void startLiveAudio()}
                    className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#3978FF] hover:bg-[#2d66e6] text-white text-sm font-semibold cursor-pointer"
                  >
                    <Mic className="w-4 h-4" />
                    Start Live Call
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopLiveAudio}
                    className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#EF4444] hover:bg-[#dc2626] text-white text-sm font-semibold cursor-pointer"
                  >
                    <PhoneOff className="w-4 h-4" />
                    End Live Call
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void speakWithTts(selectedAgent.greeting)}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl surface-elevated hover:bg-[var(--bg-elevated)]/80 text-xs font-semibold cursor-pointer"
              >
                <Volume2 className="w-4 h-4 text-[#8257FF]" />
                Play Greeting Audio ({selectedAgent.voiceName})
              </button>
            )}

            <button
              type="button"
              disabled={transcript.length === 0 || savingCall}
              onClick={() => void handleSaveCallSession()}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#22C55E] hover:bg-[#1ea850] disabled:opacity-40 text-white text-xs font-semibold cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {savingCall ? 'Summarizing & Saving...' : 'End & Save Call to History'}
            </button>

            {savedNotice && (
              <p className="text-xs text-[#22C55E] text-center">{savedNotice}</p>
            )}
          </div>
        </div>

        {/* Right: Transcript & Input */}
        <div className="lg:col-span-7 surface-card rounded-2xl flex flex-col min-h-[460px]">
          <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold">Live Transcript & Tool Activity</h2>
            <span className="text-xs text-muted-token">
              {liveConnected ? 'Mic streaming' : 'Ready'}
            </span>
          </div>

          <div className="flex-1 p-5 space-y-3 overflow-y-auto max-h-[420px]">
            {transcript.length === 0 && (
              <div className="h-full flex flex-col items-center justify-center text-center py-12 text-muted-token">
                {mode === 'live_audio' ? (
                  <>
                    <MicOff className="w-7 h-7 mb-2 opacity-60" />
                    <p className="text-sm font-medium text-[var(--text-primary)]">
                      Click Start Live Call to speak via microphone
                    </p>
                    <p className="text-xs mt-1 max-w-sm">
                      Streams 16kHz PCM audio to Gemini Live and plays back 24kHz voice responses in real time.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-medium text-[var(--text-primary)]">
                      Test your agent in English, Kannada, or Hindi
                    </p>
                    <p className="text-xs mt-1 max-w-sm">
                      Try asking about business hours, uploaded FAQs, booking an appointment, or requesting a human transfer.
                    </p>
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                      {[
                        'What are your business hours?',
                        'ನಮಸ್ಕಾರ, ನನಗೆ ಅಪಾಯಿಂಟ್ಮೆಂಟ್ ಬೇಕು',
                        'मुझे इंसान से बात करनी है',
                      ].map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          onClick={() => setInputText(prompt)}
                          className="px-3 py-1.5 rounded-lg surface-elevated hover:bg-[var(--bg-elevated)]/80 text-xs text-[var(--text-primary)] cursor-pointer"
                        >
                          {prompt}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {transcript.map((entry, idx) =>
              entry.role === 'tool' ? (
                <div
                  key={idx}
                  className="flex items-center gap-2 text-xs text-[#8257FF] py-1 px-3 rounded-lg bg-[#8257FF]/10 w-fit"
                >
                  <Wrench className="w-3.5 h-3.5 shrink-0" />
                  <span className="font-mono-num font-medium">{entry.toolName}</span>
                  <span className="text-muted-token">· {entry.text}</span>
                </div>
              ) : (
                <div
                  key={idx}
                  className={`flex flex-col ${
                    entry.role === 'caller' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                      entry.role === 'caller'
                        ? 'bg-[#3978FF] text-white'
                        : 'surface-elevated text-[var(--text-primary)]'
                    }`}
                  >
                    {entry.text}
                  </div>
                  <div className="flex items-center gap-2 mt-1 px-1 text-[11px] text-muted-token font-mono-num">
                    <span>{entry.role === 'caller' ? 'Caller' : selectedAgent.name}</span>
                    <span>· {entry.timestamp}</span>
                    {entry.role === 'agent' && (
                      <button
                        type="button"
                        onClick={() => void speakWithTts(entry.text)}
                        className="text-[#3978FF] hover:underline cursor-pointer"
                        aria-label="Play spoken reply"
                      >
                        Play
                      </button>
                    )}
                  </div>
                </div>
              )
            )}
          </div>

          {errorMsg && (
            <div role="alert" className="mx-5 mb-3 p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-[#EF4444] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form
            onSubmit={handleSendMessage}
            className="p-4 border-t border-[var(--border-subtle)] flex items-center gap-2"
          >
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Type a message in English, Kannada, or Hindi..."
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[#3978FF]"
            />
            <button
              type="submit"
              disabled={sending || !inputText.trim()}
              aria-label="Send message"
              className="px-4 py-2.5 rounded-xl bg-[#3978FF] hover:bg-[#2d66e6] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              {sending ? '...' : 'Send'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
