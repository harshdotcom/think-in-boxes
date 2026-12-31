---
title: "Cost: a design has a price tag"
key: Cost
lead: "Every arrow and every box in your drawing arrives as a line on a bill. Learn to read that bill before it is written, to divide it by the number of orders, and to know which line is worth your week."
hook: "The bill is as long as the kitchen, and Bhola reads only the last line. Juhi asks another question: how much is that for one lunch?"
links: "estimates: the same sums, now with a price behind each number; autoscaling: paying for lunch only at lunch; cdn: the cheapest byte is the one your servers never send; blob-storage: where the old photos lie; llm-numbers: a bill that grows with every word; services: every cut adds machines and traffic between them"
terms: "unit cost = the bill divided by the things you sell, such as rupees per order; egress = data that leaves the provider's network or crosses a paid border; on demand = machines by the second, without a promise, at the full price; commitment = a promise to pay for one or three years for a lower price, also called reserved or savings plan; spot = spare machines at a large discount that can be taken away at short notice; right-sizing = choosing the smallest machine that does the work with room to breathe; storage class = a shelf with its own price for keeping and for fetching; lifecycle rule = a rule that moves or deletes old files by itself; total cost of ownership = everything a thing costs, people included"
docs: "Measure unit costs, FinOps Foundation | https://www.finops.org/framework/capabilities/measure-unit-costs/; Amazon S3, decoded: the five prices behind one bucket, AWS Builder Center | https://builder.aws.com/content/3MsnWYkMSmEeop3AwJy5hOA2mPE/amazon-s-decoded-the-five-prices-behind-one-bucket; Best practices for EC2 Spot, AWS | https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-best-practices.html; Our cloud-exit savings, 37signals, 2024 | https://world.hey.com/dhh/our-cloud-exit-savings-will-now-top-ten-million-over-five-years-c7d9b5bd"
---
```scene alt="Bhola holds the beginning of a very long paper bill that runs across the ground to the right. Juhi stands on the right, holds up one lunch box and asks what one costs."
const g=night({moon:250}); bhola(74,g,{look:'r',mood:'shock',pose:'hold',say:'How long\nis this?'}); path('M112 '+(g-96)+' h64 v70 q0 16 16 16 h150 q12 0 12 12',{c:'ink'}); paper(112,g-104,66,86,5); box(178,g-22,150,20,'servers, traffic, logs ...',{fill:'paper',size:12.8,r:2}); dabba(372,g-58,{k:.8,code:'1'}); juhi(420,g,{look:'l',mood:'happy',pose:'hold',say:'And for one?'});
```

::: why
In your own cellar, a machine is paid for once, whether it works or sleeps. In a cloud, *everything* is a meter: a second of a processor, a gigabyte kept for a month, a gigabyte carried out of the house. That is a gift, because you pay nothing for what you do not use. And it is a trap, because every engineer can now sign bills by writing code.

So money becomes a property of the design, like speed. A system that is right, quick and always up, and costs more for each order than the order earns, is a **broken** system. It only takes longer to fall over.
:::

::: talk
bhola angry: 8.7 million rupees! For one month! Of *computers*!
juhi: For 120 million orders.
bhola: Is that much?
juhi happy: Now you are asking the right question.
:::

## What is on the bill | five lines | machines, databases, traffic out, storage, logs

Let us write the bill for ten cities before it comes. The prices are **round assumptions**, of the size that large providers ask in the USA, at ₹90 for a dollar. Yours will differ. What counts is the way.

```py run as=bill hl="per_order"
RUPEES = 90  # for one dollar, assumed
HOURS = 730  # in a month
orders = 4_000_000 * 30

lines = {  # dollars a month
    "servers": 240 * 0.20 * HOURS,  # 240 machines at $0.20 an hour
    "databases": 12 * 1.50 * HOURS,  # 12 large ones, copies included
    "traffic out": orders * 0.003 * 0.07,  # 3 MB for each order, $0.07 a GB
    "storage": 500_000 * 0.023,  # 500 TB of photos
    "logs": orders * 0.000_2 * 0.50,  # 200 kB for each order, $0.50 a GB
}
total = sum(lines.values())
for name, dollars in lines.items():
    millions = dollars * RUPEES / 1e6
    print(f"{name:<12} {millions:5.2f} million  {dollars / total:4.0%}")
print(f"{'all':<12} {total * RUPEES / 1e6:5.2f} million")
per_order = total * RUPEES / orders
print(f"for one order: {per_order * 100:.1f} paise")
```

