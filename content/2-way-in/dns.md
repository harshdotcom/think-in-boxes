---
title: "DNS: from a name to a number"
key: DNS
lead: "People remember names, machines send packets to numbers. DNS is the worldwide directory that turns one into the other, and the first box that every request meets."
hook: "No clerk knows every address in the world. The first one knows whom to ask, the second one knows whom to ask next, and the third one knows the house."
links: "latency: a cold lookup is several round trips before the first byte; caching: DNS is the largest cache you will ever use, with the same trouble about old answers; load-balancing: the next box, which reacts in seconds where DNS needs minutes; regions: names decide which region a customer reaches; cdn: how a customer is sent to the nearest edge"
terms: "DNS = the Domain Name System, the directory that turns names into addresses; resolver = the server that asks the directory for you and remembers the answers; authoritative server = the server that holds the true records of a zone; zone = the part of the name tree that one owner looks after; delegation = a parent zone saying who answers for a child; anycast = one address announced from many places, so that the network picks a near one"
docs: "Domain names: concepts and facilities, RFC 1034 | https://datatracker.ietf.org/doc/html/rfc1034; Serving stale data to improve DNS resiliency, RFC 8767 | https://www.rfc-editor.org/rfc/rfc8767.html; More details about the October 4 outage, Meta 2021 | https://engineering.fb.com/2021/10/05/networking-traffic/outage-details/; Choosing a routing policy, Amazon Route 53 | https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy.html"
---
```scene alt="At night a customer holds a card with a question mark and asks for dabba.example. Three clerks stand in a row. The first says: ask dot example. The second says: ask Dabba. The third holds up a card with the number 203.0.113.7."
const g=night({moon:0}); person(48,g,{i:0,look:'r',pose:'hold',hold:'?'}); text(70,46,'dabba.example?',{size:15,b:1,c:'ink'}); person(190,g,{i:1,look:'l',pose:'shrug',say:'Ask .example',sx:4}); person(300,g,{i:2,look:'l',pose:'point',say:'Ask Dabba',sx:16}); person(416,g,{i:3,look:'l',mood:'proud',pose:'cheer'}); box(362,36,106,30,'203.0.113.7',{fill:'y',size:15});
```

::: why
A packet travels to a **number**, because routers choose the way by comparing numbers. People cannot remember numbers, and worse, numbers change: a new server, a new city, a new provider. So we need a name that stays and a table that says which number it means today.

One table for the whole world would have to be changed every second, by everybody, and trusted by everybody. Nobody can run that. So the table is **cut into pieces, and each owner keeps their own**. What remains is a way to find the right piece, and copies along the road so that the owners are not asked every time.
:::

::: talk
bhola: I bought the name. Now the app works, yes?
juhi: Now the world can ask where you live. Somebody must answer.
gadbad grin: And they will remember the answer. Even after you move out.
:::

## Read the name from the right | delegation | each level knows only who to ask next

A name is a path in a tree, written backwards. `api.dabba.example` starts at the root (an invisible dot at the end), goes to `example`, then `dabba`, then `api`.

```tree alt="A tree. The root knows com, in and example. Below example are dabba and another shop. Below dabba are www, api and mail."
. root : knows who runs each ending {n}
  com {b}
  in {b}
  example : knows who runs dabba.example {b}
    dabba : a zone, Juhi keeps it {g}
      www {y}
      api {y}
      mail {y}
    othershop : someone else's zone {b}
```

A **zone** is the part of the tree that one owner looks after. The parent does not hold the child's records. It holds a note that says *for this name, ask those servers*. That note is a **delegation**, and it is the reason why Juhi can add `api` at midnight without asking anybody.

The servers that hold the true records of a zone are its **authoritative** servers. There should be at least two, in different places: if they are all silent, nobody can find the name once the copies have run out.

## Somebody asks for you | the resolver | walks the tree once, then remembers

Your phone does not walk the tree. It asks one **resolver** (from your internet provider, your company, or a public one) and waits. The resolver does the walking, and keeps every answer for the next person.

```seq alt="The phone asks the resolver for api.dabba.example. The resolver asks the root, then the servers of example, then the servers of dabba.example, and gives the phone the address. A second customer gets the answer at once."
actors: p "Phone" client, r "Resolver" cache, o "Root" dns, t ".example" dns, a "Dabba's zone" dns
p -> r: api.dabba.example?
r -> o: api.dabba.example?
o --> r: ask .example, here
r -> t: api.dabba.example?
t --> r: ask dabba.example, here
r -> a: api.dabba.example?
a --> r: 203.0.113.7, good for 300 s
r --> p: 203.0.113.7
... another customer, one minute later
p -> r: api.dabba.example?
r --> p: 203.0.113.7, good for 240 s
```

Two manners of asking hide in this picture. The phone asks **recursively**: "bring me the answer". The resolver asks **iteratively**: "tell me what you know", and gets directions instead. This keeps the servers at the top of the tree light: they hand out directions and never wait for anyone.

