---
title: "The numbers of a language model"
key: LLM numbers
lead: "Two clocks and three prices describe almost every design with a language model. With them you can say before you build how long a customer waits, what a conversation costs, and which line of the bill to attack first."
hook: "The first drop takes its time. After that the tap runs evenly. A customer feels both, and Bhola pays for every drop."
links: "estimates: the same habit of counting before drawing; queueing: how many requests are open at the same moment; rate-limiting: the bucket that now holds tokens instead of requests; cost: the bill of the whole system; llm-serving: where the two clocks come from"
terms: "time to first token (TTFT) = the wait from sending the question until the first piece of the answer; time per output token (TPOT) = the gap between two pieces of the answer, once it runs; cached input = the beginning of a prompt that the vendor has read before and sells cheaper; token budget = the most tokens one request may use"
docs: "Claude pricing | https://platform.claude.com/docs/en/about-claude/pricing?hsLang=en; OpenAI API pricing | https://developers.openai.com/api/docs/pricing?lang=en; Metrics, vLLM documentation | https://docs.vllm.ai/en/stable/usage/metrics/; Unbounded Consumption, OWASP Top 10 for LLM applications 2025 | https://genai.owasp.org/llmrisk/llm102025-unbounded-consumption/"
---
```scene alt="A big mint-green tank with a tap. The first drop falls into a cup, a clock hangs above it. Bhola stands next to it and looks worried at a paper with a long bill."
const g=fog(); maybe(95,g,{look:'r',mood:'happy',k:1.25}); path('M150 '+(g-70)+'H232v14',{c:'steel',w:9}); circle(232,g-38,5,{fill:'m'}); circle(232,g-22,4,{fill:'m'}); box(212,g-14,40,14,'',{fill:'paper',r:3}); clock(232,g-112,21); paper(300,g-150,62,118,6); bhola(410,g,{look:'l',mood:'worried',pose:'give',say:'Per drop?'});
```

::: why
A normal service answers all at once, and a longer answer costs almost nothing more. A language model is different, because it works **one token at a time** and occupies an expensive machine the whole while. So its time and its price are both a *sum over tokens*. That is unusual, and it is good news: sums can be done on paper. You need only know how many tokens go in, how many come out, and what each kind costs.
:::

## Two clocks | TTFT and TPOT | first a wait, then a steady stream

Watch one answer. First nothing happens: the request stands in line, and the model reads the prompt. Then the first token appears, and from there the others follow in an even rhythm.

```time unit=s max=6 alt="One request on a line of six seconds: waiting in line 0.2 seconds, reading the prompt until 0.6, then writing 300 tokens until 5.6 seconds. The first token is at 0.6."
"In line" 0..0.2 "0.2 s" v
"Reads prompt" 0.2..0.6 "0.4 s" b
"Writes" 0.6..5.6 "300 tokens, 60 a second" m
at 0.6 "first token"
at 5.6 "done"
```

**Time to first token** (TTFT) is the wait. It grows with the length of the prompt and with the crowd. **Time per output token** (TPOT, some tools say *inter-token latency*) is the rhythm. It hardly depends on the prompt, but on the model, the machine and how many answers it writes together. So:

`whole time = TTFT + output tokens × TPOT`

With the numbers of the drawing, which are assumptions for a medium hosted model: 0.6 + 300 / 60 = 5.6 seconds. Two orders follow from it. To *start* earlier, shorten the prompt or let its beginning come from [the prompt cache](@context). To *finish* earlier, ask for a **shorter answer**. No trick with servers saves as much as "answer in two sentences".

