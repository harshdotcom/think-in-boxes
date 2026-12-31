---
title: "Design a service that makes pictures"
key: Picture service
lead: "A sentence goes in, a picture comes out, and for a second or more a very expensive card works for one customer alone. So this is mainly a design about a line: who is next, what happens when a card dies, and how one large customer does not block all the others."
hook: "Maybe paints by removing noise, step after step. It cannot be hurried, so somebody must decide who comes next."
links: "queues: the line, the lease and the job that always fails; blob-storage: where the bytes go, past your servers; autoscaling: cards need minutes to wake up; strategy: who is next is a rule you can swap; llm-serving: the same cards with another rhythm"
terms: "diffusion model = a model that makes a picture by removing noise in many steps; latent = a small compressed form of the picture in which the model works; tenant = one customer of a shared service; noisy neighbour = a tenant whose load makes all others wait; fair queue = a line that serves the tenant next who has had the least so far; cold start = the time until a new worker has loaded its model; content credentials = signed data about how a picture was made, defined by the C2PA standard"
docs: "Latent diffusion models, 2021 | https://arxiv.org/abs/2112.10752; Stable Diffusion XL timings on NVIDIA cards | https://huggingface.co/stabilityai/stable-diffusion-xl-1.0-tensorrt; Fairness in Serving LLMs, 2024 | https://arxiv.org/abs/2401.00588v2; Amazon SQS fair queues, 2025 | https://aws.amazon.com/blogs/compute/building-resilient-multi-tenant-systems-with-amazon-sqs-fair-queues"
---
```scene alt="Three frames in a row: the first full of dots, the second with fewer dots and the shape of a lunch box, the third a clean lunch box. Maybe stands beside them with a brush. Two people wait on the left."
const g=fog(); person(34,g,{i:2,look:'r',mood:'calm'}); person(84,g,{i:4,look:'r',mood:'doubt'}); const F=[138,234,330]; F.forEach((x,i)=>box(x,g-142,82,82,'',{fill:'paper',r:4})); const N=[90,34,0]; let s=7; const R=()=>(s=(s*16807)%2147483647)/2147483647; F.forEach((x,i)=>{ if(i===1){box(x+26,g-98,30,24,'',{fill:'steel',r:4});box(x+26,g-122,30,24,'',{fill:'steel',r:4});} for(let k=0;k<N[i];k++) circle(x+6+R()*70,g-136+R()*70,2.6,{fill:['r','b','y','g','v'][k%5],no:1}); }); dabba(371,g-66,{k:.95,n:2}); arrow([222,g-101],[232,g-101],{head:7}); arrow([318,g-101],[328,g-101],{head:7}); maybe(440,g,{look:'l',mood:'happy',pose:'point'}); text(179,g-42,'step 1',{size:14,c:'soft'}); text(275,g-42,'step 15',{size:14,c:'soft'}); text(371,g-42,'step 30',{size:14,c:'soft'});
```

::: why
A web server works for a customer for some milliseconds and mostly waits, so a hundred can share it. A **diffusion model** begins with pure noise and removes a little of it in each step, and each step needs the whole card. The published timings for one well-known model, Stable Diffusion XL, are 1.47 seconds for one picture of 1024 × 1024 in 30 steps on an H100. In this time the card belongs to one customer. Work that is long, dear and arrives in waves cannot be done while the customer holds the line. It must be **written down, put in order, and done when a card is free**.
:::

## Ask before you draw | ask | how long, how many, for whom, and what is forbidden

| Question | Answer | What follows |
| --- | --- | --- |
| Who are the customers? | 10,000 companies, by API and by app | one of them will send 50,000 at once |
| How long may it take? | 10 seconds in the app, an hour for a catalogue | two classes of work |
| How long do pictures live? | 30 days | a rule for deleting from day one |
| What is forbidden? | a list, with people who decide the hard cases | checks before *and* after |
| Must one see that it was made by a machine? | yes | marks in the file and in the picture |
| May a job be lost? | no. Done twice is acceptable | a store of jobs, and results under fixed names |

## Do the sums | count | a hundred cards at lunch, a petabyte in a year

