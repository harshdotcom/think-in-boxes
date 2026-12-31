---
title: "Real time: when the server speaks first"
key: Real time
lead: "HTTP lets the customer ask and the server answer. But who tells the customer that the rider has arrived? Four ways to turn the direction round, and what a hundred thousand open lines cost."
hook: "One way is to call again and again: is it there yet? The other is to leave the line open and be told once, when it is true."
links: "connections: an open connection is what we pay for here; load-balancing: a line that stays open cannot be moved to a freer server; queues: the messages travel inside before they reach the line; fan-out: one event, a million listeners; d-chat: the full design of a chat"
terms: "polling = asking again after a fixed time; long polling = the server keeps the question until it has something to say; SSE = server-sent events, one answer that never ends and carries one message after the other; WebSocket = a connection on which both sides may speak at any time; WebRTC = browsers sending sound, video and data directly to each other; presence = knowing who is online; heartbeat = a tiny message that says: still here; reconnect storm = everybody calling back in the same second"
docs: "Server-sent events, HTML standard | https://html.spec.whatwg.org/multipage/server-sent-events.html; The WebSocket protocol, RFC 6455 | https://rfc-editor.org/rfc/rfc6455.html; Best practices for long polling and streaming, RFC 6202 | https://www.rfc-editor.org/rfc/rfc6202.html; Real-time messaging at Slack, 2023 | https://slack.engineering/real-time-messaging/"
---
```scene alt="On the left a customer calls again and again: there yet, there yet, and a tired server says no. On the right a customer sits calmly with an open line to a server, which says: he is at the door."
const g=night({moon:236}); person(46,g,{i:4,look:'r',mood:'worried',pose:'wave',say:'There yet?\nThere yet?'}); hands(150,g,{look:'l',mood:'dizzy',say:'No. No. No.',sx:14}); line(236,60,236,g,{c:'soft',dash:1}); person(432,g,{i:2,look:'l',mood:'happy',pose:'hold'}); hands(300,g,{look:'r',mood:'happy',say:'He is at the door!',sx:20}); cable([326,g-34],[412,g-40]);
```

::: why
A phone can be reached only through a connection that **it opened itself**. It sits behind a router of the home or the mobile network, usually has no address that the outside could reach, and changes its place all day. The server cannot call it.

So whoever wants to tell the phone something has two possibilities: wait until it asks, or keep a connection open that it opened earlier. The first costs **questions**, most of them for nothing. The second costs **memory of open lines**, and an open line is a promise tied to one machine. All methods in this lesson are a mixture of these two bills.
:::

::: talk
bhola: The customer must see the rider move!
juhi: How often must it be new?
bhola: Always!
juhi: A scooter goes 40 metres in five seconds. Is that new enough?
bhola think: ... Yes.
:::

## Ask again and again | polling | most questions are answered with: nothing new

The simplest way: the app asks every few seconds. No new technique, every balancer and cache understands it, and a lost answer heals with the next question.

Count before you smile at it. Say 200,000 customers look at the map at the peak (an assumption), and the app asks every 5 seconds:

- 200,000 / 5 = **40,000 questions a second**.
- An order changes its state perhaps 5 times in 40 minutes. In that time the app asks 480 times. **475 answers say "nothing new".**
- The news is on average 2.5 seconds old, at worst 5.

```chart x="seconds between two questions" y="questions a second, thousands" alt="A curve falls steeply. With 1 second between questions 200 thousand questions a second, with 5 seconds 40 thousand, with 30 seconds about 7 thousand." h=250 max=210
fn b 1..30: 200/x "200,000 customers"
at x 5 "40,000 a second"
```

Slower asking makes it cheap, and stale. For the *state of an order*, asking every 15 seconds is often a perfectly good answer. Do not build more until somebody needs more.

## Four ways to turn it round | the four | wait on the line, one way, both ways, direct

```seq alt="Long polling: the phone asks, the server waits until something happens, answers, and the phone asks again. SSE: one request, and the server sends many messages on it. WebSocket: a handshake, then both sides send whenever they like."
actors: p "Phone" client, s "Server" app
note p,s: Long polling
p -> s: anything new?
... the server waits, up to 30 s
s --> p: rider is near
p -> s: anything new?
note p,s: Server-sent events
p -> s: GET /orders/71/events
s ->> p: data: cooking
s ->> p: data: on the way
s ->> p: data: at the door
note p,s: WebSocket
p -> s: GET /chat, Upgrade: websocket
s --> p: 101 Switching Protocols
p ->> s: hello, where are you?
s ->> p: at the gate, 2 minutes
s ->> p: which floor?
```

