---
title: "Context: what the model gets to read"
key: Context
lead: "The model knows its training and what you put into this one call. So every call is a packing problem: what goes in, in which order, what stays out, and who remembers the rest."
hook: "The desk is small, and Maybe reads what lies on it, all of it, every time. Juhi does not ask what could be useful. She asks what this one question needs."
links: "caching: the prompt cache compares the beginning, letter by letter; llm-numbers: what a longer prompt costs in time and money; rag: how to find the pages that belong on the desk; data-model: a memory is a table with an owner and a date; memento: saving a state so that one can return to it"
terms: "context engineering = choosing and arranging everything the model reads in a call; prompt caching = the vendor keeps the work done for the beginning of a prompt and sells the repeat cheaper; compaction = replacing old turns by a short summary; long-term memory = facts about a user kept in a store of yours and put into later prompts"
docs: "Lost in the Middle, 2023 | https://arxiv.org/abs/2307.03172; Context Rot, Chroma, 2025 | https://trychroma.com/research/context-rot; Effective context engineering for AI agents, Anthropic, 2025 | https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents; Prompt caching, Claude documentation | https://platform.claude.com/docs/en/build-with-claude/prompt-caching"
---
```scene alt="Maybe sits behind a small desk with three neat sheets: rules, order, question. Bhola comes with a wobbling tower of folders. Juhi holds up her hand to stop him."
const g=fog(); maybe(330,g,{look:'l',mood:'happy',k:1.1,up:44}); const t=table(252,g,160,{h:38}); box(258,t-24,46,24,'rules',{fill:'b',size:13.5}); box(308,t-24,48,24,'order',{fill:'o',size:13.5}); box(360,t-24,46,24,'ask',{fill:'y',size:13.5}); juhi(205,g,{look:'l',pose:'up',mood:'calm'}); bhola(66,g,{look:'r',mood:'proud',pose:'hold',hold:0,say:'Take it all!'}); for(let i=0;i<5;i++) box(92+(i%2)*6-3,g-62-i*13,60,13,'',{fill:['paper','v','o','paper','g'][i],r:2});
```

::: why
A model has two sources of knowledge. One is its training: huge, frozen on some day in the past, and without a word about order 4117. The other is the text of the current call. Only the second one is yours. And it is limited three times: by the size of the window, by the price for each token, and by **attention**, because every token is weighed against all others, and a sentence that matters can drown among a thousand that do not. So the question is never "does it fit?" It is "does it earn its place?"
:::

## Six things on the desk | parts | rules, tools, facts, history, memory, question

What a call contains is no longer written by hand. A piece of your code, let us call it the **context builder**, collects it anew for each call:

```arch alt="The context builder in the middle takes fixed rules and tool descriptions from a file, facts from the order database, pages from a search, history and memories from their stores, and hands one prompt to the model." cap="The builder is ordinary code. It is the part of an AI system you will change most often."
r: blob "Rules, tools" "in git, with a version" @0,0
f: db "Ledger" "this order, now" @0,1
k: vector "Library" "3 matching pages" @0,2
b: app "Context builder" "counts, cuts, orders" @1,1 {c=y}
h: cache "History" "last turns, summary" @1,-0.2
p: db "Memory" "what we know\nabout this person" @1,2.2
m: model "Maybe" @2,1
r -> b
f -> b
k -> b
h -> b
p -> b
b -> m "one prompt"
```

| Part | Changes | Typical question |
| --- | --- | --- |
| Rules (**system prompt**) | with a release | Is every sentence still needed? |
| Descriptions of [tools](@tools) | with a release | Does this task need all twenty? |
| Facts: rows, pages found by [search](@rag) | each question | Which three, not which thirty? |
| History | each turn | What of it still matters? |
| Memory of the person | seldom | May we keep this? |
| The question | each turn | Is it marked as the customer's words? |

## The fixed part first | stable first | one changed letter ends the cached beginning

The server keeps [notes](@llm-serving) about every token it has read. If the next prompt **begins with exactly the same tokens**, these notes can be used again. Vendors sell this as **prompt caching**: the repeated beginning is much cheaper and is read much faster. The rule behind it is strict. The comparison runs from the front and ends at the first difference.

