---
title: "Connections: TCP, TLS and three kinds of HTTP"
key: Connections
lead: "Before your server hears one word, the two machines greet each other, agree on a secret and check a name. Each greeting costs a full trip there and back. Learn to count those trips, because no faster server can take them away."
hook: "Before the first real word, they shout hello across the river. Each shout and its answer is one round trip, and a stronger voice does not make the river narrower."
links: "latency: a round trip is distance, and distance has a floor; dns: the trip before these trips; cdn: moves the greeting close to the customer; idempotency: what makes a repeated request harmless; realtime: connections that stay open for hours"
terms: "round trip = one message there and its answer back; handshake = the greeting that two machines exchange before the first real data; TCP = delivers a stream of bytes complete and in order; TLS = keeps the bytes private and proves who the server is; QUIC = a transport on UDP that joins the greetings of TCP and TLS and keeps many streams apart; head-of-line blocking = everything behind the first one has to wait; multiplexing = many requests mixed on one connection; connection pool = open connections kept ready to be used again"
docs: "The TLS protocol version 1.3, RFC 9846 (2026, replaces RFC 8446) | https://www.rfc-editor.org/rfc/rfc9846.html; HTTP/3, RFC 9114 | https://rfc-editor.org/rfc/rfc9114.html; QUIC, RFC 9000 | https://rfc-editor.org/rfc/rfc9000.html; TCP's initial window, RFC 6928 | https://www.rfc-editor.org/rfc/rfc6928"
---
```scene alt="A wide river at night. On the left bank a customer shouts hello. On the right bank Hands, a small green server, shouts hello back. Between them only water."
const g=night({moon:250}); path('M118 270 L150 226 H338 L370 270 Z',{fill:'b'}); line(175,240,225,240,{c:'soft'}); line(250,252,320,252,{c:'soft'}); person(62,g,{i:4,look:'r',pose:'wave',say:'Hello?'}); hands(415,g,{n:1,look:'l',mood:'happy',pose:'wave',say:'Hello! You?'}); arrow([130,120],[330,120],{dash:1,c:'soft'}); arrow([330,146],[130,146],{dash:1,c:'soft'});
```

::: why
The network makes one promise only: it will *try* to carry a small packet. Packets can be lost, arrive twice, arrive in the wrong order, and be read by everyone on the way. A payment needs more than that: every byte, in order, unread, from the right shop.

Those promises cannot be bought from the network. The two ends must build them **by talking to each other first**, and talk costs time: at best one trip there and back, and a trip cannot be faster than light in glass. So the design question of this lesson is not "how fast is the server" but "how many times must we cross before the first useful byte".
:::

::: talk
bhola: The page needs one second. Buy a bigger server!
juhi: The server needs 20 milliseconds. The rest is saying hello.
bhola shock: To whom?
juhi: To every phone. Three times. Across the country.
:::

## TCP: every byte, in order | TCP | one trip to agree, then bytes in order

**TCP** gives each byte a number. The receiver says which bytes have arrived, the sender repeats what is missing, and the program at the end sees one clean stream. To begin, both sides must tell each other where their numbers start. That is the **three-way handshake**: SYN, SYN-ACK, ACK. It costs one round trip, because data can travel together with the third message.

TCP has a second habit that costs trips. It does not know how much the road can carry, so it starts carefully: about ten packets, at most 14,600 bytes (RFC 6928). Each round of confirmations roughly doubles the amount, until packets are lost or the road is full. This is called **slow start**.

```py run hl="window *= 2"
def rounds(size: int, window: int = 14_600) -> int:
    sent = trips = 0
    while sent < size:
        sent += window
        window *= 2
        trips += 1
    return trips


for name, size in [
    ("price list", 14_000),
    ("menu page", 100_000),
    ("photo", 1_000_000),
]:
    print(f"{name:10} {size:>9,} bytes: {rounds(size)} round trips")
```

This is a model with no loss and a wide road, so it is the friendly case. It explains two things people see and do not understand: a page under 14 KB feels different from one of 100 KB, and a **new** connection is slow even on a fast line.

## TLS: nobody listens, nobody lies | TLS | private, unchanged, and really this shop

**TLS** is the S in HTTPS. It gives three promises: nobody on the way can read the bytes, nobody can change them unseen, and the other side really is `dabba.example`. The third is the job of the **certificate**: a small document that says "this public key belongs to this name", signed by an authority that your phone already trusts. The server then signs the greeting with the matching private key. A thief can copy the certificate, but not that signature.

