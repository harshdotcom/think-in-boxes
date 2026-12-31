---
title: "Stateless: hands that remember nobody"
key: Stateless
lead: "If a server keeps nothing between two requests, any server can take any request. Then you can add one, lose one or replace all of them at lunch time. The memory does not vanish: it moves to a place made for remembering."
hook: "Every pair of hands is as good as the next. The customer brings a ticket, and what belongs to it lies on a shelf that all of them can reach."
links: "load-balancing: free choice of a server is only possible if all are equal; auth: the most common thing that servers are tempted to remember; autoscaling: machines that come and go every hour; deploys: replacing servers without anyone noticing; choose-store: where the memory goes instead; singleton: the same temptation inside one program"
terms: "state = everything that must still be known at the next request; stateless = keeps nothing between requests that would be missed; session = what belongs to one visit of one customer; session store = a fast shared store for sessions; sticky session = the balancer always leads a customer to the same server; blast radius = how much is lost when one part dies"
docs: "Processes, The Twelve-Factor App | https://12factor.net/processes; Session management cheat sheet, OWASP | https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html; Sticky sessions, AWS Application Load Balancer | https://docs.aws.amazon.com/en_us/elasticloadbalancing/latest/application/edit-target-group-attributes.html"
---
```scene alt="A customer holds up a ticket with the number 7f3a. Three identical green Hands stand in a row, all smiling. Behind them, within reach of all, a shelf with a basket that carries the same number 7f3a."
const g=night({moon:60}); person(60,g,{i:1,look:'r',pose:'give',hold:'7f3a'}); box(196,42,240,62,'',{fill:'steel'}); box(208,52,64,42,'2c9e',{fill:'paper',size:15}); box(284,52,64,42,'7f3a',{fill:'y',size:15}); box(360,52,64,42,'b041',{fill:'paper',size:15}); hands(216,g,{n:1,look:'l',mood:'happy'}); hands(316,g,{n:2,look:'l',mood:'happy',pose:'up'}); hands(416,g,{n:3,look:'l',mood:'happy'});
```

::: why
A machine in a data centre has a short life. It is replaced by the next deploy, switched off at night to save money, or dies. If something exists **only in its memory**, it dies with it.

There is a second reason, and it has to do with freedom. As soon as server 3 knows something that server 5 does not, this customer *must* go to server 3. The balancer has lost its choice. Every bit of private memory ties a customer to a machine, and a system full of such ties can neither grow nor shrink nor heal quickly.
:::

## The server that remembered | the pain | private memory ties a customer to a machine

```strip alt="Three panels. A customer gives server 1 an order for the basket and it keeps it in its head. Gadbad pulls out server 1's cable. Server 2 looks puzzled and asks: which basket?"
cap: Server 1 keeps the basket in its own memory. It is quick, and it works on the laptop.
const g=night({y:200,moon:0}); person(66,g,{i:1,look:'r',pose:'give',say:'Two thalis!'}); hands(206,g,{n:1,look:'l',mood:'proud',think:'2 thalis'});
---
cap: Lunch time. Gadbad pulls the plug. Or a deploy does, which is the same.
const g=night({y:200,moon:0}); hands(90,g,{n:1,look:'l',mood:'dizzy'}); gadbad(210,g,{cut:1,mood:'grin',look:'l'});
---
cap: Gate leads the customer to server 2, which has never seen them.
const g=night({y:200,moon:0}); person(66,g,{i:1,look:'r',pose:'shrug',mood:'sad',say:'And pay!'}); hands(206,g,{n:2,look:'l',mood:'doubt',say:'Pay what?'});
```

And even without Gadbad it goes wrong, as soon as there are two servers and a balancer that sends the customer now here, now there:

```py run hl="self.baskets: Baskets = shelf"
from collections import defaultdict

type Baskets = defaultdict[str, list[str]]


class Server:
    def __init__(self, shelf: Baskets | None = None) -> None:
        if shelf is None:
            shelf = defaultdict(list)
        self.baskets: Baskets = shelf

    def add(self, ticket: str, dish: str) -> list[str]:
        self.baskets[ticket].append(dish)
        return self.baskets[ticket]


def lunch(servers: list[Server]) -> None:
    for i, dish in enumerate(["thali", "lassi", "gulab jamun"]):
        server = i % len(servers)
        print(f"  server {server + 1}:", servers[server].add("7f3a", dish))


print("each with a memory of its own")
lunch([Server(), Server()])
print("one shelf for all")
shelf: Baskets = defaultdict(list)
lunch([Server(shelf), Server(shelf)])
```

