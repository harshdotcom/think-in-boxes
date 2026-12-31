---
title: "Design: is this payment a theft? (100 ms)"
key: Payment fraud
lead: "While the customer looks at a turning wheel, somebody has to decide whether the card is stolen. One payment in a thousand is. The truth arrives after weeks, thieves read your answers like a teacher's corrections, and every honest person you stop is angry."
hook: "Not two doors but three. Most walk through, a few are stopped, and those in between are asked one more question. Maybe has a tenth of a second for each."
links: "ml-metrics: with one theft in a thousand, precision is the number that hurts; features: the counts of the last five minutes are the strongest facts here; idempotency: a payment that is tried twice must not count as two; circuit-breakers: what happens when the judge is silent; chain: rules, model and people stand in a row, and each may decide; d-payments: the money itself, and the books"
terms: "chargeback = the bank takes the money back because the card's owner did not make the payment; velocity feature = how often something happened in the last minutes, for one card, device or address; step-up = asking for one more proof before going on; card testing = trying hundreds of stolen card numbers with small amounts to see which still work; selective labels = the truth is known only for the cases one let through; account takeover = a thief uses the account of a real customer"
docs: "How we built it: Stripe Radar, 2023 | https://stripe.dev/blog/how-we-built-it-stripe-radar; A primer on machine learning for fraud detection, Stripe | https://stripe.com/en-ie/radar/guide; ML models for fraud, talk by Michael Manapat, Stripe | https://www.infoq.com/presentations/stripe-ml-models-fraud; Dispute timeframes, Adyen documentation | https://docs.adyen.com/risk-management/understanding-disputes/dispute-timeframes"
---
```scene alt="Three doors in the fog: a green one stands open, a yellow one has a lock, a red one is closed. Maybe stands in front with a clock above it and points. A customer and Gadbad with a card wait in line."
const g=fog(); gadbad(44,g,{look:'r',mood:'grin',pose:'hold',k:.95}); box(60,g-66,34,22,'card',{fill:'o',size:12.8,r:3}); person(128,g,{i:2,look:'r',mood:'happy'}); maybe(212,g,{look:'r',mood:'think',k:1.05,pose:'point'}); clock(212,38,20); text(212,78,'0.1 s',{size:15,b:1}); [['g','go'],['y','prove it'],['r','stop']].forEach(([c,w],i)=>{ const x=318+i*62; box(x-24,g-104,48,104,'',{fill:c,r:4}); text(x,g+24,w,{size:15}); if(i===0) path('M'+(x-24)+' '+(g-104)+'L'+(x-6)+' '+(g-92)+'V'+(g-8)+'L'+(x-24)+' '+g+'Z',{c:'ink',fill:'dark'}); if(i===1) lock(x,g-52); if(i===2) cross(x,g-54,14); });
```

::: why
A card number is a secret that you tell to every shop. Sooner or later it is copied. When the real owner finds a payment they never made, their bank takes the money back **from the shop**. So the lunch is eaten, the money is gone, and a fee comes on top. The shop could check everybody carefully, but honest people leave when it takes long. The only moment to act is the short one between "Pay" and "Paid", and in it nobody knows the truth.
:::

## Ask before you draw | ask | three answers, a time limit, and who pays for mistakes

| Question | Answer | What follows |
| --- | --- | --- |
| How long may it take? | 100 ms at the 99th percentile, inside the payment | few network calls, a deadline |
| Yes or no only? | no: also "one more proof", such as a code by phone | two thresholds, not one |
| When is the truth known? | the card's owner has about 120 days | today's data has holes |
| What if the judge is silent? | small orders of known people pass, the rest needs a proof | rules as a fallback |
| Must we explain it? | yes, to the customer's face | store the reasons with the decision |
| Who is against us? | people who try, learn and come back tomorrow | never give a thief a detailed "why" |

Stripe wrote in 2023 that its system judges in under 100 ms with more than a thousand facts for each payment, and wrongly blocks 0.1% of the honest ones. So the time limit is hard, and possible.

## Do the sums | count | 4,000 thefts in 4 million, a crowd of false alarms

```py run
payments, theft_share = 4_000_000, 0.001
thefts = payments * theft_share
loss = 900 + 500  # stolen order and the bank's fee, rupees
print(f"{thefts:,.0f} thefts a day, ₹{thefts * loss / 1e6:.1f} million lost")

for wrong in (0.01, 0.001):
    alarms = (payments - thefts) * wrong
    caught = 0.8 * thefts
    print(f"{wrong:.1%} false alarms: {alarms:6,.0f} honest people stopped,")
    print(f"     {caught / (caught + alarms):.0%} of the alarms are right")

people, cases = 20, 150  # a day
print(f"{people} people can look at {people * cases:,} cases a day")
```