```chart y="million rupees a month" h=230 alt="Bars for the five lines of the bill: servers 3.15, databases 1.18, traffic out 2.27, storage 1.03, logs 1.08 million rupees."
bar "Servers" 3.15 g
bar "Databases" 1.18 o
bar "Traffic out" 2.27 b
bar "Storage" 1.03 o
bar "Logs" 1.08 v
```

Look at the last bar. The *diary* of the system costs as much as its photos. In many companies the line for logs and metrics is the surprise of the year, because nobody ever decided on it. Every line of log was written by somebody who thought it was free.

## Rupees per order | unit cost | divide by what you sell, then judge

A bill that doubles is bad news, or the best news, depending on the orders. So divide. **Unit cost** is the bill for one thing that you sell. When the business grows and this number *falls*, all is well. When it rises, something in the design grows faster than the business.

```chart x="orders a day" y="rupees for one order" xlog ylog h=260 alt="Both axes are logarithmic. One kitchen with 40 orders a day pays 7.50 rupees for each order. A city with 40,000 pays 0.25. Ten cities with 4 million pay 0.073."
line g: 40,7.5 40000,.25 4000000,.073 "Dabba"
at x 40000 "one city"
```

One kitchen needs two machines and a database, even if nobody orders: about ₹9,000 a month, which is ₹7.50 for each of 1,200 orders. (An assumption, too.) With size, the basic load is shared. If your curve turns *up* again on the right, look for work that grows with the square: each customer compared with each other one, each service calling all others.

::: predict Each order also sends one text message, at ₹0.15. Which line of the bill is that?
---
120 million × ₹0.15 = **18 million rupees**, twice as much as all computers together. The provider's bill does not even show it, because it comes from another company. A push message through the app costs next to nothing. So the best saving of the year is not a better database. It is the question: *which customers have the app, and need no text message?* Before you make anything cheaper, write down **all** that an order costs: messages, map requests, payment fees, and every call to a language model.
:::

## Out is dear, in is free | egress | each border has a toll, so count what crosses it

Providers take your data for free, and charge when it leaves. Inside, too, there are borders.

```arch alt="Tolls on the arrows. In from the internet is free. Between zones about 2 cents for a gigabyte, between regions 2 cents, out to the customers 9 cents. From the store to the CDN is free." gx=92 gy=52
group "Zone 1" : a
group "Zone 2" : b
c: client "Customers" @0,0.6
n: cdn "CDN" @1,1.4
a: app "Orders" @2,0
b: app "Menu" @3,0
s: blob "Photos" @2,1.4
r: web "Another region" @3,1.4
c -> a "in: free" {from=t to=l}
a -> c "out: 9 cents" {hot from=b to=r}
a <-> b "2 cents" {hot}
s -> n "free"
n -> c "a contract" {from=l to=b}
s ~> r "2 cents" {hot}
```

