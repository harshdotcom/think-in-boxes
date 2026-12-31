---
title: "Who are you, and may you?"
key: Login and rights
lead: "Authentication finds out who somebody is. Authorisation decides what they may do. Two questions, two places, two kinds of mistakes, and one of them is behind many of the worst leaks."
hook: "At the entrance somebody checks who you are, once. At each door inside somebody looks at your band and decides again. A band opens some doors, never all."
links: "stateless: sessions and tokens are two answers to the question where the login is remembered; gateway: checks who you are, and leaves the second question to the services; threats: how these checks are attacked; proxy: a class that checks rights before it lets a call through; guardrails: an AI agent acts with somebody's rights, but whose"
terms: "authentication = finding out who somebody is; authorisation = deciding what they may do; password hash = a slow one-way mark of a password, stored in its place; token = a text that proves something and is sent with each request; JWT = JSON Web Token, readable claims with a signature; OAuth 2.0 = a way to let one program act for you at another without giving it your password; OpenID Connect = a layer on OAuth that says who logged in; RBAC = rights come from roles; ABAC = rights come from rules about attributes; IDOR = reaching other people's things by changing an id"
docs: "OAuth 2.0 security best current practice, RFC 9700 | https://rfc-editor.org/rfc/rfc9700.html; JSON Web Token best current practices, RFC 8725 | https://rfc-editor.org/rfc/rfc8725.html; OpenID Connect Core 1.0 | https://openid.net/specs/openid-connect-core-1_0-final.html; Password storage cheat sheet, OWASP | https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html"
---
```scene alt="At night Gate checks a card of a customer at the entrance. Behind are two doors. The door called My orders is open. The door called Kitchen has a lock."
const g=night({moon:240}); person(56,g,{i:3,look:'r',pose:'give',hold:'card'}); gate(166,g,{look:'l',mood:'calm',pose:'stand',say:'You are Asha.',sx:-6}); door(290,g,{open:1,label:'my orders'}); door(410,g,{label:'kitchen'}); lock(410,g-52); text(350,60,'...and what may you do?',{size:14,c:'y'});
```

::: why
A network carries bytes, not people. A request says "I am Asha", and so can anyone's. The server must be shown something that **only Asha has**: a password in her head, a phone in her hand, her finger. That check is slow and annoying, so nobody wants to repeat it at every click. After it the server hands out a *proof* that is quick to check, and the proof must be guarded like money.

And even when we know that it is Asha, we know nothing about whether **this** order is hers. The first question has the same answer all day. The second has another answer for every single thing.
:::

::: talk
gadbad grin: I am logged in. Quite honestly, as myself.
gate: Welcome.
gadbad: So I ask for /orders/70. And /orders/71. And /orders/72...
juhi shock: Those are not yours!
gadbad laugh: Nobody asked me that.
:::

## Prove it once | authentication | something you know, something you have, something you are

**Passwords** are the oldest proof and the worst. People use the same one everywhere, so a leak at a shop for shoes opens your site. Two rules for the side that keeps them. Never store a password, only a **slow hash** of it: a mark that can be computed from the password, but not back. And give every customer a random **salt**, so that two equal passwords have different marks.

```py run hl="salt = secrets.token_bytes(16) || hashlib.scrypt"
import hashlib
import hmac
import secrets


def mark(password: str, salt: bytes) -> bytes:
    raw = password.encode()
    cost = 2**14  # about 16 MB of memory for each try
    return hashlib.scrypt(raw, salt=salt, n=cost, r=8, p=5)


def store(password: str) -> tuple[bytes, bytes]:
    salt = secrets.token_bytes(16)
    return salt, mark(password, salt)


asha, ravi = store("paneer123"), store("paneer123")
print("same password, same mark?", asha[1] == ravi[1])
print("right:", hmac.compare_digest(mark("paneer123", asha[0]), asha[1]))
print("wrong:", hmac.compare_digest(mark("paneer124", asha[0]), asha[1]))
```

Slow and hungry for memory is what we want here: you compute it once per login, a thief must do it for each guess. OWASP recommends Argon2id first and scrypt with settings like these where it is missing.

A second factor (a code from an app, a key) helps when the password is stolen. **Passkeys** go further: the phone keeps a private key and signs a question from the site. There is no secret on your server that could leak, and nothing that a customer could type into a false page.

## Remember it cheaply | session or token | ask the shelf, or read the signature

After the login each request needs a quick proof. There are two families, and [you know the first](@stateless).

