---
title: "Gateways: reverse proxy, API gateway, BFF"
key: Gateway
lead: "When there are twenty services inside, customers should not have to know them. A gateway is one door that checks, counts, translates and sends each request to the right room."
hook: "The guest says one sentence at the desk. Gate knows which rooms to ask, and brings back one tray. The guest never learns how many rooms there are."
links: "load-balancing: shares out among equals, a gateway chooses among different rooms; services: why there are many rooms at all; auth: the check that is made once at the door; circuit-breakers: how the door stays open when a room burns; facade: the same idea inside one program"
terms: "proxy = a server in the middle that passes requests on; reverse proxy = a proxy that stands in front of servers and answers in their name; API gateway = a reverse proxy that also does the common work of all services; offloading = moving such common work to the door; aggregation = one request from outside, several inside, one answer; BFF = backend for frontend, a small gateway that belongs to one kind of screen"
docs: "Pattern: Backends For Frontends, Sam Newman | https://samnewman.io/patterns/architectural/bff/; Service architecture at SoundCloud, part 1, 2021 | https://developers.soundcloud.com/blog/service-architecture-1; Use API gateways in microservices, Azure Architecture Center | https://learn.microsoft.com/azure/architecture/microservices/gateway"
---
```scene alt="A customer speaks one sentence to Gate. Behind Gate are three doors with the words menu, orders and riders. Gate points at them."
const g=night({moon:230}); person(56,g,{i:3,look:'r',pose:'point',say:'Where is my lunch?',sx:30}); gate(180,g,{look:'l',mood:'happy',pose:'point'}); door(290,g,{label:'menu'}); door(362,g,{label:'orders',open:1}); door(434,g,{label:'riders'});
```

::: why
Systems are cut into pieces so that people can work on them without waiting for each other. That cut is made for **the company**. The customer's phone does not care about it, and pays for it: every piece it must know is one more address, one more [round trip](@connections), one more thing that can fail in the train.

There is also work that every piece needs and that no piece should invent for itself: who is this, may they, how often, write it down. Work that is the same for all belongs in one place, and the only place that sees every request is **the door**.
:::

::: talk
juhi: The home screen needs menu, order, rider and offers.
bhola: Four services. So the phone asks four times?
juhi: On a bad line in a train?
bhola: Then somebody inside should do the walking.
:::

## Somebody in the middle | proxy | forward speaks for clients, reverse for servers

A **proxy** takes a request, passes it on, and hands back the answer. The word is used for two opposite things, so look at whom it serves.

```arch alt="Above: people in an office reach the internet through a forward proxy that speaks for them. Below: customers on the internet reach a reverse proxy that speaks for the servers behind it."
group "An office" : c f
c*3: person "Employees" @0,0
f: shield "Forward proxy" "speaks for them" @1,0
w: web "The internet" @2,0.5
group "Dabba" : r s
r: gate "Reverse proxy" "speaks for us" @3,1
s*3: app "Servers" @4,1
c -> f
f -> w
w -> r
r -> s
```

A **forward proxy** stands with the clients: a company filters where its people may go. A **reverse proxy** stands with the servers. The customer believes that it *is* the server. From this place it can do quiet and useful things: end the TLS connection, hold thousands of slow phones while each server talks only to the fast proxy, compress, give out images, spread requests.

You already know one reverse proxy: the L7 [load balancer](@load-balancing). The names describe **jobs**, not products. NGINX or Envoy can be balancer, reverse proxy and gateway in one process. In a design, name the job.

## The common work at the door | offloading | who are you, how often, where to

An **API gateway** is a reverse proxy that also does what every service would otherwise do for itself.

```flow alt="A request passes the gateway: TLS ends and it gets a number, then three questions. An unknown customer gets 401, too many requests get 429. Otherwise the path decides, and orders go to the order service."
a: start "Request" @0,0
t: step "End TLS" "give it a number" @1,0
b: ask "Who is it?" @2,0
c: ask "Too often?" @3,0
d: ask "Which room?" @4,0
e: ok "Order service" @4,1.3
x: err "401" "log in first" @2,1.3
y: err "429" "slow down" @3,1.3
a -> t
t -> b
b -> c "known"
c -> d "no"
b -> x "unknown"
c -> y "yes"
d -> e "/orders"
```

