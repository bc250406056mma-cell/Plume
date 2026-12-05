import { extractDecisionCall, requestDecision, decisionRouteHandler } from '../src/security/decisions';
import { extractToolCalls } from '../src/tools/registry';

// 0. The decision fence must NOT be picked up by the tool extractor
{
  const t = '```decision\nquestion: A or B?\noption: A | x\noption: B | y\n```';
  const tc = extractToolCalls(t, true);
  if (tc.length !== 0) throw new Error('FAIL: decision fence leaked into tools: ' + JSON.stringify(tc));
  console.log('tool-extractor isolation OK');
}


// 1. Parsing
const good = [
  'Working on it. Choice:',
  '```decision',
  'question: Which database should this feature use?',
  'option: PostgreSQL | Relational integrity, joins, migrations',
  'option: MongoDB | Flexible schema, faster to prototype',
  '```',
  'Let me know!',
].join('\n');
const c = extractDecisionCall(good);
if (!c) throw new Error('FAIL: did not parse valid decision block');
if (c.question !== 'Which database should this feature use?') throw new Error('FAIL: question: ' + c.question);
if (c.options.length !== 2 || c.options[0].id !== 'o1' || c.options[1].id !== 'o2') throw new Error('FAIL: options: ' + JSON.stringify(c.options));
if (c.options[0].label !== 'PostgreSQL' || c.options[0].description !== 'Relational integrity, joins, migrations') throw new Error('FAIL: opt parse');
const cleaned = good.split(c.raw).join('').trim();
if (cleaned.includes('```decision')) throw new Error('FAIL: fence not stripped from history copy');
console.log('parse OK ->', JSON.stringify(c.options));

// 2. Invalid: single option / missing question must NOT pause the turn
if (extractDecisionCall('```decision\nquestion: x?\noption: only-one\n```')) throw new Error('FAIL: accepted 1 option');
if (extractDecisionCall('```decision\noption: a\noption: b\n```')) throw new Error('FAIL: accepted missing question');
if (extractDecisionCall('plain text, no fence')) throw new Error('FAIL: false positive');
console.log('reject OK');

// 3. Round-trip: emit event -> answer via route handler -> promise resolves
(async () => {
  const events: any[] = [];
  const write = (chunk: string) => { events.push(JSON.parse(chunk.replace(/^data: /, '').trim())); };
  const p = requestDecision(write as any, c!);
  const ev = events.find(e => e.decision);
  if (!ev || !ev.decision.id || ev.decision.options.length !== 2) throw new Error('FAIL: no decision event');
  console.log('event OK ->', ev.decision.id, '|', ev.decision.question);

  // resolve through the express handler (mock req/res)
  let status = 0, body: any = null;
  decisionRouteHandler(
    { body: { id: ev.decision.id, optionId: 'o2' } } as any,
    { status: (s: number) => ({ json: (b: any) => { status = s; body = b; } }), json: (b: any) => { body = b; } } as any,
  );
  const answer = await p;
  if (!answer || answer.optionId !== 'o2') throw new Error('FAIL: resolve: ' + JSON.stringify(answer));
  if (status === 404) throw new Error('FAIL: route returned 404');
  console.log('answer OK ->', JSON.stringify(answer), 'res:', JSON.stringify(body));

  // 4. Answering twice → 404 (no double-resume)
  let second = 0;
  decisionRouteHandler(
    { body: { id: ev.decision.id, optionId: 'o1' } } as any,
    { status: (s: number) => { second = s; return { json: () => {} }; }, json: () => {} } as any,
  );
  if (second !== 404) throw new Error('FAIL: double answer not rejected, status=' + second);
  console.log('double-answer 404 OK');
  console.log('ALL DECISION TESTS PASSED');
})();
