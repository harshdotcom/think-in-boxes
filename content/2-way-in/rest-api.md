---
title: "REST: things with addresses, and few verbs"
key: REST API
lead: "An API is a promise to people you will never meet. REST keeps the promise small: every thing has an address, there are only a handful of verbs, and three digits say how it went."
hook: "Every thing has its place and its label, and there are only a few verbs. Whoever has learned one shelf can use them all."
links: "rpc-graphql: two other ways to speak, and when they are better; idempotency: how to repeat a POST safely; indexes: why the next page is quick with a cursor; cdn: a GET can be copied near the customer, a POST cannot; error-design: the same questions about failure, inside one program"
terms: "API = the calls that a system offers to other programs, and what it promises about them; REST = a style of API made of things with addresses and the standard verbs of HTTP; resource = a thing that has an address, like one order; idempotent = doing it twice leaves the same state as doing it once; safe method = a method that only looks and changes nothing; cursor = a mark that says where the next page begins; optimistic locking = change it only if it is still the version I saw"
docs: "HTTP request methods, MDN | https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Methods; Problem details for HTTP APIs, RFC 9457 | https://rfc-editor.org/rfc/rfc9457.html; Pagination, Google AIP-158 | https://google.aip.dev/158; APIs as infrastructure: versioning at Stripe, 2017 | https://stripe.com/blog/api-versioning"
---
```scene alt="At night Juhi stands beside a shelf whose compartments carry the labels orders 71, orders 72, menus 7 and riders 9. A partner on the other side says: GET, orders 71."
const g=night({moon:40}); box(150,66,180,132,'',{fill:'steel'}); box(160,76,76,52,'menus\n/7',{fill:'b',size:15}); box(244,76,76,52,'orders\n/71',{fill:'y',size:15}); box(160,136,76,52,'riders\n/9',{fill:'g',size:15}); box(244,136,76,52,'orders\n/72',{fill:'y',size:15}); juhi(92,g,{look:'r',pose:'point',mood:'happy'}); person(404,g,{i:3,look:'l',pose:'stand',say:'GET /orders/71',sx:4});
```

::: why
Inside one program you can rename a function on Monday, and by evening every caller is changed. Across a network you cannot. The app on a customer's phone was installed two years ago. The partner's programmer has left. **You will never be able to change both sides at the same moment.**

So what you publish, stays. That makes two things valuable: a contract that people can guess without asking, and one that can grow without breaking those who do not grow with it. HTTP has already agreed with the whole world on addresses, verbs, answers and caching. REST means using those agreements, and not inventing your own.
:::

::: talk
bhola: Our partner needs "getOrder". And "cancelOrder". And "getOrderWithRider".
juhi: And next month "getOrderWithRiderButNotPrice"?
bhola: How do you know?
juhi: Because actions never end. Things do.
:::

## Things, not actions | resources | nouns in the address, verbs in the method

A **resource** is a thing with an address. Collections have a plural name, one member has its id behind it, and what belongs to it comes after that.

| Wish | Written as an action | Written as a thing |
| --- | --- | --- |
| see an order | `POST /getOrder?id=71` | `GET /orders/71` |
| a customer's orders | `POST /listOrdersForUser` | `GET /orders?customer=42` |
| place an order | `POST /createOrder` | `POST /orders` |
| new address | `POST /updateAddress` | `PATCH /orders/71` |
| the rider's place | `POST /getRiderLocation` | `GET /orders/71/rider` |

What about wishes that really are actions, like cancelling? Look for the thing that comes into being. A cancellation has a time, a reason and perhaps a refund. So it is a thing: `POST /orders/71/cancellation`. If you find none, an honest `POST /orders/71:recook` is better than a twisted noun.

Two levels are enough. `/cities/3/kitchens/7/menus/12/dishes/5` forces everyone to know the whole family. If a dish has its own id, `/dishes/5` will do.

## What each verb promises | methods | GET looks, PUT and DELETE may repeat, POST may not

The verb is more than a word. Machines between you and the customer (browsers, proxies, [edges](@cdn), client libraries) read it, and act on it **without asking you**.

| Method | Means | Safe: changes nothing | Idempotent: may be repeated |
| --- | --- | --- | --- |
| **GET** | give me this | yes | yes |
| **PUT** | make it be like this, whole | no | yes |
| **DELETE** | make it be gone | no | yes |
| **PATCH** | change these parts | no | not promised |
| **POST** | here is something, deal with it | no | **no** |

A browser may load a GET in advance, before the customer has clicked. A proxy may repeat a PUT if the line breaks. So `GET /orders/71/delete` is not ugly, it is dangerous: the first machine that follows all links will empty your shop.

