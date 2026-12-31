---
title: "The class design of an agent"
key: Agent in code
lead: "An agent is a loop around a model, and the model is its smallest part. Here is the rest in two hundred lines of typed Python: tools, rules, memory, a log of events, and tests that need no model at all."
hook: "Open the box and you find mostly drawers: a book, rules, tools, a desk. Maybe sits in the smallest one. The others decide whether it can do harm."
links: "agent-patterns: when an agent is worth it at all; durable-agents: the reason for the log; event-sourcing: state is calculated and not stored; dip: the loop knows interfaces, never vendors; chain: many rules, asked one after the other; command: a wish that can be kept, checked and refused"
terms: "agent runtime = the program around the model that runs the loop, the tools, the rules and the log; event = something that has happened, written down once and never changed; fold = calculating the present state by walking through all events; stand-in model = a few fixed answers in place of a real model, so that a test gives the same result every time; verdict = the decision of a rule about one wish: yes, ask a person, or no"
docs: "Running agents, OpenAI Agents SDK | https://raw.githubusercontent.com/openai/openai-agents-python/main/docs/running_agents.md; Event Sourcing, Martin Fowler | https://martinfowler.com/eaaDev/EventSourcing.html"
---
```scene alt="Juhi has opened a large box. Inside are drawers labelled log, rules, tools and memory, a gear, and in the smallest compartment sits a tiny Maybe."
const g=fog(); juhi(58,g,{look:'r',mood:'happy',pose:'point'}); box(120,g-164,336,164,'',{fill:'steel2',r:8}); box(130,g-154,196,68,'log',{fill:'v',size:22}); box(130,g-78,94,68,'rules',{fill:'r',size:19}); box(232,g-78,94,68,'tools',{fill:'g',size:19}); box(334,g-154,112,46,'memory',{fill:'y',size:17}); gear(364,g-46,24); box(396,g-100,50,90,'',{fill:'dark',r:5}); maybe(421,g-12,{k:.5,look:'l',mood:'happy'});
```

::: why
The model is the part that you cannot test, cannot repair and will exchange within a year. Everything that must be **certain** therefore has to live outside of it: who may do what, what has happened already, when it is over. If these things are mixed into one long function with the calls to a vendor, you can check none of them without paying for tokens. So cut along the line between *guessing* and *knowing*. On the side of knowing, everything becomes ordinary code, and ordinary code can be proved wrong in a hundredth of a second.
:::

::: talk
bhola: The vendor has an agent in ten lines! Why do you write two hundred?
juhi: What does theirs do if the machine dies while it pays?
bhola: It is... very friendly?
gadbad grin: I like it already.
:::

## Ask, then say what is out | ask | one run, stopped anywhere, goes on correctly

| Question | Answer | What follows |
| --- | --- | --- |
| How long does a run live? | seconds or days | the state cannot be in memory |
| May it change things? | yes, some need a person's yes | rules, and a way to wait |
| May the machine die at any point? | yes, and nothing is done twice | a log, and a key for each deed |
| Which model? | several, and new ones each year | an interface |
| How long may the talk get? | longer than the desk | a memory that chooses |
| **Left out** | streaming words, tools side by side, a screen for approvals | they fit in later |

The kits of the vendors have the same organs. The documentation of OpenAI's Agents SDK (read in December 2026) describes a loop that calls the model, ends on a final text, runs tools and begins again. It has a limit called `max_turns`, a switch that returns an unknown tool to the model as an error, and pauses for approval. Build it once yourself, and you can judge any of them.

## Name the objects | the boxes | the loop knows four interfaces and no vendor

```class alt="Loop has many Tools and knows the interfaces Model, Memory, Policy and Log. Script implements Model, LastRounds implements Memory and AskAbove implements Policy." gx=46
class Loop @1.2,0
- max_rounds: int
+ run(run_id, log) -> Status
class Tool @2.5,0
+ name: str
+ writes: bool
+ run(args, key) -> str
interface Model @0,1
+ reply(prompt) -> Reply
interface Memory @1,1
+ prompt(events) -> list
interface Policy @2,1
+ judge(wish, tool) -> Verdict
interface Log @0,0
+ events() -> list
+ append(event, at)
class Script @0,2
class LastRounds @1,2
- keep: int
class AskAbove @2,2
- limit: int
Loop o-- Tool "by name"
Loop --> Model {from=b to=t}
Loop --> Memory
Loop --> Policy
Loop --> Log
Script ..|> Model
LastRounds ..|> Memory
AskAbove ..|> Policy
```