| Good at the door | Better inside |
| --- | --- |
| TLS, compression | anything that needs the content of an order |
| *who* is it ([authentication](@auth)) | *may they see this very order*: only the order service knows whose it is |
| [rate limits](@rate-limiting) for each customer | limits that depend on business rules |
| routing by path, version, percentage | prices, discounts, "if the city is Pune" |
| a request number for the logs, common metrics | long work, waiting for people |

::: trap A name tag that anyone can write
The gateway checks the token and tells the services inside: `X-User-Id: 42`. The services believe it. Now a customer sends `X-User-Id: 1` along with their own request. If the gateway forgets to **delete that header first**, the customer is somebody else. Two rules: throw away every inside header that arrives from outside, and make sure that nobody can reach a service without passing the door. For more safety the gateway passes on a signed token, and the service checks the signature itself.
:::

## Ask once, walk inside | aggregation | one long trip outside, many short ones inside

The home screen needs the order first, and then the rider of that order. The phone is 100 ms away, services inside answer in 20 ms, and the way inside is 1 ms (assumptions).

```time unit=ms max=260 alt="When the phone asks itself, it needs two rounds of 121 milliseconds, 242 in all. When the gateway asks, the request travels 50 milliseconds there, 42 are spent inside, and 50 on the way back, together 142."
"Phone asks each" 0..121 "menu, offers, order" b
121..242 "rider" b
"Phone asks once" 0..50 "there" y
50..92 "inside" g
92..142 "back" y
at 142 "one tray, ready"
```

Without the gateway: two rounds, because the rider depends on the order: 2 × (100 + 21) = 242 ms. With it: 100 + 21 + 21 = 142 ms. The work is the same. Only the **dependent steps** moved to a place where a step is short.

But now somebody must wait for several answers, and one of them may never come. The answer is a time limit for each, and a plan for "missing":

```py run vary hl="return_exceptions=True || asyncio.timeout(0.1)"
import asyncio
import time


async def ask(name: str, seconds: float) -> str:
    async with asyncio.timeout(0.1):
        await asyncio.sleep(seconds)
        return f"{name} ok"


async def home_screen() -> dict[str, str]:
    order = await ask("order", 0.02)
    parts = {"rider": 0.03, "menu": 0.02, "offers": 5.0}
    answers = await asyncio.gather(
        *(ask(name, s) for name, s in parts.items()),
        return_exceptions=True,
    )
    screen = {"order": order}
    for name, answer in zip(parts, answers, strict=True):
        screen[name] = answer if isinstance(answer, str) else "(left out)"
    return screen


start = time.perf_counter()
print(asyncio.run(home_screen()))
print(f"after {(time.perf_counter() - start) * 1000:.0f} ms")
```

The offers needed 5 seconds, and the customer waited about 120 ms: a screen without offers is better than no screen. The **order** is different. Without it the screen makes no sense, so its failure is a failure of the whole. Which parts may be missing is a question for Bhola, not for the code.

## One door for each kind of screen | BFF | the team of the screen owns its door

The app wants little data and big pictures. The kitchen tablet wants everything about today's orders. A partner's system wants a contract that does not change for years. If one gateway serves all three, every wish of one team changes the door of the others.

```arch alt="Three steps: first one gateway for all clients, then the gateway full of special cases, then one small backend for each kind of screen in front of the same services."
step "One gateway for everybody. Fine as long as everybody wants the same."
a: client "Customer app" @0,0
k: client "Kitchen tablet" @0,1
p: ext "Partner system" @0,2
o*2: app "Orders" @3,0 {till=2}
m*2: app "Menus" @3,1 {till=2}
r*2: app "Riders" @3,2 {till=2}
g: gate "API gateway" @1.6,1 {till=2}
a -> g {till=2}
k -> g {till=2}
p -> g {till=2}
g -> o {till=2}
g -> m {till=2}
g -> r {till=2}
step "Then the wishes come. The gateway fills up with 'if tablet' and 'if partner', and three teams wait for the fourth one that owns it."
n: note "if tablet ...\nif partner ...\nif old app ..." @1.6,2.1 {till=2}
step "One small backend for each kind of screen. The team that builds the screen owns it and changes it on the same day."
x: gate "App BFF" "small, fast" @1.6,0
y: gate "Kitchen BFF" "all details" @1.6,1
z: gate "Partner API" "never changes" @1.6,2
a -> x
k -> y
p -> z
v*3: app "Services" "the same ones" @3.1,1
x -> v
y -> v
z -> v
```

