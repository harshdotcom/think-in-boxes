---
title: "Design a ticket sale for a festival"
key: Ticket sale
lead: "At ten o'clock 100,000 people want one of 5,000 seats. Most of them will leave with nothing. The task is not to serve them all, but to be quick, fair and honest, and never to sell one seat twice."
hook: "A door that is as wide as the hall behind it helps nobody. A number in the hand and a sign with \"now serving\" let everyone wait without pushing."
links: "backpressure: a waiting room is admission control with a friendly face; rate-limiting: the fence for robots; db-locks: how two people want one row; o-seats: the inside of the box called Seats; d-payments: what happens after the click on pay; queueing: why a nearly full shop is a slow shop"
terms: "waiting room = a place before the shop where people get a number and wait; admission rate = how many may enter the shop each second; hold = a seat kept for one person until a fixed time; overselling = selling more than there is; authorise and capture = first reserve the money, later take it; signed ticket = a note that only our servers could have written; scalper = somebody who buys to sell again at a higher price"
docs: "How Waiting Room makes queueing decisions, Cloudflare 2023 | https://blog.cloudflare.com/how-waiting-room-queues; Building Waiting Room, Cloudflare 2021 | https://blog.cloudflare.com/building-waiting-room-on-workers-and-durable-objects; SELECT and SKIP LOCKED, PostgreSQL | https://www.postgresql.org/docs/current/sql-select.html; Place a hold on a payment method, Stripe | https://docs.stripe.com/payments/place-a-hold-on-a-payment-method"
---
```scene alt="A calm row of people, each with a paper that has a number: 41, 42, 43. In front of them Gate stands at a door. Above the door a yellow sign says: now serving 40."
const g=night({moon:240}); person(48,g,{i:1,look:'r',pose:'hold',hold:'43',mood:'calm'}); person(138,g,{i:3,look:'r',pose:'hold',hold:'42',mood:'happy'}); person(228,g,{i:0,look:'r',pose:'hold',hold:'41',mood:'happy'}); gate(326,g,{look:'l',mood:'calm'}); door(420,g,{open:1}); box(296,26,150,50,'now serving\n40',{fill:'y',size:17});
```

::: why
There are 5,000 seats, and no design can make a sixth thousand. So most of these people will be disappointed today, whatever you build. What you *can* decide is how. If everybody runs to the counter at once, the counter falls over, and then even the seats that exist cannot be sold. This is a problem of **scarcity**, not of size: the shop needs to be only as large as the stream of people who can really buy. All others need something much cheaper than a shop: a number, a true answer, and a place to wait.
:::

::: talk
bhola: More servers! A thousand of them, for one day.
juhi: And then 100,000 people fight for the same 5,000 rows, only quicker.
bhola: So what do they do instead?
patience calm: They wait. I am good at that.
:::

## Ask, then count | ask and count | 100,000 come, but only 5 a second can buy

| Question | Answer (assumed) | What follows |
| --- | --- | --- |
| How many seats, how many people? | 5,000 numbered seats, 100,000 people within a minute | at two seats each, one buyer in forty is lucky |
| How long to choose and pay? | about 4 minutes | the seat must be kept that long |
| May a seat be sold twice? | never | one record decides |
| Must it be the first who gets one? | "fair", whatever that is | a decision to make in public |
| How long may the sale take? | 10 minutes is fine | that sets the size of the shop |

```py run
seats, each, finish = 5_000, 2, 0.8  # one in five gives up in the shop
people, stay, sale = 100_000, 4 * 60, 10 * 60

buyers = seats / each / finish
enter = buyers / sale
print(f"to let in      {buyers:8,.0f} people in ten minutes")
print(f"                {enter:7.1f} a second")
print(f"inside at once {enter * stay:8,.0f} (rate times stay)")
print(f"without a door {people / 5:8,.0f} pages a second, "
      "if all reload every 5 s")
print(f"no ticket for  {1 - seats / each / people:8.1%} of them")
```