Look for what the loop does **not** have: a field for its state. It holds helpers and one number. Everything about a particular run is in the log that it is handed, so one `Loop` object can serve a thousand runs, [like any good server](@stateless).

## What has happened? | events | five kinds of lines, and the state follows from them

First the words. A **wish** is what the model asks for. It becomes a **call** when our code gives it a number.

```py run as=words hl="type Event || at != len"
from dataclasses import dataclass, field
from typing import Protocol

type Args = dict[str, str]


@dataclass(frozen=True)
class Wish:
    tool: str
    args: Args


@dataclass(frozen=True)
class Call:
    id: str
    wish: Wish


@dataclass(frozen=True)
class Asked:
    text: str


@dataclass(frozen=True)
class Planned:
    calls: tuple[Call, ...]


@dataclass(frozen=True)
class Decided:
    call_id: str
    yes: bool
    by: str


@dataclass(frozen=True)
class Returned:
    call_id: str
    text: str


@dataclass(frozen=True)
class Finished:
    text: str
    good: bool


type Event = Asked | Planned | Decided | Returned | Finished


class SomebodyElse(Exception):
    """Another worker has written to this run."""


class Log(Protocol):
    def events(self) -> list[Event]: ...
    def append(self, event: Event, at: int) -> None: ...


@dataclass
class ListLog:
    lines: list[Event] = field(default_factory=list)

    def events(self) -> list[Event]:
        return list(self.lines)

    def append(self, event: Event, at: int) -> None:
        if at != len(self.lines):
            raise SomebodyElse
        self.lines.append(event)
```

`append` wants to know **at which place** the line should stand. If two workers go on with the same run, both want to write line 7, and the second one is refused. In a database it is the primary key `(run_id, line)`.

```cells alt="The log of a run: asked, planned c0 find order, returned, planned c1 refund, decided yes by Mira, returned, finished." cw=94
kind | Asked {b} | Planned {m} | Returned {g} | Planned {m} | Decided {y} | Returned {g} | Finished
what | B7 was late | c0 find | 62 min late | c1 refund | c1 yes | c1 paid | done
> green: the world.   mint: the model.   yellow: a person.   Nobody can change a line that is written
```

What is the state of this run? We do not store it, we calculate it. Walking through the events and keeping the sum is called a **fold**.

```py run type as=look after=words hl="match event"
@dataclass
class Now:
    length: int = 0
    rounds: int = 0
    calls: int = 0
    open: dict[str, Call] = field(default_factory=dict)
    decided: dict[str, bool] = field(default_factory=dict)
    end: Finished | None = None


def look(events: list[Event]) -> Now:
    now = Now(length=len(events))
    for event in events:
        match event:
            case Planned(calls):
                now.rounds += 1
                now.calls += len(calls)
                now.open |= {call.id: call for call in calls}
            case Decided(call_id, yes):
                now.decided[call_id] = yes
            case Returned(call_id):
                del now.open[call_id]
            case Finished():
                now.end = event
            case Asked():
                pass
    return now
```

## One turn, one line | the loop | look, take one step, write it down

```state gx=120 gy=76 alt="A run is thinking, then acting, then thinking again. From acting it can wait for a person and return. From thinking it ends as done or stopped."
t: state "Thinking" "no open call" @0,0 {c=m}
a: state "Acting" "a call is open" @1.2,0
w: state "Waiting" "no worker at all" @2.4,0 {c=v}
d: final "Finished" "good" @0,1
s: bad "Finished" "stopped" @1.2,1
[*] @-0.9,0
[*] -> t
t -> a "wishes" {ly=-4}
a -> t "all returned" {from=t to=t}
a -> w "needs a yes"
w -> a "decided" {from=b to=b}
t -> d "text"
t -> s "too many rounds"
```

The other pieces are small. A tool gets a **key**, so that whoever pays can recognise a repetition. The verdicts have an order, so that the strictest of many rules is a `max`.

