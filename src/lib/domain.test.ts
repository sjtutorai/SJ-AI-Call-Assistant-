import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCarrierForwardingCodes,
  buildExotelRingFirstFlow,
  buildNativeRuleMap,
  canTransitionCallStatus,
  chunkText,
  computeAnalytics,
  detectLanguageFromText,
  formatDuration,
  normalizePhoneMatchKey,
  parseContactsImport,
  parseJsonBodySafe,
  resolveCallRoutingPolicy,
  resolveIncomingCallerRule,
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

  const knFlow = buildExotelRingFirstFlow({
    answerMode: 'ring_then_ai',
    registeredNumber: '+919876543210',
    ringTimeoutSeconds: 15,
    ownerDisplayName: 'SJ',
    agentName: 'Aarohi',
    language: 'kn',
  });
  assert.match(knFlow.takeoverGreetingHint, /ನಮಸ್ಕಾರ/);

  const hiFlow = buildExotelRingFirstFlow({
    answerMode: 'ring_then_ai',
    registeredNumber: '+919876543210',
    ringTimeoutSeconds: 15,
    ownerDisplayName: 'SJ',
    agentName: 'Aarohi',
    language: 'hi',
  });
  assert.match(hiFlow.takeoverGreetingHint, /नमस्ते/);
});

test('detectLanguageFromText identifies Kannada, Hindi, Romanized phrases, and English', () => {
  assert.equal(detectLanguageFromText('ನಮಸ್ಕಾರ, ಸಮಯ ತಿಳಿಸಿ', 'en'), 'kn');
  assert.equal(detectLanguageFromText('मुझे अपॉइंटमेंट चाहिए', 'en'), 'hi');
  assert.equal(detectLanguageFromText('namaskara appointment beku', 'en'), 'kn');
  assert.equal(detectLanguageFromText('mujhe insaan se baat karni hai', 'en'), 'hi');
  assert.equal(detectLanguageFromText('What are your business hours?', 'en'), 'en');
  assert.equal(detectLanguageFromText('', 'kn'), 'kn');
});

test('normalizePhoneMatchKey aligns Indian mobile formats to last 10 digits', () => {
  assert.equal(normalizePhoneMatchKey('+91 98450 12345'), '9845012345');
  assert.equal(normalizePhoneMatchKey('09845012345'), '9845012345');
  assert.equal(normalizePhoneMatchKey('98450-12345'), '9845012345');
  assert.equal(normalizePhoneMatchKey('12345'), '12345');
});

test('resolveIncomingCallerRule enforces VIP allow, spam block, straight-to-AI, and defaults', () => {
  const contacts = [
    { id: 'c1', name: 'Appa', phone: '+91 98450 12345', label: 'Family', rule: 'allow_human_only' as const },
    { id: 'c2', name: 'Telemarketer', phone: '9000011111', label: 'Spam', rule: 'block' as const, isSpam: true },
    { id: 'c3', name: 'Delivery', phone: '08040001234', rule: 'ai_immediate' as const },
    { id: 'c4', name: 'Clinic Client', phone: '9988776655', rule: 'ring_then_ai' as const },
  ];

  const vip = resolveIncomingCallerRule(contacts, '09845012345', 'ai_immediate');
  assert.equal(vip.displayName, 'Appa');
  assert.equal(vip.rule, 'allow_human_only');
  assert.equal(vip.shouldRingHuman, true);
  assert.equal(vip.shouldSendToAi, false);
  assert.equal(vip.shouldBlock, false);

  const blocked = resolveIncomingCallerRule(contacts, '+91 90000 11111', 'ring_then_ai');
  assert.equal(blocked.shouldBlock, true);
  assert.equal(blocked.isSpam, true);

  const aiOnly = resolveIncomingCallerRule(contacts, '+918040001234', 'ring_then_ai');
  assert.equal(aiOnly.rule, 'ai_immediate');
  assert.equal(aiOnly.shouldRingHuman, false);
  assert.equal(aiOnly.shouldSendToAi, true);

  const ringFirst = resolveIncomingCallerRule(contacts, '9988776655', 'ai_immediate');
  assert.equal(ringFirst.shouldRingHuman, true);
  assert.equal(ringFirst.shouldSendToAi, true);

  const unknown = resolveIncomingCallerRule(contacts, '+91 77777 66666', 'ring_then_ai');
  assert.equal(unknown.matchedContact, null);
  assert.equal(unknown.displayName, '+91 77777 66666');
  assert.equal(unknown.shouldRingHuman, true);
  assert.equal(unknown.shouldSendToAi, true);
});

