---
title: "Seven steps from a wish to a design"
key: The method
lead: "An empty sheet and 45 minutes, or an empty sheet and a week. The same seven steps carry you through both: ask, count, contract, data, boxes, break, defend. Here they are once, on Dabba's order button."
hook: "Bhola's wish is at the bottom, a design is at the top, and there are seven steps between them. Many people try to jump to number five. Gadbad waits on number six, and nobody gets past without a talk."
links: "d-shortener: the same seven steps on a small, complete system; interview-hld: a practice round with a clock; lld-method: the sister of this lesson, for the inside of one box; idempotency: the trick that saves the payment below; every-diagram: which drawing fits which step"
terms: "contract = the calls a system offers, with what goes in and what comes out; happy path = the way through the system when nothing goes wrong; bottleneck = the first part to reach its limit when the load grows; single point of failure = a part of which there is one, and without which nothing works; deep dive = the part of an interview or a review where one hard piece is taken apart"
docs: "Introducing Non-Abstract Large System Design, The Site Reliability Workbook | https://sre.google/workbook/non-abstract-design/; Design Docs at Google, 2020 | https://www.industrialempathy.com/posts/design-docs-at-google/"
---
```scene alt="A staircase of seven steps labelled ask, count, contract, data, boxes, break, defend. Juhi stands before the first step and looks up. Gadbad sits on the sixth step."
const g=night({moon:120}); const W=['ask','count','contract','data','boxes','break','defend']; W.forEach((w,i)=>box(96+i*54,g-20-i*17,54,20+i*17,'',{fill:i==5?'r':i==6?'y':'steel',r:3})); W.forEach((w,i)=>text(123+i*54,g-6,w,{size:13,b:1,c:'dark'})); juhi(48,g,{look:'r',mood:'happy',pose:'up'}); gadbad(393,g,{up:105,look:'l',mood:'grin',pose:'wave'}); dabba(447,g-122,{n:3,k:.9});
```

::: why
A blank sheet is frightening because everything depends on everything. The boxes depend on the numbers, the numbers on the promises, the promises on what somebody wants. There is one order in which each step only needs the steps before it, and this lesson is that order. It also puts the cheap mistakes first: a wrong answer found in step 1 costs a sentence, found in step 5 it costs the drawing, and found in the running system it costs a year.
:::

```flow alt="The seven steps in a row: ask, count, contract, data, boxes, break, defend. An arrow leads from break back to boxes, and one from defend back to ask." gx=30
a: start "1 Ask" @0,0
c: step "2 Count" @1,0
i: step "3 Contract" @2,0
d: step "4 Data" @3,0
b: step "5 Boxes" @4,0 {c=y}
x: sub "6 Break" @4,1 {c=r}
e: ok "7 Defend" @3,1
a -> c
c -> i
i -> d
d -> b
b -> x {fo=-14 to2=-14}
x -> b {fo=14 to2=14 from=t to=b}
x -> e
e -> a "the wish changed" {from=l to=b}
```

## Ask and count | ask, count | promises with numbers, then the load

**Step 1, ask.** You know how from [requirements](@requirements). For the order button, Bhola and you agree on this:

- **Does:** a customer sees a menu, orders, pays. The kitchen sees the order.
- **Promises:** a paid order is never lost. Nobody is charged twice for one lunch. The order is confirmed within 2 seconds for 99 of 100. A menu may be one minute old. 99.9% of orders go through.
- **Not now:** coupons, ordering for tomorrow, the live map.

Say aloud which promise is the hard one. Here it is the first two together, since the money moves in another company.

**Step 2, count.** One city today, and keep ten in mind.

```py run hl="orders * seconds_each || reads // orders"
orders, reads = 10, 500  # a second at the peak, in one city
seconds_each, menu_kb, order_kb = 0.8, 100, 1

print("orders in progress:", orders * seconds_each)
print("menu traffic:      ", reads * menu_kb * 8 / 1e6, "Gbit/s")
print("orders in a year:  ", 40_000 * 365 * order_kb / 1e6, "GB")
print("reads per order:   ", reads // orders)
print("ten cities:        ", orders * 100, "orders/s,", reads * 100, "reads/s")
```

What do the numbers *say*? The orders are few and small. One good database can write ten a second without noticing. The menus are fifty times as many, and they may be a minute old. So this is a system with **a lot of cheap reading and a little precious writing**, and the two will be treated differently. If your sums do not end in such a sentence, you have calculated but not counted.

## Contract and data | contract, data | what is said at the door, what is kept inside

**Step 3, contract.** Write down the two or three calls that carry the system, before you know who will answer them.

```http
GET /kitchens/7/menu

POST /orders
Idempotency-Key: 5f3c-9a1e

{"kitchen": 7, "lines": [{"dish": 31, "count": 2}], "pay": "upi"}

HTTP/1.1 201 Created

{"order": 90417, "status": "paid", "total": 280}
```

Look for what is hidden in a contract. The price is **not** sent by the phone, since a phone can lie. And there is a key that the app makes up once for each press of the button. If the network fails and the app sends the same order again, the key says "this is the one from before". You will study it under [idempotency](@idempotency).

