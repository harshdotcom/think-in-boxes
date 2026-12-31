---
title: "REST, gRPC, GraphQL: three ways to ask"
key: gRPC and GraphQL
lead: "REST asks for things, gRPC calls functions, GraphQL sends a shopping list. All three carry the same data. They differ in who decides what comes back, and in who pays for it."
hook: "One picks from the shelf, one presses a button and gets exactly one thing, one hands over a list. The kitchen behind them is the same."
links: "rest-api: the first of the three, and the one the world already understands; connections: gRPC lives on the streams of HTTP/2; load-balancing: long connections need a balancer that shares out requests; gateway: a BFF solves the same problem as GraphQL in another way; timeouts-retries: why a deadline must travel with the call"
terms: "RPC = remote procedure call, calling a function that runs on another machine; gRPC = a widely used RPC system on HTTP/2 with contracts in Protocol Buffers; Protocol Buffers = a compact form for messages, written down in a .proto file; stub = generated code that looks like a local function and makes the call; GraphQL = a language in which the client lists the fields it wants; resolver = the function on the server that fetches one field; N+1 problem = one question for the list and one more for each item in it"
docs: "Core concepts, gRPC | https://grpc.io/docs/guides/concepts/; Encoding, Protocol Buffers | https://protobuf.dev/programming-guides/encoding/; Proto best practices | https://protobuf.dev/best-practices/dos-donts/; Performance, GraphQL | https://graphql.org/learn/performance"
---
```scene alt="At night three customers stand at a counter. The first points at a box labelled orders 71. The second presses a big button labelled GetOrder. The third hands over a long shopping list."
const g=night({moon:240}); person(56,g,{i:0,look:'r',pose:'point'}); box(100,g-96,70,40,'/orders/71',{fill:'y',size:13}); text(100,g+24,'REST',{size:15,b:1,c:'ink'}); person(214,g,{i:2,look:'r',pose:'point'}); box(256,g-100,60,48,'GetOrder',{fill:'r',size:13}); text(254,g+24,'gRPC',{size:15,b:1,c:'ink'}); person(362,g,{i:4,look:'r',pose:'give'}); paper(404,g-122,56,94,5); text(404,g+24,'GraphQL',{size:15,b:1,c:'ink'});
```

::: why
Two programs on two machines share nothing: no memory, no language, no release day. To work together they need three agreements: how to **name** what they want, how the bytes are **written**, and what happens when one side **changes**.

Every extra byte and every extra trip costs time. So there is always a question behind the choice of the language: *who knows best what should come back?* If the server knows, it can be tuned and copied. If the client knows, it wastes nothing. You cannot have both completely.
:::

::: talk
juhi: The app needs a dish's name and price.
hands worried: I send the dish. With recipe, photos, allergies and history!
bhola: Then make one call that gives name and price.
gadbad grin: And one for name, price and photo. And one for...
:::

## Call it like a function | gRPC | the contract is a file, both sides generate code

**RPC** means *remote procedure call*: it should look as if you called a function next door. **gRPC** is the best-known form today. You begin with the contract, in a `.proto` file:

```proto
service Orders {
  rpc GetOrder(GetOrderRequest) returns (Order);
  rpc Watch(GetOrderRequest) returns (stream OrderEvent);
}

message GetOrderRequest { int64 id = 1; }

message Order {
  int64 id = 1;
  string dish = 2;
  int32 total = 3;
}
```

From this file a tool writes the client and the server frame, in Go, Java, Python and others. The caller gets a **stub**: a typed function, no addresses, no parsing. A wrong field name is an error at build time and not at lunch.

The second line shows what REST does not have by itself: **streams**. gRPC knows four forms: one question and one answer, one question and many answers, many questions and one answer, and both sides talking at the same time. All of them run over one [HTTP/2](@connections) connection.

And why is it small? Look at the numbers in the file. They are not values, they are **names**. On the wire there is no word "total", only field 3.