```seq alt="Phone and server exchange SYN and SYN-ACK, then ClientHello and ServerHello with certificate, then the request and the answer. Three round trips in total."
actors: p "Phone" client, s "Gate" gate
p -> s: SYN: my bytes start at 1000
s --> p: SYN-ACK: mine start at 7000
note p,s: one round trip, TCP is ready
p -> s: ClientHello + my half of the secret
s --> p: my half + certificate + signature
note p,s: two round trips, TLS is ready
p -> s: GET /menus/7 (encrypted)
s --> p: the menu
note p,s: three round trips, the first useful byte
```

The older TLS 1.2 needed two round trips for a full greeting. TLS 1.3 needs one, because the phone sends its half of the secret at once, and does not first ask which kind the server likes.

A phone that has been here before can go further. With **0-RTT** it puts its request into the very first message, encrypted with a key from last time. (Over TCP, the TCP greeting still comes first. With QUIC nothing does.)

::: trap 0-RTT and the order that is placed twice
The TLS standard says plainly that data sent in 0-RTT has weaker protection: somebody who records the packet can **send it again**, and the server cannot be sure to notice. For `GET /menus/7` that is harmless. For `POST /orders` it is a second lunch on the bill. So allow 0-RTT only for requests that may safely happen twice.
:::

## Count the trips | first byte | trips × distance + work

Suppose the round trip is 80 ms and the server works for 20 ms (assumptions, like a customer some thousand kilometres away on mobile data). The name is already known.

```time unit=ms max=360 alt="Four rows. With TCP and TLS 1.2 the answer comes after 340 milliseconds. With TLS 1.3 after 260. With QUIC after 180. With a connection that is already open after 100."
"TCP + TLS 1.2" 0..80 "TCP" b
80..240 "TLS, two trips" v
240..340 "the request" g
"TCP + TLS 1.3" 0..80 "TCP" b
80..160 "TLS" v
160..260 "the request" g
"QUIC" 0..80 "both at once" y
80..180 "the request" g
"Already open" 0..100 "the request" g
```

The formula is worth keeping in your head: **time to first byte = round trips × distance + work**. Make the server twice as fast and you save 10 ms. Save one trip and you save 80.

There are only three ways to pay less:

1. **Fewer trips**: TLS 1.3, QUIC, resumption.
2. **Shorter trips**: greet the customer nearby, at an [edge](@cdn).
3. **No greeting at all**: keep the connection open and use it again.

::: predict A greeter in the customer's city
The origin is 100 ms away (round trip). You put a small server in the customer's city, 10 ms away, which keeps a warm connection to the origin. The origin's own work takes no time. TCP and TLS 1.3 as before. How long until the first byte, with and without the greeter?
---
Without it: 3 trips × 100 = **300 ms**.

With it: the two greetings happen in the city, 2 × 10 = 20 ms. The request goes to the city and on to the origin over the warm connection, 10 + 100 = 110 ms. Together **130 ms**, although the data is no nearer than before. This is why a CDN helps even for answers that it may not keep.
:::

## Three kinds of HTTP | HTTP/1.1, 2, 3 | one at a time, mixed, truly apart

HTTP is the language that is spoken *over* the connection: a method, a path, headers, a body. Methods and status codes mean the same in all three versions. What changed is how requests share the road.

- **HTTP/1.1**: one question at a time on a connection. The next one waits for the answer. Browsers open several connections to one host to get round that, each with its own greeting and its own slow start.
- **HTTP/2**: one connection, many numbered **streams**, cut into small frames and mixed (**multiplexing**). Repeated headers are compressed. The waiting line in HTTP is gone, but there is still one TCP underneath.
- **HTTP/3**: the same idea on **QUIC**, which runs on UDP and knows about the streams itself.

Now let one packet get lost, and look at who has to wait:

```cells alt="Two rows of packets. A packet of the photo is lost. Over TCP the two packets behind it, price and menu, have to wait. Over QUIC they are delivered and only the photo waits."
HTTP/2 on TCP | menu {g} | photo {g} | photo lost {r} | price waits {v} | menu waits {v}
HTTP/3 on QUIC | menu {g} | photo {g} | photo lost {r} | price {g} | menu {g}
> TCP promises one stream in order, so it must hold back everything behind the hole
```

TCP does not know that price and menu have nothing to do with the photo. It has promised *one* ordered stream, and keeps its promise. This is **head-of-line blocking**, and HTTP/2 cannot repair it from above. QUIC keeps an order for each stream, so only the photo waits.

