import { useMemo } from 'react';
import type { VoiceVisualizerState } from '../lib/domain';

interface VoiceVisualizerProps {
  state: VoiceVisualizerState;
  amplitude?: number; // 0..1
  size?: 'sm' | 'md' | 'lg';
}

const STATE_META: Record<
  VoiceVisualizerState,
  { label: string; color: string; glow: string; sublabel: string }
> = {
  idle: {
    label: 'Ready',
    color: '#3978FF',
    glow: 'rgba(57, 120, 255, 0.22)',
    sublabel: 'Start a live call to activate voice stream',
  },
  listening: {
    label: 'Listening',
    color: '#36D9FF',
    glow: 'rgba(54, 217, 255, 0.32)',
    sublabel: 'Audio input active · Kannada / Hindi / English',
  },
  thinking: {
    label: 'Thinking',
    color: '#8257FF',
    glow: 'rgba(130, 87, 255, 0.32)',
    sublabel: 'Reasoning and checking authorized tools',
  },
  speaking: {
    label: 'Speaking',
    color: '#3978FF',
    glow: 'rgba(57, 120, 255, 0.38)',
    sublabel: 'Streaming AI voice response',
  },
  disconnected: {
    label: 'Disconnected',
    color: '#929CB3',
    glow: 'rgba(146, 156, 179, 0.14)',
    sublabel: 'Connection paused · ready to reconnect',
  },
};

export function VoiceVisualizer({
  state,
  amplitude = 0.25,
  size = 'lg',
}: VoiceVisualizerProps) {
  const meta = STATE_META[state];
  const barCount = size === 'sm' ? 11 : size === 'md' ? 17 : 23;
  const clampedAmp = Math.max(0.08, Math.min(1, amplitude));

  const bars = useMemo(() => {
    const mid = (barCount - 1) / 2;
    return Array.from({ length: barCount }, (_, i) => {
      const dist = Math.abs(i - mid) / Math.max(1, mid);
      const envelope = 1 - dist * 0.72;
      return { i, envelope, delay: `${(i % 7) * 0.11}s` };
    });
  }, [barCount]);

  const containerHeight = size === 'sm' ? 'h-16' : size === 'md' ? 'h-24' : 'h-36';
  const maxBarPx = size === 'sm' ? 32 : size === 'md' ? 54 : 84;

  return (
    <div
      data-testid="voice-visualizer"
      data-voice-state={state}
      className="flex flex-col items-center justify-center w-full select-none"
    >
      <div
        className={`relative w-full ${containerHeight} rounded-2xl flex items-center justify-center overflow-hidden`}
        style={{
          background: `radial-gradient(circle at 50% 50%, ${meta.glow} 0%, transparent 72%)`,
        }}
      >
        {state === 'thinking' && (
          <div
            aria-hidden="true"
            className="absolute w-20 h-20 rounded-full border-2 border-[#8257FF]/30 border-t-[#8257FF] animate-spin-slow"
          />
        )}

        <div className="relative flex items-center justify-center gap-1.5 z-10 px-4">
          {bars.map(({ i, envelope, delay }) => {
            const baseScale =
              state === 'disconnected'
                ? 0.18
                : state === 'idle'
                  ? 0.28 + envelope * 0.28
                  : state === 'thinking'
                    ? 0.24 + envelope * 0.22
                    : Math.min(1, 0.22 + envelope * (0.45 + clampedAmp * 0.65));

            const heightPx = Math.max(6, Math.round(maxBarPx * baseScale));
            const shouldAnimate = state === 'listening' || state === 'speaking' || state === 'idle';

            return (
              <span
                key={i}
                className={`block w-1.5 rounded-full transition-transform duration-150 ${
                  shouldAnimate ? 'animate-wave-bar' : ''
                }`}
                style={{
                  height: `${heightPx}px`,
                  backgroundColor: meta.color,
                  opacity: state === 'disconnected' ? 0.35 : 0.65 + envelope * 0.35,
                  animationDelay: delay,
                  animationDuration:
                    state === 'speaking'
                      ? '0.65s'
                      : state === 'listening'
                        ? '0.95s'
                        : '2.1s',
                }}
              />
            );
          })}
        </div>
      </div>

      {size !== 'sm' && (
        <div className="mt-3 text-center">
          <p className="font-display text-sm font-semibold" style={{ color: meta.color }}>
            {meta.label}
          </p>
          <p className="text-xs text-muted-token mt-0.5">{meta.sublabel}</p>
        </div>
      )}
    </div>
  );
}
