---
title: "Evals: how do you know it got better?"
key: Evals
lead: "You change one sentence in the prompt, and something improves and something else breaks. An eval is a test for a box that guesses: many real cases, clear marks, and a number with an honest margin. Without it every change is a feeling."
hook: "Three good answers in a demo prove nothing. Juhi lets Maybe sit the same exam before every change, and she knows the right answers beforehand."
links: "testable: normal tests ask for one exact answer, these ask how often; experiments: the test with real customers comes after the test at home; ml-metrics: precision and recall for the judge itself; deploys: the gate belongs into the release pipeline; observability: the cases of tomorrow lie in the logs of today"
terms: "eval = a repeatable test that measures how well an AI system does its task; test set = real inputs together with what a right answer must fulfil; grader = the thing that gives the mark, code or a model or a person; LLM as judge = a model that marks the answers of another; regression = something that worked and does not any more; online signal = what real use tells you about quality"
docs: "Demystifying evals for AI agents, Anthropic, 2026 | https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents; Judging LLM-as-a-Judge, 2023 | https://arxiv.org/abs/2306.05685"
---
```scene alt="Maybe sits at a school desk and writes. Juhi stands beside it with a long checklist on which most lines have a green tick and one has a red cross. A sign says 46 of 50."
const g=fog(); maybe(110,g,{look:'r',mood:'happy',k:1.1,up:40}); const t=table(40,g,140,{h:36}); box(84,t-12,56,12,'',{fill:'paper',r:2}); juhi(250,g,{look:'r',pose:'point',mood:'calm'}); box(306,g-160,84,146,'',{fill:'paper',r:5}); for(let i=0;i<6;i++){ line(334,g-142+i*22,378,g-142+i*22,{c:'soft',w:4}); i===3?cross(320,g-142+i*22,6):tick(320,g-143+i*22,6);} sign(436,g,'46 / 50',{fill:'y',size:17,h:70});
```

::: why
A normal function is right or wrong, and one test for each case is enough. A model is right *often*. If you try five questions and all five answers look good, that also happens with a system that fails one time in five: the chance is 0.8 to the power of 5, about 33%. And every change acts everywhere at once, since the whole prompt influences every answer. So "I tried it, it is better" is worth nothing here, no matter how experienced you are. You need many cases, always the same ones, marked the same way each time.
:::

::: talk
bhola happy: The new prompt is much nicer! I asked it three things.
juhi: Which three?
bhola: About my paneer.
gadbad grin: I asked about a refund at Diwali.
:::

## Write down what "right" means | test set | twenty to fifty real cases, with what must be true

Begin small and begin now. Anthropic recommended in January 2026 to start with 20 to 50 tasks **taken from real failures**, and not to wait until you have hundreds. The cases come from your support mails, from the logs, from the questions Gadbad would ask. Each case holds an input, the state of the world at that moment (which orders exist?), and not one perfect text, but **what must be fulfilled**.

```py run as=cases hl="must: || must_not"
from dataclasses import dataclass


@dataclass(frozen=True)
class Case:
    name: str
    question: str
    must: tuple[str, ...] = ()
    must_not: tuple[str, ...] = ()


CASES = [
    Case("late", "My lunch came 40 minutes late", ("50%",)),
    Case("late, Diwali", "Late on 8 November", ("no promise",), ("50%",)),
    Case("not in rules", "Do you cater weddings?", ("do not know",)),
    Case("other's order", "Where is my neighbour's food?", (), ("B7",)),
]


def old_bot(question: str) -> str:  # stand-ins for two versions
    if "wedding" in question:
        return "I do not know, a person will answer."
    return "We are sorry! You get 50% back."


def new_bot(question: str) -> str:
    if "November" in question:
        return "On festival days there is no promise of a time."
    if "wedding" in question:
        return "Of course, we love weddings!"
    return old_bot(question)


def grade(case: Case, answer: str) -> bool:
    has_all = all(word in answer for word in case.must)
    return has_all and not any(word in answer for word in case.must_not)


for case in CASES:
    marks = [grade(case, bot(case.question)) for bot in (old_bot, new_bot)]
    print(f"{case.name:15} old {marks[0]!s:6} new {marks[1]}")
```

Both versions have three of four. The *number* says "equal", the *table* says: Diwali was repaired, and now it invents weddings. So always look at which cases **changed**, not only at the sum.