| | HTTP/1.1 | HTTP/2 | HTTP/3 |
| --- | --- | --- | --- |
| Runs on | TCP | TCP | QUIC, over UDP |
| Round trips before the request (TLS 1.3) | 2 | 2 | 1 |
| Requests at the same time on one connection | 1 | many | many |
| One lost packet stops | that connection | **all** streams | its own stream |
| Survives a change of network | no | no | yes |
| Encrypted | if you want | in browsers always | always |

::: trade Which one do you switch on?
- HTTP/1.1 | every tool and every library speaks it, readable with your eyes | many connections or much waiting | small internal services, debugging
- HTTP/2 | one warm connection carries everything, needed by [gRPC](@rpc-graphql) | one lost packet stops all, long-lived connections are harder to share out | between servers, where packets are rarely lost
- HTTP/3 | faster start, calm on bad radio | some networks block UDP, so TCP must stay as a way back, and it usually costs more processor time | phones and browsers at the outer edge
:::

You do not have to choose one for all. A usual picture: HTTP/3 and HTTP/2 between phone and edge, HTTP/2 or 1.1 inside. A server announces HTTP/3 with a header (`Alt-Svc`) in an ordinary answer, and the browser tries it next time. A record in [DNS](@dns) (type `HTTPS`) can announce it even before the first visit.

::: gadbad The customer walks out of the house
A customer is paying. At that moment the phone leaves the Wi-Fi and moves to mobile data, so its IP address changes. What happens to the request over TCP, and what over QUIC?
---
For TCP a connection **is** its four numbers: two addresses and two ports. With a new address it is another connection, so the old one is dead. The app sees a timeout or an error and does not know whether the payment went through. It must greet again and ask again, which is safe only if you prepared for it with [idempotency](@idempotency).

QUIC gives a connection an **ID** of its own, so packets from a new address can continue the old conversation. That is called connection migration. It repairs the walk through the door. It does not repair a tunnel, so you need idempotency in both cases.
:::

## Do not say goodbye | reuse | an open connection has already paid

The cheapest greeting is the one you do not repeat. Inside your own system this matters most: a service that opens a new TLS connection to the database for each request pays the full price thousands of times a second, on both sides. So every serious client keeps a **connection pool**: some open connections, lent out for one request and given back.

```state alt="A connection in a pool goes from closed to idle by a greeting, to busy when it is borrowed, back to idle, and to closed when it was idle too long or broken."
[*] @0,0
closed: state "Closed" @1,0
idle: state "Idle" "in the pool" @3,0
busy: state "Busy" "one request" @3,1.4
[*] -> closed
closed -> idle "greet"
idle -> busy "borrow" {from=r to=r}
busy -> idle "give back" {from=l to=l}
idle -> closed "idle too long" {from=t to=t}
busy -> closed "broken" {hv}
```

The size of the pool is a limit too: if all are busy, the next one waits in line, and you know from [queueing](@queueing) what a line does.

::: trap Who hangs up first?
Both sides close connections that were idle for some time. If the server hangs up after 60 seconds and the client believes it is good for 75, then now and then the client sends a request into a line that is being closed, and gets an error that nobody can reproduce. The rule: the side that **sends** requests should give up first. So the server's idle limit must be longer than that of the balancer or client in front of it.
:::

::: draw Three doors
Take paper and three vertical pairs of lines, phone and server. Draw the messages until the first byte of the menu for (1) TCP with TLS 1.3, (2) QUIC on a first visit, (3) QUIC with 0-RTT. Then write the number of round trips under each.
---
```seq alt="With QUIC on a first visit one round trip sets up transport and encryption and the second carries the request. With 0-RTT the request travels in the first packet." still
actors: p "Phone" client, s "Edge" gate
note p,s: QUIC, first visit: 2 trips
p -> s: hello + my half of the secret
s --> p: my half + certificate
p -> s: GET /menus/7
s --> p: the menu
note p,s: QUIC with 0-RTT: 1 trip
p -> s: hello + GET /menus/7
s --> p: my half + the menu
```
The first one is the drawing from above, with 3. Each step removes a trip by saying two things in one breath. After 0-RTT there is nothing left to remove, only distance.
:::

::: quiz A customer is 80 ms away. The server answers in 40 ms. The browser opens a new connection with TCP and TLS 1.3, and already knows that the server also speaks HTTP/3. Which change saves most before the first byte?
- [ ] Making the server twice as fast
- [ ] Moving from HTTP/1.1 to HTTP/2
- [x] Moving to HTTP/3
---
The faster server saves 20 ms. HTTP/2 uses the same TCP and TLS greetings, so the first byte comes no sooner. QUIC joins the two greetings and saves one whole trip: 80 ms.
:::