The last line sets a hard limit. People can look at fewer than one payment in a thousand. So the machine decides nearly alone, and hands over only what is both doubtful and dear.

## The contract | contract | the answer is a door, a number, and reasons for later

```http
POST /risk HTTP/1.1
Idempotency-Key: pay-7731

{"card": "tok_9f2", "device": "phone-17", "amount": 940,
 "customer": 5512, "deliver_to": "Hill Road 5"}

HTTP/1.1 200 OK

{"door": "prove", "risk": 0.12, "model": "risk-58",
 "decision": "D-20b7", "reasons": ["9 cards on this device"]}
```

The card number itself never comes here, only a **token**, a name for it that is worth nothing to a thief. The caller acts on `door` alone. `reasons` are for support and never for the screen. And `decision` is the thread by which a chargeback, four months later, finds back to the facts of this moment.

## What the model may know | velocity | one stolen card is normal; its *pattern* is not

A single payment looks innocent. The thief shows in the **repetition**: one phone, nine cards, five minutes. So the strongest facts are counts over sliding windows, for the card, the device, the address, the phone number, and for their pairs.

```py run type hl="def seen || # count first"
from collections import Counter


class Velocity:
    """How often was this key seen in the last minutes?"""

    def __init__(self, minutes: int = 60) -> None:
        self.minutes = minutes
        self.slots: dict[int, Counter[str]] = {}

    def seen(self, key: str, minute: int) -> int:
        old = minute - self.minutes
        self.slots = {at: c for at, c in self.slots.items() if at > old}
        self.slots.setdefault(minute, Counter())[key] += 1  # count first
        return sum(counts[key] for counts in self.slots.values())


v = Velocity(minutes=5)
for minute, card in enumerate(["A", "B", "C", "D", "E", "F", "G"]):
    device = v.seen("phone-17", minute)
    print(f"12:0{minute} card {card}: device seen {device} times", end="")
    print(", card once" if v.seen(f"card-{card}", minute) == 1 else "")
```

Each card is used once, and each payment for itself is fine. Only the count for the *device* gives it away. One slot per minute, and the oldest slot is dropped as a whole, so memory stays bounded. In the real system this lives in a [key-value store](@caching) with a time to live, the same for all servers.

```time unit=ms max=110 alt="A budget of 100 milliseconds: 5 to parse and check rules, counters and customer facts at the same time up to 25, model up to 45, decision and log at 50, reserve until the deadline at 80, and 20 for the network." cap="The budget. Assumed numbers. The facts are fetched side by side, never one after the other."
"Rules" 0..5 "5" b
"Counters" 5..20 "15" y
"Customer facts" 5..25 "20" y
"Model" 25..45 "20" m
"Decide, log" 45..50 "" g
"Reserve" 50..80 "for slow days" v
at 80 "deadline: fallback"
```

## Let it grow | boxes | rules, then counts and a model, then people, then the truth

```arch gx=50 alt="The design grows in four steps: rules inside the payment service; a model with fast counters; a review queue with people for doubtful large orders; a decision log that is joined with chargebacks months later for training."
step "Day one: ten rules. Blocked cards, amounts above ₹20,000, more than five cards on one phone. They are quick, everybody understands them, and they stay for ever."
u: client "Pay" @0,1
p: app "Payment service" @1,1
r: shield "Rules" "hard yes and no" @0,0
b: ext "Bank" @0,2
u -> p
p -> r {from=t to=r}
p -> b "if yes" {from=b to=r}
step "Rules see one sign at a time. A model weighs hundreds together. It needs fresh counts, and it answers with a number."
m: model "Risk model" "score 0 to 1" @2,1
c: cache "Counters" "per card, device,\naddress" @3,1
p -> m "80 ms"
c -> m
step "For a large and doubtful order a person looks. The food is not cooked before that. The queue has a limit and a clock."
q: queue "To check" "large and\ndoubtful" @2,2
h: person "Reviewer" "5 minutes" @3,2
p ~> q {from=b to=l}
q -> h
step "Every decision is kept with all facts, score and reasons. Weeks later the chargebacks arrive and say who was right."
l: log "Decisions" "facts, score,\nreasons" @2,0
x: ext "Chargebacks" "up to 120 days" @4,0
t: cron "Training" @3,0
p ~> l {from=t to=l}
x ~> t
l ~> t
t ~> m {from=b to=t}
```

