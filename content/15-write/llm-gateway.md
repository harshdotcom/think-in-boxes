---
title: "One door to all models"
key: Model gateway
lead: "As soon as three teams call two vendors, each of them builds its own retries, limits and logs. A model gateway does this once, in one place: it chooses the model, waits its turn, falls back when a vendor is down, remembers answers and writes everything down."
hook: "Behind the counter work three Maybes: a small quick one, a large slow one and one from another town. In front there is one window and one Gate."
links: "gateway: the same box for normal services; circuit-breakers: how to notice that a vendor is ill and leave it alone; rate-limiting: the bucket, now filled with tokens; caching: old answers are the danger here too; facade: the class design of this door; adapter: each vendor speaks a little differently"
terms: "model gateway = a service through which all calls to language models go; routing = choosing the model for each call; cascade = asking a cheap model first and a better one only if the answer fails a check; fallback = the second choice when the first does not answer; semantic cache = a cache that returns the answer of an earlier question with a similar meaning; tokens a minute (TPM) = a vendor's limit on how much text you may send"
docs: "RouteLLM: Learning to Route LLMs with Preference Data, 2024 | https://arxiv.org/abs/2406.18665; FrugalGPT, 2023 | https://arxiv.org/abs/2305.05176; Rate limits, OpenAI documentation | https://developers.openai.com/api/docs/guides/rate-limits; Key collision attacks on semantic caching, 2026 | https://arxiv.org/abs/2601.23088"
---
```scene alt="Three customers' slips lie in front of Gate, a wide door figure. Behind it stand three Maybes of different sizes: a small one, a big one, and one far away behind a dashed line."
const g=fog(); box(14,g-104,64,28,'chat',{fill:'y',size:14}); box(14,g-66,64,28,'search',{fill:'g',size:14}); box(14,g-28,64,28,'mail',{fill:'v',size:14}); gate(158,g,{look:'r',mood:'calm',k:1.15}); maybe(266,g,{k:.62,look:'l',mood:'happy'}); text(266,g+20,'small',{size:14,c:'soft'}); maybe(346,g,{k:1.1,look:'l',mood:'calm'}); text(346,g+20,'large',{size:14,c:'soft'}); path('M398 '+(g-150)+'V'+g,{c:'soft',w:3,dash:1}); maybe(438,g,{k:.85,look:'l',mood:'sleep'}); text(436,g+20,'other vendor',{size:13.5,c:'soft'});
```

::: why
A model from a vendor is a service on somebody else's machines. It has limits on how much you may send, bad days, prices for each token, and versions that end. All of this meets **every** program that calls it. And two facts make a common place worth more than usual: each call costs real money, so somebody must be able to say who spent it, and no call is right for sure, so somebody must be able to look up later what was asked and what came back. If ten services each do that alone, you get ten half solutions and no total.
:::

## One door | gateway | many services in, many models out, one place for the rules

```arch alt="A gateway grows in four steps: one interface in front of one vendor, then routing to two models, then a second vendor as fallback, then cache, budget and log."
step "One interface in front. The services say what they want, not whose model it is. The vendor's key lies here and nowhere else."
a*3: app "Services" "chat, search, mail" @0,1
g: gate "Model gateway" "one interface" @1,1
m1: model "Medium model" "vendor A" @2,1
a -> g "task, prompt"
g -> m1
step "Not every task needs the same model. A route for each task sends the small jobs to the small one."
m2: model "Small model" "vendor A" @2,0
g -> m2 "sorting, short"
step "Vendor A has a bad hour. For the tasks that must go on, there is a second road."
m3: model "Medium model" "vendor B" @2,2
g ~> m3 "if A is down"
step "Since everything passes here, this is the place for the budget, the cache and the log."
k: cache "Sticky" "answers, budgets" @0.5,2.2
l: log "Call log" "who, model, tokens,\nprice, version" @0.5,-0.2
g -> k
g ~> l
```

Keep it **thin**. It moves prompts, and it does not write them: what belongs into a prompt is known by the [context builder](@context) of each service. A gateway that knows about refunds has become a second application that all teams must wait for. Keep it alive, too. It stands in front of everything, so it runs in [several copies](@load-balancing), and the services need an answer for the day when it does not run.

## Which model for this call? | routing | by task first, by difficulty second, by check third

The simplest router is a table: *task* on the left, *model* on the right, the reason and the [eval](@llm-evals) result beside it. Most of the money is found here.