```py run hl="number << 3 | kind"
import json


def varint(n: int) -> bytes:
    out = bytearray()
    while n > 127:
        out.append(n & 127 | 128)
        n >>= 7
    return bytes([*out, n])


def field(number: int, value: int | str) -> bytes:
    kind = 0 if isinstance(value, int) else 2
    tag = varint(number << 3 | kind)
    if isinstance(value, int):
        return tag + varint(value)
    raw = value.encode()
    return tag + varint(len(raw)) + raw


order = {"id": 71, "dish": "thali", "total": 150}
small = field(1, 71) + field(2, "thali") + field(3, 150)
large = json.dumps(order).encode()
print(len(large), "bytes of JSON:", large.decode())
print(len(small), "bytes of protobuf:", small.hex(" "))
```

This is the real encoding, for these two types. Read the last three bytes: `18` is "field 3, a number", `96 01` is 150. The price of being small: without the `.proto` file nobody knows what field 3 is, and you cannot look at it with your eyes.

::: trap A number that is given twice
You remove field 3, `total`. A year later a colleague adds `rider_id = 3`. An old client reads the rider's number as the price. No error, only an order for ₹90,412. The rule in Google's guide: never use a number again. Write `reserved 3;` in its place. New fields get new numbers, and old programs skip numbers they do not know. That is how both sides can be updated on different days.
:::

::: trap It looks like a local call, and it is not
`stub.GetOrder(...)` stands in the code like any function. But it can take a second, it can fail without telling you whether the work was done, and in a loop it makes 200 trips across the network. gRPC gives you the tool for the first problem: a **deadline**. The caller says how long it is willing to wait, and the call ends when the time is up. Always set one.
:::

## Send a shopping list | GraphQL | the client names the fields, one address for all

In **GraphQL** the server publishes a **schema**: all types, their fields, and how they hang together. The client writes what it wants, in the shape in which it wants to have it.

```text
query {                              {
  order(id: 71) {                      "order": {
    total                                "total": 150,
    dish { name }                        "dish": { "name": "thali" },
    rider { name, minutesAway }          "rider": { "name": "Imran",
  }                                                 "minutesAway": 6 }
}                                      } }
```

One trip, three services, exactly four fields. With REST you would make three calls ("**too little**" in each answer) or receive the whole history of the rider ("**too much**"). The home screen of the app can change every week, and nobody on the server has to do anything.

This was made for a certain situation: many kinds of screens, a web of connected things, and teams for screens that do not want to wait for teams of servers. If you have it, GraphQL is a relief. If you do not, you now pay for it.

## The bill for the freedom | cost | the asker is free, so the server must defend itself

**First, the N+1 problem.** Each field has its own small function on the server, a **resolver**. That is clean, and it can be terribly slow:

```py run hl="names = load_many({"
DISHES = {n: f"dish {n}" for n in range(1, 9)}
trips = 0


def load_one(dish_id: int) -> str:
    global trips
    trips += 1
    return DISHES[dish_id]


def load_many(ids: set[int]) -> dict[int, str]:
    global trips
    trips += 1
    return {n: DISHES[n] for n in ids}


orders = [{"id": n, "dish": n % 8 + 1} for n in range(50)]

trips = 1
naive = [load_one(order["dish"]) for order in orders]
print("one by one:", trips, "questions to the database")

trips = 1
names = load_many({order["dish"] for order in orders})
batched = [names[order["dish"]] for order in orders]
print("collected: ", trips, "questions, same answer:", naive == batched)
```

One question for the 50 orders, and then 50 more for their dishes. The cure is to let the resolvers *say* what they need, wait a moment, and ask once for all of them. A **DataLoader** does that. (The N+1 problem is older than GraphQL. Every ORM has it too. Here it comes by default.)

**Second, the expensive question.** A client may ask for all kitchens, all their orders, all the customers of these orders, and all *their* orders.

```chart x="levels of lists, 20 items each" y="objects to load" ylog alt="With 20 items in each list, one level loads 20 objects, two levels 400, three 8,000 and four 160,000." h=250
bar "1" 20 g "20"
bar "2" 400 g "400"
bar "3" 8000 y "8,000"
bar "4" 160000 r "160,000"
```

Each bar is 20 times the one before (the scale is logarithmic, or you would see only the last). So a GraphQL server needs limits that REST gets for free: a maximum depth, a page size on each list, and a **price** for each query that is counted against the caller's budget. If all clients are your own, there is a stronger way: **trusted documents**. The queries are registered when the app is built, the app sends only a number, and nothing else is accepted.