And a repeated `DELETE /orders/71`? The first says 204, the second 404. It is still idempotent, because the word speaks about the **state of the world**, not about the answer. The order is gone, both times.

## Three digits that decide what happens next | status codes | 4xx: change it; 5xx: try later

```flow alt="Reading an answer: did it work? If yes 2xx. If not, whose fault is it? The caller's: 4xx, do not repeat it unchanged. Ours: 5xx, try again later if it is safe." gx=70
a: start "The answer" @0,0
b: ask "Did it work?" @1,0
ok: ok "2xx" "200 201 202 204" @1,1.4
c: ask "Whose fault?" @2,0
d: err "4xx, the caller's" "change the request" @2,1.4
e: io "5xx, ours" "wait, then try again" @3,0
a -> b
b -> ok "yes"
b -> c "no"
c -> d "yours"
c -> e "ours"
```

The codes worth knowing by heart, because callers **do** something different for each:

- **201 Created** with `Location: /orders/71`. **202 Accepted**: I have it, the work comes later, look here. **204**: done, nothing to say.
- **400** I cannot read this. **401** I do not know who you are. **403** I know you, and no. **404** not here (or: you should not even learn that it is here).
- **409 Conflict**: it does not fit the present state, for example cancelling a lunch that is already eaten. **412**: it has changed since you looked. **422**: readable, but the content makes no sense.
- **429** too many requests, wait. **503** overloaded, wait. Both may carry `Retry-After`.

A code is for machines. People need words, and programs need something finer than 409. For this there is a standard shape, RFC 9457:

```http
POST /orders/71/cancellation HTTP/1.1

HTTP/1.1 409 Conflict
Content-Type: application/problem+json

{
  "type": "https://dabba.example/problems/already-cooking",
  "title": "The kitchen has started",
  "status": 409,
  "detail": "Order 71 went to the stove at 12:04.",
  "instance": "/orders/71/cancellation",
  "refund_possible": 60
}
```

Programs decide by `type`, never by reading `detail`, so that you may correct the sentence without breaking anyone. And no stack trace: the standard itself warns that it tells attackers how you are built.

::: trap 200 OK, with an error inside
`HTTP/1.1 200 OK` and in the body `{"success": false}`. Now the edge keeps the error for a minute, the monitoring shows a green day, and the client library never tries again. Everything that stands between you and the caller reads the three digits, and only them.
:::

## A list has no end | the cursor | not page 7, but: after this one

`GET /orders` is harmless with 40 orders a day. With four million it is a way to kill the database. So every list has a limit, from the **first day**: adding it later breaks callers who believed that they got everything.

The obvious way is `?page=2`, which becomes `OFFSET`. Look what happens when an order arrives while somebody turns the page:

```sql run file=orders.sql quiet
create table orders (id int primary key, at timestamptz not null);
insert into orders
select n, timestamptz '2026-12-31 12:00+05:30' + n * interval '1 minute'
from generate_series(1, 6) n;
```

```sql run with=orders.sql
select 'page 1' as what, array_agg(id) as ids from
  (select id from orders order by at desc, id desc limit 3) p;

insert into orders values (7, '2026-12-31 12:07+05:30');

select 'page 2, offset 3' as what, array_agg(id) as ids from
  (select id from orders order by at desc, id desc limit 3 offset 3) p;

select 'after order 4' as what, array_agg(id) as ids from
  (select id from orders
   where (at, id) < (timestamptz '2026-12-31 12:04+05:30', 4)
   order by at desc, id desc limit 3) p;
```

With the offset, order 4 appears on both pages, because everything moved down by one place. When orders disappear, the opposite happens: one is never shown. The second way does not count places. It says **after this one**, and that stays true whatever happens at the top.

It is quicker too. For `OFFSET 100000` PostgreSQL has to compute 100,000 rows and throw them away. With "after", an [index](@indexes) leads straight to the spot.

The `id` in the comparison is not decoration. Two orders can have the same time. Without a second, unique column the border between two pages runs through the middle of a tie, and one of the two gets lost.

```http
GET /orders?customer=42&status=delivered&sort=-at&limit=50 HTTP/1.1

HTTP/1.1 200 OK

{
  "items": [],
  "next": "/orders?customer=42&status=delivered&sort=-at&limit=50&after=Qx7fT2kV..."
}
```

The **cursor** is the time and id of the last row, encrypted so that nobody outside can read it. Base64 alone hides nothing. Google's API rules insist on this: if people can read the token, they will build their own, and you can never change it. Filters are plain query parameters. Offer only those for which you have an index, and cut `limit=1000000` down to your maximum.