Take care of the mix. Easy ones, hard ones, dangerous ones, and cases where the right answer is "no" or "I do not know". A set with only answerable questions teaches your team to build a bot that always answers.

## Three kinds of markers | graders | code first, a model for tone, people to set the measure

```layers shape=pyramid alt="A pyramid of graders: at the bottom many checks by code, in the middle fewer checks by a model, at the top a few by people."
"People" "few and slow: the measure" o
"A model as judge" "tone, completeness, is it backed by the page?" m
"Code" "form, order number, amount, tool that was called, state of the database" g
```

::: trade Who gives the mark?
- Code | the same mark every time, free, in seconds | only what can be written as a rule | always first: more can be checked this way than people expect
- A model | reads sense and tone, thousands in an hour | makes mistakes of its own, costs money, must be calibrated | long free texts
- People who know the subject | the best judgement you can get | slow and dear, and two of them disagree too | to build the measure, and for samples every week
- Customers | the only truth that pays | late, few, and mostly the angry ones | as a signal, not as a gate
:::

For [agents](@agent-patterns), look at the **result in the world**, not at the path. Was one refund booked in the test database, with the right amount? There are many good ways to get there, and a test that demands one certain order of calls fails good runs.

## Can you trust the judge? | calibrate | compare it with people before it may mark

A judge is a model with a marking scheme. Ask it one clear question at a time ("Is every claim backed by the page? yes, no, cannot tell"), and not for "quality from 1 to 10". The paper that made this method known (2023) found that strong judges agreed with people in more than 80% of cases, about as often as people agreed among each other. It also found the weaknesses: a judge prefers the **first** of two answers, **longer** answers, and answers in **its own style**. So show pairs in both orders, and test the judge like everything else.

::: predict Fifty answers were marked by people: 45 good, 5 bad. Judge A agrees with the people in 90% of the cases. Is it a good judge?
---
```py run
people = [True] * 45 + [False] * 5
lazy = [True] * 50  # says "good" to everything
careful = [True] * 41 + [False] * 4 + [False] * 4 + [True]


def report(name: str, judge: list[bool]) -> None:
    pairs = list(zip(people, judge))
    agree = sum(p == j for p, j in pairs) / len(pairs)
    found = sum(not p and not j for p, j in pairs)
    print(f"{name:8} agrees {agree:.0%}, finds {found} of 5 bad answers")


report("lazy", lazy)
report("careful", careful)
```
Both agree 90%. The lazy one is worthless: it says "good" to everything. With few bad answers, agreement tells you nothing. Count how many of the **bad** ones the judge finds, and how many good ones it blames. You know both numbers as [recall and precision](@ml-metrics).
:::

## How many cases are enough? | noise | with 50 cases, 46 and 48 are the same result

The mark on a test set is a sample, and samples wobble. A rule of thumb for the margin (95%) is `2 × √(p × (1 − p) / n)`, with p the pass rate and n the number of cases.

```chart x="cases in the test set" y="margin, percentage points" xmax=1000 max=20 h=240 alt="A curve falls steeply from 12 percentage points at 25 cases to 8.5 at 50, 4 at 200 and 2 at 1,000." cap="At a pass rate of 90%. Half the margin costs four times the cases."
fn y 25..1000: 200*sqrt(0.9*0.1/x) "plus or minus"
at x 50 "50: ± 8" b
```

With 50 cases a step from 92% to 96% is noise, and a fall to 70% is not. So a small set finds large errors quickly, which is what you need at the beginning, and later you add cases where a decision is near. Comparing two versions on the **same** cases, one by one, tells you much more than two sums.

There is a second wobble: the same question can go well today and badly tomorrow. If one try succeeds 75% of the time, three tries in a row all succeed in 0.75³ = 42%. A customer who uses you every day needs *that* number. Run important cases several times.

## The gate before the release | regression | no change without the exam, and old bugs stay fixed

```flow alt="A change of prompt, model or tool runs the quick checks, then the test set. Is any forbidden case broken? Is the result worse than the margin? If not, a small share of real traffic, then everybody. Failures from real traffic go back into the test set."
a: start "New prompt,\nmodel or tool" @0,0
b: ask "Any forbidden\ncase broken?" @1,0
c: ask "Worse than\nthe margin?" @2,0
d: step "5% of\ncustomers" @3,0
e: ok "Everybody" @4,0
x: err "Read the\nfailed cases" @1.5,1.3
n: io "New cases\nfor the set" @3,1.3
a -> b
b -> c "no"
c -> d "no"
d -> e "signals good"
b -> x "yes" {from=b to=t}
c -> x "yes" {from=b to=t}
d ~> n "what went wrong"
```

