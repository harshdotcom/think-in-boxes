---
title: "Load balancing: one door, many hands"
key: Load balancing
lead: "One address in front, many equal servers behind. The load balancer gives each new request to one of them, leaves out the ill ones, and lets you add or remove servers without telling any customer."
hook: "Gate cooks nothing. It knows who is free and who is asleep, and shows each guest to one pair of hands. Guests only need to know the door."
links: "stateless: any server may serve only if none of them remembers; queueing: why the share of busy time decides the waiting; connections: a balancer that shares out connections is not one that shares out requests; consistent-hashing: when the same key must reach the same machine; circuit-breakers: the caller's own view of who is ill"
terms: "load balancer = the box that shares requests among equal servers; backend = one of the servers behind it; L4 = works on addresses and ports, does not read the content; L7 = reads the HTTP request and can decide by path or header; health check = a small question asked again and again to see who is alive; power of two choices = look at two random servers and take the less busy one; draining = letting a server finish its work before it goes; fail open = when everybody looks ill, send to everybody"
docs: "The power of two choices in randomized load balancing, Mitzenmacher 2001 | https://www.eecs.harvard.edu/~michaelm/abstracts/tpds2001.html; Maglev, Google's network load balancer, NSDI 2016 | https://static.googleusercontent.com/media/research.google.com/en//pubs/archive/44824.pdf; Implementing health checks, Amazon Builders' Library | https://builder.aws.com/content/3Ev53O39izHCtWLzp4XU6t8PC1O/implementing-health-checks; Supported load balancers, Envoy | https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/load_balancing/load_balancers"
---
```scene alt="A customer comes to Gate, a stone arch with a face. Gate points past server one, who is busy, and server two, who is asleep, to server three, who is free and waves."
const g=night({moon:40}); person(50,g,{i:2,look:'r',pose:'stand'}); gate(150,g,{look:'r',mood:'happy',pose:'point',say:'Number 3 is free!',sx:20}); hands(262,g,{n:1,mood:'worried',look:'l',pose:'carry'}); hands(346,g,{n:2,mood:'sleep',look:'l'}); hands(430,g,{n:3,mood:'happy',look:'l',pose:'wave'});
```

::: why
One machine has a limit, and one day it stops. Both facts have the same answer: more than one machine. But customers know *one* name, and cannot guess which of your twenty servers is alive and free at this moment.

Somebody who stands in front can know it. That somebody sees every request, so it can share them out. It sees every failure, so it can stop sending work to the dead. And since customers only know the door, you can change everything behind it at noon on a working day.
:::

::: talk
bhola: Three servers! Three times as fast!
juhi: Three times as **many**. One order takes as long as before.
gadbad grin: And one of the three is now... resting.
juhi: That is why somebody has to look.
:::

## What the balancer can read | L4 or L7 | L4 sees the envelope, L7 reads the letter

A request arrives as a letter inside an envelope. Some balancers look only at the envelope. Others open it.

```cells alt="The parts of a request: addresses, ports, method and path, headers and cookies, body. An L4 balancer reads only the first two. An L7 balancer reads method, path and headers too, and the body if it must."
request | addresses {b} | ports {b} | GET /menus/7 | headers, cookie | body
L4 reads | yes {g} | yes {g} | no | no | no
L7 reads | yes {g} | yes {g} | yes {g} | yes {g} | if it must {y}
> to read the letter, L7 has to end the TLS connection and hold the key
```

The numbers come from the layers of the network: 4 is transport (TCP, UDP), 7 is the application (HTTP).

::: trade L4 or L7?
- L4 | very little work for each packet, any protocol, encryption may pass through untouched | shares out **connections**, not requests; cannot route by path or retry | the outermost door, databases, game servers, enormous traffic
- L7 | routes `/menus` and `/orders` to different services, tries again elsewhere, counts errors for each path | more work per request, speaks only the protocols it knows, sees private data | almost every web application
:::

Big systems use both, one behind the other: a thin L4 layer that spreads connections over many L7 balancers.

::: trap One connection, all the work
A service calls another one over [HTTP/2](@connections): one connection, open all day, a thousand requests a second on it. An L4 balancer sees *one* connection and gives it to *one* server. The other nine sleep. The cure is an L7 balancer that shares out the requests, or a client that opens a connection to each server and chooses by itself.
:::

