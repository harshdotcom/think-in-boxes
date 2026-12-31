// The order of the course. A lesson may only use ideas from lessons before it.
import { existsSync } from 'node:fs';
export const site = { title: 'Think in Boxes', sub: 'System design from the whole city down to one screw', key: 'tib' };
// three books: what stands between the boxes, what is inside one box, and the box that guesses
export const books = [
  { id: 'out', title: 'Between the boxes', kind: 'High-level design', short: 'HLD', blurb: 'You stand outside at night and look at the whole city: which boxes there are, what travels between them, and what happens when one goes dark.' },
  { id: 'in', title: 'Inside the box', kind: 'Low-level design', short: 'LLD', blurb: 'You open one box and turn on the lamp: objects, principles, all 23 classic patterns, threads, and complete designs in running code.' },
  { id: 'fog', title: 'The box that guesses', kind: 'AI system design', short: 'AI', blurb: 'One box in the city is clever, fast with words and sometimes wrong. How to build around a box that you can never fully trust.' },
];
const P = (n, id, book, title, hue, blurb, groups) => ({ n, id, book, title, hue, blurb, groups, dir: `${n}-${id}`, lessons: groups.flatMap(g => g[1]) });
export const parts = [
  P(1, 'before', 'out', 'Before you draw', 'y', 'What to ask, what to count, and how to compare two designs before the first box is on paper.', [
    ['Know the question', ['what-design', 'requirements', 'estimates']], ['Know the physics', ['latency', 'queueing', 'availability']], ['Decide', ['tradeoffs', 'hld-method']]]),
  P(2, 'way-in', 'out', 'The way in', 'b', 'One tap on a phone has to find a building, get through the door and reach somebody who can answer.', [
    ['Find the door', ['dns', 'connections', 'load-balancing', 'gateway', 'cdn']], ['Speak the same language', ['rest-api', 'rpc-graphql', 'realtime']], ['At the counter', ['stateless', 'auth', 'rate-limiting']]]),
  P(3, 'kept', 'out', 'Where it is kept', 'o', 'Every store is fast at something because it is slow at something else. Learn what each one gave up.', [
    ['One good store', ['choose-store', 'data-model', 'indexes', 'lsm-trees', 'transactions']], ['Keep it near', ['caching', 'cache-trouble']], ['More than one machine', ['replication', 'sharding', 'consistent-hashing', 'hot-keys', 'unique-ids']], ['Special shelves', ['blob-storage', 'search-index', 'geo-index', 'analytics-store', 'sketches']]]),
  P(4, 'truth', 'out', 'Many machines, one truth', 'r', 'Messages get lost, clocks disagree, machines fall silent. How a group of machines can still agree.', [
    ['Expect silence', ['partial-failure', 'timeouts-retries', 'idempotency']], ['How true, how soon', ['cap', 'consistency', 'quorums']], ['Agree', ['consensus', 'locks', 'clocks']], ['Across many stores', ['sagas', 'outbox', 'crdts']]]),
  P(5, 'waits', 'out', 'Work that can wait', 'v', 'Not everything has to happen while the customer is looking. Put it in line, and the whole system breathes.', [
    ['In line', ['queues', 'event-logs', 'delivery', 'backpressure']], ['In motion', ['fan-out', 'streams', 'batch', 'event-sourcing']]]),
  P(6, 'standing', 'out', 'Keep it standing', 'g', 'A design is finished when it survives a bad deploy, a dead region, a thief and the monthly bill.', [
    ['Shape and change', ['services', 'migrations', 'deploys']], ['Under stress', ['circuit-breakers', 'autoscaling', 'observability']], ['Bad days', ['regions', 'recovery', 'threats', 'cost']]]),
  P(7, 'designs-out', 'out', 'Whole designs, from outside', 'y', 'Sixteen complete systems, built up step by step: questions, numbers, first drawing, first failure, better drawing.', [
    ['Warm up', ['d-shortener', 'd-rate-limiter', 'd-kv-store']], ['People and words', ['d-feed', 'd-chat', 'd-notify', 'd-typeahead']], ['Big files and big webs', ['d-video', 'd-drive', 'd-crawler', 'd-editor']], ['Money, seats and streets', ['d-rides', 'd-tickets', 'd-payments', 'd-leaderboard', 'd-metrics']]]),
  P(8, 'objects', 'in', 'Good objects', 'y', 'Who knows what, who does what, and who may touch whom. The three questions under every class.', [
    ['One object', ['what-lld', 'objects', 'encapsulation', 'value-objects']], ['Objects together', ['relationships', 'interfaces', 'composition', 'coupling']], ['Draw them', ['class-diagrams', 'behaviour-diagrams', 'lld-method']]]),
  P(9, 'principles', 'in', 'Principles', 'g', 'SOLID and its neighbours, each shown by the change that hurts when you ignore it.', [
    ['SOLID', ['srp', 'ocp', 'lsp', 'isp', 'dip']], ['And the rest', ['dry-kiss-yagni', 'tell-dont-ask', 'error-design', 'testable', 'smells']]]),
  P(10, 'make-join', 'in', 'Patterns that make and join', 'b', 'Five ways to create objects and seven ways to fit them together.', [
    ['Find your way', ['pattern-map']], ['Make', ['factory-method', 'abstract-factory', 'builder', 'prototype', 'singleton']], ['Join', ['adapter', 'bridge', 'composite', 'decorator', 'facade', 'flyweight', 'proxy']]]),
  P(11, 'act', 'in', 'Patterns that act', 'v', 'Eleven ways to share out the work: who decides, who is told, who can undo.', [
    ['Swap what happens', ['strategy', 'state', 'template-method']], ['Pass it on', ['observer', 'chain', 'command', 'mediator']], ['Walk, save, speak', ['iterator', 'visitor', 'memento', 'interpreter']], ['Put together', ['patterns-together']]]),
  P(12, 'edges', 'in', 'Threads and clean edges', 'r', 'Two things at once, and the lines you must not cross: code that stays right under pressure and stays easy to change.', [
    ['Two at once', ['races', 'thread-locks', 'deadlock', 'producer-consumer', 'async']], ['Clean edges', ['layers', 'repository', 'db-locks', 'aggregates']]]),
  P(13, 'designs-in', 'in', 'Whole designs, from inside', 'o', 'Fourteen complete designs in running code: ask, name, draw, write, and then survive a new wish.', [
    ['Machines', ['o-parking', 'o-vending', 'o-elevator']], ['Tools', ['o-lru', 'o-limiter', 'o-logger', 'o-pubsub', 'o-scheduler']], ['Games, money, seats', ['o-tictactoe', 'o-chess', 'o-splitwise', 'o-seats', 'o-filesystem']], ['All of it', ['o-dabba']]]),
  P(14, 'predict', 'fog', 'Systems that predict', 'y', 'A model that learned from yesterday has to be useful today: data, features, two-stage ranking, experiments and slow decay.', [
    ['Learn', ['ml-or-not', 'ml-metrics', 'training-data', 'features']], ['Serve', ['two-stage', 'serve-predictions', 'experiments', 'drift']]]),
  P(15, 'write', 'fog', 'Systems that write', 'g', 'A language model is one box with odd habits. Learn its costs, feed it well, give it tools, and check what comes out.', [
    ['The box itself', ['llm-box', 'llm-numbers', 'llm-serving']], ['Give it knowledge', ['context', 'rag', 'vector-search']], ['Give it hands', ['tools', 'agent-patterns', 'durable-agents']], ['Do not trust it blindly', ['guardrails', 'llm-evals', 'llm-gateway']]]),
  P(16, 'designs-fog', 'fog', 'Whole designs, with a guess inside', 'b', 'Ten complete AI systems, from a lunch recommender to a voice agent, and the class design of an agent in code.', [
    ['It predicts', ['a-recommend', 'a-fraud', 'a-eta', 'a-moderation']], ['It writes', ['a-support', 'a-docs', 'a-coding', 'a-voice', 'a-images']], ['Inside the agent', ['a-agent-code']]]),
  P(17, 'your-turn', 'out', 'Your turn', 'r', 'Three practice interviews, one big design of your own, and what to read next.', [
    ['Practise', ['interview-hld', 'interview-lld', 'interview-ai']], ['Build', ['capstone', 'what-next']]]),
];
export const start = ['meet', 'how-to-use', 'every-diagram', 'setup'];
export const refs = ['trade-sheet', 'numbers-sheet', 'lld-sheet', 'other-languages'];
const at = p => new URL('../content/' + p, import.meta.url).pathname;
export function lessonFiles() {
  const out = []; const add = (id, path, o) => { if (existsSync(path)) out.push({ id, path, ...o }); };
  for (const id of start) add(id, at(`0-start/${id}.md`), { kind: 'start' });
  for (const p of parts) for (const [group, ids] of p.groups) for (const id of ids) add(id, at(`${p.dir}/${id}.md`), { kind: 'lesson', part: p, group, no: p.lessons.indexOf(id) + 1 });
  for (const id of refs) add(id, at(`reference/${id}.md`), { kind: 'ref' });
  return out;
}
if (process.argv[1]?.endsWith('course.mjs')) { const n = parts.flatMap(p => p.lessons); console.log(n.length, new Set(n).size, books.map(b => [b.short, parts.filter(p => p.book === b.id).flatMap(p => p.lessons).length])); }