::: predict People read about 238 words a minute on average, says [a review of 190 studies](https://www.bps.org.uk/research-digest/most-comprehensive-review-date-finds-average-persons-reading-speed-slower) from 2019. Let a word be 1.3 tokens. How fast must a stream be, so that nobody waits for the next word?
---
238 / 60 × 1.3 ≈ **5 tokens a second**. At 60 a second the model is twelve times faster than the reader. For a chat, then, only the first clock counts, provided you [stream](@realtime) the answer. If a *program* reads the answer (JSON, a tool call, code), nobody can begin early, and the second clock is the one that hurts.
:::

## Three prices | the bill | fresh input, cached input, output

Vendors sell tokens by the million. Three prices matter, and they lie far apart.

| Dollars for a million tokens, read at the end of December 2026 | Fresh input | Cached input | Output |
| --- | --- | --- | --- |
| Medium: Claude Sonnet 5.6, GPT-6.2 Sol | 2.00 | 0.10 | 10.00 |
| Small: Claude Haiku 5.5, GPT-6 Luna | 0.10 | 0.01 | 0.50 |

These four come from the two price lists below the lesson, where you also find the small print: writing into the cache can cost more than plain input, very long prompts cost more with some models, and work that may wait some hours costs half. The names will be old in a year. The **pattern** has held for longer: output costs several times as much as input, cached input a small part of it, and the small model of a family is many times cheaper than the medium one.

```py run as=bill hl="fresh * "
from dataclasses import dataclass


@dataclass(frozen=True)
class Price:
    fresh: float
    cached: float
    out: float

    def of(self, fresh: int, cached: int, out: int) -> float:
        """Dollars for one call."""
        total = fresh * self.fresh + cached * self.cached + out * self.out
        return total / 1_000_000


MEDIUM = Price(2.00, 0.10, 10.00)
SMALL = Price(0.10, 0.01, 0.50)

# rules and menu: 4,000 tokens; question and order: 500; answer: 200
for name, price in [("medium", MEDIUM), ("small", SMALL)]:
    without = price.of(4_500, 0, 200)
    using = price.of(500, 4_000, 200)
    print(f"{name:7} all fresh ${without:.5f}   rules cached ${using:.5f}")
```

::: sim tokens What does one answer cost, and how long does it take?
Change one thing at a time: the length of the prompt, the part that is cached, the length of the answer, the model. Find out which slider moves the time and which one moves the money.
:::

## A whole conversation | grows | every turn reads all turns before it

The model [remembers nothing](@llm-box), so each turn sends the history again. Take Dabba in one city: 40,000 orders a day, and we *assume* that one order in twenty leads to a chat of eight turns.

```py run after=bill
def chat(price: Price, turns: int, cache: bool) -> float:
    rules, question, reply, total = 4_000, 60, 200, 0.0
    old = 0  # what the last call already sent
    for turn in range(turns):
        sent = rules + turn * (question + reply) + question
        cached = old if cache else 0
        total += price.of(sent - cached, cached, reply)
        old = sent
    return total


chats = 40_000 // 20
print(f"{chats:,} chats a day, eight turns each")
for name, price in [("medium", MEDIUM), ("small", SMALL)]:
    for cache in (False, True):
        one = chat(price, 8, cache)
        print(
            f"{name:7} cache {'on ' if cache else 'off'}"
            f" ${one:.4f} a chat  ${one * chats * 30:8,.0f} a month"
        )
```

Read it slowly. Switching the cache on takes away two thirds of the *whole* bill with the medium model, without changing a single answer, and the small model costs about a twentieth. (The sum leaves out the small extra price for writing into the cache.) The other half of the truth is missing in this table: whether the small model answers well enough. That is measured with [evals](@llm-evals), not with a price list.

```chart x="turn of the conversation" y="tokens read in this call" max=10000 min=0 xmax=20 alt="A line rises from about 4,000 tokens at the first turn to 9,000 at turn twenty. A dashed line at 4,000 shows the fixed rules." h=240 cap="The fixed rules, and the history on top. The area under the line is what you pay for."
fn y 1..20: 4060+(x-1)*260 "rules and history"
line b: 1,4000 20,4000 "rules alone"
```

## A budget for each request | limits | a cap on tokens, time and money before you call

A database query that goes wrong is slow. A model call that goes wrong is slow **and** sends a bill. OWASP, a well-known security foundation, has a name for it in its list of 2025: *unbounded consumption*, and for the attack on your purse, **denial of wallet**. So every request gets a budget before it starts, and the code, not the model, holds the purse.

```arch alt="A request passes the gate, then a budget box that looks up what the customer has used today. Only then does the call reach the model, with a maximum answer length and a deadline. What was really used is written back."
u: client "Customer app" @0,0
b: shield "Budget" "may this call run?" @1,0
s: app "Chat service" "cuts the prompt" @2,0
m: model "Maybe" "max 400 out, 20 s" @3,0
k: cache "Used today" "tokens for each customer" @1,1.2
l: log "Usage log" "who, what, how much" @2,1.2
u -> b
b -> k "how much left?"
b -> s "reserve"
s -> m "call"
s ~> l "real numbers"
l ~> k "correct it"
```

What goes into the budget, from the inside out:

- **One call**: a maximum number of output tokens, a maximum prompt (cut before you send), a deadline in seconds.
- **One task**: a maximum number of calls. An [agent](@agent-patterns) without this number can run all night.
- **One customer**: tokens a day. A [bucket](@rate-limiting) again, filled with tokens instead of requests.
- **The whole company**: an alarm and a hard stop at an amount of money that somebody has agreed to.

::: gadbad The machine that talks to itself
On Friday evening a script of a partner begins to ask Dabba's chat the same question again and again, each time with a pasted text of 90,000 tokens. The rate limit allows 60 requests a minute. Every single request is fine. What does the weekend cost with the medium model, and which limit was missing?
---
```py run after=bill
minutes = 60 * 60  # from Friday 20:00 to Monday 8:00
calls = 60 * minutes
print(f"{calls:,} calls, ${calls * MEDIUM.of(90_000, 0, 200):,.0f}")
```
The limit counted **requests**, but the bill counts **tokens**. One request of 90,000 tokens weighs as much as twenty normal ones. Three things save you: a maximum prompt size at the gate, a daily token budget for each customer, and an alarm on *dollars an hour* that wakes somebody on Friday and not on Monday.
:::

## How many at once | concurrency | arrivals a second times seconds each

A normal request is over in 50 milliseconds. A streamed answer holds a connection for seconds. [Little's law](@queueing) gives the crowd: `open requests = arrivals a second × seconds each`.

```py run
arrivals = 10  # questions a second at the lunch peak
seconds = 5.6
tokens = 4_500 + 200
print(f"{arrivals * seconds:.0f} answers are being written at the same time")
print(f"{arrivals * tokens * 60 / 1e6:.2f} million tokens a minute")
```

Fifty-six is no problem for a service that waits without blocking ([async](@async)), and a big one for a service with twenty threads. The second number must fit under the **limit of your contract**: vendors limit tokens a minute as well as requests a minute. If it does not fit, the answer at 12:55 is an error, however good the design is. Ask for the limit before the launch, not on the day.

::: trade The answer is too slow. What do you change?
- Stream it | the customer reads after half a second | you cannot check the whole answer before it is seen | people read it
- Ask for less text | saves time and money at once | some detail is lost | almost always the first step
- A smaller model | faster and much cheaper | more mistakes, so measure | the task is narrow
- Several calls side by side | the time of the slowest one only | the same or more tokens | the parts do not need each other
- Do it before it is asked | no waiting at all | you pay for answers nobody opens | the same question comes from many
:::

::: bhola The best one for everything
"I tried the big model and the small one. The big one writes nicer. Take the big one everywhere." It costs four times as much as the medium model. What do you do before you say no?
---
Split the calls by what they are for, and put numbers beside each: how many a day, how many tokens, what an error costs. Sorting messages into ten boxes is most of the calls, and the small model may do it as well. Writing to an angry customer is rare, and an error there is dear. So the honest offer is "the big one for these 200 a day, the small one for the other 20,000, and a test that shows the difference". That is [routing](@llm-gateway), and the test comes first.
:::

::: draw Summaries for the kitchens
Every night, each of 1,000 kitchens gets a summary of its reviews: 3,000 tokens in, 300 out. Draw the boxes. Then do the sum for a month with the small model, and say which of the two clocks matters.
---
```arch alt="A night job puts one job for each kitchen into a queue, workers call the model through its batch price, and the summaries are stored for the morning."
c: cron "Night job" "2:00" @0,0
q: queue "Patience" "1,000 kitchens" @1,0
w*3: worker "Workers" "one kitchen each" @2,0
m: model "Maybe" "small, half price" @3,-0.6
d: db "Ledger" "summaries" @3,0.6
c -> q
q -> w
w <-> m
w -> d
```
1,000 × (3,000 × 0.10 + 300 × 0.50) / 1,000,000 = $0.45 a night, so about **$14 a month**, and half of that if the vendor's batch price is used. Neither clock matters, because nobody waits before the morning. Only the deadline of the whole batch does. No reason for a stream, a large machine or a clever cache.
:::

The course [Around the Model](https://harshdotcom.github.io/around-the-model/) has more on latency and on the cost of a finished task, with the price of repairs in it.

::: quiz A tool call must return a small JSON of 80 tokens. The prompt has 60,000 tokens and it takes four seconds. What do you attack first?
- [ ] The tokens a second, with a faster machine
- [x] The prompt: make it shorter or let its beginning come from the cache
- [ ] The length of the answer
---
At 60 tokens a second the answer needs 1.3 seconds. The rest is the time to the first token, and that is mostly reading 60,000 tokens. Look at which clock is running before you repair one.
:::
