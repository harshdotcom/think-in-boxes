---
title: "Workflow or agent: who decides the next step?"
key: Agent patterns
lead: "Several model calls can be put together in a handful of ways. In a workflow your code knows the path. In an agent the model chooses it. Learn five workflows, the agent loop, and the rules that end it."
hook: "With rails you know where you will arrive, and when. With a map in its hands Maybe can go where no rails lead, and also in circles."
links: "chain: the first pattern, with models in the links; state: a workflow is a state machine you can draw before it runs; sagas: many steps, and what to do when the fourth one fails; fan-out: parallel calls are the same shape; a-agent-code: the class design of the loop"
terms: "workflow = model calls and tools on a path that code has fixed; agent = a model that chooses its next step itself, in a loop, until it is done or stopped; router = a call that only decides which branch comes next; orchestrator = a model that cuts a task into parts and hands them to workers; evaluator = a second call that judges a draft and says what to repair; stopping rule = a limit in code that ends the loop"
docs: "Building effective agents, Anthropic, 2024 | https://www.anthropic.com/engineering/building-effective-agents; Towards a science of scaling agent systems, Google Research, 2026 | https://research.google/blog/towards-a-science-of-scaling-agent-systems-when-and-why-agent-systems-work/; How we built our multi-agent research system, Anthropic, 2025 | https://www.anthropic.com/engineering/multi-agent-research-system"
---
```scene alt="On the left Maybe rides a small cart on straight rails to a flag. On the right a second Maybe stands at a crossing of many paths with a map and scratches its head."
const g=fog(); line(14,g-3,214,g-3,{c:'steel',w:5}); for(let x=20;x<212;x+=16) line(x,g-7,x,g+4,{c:'steel',w:3}); box(38,g-34,76,22,'',{fill:'y',r:5}); circle(54,g-9,7,{fill:'dark',c:'soft'}); circle(98,g-9,7,{fill:'dark',c:'soft'}); maybe(76,g-32,{k:.85,look:'r',mood:'happy'}); sign(196,g,'done',{fill:'g',h:48}); maybe(330,g,{k:1.1,look:'r',mood:'doubt',pose:'shrug',think:'left?\nagain?'}); path('M372 '+(g-6)+'C420 '+(g-20)+' 400 '+(g-70)+' 455 '+(g-76),{c:'soft',w:4,dash:1}); path('M372 '+(g-6)+'C420 '+(g-6)+' 430 '+(g-30)+' 466 '+(g-26),{c:'soft',w:4,dash:1}); path('M290 '+(g-6)+'C250 '+(g-30)+' 262 '+(g-70)+' 236 '+(g-86),{c:'soft',w:4,dash:1}); text(88,g-132,'workflow',{size:16,b:1}); text(424,g-108,'agent',{size:16,b:1});
```

::: why
One call to a model is one guess. A larger task needs several, and then somebody has to decide **what comes next**. If you know the steps beforehand, write them down as code: then you can test each step, name the price, and say how long it takes. If you cannot know them, because step three depends on what step two finds, the model has to choose. Freedom for the model costs you predictability. So give away only as much of it as the task needs, and not one bit more.
:::

::: talk
bhola love: I read about agents! We need ten of them. One for each department.
juhi: What should they do, exactly?
bhola: Sort the mail. Read, choose the department, forward.
juhi grin: That is three steps, and always the same three.
:::

## Five shapes with rails | workflows | chain, route, parallel, orchestrate, evaluate

These names come from a text by Anthropic of December 2024 that many teams use. You know the shapes already from other parts of this course. New is only that some boxes guess.

**1. Chain.** Step by step, each with one small job, and a *check in code* between them. Good when a task has fixed parts: write a menu text, check the forbidden words, translate it.

```flow alt="A chain: write the text, a check in code, translate, done. If the check fails, back to the first step."
a: step "Write" @0,0 {c=m}
b: ask "Price and\nallergens in it?" @1,0
c: step "Translate" @2,0 {c=m}
d: end "Publish" @3,0
a -> b
b -> c "yes"
b -> a "no" {from=b to=b}
c -> d
```

**2. Route.** A small, cheap call sorts, then a specialist works. Each branch has its own prompt, tools and model, so improving refunds cannot spoil recipes.

```flow alt="A router reads the message and sends it to one of three branches: refund, question about food, or a person."
q: start "Message" @0,1
r: ask "What kind?" @1,1
a: step "Refund\nwith tools" @2,0 {c=m}
b: step "Food question\nwith RAG" @2,1 {c=m}
c: sub "A person" @2,2
q -> r
r -> a "refund"
r -> b "food"
r -> c "unclear"
```

