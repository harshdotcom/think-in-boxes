---
title: "Fan-out: say it once, reach many"
key: Fan-out
lead: "One event, many who want to know. Publish and subscribe lets the speaker speak once and never learn who listens. The price is copies, and the great question is when to make them: when somebody writes, or when somebody reads."
hook: "Bhola says it once. The topic makes the copies. Bhola does not know who listens, and tomorrow somebody new may listen without asking him."
links: "event-logs: a log is one way to let many readers listen; coupling: what the speaker gains by not knowing the listeners; realtime: the last metre, from the server to the open phone; d-feed: a whole design around one question of this lesson; hot-keys: the famous account is a hot key; observer: the same idea between objects in one program"
terms: "publish and subscribe = the sender gives a message to a topic, and everybody who asked for that topic gets a copy, often called pub/sub; subscription = one listener's wish to get a copy; filter = a rule that says which messages of a topic a listener wants; fan-out on write = the copies are made when somebody posts, also called push; fan-out on read = the pieces are gathered when somebody looks, also called pull; event-carried state = an event that brings all the data a listener needs, so that it need not ask back; event storm = events that cause events in a circle"
docs: "Feeding Frenzy: Selectively Materializing Users' Event Feeds, SIGMOD 2010 | https://sns.cs.princeton.edu/assets/papers/2010-sigmod-silberstein.pdf; What do you mean by Event-Driven?, Martin Fowler 2017 | https://www.martinfowler.com/articles/201701-event-driven.html; Topics, RabbitMQ tutorial | https://www.rabbitmq.com/tutorials/tutorial-five-python; Message filtering, Amazon SNS | https://docs.aws.amazon.com/sns/latest/dg/sns-message-filtering.html"
---
```scene alt="At night Bhola calls out that there is biryani today. One arrow leads to a violet board named topic: specials. From the board three arrows lead to a phone, to Sticky and to Ledger."
const g=night({moon:0}); bhola(64,g,{look:'r',mood:'happy',pose:'up',say:'Biryani\ntoday!'}); box(150,g-108,104,54,'topic:\nspecials',{fill:'v',size:16}); arrow([106,g-80],[146,g-80],{c:'v'}); phone(330,84,'Biryani!',{w:66,h:58,size:13}); sticky(414,140,{look:'l',mood:'happy',k:.75}); ledger(350,g,{look:'l',mood:'calm',k:.75}); arrow([258,g-92],[290,66],{c:'v'}); arrow([258,g-80],[378,114],{c:'v'}); arrow([258,g-68],[316,g-40],{c:'v'});
```

::: why
A thing happens in one place and matters in many. If the place where it happens must call all the others, it has to know them, wait for them, and be changed for each new one. So the one who knows the least about the consequences carries all of them. Turn it round: the speaker announces, the listeners sign up. Now the speaker is free. But somebody still has to turn one message into a million copies, and copying a million times is work, whenever you do it. You can choose the moment. You cannot make it vanish.
:::

::: talk
bhola: When a lunch is late, tell the customer, the rider and my wife.
juhi: Your wife?
bhola proud: She asks for it since yesterday.
juhi happy: Then *she* should sign up. The order service must not know her.
:::

## Say it once | publish, subscribe | the speaker does not know who listens

```arch gx=70 alt="Step one: the order service calls kitchen, SMS and points one after the other. Step two: it tells a topic once, and the topic puts a copy into a queue for each of the three. Step three: statistics joins without any change to the order service."
step "The order service calls each of them. It knows three addresses, waits for three answers, and fails if one of them is down."
o: app "Order service" @0,1
k: app "Kitchen" @3,0
s: app "SMS" @3,1
p: app "Points" @3,2
o -> k {till=1}
o -> s {till=1}
o -> p {till=1}
step "It tells the topic once. The topic puts a copy into a queue for each listener. If SMS is down, its copies wait."
t: topic "Topic" "order paid" @1,1
q1: queue "for the kitchen" @2,0
q2: queue "for SMS" @2,1
q3: queue "for points" @2,2
o -> t
t -> q1
t -> q2
t -> q3
q1 -> k
q2 -> s
q3 -> p
step "Statistics signs up. Nobody opened the order service for it."
q4: queue "for statistics" @2,3
z: app "Statistics" @3,3
t -> q4 {c=g}
q4 -> z {c=g}
```

This is **publish and subscribe**. Notice the queue in front of each listener. Without it, a listener that is down at the wrong moment misses the news. A [log](@event-logs) gives the same freedom in another way: one copy, and a bookmark for each group.

**What do you put into the event?** Two styles, and both are called events:

- *Only the name*: "order B7 paid". Listeners who need more ask back. The event stays small, but at the peak a thousand events cause a thousand questions to the order service.
- *All they need*: "order B7 paid, kitchen 7, ₹250, two thalis, version 12". No questions, and a listener works even when the order service is down. But it now lives with a copy that grows old, and every field in the event is a promise you can no longer take away.

::: trap An order dressed up as news
"SendWelcomeMail" is not an event. It is a command for exactly one receiver, and the sender will be angry if nothing happens. An event is a fact in the past: "customer registered". If you need the thing to be done, and need to know whether it was, call the service or put a job into its queue. Martin Fowler calls the disguised form a passive-aggressive command.
:::

## Not everything for everyone | topics and filters | sort early, or each listener throws away 99%

If each listener gets each event, most work is throwing away. Two sieves help. A **topic** is chosen by the sender. A **filter** is set by the listener, and the middle applies it.

RabbitMQ builds names out of words with dots, and listeners ask with patterns. `*` stands for exactly one word, `#` for any number of words, also none. The rule is short enough to write down:

```py run hl="i in range(len(name) + 1)"
def fits(pattern: list[str], name: list[str]) -> bool:
    match pattern:
        case []:
            return not name
        case "#", *rest:
            return any(
                fits(rest, name[i:]) for i in range(len(name) + 1)
            )
        case word, *rest:
            same = bool(name) and word in ("*", name[0])
            return same and fits(rest, name[1:])
    return False


wishes = {
    "Mumbai office": "mumbai.#",
    "refund desk": "*.order.cancelled",
    "archive": "#",
}
for event in ("mumbai.order.paid", "pune.order.cancelled"):
    who = [
        name
        for name, wish in wishes.items()
        if fits(wish.split("."), event.split("."))
    ]
    print(f"{event:22} goes to {', '.join(who)}")
```

Amazon's SNS lets each subscription carry a filter over attributes of the message. In Kafka there is no filter in the middle: a reader gets the whole partition and drops what it does not want. So there the cut into topics matters more. A good first cut is one topic for each *kind of thing* (orders, payments), not one for each kitchen.

## Copy early or gather late | on write, on read | pay when it is posted, or pay when it is looked at

Now the listeners are people. Customers follow their favourite kitchens and open a page "News from my kitchens". There are two ways to fill it.

**Fan-out on write**: when a kitchen posts, put a line into the inbox of every follower. Opening the page is one read.
**Fan-out on read**: when a customer opens the page, ask each of their kitchens for its latest posts and merge them. Posting is one write.

```arch gx=80 gy=46 alt="Left: a kitchen posts, and the post is copied into three inboxes; each customer reads one inbox. Right: three kitchens keep their posts, and one customer gathers from all three at reading time."
group "On write: copy early" : k1 i1 i2 i3
k1: person "Kitchen 7 posts" @0,1
i1: db "Inbox: Asha" @1,0
i2: db "Inbox: Ravi" @1,1
i3: db "Inbox: Meera" @1,2
u1: person "Asha" "one read" @2,0
k1 -> i1
k1 -> i2
k1 -> i3
i1 -> u1
group "On read: gather late" : p1 p2 p3
p1: db "Posts: kitchen 7" @3,0
p2: db "Posts: kitchen 9" @3,1
p3: db "Posts: kitchen 12" @3,2
u2: person "Asha" "reads three,\nmerges" @4,1
p1 -> u2
p2 -> u2
p3 -> u2
```

::: predict 10 million customers follow 5 kitchens each. 20,000 kitchens post twice a day. 4 million customers open the page, 3 times a day each. Which way does less work?
---
A kitchen has 10,000,000 × 5 / 20,000 = 2,500 followers on average.
On write: 40,000 posts × 2,500 = **100 million** lines a day.
On read: 12 million openings × 5 kitchens = **60 million** look-ups a day.
So gathering is less work here. But work is not the only measure: with inboxes, the person waits for one read, and with gathering for the [slowest of five](@latency). And look at the waste: 6 of the 10 million never open the page, and their inboxes are filled all the same.
:::

## Decide for each pair | hybrid | copy for those who look often, gather for the rest

Averages hide the answer. A kitchen that posts once a week, followed by somebody who looks ten times a day: copy. A kitchen that posts every ten minutes, followed by somebody who looks once a month: gather. A paper from Yahoo in 2010 proved that you may decide for **each pair** of poster and follower on its own, and that this gives the least total work:

> copy, if the follower looks more often than the kitchen posts (weighted by what a copy and a look-up cost)

```py run hl="min(posts, looks)"
import random

random.seed(3)
kitchens = [random.choice([0.1, 0.5, 2, 20]) for _ in range(200)]
customers = [random.choice([0, 0, 0.2, 3, 10]) for _ in range(5_000)]

copy = gather = pairwise = 0.0
for looks in customers:
    for posts in random.sample(kitchens, 5):
        copy += posts
        gather += looks
        pairwise += min(posts, looks)
print(f"always copy    {copy:8,.0f} steps a day")
print(f"always gather  {gather:8,.0f}")
print(f"pair by pair   {pairwise:8,.0f}")
```

