---
title: "Design payments, with a ledger"
key: Payments
lead: "Take money from the customer once, give each their part, and be able to prove every rupee years later. The hard part is not the sum. It is the answer that does not come."
hook: "Ledger writes everything twice: where the money came from, and where it went. If the two sides do not add up to nothing, somebody made a mistake, and the book says so at once."
links: "idempotency: one key for one wish, the tool that is used here at every border; sagas: a payment is a chain of steps in several houses; outbox: how the news of a payment leaves safely; value-objects: money as a type, not as a number; o-splitwise: who owes whom, in code; d-tickets: where the money waits until the seat is sold"
terms: "ledger = the book of all movements of money, only ever added to; double entry = every movement is written in at least two accounts, and the sum is zero; account = a named pot, such as what we owe to kitchen 7; clearing account = a pot that must be empty again after some days; payment intent = the record that we want a payment, written before anybody is asked; webhook = a call from the provider to us, with news; reconciliation = comparing our book with the statement of the other side; payout = sending collected money to those who earned it"
docs: "Books, an immutable double-entry accounting database service, Square 2019 | https://developer.squareup.com/blog/books-an-immutable-double-entry-accounting-database-service/; Ledger, tracking and validating money movement, Stripe 2024 | https://stripe.dev/blog/ledger-stripe-system-for-tracking-and-validating-money-movement; Avoiding double payments, Airbnb 2019 | https://medium.com/airbnb-engineering/avoiding-double-payments-in-a-distributed-payments-system-2981f6b070bb; Idempotent requests, Stripe API | https://docs.stripe.com/api/idempotent_requests"
---
```scene alt="Ledger stands at a desk with an open book. The left page says plus 200, the right page says minus 200, and below the book a yellow sign says equals 0. Bhola looks at it with his hand on his chin."
const g=room({lamp:66}); ledger(66,g,{look:'r',mood:'calm'}); box(140,56,94,86,'+ 200',{fill:'paper',size:24}); box(236,56,94,86,'- 200',{fill:'paper',size:24}); text(187,46,'came to',{size:15,c:'soft'}); text(283,46,'came from',{size:15,c:'soft'}); box(196,154,78,36,'= 0',{fill:'y',size:20}); bhola(410,g,{look:'l',mood:'doubt',pose:'think'});
```

::: why
Money is not in your computer. It lies in banks, and each party keeps its own book: the customer's bank, the payment company, our bank, and we. When a customer pays, four books in four houses should change together. No transaction in the world can hold them all. So they will disagree sometimes, for seconds or for days, and any answer on the way between them can get lost. What we *can* do is keep one book in which nothing disappears, never ask for the same money twice, and look every day whether the other books say the same.
:::

::: talk
bhola: The order has a column `paid = true`. What more do you want?
juhi: You paid the kitchen 160 of those 200. Where do I see that?
bhola: In another column?
ledger calm: And when half is given back? You will run out of columns.
:::

## Ask, then count | ask and count | few writes, but each odd one costs a person's time

Customers pay by card or bank app through a **provider**. A lunch for ₹200: the kitchen gets 160, the rider 25, Dabba keeps 15. Kitchens are paid once a week. Nothing may be charged twice, nothing may be lost, and every number must be explained for years. Ten cities, 4 million orders a day.

```py run
orders, price = 4_000_000, 200
lines = 4 + 3 + 1  # paid, money arrived, share of the payout

print(f"ledger lines  {orders * lines / 1e6:7.0f} million a day")
print(f"to keep       {orders * lines * 150 * 365 / 1e12:7.1f} TB a year")
print(f"money         {orders * price / 1e7:7.0f} crore rupees a day")
print(f"no answer     {orders / 1000:7,.0f} a day, "
      "if one call in 1,000 times out")
print(f"wrong         {orders * price / 10_000:7,.0f} rupees a day, "
      "if 0.01% goes astray")
```

At the peak that is 1,000 payments a second: a few good databases. The fourth line is the one that hurts. Every day, 4,000 times, we do not know whether a customer has paid. Nobody can clear that up by hand. **Not knowing must be a normal state** of this system, with a way out of it.

