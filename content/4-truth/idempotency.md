---
title: "Idempotency: safe to ask twice"
key: Idempotency
lead: "If an answer gets lost, the only way forward is to ask again. Idempotency makes that harmless: the second request has the same effect as none. The usual tool is a key that names the wish, and a table that remembers it."
hook: "The customer never heard \"paid\", so they ask again, with the same ticket. Ledger looks up ticket 71 and reads the old answer aloud. The money moves once."
links: "timeouts-retries: who asks again, and when; transactions: the tool that ties the key to the work; delivery: queues repeat messages, so every reader needs this; outbox: the same trick on the sending side; durable-agents: tools of an AI agent need keys too"
terms: "idempotent = doing it twice leaves the same state as doing it once; idempotency key = a unique name for one wish, sent again with every try; deduplication = recognising a repeated request and not doing the work again; dedupe table = the table of keys already seen, with their answers"
docs: "Making retries safe with idempotent APIs, Amazon Builders' Library | https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/; Idempotent requests, Stripe API reference | https://docs.stripe.com/api/idempotent_requests; The Idempotency-Key HTTP Header Field, IETF draft | https://datatracker.ietf.org/doc/html/draft-ietf-httpapi-idempotency-key-header; Idempotent, MDN glossary | https://developer.mozilla.org/en-US/docs/Glossary/Idempotent"
---
```scene alt="At night a customer holds up a ticket with the number 71 and asks a second time to pay. Ledger, the round database, holds an open list where 71 is ticked, and gives the same receipt again."
const g=night({moon:240}); person(84,g,{i:1,look:'r',pose:'give',mood:'worried',hold:'71',say:'Pay for 71!\n(second try)'}); ledger(344,g,{look:'l',mood:'happy',say:'71? Already paid.\nSame receipt.'}); paper(196,120,72,84,'70  ok\n71  ok\n72',{size:14}); 
```

::: why
[After a timeout](@partial-failure) the caller does not know whether the work was done. If it stays silent, the work may never happen. If it asks again, the work may happen twice. There is no third way, because no message can prove that the last message arrived: that proof would be a message too, and could be lost. So we stop trying to send **exactly once**. We send **at least once**, and make the second time harmless. "At least once" plus "harmless when repeated" gives the *effect* of exactly once, and the effect is what the customer pays for.
:::

::: talk
bhola angry: A customer paid three times for one thali!
juhi worried: The bank answered too late, so we asked again. Twice.
bhola: Then never ask again!
gadbad grin: And the lunch that was never paid at all?
juhi think: We need to ask again, and be recognised.
:::

## The same effect | idempotent | twice leaves the same world as once

Some operations are harmless by nature. They say how the world **should be**. Others say how it should **change**.

```py run
price, stock = 120, 10


def set_price(new: int) -> None:
    global price
    price = new


def take_one() -> None:
    global stock
    stock -= 1


for _ in range(3):  # the same request arrives three times
    set_price(140)
    take_one()
print("price", price, "| stock", stock)
```

| Request | Twice? | Why |
| --- | --- | --- |
| Read order B7 | harmless | nothing changes |
| Set the address of B7 to "Gate 4" | harmless | the end state is in the request |
| Delete order B7 | harmless | the second time there is nothing to delete |
| Take ₹250 from the account | **harmful** | each request changes the state again |
| Send an SMS | **harmful** | the world outside cannot be undone |

HTTP has the same division built in: GET, PUT and DELETE are meant to be idempotent, and POST promises nothing. The word is about the **effect**, not about the answer. The second DELETE may well say "404 not found", and the state is still right.

So the first question is always: can I turn a change into an end state? "Add one lunch" becomes "the basket now holds 3". Often you can. But "the basket now holds 3" has a danger of its own: if it arrives late, it overwrites a newer basket. Then you need a version number, or the next idea.

::: predict A rider's phone sends "I am at 19.07, 72.87" every five seconds. Some messages arrive twice, some in the wrong order. Is the update "set the position" idempotent, and is that enough?
---
It is idempotent: the same message twice gives the same position. It is not enough. An **old** message that comes late would move the rider back. Send the time or a counter along, and store the position only if it is newer than the stored one. Being harmless twice and being harmless out of order are two different properties.
:::