```py run
pictures_day = 2_000_000
seconds = 1.471  # SDXL, 30 steps, H100, from the model's page
card_hour = 4.39  # dollars, H100 SXM at Runpod, read 31 December 2026

average = pictures_day / 86_400
peak = average * 3
cards = peak * seconds
print(f"{average:.0f} pictures a second, {peak:.0f} at the peak")
print(f"{cards:.0f} cards busy at the peak, {cards / 0.7:.0f} with reserve")
print(f"${seconds / 3600 * card_hour:.4f} a picture on a card that is full")

night = average * 0.3 * seconds
print(f"at night {night:.0f} cards have work, the rest costs money")

terabytes = pictures_day * 1.5e6 / 1e12
print(f"{terabytes:.0f} TB a day, {terabytes * 365 / 1000:.1f} PB in a year")
print(f"{terabytes * 30:.0f} TB if we delete after 30 days")
```

(Two million a day, a peak of three times, 1.5 MB each: assumptions. Newer and larger models need several times longer, so put your own number in.) A picture costs a fifth of a cent **if the card is full**. At night most of the cards sleep and cost the same. So the question of money is: what work can be moved into the night?

## The contract | a job | a receipt at once, the picture later

```http
POST /pictures HTTP/1.1
Idempotency-Key: menu-7-cover

{"prompt": "a steel lunch box on a blue table", "count": 4,
 "size": "1024x1024", "class": "now"}

HTTP/1.1 202 Accepted

{"job": "j81", "status": "waiting", "about_seconds": 6}

GET /pictures/j81 HTTP/1.1

HTTP/1.1 200 OK

{"job": "j81", "status": "ready",
 "pictures": [{"url": "https://...", "valid_until": "13:05"}]}
```

`202` means: I have it, I am not finished. The app hears of the end by [a push](@realtime), companies by a call to their own address. The link is a [ticket with an end](@blob-storage), and the bytes never pass through our servers.

```state gx=132 gy=70 alt="A job goes from waiting to painting to checking to ready. A failed worker brings it back to waiting. The check can refuse it. It can be cancelled while waiting. After three failed tries it is given up and the credit goes back."
w: state "Waiting" "in the line of\nits customer" @0,0 {c=v}
p: state "Painting" "lease: 60 s" @1,0 {c=m}
k: state "Checking" "nobody sees it yet" @2,0 {c=b}
r: final "Ready" @3,0
x: bad "Refused" "with a reason" @2,1.2
c: final "Cancelled" @0,1.2
f: bad "Given up" "credit back" @1,1.2
[*] @-0.7,0
[*] -> w
w -> p "a card is free"
p -> w "lease ran out" {from=t to=t}
p -> k "30 steps"
k -> r "passed"
k -> x "forbidden"
w -> c "cancel"
p -> f "third time"
```

```er gx=100 alt="A customer has many jobs. A job has one or more pictures."
table customers @0,0
id bigint PK
credit bigint
weight int
table jobs @1,0
id text PK
customer_id bigint FK
prompt text
seed bigint
status text
tries int
table pictures @2,0
job_id text FK
number int
place text
delete_on date
customers 1--0..* jobs "orders"
jobs 1--1..* pictures "becomes"
```

Three columns will be needed later: `seed`, `tries` and `delete_on`. See whether you can guess what for.

## Let it grow | boxes | a book of jobs, a fair line, cards, a check, a shelf

```arch alt="The design grows in five steps: a job service with a book and one card worker, then a fair line in front of many cards, then a shelf with links, then checks before and after, then a night class and a scaler." gy=62
step "The heart: a service that writes each job into a book and answers at once. A worker with a card takes the next one."
u: web "Customer" @0,1
j: app "Job service" "limits, credit,\nreceipt" @1,1
d: db "Ledger" "jobs, credit" @1,2.2
g*3: gpu "Painter" "model stays loaded" @3,1
u -> j
j <-> d
j -> g {till=1}
step "One large customer fills the line, and everybody else waits. So there is one line for each customer, and a chooser that decides who is next."
q: queue "Fair line" "one lane for\neach customer" @2,1
j -> q
q -> g
step "The finished picture goes onto the shelf, under a name made from the job. The customer fetches it from there, not from us."
b: blob "Shelf" "job/number.png,\ngone after 30 days" @3,2.2
g -> b
step "Two checks. The sentence is checked before a card spends a second on it, and the picture before anybody can see it. Unclear cases go to people."
s: shield "Check 1" "the sentence" @1,0 {c=r}
z: shield "Check 2" "the picture,\nthen the marks" @4,2.2 {c=r}
h: person "People" "unclear cases" @4,1
j <-> s
b <-> z
z -> h
step "Cards wake up slowly, so a scaler looks at the age of the line, and cheap work waits for the night, when the cards have nothing to do."
a: cron "Scaler" "age of the line,\ntime of day" @3,0
a -> g
```

## Who is next? | the fair line | the one who has had the least so far