```cells alt="Three prompts. The second shares rules, menu and turn one with the first, so all of that comes from the cache. The third has the time at the very beginning, so nothing matches."
call 1 | rules {b} | menu {b} | turn 1 {b} | question 2 {n}
call 2 | rules {g} | menu {g} | turn 1 {g} | question 2 {g} | answer 2 {b} | question 3 {n}
call 3 | 13:04 {r} | rules {r} | menu {r} | turn 1 {r} | question 2 {r} | answer 2 {r} | question 3 {n}
> green: from the cache; blue: read now and kept; red: the same text, but read again
```

::: predict Somebody adds a friendly line to the top of the rules: "Now it is 13:04:22." What happens to the bill, and does any test fail?
---
```py run
def same_beginning(a: list[str], b: list[str]) -> int:
    n = 0
    for x, y in zip(a, b):
        if x != y:
            break
        n += 1
    return n


rules = ["rule"] * 4_000
for name, top, end in [
    ("time on top", ["13:04:22", "13:05:10"], ["", ""]),
    ("time at the end", ["", ""], ["13:04:22", "13:05:10"]),
]:
    first, second = (
        [t] * bool(t) + rules + [e] * bool(e) for t, e in zip(top, end)
    )
    hit = same_beginning(first, second)
    print(f"{name:16} {hit:5,} of {len(second):,} tokens from the cache")
```
With the prices of the [last lessons](@llm-numbers) those 4,000 tokens cost twenty times more in every call, and the first word comes later. No test fails, since the answers are the same. This is why the share of cached tokens belongs on a dashboard.
:::

So put what never changes at the front, what changes for each customer behind it, and what changes with every question at the end. The time of day belongs down there. Tools count too: with the Claude service the order is tools, then rules, then messages, and a change in one of them ends the match for everything after it. A cached beginning also has a short life, five minutes there unless it is used again or you pay for an hour, and a minimum length (state of December 2026, each vendor has other values).

## More is not better | attention | a relevant line drowns among a thousand others

If the window holds a million tokens, why not put everything in? Because of a third limit, which no price list shows.

- In **Lost in the Middle** (2023), models answered questions from a pile of documents. They did best when the right document lay at the beginning or at the end, and clearly worse when it lay in the middle.
- The report **Context Rot** (Chroma, 2025) tested 18 newer models. With growing input all of them became less reliable, even in simple tasks. Text that is *close to* the topic and does not answer the question did extra harm.

Models get better at this, and you should measure with your own. But the direction gives a rule of thumb that ages well: **the smallest set of tokens that lets this question be answered**. Put long documents before the question, and let the question and the most important rule be the last thing it reads.

::: trap Every accident leaves a sentence
A customer complains, so somebody adds a rule: "Never say *cheap*." Six months later the rules have 9,000 tokens, two of them contradict each other, and nobody dares to delete one. Treat the rules as code. Every sentence has a reason in the commit message and a [test case](@llm-evals) that fails without it. A sentence without a test may go.
:::

## When the talk gets long | shorten | keep the last turns, sum up the rest

History grows with each turn, and somebody must cut it. This builder gives every part a place in the line and fills the desk from the most important to the least.

```py run type hl="for part in sorted || if part.must or"
from dataclasses import dataclass


@dataclass(frozen=True)
class Part:
    name: str
    tokens: int
    rank: int  # 1 is packed first
    place: int  # position on the desk
    must: bool = False


def pack(parts: list[Part], budget: int) -> list[Part]:
    chosen, left = list[Part](), budget
    for part in sorted(parts, key=lambda p: p.rank):
        if part.must or part.tokens <= left:
            chosen.append(part)
            left -= part.tokens
    if left < 0:
        raise ValueError(f"{-left} tokens too many: shorten the question")
    return sorted(chosen, key=lambda p: p.place)


desk = [
    Part("rules", 1_500, rank=1, place=1, must=True),
    Part("order 4117", 200, rank=2, place=4, must=True),
    Part("question", 60, rank=1, place=6, must=True),
    Part("last 4 turns", 900, rank=3, place=5),
    Part("page: refunds", 700, rank=4, place=3),
    Part("summary", 250, rank=5, place=2),
    Part("page: allergies", 800, rank=6, place=3),
]
for part in pack(desk, budget=4_000):
    print(f"{part.tokens:6,}  {part.name}")
```

The page about allergies stayed out. Notice that *importance* and *place* are two different numbers.

