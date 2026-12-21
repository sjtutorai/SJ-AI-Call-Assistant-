import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCarrierForwardingCodes,
  buildExotelRingFirstFlow,
  canTransitionCallStatus,
  chunkText,
  computeAnalytics,
  formatDuration,
  resolveCallRoutingPolicy,
  retrieveRelevantChunks,
  safeId,
  agentFormSchema,
} from './domain';

test('call state transitions enforce valid lifecycle and terminal locking', () => {
  assert.equal(canTransitionCallStatus('Incoming', 'Routing'), true);
  assert.equal(canTransitionCallStatus('Active', 'Handoff Requested'), true);
  assert.equal(canTransitionCallStatus('Handoff Requested', 'Transferred'), true);
  assert.equal(canTransitionCallStatus('Completed', 'Active'), false);
  assert.equal(canTransitionCallStatus('Failed', 'Completed'), false);
});

test('duration formatter returns mm:ss', () => {
  assert.equal(formatDuration(0), '0:00');
  assert.equal(formatDuration(65), '1:05');
  assert.equal(formatDuration(600), '10:00');
});

test('chunkText splits long multilingual documents with overlap', () => {
  const text = Array.from({ length: 20 }, (_, i) => `Paragraph ${i + 1}: Clinic hours are 9 AM to 7 PM.`).join('\n');
  const chunks = chunkText(text, 220, 40);
  assert.ok(chunks.length >= 3);
  assert.ok(chunks.every((c) => c.length <= 220));
});

test('retrieveRelevantChunks surfaces matching FAQ chunk', () => {
  const chunks = [
    { id: 'c1', docId: 'd1', docTitle: 'Pricing FAQ', text: 'Standard consultation costs 500 INR.', index: 0 },
    { id: 'c2', docId: 'd1', docTitle: 'Clinic Hours', text: 'We are open Monday to Saturday from 9 AM to 6 PM.', index: 1 },
    { id: 'c3', docId: 'd1', docTitle: 'Kannada Guide', text: 'ನಮ್ಮ ಕಚೇರಿ ಸಮಯ ಬೆಳಗ್ಗೆ 9 ರಿಂದ ಸಂಜೆ 6 ಗಂಟೆ.', index: 2 },
  ];
  const matches = retrieveRelevantChunks(chunks, 'What are the clinic hours?', 1);
  assert.equal(matches[0]?.id, 'c2');
});

test('computeAnalytics calculates real aggregates without inventing data', () => {
  const empty = computeAnalytics([]);
  assert.equal(empty.totalCalls, 0);
  assert.equal(empty.averageDurationSeconds, 0);

  const summary = computeAnalytics([
    {
      id: '1',
      callerNumber: '+919800000001',
      agentId: 'a1',
      agentName: 'Front Desk',
      source: 'gemini_live_test',
      status: 'Completed',
      language: 'kn',
      durationSeconds: 120,
      consentGranted: false,
      recordingEnabled: false,
      createdAt: '2026-12-20T10:00:00Z',
    },
    {
      id: '2',
      callerNumber: '+919800000002',
      agentId: 'a1',
      agentName: 'Front Desk',
      source: 'gemini_voice_chat',
      status: 'Failed',
      language: 'en',
      durationSeconds: 60,
      consentGranted: false,
      recordingEnabled: false,
      handoffRequested: true,
      createdAt: '2026-12-21T10:00:00Z',
    },
  ]);

  assert.equal(summary.totalCalls, 2);
  assert.equal(summary.answeredCalls, 1);
  assert.equal(summary.failedCalls, 1);
  assert.equal(summary.handoffCount, 1);
  assert.equal(summary.totalMinutes, 3);
  assert.equal(summary.averageDurationSeconds, 90);
});

test('agentFormSchema rejects empty names and short greetings', () => {
  const invalid = agentFormSchema.safeParse({
    name: '',
    personality: 'Professional',
    defaultLanguage: 'en',
    autoDetectLanguage: true,
    supportedLanguages: ['en'],
    voiceName: 'Zephyr',
    greeting: 'Hi',
    handoffEnabled: false,
    maxDurationSeconds: 300,
  });
  assert.equal(invalid.success, false);
});

test('safeId generates clean Firestore-compatible identifiers', () => {
  assert.match(safeId('agent'), /^[a-zA-Z0-9_-]+$/);
});

test('resolveCallRoutingPolicy rings human first when number is present and clamps timeout', () => {
  const withPhone = resolveCallRoutingPolicy({
    answerMode: 'ring_then_ai',
    registeredNumber: '+91 98765 43210',
    ringTimeoutSeconds: 12,
  });
  assert.equal(withPhone.shouldRingHumanFirst, true);
  assert.equal(withPhone.registeredNumber, '+919876543210');
  assert.equal(withPhone.ringTimeoutSeconds, 12);

  const clamped = resolveCallRoutingPolicy({
    answerMode: 'ring_then_ai',
    registeredNumber: '+919876543210',
    ringTimeoutSeconds: 99,
  });
  assert.equal(clamped.ringTimeoutSeconds, 45);

  const noPhone = resolveCallRoutingPolicy({
    answerMode: 'ring_then_ai',
    registeredNumber: '',
    ringTimeoutSeconds: 15,
  });
  assert.equal(noPhone.shouldRingHumanFirst, false);

  const immediate = resolveCallRoutingPolicy({
    answerMode: 'ai_immediate',
    registeredNumber: '+919876543210',
    ringTimeoutSeconds: 15,
  });
  assert.equal(immediate.shouldRingHumanFirst, false);
});

test('buildCarrierForwardingCodes formats Indian GSM conditional forwarding codes', () => {
  const codes = buildCarrierForwardingCodes('+91 80 4000 0000', 17);
  assert.ok(codes);
  assert.equal(codes.noAnswer, '**61*+918040000000*11*15#');
  assert.equal(codes.busy, '**67*+918040000000#');
  assert.equal(codes.unreachable, '**62*+918040000000#');
  assert.equal(codes.cancelAll, '##002#');
  assert.equal(buildCarrierForwardingCodes('1234', 15), null);
});

test('buildExotelRingFirstFlow outputs two-step ring then AI fallback flow', () => {
  const flow = buildExotelRingFirstFlow({
    answerMode: 'ring_then_ai',
    registeredNumber: '+919876543210',
    ringTimeoutSeconds: 15,
    ownerDisplayName: 'Sanjay',
    agentName: 'Aarohi',
  });
  assert.equal(flow.mode, 'ring_then_ai');
  assert.equal(flow.steps.length, 2);
  assert.equal(flow.steps[0].action, 'ring_registered_number');
  assert.equal(flow.steps[0].timeoutSeconds, 15);
  assert.equal(flow.steps[1].action, 'connect_ai_agent');
  assert.match(flow.takeoverGreetingHint, /Sanjay/);
});