- A **session**: the cookie holds a random number. The server looks on the shelf to see who it is.
- A **signed token**, usually a **JWT**: the text itself says who it is and until when, and carries a signature. Any server with the key can check it, without asking anyone.

```cells alt="A JWT has three parts: header with algorithm and key id, payload with subject, issuer, audience, expiry and role, and the signature over both."
JWT | header {b} | . | payload {y} | . | signature {g}
says | alg, kid {b} | _ | iss sub aud exp {y} | _ | "not changed" {g}
> the first two parts are only packed (base64), not secret: anyone can read them
```

::: trade How do you remember a login?
- Session number, looked up on a shelf | thrown out **now** when you want, tiny cookie, nothing to read in it | a look for each request, and the shelf must live | websites, one company, anything with money
- Signed token (JWT) | checked anywhere without a look, good across many services | valid until it expires, even if stolen or if the customer was blocked | services among themselves, APIs, many regions
- Both: a short token (5 to 15 minutes) and a long-lived **refresh token** kept on a shelf | almost no looks, and an end within minutes | more moving parts, and the renewal must be right | apps on phones, large systems
:::

::: trap What goes wrong with JWTs
The standard has its own list of mistakes that really happened (RFC 8725). The ones to know:
- The server believes the header's `alg`. An attacker writes `none`, or turns a key pair into a shared secret and signs with your **public** key. Fix the algorithm on your side.
- Nobody checks `aud`, for whom the token was made. A token for the photo service then opens the payment service.
- A shared secret such as `dabba2026`. With one token in hand, an attacker can guess it at home, as fast as the computer allows.
- Private things in the payload. It is a postcard, not an envelope.
:::

## Let another program in, but not with my password | OAuth 2.0 | a code in the browser, the token behind it

*"Lunch Diary" wants to read your Dabba orders.* The old way was to give it your password. Then it can do everything, for ever. **OAuth 2.0** lets you say to Dabba itself: *this program may read my orders, nothing else, and I can take it back.*

```seq alt="The app sends the browser to the login server with a challenge. The customer logs in there and agrees. The browser comes back with a one-time code. The app exchanges the code and the verifier for an access token and calls the API."
actors: b "Browser" web, d "Lunch Diary" app, a "Dabba login" shield, o "Orders API" app
b -> d: connect with Dabba
d --> b: ask Dabba + challenge
b -> a: may it read my orders?
note b,a: Asha logs in here, and says yes
a --> b: go back, with code K
b -> d: code K
d -> a: code K + secret
a --> d: token, 10 minutes
d -> o: orders? + token
o --> d: orders, read only
```

Why the detour with a code, and not the token at once? Because everything that passes through a browser's address line can be seen: in the history, in logs, in other programs. The code is useless alone. To turn it into a token one needs the **secret behind the challenge**, which never passed through the address line. That trick is called **PKCE**. The security guide of 2025 (RFC 9700) demands it for apps that cannot keep a secret, and recommends it for all. It also forbids the form in which the program asks for your password itself, and wants the return address compared letter by letter.

OAuth says what a program **may**. It does not say who **is** there. For "Log in with ..." you need **OpenID Connect** on top: the login server also gives an **ID token**, a JWT made for *your* program, that says who logged in, where and when.

You do not write this yourself. Use a login service or a mature library. What you must understand is the picture, because the settings are yours.

## May this one do that, to this thing? | authorisation | ask at the thing, not only at the door

The most common serious mistake in APIs is short. The token is good, the customer is real, and the order is somebody else's:

```py run hl="order.customer == who.id"
from dataclasses import dataclass


@dataclass(frozen=True)
class User:
    id: int
    role: str
    kitchen: int | None = None


@dataclass(frozen=True)
class Order:
    id: int
    customer: int
    kitchen: int


def may_read(who: User, order: Order) -> bool:
    match who.role:
        case "support":
            return True
        case "cook":
            return order.kitchen == who.kitchen
        case "customer":
            return order.customer == who.id
    return False


order = Order(id=71, customer=42, kitchen=7)
people = {
    "Asha": User(42, "customer"),
    "Gadbad": User(66, "customer"),
    "cook of 7": User(5, "cook", kitchen=7),
    "cook of 8": User(6, "cook", kitchen=8),
    "a new role": User(9, "marketing"),
}
for name, who in people.items():
    print(f"{name:11} {'yes' if may_read(who, order) else 'no'}")
```