::: trade What do you do with old turns?
- Send all | nothing is lost | grows with every turn, slower and dearer | short talks
- Keep the last few | constant size | "as I said at the beginning" is gone | each question stands alone
- Sum up the old, keep the new (**compaction**) | the thread stays, the size is limited | one more call, and what the summary drops is gone for good | long talks and [agents](@durable-agents)
- Store all, search when needed | nothing is lost, little is read | a search that must hit | months of history
:::

A summary breaks the cached beginning, so do not write a new one at every turn. Let the talk grow to a limit, sum up once, and go on. And keep the hard facts out of it: order number, amount and address come from Ledger in each call, not from a retelling of a retelling.

## Memory over weeks | long-term | facts in your store, with owner and date

"I am allergic to peanuts", says a customer in May. In June she expects that you know. Since the model forgets everything, a **long-term memory** is a table of yours: something writes facts into it, something else reads the fitting ones into the next prompt.

```er alt="A customer has many memories. Each memory has a fact, a source message, who said it, and dates for writing, last use and expiry."
table customers @0,0
id bigint PK
name text
table memories @1,0
id bigint PK
customer_id bigint FK
fact text
said_by text
message_id bigint FK
written_at timestamptz
expires_at timestamptz
table messages @2,0
id bigint PK
text text
customers 1--0..* memories "has"
messages 1--0..* memories "is the source of"
```

The columns after `fact` make the difference between a memory and a rumour. **Where from** tells you whether the customer said it or the model guessed it. **When** lets the newer fact win. **Expiry** and an owner make it possible to show it and to delete it, a right that laws such as the European GDPR give to people. And one warning for later: whoever can write into a memory can speak into every future conversation. We come back to this in [guardrails](@guardrails).

::: gadbad The helpful summary
A long chat is summed up: "Customer has a nut allergy, wants no onion today." Next week the summary of the summary says: "Customer wants no onion." What was lost, how, and which box should have held it?
---
The allergy. Each summary keeps what looks important *for the current talk*, and the third one never saw the first message. Summaries lose things quietly, and the loss is for ever.

An allergy is not chat history. It is a **fact with consequences**, so it belongs into the customer's record in Ledger, written by code after the customer has confirmed it, and it is put into every prompt about food as a line of its own. Ask of every sentence in a talk: is it conversation, a preference, or a fact somebody can be hurt by?
:::

::: bhola The whole menu, please
"Put all 1,000 kitchens with all dishes into the prompt. Then it can always recommend something." A kitchen with its dishes has 600 tokens. Answer with two numbers and one better drawing.
---
600,000 tokens for each question. As fresh input at $2 a million that is **$1.20 for one question**, and even fully cached $0.06, almost twenty times what the whole answer costs now. And the right dish would lie somewhere in the middle.

```flow alt="The question is first turned into filters, the database finds the twenty open kitchens nearby that match, and only these go to the model."
q: start "Something light\nwithout onion?" @0,0
f: step "Filter: open, near,\nno onion" @1,0
d: io "20 dishes\nfrom Ledger" @2,0
m: step "Maybe picks\nand explains" @3,0 {c=m}
q -> f
f -> d "a query"
d -> m "1,000 tokens"
```
Search first, then talk. That is the next lesson.
:::

::: draw Pack one call
A customer writes in turn nine: "And can I still change the address?" Draw the desk as a row of cells, from the first token to the last, with a guess of tokens in each. Mark what comes from the cache.
---
```cells alt="A row: tools 600 and rules 1,500 from the cache, summary of turns 1 to 4 with 250 from the cache, turns 5 to 7 with 650 from the cache, turn 8 with 250 new, order row 200, question 40."
the desk | tools 600 {g} | rules 1500 {g} | summary 250 {g} | turns 5-7 650 {g} | turn 8 250 {n} | order 200 {n} | question 40 {n}
> green: the same beginning as in the last call; everything behind it is read anew
```
Three details separate a good answer from a good guess. The order row stands **behind** the history, since it changes and would break the match. Turn eight is not green, because in the last call an old order row stood in its place. And the page with the rules for address changes is missing: either it is part of the fixed rules, or a search has to bring it.
:::

::: quiz Your prompt is: rules, today's date and time, menu, history, question. Which change saves the most money?
- [ ] Shorten the question
- [x] Move the time behind the history
- [ ] Put the history in front of the rules
---
The time changes with every call, so nothing after it can come from the cache. Moved to the end, the rules, the menu and the history match the last call again.
:::