This is a **backend for frontend**, or **BFF**. SoundCloud began with it in 2013 and wrote in 2021 that it runs dozens of them. It is honest about the price: the same logic is copied into several BFFs and drifts apart, and a BFF that fetches too much sets off a storm of requests inside. Sam Newman, who made the pattern widely known, gives a short rule for how many: *one experience, one BFF*.

::: trade How do customers reach the services?
- Directly | no extra box, no extra hop | each client knows every service, and each service does TLS, login and limits | two or three services, one client
- One API gateway | common work in one place, freedom behind the door | everybody's changes pass through one team, one more hop | many services, clients with similar needs
- A BFF for each kind of screen | each screen gets exactly what it needs, on its own day | several doors to run and secure, repeated code | clients that differ much, a team for each
:::

A gateway for common work and BFFs behind it is a frequent pair.

::: gadbad One slow room blocks the whole house
The door takes 1,000 requests a second, and every answer comes after 50 ms. Gadbad freezes the rider service: it accepts requests and never answers. A fifth of all requests need it. The gateway waits 30 seconds before it gives up, and can hold 5,000 open requests. When does the *menu* stop working, although the menu service is healthy?
---
Normally 1,000 × 0.05 = 50 requests are open at any moment. Now 200 a second hang for 30 seconds: they would pile up to 200 × 30 = 6,000. The gateway is full at about 5,000 / 200 = **25 seconds**. From then on it can take no request at all, for no room.

What saves you: a **short time limit** (with 1 second, only 200 hang), and a **limit for each room**, so that riders may fill at most, say, 500 places and the rest stays free. This is called a *bulkhead*, after the walls that divide a ship. With a [circuit breaker](@circuit-breakers) the door then stops asking for a while and answers "no rider position" at once.
:::

::: bhola The new checkout for five percent
"I want to try the new checkout. But only for five of a hundred customers, and the same five every time!" Where do you build that, and how?
---
At the door, because it sees every customer and knows both versions. Take a stable number from the customer (a hash of the id, modulo 100). Below 5, route `/checkout` to the new service, otherwise to the old one. The same customer always gets the same side, and to stop the experiment you change one number, without a deploy. Not with dice for each request: then a customer would see the new page, then the old one, then the new one.
:::

::: draw Draw the door from memory
Dabba has an app for customers, a tablet for kitchens, and five services: menus, orders, payments, riders, offers. Draw the way from outside to inside. Then write next to each box *who owns it* and *what may be missing without breaking the screen*.
---
```arch alt="Load balancer first, then the app BFF and the kitchen BFF, then the five services. Offers and riders may be missing."
c: client "App" @0,0.25
k: client "Kitchen tablet" @0,1.9
l: gate "Gate" "TLS, limits, login" @1,1
x: app "App BFF" "app team" @2,0.25
y: app "Kitchen BFF" "kitchen team" @2,1.9
o: app "Orders" "must answer" @3,1.9
m: app "Menus" "copy is fine" @3,-0.8
r: app "Riders" "may be missing" @3,1 {c=n}
f: app "Offers" "may be missing" @3,0.1 {c=n}
c -> l
k -> l
l -> x
l -> y
x -> o
x -> m
x ~> r
x ~> f
y -> o
```
Where are the payments? Behind *Orders*. The app never calls them, so the door does not offer them. A door also shows what is **not** for guests.
:::

::: quiz Which of these does not belong in the gateway?
- [ ] Refusing a request without a valid login
- [x] Deciding that orders above ₹500 have free delivery
- [ ] Giving each request a number for the logs
---
Free delivery is a business rule. It changes with Bhola's mood, needs the content of the order, and belongs to the team that owns orders. In the gateway it would tie every price idea to the one box that nobody dares to touch.
:::