test('parseContactsImport parses vCard (.vcf) and CSV rows while skipping invalid entries', () => {
  const vcf = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    'FN:Appa',
    'TEL;TYPE=CELL:+91 98450 12345',
    'NOTE:Family',
    'END:VCARD',
    'BEGIN:VCARD',
    'VERSION:3.0',
    'N:Rao;Priya;;;',
    'TEL:09845012345',
    'TEL:08040002222',
    'END:VCARD',
  ].join('\n');

  const vcfContacts = parseContactsImport(vcf);
  assert.equal(vcfContacts.length, 2);
  assert.equal(vcfContacts[0].name, 'Appa');
  assert.equal(vcfContacts[0].label, 'Family');
  assert.equal(vcfContacts[1].name, 'Priya Rao');
  assert.equal(vcfContacts[1].phone, '08040002222');

  const csv = [
    'Name,Phone,Label',
    'Amma,+91 98450 55555,Family',
    'Short,123,Invalid',
    'Duplicate,09845055555,Ignored',
    'Clinic,+91 80 4111 2222,Work',
  ].join('\n');

  const csvContacts = parseContactsImport(csv);
  assert.equal(csvContacts.length, 2);
  assert.equal(csvContacts[0].name, 'Amma');
  assert.equal(csvContacts[1].name, 'Clinic');
});

test('buildNativeRuleMap maps normalized 10-digit keys to caller rules and skips short numbers', () => {
  const ruleMap = buildNativeRuleMap([
    { id: '1', name: 'Appa', phone: '+91 98450 12345', rule: 'allow_human_only' },
    { id: '2', name: 'Spam', phone: '09000011111', rule: 'block', isSpam: true },
    { id: '3', name: 'Bad', phone: '123', rule: 'ai_immediate' },
  ]);
  assert.deepEqual(ruleMap, {
    '9845012345': 'allow_human_only',
    '9000011111': 'block',
  });
});

test('parseJsonBodySafe handles valid JSON, error JSON, and non-JSON proxy/HTML error pages', () => {
  const ok = parseJsonBodySafe<{ reply: string }>('{"reply":"Hello"}', 200, 'application/json');
  assert.equal(ok.ok, true);
  assert.equal(ok.data?.reply, 'Hello');

  const apiErr = parseJsonBodySafe<{ error: string }>(
    '{"error":"GEMINI_API_KEY missing"}',
    503,
    'application/json'
  );
  assert.equal(apiErr.ok, false);
  assert.equal(apiErr.errorText, 'GEMINI_API_KEY missing');

  const proxyPage = parseJsonBodySafe(
    'The page cannot be displayed because an internal server error has occurred.',
    502,
    'text/html'
  );
  assert.equal(proxyPage.ok, false);
  assert.equal(proxyPage.data, null);
  assert.match(proxyPage.errorText || '', /temporarily unavailable/i);

  const timeoutPage = parseJsonBodySafe('The page could not be loaded (timeout)', 504, 'text/plain');
  assert.equal(timeoutPage.ok, false);
  assert.match(timeoutPage.errorText || '', /too long/i);

  const page200Html = parseJsonBodySafe('The page cannot be found', 200, 'text/html');
  assert.equal(page200Html.ok, false);
  assert.match(page200Html.errorText || '', /error page/i);

  const notFound = parseJsonBodySafe('<!doctype html><html></html>', 404, 'text/html');
  assert.equal(notFound.ok, false);
  assert.match(notFound.errorText || '', /not found/i);

  const tooLarge = parseJsonBodySafe('Payload too large', 413, 'text/plain');
  assert.equal(tooLarge.ok, false);
  assert.match(tooLarge.errorText || '', /too large/i);

  const emptyOk = parseJsonBodySafe('', 204, null);
  assert.equal(emptyOk.ok, true);
  assert.equal(emptyOk.data, null);

  const emptyErr = parseJsonBodySafe('   ', 500, null);
  assert.equal(emptyErr.ok, false);
  assert.match(emptyErr.errorText || '', /HTTP 500/);
});