## Two sides, sum zero | double entry | money never appears, it only moves

A book with one number for each order cannot find its own mistakes. For centuries merchants have used a better one, **double entry**: money never appears, it moves from one account to another. So every movement has at least two lines, and their sum is zero.

```cells alt="Three movements. Paid: provider owes us plus 200, kitchen minus 160, rider minus 25, our fee minus 15. Money arrives: provider minus 200, bank plus 196, provider's cost plus 4. Payout: kitchen plus 160, bank minus 160. Each line adds up to zero." cw=88
movement | Provider {y} | Bank {g} | Kitchen 7 {o} | Rider 3 {o} | Our fee {b} | Costs {r}
customer pays | +200 | _ | -160 | -25 | -15 | _
money arrives | -200 | +196 | _ | _ | _ | +4
weekly payout | _ | -160 | +160 | _ | _ | _
all together | 0 {y} | +36 | 0 {y} | -25 | -15 | +4
> each row adds up to 0, and so does the last one
```

Read it like this: plus is what we have or are owed, minus is what we owe or have earned. (An accountant says *debit* and *credit*.) After the third movement we still have 36 rupees in the bank, 25 belong to the rider, and 11 are ours: 15 earned, 4 spent on the provider. Look at the first column, what the *provider* owes us. It must return to zero for every order after some days. Such a **clearing account** is a smoke detector: whatever stays in it is money that got stuck.

The rules are so important that the database should guard them, not the program:

```sql run file=ledger.sql quiet
CREATE TABLE movements (
  id text PRIMARY KEY, what text NOT NULL, at timestamptz DEFAULT now());
CREATE TABLE lines (
  movement text NOT NULL REFERENCES movements,
  account  text NOT NULL,
  paise    bigint NOT NULL CHECK (paise <> 0));

CREATE FUNCTION must_balance() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT sum(paise) FROM lines WHERE movement = NEW.movement) <> 0 THEN
    RAISE EXCEPTION 'movement % does not add up to 0', NEW.movement;
  END IF;
  RETURN NULL;
END $$;

CREATE CONSTRAINT TRIGGER balance AFTER INSERT ON lines
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION must_balance();
```

```sql run with=ledger.sql fails
BEGIN;
INSERT INTO movements VALUES ('pay-90417', 'order 90417 paid');
INSERT INTO lines VALUES
  ('pay-90417', 'provider',          20000),
  ('pay-90417', 'kitchen 7',        -16000),
  ('pay-90417', 'rider 3',           -2500);
COMMIT;
```

Somebody forgot our fee, and the whole movement is refused at `COMMIT`. Three more habits. Amounts are whole **paise**, never decimal fractions of a computer. The account of our service may only `INSERT`: a mistake is repaired by a second movement in the other direction, never by changing the first, as in Square's *Books* and Stripe's *Ledger*. And the `id` of a movement comes from what happened, `pay-90417`: if the same news arrives twice, the primary key says no.

## The answer that does not come | unknown | write the wish first, ask with a key, and find out later

::: predict Your call to provider A runs into a [timeout](@timeouts-retries). Provider B works well. The customer is waiting. May you send the payment to B?
---
No. A timeout does not say "it failed". It says "I do not know". Perhaps A took the money and only the answer was lost. If you go to B, the customer pays twice, at two companies, and no key can protect you, because the two do not know each other. First find out from A. Only a clear "no" from A opens the way to B.
:::

So the wish is written down **before** anybody is asked, as a **payment intent** with a key. Then the call goes out, *outside* of any database transaction, because a bank may take thirty seconds. Then the result is written. Airbnb described these three phases in 2019, with the rule that the middle one touches no database.

```state alt="A payment begins as wanted. When it is sent, it is in progress. A clear yes makes it paid, a clear no makes it failed. A timeout makes it unknown. From unknown, asking again or a webhook leads to paid or failed."
[*] @0,1
w: state "Wanted" "key is written" @1,1
s: state "Asked" "at the provider" @2,1
u: state "Unknown" "not an error!" @3.6,1 {c=v}
p: final "Paid" "lines in the ledger" @4.8,0
f: bad "Failed" "may try again" @4.8,2
[*] -> w
w -> s "call"
s -> p "yes" {from=t to=l}
s -> u "timeout"
s -> f "no" {from=b to=l}
u -> p "asked, or told: yes" {from=r to=b}
u -> f "asked: no" {from=r to=t}
```