```py run as=loop after=look hl="log.append(event, at=now.length) || key = f"
from collections.abc import Callable
from enum import IntEnum, StrEnum


@dataclass(frozen=True)
class Say:
    text: str


type Reply = Say | list[Wish]
type Prompt = list[tuple[str, str]]  # who, text


class Model(Protocol):
    def reply(self, prompt: Prompt) -> Reply: ...


class Memory(Protocol):
    def prompt(self, events: list[Event]) -> Prompt: ...


@dataclass(frozen=True)
class Tool:
    name: str
    writes: bool
    run: Callable[[Args, str], str]


class Verdict(IntEnum):
    YES = 0
    ASK = 1
    NO = 2


class Policy(Protocol):
    def judge(self, wish: Wish, tool: Tool) -> Verdict: ...


class Status(StrEnum):
    DONE = "done"
    WAITING = "waiting for a person"


@dataclass(frozen=True)
class Loop:
    model: Model
    memory: Memory
    policy: Policy
    tools: dict[str, Tool]
    max_rounds: int = 8

    def run(self, run_id: str, log: Log) -> Status:
        while True:
            events = log.events()
            now = look(events)
            if now.end:
                return Status.DONE
            event: Event | None
            if now.open:
                call = next(iter(now.open.values()))
                event = self.act(run_id, call, now.decided.get(call.id))
                if event is None:
                    return Status.WAITING
            elif now.rounds >= self.max_rounds:
                event = Finished("stopped: too many rounds", False)
            else:
                event = self.think(events, now.calls)
            log.append(event, at=now.length)

    def think(self, events: list[Event], used: int) -> Event:
        reply = self.model.reply(self.memory.prompt(events))
        if isinstance(reply, Say):
            return Finished(reply.text, good=True)
        numbered = enumerate(reply, start=used)
        return Planned(tuple(Call(f"c{n}", w) for n, w in numbered))

    def act(self, run_id: str, call: Call, yes: bool | None) -> Event | None:
        tool = self.tools.get(call.wish.tool)
        if tool is None:
            names = ", ".join(self.tools)
            return Returned(call.id, f"error: unknown, try {names}")
        verdict = self.policy.judge(call.wish, tool)
        if verdict is Verdict.NO:
            return Returned(call.id, "refused by a rule")
        if verdict is Verdict.ASK and yes is None:
            return None
        if verdict is Verdict.ASK and not yes:
            return Returned(call.id, "a person said no")
        key = f"{run_id}/{call.id}"
        try:
            return Returned(call.id, tool.run(call.wish.args, key))
        except (ValueError, KeyError) as e:
            return Returned(call.id, f"error: {e}")
```

Read `run` aloud: look, take **one** step, write **one** line, begin again. There is no variable that survives a turn. That is why it does not matter where the program dies: the next worker looks at the log and is exactly where the first one was. And note that the rules are asked at the moment of *doing*. If a rule became stricter while the run waited for Mira, her yes no longer helps.

::: trap A clever prompt instead of a rule
"Never refund more than ₹200" belongs into the prompt too, since it saves useless wishes. But it is a *hint* there. In `act` it is a wall. If you find a sentence in your prompt whose breaking would cost money, look for the line of code that enforces it.
:::

## Try it with a stand-in | memory, rule, script | each piece in under fifteen lines

