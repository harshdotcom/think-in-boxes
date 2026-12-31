---
title: "Services: one kitchen or fifty?"
key: Services
lead: "A system can run as one program or as two hundred. Cutting it buys freedom for teams and pays with a network between things that used to be a function call. Where you cut matters more than how often."
hook: "Three small kitchens, and none of them can finish a meal alone. If each needs the others for every single order, you have not made three kitchens. You have made one kitchen with long corridors."
links: "gateway: one door in front of all services; coupling: the same question inside one program; sagas: what replaces the transaction you cut in two; circuit-breakers: what a chain of calls needs to survive; layers: how to keep a single program clean enough to cut later; tradeoffs: a cut is hard to take back"
terms: "monolith = a system that is built and deployed as one program; modular monolith = one program with walls inside, each module with its own data and a small door; microservices = many small programs, each with its own data, deployed on their own; bounded context = a part of the business in which each word has exactly one meaning; Conway's law = a system takes the shape of the organisation that builds it; service discovery = how a service finds the present addresses of another; service mesh = small proxies beside each service that take over retries, encryption and measuring; sidecar = a helper program that runs beside each copy of a service; distributed monolith = many services that can only be deployed and only work together"
docs: "MonolithFirst, Martin Fowler, 2015 | https://www.martinfowler.com/bliki/MonolithFirst.html; Under Deconstruction: The State of Shopify's Monolith, 2020 | https://shopify.engineering/shopify-monolith; Domain-Oriented Microservice Architecture, Uber, 2020 | https://www.uber.com/us/en/blog/microservice-architecture/; Architecture, Istio | https://istio.io/docs/ops/architecture/"
---
```scene alt="Three small houses, each with a Hands inside the door. Long wires with letters go back and forth between them. Bhola stands beside them and asks whether he gets one lunch today."
const g=night({moon:0,k:.5}); [[60,'rice'],[190,'curry'],[320,'box']].forEach(([x,t],i)=>{house(x-52,g,104,92); sign(x,g,t,{h:122,fill:['g','y','b'][i],size:15}); hands(x-18,g,{n:1,look:i===2?'l':'r',mood:['worried','dizzy','worried'][i]});}); arrow([88,g-46],[148,g-46],{c:'v',bend:-.3}); arrow([148,g-24],[88,g-24],{c:'v',bend:-.3}); arrow([218,g-46],[278,g-46],{c:'v',bend:-.3}); arrow([278,g-24],[218,g-24],{c:'v',bend:-.3}); bhola(430,g,{look:'l',mood:'angry',pose:'hips',say:'One lunch?\nToday?'});
```

::: why
People, not machines, are the usual reason to cut. Six people can keep one program in their heads. Sixty cannot: they wait for each other's changes, tests and mistakes. If each team could release its own part whenever it liked, the waiting would end.

But inside one program, a call takes nanoseconds, never gets lost, and a transaction covers everything. Between two programs it takes about a millisecond, fails in [three kinds of silence](@partial-failure), and there is no common transaction. **Every cut turns a certainty into a possibility.** So cut where little passes across, and only when waiting for people costs more than waiting for the network.
:::

::: talk
bhola: The big companies have thousands of services. I want that, too!
juhi: How many people work on our program?
bhola: Five. With you.
gadbad grin: Fifty services, five people, ten each. I will never be bored again.
:::

## Three shapes | shapes | one block, one block with walls, many blocks

```arch alt="Three shapes side by side as steps. First one program with one database in which everything touches everything. Then one program with three modules, each with its own tables. Then three programs, each with its own database." gx=60 gy=44
step "A monolith. One program, one database. Quick to build, quick to run, one thing to deploy. Without care, every part ends up touching every table." 
m: app "Dabba" "orders, menu, riders" @1,0 {till=1}
d: db "Ledger" "all tables" @1,1 {till=1}
m -> d {till=1}
step "A modular monolith. Still one program and one deploy, but with walls: a module may call another only through its door, and never reads its tables."
group "One program" : a b c {till=2}
a: comp "Orders" @0,0
b: comp "Menu" @1,0
c: comp "Riders" @2,0
e: db "Ledger" "one database,\nthree schemas" @1,1 {till=2}
a -> b
b -- c
a -> e {till=2}
b -> e {till=2}
c -> e {till=2}
step "Services. The walls become networks. Each part has its own database, its own team, its own release. The doors were ready, so the cut was clean."
x: db "Orders" @0,1
y: db "Menu" @1,1
z: db "Riders" @2,1
a -> x
b -> y
c -> z
```