There are three ways out of *unknown*, and a good system uses all of them:

1. **Ask again with the same key.** If the provider knows the key, it does not charge again but repeats its first answer.
2. **Be told.** The provider calls our **webhook**: "payment p_88 succeeded". Check its signature, write the message down, answer 200, and only then work on it. It may arrive twice, late, or before the answer to our own call.
3. **Look it up.** Every few minutes a small program takes all payments that have been unknown for too long and asks for their state by *our* reference.

Whoever is first moves the state, in **one transaction** with the ledger lines: `UPDATE ... SET state = 'paid' WHERE id = 90417 AND state IN ('asked', 'unknown')`, and then the `INSERT`. The others find 0 rows and do nothing.

::: gadbad The key that was forgotten
A payment got no answer on Saturday. Your repair job is in no hurry and tries again on Monday, politely, with the *same* key. The customer is charged a second time. But you did everything right! What did I use?
---
Time. A provider does not keep keys for ever. Stripe's manual says for its API v1 that keys may be removed once they are at least 24 hours old, and that a request with a removed key counts as **new**. So the key is a protection for the next hours, not for the next days. After that, never repeat, only **look up**: "do you have a payment with our reference 90417?" Give every payment that reference from the start. And let your own state machine forbid the call: an intent that is older than, say, 12 hours cannot go back to *asked*.
:::

## Let it grow | boxes | the book in the middle, and somebody who checks it

```arch alt="The design grows in five steps: the order service calls a provider; then a payment service with intents; then a ledger in the same database; then a webhook and an asker for unknown payments; then payouts and a reconciler that compares with files of provider and bank." gx=70
step "The order service calls the provider and writes paid = true. Good until the first timeout."
o: app "Orders" @0,0
x: ext "Provider" "cards, bank apps" @3,0
o -> x {till=1}
step "Payments get a house of their own. It writes the wish first, with a key, and then asks."
p: app "Payments" "wish, ask, result" @1.5,0
o -> p "order 90417"
p -> x "with a key"
step "Each result becomes lines in the book, in the same transaction as the new state."
l: db "Ledger" "wishes and lines" @1.5,1.5
p -> l
step "Answers get lost. So the provider may call us, and we ask for what stayed unknown."
h: gate "Webhook" "write down, then 200" @3,-1.3
x -> h "news"
h -> p {from=l to=t}
a: cron "Asker" "older than 5 min?" @0,1.5
l -> a "unknown"
a -> p {from=t to=b lx=-10}
step "Money is sent to kitchens from the book. And each morning the book is compared with the files of the others."
b: ext "Bank" @4.4,1.5
r: worker "Reconciler" "ours = theirs?" @3,1.5
x ~> r "daily file"
b ~> r "statement"
r <-> l
y: worker "Payouts" "weekly" @3,2.7
l -> y {from=b to=l}
y -> b {from=r to=b}
```

Where do the balances come from? You could add up all lines of an account each time. That is always right, and gets slower each week.

::: trade How much is in kitchen 7's account?
- Add up all lines | nothing can disagree | slow after some years | small books, and the nightly check
- A stored balance, changed in the same transaction | quick, and `CHECK (balance >= 0)` is possible | one row for each account: *our fee* gets 1,000 writes a second and becomes [hot](@hot-keys) | accounts of customers and kitchens
- A balance at midnight, plus the lines since then | quick, and never disagrees for long | a job each night, and no guard at the moment of writing | our own large accounts
:::

## Compare every morning | reconciliation | three lists, and each difference has a name

Your own book can be perfectly balanced and still wrong, because it does not know what never reached it. So each day the provider's file is laid next to your book, line by line, by reference.

