---
title: "Data model: one home for every fact"
key: Data model
lead: "Which tables, which columns, which keys. A good model stores each fact once, so that it cannot contradict itself. Then you copy a few facts on purpose, where reading must be quick."
hook: "Mira's kitchen has moved. Two papers know it, one does not. Nobody made a mistake, except the person who wrote the address three times."
links: "choose-store: the questions you wrote there decide how much you copy; indexes: how the rows of a model are found again; value-objects: the same care for facts, inside the code; repository: where objects and tables meet; caching: also a copy, but one that may be thrown away"
terms: "entity = a thing you must be able to point at later, with a key of its own; primary key = the column or columns that name exactly one row; foreign key = a column that holds the primary key of another table; normalisation = splitting tables until each fact has one home; denormalisation = storing a fact twice on purpose, to make a question faster; materialised view = the stored answer of a query, made again from time to time"
docs: "A Simple Guide to Five Normal Forms in Relational Database Theory, William Kent, CACM 1983 | https://www.cs.helsinki.fi/u/ahslaaks/tikape/kent.pdf; NoSQL design for DynamoDB, AWS documentation | https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-general-nosql-design.html"
---
```scene alt="Three order papers hang in a row at night. Two say Mira, Sea Road. The third one, in red, still says Mira, Hill Road. Gadbad stands below it and grins. Juhi asks which one is true."
const g=night({moon:40}); const p=(x,road,f)=>box(x,62,106,58,'Mira\n'+road,{fill:f,size:17,r:4}); p(24,'Sea Road','paper'); p(144,'Sea Road','paper'); p(264,'Hill Road','r'); gadbad(285,g,{look:'r',mood:'grin',pose:'up'}); dabba(100,g,{k:1.3}); dabba(170,g,{k:1.3}); juhi(415,g,{look:'l',mood:'worried',pose:'think',say:'Which one\nis true?'});
```

::: why
A fact changes at one moment: Mira's kitchen moves on Tuesday. If the address stands in one place, that is one write. If it stands in 4,000 orders, it is 4,000 writes, and a machine can stop after any of them. From then on your data says two things at once, and no program can find out which is true.

So give every fact **one home**, and let everything else point to it. The price is on the other side: whoever reads must follow the pointers.
:::

## Things and how many | entities | find the nouns, then ask "how many of each?"

Read Bhola's sentence with a pencil: *"A **customer** orders **dishes** from a **kitchen**, and pays what the **menu** said that day."* The nouns you must be able to find again are **entities**. Each gets a table and a **primary key**. Then ask, for every pair, how many of one belong to one of the other.

```er alt="Customers place many orders. A kitchen receives many orders and offers many dishes. An order has at least one line, and each line names one dish."
table customers @0,0
id bigint PK
name text
phone text UK
table orders @1,0
id bigint PK
customer_id bigint FK
kitchen_id bigint FK
placed_at timestamptz
table order_lines @2,0
order_id bigint PK FK
line_no int PK
dish_id bigint FK
quantity int
price int
table kitchens @1,1
id bigint PK
name text
road text
table dishes @2,1
id bigint PK
kitchen_id bigint FK
name text
price int
customers 1--0..* orders "places"
orders 1--1..* order_lines "has"
kitchens 1--0..* orders "receives"
kitchens 1--0..* dishes "offers"
dishes 1--0..* order_lines "named in"
```

Read a line at both ends. The fork means *many*, the ring means *perhaps none*, the bar means *one*. A **foreign key** always sits on the side of the fork, because one order can point to one customer, but a customer cannot hold a list of unknown length in one column.

An order has many dishes, and a dish is in many orders. That is **many to many**, and it needs a table of its own in the middle: `order_lines`. If such a middle table gets columns, like `quantity`, you have found a thing that had no name yet.

## Key, whole key | normal forms | the key, the whole key, nothing but the key

This is the first draft that everybody draws, one wide table:

```cells alt="A table with three rows, one for each dish in an order. The road of Mira's kitchen stands in every row, and in the last row it is different."
 | order | dish | quantity | customer | kitchen | road
row 1 | 812 {y} | dosa {y} | 2 | Asha {g} | Mira {o} | Sea Road {o}
row 2 | 812 {y} | idli {y} | 1 | Asha {g} | Mira {o} | Sea Road {o}
row 3 | 813 {y} | dosa {y} | 1 | Ravi | Mira {o} | Hill Road {r}
> yellow: the key.   green and orange: the same fact, stored again.   red: the copy that was forgotten
```