Now count. If each question of the resolver takes 40 ms (an assumption), a completely cold lookup costs 3 × 40 = 120 ms, before the first byte of your page. In practice the resolver has known the root and the big endings for hours, so usually only the last question is left.

```py run hl="if name in self.kept || self.kept[zone] = answer"
type Zone = dict[str, str]

WORLD: dict[str, Zone] = {
    "root": {"example": "ns:example"},
    "example": {"dabba.example": "ns:dabba.example"},
    "dabba.example": {
        "api.dabba.example": "203.0.113.7",
        "www.dabba.example": "203.0.113.8",
    },
}


class Resolver:
    def __init__(self) -> None:
        self.kept: dict[str, str] = {}
        self.trips = 0

    def find(self, name: str) -> str:
        if name in self.kept:
            return self.kept[name]
        parts = name.split(".")
        server = "root"
        for i in range(len(parts) - 1, -1, -1):
            zone = ".".join(parts[i:])
            answer = self.kept.get(zone)
            if answer is None:
                self.trips += 1
                answer = WORLD[server][zone]
                self.kept[zone] = answer
            if not answer.startswith("ns:"):
                return answer
            server = answer.removeprefix("ns:")
        raise KeyError(name)


resolver = Resolver()
for name in ["api.dabba.example", "www.dabba.example"] * 2:
    before = resolver.trips
    address = resolver.find(name)
    print(f"{name:18} {address}  trips: {resolver.trips - before}")
```

The second name needs one trip and not three, because the road to `dabba.example` is already known.

## What is in a zone | records | name, type, value, and how long to keep it

```text
name                type   TTL    value
dabba.example       NS     86400  ns1.dnshost.example
dabba.example       A        300  203.0.113.7
api.dabba.example   A        300  203.0.113.7
api.dabba.example   AAAA     300  2001:db8::7
www.dabba.example   CNAME   3600  shop.cdn.example
dabba.example       MX      3600  10 mail.dabba.example
dabba.example       TXT     3600  "v=spf1 mx -all"
```

| Type | Says | In a design you meet it when |
| --- | --- | --- |
| **A**, **AAAA** | this name has this IPv4 or IPv6 address | you point a name at a load balancer |
| **CNAME** | this name is another name for that one | you hand `www` to a CDN, which may then change its addresses without you |
| **NS** | these servers answer for this zone | you move to another DNS provider |
| **MX** | mail for this name goes there | mail must not depend on the website |
| **TXT** | any text | you prove that a domain is yours, or say who may send its mail |

::: trap A CNAME on the bare name
A name with a CNAME may have no other records beside it (RFC 1034). But `dabba.example` itself must have NS records. So a CNAME is not allowed there, only on names such as `www`. Providers offer a way round it under names like ALIAS or "flattening": they look up the target themselves and answer with an A record.
:::

## The price of remembering | TTL | long is quick and calm, short lets you move

Every record carries a **TTL** (time to live): for so many seconds a resolver may answer from memory. It is one number with two opposite wishes behind it. Suppose 10,000 resolvers ask for your name all day (an assumption). Each comes back at most once per TTL:

- TTL 3,600 s: 10,000 / 3,600 ≈ 3 questions a second to your servers.
- TTL 60 s: 10,000 / 60 ≈ 167 a second, and more customers who wait for a cold lookup.

But when you change the address, nobody calls the resolvers. Each one keeps the old answer until its own time is up.

```chart x="minutes after you change the address" y="% of resolvers with the old one" alt="Two falling lines. With a TTL of 60 minutes half the resolvers still give the old address after 30 minutes. With a TTL of 5 minutes all have the new one after 5 minutes." h=270
fn r 0..60: 100*(1-x/60) "TTL 60 min"
fn g 0..5: 100*(1-x/5) "TTL 5 min"
at x 30 "half are still old"
```

The lines assume that resolvers fetched the record at evenly spread moments and obey the TTL. Some programs keep an address longer than that, so leave the old address working for a day after a move.

RFC 1034 already gives the recipe for a planned move: make the TTL short **before** the change.

```time unit=h max=60 alt="A plan over 60 hours. Until hour 10 the TTL is one day. At hour 10 it is set to 5 minutes. At hour 36 the address changes. At hour 48 the TTL goes back to one day. The old server runs until hour 60."
"TTL in the zone" 0..10 "1 day" o
10..48 "5 minutes" y
48..60 "1 day" o
"Copies out there" 0..34 "may still be 1 day old" r
34..48 "5 minutes at most" g
48..60 "the new address" g
"Old server" 0..60 "keep it running to the end" b
at 36 "change the address"
```

::: predict You skipped the first step
The TTL is one day. You change the address and set the TTL to 60 seconds in the same minute. How long can a customer still be sent to the old address?
---
For **one day**. The short TTL travels together with the new answer. A resolver that fetched the old record a minute ago holds the old address *and* the old TTL, and has no reason to ask again until tomorrow.
:::