## Give the wish a name | key | one key for one wish, the same on every try

For everything else, the caller invents a random name for the wish and sends it with each try. The receiver recognises it.

```seq alt="The app sends pay with key k-71. The payment service pays, but the answer is lost. The app sends the same request with the same key. The service finds the key and returns the saved answer without paying again."
actors: a "Customer app" client, p "Payment service" app, d "Ledger" db
a -> a: makes up key k-71
a -> p: pay ₹250, key k-71
p -> d: k-71 is new: save payment, key and answer
d --> p: saved
p -x a: paid, receipt 9
... two seconds of silence
a -> p: pay ₹250, key k-71
p -> d: k-71?
d --> p: seen, answer: receipt 9
p --> a: paid, receipt 9
```

```http
POST /payments HTTP/1.1
Idempotency-Key: 8e03978e-40d5-43e8-bc93-6894a57f9324
Content-Type: application/json

{"order": "B7", "amount": 250, "currency": "INR"}
```

The header has this name at Stripe and in a draft of the IETF, which had not yet become a standard when this was written, at the end of 2026.

**Who makes the key, and when?** The one who knows what a wish is: the app, at the moment when the payment page opens. Not when the button is pressed, because an impatient thumb presses twice, and that is still one wish. Store it on the phone before sending, so that a restarted app uses the same one.

::: trap Building the key from the content
"Same customer, same dish, same minute: must be a repeat." Until a customer orders one thali, and then one more for a colleague. Two equal requests can be two wishes. Only the caller knows, so let the caller say. Amazon's engineers give the same reason for asking callers for an identifier.
:::

## Remember it together with the work | dedupe table | key and work in one transaction, or not at all

The receiver keeps a table of keys. The primary key does the hard part: two rows with the same key cannot exist.

```sql run file=schema.sql
create table requests (
    key text primary key,
    body text not null,
    answer text
);
create table payments (
    id int generated always as identity primary key,
    order_id text not null,
    amount int not null
);
```

What if the same request arrives twice at the same moment, on two servers? Watch person B, who comes a blink later.

```sql run sessions with=schema.sql
A> begin;
A> insert into requests values ('k-71', 'B7 250') on conflict do nothing;
B> begin;
B> insert into requests values ('k-71', 'B7 250') on conflict do nothing;
A> insert into payments (order_id, amount) values ('B7', 250);
A> update requests set answer = 'paid, receipt 1' where key = 'k-71';
A> commit;
B> select answer from requests where key = 'k-71';
B> commit;
B> select count(*) as payments from payments;
```

A inserted the key first. B had to **wait** until A was finished, then inserted nothing, and read A's answer. If A had failed and rolled back, B's insert would have gone through, and B would have done the work. No lock of your own is needed: the database orders the two.

The point that decides everything: key, payment and answer are written in **one transaction**. If you save the key first and crash, the work never happens, and every retry is told "already done". If you do the work first and crash, the retry does it again.

## What the second caller hears | same answer | finished, busy, different or forgotten

```state gx=130 gy=70 alt="The life of a key. From not seen, a first request makes it working. From working it goes to done when the work commits, or back to not seen when it fails. From done, an expiry makes it forgotten."
[*] @0,0
n: state "Not seen" @1,0
w: state "Working" @2,0
d: state "Done" "answer saved" @2,1
f: final "Forgotten" @1,1
[*] -> n
n -> w "first request"
w -> n "rolled back"
w -> d "committed"
d -> d "same key: saved answer" {from=b}
d -> f "after some days"
```

| The key is | and the body | Answer |
| --- | --- | --- |
| done | the same | the saved answer, as if it were the first time |
| still working | the same | wait, or "409 Conflict: in progress" |
| known | **different** | "422": a bug in the caller, never do it |
| forgotten | any | treated as a new wish |

409 and 422 are what the IETF draft recommends. Store the body, or a hash of it, to notice the third case.