Read the second and the fourth line again. The shop must serve **5** new people a second. The crowd makes **20,000** requests a second, most of them only to see whether something has changed. The whole art is to put something between the two that can carry the 20,000, and needs to know nearly nothing. (*Rate times stay* is Little's law, from [queueing](@queueing).)

## A number, and a sign on the wall | waiting room | one signed number for each, one public number for all

When you arrive, you get a **signed ticket**: your number and a [signature](@auth), in a cookie. The server keeps nothing about you. On the wall hangs one public number, *now serving*. Your page looks at that number every ten seconds, and when it reaches yours, the door lets you in.

```seq alt="Before ten, Asha gets a place in the draw. At ten she receives number 4812. Her page asks the CDN for the number now serving, again and again, and gets 3900, then 4820. Then she shows her ticket at the gate, which checks signature and number and lets her into the shop."
actors: a "Asha" client, c "CDN" cdn, g "Gate" gate, s "Shop" app
a -> g: I am here
g --> a: ticket 4812, signed
loop every ten seconds
a -> c: now serving?
c --> a: 3900
end
c --> a: 4820
a -> g: ticket 4812
g -> g: signature right? 4812 ≤ 4820?
g -> s: come in, for 10 minutes
```

Why is this so cheap? The question "now serving?" has the **same answer for everybody**. So it is a tiny file on a [CDN](@cdn), which may be a second or two old. A hundred thousand people read it, and our servers do not notice. Cloudflare's product works with the same idea in a coarser form: its cookie holds the *minute* in which you came, and whole minutes are let in one after the other.

```py run type hl="hmac.compare_digest || int(number) <= serving"
import hashlib
import hmac

SECRET = b"known only to our gates"


def sign(text: str) -> str:
    return hmac.new(SECRET, text.encode(), hashlib.sha256).hexdigest()[:16]


def ticket(show: str, number: int) -> str:
    return f"{show}.{number}.{sign(f'{show}.{number}')}"


def may_enter(note: str, show: str, serving: int) -> bool:
    name, number, seal = note.split(".")
    honest = hmac.compare_digest(seal, sign(f"{name}.{number}"))
    return honest and name == show and int(number) <= serving


mine = ticket("goa", 4812)
print(mine)
print("at 3900 ", may_enter(mine, "goa", 3900))
print("at 4820 ", may_enter(mine, "goa", 4820))
print("cheating", may_enter(mine.replace("4812", "12"), "goa", 4820))
```

A small program, the **conductor**, moves the number. Every second it looks how many are inside, how many seats are left and how quick the shop answers, and then raises the number by 5, by 8 or by 0. If the payment company is slow, the number stands still. Nobody sees an error. People see a wall that waits.

::: trade Who may go in first?
- In order of arrival | everybody understands it | a race for the first second, won by programs and by people with a quick line | arrivals that are spread out
- A draw among all who came before ten o'clock, then by arrival | no reason to push, no advantage of a millisecond | "I was there first!" needs an explanation | big sales with a fixed start
- A draw for the tickets themselves, over some days | no rush at all, time to check for robots | nobody can plan with friends until the draw | far more people than seats
:::

## Mine for eight minutes | hold | a seat with a name and an end time, checked by the seat itself

Inside the shop, Asha taps two seats. From now on nobody else may have them, but not for ever, because she may close the page. So each seat is a row with a **hold**: for whom, and until when. An end time that is written down needs no cleaner. A hold that has run out *is* free, because every question looks at the time.

```sql run file=seats.sql quiet hl="until < now()"
CREATE TABLE seats (
  id text PRIMARY KEY, sold_to int, held_by int, until timestamptz);
INSERT INTO seats (id)
SELECT 'A' || n FROM generate_series(1, 6) AS n;

CREATE VIEW free AS
SELECT id FROM seats
WHERE sold_to IS NULL AND (until IS NULL OR until < now());
```

"Give me these two" is one conditional update. Fewer than two rows back: somebody was quicker, so let go of the other one and show the map again. "Give me any two" is the harder question. Everybody would get the same answer, *the first two free ones*, and then wait in line for the same rows. Here `SKIP LOCKED` helps: take what nobody is touching.

```sql run sessions with=seats.sql
A> BEGIN;
A> SELECT id FROM free ORDER BY id LIMIT 2 FOR UPDATE SKIP LOCKED;
B> BEGIN;
B> SELECT id FROM free ORDER BY id LIMIT 2 FOR UPDATE SKIP LOCKED;
A> UPDATE seats SET held_by=7, until=now()+'8 min' WHERE id IN ('A1','A2');
A> COMMIT;
B> UPDATE seats SET held_by=9, until=now()+'8 min' WHERE id IN ('A3','A4');
B> COMMIT;
```

Nobody waited, and nobody got the same seat. The manual warns that `SKIP LOCKED` shows an inconsistent picture of the table. True, and here it is what we want: for "any two", a seat that somebody is touching at this moment is not worth waiting for.

The **map** with green and grey seats is another matter. Hundreds look at it all the time. Draw it once a second into a small file, and let everybody read that. It will be a second old, and sometimes a green seat is gone when you tap it. The map is an invitation. The row is the truth.

::: gadbad Paid at 7:59
Asha's hold ends after eight minutes. She presses "pay" after 7 minutes and 59 seconds. Her bank wants a code, and I make sure that the text message is slow. After nine minutes the seats go to Dev. After ten minutes the bank says: paid. Two people, one seat, and money has moved. What was wrong?
---
Two clocks ran independently: ours for the seat, the bank's for the money. First, **"pay" extends the hold**, once, for longer than a payment may take, and the payment is told to give up *before* that. Second, do not take the money, only **authorise** it: the bank sets it aside. When the bank says yes, run the update `SET sold_to = 7 WHERE held_by = 7 AND until > now() AND sold_to IS NULL`. Two rows? Then **capture**, take the money. Fewer? Then release it: no money was moved, so none has to come back. (Cards can do this, and some other ways of paying cannot. For those, a refund is the last resort.) The order is always the same: *money set aside, seat sold, money taken*.
:::

## Let it grow | boxes | each box takes work away from the counter

```arch alt="The sale grows in five steps: everybody at the shop; then pages from a CDN; then a gate with a waiting room; then a map drawn once a second; then payment and mail outside the path of the seat." gx=66
step "Everybody stands at the counter. It works for a village fair, and at ten o'clock it falls over."
p: person "100,000 people" @0,0
s: app "Shop" "5 new ones a second" @2,0
d: db "Seats" "one row each" @3,0
p -> s {till=2}
s -> d
step "What is equal for all comes from the CDN: pictures, prices, the page that waits."
c: cdn "CDN" "pages, now serving" @0,1.6
p <-> c
step "Gate gives out numbers and lets in as many as the shop can bear. The conductor moves the number on the wall."
g: gate "Gate" "numbers, signed" @1,0
k: cron "Conductor" "how many now?" @1,1.6
p -> g
g -> s
s ~> k "how full?" {from=b to=r}
k -> c "now serving"
step "The seat map is drawn once a second and read by everyone from the CDN."
m: worker "Map maker" @3,1.6
d -> m
m -> c "a picture\nof the seats" {from=b to=b}
step "The bank answers when it likes, and the tickets go out by mail later. Neither may hold up the row of a seat."
b: ext "Payment" @2,-1.3
q: queue "Patience" @3,-1.3
w: worker "Mail, PDF" @4,-1.3
s <-> b
d ~> q "sold"
q -> w
```

Step 3 is the design. Without the gate, every other box would have to be a hundred times larger, for ten minutes a year. And test it before the day with the whole crowd, not only the database: a small forgotten thing in front of it, like the page that signs people in, can stop the sale as well.

::: bhola "Also 20,000 standing places!"
"No numbers, everybody stands. That is only one counter: 20,000, 19,999 ... You told me yourself that one [hot](@hot-keys) row is bad!"
---
Count first. 20,000 places in ten minutes, two for each buyer, are 17 changes a second to one row. If a transaction holds the row for 5 ms, it is busy less than a tenth of the time. So `UPDATE area SET free = free - 2 WHERE id = 'field' AND free >= 2` is enough: the waiting room has already cooled the row down. Two warnings. Never keep that transaction open while the bank thinks, or 17 a second becomes one. And holds need rows of their own (`who, how many, until`), so that a place comes back when somebody goes away: here a cleaner must add them to the counter again, in the same transaction in which it deletes the hold.
:::

## What they may ask next | defend | robots, lost numbers, and the last seat

::: ask Robots take 10,000 numbers each. What now?
There is no wall, only many small fences. One number for each account, and accounts that existed before the sale. A limit by [address](@rate-limiting), generous because of offices. The draw helps most: being quick is worth nothing, so only *being many* counts, and many accounts with one card or one address can be found afterwards. Then check again at the moment that costs money: four tickets for each card. Names on tickets take away the profit, and make life harder for honest people too. That is a trade for Bhola to decide.
:::

::: ask Somebody closes the browser and has lost the number?
If the ticket is only in a cookie, yes. So bind it to the account: sign in first, and the same person always gets the same number back. Then a number also cannot be sold to somebody else. The price: the sign-in must now bear 100,000 people, so open it an hour before.
:::

::: ask The database with the seats dies in the middle.
A copy takes over, and it must have every sale that was confirmed, so the sale waits for one copy that writes [at the same time](@replication). For half a minute nobody can buy. The conductor sees it and stops the number. People in the waiting room notice nothing, and those inside see "one moment please". A sale that pauses is a story for one evening. A seat sold twice is a story for years.
:::

::: draw The life of seat A1
Draw the states of one seat, from *free* to *sold*, with every way back. Write on each arrow who causes it: the buyer, the bank, or the clock.
---
```state alt="A seat is free. A buyer taps it, and it is held for eight minutes. The clock or the buyer sets it free again. When the buyer presses pay, it is paying, with more time. If the bank says yes, it is sold. If the bank says no, it is held again. If the time runs out, it is free."
[*] @0,0
f: state "Free" @1,0
h: state "Held" "8 minutes" @2,0
p: state "Paying" "a little longer, once" @3,0
s: final "Sold" @4,0
[*] -> f
f -> h "buyer taps"
h -> f "clock, or buyer" {from=b to=b}
h -> p "buyer pays"
p -> h "bank says no" {from=b to=b}
p -> s "bank says yes"
p -> f "clock" {from=t to=t}
```
Every state between free and sold has an arrow that belongs to the **clock**. If you forget one, that seat stays empty on the evening of the festival.
:::

::: quiz Why does the page ask a CDN for "now serving", and not our server for "how many are before me"?
- [x] The first answer is the same for all, so one small file serves 100,000 people
- [ ] A CDN can count more exactly than a database
- [ ] The number before you is a secret
---
"How many are before me" is a different answer for each person and must be calculated for each question. "Now serving 4,820" is one fact. Your page knows your own number and does the subtraction itself. When many ask at once, look for the form of the question that has one answer.
:::