There are three questions to put to each column. They are the first three **normal forms**.

| Form | The question | Here |
| --- | --- | --- |
| First (1NF) | Is there one value in each cell, not a list? | `dishes = "dosa, idli"` would fail: nobody can count the idlis |
| Second (2NF) | Is it a fact about the **whole** key? | the customer depends on order 812 alone, not on 812 and dosa. Out, to `orders` |
| Third (3NF) | Is it a fact about the key, or about **another column**? | the road belongs to the kitchen, not to the order. Out, to `kitchens` |

William Kent wrote the classic short guide to this in 1983. The price of skipping it is not wasted space, it is three kinds of trouble. Here they are in PostgreSQL:

```sql run
CREATE TABLE wide (order_id int, dish text, kitchen text, road text,
                   PRIMARY KEY (order_id, dish));
INSERT INTO wide VALUES (812, 'dosa', 'Mira',  'Hill Road'),
                        (813, 'idli', 'Mira',  'Hill Road'),
                        (814, 'vada', 'Bhola', 'Station Road');

-- 1. Mira moves, and somebody updates the order on the screen
UPDATE wide SET road = 'Sea Road' WHERE order_id = 813;
SELECT kitchen, count(DISTINCT road) AS addresses
FROM wide GROUP BY kitchen;

-- 2. Bhola's only order is cancelled, and his address goes with it
DELETE FROM wide WHERE order_id = 814;
SELECT count(*) AS we_know_bhola FROM wide WHERE kitchen = 'Bhola';
```

The third trouble needs no code: a new kitchen without orders cannot be stored at all, because there is no order to write it into. They are called the **update**, **delete** and **insert anomaly**.

::: deep Is there more after the third form?
Yes. **Boyce-Codd normal form** closes a gap that opens when a table has several overlapping keys: *every* column that decides another one must be a key. The fourth form splits two lists that have nothing to do with each other (the languages a rider speaks and the areas a rider serves do not belong in one table). In practice, a table with one plain id as its key and no lists inside is mostly there once it reaches the third form.
:::

::: bhola Dosa is ₹10 dearer
"From today the dosa costs ₹100, not ₹90." Look at the drawing with the tables again: `price` stands in `dishes` **and** in `order_lines`. Is that not the same fact twice? Should we take one out?
---
No. They are **two facts** with the same name. `dishes.price` is *what a dosa costs now*. `order_lines.price` is *what Asha agreed to pay on Monday*. If you take the second one out, today's change rewrites every old bill.

The test: if one of them changes, *must* the other one change? If yes, it is a copy. If no, it is another fact. Addresses on old invoices, tax rates and exchange rates are the same story.
:::

## Let the store guard it | constraints | a rule in the database holds for every program

A rule that lives in one program holds for that program. A rule in the table holds for the night job, the import and the colleague with a console too.

```sql run fails
CREATE TABLE kitchens (id int PRIMARY KEY, name text NOT NULL);
CREATE TABLE dishes (
  id         int PRIMARY KEY,
  kitchen_id int NOT NULL REFERENCES kitchens,
  name       text NOT NULL,
  price      int NOT NULL CHECK (price > 0),
  UNIQUE (kitchen_id, name)
);
INSERT INTO kitchens VALUES (7, 'Bhola');
INSERT INTO dishes VALUES (1, 7, 'Dosa', 90);

INSERT INTO dishes VALUES (2, 99, 'Idli', 40);
INSERT INTO dishes VALUES (3, 7, 'Dosa', 95);
INSERT INTO dishes VALUES (4, 7, 'Vada', 0);
DELETE FROM kitchens WHERE id = 7;
```

Four attempts, four refusals, and not one `if` in any service.

## Copy on purpose | denormalise | copy only for a measured question, and name the owner

Now the other side. Bhola's page shows the number of orders and the average stars of each of 1,000 kitchens, 500 times a second. Counting millions of rows for each view would work, and it would be silly. So you store the answer. This is **denormalisation**: first split, then copy back what a *measured* question needs.