**How long do you keep keys?** Longer than the latest possible repeat. Stripe keeps those of its first API version for at least 24 hours. A phone that was in a tunnel may come back after minutes, a queue that was stopped over the weekend after days. For Dabba at 4,000,000 orders a day, with about 200 bytes for each key and answer (an assumption), a week costs 4,000,000 × 7 × 200 bytes = 5.6 GB. That is cheap insurance.

## When the work is outside | pass it on | the bank needs the key too

A transaction covers your own database. It does not cover the bank. So the wish has to keep its name all the way down.

::: gadbad Between the bank and the book
The payment service sends "take ₹250" to the bank. The bank does it and says yes. In this millisecond I pull the plug of the payment service, before it writes anything. The customer's app tries again. Does the customer pay twice?
---
If the service had written nothing, yes. So it does three steps, with a crash in mind at every line:

```seq alt="The service first commits the key with state started, then calls the bank with the same key, then commits the answer. After a crash the retry finds started and asks the bank again with the same key, and the bank recognises it." still
actors: a "App" client, p "Payment service" app, d "Ledger" db, b "Bank" ext
a -> p: pay, key k-71
p -> d: k-71 started (commit)
p -> b: take ₹250, key k-71
b --> p: done, bank number 552
note p: the plug is pulled
a -> p: pay, key k-71
p -> d: k-71?
d --> p: started, no answer yet
p -> b: take ₹250, key k-71
b --> p: done already, bank number 552
p -> d: k-71 done (commit)
p --> a: paid
```
"Started" means: *I may have called the bank, I do not know*. The retry calls again **with the same key**, and the bank does the recognising. If a bank offers no keys, ask it "is there a payment with our reference k-71?" before you call again. If it offers neither, no software can close the gap, and a person has to compare lists in the evening. Real payment companies do this comparison anyway, and call it **reconciliation**.
:::

::: trade How do you make a write safe to repeat?
- Turn it into an end state | no table, no key | a late copy can overwrite something newer | settings, addresses, positions
- A unique rule in the data, such as one payment for each order | one line, and the database enforces it | allows only one, even when two are wanted | the business says "at most one"
- Key and dedupe table | works for any change, and returns the old answer | one more write each time, and cleaning up | money, orders, everything called by others
:::

::: bhola Refunds
"When a lunch is cold, I give money back. Sometimes twice for the same order: first the soup, then the rice. But my staff double-click!" Which of the three ways fits?
---
"One refund for each order" as a unique rule would forbid the rice. So use a key for each **refund form that was opened**: the double click sends the same key, the second form has a new one. And add a second guard that has nothing to do with repeats: the sum of refunds may never be larger than the payment. Keys protect against repetition, not against mistakes.
:::

::: draw Order a lunch
One tap on "Order" has to save the order, take the money and tell the kitchen. Draw the boxes, and write on each arrow whether it may be repeated and what protects it.
---
```arch alt="The app calls the order service with a key. The order service writes to its database, where the key is unique, calls the payment service with a key made from the order number, and puts a message with the order number into the queue to the kitchen."
a: client "App" @0,0
o: app "Order service" @1,0
d: db "Orders" "key is unique" @1,1
p: app "Payment service" "remembers keys" @2,0
q: queue "Patience" @2,1
k: app "Kitchen" "one row per order" @3,1
a -> o "key k-71"
o -> d "one\ntransaction"
o -> p "key pay-B7"
o ~> q "order B7" {from=r to=l}
q ~> k "maybe twice"
```
Inside your own system the key for the next step can be **built from the order number**, because "the payment for order B7" is one wish. The kitchen screen has one row for each order, so a second message about B7 changes nothing.
:::

::: quiz Your service saves the idempotency key in one transaction and the payment in a second one. It crashes between the two. What happens on the retry?
- [ ] The customer pays twice
- [x] The customer is told "already done", but nothing was paid
- [ ] Nothing bad: the retry finishes the work
---
The key is there, so the retry is taken for a repetition of finished work. Swap the two transactions and you get the first answer instead. Only one transaction for both, or an honest "started" state, closes the gap.
:::
