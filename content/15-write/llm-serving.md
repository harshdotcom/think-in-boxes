---
title: "Inside a model server"
key: Model server
lead: "Between your call and the graphics card stands a server that decides who gets on, who waits and what is kept in memory. Know its two phases and its one scarce good, and you can judge a price, a slow answer and the wish to run a model yourself."
hook: "The bus is dear, whether one person sits in it or forty. So it stops after every token: who has arrived gets off, who is waiting gets on."
links: "queueing: a full bus and a long line at the stop; caching: the KV cache is one too, and it is what fills the memory; autoscaling: why a model server cannot grow in ten seconds; llm-numbers: the two clocks come from the two phases; load-balancing: send a conversation back to the machine that remembers it"
terms: "prefill = the phase in which the server reads the whole prompt at once; decode = the phase in which it writes one token after another; KV cache = the notes the model keeps for every token it has read, so that it need not read it again; continuous batching = letting requests join and leave the group after every token; preemption = pushing a running request back into the line because memory is full"
docs: "Orca, OSDI 2022: iteration-level scheduling | https://www.usenix.org/conference/osdi22/presentation/yu; PagedAttention and vLLM, SOSP 2023 | https://arxiv.org/abs/2309.06180; Sarathi-Serve, 2024: chunked prefill | https://arxiv.org/abs/2403.02310; Disaggregated prefilling, vLLM documentation | https://docs.vllm.ai/en/stable/features/disagg_prefill/"
---
```scene alt="A mint-green bus with Maybe at the wheel. Of its five seats four are taken. At the stop one passenger gets off happily while another one is about to get on."
const g=fog(); box(70,g-108,270,84,'',{fill:'m',r:14}); for(let i=0;i<5;i++) box(84+i*38,g-96,32,32,i===4?'':['A','B','C','D'][i],{fill:i===4?'dark':['y','b','o','v'][i],r:5,size:16}); circle(120,g-14,15,{fill:'dark',c:'soft'}); circle(290,g-14,15,{fill:'dark',c:'soft'}); maybe(308,g-28,{k:.72,look:'r',mood:'happy'}); person(33,g,{i:1,look:'l',mood:'happy',pose:'cheer'}); sign(452,g,'stop',{fill:'y',h:84}); person(388,g,{i:3,look:'l',pose:'wave'}); text(210,g-124,'one more token, then the next stop',{size:14,c:'soft'});
```

::: why
To write **one** token, a model has to use **all** its weights: billions of numbers that travel from the memory of the graphics card (the **GPU**) to its calculating units. For one reader this trip is almost pure waste, because the units calculate faster than the memory can deliver. But once the weights are there, they can be used for forty readers at the price of one trip. So a model server lives from putting strangers together. And since every conversation needs its own notes, the number of strangers is limited by **memory**, not by arithmetic.
:::

## Read, then write | prefill and decode | reading is one big gulp, writing is sip by sip

An answer has two phases, and they are as different as a lorry and a bicycle.

- **Prefill**: all tokens of the prompt go through the model at once. The GPU is busy calculating. At the end stands the first token. This is the first clock from [the last lesson](@llm-numbers).
- **Decode**: one token for each step, and each step carries the weights past once more. Now the memory is the narrow place. This is the second clock.