The program did not change. Only the place of the basket did. In real life the shelf is a store on the network, and each look costs perhaps half a millisecond (an assumption for two machines in one building). That is the price of being free.

## Four places for a memory | where it goes | with the customer, on a shelf, in the book, or nowhere

"Stateless" does not mean that nothing is remembered. It means that the **server** is the wrong place. The Twelve-Factor App, a well-known set of rules for services, says it like this in short: what must last belongs into a backing service, and memory and disk are good for one request only.

```arch alt="Stateless servers in the middle. State can be with the client in a cookie, in a fast shared session store, in the database, or in blob storage. A small local cache in the server is allowed because it can be rebuilt."
c: client "Customer" "ticket, small facts" @0,1
g: gate "Gate" "free choice" @1,1
a*4: app "Servers" "only copies" @2,1
s: cache "Session store" "basket, login" @3,0
d: db "Ledger" "orders, money" @3,1
b: blob "Files" "photos, bills" @3,2
c -> g
g -> a
a <-> s
a <-> d
a <-> b
```

::: trade Where do you keep what belongs to a visit?
- With the customer, in a cookie or token | no store, no look, works with any number of servers | sent with every request, so keep it below 4 KB; you cannot take it back; the customer can read it, and change it if you do not [sign it](@auth) | language, who is logged in, small facts
- In a fast shared store such as Redis | quick, can be deleted at once, any size | one more system that must live, a look for each request | baskets, logins that you want to end from your side
- In the database | safe, can be asked questions, appears on every device | slower, and load on the most precious box | everything that Bhola would miss tomorrow
- In the server | nothing is faster | gone at any moment, different in each server | **copies** only, which can be fetched again
:::

The question that decides is always the same: *what happens if it is gone in a second?* If the answer is "we fetch it again", it may stay in the server. If it is "the customer is angry", it needs a shelf. If it is "somebody loses money", it needs the book.

## A ticket with a number | sessions | a random name in a cookie, the rest on the shelf

The classic way: at the first visit the server draws a long random number, puts it on the shelf with an empty basket, and gives the number to the browser as a **cookie**. The browser sends it back with every request.

```http
HTTP/1.1 200 OK
Set-Cookie: sid=7f3ac1...; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=1800

POST /basket/items HTTP/1.1
Cookie: sid=7f3ac1...
```

Whoever knows the number **is** the customer. So it must be impossible to guess. OWASP, the reference for web security, asks for at least 64 random bits. Do the sum: with a million open sessions and an attacker who tries 10,000 numbers a second (both assumptions), the first hit takes on average 2<sup>64</sup> / (1,000,000 × 10,000) seconds, about 58 years. With 32 bits it would take less than half a second. Use 128, they cost nothing.

The words in the cookie line are each an answer to an attack: `Secure` sends it only over HTTPS, `HttpOnly` hides it from scripts in the page, `SameSite=Lax` keeps it away from most requests that other sites start. And at login the number must be **changed**, so that a number somebody planted before is worthless.

How large is the shelf? A million sessions of 1 KB are one gigabyte. It fits into the memory of a small machine.

## Tying customers to servers | sticky sessions | a plaster that helps today and hurts on the worst day

There is a way to keep the memory in the server: the balancer sets a cookie and from then on always leads this customer to the same server. These are **sticky sessions**. They are one switch, and they work, on quiet days.

::: predict The rush
Four servers with sticky sessions are at 95%. You add four more. How busy are the old ones five minutes later?
---
Still about 95%. The customers who are already here **stay where they are**. Only new ones go to the empty servers. In the drawing you have doubled your strength, and those who suffer notice nothing of it. AWS warns of this in its manual: after growing, the load stays uneven.

With stateless servers every single request may go anywhere, so the next second is already shared by eight.
:::

::: trade Sticky or free?
- Sticky | no change in the program, warm local caches | uneven load, a dead server takes its customers' data along, every deploy too | an old program that you cannot change now, or as a *hint* for warm caches that may miss
- Free | each server is replaceable at any moment | a shared store that must be fast and alive | everything new
:::

Some ties cannot be avoided: an [open WebSocket](@realtime) lives on one machine. Then keep the tie, but nothing else, on that machine, so that a phone that calls back can land anywhere.