The rules stand *beside* the model and not inside. A rule is a promise ("this card is reported as stolen: never"), and a [promise must not be a probability](@ml-or-not). It also reacts in a minute, when a new trick appears at noon and the next model comes on Sunday.

## Three doors, set by money | thresholds | compare what each door costs at this risk

What does each door cost, if the risk is `p`? We assume: an honest customer who is blocked costs ₹210 (lost profit and trust). One more proof makes 10% of the honest give up, and 15% of the thieves pass it anyway.

```py run hl="def costs"
def costs(p: float) -> dict[str, float]:
    return {
        "go": p * 1400,
        "prove it": (1 - p) * 0.10 * 210 + p * 0.15 * 1400,
        "stop": (1 - p) * 210,
    }


last = ""
for step in range(10_001):
    p = step / 10_000
    door = min(costs(p), key=lambda d: costs(p)[d])
    if door != last:
        print(f"from {p:5.1%}: {door}")
    last = door
```

```chart x="risk of theft, %" y="expected cost, ₹" xmax=60 max=250 h=250 alt="Three lines. Go rises steeply from zero. Prove it starts at 21 and rises slowly. Stop starts at 210 and falls. The lowest line is go up to 1.7 percent, prove it up to 47 percent, then stop." cap="Always take the lowest line. The doors change where the lines cross."
fn g 0..17.8: 14*x "go"
fn y 0..60: 21+1.89*x "prove it"
fn r 0..60: 210-2.1*x "stop"
at x 1.7 "1.7%"
at x 47.4 "47%"
```

Without the middle door there would be one line at 13%, and between 1.7% and 47% every decision would be a bad compromise. This is why banks ask for a code now and then. The numbers depend on the **amount**. A tea for ₹40 may pass at 10%, sixty lunches may not. So calculate with the real amount of the order, and not with one threshold for all. This needs [calibrated](@ml-metrics) scores.

## The payments you will never understand | selective labels | whoever is stopped can no longer prove you wrong

The model blocks a payment. Was it a theft? **Nobody will ever know.** There is no order, so there is no chargeback. Now train the next model on what you know: only on payments that were let through. The clearest thefts are missing from it. And you cannot measure how many thefts you catch, for you see only those that got away.

Stripe described the way out: let a small random share of the would-be-blocked payments pass, and look what happens. Each such payment then speaks for many.

```py run hl="weight = "
import random

rng = random.Random(21)
STOP, OPEN = 0.47, 0.05  # we let 5% of the stopped ones through

got_away = caught = honest = true_caught = 0.0
paid = 0
for _ in range(1_000_000):
    odd = rng.random() < 0.003  # few payments look odd at all
    risk = rng.betavariate(5, 2) if odd else rng.uniform(0, 0.001)
    theft = rng.random() < risk
    if risk < STOP:
        got_away += theft
        continue
    true_caught += theft  # we could not know this in real life
    if rng.random() < OPEN:
        weight = 1 / OPEN
        caught += weight * theft
        honest += weight * (not theft)
        paid += theft

print(f"thefts that got away: {got_away:,.0f}")
print(f"stopped thefts: about {caught:,.0f} (true: {true_caught:,.0f})")
print(f"recall     about {caught / (caught + got_away):.0%}")
print(f"precision  about {caught / (caught + honest):.0%}")
print(f"price: {paid} thefts let through on purpose")
```

It feels wrong to let a likely thief go. Compare the price with what you buy: the only honest measure of the whole system, and the only fresh examples of the hard cases. Stripe refined it. The higher the score, the smaller the chance to pass, and the weight is always one divided by that chance. Do it only for small amounts.

## How do you know it is good? | evaluation | money saved, honest people disturbed, for each segment

- **Before the launch:** train on data that is at least 120 days old and test on the month after. Marks: recall at a fixed share of disturbed customers, in *rupees* and not in cases.
- **In the shadow, two weeks:** does the share for each door stay the same? A new model with other scores and old thresholds is a new policy that nobody chose.
- **Live:** an [experiment](@experiments) by customer. Goal: money lost plus profit lost. Guards: share of payments that succeed, calls to support, and all of it **by group**: new customers, foreign cards, small towns. An average of 0.1% can hide a town where it is 4%.