Within one task, some questions are hard and others are not. Two ideas exist. A **learned router** looks at the question and guesses whether the small model will do; the authors of RouteLLM (2024) report less than half the cost in some cases without loss of quality. A **cascade** does not guess beforehand. It lets the small model try, *checks* the answer, and asks the larger one only if the check fails. FrugalGPT (2023) used this and reported savings of up to 98% on its test data. Take that as "it can be very much", not as a promise.

::: predict The small model costs $0.00055 for a call, the medium one $0.011. In your cascade 70% of the small answers pass the check. What does a question cost on average, and who pays in another way?
---
```py run
small, medium, passes = 0.00055, 0.011, 0.70
average = small + (1 - passes) * medium
saved = 1 - average / medium
print(f"${average:.5f} instead of ${medium:.5f}: {saved:.0%} less")
```
Thirty percent of the customers pay with **time**: they wait for both models, one after the other. And everything depends on the check. If it lets wrong answers through, you have bought errors for less money. A cascade is worth it where code can check well (valid form, a quote that is really on the page), and is dangerous where only the tone shows that something is wrong.
:::

## When the vendor falls silent | fallback | a short deadline, a breaker, and a prompt tested on both

```time unit=s max=12 alt="Without a plan the client waits ten seconds for vendor A. With a deadline of two seconds for the first token the gateway changes to vendor B and the answer begins at 2.6 seconds. When the breaker is open it goes to B at once." cap="The time to the first token decides. A dead vendor is noticed after two seconds, not after a minute."
"No plan" 0..10 "waits for A, then an error" r
"Deadline" 0..2 "A: silence" r
2..2.6 "" b
2.6..7 "B writes" m
"Breaker open" 0..0.6 "" b
0.6..5 "B writes" m
```

You know the parts: a deadline, [few retries](@timeouts-retries) with a pause, a [breaker](@circuit-breakers) that stops asking a vendor that is down. Three things are different with models:

- The clock that counts is the time to the **first** token. A stream that runs may take long, a stream that does not begin is probably dead.
- After the customer has read half a sentence, you cannot change the vendor. The new one would begin differently. So change before the first word is shown, or begin again visibly.
- A prompt is not portable. The same words give other habits with another model, and other forms for tool calls. A fallback that has never passed the [test set](@llm-evals) is a second accident. Send a small part of the traffic there every day, so that you know it works.

Not everything needs a second vendor. For some tasks the honest fallback is a fixed sentence, a search result without a summary, or a person.

## Three kinds of memory | caches | same letters, same beginning, or same meaning

::: trade What may be reused?
- The whole answer to **exactly the same** request | no tokens at all, answer in a millisecond | rarely hits free text; old answers | reports, labels, the same button pressed by many
- The **beginning** of the prompt, at the vendor ([prompt caching](@context)) | cheap and fast reading, the answer is still fresh | you must keep the beginning stable | always
- The answer to a question of **similar meaning** (semantic cache) | hits often | sometimes gives the answer to a different question | a few hundred public questions with fixed answers
:::

The third one sounds the best and needs the most care. "Similar" is a distance [on a map](@vector-search), and the threshold is a guess. A paper of January 2026 even shows that it can be used for attacks: with prepared questions that land close to other people's, the authors could plant answers of their own, and they report a hit rate of 86%.

::: gadbad The neighbour's answer
A semantic cache saves 30% of the calls. Asha asks: "When does my order arrive?" The cache finds a very similar question, asked one minute ago, and answers at once: "At 13:10, at Lake Road 4." What went wrong, and which two rules prevent it?
---
The question was the same, but the **world behind it** was different: another customer, another order. Now Asha knows a stranger's address.

Rule one: everything that decides the answer belongs into the key, first of all *who is asking* and which data were read. Then this answer could never be found for anybody else. Rule two: an answer that was built from private or changing data does not go into a shared cache at all. What remains are questions like "Do you deliver on Sundays?", and for those a page with ten fixed answers often does the same job without a guess.
:::

## Share the tokens | quotas | reserve before the call, correct after it

Vendors limit **requests a minute** and **tokens a minute**, counted for the whole organisation or project. So one eager night job can use up everything that the chat needs at lunch. The gateway gives each service its share, as [a bucket of tokens](@rate-limiting). The catch: before the call you do not know how long the answer will be. So *reserve* the largest possible size, and give back what was not used.