::: gadbad Now the shelf falls over
You did everything right. All sessions are in one Redis. Gadbad pulls *its* cable. How many customers are affected, and what do you do?
---
**All of them.** Before, a dead server hurt a quarter of the customers. Now one dead store hurts everyone. You have traded many small losses for one large one. That is still a good trade, because one box is easier to protect than a hundred, but you must really protect it:

- a second copy that takes over ([replication](@replication)),
- the store split into several, so that one loss hurts a part,
- a plan for the gap: who is not logged in may still see menus. Only basket and payment say "one moment, please". Let the customer's app keep its own copy of the basket, and send it again.

And measure what a missing answer costs: if every request waits 5 seconds for the dead store, the menus are dead too. A [short time limit](@timeouts-retries) belongs in front of every shelf.
:::

## The state nobody sees | hidden state | could you kill any server right now?

People move the sessions out and believe that they are done. Then the second server starts, and strange things happen. Look for these:

| What | Why it hurts | Where it belongs |
| --- | --- | --- |
| an uploaded photo in `/tmp` | the next request looks on another machine | [blob storage](@blob-storage) |
| a counter "5 tries a minute" in memory | with 10 servers it is 50 tries | a shared store, see [rate limiting](@rate-limiting) |
| a lock in the program | holds only on this machine | a lock in the database, or a [design without one](@locks) |
| a timer "send the daily bill at 6" | 10 servers send 10 bills | one scheduler with a [leader](@consensus) |
| work that goes on after the answer | dies at the next deploy | a [queue](@queues) |
| a cache of the menu | nothing, it is only a copy | it may stay |

```flow alt="A decision: must it be known at the next request? No: keep it in the request. Yes: can it be fetched again? Yes: a local copy is fine. No: does it matter tomorrow? No: shared session store. Yes: database."
a: start "Something\nto remember" @0,0
b: ask "Needed at the\nnext request?" @1,0
c: ask "Can it be\nfetched again?" @2,0
d: ask "Missed\ntomorrow?" @3,0
e: ok "In the request" @1,1.4
f: ok "Copy in\nthe server" @2,1.4
h: ok "Database" @3,1.4
i: step "Session store" @4,0
a -> b
b -> c "yes"
c -> d "no"
b -> e "no"
c -> f "yes"
d -> h "yes"
d -> i "no"
```

The test is short and honest: **switch off any server at noon, without telling anyone. Does a customer notice?** If you do not dare to try, you have found your next task.

::: bhola The basket on two screens
"A customer fills the basket on the phone in the train, and wants to pay on the laptop at the office. And when they come back tomorrow it should still be there!" What do you change?
---
The basket was tied to a ticket, and each device has its own ticket. Tie it to the **customer** as soon as they are logged in: key `basket:customer:42`. Before the login it hangs on the ticket. At login you put both together, and you must decide what happens when both have two lassis (add, or take the larger number? Ask Bhola).

And "tomorrow" is a new promise. A store that forgets after 30 minutes or when its memory is full does not keep it. So the basket moves into the database, perhaps with a copy on the fast shelf.
:::

::: draw Find the memory
Draw Dabba with a balancer, four servers and everything you know behind them. Now take a red pen and mark every place where something is remembered. Under each: what is lost if this box disappears, and for how many customers?
---
```arch alt="Every box with its memory and what is lost: the phone loses one basket, a server loses nothing, the session store loses baskets of all, the database must never be lost."
c: client "Phone" "lost: one customer's\nbasket" @0,0.5
g: gate "Gate" "lost: nothing" @1,0.5
a*4: app "Servers" "lost: nothing,\n0.3 s of work" @2,0.5
s: cache "Session store" "lost: all baskets,\nall logins" @3,0 {hot}
d: db "Ledger" "lost: the company" @3,1.2 {hot}
c -> g
g -> a
a -> s
a -> d
```
The middle of the picture is empty of memory, and that is the goal. All worry has moved to the two red boxes on the right. There it can be fought, and the next part of the course is about nothing else.
:::

::: quiz Which of these may a stateless server keep in its memory?
- [ ] The number of wrong passwords of a customer in the last minute
- [ ] The basket, if the load balancer is sticky
- [x] The list of cities, fetched from the database and kept for ten minutes
---
The list is a copy. If the server dies, the next one fetches it. The counter would be different in each server, and the basket would die with the machine, sticky or not.
:::