Without the marked line, Gadbad reads everybody's orders by counting upwards. It has a name, **IDOR**, and hard-to-guess ids are only a second wall, never the first. Look at the last line of the output as well: a role that nobody thought of gets *no*. The end of every such function is **no**.

::: trade How do you write down who may do what?
- Roles (**RBAC**): cook, rider, support | anyone understands it, simple to audit | cannot say "only *their* kitchen", and roles multiply: cook-pune-evening | rights inside a company
- Attributes (**ABAC**): a rule over person, thing, time, place | can say everything, one rule for a thousand cases | nobody can tell at a glance who may do what | hospitals, banks, many conditions
- Relations: "Asha is owner of order 71", "team A may view folder F" | sharing between people, folders in folders | one more system to ask, for every request | documents, drives, everything with a Share button
:::

Most systems begin with roles plus one question: *is it theirs?* Google described the third way in 2019: [Zanzibar](https://research.google/pubs/zanzibar-googles-consistent-global-authorization-system/) keeps trillions of such relations for its products, and answers more than 95 of 100 questions in under 10 milliseconds.

Where do you check? Both times. The [gateway](@gateway) asks "is this a valid login?", so that rubbish stays outside. The service that owns the order asks "is it theirs?", because only there is the answer known.

::: gadbad The rider who was dismissed
At noon a rider is dismissed for theft. Bhola blocks the account at 12:01. The rider's app has a JWT that is good for 24 hours. Gadbad smiles. What can the rider still do, and what do you change?
---
Everything, until tomorrow noon. The token says "rider, valid", the signature is right, and no server asks anybody. The word "blocked" stands in a table at which nobody looks.

```time unit=min max=60 alt="The first hour after blocking. With a token of 24 hours the rider stays inside for the whole hour and until tomorrow. With a short token access ends after at most 10 minutes. With a session it ends at once."
"Token, 24 hours" 0..60 "inside until tomorrow noon" r
"Token, 10 minutes" 0..10 "" y
10..60 "outside" g
"Session on a shelf" 0..60 "outside at the next request" g
```
- Make access tokens short, ten minutes, and renew them with a refresh token. At the renewal the server looks at the table. Now it is ten minutes at most.
- For the few actions that cannot wait (money, addresses of customers) look at the table each time, token or not.
- Or keep a small list of "blocked before their time" at every server. It stays short, because each entry may go when the token would have ended.
:::

::: bhola My brother-in-law's phone
"My brother-in-law looks after two of my kitchens. He should see the orders and change the menus there, but not the income. And only until March." Which model, and what do you store?
---
Not a new role `manager-without-money-until-march`. Store a **grant**: who (user 88), what (orders: read, menu: write), on which kitchens (7 and 9), until when (31 March), and who gave it (Bhola, today). The check asks: is there a grant that fits person, action, thing and time? The date means that nobody has to remember to take it away. And the last column answers the question that always comes later: *who allowed that?*
:::

::: draw Two questions on the way
Draw a request "cancel order 71" from the phone to the database. Mark where each question is asked: *is the token real?*, *is it still good?*, *may customers cancel?*, *is it this customer's order?*, *is it still possible?* And write the status code for each "no".
---
```flow alt="The gateway checks the signature and expiry, answering 401. The order service checks the role, 403, the owner, 404, and the state, 409. Then the order is cancelled."
a: start "Cancel 71" @0,0
b: ask "Real token,\nin time?" @1,0
c: ask "May customers\ncancel?" @2,0
d: ask "Their\norder?" @3,0
e: ask "Not yet\ncooked?" @4,0
f: ok "Cancelled" @4,2.6
w: err "401" "at the gateway" @1,1.4
x: err "403" "no such right" @2,1.4
y: err "404" "not: 403" @3,1.4
z: err "409" "too late" @3,2.6
a -> b
b -> c "yes"
c -> d "yes"
d -> e "yes"
b -> w "no"
c -> x "no"
d -> y "no"
e -> f "yes"
e -> z "no" {from=l to=r mid=0}
```
Why 404 for somebody else's order, and not 403? Because 403 says "it exists". Whoever counts through the numbers would learn how many orders you have.
:::

::: quiz A customer changes `/orders/71` to `/orders/72` in the address and sees the order of a stranger. What was missing?
- [ ] A stronger password rule
- [ ] A longer signature on the token
- [ ] Random ids in place of numbers
- [x] A check in the order service that order 72 belongs to this customer
---
The customer was correctly logged in, so authentication did its work. Random ids make guessing harder, but a link that is passed on would still open the order. Only the question "is it theirs?" closes the hole.
:::