**Long polling.** The server does not say "nothing new". It holds the question until it has an answer or until a time limit, then the phone asks again. RFC 6202 calls 30 seconds a safe limit, because boxes on the way cut off longer silence. It works everywhere. Each message costs a complete request, and a message that comes in the small gap between two questions must be kept somewhere.

**Server-sent events (SSE).** One ordinary GET whose answer never ends. Each message is a few lines of text. The browser calls back by itself when the line breaks, and sends the id of the last message it saw, so the server can continue there:

```http
GET /orders/71/events HTTP/1.1
Accept: text/event-stream
Last-Event-ID: 41

HTTP/1.1 200 OK
Content-Type: text/event-stream

id: 42
event: rider
data: {"lat": 19.017, "lng": 72.847, "minutes": 6}

: still here

id: 43
event: state
data: {"state": "at_the_door"}
```

It goes in one direction only. If the phone has something to say, it sends an ordinary POST.

**WebSocket.** It begins as an HTTP request with the wish to change the language. After `101 Switching Protocols` both sides send small frames whenever they like. The frame adds only 2 to 14 bytes, against hundreds for a request with headers. In exchange you leave the world of HTTP: no status codes, no caching, no automatic repetition. What a message means, whether it arrived, and what was missed while the line was down, you must invent yourself.

**WebRTC**, in one line: phones send voice and video *directly* to each other, usually over UDP where a late packet is better forgotten, and your server only helps them to find each other.