```py run type hl="need = || self.left += "
from dataclasses import dataclass, field


@dataclass
class Bucket:
    a_minute: int
    left: float = field(init=False)
    last: float = 0.0

    def __post_init__(self) -> None:
        self.left = float(self.a_minute)

    def reserve(self, prompt: int, max_out: int, now: float) -> int | None:
        refill = (now - self.last) * self.a_minute / 60
        self.left = min(self.a_minute, self.left + refill)
        self.last = now
        need = prompt + max_out
        if need > self.left:
            return None
        self.left -= need
        return need

    def settle(self, reserved: int, really: int) -> None:
        self.left += reserved - really


chat = Bucket(a_minute=60_000)
for second in range(4):
    held = chat.reserve(prompt=4_500, max_out=16_000, now=second)
    print(second, "reserved" if held else "wait", f"{chat.left:8,.0f} left")

tidy = Bucket(a_minute=60_000)
fits = sum(tidy.reserve(4_500, 400, now=0) is not None for _ in range(20))
print(f"with a limit of 400 tokens for the answer, {fits} calls fit at once")
```

The first caller asked for up to 16,000 tokens "to be safe" and blocked the others, although an answer has 200. OpenAI's manual warns that an output limit set too high can itself cause limit errors. Set it to what you need.

When the bucket is empty, not everybody waits the same way. The chat goes first, the summaries go into [the queue](@queues), and an experiment gets an error. That is a decision for people, written in a table, not something to be found out at 12:55.

## Write it down | the call log | without a record there is no bill, no repair and no eval

```er alt="A table calls with task, service, customer hash, model and version, prompt version, tokens in, cached, out, price, time to first token, stop reason, and a link to a separate table with the texts, which are deleted after 30 days."
table calls @0,0
id uuid PK
at timestamptz
service text
task text
model_version text
prompt_version text
tokens_in int
tokens_cached int
tokens_out int
dollars numeric
first_token_ms int
stop_reason text
table texts @1,0
call_id uuid FK
prompt text
answer text
delete_after date
calls 1--0..1 texts "kept apart, for a short time"
```

The numbers may be kept for years. The **texts** are another matter: people write their illnesses, their addresses and their anger into a chat. So they lie in a separate table, with a shorter life, fewer readers, and names removed where possible. But do keep some. From these texts come the new cases for your [test set](@llm-evals), and only they can tell you why Tuesday was a bad day.

::: trap A gateway for one
With one service, one model and one vendor, a gateway is one more box that can be down. Then a small module inside the service does the same: one function `ask(task, prompt)` with a deadline, a budget and a log line behind it. When the second team arrives, that function moves into a service of its own, and no caller has to change.
:::

::: bhola Then we take the cheapest one each day
"If there is one door, we can take whoever is cheapest that day!" What is right about it, and what does he forget?
---
Right: the callers do not notice, and the price list changes often, so he is free to go. Forgotten: each change of model is a [release](@deploys) and has to pass the exam, also for tone and for Hindi. The prompt caches at the old vendor are cold on the first day at the new one. And customers' texts then travel to one more company, which the contract and the privacy page must allow. So: a second vendor always *ready*, a change when it is worth it, perhaps twice a year, not each morning.
:::

::: draw Lunch with half a vendor
At 13:00 vendor A refuses half of your calls: "too many requests". The chat, the search and the nightly summaries all use A. Draw what the gateway does with each of the three, and what the customers see.
---
```flow alt="A refused call is sorted by task. Chat goes to vendor B. Search shows the plain results without a summary. Night summaries go into the queue until the evening."
r: err "A says:\ntoo many" @0,1
w: ask "Which task?" @1,1
c: step "Vendor B\n(tested daily)" @2,0 {c=m}
s: step "Plain results,\nno summary" @2,1 {c=g}
n: sub "Queue,\nafter 15:00" @2,2
b: ok "Customer sees\nnothing" @3,0
b2: end "A bit less\ncomfort" @3,1
b3: end "Nobody\nis waiting" @3,2
r -> w
w -> c "chat"
w -> s "search"
w -> n "summaries"
c -> b
s -> b2
n -> b3
```
First the gateway sends *less* to A, and does not try each refused call five times, because failed requests can count against the limit too. Then every task gets what it deserves. One of them moves, one does without, one waits. That these three lines existed *before* 13:00 is the whole art.
:::

With this the box that guesses has its place: a door in front, checks behind, memory and hands of its own, and an exam before every change. In the next part you will put it to work in [whole designs](@a-support).

::: quiz Which cache can give a customer the answer to a question they did not ask?
- [ ] The cache for exactly the same request, with the customer in the key
- [ ] The vendor's cache for the beginning of the prompt
- [x] The semantic cache
---
The first one compares letter by letter, and the second only saves reading, since the answer is written anew. A semantic cache decides by similarity, and similar is not the same.
:::