(Invented habits, and a copy counted as dear as a look-up. In the paper the hybrid was 14 to 30% better than the best pure way, depending on how uneven the followers were.) The more people differ, the more it helps.

::: gadbad The star
A film star opens a kitchen. Two million people follow it, and at 12:00 it posts. Your workers can write 100,000 inbox lines a second. What do people see, and what happens to all other kitchens?
---
2,000,000 / 100,000 = **20 seconds** of nothing but this one post. The last follower sees it 20 seconds after the first. If a fan comments and the comment travels faster, people see an answer to a post they do not have. And the small kitchens' posts wait behind the star's.

So the few with very many followers are **not** copied. Their posts are kept in one place, cached well, and merged in when somebody reads. Twitter was reported to do this in 2013: copies for nearly everybody, and a merge at reading time for the most famous. The rest of the wave gets its own queue, cut into blocks, so that others can pass between them.
:::

```tree alt="A post by a kitchen with 5,000 followers becomes one job, which is split into five jobs of a thousand followers each. A post by the star is stored once and not copied."
one post {n}
  under 100,000 followers {g}
    job: followers 1 to 1,000 {v}
    job: 1,001 to 2,000 {v}
    job: and so on {v}
  above {y}
    kept once {y} : merged when somebody reads
```

Each small job can fail and be repeated alone. Writing the same line twice into an inbox must do no harm, so the key is (customer, post).

## What goes round in circles | side effects | nobody sees the whole flow, so draw it

The freedom of not knowing each other has a price: nobody knows what happens. The flow is in no program text. It exists only in the list of subscriptions.

- **Circles.** "Order changed" makes the points service update the order, which publishes "order changed". This is an **event storm**. Give each event the id of the first event that caused it, and stop when an event has passed through, say, ten hands. Better still: publish only when something has really changed.
- **Silence.** If a listener's subscription is deleted by mistake, nothing fails. Compare numbers at the end of the day: as many invoices as payments?
- **Broken promises.** You rename a field, and a team you have never met is in trouble. An event is an [API](@rest-api): add freely, never take away.

::: bhola Take the post back
"The special is sold out! Delete the post. Now." With inboxes, two thousand copies are out there. What does it cost to take it back, and what do you do instead?
---
Finding and deleting 2,000 lines is a second fan-out, as dear as the first, and slower than Bhola's patience. So do not copy the *text*. Put only the post's **number** into the inboxes, and fetch the text at reading time from one cached place. Then deleting or correcting is one write, and everybody sees it at once. The price is one more look-up for each page, and it is worth it nearly always.
:::

::: trade When are the copies made?
- On write | reading is one quick look | many writes, waste for people who never come, slow for stars | many more reads than posts, few followers each
- On read | posting is one write, nothing wasted, always fresh | reading asks many places and waits for the slowest | people look rarely, or follow very few
- Both, by pair or by size | close to the least work | two paths to build, test and merge | feeds with stars and with sleepers
:::

::: draw The rider is at the door
"Rider at the door" must reach the customer's open app, the kitchen's screen, and, if the app is closed, an SMS. Draw topic, queues, listeners. Where would you filter?
---
```arch gx=70 alt="The rider service publishes to a topic deliveries. Three subscriptions: the live gate that holds open connections, the kitchen screen, which filters by its kitchen, and the SMS planner, which first asks whether the app is open."
r: app "Rider service" @0,1
t: topic "Topic" "deliveries" @1,1
q1: queue "live" @2,0
q2: queue "kitchens" "filter: at the door" @2,1
q3: queue "SMS" "filter: at the door" @2,2
g: gate "Live gate" "open lines" @3,0
k: app "Kitchen\nscreens" @3,1
s: worker "SMS planner" "app closed?" @3,2
r -> t
t -> q1
t -> q2
t -> q3
q1 -> g
q2 -> k
q3 -> s
```
The rider sends a position every few seconds, and only the live gate wants all of them. The filter in the middle keeps thousands of useless copies out of the other two queues. "Is the app open?" cannot be filtered there, because it is not a property of the event but of the moment.
:::

::: quiz A kitchen has 3 million followers and posts twice an hour. Most followers look once a day. Which way?
- [ ] Copy into all inboxes, because reading must be quick
- [x] Keep the post once and merge it in when somebody reads
- [ ] Send each follower an SMS
---
For each pair, 48 copies a day stand against one look-up. Copying would be 144 million writes a day for one kitchen. Keep it once, in a good cache, because it will be asked for often.
:::