**Step 4, data.** What must be remembered, and by which key is it asked for?

```er alt="Customers place orders; orders have order lines; kitchens offer dishes; an order line refers to a dish and stores the price at that moment."
table customers @0,0
id bigint PK
phone text
table orders @1,0
id bigint PK
customer_id bigint FK
kitchen_id bigint FK
request_key text UNIQUE
status text
total int
table order_lines @2,0
order_id bigint FK
dish_id bigint FK
count int
price int
table kitchens @1,1
id bigint PK
name text
table dishes @2,1
id bigint PK
kitchen_id bigint FK
price int
customers 1--0..* orders "places"
orders 1--1..* order_lines "has"
kitchens 1--0..* orders "cooks"
kitchens 1--0..* dishes "offers"
dishes 1--0..* order_lines
```

Two small columns do great work. `request_key` is **unique**, so the database itself refuses the same order twice. And the price is written into the order line, because tomorrow's price must not change yesterday's bill. Dishes and orders belong together and are asked in many ways, so an ordinary relational database fits. The [choice](@choose-store) deserves more words, later.

## Boxes | boxes | the simplest thing that works, then one box for each pain

**Step 5.** Draw the **happy path** first: one line from the thumb to the disk, and correct. Then grow it, and give a reason for every box.

```arch alt="The order system grows in five steps: one server with one database, then a load balancer with three servers, then a cache for menus, then a standby copy of the database, then a queue that tells the kitchen."
step "One server, one database, and the payment company. Enough for the happy path, and so far for nothing else."
u: client "Customer app" @0,1
o: app "Order service" @2,1 {till=1}
d: db "Ledger" "orders, menus" @3,1
p: ext "Payment\ncompany" @2,0
u -> o {till=1}
o -> d {till=1}
o -> p "charge" {till=1}
step "One server is a single point of failure, and every new version would stop lunch. Three equal ones stand behind Gate."
g: gate "Gate" @1,1
b*3: app "Order service" "keeps nothing" @2,1
u -> g
g -> b
b -> d
b -> p "charge"
step "49 of 50 questions are for menus, and a menu may be a minute old. Sticky answers them, and Ledger is left in peace for the orders."
s: cache "Sticky" "menus, 60 s" @3,0
b -> s "menus" {from=r to=l}
step "A paid order is never lost, not even with a broken disk. Every order is also written to a second Ledger, which can take over."
r: db "Second Ledger" "ready to take over" @4,1
d -> r "copy"
step "The kitchen's tablet may be offline. The customer must not wait for it, so the news stands in line until it is read."
q: queue "Patience" "new orders" @2,2
k: client "Kitchen app" @3,2
b ~> q "tell the kitchen"
q ~> k
```

Say the reason *before* you draw the box. "Menus are read fifty times as often, so I put a cache here" is design. Drawing a cache, and then looking for something to put in it, is decoration.

## Break it | break | pull each cable, then multiply by ten

**Step 6** is where a drawing becomes a design. Go over it twice.

**First pass: failures.** Put your finger on each box and each arrow and ask three questions. What if it is gone? What if it is slow? What if it did the work, but the answer got lost?

::: gadbad Between the money and the pen
The order service asks the payment company for ₹280. The company takes the money. Now, before the answer is written into Ledger, I pull the server's cable. What does the customer have, what does Bhola have, and how do you repair the design?
---
The customer has paid and has no order. The first hard promise is broken, and if the customer now presses the button again, the second one may follow. Changing the order of the two steps does not help by itself, since then you may cook an unpaid lunch.

The way out is to **write down the intention first**:

```seq alt="The service saves the order as paying, then asks the company to charge with the order's key. The answer is lost. Later a helper finds the open order, asks the company with the same key what happened, and marks the order as paid." still
actors: a "Order service" app, d "Ledger" db, p "Payment company" ext, h "Night watch" app
a -> d: save order 90417, "paying"
a -> p: charge 280, key 90417
p -> p: takes the money
p --x a: yes (lost)
... the server is gone; one minute later
h -> d: which orders are "paying" too long?
d --> h: 90417
h -> p: what became of key 90417?
p --> h: paid
h -> d: 90417 is "paid"
```

Now there is always a note that says "something was going on here", and a small helper that looks for old notes. It needs a payment company that accepts a key and never charges twice for the same one. You will build this properly in [the outbox](@outbox) and in [payments](@d-payments).
:::

**Second pass: growth.** Multiply the load by ten, then by a hundred, and ask which part gives up first. That part is the **bottleneck**.

| Load | First to give up | What you would do |
| --- | --- | --- |
| × 10 | the servers | add more, they keep nothing. Sticky takes the menus |
| × 100: 1,000 orders/s | Ledger: a good one may still manage the writes, but if it stops, ten cities stop | split the orders by city, since a lunch never leaves its city |
| × 100: 50,000 reads/s | the wire: 40 Gbit/s | pictures from [copies near the customer](@cdn) |

Do not build the last two today. It is enough to know that there is a way, and that nothing you decide now blocks it. Storing the city with each order is such a small, open door.

## Defend it | defend | promise, choice, price, and when you would change it