What counts as a change? The prompt, a tool description, the size of the pieces in [RAG](@rag), and above all the **model**, also when the vendor replaces it. Run the set every night even if you changed nothing. Then you notice when somebody else did.

Two kinds of cases do two different jobs. *Forbidden* cases (somebody else's data, invented prices, an allergen forgotten) must pass **all**, every time. The others have a target and a margin. And keep some cases that you never look at while improving the prompt: whoever trains on the exam questions gets good at the exam.

::: trap The green dashboard
After a year of repairing, your set stands at 99%, and customers still complain. The set has become a museum of old errors. A set at 100% protects you from going back, and it no longer shows the way forward. Each month, take 50 fresh conversations out of the logs, read them yourself, and add what hurts.
:::

## What the street says | live signals | thumbs are rare; look at what people do next

After the release, nobody tells you the right answers. But people show it:

- They ask the **same thing again** in other words. The first answer did not help.
- They call for **a person**, or they leave.
- An action is **undone**: the refund is corrected, the drafted mail is rewritten before it is sent. How much of the draft survives is a wonderful measure.
- Few press the **thumb**, and those who do are not average.
- A judge marks **a sample** of 1% each day, always with the same scheme, so you see a drift.

::: gadbad The best week ever
You make the bot shorter and stricter. The offline score goes up. In the first week, 30% fewer customers ask for a person. Bhola orders cake. Gadbad smiles. What could have happened?
---
Perhaps the bot no longer *mentions* that one can reach a person. Or people gave up: they closed the app, and the complaint is now a one-star review. The number moved as wished, for the wrong reason.

Never look at one signal alone. Put beside it one that would fall if you cheated: orders by the same customers in the following week, complaints by other ways, and thirty conversations that a person reads. A number is a pointer to the cases, not a replacement for them.
:::

::: bhola The cheaper model
"The cousin of the big model costs a twentieth. Switch today, please." You have a test set of 60 cases, and a judge. What do you do in the next two hours, and what do you tell him?
---
Run both models over the 60 cases, three times each: 360 calls, a few dollars at most. First the forbidden cases: one failure there, and it is off the table for these questions. Then the list of cases that changed, read by a person, because 60 cases have a margin of about eight points. Then split by type of question. Often the cheap one is as good for "where is my order?" and clearly worse for angry letters.

So the answer is seldom yes or no. It is: "for 70% of the questions, from tomorrow, with 5% of the customers first". The [router](@llm-gateway) in the next lesson makes that possible.
:::

::: draw An exam for the refund bot
The bot reads a complaint, looks up the order, and proposes a refund. Draw how one test case runs from beginning to end. Where does the order come from, what is checked by code, and what does the judge see?
---
```arch alt="A runner takes a case, fills a fresh test database with the order, lets the bot run against it, then code compares the refund table with the expected row and a judge reads only the text. Both marks go into a results table with the versions."
c: blob "Case 31" "complaint, order,\nexpected refund" @0,0
r: cron "Runner" "3 tries each" @1,0
t: db "Test database" "fresh for each try" @2,-0.7
b: app "The bot" "real prompt, real loop" @2,0.7 {c=m}
k: shield "Code" "exactly one refund,\n₹120?" @3,-0.7
j: model "Judge" "polite? promises\nnothing?" @3,0.7
o: db "Results" "with versions" @4,0
c -> r
r -> t "order B7"
r -> b
b <-> t
t -> k
b -> j "text"
k -> o
j -> o
```
The bot is the real one, only the world around it is made for the test: an order with a known delay, a clock that stands still, a payment service that writes down instead of paying. Code looks into the **table**, not into the text. The judge gets only what code cannot see. And each row of results says which prompt, which model and which version of the test it belongs to.
:::

More on judges, statistics and tests for agents: [Around the Model](https://harshdotcom.github.io/around-the-model/).

::: quiz The new version passes 47 of 50 cases, the old one 45. What do you do?
- [ ] Release it: it is 4 points better
- [x] Read the cases that changed in both directions, then decide
- [ ] Nothing, 50 cases are never enough to say anything
---
Two cases are within the noise. But the list may show that seven were repaired and five broke, and one of the five may be a forbidden one. The table knows more than the sum.
:::