## Who gets the next one? | the rule | look at two at random, take the freer one

| Rule | How it chooses | Good | Bad |
| --- | --- | --- | --- |
| **Round robin** | in turn: 1, 2, 3, 1, ... | nothing to know, nothing to count | blind to a slow server and to heavy requests |
| **Weighted** | in turn, large machines more often | mixed machines, a new version with 5% | somebody must set the weights |
| **Random** | throws dice | no shared memory between balancers | by chance some get far too much |
| **Least requests** | the one with the fewest open requests | feels slowness by itself | must know all servers, and many balancers run to the same one |
| **Two choices** | two at random, the freer of them | nearly as good as looking at all | needs a count of open requests |
| **Hash of a key** | the same key goes to the same server | warm caches | one [hot key](@hot-keys) breaks one server |

The fifth line looks like a joke. It is one of the most useful results in this field. Try it: 1,000 orders fall on 100 servers, and we look at the unluckiest server.

```py run hl="a, b = rng.randrange(n), rng.randrange(n) || a if load[a] <= load[b] else b"
import random


def share(orders: int, n: int, choices: int, seed: int) -> int:
    rng = random.Random(seed)
    load = [0] * n
    for _ in range(orders):
        a, b = rng.randrange(n), rng.randrange(n)
        winner = a if load[a] <= load[b] else b
        load[winner if choices == 2 else a] += 1
    return max(load)


fair = 1_000 / 100
for choices in (1, 2):
    worst = [share(1_000, 100, choices, seed) for seed in range(200)]
    print(
        f"{choices} choice(s): fair share {fair:.0f}, unluckiest server "
        f"{sum(worst) / len(worst):.1f} on average, {max(worst)} at worst"
    )
```

One extra look, and the peak almost disappears. Michael Mitzenmacher proved it for waiting lines in 2001: the second choice improves the waiting time exponentially, and a third adds only a little more. Envoy, a widely used L7 balancer, does this when you ask it for "least request": with equal weights it takes two random servers by default.

Why not look at all of them? With ten balancers, each knows only its own requests or an old copy of the numbers. All ten see that server 7 is empty, and all ten send to server 7. Two random looks spread the crowd.

::: sim balancer Four rules, one slow server
Server 4 works at less than half its speed. Change the rule and see which ones notice. Then give it its full speed back.
:::

## Who is alive? | health checks | ask often, believe slowly, and never all at once

The balancer asks each server a small question every few seconds, for example `GET /healthz`. One lost answer means little, so it waits for several before it believes.

```state alt="A server is Serving. After three failed checks it is Out. After two good checks it is Serving again. When you deploy, it goes to Draining, finishes its requests and then is Gone."
[*] @0,0
up: ok "Serving" "gets requests" @1,0
out: bad "Out" "gets only checks" @3,0
drain: state "Draining" "no new ones" @1,1.4
gone: final "Gone" @3,1.4
[*] -> up
up -> out "3 checks fail"
out -> up "2 checks pass" {from=t to=t}
up -> drain "deploy"
drain -> gone "last one done"
```

Do the sum for your own settings. A check every 5 seconds and three failures make up to about 15 seconds of blindness. At Dabba's peak of 1,000 orders a second on 20 servers, a dead server receives 1,000 / 20 = 50 a second, so **about 750 orders** fail before the balancer is sure. That is why good balancers also watch the real traffic (*passive* checks: "five errors in a row, out for a while") and try a failed request once more on another server, if it [may safely run twice](@idempotency).

What should the question ask?

- **Is the process there?** Cheap and safe. Misses a server that is alive and useless.
- **Is this machine in order?** Its disk, its memory, its own helper processes. Such faults hit one machine at a time, so removing it is right.
- **Are my database and my neighbours well?** Dangerous, as you will see now.

::: gadbad The check that switched off the whole company
Juhi is careful: `/healthz` also asks the database. All 20 servers do that. Gadbad makes the database slow for 20 seconds. Not dead, only slow. What does the balancer do?
---
All 20 checks fail at the same time, so the balancer takes out **all 20 servers**. Even the menu page, which needs only the cache, is gone. A slow minute has become a complete failure, and when the servers come back they come back cold.