**3. Parallel.** Independent parts at the same time, or the *same* question several times with a vote. The time is that of the slowest call, the price is the sum.

**4. Orchestrator and workers.** Like parallel, but the parts are not known before: a first call cuts the task, workers do the pieces, a last call joins the results.

**5. Evaluator.** One call writes, another one judges against clear points, and the first repairs. Good only if two things are true: the judge can really see the mistake, and a hint really helps. Always with a limit on the rounds.

```arch alt="Left: an orchestrator hands parts of a task to three workers, and their results return to be joined. Right: a writer gives a draft to an evaluator, which sends back remarks or lets it pass."
o: model "Orchestrator" "cuts, joins" @0,1
w1: model "Worker" "kitchen 7" @1,0
w2: model "Worker" "kitchen 12" @1,1
w3: model "Worker" "kitchen 31" @1,2
w: model "Writer" "draft" @2,0
e: model "Evaluator" "five clear points" @2,1
f: app "Done" @2,2
o <-> w1
o <-> w2
o <-> w3
w -> e "draft"
e ~> w "point 3 is wrong" {from=r to=r}
e -> f "passed"
```

::: predict A chain has eight steps. Each is right 95 times out of 100, and nobody checks in between. How often is the whole chain right?
---
0.95 to the power of 8 is **66%**. Every third result is wrong, although every step looks excellent.

```chart x="steps without a check" y="whole task right, %" xmax=20 max=100 h=240 alt="Three curves fall with the number of steps: 99 percent a step ends at 82 after twenty steps, 95 percent at 36, 90 percent at 12."
fn g 1..20: 100*0.99**x "99% a step"
fn y 1..20: 100*0.95**x "95% a step"
fn r 1..20: 100*0.90**x "90% a step"
```
So the check between two steps is not decoration. If code can catch half of the errors after each step and have the step done again, the curve becomes much flatter. This is the strongest argument for rails: you know where to put the checks.
:::

## The loop without rails | agent | look, think, act, look again, until done or stopped

An **agent** is the [tool loop](@tools) from the last lesson with an open end. It gets a goal, tools, and room. After each step it sees what happened in the world and chooses the next one.

```state gx=100 alt="An agent as a state machine: think, act, observe, think again. From think it can reach done. From any round code can end it: out of steps, out of money, going in circles, or waiting for a person."
think: state "Think" "what next?" @0,0
act: state "Act" "one tool call" @1,0
see: state "Observe" "result or error" @1,1
done: final "Done" "checked by code" @-1,0
stop: bad "Stopped" "steps, money,\ntime, circles" @2,1
ask: state "Asks a person" @1,2
[*] @0,-0.8
[*] -> think
think -> act "a tool"
act -> see "it ran"
see -> think "next round" {from=l to=b}
think -> done "goal reached"
see -> stop "limit reached"
see -> ask "needs a yes"
```

It is worth its price where the path cannot be known: find the reason why orders from one street fail, repair a bug, research a question. Such tasks have three things in common. The next step depends on the last one, the world gives **honest feedback** (a test passes or not, a row exists or not), and an error can be undone.

What it costs, Anthropic wrote about its own products in 2025: agents used about 4 times the tokens of a chat, and systems of several agents about 15 times.

## Four ways to stop | stopping rules | steps, money, time and circles, counted in code

An agent does not feel that it is lost. It writes, very politely, "let me try once more". So the end is not a request in the prompt but a counter in your loop.

```py run type hl="if self.steps >= || if self.recent.count"
from collections import deque
from dataclasses import dataclass, field


@dataclass
class Limits:
    max_steps: int = 20
    max_dollars: float = 0.50
    max_seconds: float = 120
    steps: int = 0
    dollars: float = 0
    recent: deque[str] = field(default_factory=lambda: deque(maxlen=6))

    def check(self, call: str, cost: float, elapsed: float) -> str | None:
        """Return the reason to stop, or None."""
        if self.steps >= self.max_steps:
            return "too many steps"
        if self.dollars + cost > self.max_dollars:
            return "budget used"
        if elapsed > self.max_seconds:
            return "out of time"
        self.recent.append(call)
        if self.recent.count(call) >= 3:
            return f"going in circles: {call}"
        self.steps += 1
        self.dollars += cost
        return None


# what a confused agent does: the same search with the same result
calls = ["find(B7)", "find(b7)", "menu(7)", "find(B7)", "find(B7)", "find(B7)"]
limits = Limits()
for second, call in enumerate(calls):
    if reason := limits.check(call, cost=0.02, elapsed=second * 4.0):
        print(f"stopped after {limits.steps} steps, {reason}")
        break
```