::: trade Where does the count come from?
- Count when asked | always true, nothing to maintain | the work grows with the number of orders | few rows, or few readers
- A column `order_count`, changed together with the order (both or neither) | true at every moment, one row to read | all orders of one kitchen wait for one row | the number must be exact
- A **materialised view**, refreshed every few minutes | one line of SQL, never half wrong | a few minutes old, and the refresh does all the work again | reports, rankings
- A copy filled later from the changes | the order is not slowed down | more parts, and it lags | large systems, many readers
:::

::: gadbad The number that was always nearly right
The service adds the order, and then, in a *second* step, adds 1 to `order_count`. Gadbad stops the machine between the two, once in 100,000 orders. At 4,000,000 orders a day, what does the number look like after a year, and how would you ever notice?
---
4,000,000 / 100,000 is 40 missing a day, about 14,600 in a year, spread over all kitchens. Nobody notices, because every single number looks plausible.

Three defences, and you want all of them. Do both changes in **one** [transaction](@transactions). Write down which one is the original: the rows are the truth, the count is a copy. And let a job at night count again and repair the difference, and shout if there is one. A copy that cannot be rebuilt is not a copy, it is a second truth.
:::

## Start from the question | access patterns | no joins in the store: put the answer together

In a relational store you model the *facts*, and most questions can be added later. In a store without joins it is the other way round: you model the *answers*. Amazon's own guide for DynamoDB says not to start with the tables before you know the questions.

The question is "a customer with the latest orders". So everything for the answer is put under one key, and sorted:

```cells alt="A table sorted by partition key and sort key. Under customer 5 lie the profile and then the orders by date, each with a copy of the kitchen name. Customer 9 comes after." cw=124
 | partition key | sort key | name | total
 | customer 5 {y} | profile {y} | Asha | _
 | customer 5 {y} | order 12-30 {y} | Mira {r} | 230
 | customer 5 {y} | order 12-31 {y} | Bhola {r} | 140
 | customer 9 | profile | Ravi | _
> total in rupees.   One read brings all yellow rows, without a join.   red: a copied fact, which can grow old
```

One question is now as cheap as it can be. And "all orders of kitchen 7" now means reading the whole table, unless you store them a second time under `kitchen 7`. You choose this when the same few questions come very often, and pay with every new one.

::: trap A column called "data"
A JSON column is fine for a thing you always read as a whole, or whose shape belongs to somebody else. It goes wrong when the JSON holds an id of another table. The database cannot check it, and one day "all orders with dish 9" means reading everything. If you filter by it, join by it or add it up, it deserves to be a column.
:::

::: exercise What is wrong with this table?
`deliveries(order_id PK, rider_id, rider_phone, stops, distance_km, fee)`, where `stops` is a text like `"Sea Road; Hill Road"` and the fee is always 12 times the distance. Name every problem, and the form it breaks.
---
- `stops` is a list in one cell: 1NF. Make a table `stops(order_id, stop_no, road)`.
- `rider_phone` is a fact about the rider, not about the delivery: 3NF. It moves to `riders`.
- `fee` can be computed from `distance_km`, so it depends on another column: 3NF, on paper. But ask Bhola first. If the rate can change next month, the fee that was *charged* is a fact of its own, as with the dosa, and it stays.
- 2NF cannot break here, because the key is one column and has no parts.
:::

::: draw Stars and reviews
Customers rate an order with one to five stars, and may write a sentence. One rating for each order, and only for orders that exist. The page of a kitchen shows its average. Draw the tables, the keys and the lines.
---
```er alt="An order has zero or one rating. The rating uses the order id as its primary key. The kitchen has two copied columns, the number of stars and the number of ratings."
table orders @0,0
id bigint PK
kitchen_id bigint FK
customer_id bigint FK
table ratings @1,0
order_id bigint PK FK
stars int
words text
rated_at timestamptz
table kitchens @0,1
id bigint PK
name text
stars_sum bigint
stars_count bigint
orders 1--0..1 ratings "gets"
kitchens 1--0..* orders "receives"
```
Using `order_id` as the primary key of `ratings` makes a second rating impossible, without a line of code. There is no `customer_id` in `ratings`: the order knows it. The two `stars_` columns are copies on purpose. Sum and count can be changed by adding, an average cannot.
:::

::: quiz Which of these is **not** a copy, although it looks like one?
- [ ] The kitchen's road, in every order that still has to be collected
- [ ] The number of orders, as a column of the kitchen
- [x] The price of the dish, in the line of the order
---
The price that was agreed must stay when the menu changes, so it is a fact of its own. The other two must change together with their original, and that is what makes them copies.
:::