(For one gigabyte, list prices of AWS in the USA, as their pages and Cloudflare's overview show them in 2026. Large amounts are cheaper, other regions dearer.)

::: predict Your services run in three zones, for safety. They send each other 200 MB a second on average. By chance, two of three calls go to another zone. What does that cost in a month?
---
0.2 GB × 2.6 million seconds = 520,000 GB. Two thirds cross a border: 347,000 GB × $0.02 = about **$6,900**, or 620,000 rupees a month, for a line that is in no drawing. The cure is a rule in the balancer: *prefer a copy in your own zone*, and go to another only when yours is sick. Do not take the zones away. They are there for [a bad day](@regions).
:::

What helps, in this order: send less (smaller pictures, compressed text, no fields that nobody reads), send from [the edge](@cdn), and stay in the zone. And keep it in mind when you choose a provider: data is easily carried in, and paid for when you leave. 500 TB at 5 to 9 cents are 25,000 to 45,000 dollars, only for the door. (Ask before you pay. Some providers waive this when you move away for good.)

## Old things to the cellar | storage classes | cheap to keep means dear to fetch

Yesterday's photo of a lunch is looked at. One from March is not. So there are shelves with different prices: warm shelves cost more to keep, cold ones cost more to *fetch*.

```chart x="how often all of it is read, in one month" y="dollars for 1 TB and month" xmax=2 max=36 h=250 alt="The normal shelf costs 23 dollars whatever you read. The infrequent shelf starts at 12.50 dollars and rises with reading. They cross at about one full read in a month."
fn b 0..2: 23 "normal shelf"
fn o 0..2: 12.5+10*x "for rare reading"
at x 1.05 "from here on, normal is cheaper"
```

The lines cross at about one full read in a month. Below that, the cold shelf wins. There are still colder ones, at a tenth of the price and less, from which you may wait hours for your file. Watch the small print: files below 128 kB are counted as 128 kB on such a shelf, and whoever deletes after a week pays for the full month, or for half a year.

Do not move things by hand. Write a **lifecycle rule**: *photos: after 30 days to the rare shelf, after a year delete them*. The strongest part of this sentence is the last word. A file that is deleted costs nothing and cannot be stolen.

## Buying machines | promise, or luck | the base with a contract, the peak by the second, the night with luck

The same machine has three prices:

- **On demand**: by the second, no promise, the full price.
- **Commitment**: you promise to pay for one or three years, used or not. AWS speaks of [up to 72% off](https://docs.aws.amazon.com/en_us/whitepapers/latest/cost-optimization-reservation-models/savings-plans.html).
- **Spot**: spare machines, [up to 90% off](https://aws.amazon.com/ec2/spot). The provider may take them back, with a warning of two minutes.

So cut your load into layers, and give each layer the right contract:

```time unit=h max=24 alt="A day in four rows. The base of 80 servers runs all day with a commitment. More servers run from 11 to 15 and from 18 to 22 on demand. Batch jobs run at night on spot machines."
"Base, 80" 0..24 "promised for a year: always needed" g
"Lunch, +160" 11..15 "on demand" b
"Evening, +60" 18..22 "on demand" b
"Night jobs" 1..6 "spot" v
```

```py run
full = 0.20 * 30  # one machine-hour for a month of days, in dollars
always = 240 * 24 * full
base = 80 * 24 * full * 0.60  # 40% off for a promise, assumed
peaks = (160 * 4 + 60 * 4) * full
print(f"240 machines, all day, full price: ${always:>8,.0f}")
print(f"base promised, peaks by the hour:  ${base + peaks:>8,.0f}")
print(f"saved: {1 - (base + peaks) / always:.0%}, and no line of code changed")
```

Promise only what you will *certainly* need, even if next year is bad. And spot is for work that can lose a machine in the middle and does not care: [the night jobs](@batch), tests, pictures. That is the same property as in every lesson of this part. **What survives Gadbad can also be bought cheaply.**

**Right-sizing** comes before all of this. Many machines are chosen on a nervous day and never looked at again. Take the busiest hour of the last month. If a machine never passes 30%, one of half the size will do. But look at memory and disk as well, and leave [the room that waiting needs](@queueing). A database at 85% is not efficient, it is about to be slow.

::: gadbad Friday, five o'clock
On Friday at 17:00, somebody looks for a bug and switches the order service to *debug*: now each request writes 40 kB of log in place of 1 kB. The bug is found at 17:30. Everybody goes home. What do I send you on Monday, and what would have stopped me?
---
10,000 requests a second on average × 39 kB more = 390 MB a second. Until Monday at 9:00 that is 64 hours, or 230,400 seconds: 90,000 GB × $0.50 = **$45,000**. Four times the normal monthly bill for logs, over one weekend, and all systems were green.

Nothing was *broken*, so no alarm rang. Money needs its own alarm: spending today against the same day last week, for each service, seen by the team that owns it, within hours and not at the end of the month. And a debug switch should switch itself off after an hour. The other classics of this family: the test cluster that runs at weekends, the disks of machines that are long gone, and a retry that goes round in circles.
:::

## Make it or buy it | build or buy | count the people, and ask what makes you special

::: trade Who should run your database, search, queue?
- Rent it ready (a managed service) | copies, updates and nights are somebody else's | two to three times the price of the bare machine, their limits, hard to leave | you have few people, or it is not what makes you special
- Run it yourself on rented machines | cheaper by machine, every setting is yours | somebody must know it, at three in the morning too | it is large, steady, and you have the people
- Own machines | by far the cheapest for a steady load | money first, months to grow, you replace the disks | very steady and very large, or rules demand it
- Write your own | fits exactly | a team, for ever | only what your customers come to you *for*
:::

A managed database costs $3,000 a month more than the bare machines. "We can do that ourselves!" An engineer costs, say, $4,000 a month here. If it takes more than three quarters of one person, updates, copies, tests of the [backup](@recovery) and nights included, renting is cheaper. With ten such databases the answer is the other way round. It is a [break-even point](@tradeoffs), and it moves as you grow.

A loud example of the other side: 37signals, the makers of Basecamp, left the cloud in 2023. They bought machines for about $700,000 and wrote in 2024 that the yearly bill had gone from 3.2 to 1.3 million dollars, with the same team as before. Their load is steady and well known, and they *had* the people. Copy the sum, not the result.

::: bhola Half of it, please
"I don't understand all that. Make the bill *half*. By summer!" Where do you begin, and what do you not touch?
---
Begin with the largest lines, and with what needs no new code. For example: contracts and peaks by the hour for the servers (you calculated more than half of that line). Then a lifecycle rule for the photos. Then logs: keep 1 of 100 good requests and all bad ones. Then pictures of half the size through the CDN. Four pieces of work of some days each, and you are near the half.

Do **not** touch: the second zone, the backups, the room for lunch. They look like waste on every ordinary day. Say to Bhola in rupees what they are: "This line is 400,000 a month. A *minute* closed at noon is 60,000 lunches that nobody orders." (At ₹280 each that is ₹16.8 million, so he will understand.)
:::

::: draw Put prices on the arrows
Take your drawing of Dabba's order page. Write a price per month on each box and on each arrow. Then colour the two largest red, and say for each: is it that dear because we *need* it, or because nobody has looked?
---
```arch alt="The order page with prices. Pictures through the CDN 2.3 million rupees and servers 3.2 million are red. The database 1.2, logs 1.1 and photos 1.0 are normal. Text messages, 18 million, stand outside." gx=84 gy=50
c: client "Customers" @0,0
n: cdn "CDN" "2.3 million" @1,0 {hot}
a: app "Servers" "3.2 million" @2,0 {hot}
d: db "Ledger" "1.2 million" @3,0
s: blob "Photos" "1.0 million" @1,1
l: monitor "Logs" "1.1 million" @2,1
m: ext "Text messages" "18 million" @3,1 {c=r}
c -> n
n -> a
a -> d
s -> n
a ~> l
a ~> m {from=r to=l}
```
The servers: a third of them sleep in the afternoon, so nobody has looked. The pictures: needed, but not at 3 MB. And the box that is not in the usual drawing at all is the largest of them. That is what this exercise is for.
:::

::: quiz The bill rose by 40% in a year. Orders rose by 100%. What do you tell Bhola?
- [ ] We must save: the bill has never been so high
- [x] One order costs 30% less than a year ago
- [ ] Nothing has changed
---
1.4 ÷ 2 = 0.7. The bill for one order has fallen by 30%. Whether the *level* is good is another question, and you answer it by comparing it with what an order earns.
:::