## Steering with answers | traffic by DNS | a different answer for each person who asks

An authoritative server does not have to give everybody the same answer. That makes DNS the first and coarsest place to share out traffic. Amazon's Route 53, for example, can answer by weight (send 5% to the new version), by delay (the region that is quickest for you), by the place where you are, or with a second address when the first one fails its health checks.

```arch alt="Two customers ask the same DNS name. The one in Mumbai receives the address of the Mumbai region, the one in Delhi the address of the Delhi region. A health checker tells DNS when a region is ill." gx=70
m: person "Customer" "in Mumbai" @0,0
n: person "Customer" "in Delhi" @0,2
d: dns "Dabba's zone" "answers by place" @1,1
a: gate "Gate" "region Mumbai" @2,0
b: gate "Gate" "region Delhi" @2,2
h: monitor "Health check" @2,1
m -> d "api?" {straight}
n -> d "api?" {straight}
m -> a "203.0.113.7" {c=g}
n -> b "198.51.100.7" {c=g}
h ~> d "who is alive"
```

One detail decides how well this works: the server sees the address of the **resolver**, not of the customer. Somebody in Pune with a resolver in Singapore can look like Singapore. (There is an extension, *EDNS Client Subnet*, with which a resolver may pass on a part of the customer's address. Not all of them do.)

::: trade How do you send people away from a dead region?
- DNS with a health check | works between any two places, nothing in the path of the traffic | as slow as the check plus the TTL, and some clients cling to the old address | whole regions, failures that last longer than minutes
- [A load balancer](@load-balancing) | reacts in seconds, for each request | stands inside one region, so it dies with it | single servers
- **Anycast**: the same address is announced from many places, and the network leads each packet to a near one | no TTL at all, the network finds the next place by itself | you need your own address block and network knowledge, or a provider who has them | CDNs, public resolvers, DNS servers themselves
:::

::: gadbad The directory goes dark
All your servers are healthy. Gadbad cuts off only your authoritative DNS servers. What do customers see after one minute, and what after a day?
---
After one minute almost nothing: resolvers still hold your address. Then the copies run out, one by one, and those customers cannot find you. At the end your perfectly healthy servers stand in silence.

It happened to Facebook on 4 October 2021. A maintenance command cut the backbone between its data centres. The DNS servers were built to withdraw their own network routes when they could not reach the data centres, as a sign of being ill. So all of them withdrew at once: they were running, and no one could reach them. The engineers' own tools needed DNS too, which made the repair slower.

Three lessons. Keep authoritative servers in **places that do not fail together** with your servers, perhaps with a second provider. Do not let the tools for repair depend on the thing they repair. And know that a resolver **may** help you: RFC 8767 lets it serve an expired answer when nobody responds, and suggests one to three days as the limit. You cannot count on it.
:::

::: deep Can somebody lie to a resolver?
Classic DNS is an unsigned question in a UDP packet, and the first answer that looks right wins. Somebody who guesses the question's number and port can slip in a false address, and the resolver then serves it to everybody (*cache poisoning*). **DNSSEC** lets the owner sign the records, so that a resolver can check them. It protects against false answers, and hides nothing. **DNS over HTTPS** and **DNS over TLS** encrypt the road between you and your resolver: nobody on the way can read or change it, but the resolver still sees all your questions. For a web shop the last line of defence is another one: even at a false address, the thief cannot show a valid [certificate](@connections) for your name.
:::

::: draw From the tap to the address
Draw everything that happens between "customer opens the app" and "the app knows an IP address", for a customer whose provider has never heard of Dabba. Mark every place where an answer is remembered.
---
```arch alt="The app asks the phone's own memory, then the resolver, which asks the root, the ending and Dabba's zone in this order. The phone and the resolver both keep copies."
p: client "App" @0,1
o: cache "Phone's system" "remembers" @1,1
r: cache "Resolver" "remembers" @2,1
a: dns "Root" "asked first" @3,0
b: dns ".example" "asked second" @3,1
c: dns "Dabba's zone" "asked last" @3,2
p -> o
o -> r "only if unknown"
r -> a
r -> b
r -> c
```
There are at least two memories, and often a third in the browser. When a change "does not arrive", ask each of them. `dig +trace api.dabba.example` walks the tree itself, past the resolver's memory.
:::

::: quiz You must move the API to a new address on Sunday at noon. The record's TTL is 24 hours. What do you do first?
- [ ] On Sunday, change the address and lower the TTL together
- [x] Before Saturday noon, lower the TTL to a few minutes, and on Sunday change the address
- [ ] On Sunday, ask the big resolvers to forget your name
---
Copies with the old TTL can live for 24 hours after the last fetch. Only when all of them are gone does the short TTL count for everyone.
:::