```py run as=kit after=loop hl="turn = sum"
@dataclass(frozen=True)
class LastRounds:
    keep: int = 6

    def prompt(self, events: list[Event]) -> Prompt:
        rounds: list[Prompt] = [[]]
        for event in events:
            match event:
                case Asked(text):
                    rounds[0].append(("person", text))
                case Planned(calls):
                    names = ", ".join(c.wish.tool for c in calls)
                    rounds.append([("model", names)])
                case Returned(_, text):
                    rounds[-1].append(("tool", text))
        first, rest = rounds[0], rounds[1:]
        return first + [line for r in rest[-self.keep :] for line in r]


@dataclass(frozen=True)
class AskAbove:
    limit: int

    def judge(self, wish: Wish, tool: Tool) -> Verdict:
        if not tool.writes:
            return Verdict.YES
        rupees = wish.args.get("rupees", "")
        small = rupees.isdigit() and int(rupees) <= self.limit
        return Verdict.YES if small else Verdict.ASK


@dataclass(frozen=True)
class Script:
    replies: list[Reply]

    def reply(self, prompt: Prompt) -> Reply:
        turn = sum(who == "model" for who, _ in prompt)
        return self.replies[min(turn, len(self.replies) - 1)]


paid: dict[str, int] = {}


def refund(args: Args, key: str) -> str:
    paid.setdefault(key, int(args["rupees"]))
    return f"paid {paid[key]} rupees"


find = Tool("find", False, lambda args, key: "B7: 62 min late")
pay = Tool("refund", True, refund)
tools = {t.name: t for t in (find, pay)}
script = Script(
    [
        [Wish("find", {"id": "B7"})],
        [Wish("refund", {"id": "B7", "rupees": "480"})],
        Say("I am sorry. The refund is on its way."),
    ]
)
agent = Loop(script, LastRounds(), AskAbove(200), tools)
```

If the amount is missing or cannot be read, `AskAbove` fetches a person: a rule that does not understand must never say yes. (Here the model writes the amount, to keep the example short. In [the support design](@a-support) code calculates it.)

`Script` looks at the prompt to find out which turn it is. Like a real model it [remembers nothing](@llm-box), and that will be useful in a moment. Note also how `LastRounds` cuts: always between two **rounds**, never between a wish and its result, since a model that sees one without the other gets confused, and some services refuse such a prompt.

```py run after=kit
log = ListLog([Asked("B7 was an hour late, for ten people")])
print(agent.run("run-1", log), paid)

log.append(Decided("c1", yes=True, by="Mira"), at=len(log.lines))
print(agent.run("run-1", log), paid)
for event in log.lines:
    print("  ", event)
```

Between the two calls of `run` may lie one second or one night. No program is waiting. There is only a log whose last line is a wish.

## Kill it everywhere | the test | cut the log at each line, and nothing is paid twice

Here is the reward. We take the finished log and cut it off after the first line, after the second, and so on. Each piece is what a crash would have left behind. From each one a fresh worker goes on.

```py run after=kit hl="for cut in range"
def finish(log: ListLog) -> None:
    while agent.run("run-1", log) is Status.WAITING:
        open_call = next(iter(look(log.lines).open))
        log.append(Decided(open_call, True, "Mira"), len(log.lines))


whole = ListLog([Asked("B7 was an hour late")])
finish(whole)
for cut in range(1, len(whole.lines) + 1):
    piece = ListLog(whole.lines[:cut])
    finish(piece)
    assert piece.lines == whole.lines, cut
    assert paid == {"run-1/c1": 480}, cut
print(f"{len(whole.lines)} crashes, paid once: {paid}")

typo = Script([[Wish("fnd", {})]])
lost = Loop(typo, LastRounds(), AskAbove(0), tools)
log = ListLog([Asked("Where is B7?")])
lost.run("run-2", log)
print(look(log.lines).rounds, "rounds,", log.lines[-1])
```

One of the cuts lies exactly between *paid* and *written down*. There the tool is called a second time, with the same key, and `paid` stays as it is. If you take the key away, this test turns red. The second test shows a model that calls a tool with a wrong name for ever: it gets a helpful error eight times, and then code ends it.

::: predict You write `max_rounds` tests, tests for rules and crash tests. How many of them need a real model, and what remains untested?
---
None. All of them are about the side that knows. What remains is the side that guesses: does the model *choose* the right tool, does it write kindly? That is no test with one right answer, but [an exam with many cases](@llm-evals). Keep the two apart. The first kind runs at each change in a second, the second kind before each release and costs money.
:::

```seq alt="A request starts a run. The worker writes events, meets a wish that needs a yes, and leaves. In the evening Mira says yes, which is written as an event and wakes another worker, which goes on and finishes."
actors: s "Chat service" app, w "Worker 1" worker, l "Log" log, p "Mira" person, x "Worker 2" worker
s ->> w: run-1
w -> l: look, one step, one line
w -> l: planned: refund ₹480
w -> w: verdict: ask
note w: ends. Nothing is running
... two hours
p -> l: decided: yes
l ->> x: run-1 can go on
x -> l: look: c1 open, yes
x -> x: pay, key = run-1/c1
x -> l: returned, finished
```