Two things save you. First: a fault that all servers share is no reason to remove one of them. Let the health check test the machine itself, and send an alarm for the rest. Second: many balancers **fail open**: if everybody looks ill, they send to everybody, because a check that fails everywhere is more likely wrong than right. Amazon describes both in its article on health checks, and also warns that you should not rest on fail-open, because it is hard to test in every situation.
:::

::: trap The fastest server is the broken one
A server has lost its configuration and answers every request with an error, in 1 ms. The rule *least requests* sees a server that is always free, and sends it more and more. One broken machine swallows most of the traffic. Amazon calls it a black hole. So count an error as *slow*, and take a server out when its share of errors is far above that of its neighbours.
:::

## And who watches the door? | the door itself | two doors, both open, sharing one address

You removed one single point of failure and built a new one. So the balancer needs a partner too.

```arch alt="In three steps: one balancer in front of three servers, then a second balancer waiting with a shared address, then several balancers all working, with the network spreading connections over them."
step "One balancer. The servers may die, but if Gate dies, everything is dark."
u: client "Customers" @0,1
g: gate "Gate" @2,1 {till=1}
s*3: app "Order service" @3,1
u -> g {till=1}
g -> s {till=1}
step "Active and standby: both know one shared address. When the first goes silent, the second takes the address over. Half of what you pay for is asleep."
g1: gate "Gate A" "has the address" @2,0 {till=2}
g2: gate "Gate B" "listens, waits" @2,2 {till=2 c=v}
u -> g1 {till=2}
g1 -> s {till=2}
g2 ~> g1 "alive?" {till=2}
step "All active: every Gate announces the same address, and the router spreads the connections. One dies: its open connections break, the others carry on."
r: box "Router" "spreads by hash" @1,1
a: gate "Gate A" "L7" @2,0
b: gate "Gate B" "L7" @2,1
c: gate "Gate C" "L7" @2,2
u -> r
r -> a
r -> b
r -> c
a -> s
b -> s
c -> s
```

Google describes the third form in its paper on Maglev (2016), in use since 2008. Ordinary servers all announce the same address, and the routers share the packets among them. Because a router may send the packets of one connection to another machine when one dies, all machines compute the backend with the same [consistent hash](@consistent-hashing). So they agree without talking.

You can rent all of this. Every large cloud sells a balancer that is several machines behind one name. Then your question becomes: *in how many separate buildings do they stand, and do my servers stand in the same ones?*

::: trade Where does the choosing happen?
- In a box of its own | clients know nothing, one place for rules and certificates | one more hop, and a box to keep alive | customers and mixed clients
- In the client or beside it | no extra hop, the client sees its own errors at once | every client needs the list of servers and the same code | services that call each other, thousands of times a second
- In [DNS](@dns), several addresses for one name | nothing to run | cannot see load, slow to react, copies everywhere | spreading over regions, not over servers
:::

::: draw From one city to ten
Dabba runs in two regions, each in three separate buildings. Draw the way of an order from the phone to a server, with every place where a choice is made. Write beside each: who chooses, and how fast does it notice a failure?
---
```arch alt="DNS chooses the region in minutes, the network spreads over balancers in seconds, the balancer chooses the server for each request." gx=60
p: client "Phone" @0,1
d: dns "DNS" "which region?" @1,0
n: box "Router" "which Gate?" @1,1
g*3: gate "Gate" "one per building" @2,1
s*3: app "Order service" "in all buildings" @3,1
x: ext "Region Delhi" "the same again" @2,0
p ~> d "minutes"
p -> n
n -> g "seconds"
g -> s "each request"
d ~> x
```
The further out, the coarser and the slower. Never let DNS do a job that has to be done in a second, and never let one Gate be the only one for a whole city.
:::

::: quiz Ten balancers share out requests to 200 servers. Which rule spreads well without the balancers talking to each other?
- [ ] Each sends to the server that is emptiest in the last shared report
- [ ] Each goes through the servers in the same fixed order
- [x] Each takes two random servers and picks the one where it has fewer open requests
---
With a shared report all ten run to the same empty server. A fixed order is blind to slow servers. Two random looks need only what each balancer knows itself, and random choice keeps them from running together.
:::