::: gadbad Fifty cards in one breath
Gadbad has 50 stolen cards and one phone. It sends all 50 payments *in the same tenth of a second*. The rule says "at most five cards for one phone in an hour". All 50 pass. How?
---
The service reads the counter (0), judges, pays, and *then* adds one. Fifty requests run side by side, and all of them read 0. It is the old [race](@races) between looking and acting, now across machines.

Look at `seen` above: it **adds first and answers with the new value**, in one step. In Redis that is `INCR`, which is atomic. So the sixth request gets a 6, however close they are. Count *attempts*, also refused ones, because many refused cards on one phone are a strong sign of card testing. And the same payment sent again after a timeout must not count twice: give it an [idempotency key](@idempotency).
:::

::: bhola My cousin's wedding!
"My cousin orders 300 lunches for the wedding, on a new phone, from a hotel. And your machine says NO, in front of the whole family! Throw it out!" What do you change?
---
Not the threshold. The facts were odd: new device, 200 times the usual amount, new address. This is exactly the case for the middle doors: first *prove it*, and because it is large and doubtful, a person calls within five minutes. The loss on 300 lunches would be real, so the check is worth it. Three more things: the text on the screen offers a way ("we will call you now") in place of "declined". Support sees the top three reasons, the customer sees only a kind sentence, because the thief reads it too. And the cousin's "it was me" goes back as a label.
:::

## What they may ask next | defend | thieves share things, so look at the threads between them

::: ask Thieves change cards all the time. What stays the same?
Something always does: a phone, an address, a pattern of names. Connect all accounts that share such a thing, and look at the **group**. The classic tool is union-find:

```py run
parent: dict[str, str] = {}


def root(x: str) -> str:
    parent.setdefault(x, x)
    while parent[x] != x:
        parent[x] = parent[parent[x]]
        x = parent[x]
    return x


used = [("ali", "phone 1"), ("bea", "phone 1"), ("bea", "Hill Road 5")]
used += [("cem", "Hill Road 5"), ("dia", "phone 9")]
for account, thing in used:
    parent[root(account)] = root(thing)
for name in ("ali", "cem", "dia"):
    size = sum(root(a) == root(name) for a in {a for a, _ in used})
    print(f"{name}: group of {size}")
```

Ali and Cem have nothing in common, and still belong together. Care with things that many honest people share: a hotel, a university network, a family phone. Give the group's size and its share of thefts to the model as facts, and do not block a group as a whole.
:::

::: ask In India a payment needs two factors anyway. Why judge it at all?
The Reserve Bank of India demands at least two different factors for digital payments, with some exceptions, and its [directions of 2025](https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12898), in force since April 2026, let banks add checks according to risk. That closes the door to a copied card number. It does not close it to a thief who talks somebody into reading out the code, or who took over the account. There the pattern (new phone, new address, much money) is all one has.
:::

::: ask Trees or a neural network?
Begin with boosted trees: strong on tables, quick, and trained in minutes. Stripe used both together and moved to a network alone in 2022. Leaving out the trees without a replacement would have cost 1.5% of recall, so the network was redesigned first. The gain was training that took over 85% less time, less than two hours, and so more tries for each week. Against somebody who learns, the speed of *your* learning is a feature.
:::

::: draw When the model is silent
Draw the decision at the deadline: 80 ms are over and there is no score. Known or new customer, small or large amount. Which door for whom, and why not one answer for all?
---
```flow gx=62 alt="No score after 80 ms. If a hard rule says no, stop. If the amount is above 1000 rupees or the customer is new, ask for a proof. Otherwise go. All are marked for a check afterwards."
a: start "No score\nin 80 ms" @0,0
b: ask "Hard rule\nsays no?" @1,0
c: ask "New customer\nor above ₹1,000?" @2,0
g: ok "Go, and check\nit afterwards" @3,0
s: err "Stop" @1,1.4
p: step "Prove it" @2,1.4 {c=y}
a -> b
b -> c "no"
c -> g "no"
b -> s "yes"
c -> p "yes"
```
"Let all pass" (**fail open**) is an invitation: thieves would try to make your model slow. "Stop all" (**fail closed**) turns a small fault into a day without income. The middle door is what makes a fallback possible at all. And limit the damage: if the fallback answers for more than some minutes, lower the ₹1,000.
:::

::: quiz The model blocks 3,000 payments a day. You want to know how many of them were honest. Which data tells you?
- [ ] The chargebacks of the last four months
- [ ] The complaints: honest people will call
- [x] A small random share of them that you let through
---
Chargebacks exist only for payments that went through. Complaints come from some of the honest and also from a few clever thieves. Only a random sample, watched until the truth is ripe, answers the question.
:::