At 12:00 a printing house sends 50,000 pictures. At 12:01 Asha asks for one. In a simple line she waits until the 50,000 are done: with 150 cards that is eight minutes for *her one picture*. The printing house is called a **noisy neighbour**, although it has done nothing wrong.

A limit for each customer ("100 a minute") protects Asha, but it also leaves cards empty when nobody else is there. Better is a line that is **fair and never idle**: it counts how many seconds of card each customer has had, and serves the one with the least. A paper of 2024 describes this as the *virtual token counter* for language models. For pictures we count seconds.

```py run type as=fair hl="min(self.lanes || max(self.used.get"
from collections import deque


class FairLine:
    def __init__(self) -> None:
        self.lanes: dict[str, deque[float]] = {}
        self.used: dict[str, float] = {}

    def add(self, who: str, seconds: float) -> None:
        if who not in self.lanes:
            others = [self.used[w] for w in self.lanes]
            floor = min(others, default=0.0)
            self.used[who] = max(self.used.get(who, 0.0), floor)
            self.lanes[who] = deque()
        self.lanes[who].append(seconds)

    def next(self) -> tuple[str, float]:
        who = min(self.lanes, key=lambda w: self.used[w])
        seconds = self.lanes[who].popleft()
        self.used[who] += seconds
        if not self.lanes[who]:
            del self.lanes[who]
        return who, seconds
```

```py run after=fair
line = FairLine()
for _ in range(1_000):
    line.add("printer", 1.5)
clock, order = 0.0, list[str]()
for n in range(12):
    if n == 4:  # Asha and Ravi come a little later
        line.add("Asha", 1.5)
        for _ in range(3):
            line.add("Ravi", 3.0)  # larger pictures
    who, seconds = line.next()
    clock += seconds
    order.append(f"{who}@{clock:.0f}s")
print(" ".join(order))
```

One card, a thousand jobs in front, and Asha gets her picture almost at once. Ravi's pictures take twice as long, so he gets a turn half as often as the printer: fair is counted in **seconds of card**, not in requests. The line with `floor` is often forgotten. Without it, a customer who was away for a month would come back with a counter near zero and block everybody until it had caught up. Absence earns no credit.

::: trade How do you keep neighbours apart?
- One line, first come first served | nothing to build | one customer can block all | one customer, or work without hurry
- A limit for each customer | clear, and part of the price list | cards stand idle although work is waiting | always, as an outer fence
- A fair line | no idle cards, short waits for small customers | you must know the customer of each job, and keep counters | shared cards
- Cards of their own for the largest | a promise you can put into a contract | they pay for the empty hours | few very large customers
:::

You need not build it yourself. Amazon's queue service has had such a mode since July 2025: messages carry the customer's name, and when one of them fills the line, the others are served first.

## The card is lost, the picture is not | the lease | fixed name, fixed seed, one more try

A painter *borrows* a job for 60 seconds and renews the loan while it works ([the lease](@queues)). If the card dies, the job appears again and another card begins from the start. Three small things make this harmless:

- The **name** of the result is made from the job: `j81/2.png`. Painted twice, it is written twice to the same place.
- The **seed**, the number from which the first noise is made, is drawn once by the job service and stored with the job. The second try then looks like the first, on the same model, version and kind of card.
- **Credit** is reserved at the beginning and taken only at *ready*. A job that is given up returns it.

Look at the card itself, too. Loading a model takes much longer than one picture, so a painter that changes models all the time spends its day loading. Let each one keep one model and take jobs that fit. And between two steps there is always a good moment to ask: has the customer cancelled?

```time unit=s max=120 alt="Card one changes models three times and paints little. Card two keeps one model and paints almost all the time." cap="Loading 25 seconds (assumed) against painting"
"Card 1" 0..25 "load A" v
25..40 "paint" m
40..65 "load B" v
65..80 "paint" m
80..105 "load A" v
105..120 "paint" m
"Card 2" 0..25 "load A" v
25..120 "paint, paint, paint" m
```

::: gadbad One picture stops forty cards
Somebody orders a picture of 8192 × 8192. The painter's memory overflows, the process dies. The lease runs out, the job goes to the next card. That one dies too. After an hour forty cards are busy starting up, and the line is long. The errors all look different. Which mistakes were made?
---
A **poisoned** job goes round and kills one worker after the other. Each death costs a whole cold start and not only the job, and with every try one more card is gone.