::: trade How do you give out a long list?
- Page and offset | jump to page 37, count of all pages | doubles and gaps while the list changes, slow at the end | small lists that rarely change, tables for staff
- Cursor | right while things change, equally fast on every page | only forward, no "page 37 of 90" | feeds, histories, anything large
- An export, prepared in the background | the whole, consistent | somebody waits, a file to keep | partners who want everything each night
:::

## Growing without breaking | versioning | add freely, never take away

What may you change without telling anybody? **Add** an address, add an optional parameter, add a field to an answer. What breaks people: removing or renaming a field, changing its type, making something required, giving an old value a new meaning. This works only if callers ignore what they do not know, so write that into your guide.

For the rest you need versions.

::: trade Where does the version stand?
- In the path: `/v2/orders` | seen at once, trivial to route and to test | a big jump for everybody, and both versions must run for years | most public APIs
- In a header | addresses stay the same | invisible in logs and links, a cache must know about it | few, careful clients
- A date for each customer | small steps, everyone moves when they like | you keep a translator for every old date | your API **is** your product
:::

Stripe does the last. A new account is tied to the version of the day of its first call. Inside, the code knows only the newest form, and small modules translate the answer back, step by step, to the date of the customer. Stripe wrote in 2017 that every version since 2011 still worked.

::: gadbad Two tablets, one menu
Bhola opens dish 5 on his tablet: paneer, ₹120, *available*. His cook opens it on another. The cook marks it *sold out* and saves. Then Bhola, whose screen still shows the old state, changes the price to 140 and saves the whole dish with PUT. What do customers see?
---
Paneer for ₹140, **available**. Bhola's PUT carried the old "available" with it, and the cook's change is lost without any error. This is called a *lost update*.

The cure is in HTTP. Every answer carries an `ETag`, the mark of the version. Whoever saves must say which version they looked at:

```seq alt="The cook saves with If-Match v8 and gets v9. Bhola saves with If-Match v8 and gets 412. He reads again, sees sold out, and saves with v9." still
actors: b "Bhola" client, a "Menu service" app, c "Cook" client
b -> a: GET /dishes/5
a --> b: available, ETag v8
c -> a: PUT sold out, If-Match v8
a --> c: 200, now v9
b -> a: PUT ₹140, If-Match v8
a --> b: 412: it has changed
b -> a: GET /dishes/5
a --> b: sold out, ETag v9
b -> a: PUT ₹140 sold out, If-Match v9
a --> b: 200, now v10
```
Nobody was locked out, and nothing was lost. This is **optimistic locking**: hope for the best, and check at the end. `PATCH {"price": 140}` would also have helped here, because it carries only what Bhola meant.
:::

::: bhola Cancel, but only part of it
"Customers want to cancel *one* dish of an order. And they want to see what they get back before they decide." Which calls do you add? Nothing old may break.
---
Ask first without doing: `POST /orders/71/cancellation-quotes` with `{"items": [2]}` gives `{"refund": 90, "valid_until": "12:10"}`. Then `POST /orders/71/cancellations` with the same items and the quote's id. The old `/cancellation` for the whole order stays, and inside it is now a cancellation of all items. Both new calls are POST, so give them an [idempotency key](@idempotency): a finger that taps twice must not get two refunds.
:::

::: draw The map of addresses
Draw the tree of addresses for Dabba's public API: kitchens and their menus, orders with items, the rider of an order, a customer's saved places. Write on each branch which verbs you allow. Leave out what a stranger should not reach.
---
```tree alt="The API splits into kitchens, orders and me. Kitchens have a menu. Orders have items, a cancellation and a rider. Me has places."
/ {n}
  kitchens : GET {b}
    kitchens/7/menu : GET {b}
  orders : GET, POST {g}
    /71/items : GET {g}
    /71/cancellation : POST {g}
    /71/rider : GET {g}
  me {y}
    me/places : GET, POST {y}
```
`/me` is a small trick: the address does not contain the customer's number, so nobody can try the number next to it. And there is no `/riders`: a customer may see the rider of *their* order, never the list of all.
:::

::: quiz A client sends `POST /orders`, and the line breaks before the answer comes. What may its HTTP library do by itself?
- [ ] Send it again, as with every request
- [x] Nothing: it does not know whether the order exists, and POST may not be repeated blindly
- [ ] Turn it into a GET
---
GET, PUT and DELETE promise that a repetition does no harm. POST promises nothing. The way out is to make this POST repeatable yourself, with a key that names the wish.
:::