::: trade How does news reach the phone?
- Polling | nothing to build, survives everything | many empty questions, news as old as the interval | slow changes, small numbers, a first version
- Long polling | news at once, works through old boxes | a full request for each message, open requests | as a way back when nothing else gets through
- SSE | news at once, plain HTTP, resumes by itself | one direction, text only; over HTTP/1.1 a browser allows few connections to one site | progress, prices, notifications, the words of an [AI answer](@llm-serving)
- WebSocket | both directions, tiny messages | your own rules for everything, open lines tied to machines | chat, games, editing together
- [Push of the phone's maker](@d-notify) | reaches a sleeping phone | not guaranteed, no control over time | "your lunch is here" when the app is closed
:::

## A hundred thousand open lines | scaling | lines on gates, news through a middle

An open line is cheap when nothing happens: some memory for buffers and state. With 50 KB for each (an assumption, measure yours) 100,000 lines need 5 GB. So one machine can hold very many. The hard part is something else: **the line is on one particular machine, and the news arises on another**.

```arch alt="In three steps: one server holds all lines. Then several gates hold the lines, and the order service does not know which one. Then a middle layer passes news to the gates that have asked for it." gx=66
step "One server. It holds the lines and knows the news. Everything is simple, until it is full."
a*3: client "Customers" @0,1
s: app "Server" "lines and logic" @2,1 {till=1}
a <-> s {till=1}
step "Many gates hold the lines. Imran's position arrives at the order service. Which gate has the line of the customer who waits for it?"
g1: gate "Gate 1" "lines 1..100k" @1,0
g2: gate "Gate 2" "lines 100k.." @1,2
o: app "Order service" "has the news" @3,1
a <-> g1
a <-> g2
o ~> g1 "here?" {till=2}
o ~> g2 "or here?" {till=2}
step "A middle: when a line opens, its gate subscribes to 'order 71'. The service publishes to 'order 71' and never learns about lines."
m: topic "Middle" "who wants order 71?" @2,1
o -> m "publish"
g1 <-> m "subscribe"
g2 <-> m "subscribe"
```

The gates do nothing but hold lines. The logic sits in ordinary [stateless](@stateless) services, which you can replace at any time. The middle is a **publish and subscribe** system: Redis for small ones, special servers for large ones. Slack described its version in 2023: gateway servers hold the WebSockets near the users, channel servers each own a part of the channels by [consistent hashing](@consistent-hashing), and a message reaches people all over the world in half a second.

Three more things change when lines stay open:

- **Balancing.** A new gate stays empty, because the old lines stay where they are. A deploy must move people gently: tell the gate to stop taking new lines, and ask its clients one by one to call elsewhere (*draining*).
- **Silence.** A dead phone does not say goodbye. Both sides send a **heartbeat** every 15 to 30 seconds. It finds the dead, and keeps routers from closing a quiet line.
- **Slow listeners.** If one phone reads slowly, its messages pile up in the gate's memory. Give each line a small limit. When it is full, drop old positions (only the newest matters), or cut the line and let the phone catch up later.

::: gadbad Everybody calls back at once
100,000 phones hang on Gate 1. Gadbad pulls its plug. Every app is well written: when the line breaks, it calls back *immediately*. What happens to Gates 2, 3 and 4?
---
100,000 greetings with TLS in one second, on top of their own load. Each greeting costs much more than an open line. Gate 2 falls, its phones call back too, and now it is 200,000. One dead machine has taken all of them: a **reconnect storm**.

```py run hl="rng.uniform(0, spread)"
import random


def busiest_second(phones: int, spread: float) -> int:
    rng = random.Random(7)
    seconds = [0] * (int(spread) + 1)
    for _ in range(phones):
        seconds[int(rng.uniform(0, spread))] += 1
    return max(seconds)


for spread in (1, 30, 120):
    peak = busiest_second(100_000, spread)
    print(f"spread over {spread:>3} s: {peak:>7,} in the worst second")
```

The cure is one line in the app: wait a **random** time first, and longer after each failure. The WebSocket standard itself asks for this. It must be in the app **before** the bad day, because you cannot update 100,000 phones while they storm. And keep enough free room that the others can carry the lines of one lost gate.
:::

## What was missed? | catch up | the line is for speed, the store is for truth

::: trap The line as the only truth
"We sent it over the WebSocket, so the customer has it." No. The train went into a tunnel for nine seconds. The gate wrote into a dead line and noticed nothing. If the message existed only there, it is gone.
:::

So write first, then send. Every event gets a number and is stored. The line only says it **sooner**. After each break the phone tells the last number it knows, and receives what is missing. SSE has this built in (`Last-Event-ID`). For WebSockets you write it yourself.

```cells alt="The store has events 41 to 45. The phone received 41 and 42 over the line, was in a tunnel for 43 and 44, came back with the word last is 42, received 43 and 44 from the store and 45 over the line."
stored | 41 {o} | 42 {o} | 43 {o} | 44 {o} | 45 {o}
over the line | 41 {g} | 42 {g} | lost {r} | lost {r} | 45 {g}
after the tunnel | _ | _ | 43 {y} | 44 {y} | _
> "my last one is 42": the phone fetches what is missing, then listens again
```

For some news you can save the effort. Of 20 rider positions only the last matters: after a break, ask once for the present state and go on.

::: bhola The kitchen's bell
"The tablet in the kitchen must ring within two seconds when an order comes. In 20,000 kitchens. And no order may be overlooked, even if the Wi-Fi is bad!" Which way do you choose?
---
The news goes in one direction, so SSE is enough, and 20,000 open lines are few. But the important word is *overlooked*. So:
1. The order is stored with a number, then announced over the line.
2. The tablet **confirms** it with a POST, and only then does the order count as seen.
3. Independent of the line, the tablet asks every 30 seconds "what is open since number 812?". That is polling as a safety net: 20,000 / 30 ≈ 670 cheap questions a second.
4. If nobody has confirmed after a minute, a person is called.

The line gives the two seconds. The slow, dumb question gives the certainty.
:::

::: draw The moving scooter
100,000 riders send their position every 5 seconds. 200,000 customers watch *their* rider. Draw the way of one position from the scooter to the map. Write the number of messages a second on each arrow, and mark where a message may be thrown away.
---
```arch alt="Riders send 20,000 positions a second to the location service, which publishes them. The gates have subscribed only to the riders somebody watches, and send up to 40,000 a second to customers." gx=80
r: car "Riders" "100,000" @0,0
l*3: app "Location service" "keeps the last place" @1,0
m: topic "Middle" "one topic per rider" @2,0
g*3: gate "Gates" "open lines" @2,1.3
c: client "Customers" "200,000 lines" @0.4,1.3
r -> l "20,000/s"
l ~> m "20,000/s"
m ~> g "if watched"
g ~> c "up to 40,000/s"
```
100,000 / 5 = 20,000 come in. Each customer gets one every 5 seconds, 200,000 / 5 = 40,000 go out. You may throw away at two places: positions of riders whom nobody watches do not leave the middle, and at the gate a new position replaces an old one that has not been sent yet. And notice: nothing here was written to a database.
:::

::: quiz You show the progress of an order: about five changes in 40 minutes, only from server to phone. What do you build first?
- [x] Polling every 15 seconds or SSE, with the state in the store
- [ ] A WebSocket, because it is real time
- [ ] WebRTC, because it is direct
---
The news is rare and goes one way. Both simple ways are ordinary HTTP, and after a break the phone reads the state from the store. A WebSocket would work, and would bring its own rules for reconnecting, catching up and balancing, without any gain for the customer.
:::