**Third, caching.** `GET /menus/7` has an address, so browsers and [edges](@cdn) can keep it. A GraphQL query usually travels as a POST to `/graphql`, and nobody on the way can tell what it is. Registered queries sent by GET bring part of this back.

**Fourth, errors.** Since one answer can be half good, GraphQL often says `200` and puts the failures into a list beside the data. Your monitoring must learn to look inside.

## Which one, where? | the choice | outside REST, inside gRPC, many screens GraphQL

::: trade REST, gRPC or GraphQL?
- REST with JSON | everyone can call it, read it, cache it and test it from a terminal | too much or too little in an answer, the contract is only as good as your documentation (write OpenAPI) | public APIs, partners, simple products
- gRPC | small, fast to parse, typed on both sides, streams, deadlines | browsers cannot speak it directly, not readable, needs an L7 balancer | services inside, calling each other thousands of times a second
- GraphQL | each screen gets exactly its fields in one trip | N+1, cost limits, caching and errors are now your work | many different screens on one web of data
- A [BFF](@gateway) with REST or gRPC behind it | one tailored call for each screen, with ordinary caching | code to write for each new screen | few screens, and you own them
:::

```quad x="the server decides|the client decides" y="for people outside|for machines inside" alt="A map with two axes. REST stands where the server decides and people outside use it. gRPC where the server decides and machines inside use it. GraphQL where the client decides, near the outside. A BFF in the middle."
"REST" .16 .2 b
"gRPC" .2 .85 g
"GraphQL" .86 .32 v
"BFF" .5 .4 y
```

They live together well. In a system like Dabba a sensible picture is REST for partners, GraphQL or a BFF for the app, and gRPC between the services.

One more thing fits none of the three: *"tell me later"*. If the caller does not need the answer now, do not call at all. [Put the work in a queue](@queues).

::: gadbad The deadline that did not travel
The app waits at most 1 second. It calls the gateway, the gateway calls Orders, Orders calls Riders. Gadbad makes Riders slow: 5 seconds for each answer. After one second the customer sees "try again", and tries again. What do Orders and Riders do in the meantime?
---
They work on, for a customer who has already gone. After three tries there are three dead requests in every service, holding memory and connections, and the slow service gets **three times** its load.

The cure is to pass the remaining time along with the call: the gateway gives Orders 900 ms, Orders gives Riders 700 ms. When time is up, everyone stops, and Riders does not even begin work whose deadline has passed. In gRPC, deadlines and cancelling are part of the call. In some languages they are passed on by themselves, in others you must hand them over. With REST you have to invent a header and make everyone respect it.
:::

::: bhola A partner in another country
"A big office in Dubai wants to order lunches with their own program. They have one programmer and no time. Which door do we give them?" You have gRPC inside. What do you say?
---
REST with JSON, a good page of examples, and an OpenAPI file. The deciding fact is not speed (they order 200 lunches a day) but **their** effort: one programmer, unknown language, a terminal and a browser as tools. The door translates to gRPC inside. Choose a language for the listener, not for the speaker.
:::

::: draw Three ways to the same screen
The app shows one order with the dish's name and the rider's name. The order, the dish and the rider live in three services. Draw the messages between phone and server for REST, and for GraphQL. Count the trips over the slow line.
---
```seq alt="With REST the phone first fetches the order, then the dish and the rider at the same time: two rounds. With GraphQL it sends one query and the server asks the services inside: one round." still
actors: p "Phone" client, g "Server" gate, s "Services" app
note p,g: REST: 2 rounds on the slow line
p -> g: GET /orders/71
g --> p: dish 5, rider 9
par both at once
p -> g: GET /dishes/5
p -> g: GET /riders/9
end
g --> p: name + much more
g --> p: name + much more
note p,g: GraphQL: 1 round
p -> g: order 71: dish name, rider name
g -> s: order, then dish + rider
s --> g: all three
g --> p: exactly these fields
```
With gRPC it would look like GraphQL, **if** somebody wrote a call `GetOrderScreen`. GraphQL saves you from writing it. That is the whole difference, and also its price.
:::

::: quiz Which sentence is a good reason for GraphQL?
- [ ] It is faster than REST
- [ ] It makes caching at the edge simple
- [x] Ten different screens need different parts of the same connected data, and change often
---
A single REST call is no slower, and it is easier to cache. The gain is that new screens need no new calls on the server.
:::