**Step 7.** Go back to the promises, one by one, and show where each is kept.

- *No paid order lost:* written before the charge, with a second Ledger, and a watch for open ones.
- *Never charged twice:* one key, unique in our table and at the payment company.
- *Within 2 seconds:* our part is small, the payment company has most of the budget. If it takes longer than 1.5 s, we answer "being paid" and tell the result later.
- *99.9%:* the payment company alone may cost us that, so [we must be able to live without it](@availability) for some minutes.

Then name the prices yourself, before anybody asks. "Menus can be a minute old. Every order waits for the second Ledger. The night watch is one more thing to run." A weakness that you name is a decision. A weakness that others find is a mistake.

::: ask What do you say when you do not know how something works inside?
Say so, and say what you *need* from it. "I need a store that does not lose a confirmed write when one machine dies. I believe that PostgreSQL can be set up so. I would check the exact setting." That is how good engineers talk at work. Inventing a detail is the one thing that costs trust.
:::

::: ask What if the other person changes a number in the middle?
Be glad, it is the best part. Do not start again. Walk through your seven steps and ask at each whether it still holds. "A hundred times more orders: the contract stays, the data stays, step 5 changes in one place." This shows that you know which decision hangs on which number.
:::

::: bhola The whole week at once
"On Sunday, people want to order lunch for Monday to Friday. One payment." Which of the seven steps do you have to open again?
---
**Ask:** can they cancel only Wednesday? What if the kitchen is closed on Thursday? **Count:** hardly changes, except for a new peak on Sunday evening. **Contract:** an order gets a date for each lunch. **Data:** here is the real work. One payment now covers five lunches with five states, so *order* and *delivery* must become two things. **Boxes:** one new helper, which each morning hands the day's lunches to the kitchens. **Break:** what if that helper sleeps in? **Defend:** a new price, money back for single days.

The boxes hardly move, the *data* does. That is a common pattern. It is also why step 4 comes before step 5.
:::

## With a clock, or with a week | time | 10 to understand, 18 to draw, 12 to dig, 5 to close

```time unit=min max=45 alt="45 minutes: ask 0 to 6, count 6 to 10, contract 10 to 14, data 14 to 18, boxes 18 to 28, break and deep dive 28 to 40, defend 40 to 45."
"Ask" 0..6 "6" y
"Count" 6..10 "4" y
"Contract" 10..14 "4" b
"Data" 14..18 "4" o
"Boxes" 18..28 "10" g
"Break, dig deep" 28..40 "12" r
"Defend" 40..45 "5" y
```

These are my suggestion for an interview of 45 minutes, not a law. Two things matter more than the exact minutes: have a complete, simple drawing before minute 30, and keep time for *one* hard piece. A drawing with twenty boxes and no depth says less than five boxes and one of them understood.

At work you have a week, and the steps are the same:

| Day | Steps | What exists in the evening |
| --- | --- | --- |
| Monday | Ask | One page: goals with numbers, non-goals, signed by the Bhola of your company |
| Tuesday | Count, contract | Sums with their assumptions, the main calls |
| Wednesday | Data, boxes | Two rival drawings, not one |
| Thursday | Break | A small trial of the riskiest piece, and a colleague who plays Gadbad |
| Friday | Defend | A design document of a few pages, and one [decision record](@tradeoffs) for each one-way door |

::: trap Starting with the boxes you know
"First a load balancer, then Kafka, then..." It feels like progress, since the sheet fills. But a drawing that comes before the question is an answer to *something else*, usually to the last system you built. If you notice your pencil drawing a queue in minute two, put it down and ask: what is waiting there, and why?
:::

::: draw The method on a cinema
Take the cinema from [the first lesson](@what-design). Ten minutes, a clock on the table. One line each for steps 1 to 3, then draw the data for step 4. The hard promise is: *one seat is never sold twice*. Which rule in your tables keeps it?
---
```er alt="A show sells zero or more tickets. The table tickets has a unique pair of show and seat. An order contains one or more tickets and has a status and a time until which it is held."
table shows @0,0
id bigint PK
film text
starts_at timestamptz
table tickets @1,0
show_id bigint FK
seat text
UNIQUE (show_id, seat)
order_id bigint FK
table orders @2,0
id bigint PK
request_key text UNIQUE
status text
held_until timestamptz
shows 1--0..* tickets "sells"
orders 1--1..* tickets "contains"
```
The rule is `UNIQUE (show_id, seat)`: a second ticket for the same seat of the same show cannot be written, whoever asks and however fast. And `held_until`? A visitor who chooses seats needs some minutes to pay, so the seat is held and comes back if no payment follows. The whole story is told in [selling tickets](@d-tickets).
:::

::: quiz You have drawn three boxes, and somebody asks why there is a cache. What is the strongest answer?
- [ ] "Large systems always have one"
- [ ] "Because memory is faster than a disk"
- [x] "49 of 50 questions are for menus, and a menu may be a minute old"
---
It ties the box to a number from step 2 and to a promise from step 1. "Memory is faster" is true everywhere, so it explains nothing here. If the menus had to be exact to the second, the same box would be a mistake.
:::