And what then? A stop is a **normal end**, not a crash. Say what was found, keep the work, and hand it to a person together with the log.

::: trap "Done!"
The model says that it has finished. That is a sentence, not a fact. Let code look: does the row exist, do the tests pass, is every kitchen in the report? An agent is as reliable as the check at its end. If you cannot write that check, think twice about the agent.
:::

## One agent or many | teams | more heads help with wide tasks and hurt with long ones

::: trade How much freedom does this task need?
- One call | cheapest, fastest, tested in a day | limited to what fits into one look | much more often than people think
- Workflow | known path, known price, checks in between | what is not foreseen goes to a person | the steps can be listed
- One agent | finds its own way | varying time and price, harder to test | open tasks with honest feedback
- Several agents | wide searches at the same time, each with a clean desk | many tokens, and misunderstandings between them | the parts are truly independent
:::

Do more agents help? Google Research tried 180 combinations of designs, tasks and models and reported in January 2026: on a finance task whose parts can be done side by side, a team with one coordinator was about 81% better than a single agent. On a planning task where each step needs the one before, **every** team was worse, by 39 to 70%. And teams that worked without a coordinator made errors grow up to 17 times. You have seen this before: [splitting work](@services) pays when the parts do not have to talk to each other.

::: gadbad The two polite ones
Two agents, one writes, one judges. The judge always finds a small thing. The writer always thanks and changes a small thing. It is Saturday night. What will you find on Monday, and which two lines were missing?
---
Several thousand rounds, a text that has not become better since round three, and a bill. Each single call was a success, so no error was ever counted.

Missing were a **maximum number of rounds** (two or three are usual), and a **rule for good enough**: the judge does not answer "what could be better?" but "are these five points fulfilled, yes or no?" If all five are, it is over. And as a net under everything: [a budget for each task](@llm-numbers) that code enforces.
:::

::: bhola Ten agents
Bhola still wants his ten agents for the mail: 2,000 mails a day, in Hindi, Marathi and English, about orders, bills, jobs and complaints. Which pattern do you give him, and where does a guess become a certainty?
---
A **route**, nothing more. One small, cheap call answers with one word out of a fixed list and with the order number, if there is one. Code checks that the word is on the list and that the order exists. Then an ordinary `match` sends the mail to its place. "Unclear" is one of the words and leads to a person.

One call for each mail, no loop, a price you can calculate. After a month you look at the "unclear" pile. If it has a pattern, it gets its own branch. Tell Bhola that he has ten departments and *one* postman.
:::

::: draw Why do they cancel?
Every Monday, Dabba wants a page: "Why did orders get cancelled last week, and what should we do?" Some reasons are in the database, some in chats, some nobody knows yet. Choose a pattern, draw it, and write the stopping rules beside it.
---
```arch alt="A Monday job runs fixed database queries first. An orchestrator reads the numbers and gives three to five questions to workers that may only read. A final call writes the page, code checks that every number comes from a query, and Juhi reads it before it is sent."
c: cron "Monday" "fixed SQL first" @0,1
o: model "Orchestrator" "3 to 5 questions" @1,1
w*3: model "Workers" "read tools only,\nmax 15 steps" @2,1
j: model "Writer" "one page" @3,1
k: shield "Numbers from\na query?" "code" @4,1
p: person "Juhi" @4,2
c -> o "table"
o -> w
w -> j "findings"
j -> k
k -> p
```
Fixed queries first, because these questions are the same every week. Then a little freedom, where the surprises are. The workers can only read, so the worst they can do is waste money, and that has a limit: 5 workers, 15 steps, $3 for the whole page. If a limit is reached, the page says so.
:::

The course [Around the Model](https://harshdotcom.github.io/around-the-model/) builds each of these patterns in code and tests them.

::: quiz Which of these tasks is best done by an agent, and not by a workflow?
- [ ] Translate every new menu into three languages and check the prices
- [x] Find out why payments from one bank fail since yesterday
- [ ] Put each incoming mail into one of twelve boxes
---
The first and the third have the same steps every time, so rails are cheaper and can be tested. In the second nobody knows step two before seeing the result of step one, and the logs give honest feedback.
:::