People often tell this as a ladder: first the bad old monolith, at the end the modern services. It is not. **Shopify** wrote in 2020 about its main program: more than 2.8 million lines of Ruby, 37 components with public doors, one program. A tool looks at each change and refuses it if it reaches past a door. Only a few things were taken out, for clear reasons: the shop windows, which are only read and need another scale, and the store for card numbers, so that no other code ever sees them.

**Uber**, in the same year, had about 2,200 services, and wrote about the pain: to find one cause, engineers had to walk through some 50 services of 12 teams. The cure was to put *walls around groups* of them: 70 domains, each with one gateway as its door. Both companies went to the same place, from two sides: **few doors, with much behind each**.

::: trade Which shape?
- Monolith | one build, one transaction, a search finds everything | all wait for one release, one leak brings all down | up to a team or two, and while you are still finding out what to build
- Modular monolith | clear walls, no network, cuts stay possible | walls need a tool that guards them, still one release | most companies, longer than they think
- Services | teams release alone, each part scales and fails alone | network, no common transaction, tracing, on-call, many versions at once | many teams that wait for each other
:::

Martin Fowler gives an additional reason for starting with one program: in the beginning you do not know where the borders are. Moving a border inside a program is an afternoon. Moving it between two services with two databases is a quarter of a year. (He also says that the evidence is thin. Keep that in mind for all advice on this page.)

## Where to cut | the cut | along teams and data, never along layers

There is a test for a good cut: **how many services must change, and be released together, for one usual wish of Bhola?** The answer should mostly be one.

```scene w=480 h=250 alt="Two drawings of the same system. On the left it is cut into horizontal layers: screens, logic, data. A yellow wish runs through all three. On the right it is cut into vertical columns: menu, orders, riders. The wish stays in one column." cap="One wish, in yellow. On the left three teams must meet for it, on the right one."
text(130,24,'cut by layers',{size:16,b:1}); ['screens','logic','data'].forEach((t,i)=>{box(78,42+i*56,140,48,'',{fill:['b','g','o'][i],r:6}); text(40,71+i*56,t,{size:15,c:['b','g','o'][i]});}); box(128,34,50,174,'wish',{fill:'y',r:8,size:15}); text(366,24,'cut by purpose',{size:16,b:1}); ['menu','orders','riders'].forEach((t,i)=>{box(272+i*66,42,58,160,'',{fill:['b','g','o'][i],r:6}); text(301+i*66,222,t,{size:15,c:['b','g','o'][i]});}); box(343,64,48,112,'wish',{fill:'y',r:8,size:15}); text(148,236,'three teams',{size:15,c:'r'}); text(367,243,'one team',{size:15,c:'g'});
```

Four signs of a good border:

1. **A word changes its meaning.** For the kitchen, an "order" is a list of dishes. For the rider it is an address. For the accountant it is an amount. That is a **bounded context**: a room in which each word has one meaning. Where the meaning changes, there is a wall already.
2. **One owner of each piece of data.** Only one service writes it. Others ask, or [keep a copy from events](@fan-out).
3. **What must be true together stays together.** If "seat taken" and "seat paid" must never disagree, they belong into one service with one transaction, and not into two with [a saga](@sagas).
4. **One team.** Melvin Conway noticed in 1968 that a system comes out in the shape of the organisation that builds it. **Conway's law** works in both directions: if you cut the software one way and the people another way, the people win.

::: trap The shared table
"Two services, but they both read the table `orders`. It is so practical." Then the *table* is the contract, and nobody wrote it down. The first team renames a column, and the second one is down. Two services with one table are one service in two boxes. If a report needs everything, give it [a copy](@analytics-store).
:::

::: gadbad The long corridor
Showing one order page now calls a chain: page, orders, menu, prices, tax, riders. Six services, one after the other. Each works 99.9% of the time and answers in 20 ms, with a p99 of 200 ms. What have you built?
---
```py run
works = 0.999**6
print(f"all six work: {works:.2%}")
print(f"down each month: {(1 - works) * 30 * 24 * 60:.0f} minutes, not 43")
print(f"at least one slow (p99): {1 - 0.99**6:.1%} of the pages")
```
A page that is worse than its worst part. And if one of the six must be released, the others have to be ready: a **distributed monolith**. All of the costs of services, and none of the freedom. You recognise it by three questions. Do you release several services together? Does one feature touch four of them? Does everything stand still when one is down? If yes, *join them again*. That is allowed, and nobody has to be ashamed.
:::

## Who is where? | discovery | a list of healthy addresses, always fresh