Let us take a real card and calculate the ceiling. An [H100](https://www.nvidia.com/en-us/data-center/h100.html) has 80 GB of memory and moves 3.35 TB a second. A model with 8 billion weights of 2 bytes weighs 16 GB.

```py run as=card
memory, moved = 80e9, 3.35e12  # bytes, bytes a second (H100 SXM)
weights = 8e9 * 2  # 8 billion numbers of 2 bytes

steps = moved / weights
print(f"at most {steps:.0f} steps a second")
print(f"one reader:     at most {steps:4.0f} tokens a second")
print(f"forty readers:  at most {steps * 40:,.0f} tokens a second together")
```

This is an upper limit, not a promise: each reader's notes have to travel too, and other work comes on top. But it explains the whole business. The step costs nearly the same, full or empty.

## Notes for every token | KV cache | it saves the re-reading and fills the memory

In [the first lesson](@llm-box) we said that the model reads everything again for each new token. It would be terribly slow to really calculate it again. So the server keeps for each token two sets of numbers per layer, called *key* and *value*, and the next step only looks at them. This is the **KV cache**. It is not an option like [Sticky](@caching): without it nobody could pay for long answers.

How large is it? The size follows from the plan of the model. Here are the values from the public [configuration file](https://huggingface.co/ibm-granite/granite-4.1-8b/raw/main/config.json) of IBM's Granite 4.1 with 8 billion weights: 40 layers, 8 key-value heads, 128 numbers for each head.

```py run after=card hl="per_token ="
layers, heads, head_size, number = 40, 8, 128, 2  # bytes for a number
per_token = 2 * layers * heads * head_size * number  # key and value
print(f"{per_token / 1024:.0f} KiB for each token")

free = memory * 0.9 - weights  # 10% kept for the server itself
print(f"{free / 1e9:.0f} GB left for notes")
for talk in (1_000, 5_000, 50_000):
    print(f"{talk:6,} tokens each: {free / (per_token * talk):4.0f} readers")
```

Look at the last line. With prompts of 50,000 tokens, the whole card serves **seven** people. Long prompts do not only cost reading time. They take away seats.

```cells alt="GPU memory as a row: weights take 16 GB, then the notes of readers A, B, C and D in pages, then free pages, then a reserve." cap="The memory of one card. The weights are the same for everybody; the pages belong to conversations."
GPU | weights {b w=2} | A {y} | A {y} | B {o} | C {v} | A {y} | B {o} | _ | _ | reserve
> notes lie in small pages, wherever there is room
```

Early servers reserved one long piece of memory for the longest possible answer, and most of it stayed empty. The **PagedAttention** paper (2023, the beginning of the server *vLLM*) borrowed an old idea from operating systems: cut the notes into small **pages**, put them wherever there is room, keep a table. Two requests with the same beginning can even share pages. The authors reported two to four times the throughput of the systems before.

## Get on at every stop | continuous batching | decide anew after each token who is on board

The simplest group is a fixed one: collect some requests, start, wait until **all** are finished. But one answer has 20 tokens and another 800, and the short one leaves an empty seat behind.

**Continuous batching** decides after every step: who has finished gets off, who waits gets on. The idea was published with the system *Orca* in 2022 under the name *iteration-level scheduling*. For a very large model the paper reports 36.9 times the throughput of the server it was compared with, at the same latency.

```cells alt="Two timetables of three seats over seven steps. Above, with a fixed group, seats 1 and 3 stay empty after their short answers. Below, new requests take the seats at once."
fixed 1 | A {y} | A {y} | _ | _ | _ | _ | E {g}
fixed 2 | B {b} | B {b} | B {b} | B {b} | B {b} | B {b} | F {o}
fixed 3 | C {v} | _ | _ | _ | _ | _ | G {m}
join 1 | A {y} | A {y} | F {o} | F {o} | F {o} | I {n} | I {n}
join 2 | B {b} | B {b} | B {b} | B {b} | B {b} | B {b} | J {r}
join 3 | C {v} | E {g} | E {g} | G {m} | H {v} | H {v} | H {v}
> each column is one step: a token for everybody on board
```

```py run hl="if together and seats: || while line and len(seats) < 8"
import random
from collections import deque

rng = random.Random(7)
wanted = [rng.choice([20, 40, 60, 400]) for _ in range(200)]


def steps_needed(together: bool) -> int:
    line, seats, steps = deque(wanted), list[int](), 0
    while line or seats:
        if together and seats:
            pass  # a fixed group: nobody gets on before all are off
        else:
            while line and len(seats) < 8:
                seats.append(line.popleft())
        seats = [left - 1 for left in seats if left > 1]
        steps += 1
    return steps


for name, together in [("fixed groups", True), ("continuous", False)]:
    n = steps_needed(together)
    used = sum(wanted) / (n * 8)
    print(f"{name:13}{n:6,} steps, {used:.0%} of the seats used")
```

::: sim batching Fill the bus
Let requests arrive faster and faster. Watch the seats, the line and the time until the first token, once with fixed groups and once with joining after each step.
:::

::: predict The bus is running evenly for forty readers. Now somebody gets on with a prompt of 60,000 tokens. What do the other forty notice?
---
Their text **stands still** for a moment. Prefill of a long prompt is one heavy step, and everybody on board waits for it.

```time unit=ms max=340 alt="Above: readers get tokens every 20 milliseconds, then a long prefill of 240 milliseconds stops them. Below: the prefill is cut into pieces that ride along with the tokens."
"All at once" 0..20 "" m
20..40 "" m
40..280 "60,000 tokens are read, all wait" r
280..300 "" m
300..320 "" m
"In pieces" 0..20 "" m
20..40 "" m
40..80 "piece" b
80..120 "piece" b
120..160 "piece" b
160..200 "piece" b
200..240 "piece" b
240..280 "piece" b
280..320 "piece" b
```
The bars are an illustration. The cure is to cut the reading into pieces and let each piece travel in the same step as the others' next tokens (**chunked prefill**, described in the Sarathi-Serve paper of 2024). The reader with the long prompt waits a little longer, the others hardly notice.
:::

Large installations go one step further and give the two phases **separate machines**: some only read, some only write, and the notes are sent across. This lets you tune the two clocks one by one. The documentation of vLLM says plainly what it does *not* do: it does not raise the throughput.

## When the memory is full | under pressure | the bill for a crowd is paid in waiting

```state alt="A request waits in line, is read, writes, and finishes. When memory is full it is pushed out and goes back to the line."
wait: state "In line" @0,0
read: state "Prefill" "reads the prompt" @1,0
write: state "Decode" "one token a step" @2,0
done: final "Finished" @3,0
[*] @-0.8,0
[*] -> wait
wait -> read "a seat and pages are free"
read -> write "first token"
write -> done "end of the answer"
write -> wait "no page free: pushed out" {from=b to=b}
```

Answers grow while they are written, so a server that was full at noon can be *too* full a minute later. Then it takes a request off the bus, throws its notes away and reads it again later. That is **preemption**. A few are harmless. Many are a sign that work is being done twice.

Four numbers tell you how such a server feels, and [vLLM shows them all](https://docs.vllm.ai/en/stable/usage/metrics/): requests waiting, requests running, part of the KV cache in use, and preemptions. Scale by the **line** and by the **cache**, not by how busy the GPU looks: a GPU that writes for one single reader also looks busy.

```arch alt="Requests pass a router that knows which machine holds which beginning. Three model servers each have a line, GPU and notes. A file store holds the weights that a new server must load first."
u: app "Your services" @0,1
r: gate "Router" "same beginning,\nsame machine" @1,1
a: gpu "Server 1" "cache 71% full" @2,0
b: gpu "Server 2" "cache 64% full" @2,1
c: gpu "Server 3" "cache 93% full" @2,2 {c=r}
w: blob "Weights" "16 GB" @3,1
u -> r
r -> a
r -> b
r -> c
b ~> w "loads at start"
```

The **router** is worth a thought. Round robin, the usual rule for [equal servers](@load-balancing), throws the notes away: turn two of a conversation lands on a machine that has never seen turn one. A router that sends the same beginning to the same machine lets the server skip most of the prefill. It must still look at the line, or the favourite machine drowns. And a new server is not there in a moment: it has to fetch the weights and move them into the card first, so keep a reserve and [scale](@autoscaling) early.

::: gadbad A quiet server that is overloaded
At 13:05 answers are slow. The GPU says 98%, as on every day. The error rate is zero. Requests running: 60, as always. Gadbad smiles. What do you look at, and what do you probably find?
---
At the *waiting* requests, the preemptions and the length of the prompts. A likely story: since this morning a new feature puts ten more documents into each prompt. The same number of readers now needs three times the pages. The cache is full, requests are pushed out and read again, the line grows. Nothing is broken, so nothing reports an error.

What helps now: a limit on the length of a prompt, and a limit on the line with a quick "try again in a minute" ([backpressure](@backpressure)). What helps for good: fewer documents ([context](@context)), or more cards.
:::

## Rent the answer or rent the card | own or hosted | a card costs the same at night

::: trade Who runs the model?
- Buy tokens from a vendor | nothing to run, the largest models, you pay only for use | limits, their prices, your data travels to them | the start, and most products for ever
- Rent a card and run an open model | your choice of model and version, data stays in your cloud | you pay for the empty hours, and somebody must be on call | steady load, or a rule that data may not leave
- Buy the machines | cheapest for each token *if* they are busy for years | money first, a hall with power and cooling, and they grow old | very large, very steady, or no other way is allowed
:::

```py run
card_hour = 4.39  # dollars, H100 SXM at Runpod, read 31 December 2026
cards = 2  # one alone would be a single point of failure
month = card_hour * 24 * 30 * cards

dabba = 2_000 * 8 * 30  # chats a day, turns, days
small, medium = 0.00019, 0.00340  # dollars for a call, last lesson
print(f"two cards:      ${month:7,.0f} a month, busy or not")
print(f"small, hosted:  ${dabba * small:7,.0f} for {dabba:,} calls")
print(f"medium, hosted: ${dabba * medium:7,.0f}")
print(f"even with the small one at {month / small / 1e6:.0f} million calls")
```

For one city the answer is clear: buy tokens. The cards become interesting with seventy times the traffic, or when the reason is not money: a law, a contract, a model you trained yourself. (Prices from [Runpod](https://www.runpod.io/pricing) and the lists in the last lesson. Do the sum again on the day you decide.)

::: bhola Our own model!
"A cousin says we could put a model on a computer in the kitchen, and then it is free." Give Bhola the three numbers he needs.
---
**The hours.** A machine costs the same at 4 in the morning as at 1. Dabba's load is two peaks a day, so most hours are empty seats.
**The people.** Somebody must be reachable when it stops at lunch.
**The quality.** The model that fits is smaller than the one he liked in the demo, so the [evals](@llm-evals) have to be run again.
If after that he still wants it, there may be a good reason. "Free" is not one.
:::

::: draw Two kinds of guests
Dabba runs its own cards. By day customers chat and want their first word fast. By night 1,000 kitchens get summaries, and nobody waits. Draw one system for both, and say what happens when a customer writes at 3 in the morning.
---
```arch alt="Chats enter through the router with high priority. Night jobs wait in a queue and are let in by a gatekeeper only while the KV cache is below a limit. Both use the same model servers."
c: client "Customers" "want it now" @0,0
j: cron "Night job" "1,000 summaries" @0,1.4
r: gate "Router" "chats first" @1,0
q: queue "Patience" @1,1.4
k: worker "Filler" "adds work while\ncache < 70%" @2,1.4
g*2: gpu "Model servers" @2,0
c -> r
r -> g
j -> q
q -> k
k -> g "low priority"
```
The night work fills the empty seats, but only as many as leave room for guests. The customer at 3:00 goes past the queue. If the pages run out, the server pushes a summary off the bus, because it can be read again and nobody notices.
:::

The two sister courses show these machines from close by: [Around the Model](https://harshdotcom.github.io/around-the-model/) with load tests and sizing, [Open the Weights](https://harshdotcom.github.io/open-the-weights/) with the arithmetic on the card.

::: quiz A model server suddenly has room for only half as many readers. The model and the card are the same. What is the most likely cause?
- [ ] The answers are written more slowly
- [x] The prompts have become about twice as long
- [ ] The GPU calculates more slowly than yesterday
---
Seats are limited by the memory for notes, and each token of each conversation takes the same amount. Twice the tokens, half the readers.
:::