::: bhola Give it a colleague
"It knows nothing about recipes. Give it a second assistant, one who only knows food. And they should talk to each other!" Which class do you add, and which one do you change?
---
None and none. A colleague is a **tool**: it gets a question and returns a text. That a loop with its own model works inside is nobody's business outside.

```py run after=kit
def colleague(name: str, loop: Loop) -> Tool:
    def ask(args: Args, key: str) -> str:
        log = ListLog([Asked(args["question"])])
        if loop.run(key, log) is Status.WAITING:
            return "needs a person, please ask differently"
        end = look(log.lines).end
        return end.text if end else "no answer"

    return Tool(name, False, ask)


cook = Loop(Script([Say("Yes, ghee.")]), LastRounds(), AskAbove(0), {})
wish = Wish("ask_cook", {"question": "Is there milk in it?"})
boss = Loop(
    Script([[wish], Say("The cook says: ghee, so yes.")]),
    LastRounds(),
    AskAbove(0),
    {"ask_cook": colleague("ask_cook", cook)},
)
log = ListLog([Asked("Can I eat the dal? I cannot have milk.")])
print(boss.run("run-3", log), "|", log.lines[-1])
```

Because a loop fits into a tool, trees of any depth are possible ([composite](@composite) again). The colleague starts with an empty desk and hands back one sentence, and that is its real use: the boss's desk stays clean. In a real system its log is stored too, under the key it was given.
:::

## What they may ask next | defend | the price of each choice

::: ask Where do you put the budget?
Beside `max_rounds`. Let `Planned` and `Finished` carry the tokens that the reply has cost, add them up in `look`, and end the run when the sum is too high. It is one more line in the fold and one more `elif`. Since the sum comes from the log, a crash does not reset it.
:::

::: ask How do two tools run at the same time?
`now.open` already holds all of them. Read tools may run side by side, and each result becomes its own line in the order in which they arrive. Then `append` needs one writer who collects the results, or a new try after `SomebodyElse`. Let write tools go on one after the other: the time saved is small, and an unclear order is dear.
:::

::: ask A log of ten thousand lines: do you walk through all of them on each turn?
For fifty lines nobody notices, compared with a model call of a second. For long runs store the calculated `Now` with the number of its last line, a [snapshot](@event-sourcing), and walk on from there. It can be thrown away at any time, because the log is the truth.
:::

::: ask Would you use this in production, or a finished kit?
Often a kit, for the loop and for durable runs. What I would not give away are the rules, the tools and the log, since they are *my* business. So I look at each kit with three questions: can I stop a call before it runs? Can I go on after a crash at any line? Can I test all of it without a model?
:::

::: draw A new vendor and a stricter rule
On Monday a second vendor is added, to be used when the first one fails. And refunds are now forbidden at night, whatever the amount. Draw only the new boxes and their arrows. Which old boxes did you have to touch?
---
```class alt="Fallback implements Model and has two Models. Strictest implements Policy and has many Policies. NotAtNight implements Policy." gx=60
interface Model @0,0
+ reply(prompt) -> Reply
interface Policy @2,0
+ judge(wish, tool) -> Verdict
class Fallback @0,1
- first: Model
- second: Model
class Strictest @1.4,1
- rules: list[Policy]
class NotAtNight @2.6,1
- clock: Clock
Fallback ..|> Model
Strictest ..|> Policy
NotAtNight ..|> Policy
```
None of the old ones. `Fallback` is a model that asks two models. `Strictest` is a rule that asks many rules, and its body is one line: `max(rule.judge(wish, tool) for rule in self.rules)`. And `NotAtNight` gets its clock from outside, or you could test it only at night.
:::

::: quiz A worker dies after the payment and before `log.append`. Why is the customer not paid twice?
- [ ] The loop remembers in a variable that it has paid
- [ ] The log prevents a call from being repeated
- [x] The call is repeated, but with the same key, and the payment side knows it
---
Nothing in our program knows about the payment, since the line is missing. So the call will be made again. What makes it harmless is the key from run and call, which is the same the second time.
:::