```py run hl="ours.keys() | theirs.keys()"
ours = {"90417": 20000, "90418": 31000, "90419": 18000, "90420": 25000}
theirs = {"90417": 20000, "90418": 13000, "90420": 25000, "90421": 9000}

for ref in sorted(ours.keys() | theirs.keys()):
    match ours.get(ref), theirs.get(ref):
        case int(a), int(b) if a == b:
            pass
        case int(a), int(b):
            print(ref, f"amounts differ: {a / 100:.0f} and {b / 100:.0f}")
        case int(a), None:
            print(ref, "only in our book: too early, or never charged?")
        case None, int(b):
            print(ref, f"only in theirs: they took {b / 100:.0f}, "
                  "and we do not know why")
```

Most differences are only **time**: paid at 23:59 here, booked at 00:01 there. They vanish the next morning, so wait a day before you call anybody. What is left is worth a person's time. The last kind is the worst: a customer has paid and got no lunch. Stripe wrote in 2024 that its ledger takes in five billion events a day, and that clearing accounts which are not empty are how it finds what is missing, late or wrong. It is the first column of our table again.

::: bhola "Pay the kitchens every evening!"
"A week is too long for a small kitchen. They must buy rice tomorrow. Send them their money each evening at six!" What changes?
---
Technically little: the payout job runs daily, with a movement `payout-kitchen7-2026-12-31`, whose id makes a second run harmless. But look at the money. The provider sends us today's rupees in two days, so we now lend them: about two days of sales, 128 crore at our size. That is a loan, and a question for the bank. And refunds come later than payouts. If a customer gets 200 back after the kitchen was paid, *kitchen 7* turns positive: it owes us. So keep a part back for some days, or take it from the next payout, and decide what happens when a kitchen closes. The ledger shows all of this without a new table. It does not decide it.
:::

## What they may ask next | defend | card numbers, currencies, and exactly once

::: ask Do card numbers pass through your servers?
Better not. The field on the payment page belongs to the provider, and we receive a **token** that is useful only to us. Whoever stores or passes on card numbers must follow a long security standard (PCI DSS) with all systems that touch them. The best way to protect such data is not to have it.
:::

::: ask Can you promise exactly once?
Not for the call: it may go out twice. But the *effect* can be once. The provider recognises the key, our state moves only forward, and the ledger refuses a movement with a known id. Three times the same idea at three borders. And reconciliation proves each morning that it worked.
:::

::: ask What about a second currency?
Never add rupees and dollars. Each line has a currency, and the sum must be zero **for each currency**. An exchange is one movement with four lines: rupees go from the customer's side into an account *exchange, rupees*, and dollars come out of *exchange, dollars*. The rate is written into the movement, since it will be another one tomorrow. What stays in the two exchange accounts, at today's rate, is your profit or loss.
:::

::: draw The cold thali
Order 90417 (₹200: kitchen 160, rider 25, fee 15) was paid. The thali was cold, and Dabba gives the customer 100 back. The kitchen bears 80 of it and Dabba 20. The rider keeps everything. Write the lines of the refund. What do the accounts show afterwards?
---
```cells alt="Refund: provider owes us minus 100, kitchen plus 80, our fee plus 20, rider nothing. Afterwards: provider plus 100, kitchen minus 80, rider minus 25, fee plus 5. Sum zero." cw=96
movement | Provider {y} | Kitchen 7 {o} | Rider 3 {o} | Our fee {b}
customer pays | +200 | -160 | -25 | -15
refund, half | -100 | +80 | _ | +20
together | +100 | -80 | -25 | +5
> plus 5 in our fee: on this order Dabba has lost five rupees
```
Not one old line was touched. The id of the movement is `refund-90417-1`, so that a second click changes nothing, and a second refund for the same order can still be written as `-2`.
:::

::: quiz The provider's answer to a payment did not come within 30 seconds. What is written in your database?
- [ ] Failed, and the customer may try again with another card
- [ ] Paid, since most payments succeed
- [x] Unknown, and a program asks the provider until it says yes or no
---
Both other answers claim something that nobody knows. "Failed" leads to a second charge, "paid" to a lunch that nobody pays for. Tell the customer the truth, "we are checking your payment", and let the asker, the webhook or tomorrow's file decide.
:::