In one program, a call finds its function by itself. Now `orders` has 40 copies on machines that come and go all day. How does the page service find one? Not from a file with addresses.

```seq alt="Each copy of the order service registers and sends a heartbeat. The page service asks the registry for order addresses, then calls one directly. When a copy stops its heartbeat, the registry removes it."
actors: p "Page service" app, r "Registry" store, o "Orders, copy 12" app
o -> r: I am here, 10.0.4.12
loop every few seconds
o ->> r: still here
end
p -> r: who is "orders"?
r --> p: .11, .12, .13 and changes, please
p -> o: GET /orders/B7
o --> p: 200
... copy 12 dies
r ->> p: .12 is gone
note r: no heartbeat for 15 s
```

This is **service discovery**. In Kubernetes it is built in: you call the *name* `orders`, and the platform keeps the list of healthy copies behind it. Note the gap: between the death and the news lie some seconds, so callers still need timeouts and one [careful retry](@timeouts-retries).

Then each service needs the same things for each call: timeouts, retries, [breakers](@circuit-breakers), encryption, measuring. With services in five languages, you would write it five times. A **service mesh** (Istio, Linkerd) puts a small proxy beside each copy, a **sidecar**. All traffic goes through it, and one central place tells all proxies the rules.

```arch alt="Two services, each with a sidecar proxy beside it. The services talk only to their own proxy. The proxies talk to each other, encrypted. A control plane sends rules to both." gx=84 gy=44
group "Pod 1" : a pa
group "Pod 2" : pb b
a: app "Page service" "plain HTTP" @0,1
pa: gate "Sidecar" "retry, timeout" @1,1
pb: gate "Sidecar" "who may call?" @2,1
b: app "Order service" @3,1
c: monitor "Control plane" "rules, certificates" @1.5,0
a -> pa
pa <-> pb "mTLS"
pb -> b
c ~> pa {from=l to=t}
c ~> pb {from=r to=t}
```

It is a good tool for a hundred services and a heavy one for five. It adds two hops to each call, and one more system that can be wrong. A shared library does the same for a small zoo. (Newer meshes can also work without a proxy for each copy.)

::: predict Five people run 25 services. Each service needs, say, two hours a week: updates, alarms, certificates, dependencies. How much time is left?
---
25 × 2 = 50 hours a week, more than **one full person of five** only to stand still. Uber's paper estimates that half of its services are replaced within about a year and a half, so there are also moves. A rule of thumb that many use: no more services than a team can wake up for at night, and that is a handful for each team, not for each person.
:::

::: bhola Make it bigger, but only lunch photos
"The photo page makes everything slow. Since customers can upload pictures, the orders hang at noon. Make services!" Must you cut the whole system?
---
No. Take out **one** thing, the one with a reason. Photos need much processor time, may be late, and do not need to share a transaction with anything. So: a queue, and a worker for photos. The rest stays one program.

That is how good cuts usually begin: not with a plan for fifty services, but with one part that differs from the others in *load*, in *safety*, or in *how often it changes*. Give the reason a name before you cut. "Because it is modern" is not one.
:::

::: draw Cut Dabba
Dabba now has 60 engineers in seven teams. Draw the services you would make: at most seven. Write in each box which data it alone may write. Then follow one order from the tap to the door, and count how many services must answer while the customer waits.
---
```arch alt="The gateway calls orders. Orders calls pricing and payment while the customer waits. Kitchen, riders and messages hear of the order through a log. The menu is asked by the gateway directly." gy=44 gx=64
g: gate "Gateway" @0,1
m: app "Menu" "dishes, photos" @1,0
o: app "Orders" "orders, lines" @1,1
p: app "Payments" "charges, refunds" @2,0
l: log "Events" @2,1
k: app "Kitchen" "cooking slots" @3,0
r: app "Riders" "trips, places" @3,1
n: app "Messages" "mails, pushes" @3,2
g -> m
g -> o "waits"
o -> p "waits"
o ~> l "order paid"
l ~> k
l ~> r
l ~> n
```
Two services answer while the customer waits: orders and payments. The price of a dish is copied into Orders by events, so that the menu may be down at noon and people can still pay. Everything else hears of it later. If your drawing has five arrows with "waits", look for data that could be copied, or for two boxes that are really one.
:::

::: quiz Which is the clearest sign of a distributed monolith?
- [ ] There are more than a hundred services
- [ ] The services are written in different languages
- [x] A usual change needs several services to be released at the same time
---
The freedom to release alone was the reason for cutting. If it is missing, you pay for the network and get nothing for it. The number does not matter: three services can be a distributed monolith.
:::