The repairs, from the outside in. The **door**: only sizes that have been tested. The **counter**: the number of tries is written into the book *before* the painting starts, since a dead worker cannot write any more. After the second one the job goes to a separate shelf and a person. The **suspect cell**: a job on its second try runs on one card kept for such cases, so that it can only kill that one. And an alarm on "workers starting", not only on errors.
:::

## Two checks and a mark | safety | before the card, before the eyes, and into the file

The sentence is checked first, because it is cheap: words, and a small model that reads the meaning. But a harmless sentence can produce a terrible picture, and a clever one hides its wish. So the finished picture is looked at **by a second model that has not read the sentence**, and until it has passed there is no link to it, not even for the customer. What is unclear goes to people, with the picture blurred at first. How to build such a decision with two limits and a team behind it is a [design of its own](@a-moderation).

Then come the marks. The open standard **C2PA** puts signed data into the file: made by a machine, when, by which service. Its own guidance says what goes wrong: many platforms throw such data away when they make a smaller copy. So an invisible watermark in the picture itself is added, which leads back to the signed data. In the European Union the providers of such systems must mark their output so that machines can read it: new systems since 2 August 2026, older ones since 2 December ([a summary by the law firm Morgan Lewis](https://www.morganlewis.com/blogs/sourcingatmorganlewis/2026/08/eu-ai-acts-transparency-rules-what-went-into-effect-on-2-august)). A mark shows where a picture comes from. It does not show whether it is true.

::: bhola Nicer dishes
"Our photos of the food are so sad! Let it make beautiful ones for every dish." 20,000 kitchens, forty dishes each: with our sums that is some 1,500 dollars. Cheap! What do you say?
---
A picture of a dish that nobody has cooked is a **promise** that the kitchen will not keep. The customers order with their eyes, and the complaints come to [our own refund desk](@a-support). In many countries it is misleading advertising as well.

What works: real photos, made better in ways that do not lie, such as light, background and cut. Generated pictures for what is not a product: a banner for the festival, a pattern, an icon for "spicy". And a rule in the code: a picture with the mark *generated* cannot be used as the photo of a dish.
:::

## What they may ask next | defend | the price of each choice

::: ask How do you know that a new model is better?
There is no right answer to compare with. Take 300 fixed sentences and paint each with both models from the same seeds. A program checks what can be counted ("three spoons": are there three?). People see the pairs without knowing which is which and choose. In real life watch how many pictures are **downloaded**, and how often a customer presses "again".
:::

::: ask When do you start more cards?
Not when the cards are busy, because full cards are the goal. Look at the **age of the oldest job** in the class "now". A new card needs minutes, so also start by the clock, before lunch. When it still is not enough, make the promise smaller for a while: fewer steps, or two pictures instead of four, and say so.
:::

::: ask Can you store and reuse pictures for the same sentence?
Rarely. People expect a new picture each time, and a stored one from another customer could show something private. What can be reused is inside: the encoded sentence, and the loaded model. Only a fixed gallery of examples should come from the cache.
:::

::: draw From the tap to the picture
Draw the messages from "paint me a lunch box" to the picture on the screen. A card dies in the middle. Mark the moment when the customer is free again, and the moment from which nothing can be lost.
---
```seq alt="The customer sends a sentence. The job service checks it, writes the job with a seed and answers with a receipt. The first card borrows the job and dies. The lease runs out, a second card paints with the same seed, writes to the shelf. The check passes, the job becomes ready and the customer gets a link."
actors: c "Customer" web, j "Job service" app, q "Fair line" queue, a "Card 1" gpu, b "Card 2" gpu, s "Shelf" blob
c -> j: a lunch box, please
j -> j: check, seed, write the job
j ->> q: j81
j --> c: 202, about 6 s
a -> q: next?
q --> a: j81, lease 60 s
note a: dies at step 12
... the lease runs out
b -> q: next?
q --> b: j81, second try
b -> s: j81/1.png, hidden
b ->> j: painted
j -> s: check, mark, open
j ->> c: ready, here is the link
```
The customer is free after the `202`. From the moment the job is **written** nothing can be lost, only delayed. Between writing the job and putting it in line lies the usual gap: close it with an [outbox](@outbox), or let the painters take jobs straight from the table.
:::

::: quiz Customer A has 10,000 jobs waiting. B sends one. Why count seconds of card and not the number of jobs?
- [ ] Seconds are more exact on a computer clock
- [x] Jobs differ in size, and the scarce thing is time on the card
- [ ] It makes the line shorter
---
If one job is thirty times larger, a line that counts jobs gives its owner thirty times more of what is scarce. Always share out the thing that runs short.
:::
