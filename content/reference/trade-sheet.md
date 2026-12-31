---
title: "The great trade-offs, on one sheet"
key: Trade-offs
lead: "Twenty-eight decisions that come back in nearly every design, each with what you get, what you pay and when to choose it. No winner is named here, because the winner depends on what you promised."
wide: 1
---
**How to use this sheet.** In a review or an interview, never say "I take Redis". Say the whole sentence: *"I choose A, because we promised X. It costs us Y. I would change my mind if Z."* The three columns below are the three gaps in that sentence. How to compare in earnest is a lesson of its own: [trade-offs](@tradeoffs).

Nearly every decision is one of six old quarrels in new clothes:

| The quarrel | One side says | The other side says | You meet it in |
| --- | --- | --- | --- |
| **Fast or true** | answer now, with what I have | answer when I am sure | caches, copies, [CAP](@cap) |
| **Now or later** | do it while they wait | take a note, do it soon | [queues](@queues), [sagas](@sagas) |
| **Work when writing or when reading** | prepare it, so that reading is cheap | keep it raw, so that writing is cheap | indexes, [fan-out](@fan-out), views |
| **Together or apart** | one place, one truth, one deploy | many places, each on its own | [services](@services), [shards](@sharding), classes |
| **Open for change or plain** | a socket for what may come | the shortest thing that works | [patterns](@pattern-map), interfaces, settings |
| **Safe or cheap** | a second one of everything | one, and a plan for the bad day | [zones](@availability), [regions](@regions), [cost](@cost) |

And not every decision deserves an hour. Ask how hard it is to take back:

```quad x="can be undone in a day|takes a year to undo" y="few people notice|everybody notices" alt="Four fields. Hard to undo and widely felt: the public contract, the sharding key, the data model. Hard to undo but quiet: the kind of ID. Quick to undo: how long the cache keeps, the timeout, the class pattern." cap="Where to spend your thinking. The places are a judgement, for a company of Dabba's size."
"sharding key" .78 .74 r
"public API" .62 .9 r
"data model" .6 .62 o
"kind of ID" .74 .36 o
"how long to cache" .12 .7 y
"timeouts" .2 .56 g
"which pattern" .24 .2 g
"cloud region" .5 .76 b
```

## Fast or true

::: trade When does a copy leave the cache? ([caching](@caching))
- Let it expire | nothing to build, mistakes heal by themselves | old for as long as the time you set | a minute of old menu hurts nobody
- Delete it with every write | the next reader sees the new value | every writer must remember it | prices, stock, permissions
- Write through the cache | filled, and as fresh as the last write | slower writes, and things kept that nobody reads | what was written is soon read
:::

::: trade Who waits for the copy of the database? ([replication](@replication))
- Nobody (asynchronous) | the fastest answer | the last writes are gone if the leader dies | likes, menus, a copy far away
- The quicker one of two | one machine may die and nothing is lost | one more machine, one more trip for each write | orders and money
- Everybody (synchronous) | every copy knows it | one slow copy stops all writes | nearly never
:::

::: trade The cable between two halves is cut. What does each half do? ([CAP](@cap))
- Refuse | no wrong answer, nothing to repair | customers are sent away | money, the last seat
- Answer | everybody is served | two truths that must be merged | baskets, likes, positions
- Live on a share given out before | both go on, nothing is sold twice | one runs dry while the other has plenty | stock that can be divided
:::

::: trade How fresh must this page be? ([consistency](@consistency))
- As if there were one copy | no surprises at all | every read or write talks to others | user names, seats, "who is the leader?"
- My own changes at once, others soon | nobody misses what they have just written | a number or a fixed copy for each visitor, and two people may see different things | "my orders", most pages of most products
- At some time | fastest, always answers | old values, and in any order | counters, recommendations
:::

## Now or later

::: trade A step takes long. Does the customer wait? ([queues](@queues))
- Do it now | one answer, and it is final | slow, and it fails when the other side fails | the customer needs the result to go on
- Put it in line | quick, and it swallows a rush | "in progress" is a state you must show, and messages come twice | mails, invoices, pictures, notes to the kitchen
:::

::: trade How does news reach the phone? ([real time](@realtime))
- Ask every few seconds | nothing to build, survives everything | mostly empty answers, and as old as the pause | slow changes, a first version
- An open line, one way (SSE) | at once, plain HTTP | one open connection for each reader | progress, prices, the words of an AI
- An open line, both ways (WebSocket) | tiny messages in both directions | your own rules, and connections tied to machines | chat, games, editing together
:::

::: trade One change touches three services ([sagas](@sagas))
- One transaction over all | nothing half | all must be up, and all hold locks | they are really one service, or one database
- Steps, each with a way back | each service stays free | in between it is half done, and everyone can see it | orders, bookings, travel
:::

::: trade How does a second system hear of a change? ([outbox](@outbox))
- Write to both | an afternoon of work | a crash in between leaves them different for ever | never, if it matters
- An outbox in the same transaction | nothing is lost | a relay to run, and doubles to expect | the usual choice
- Read the log of the database | no change to the program, in order | readers depend on your tables | copies for search and reports
:::

## Work when writing or when reading

::: trade One more index? ([indexes](@indexes))
- Yes | this question becomes a few page reads | every write does more work, and it needs memory | the question is asked often and finds few rows
- No | writes stay quick | the question reads the whole table | small tables, rare questions
:::

::: trade Who builds the timeline? ([fan-out](@fan-out))
- The writer, into every reader's list | reading is one look | a star with a million followers writes a million times | many reads, few followers
- The reader, when asked | writing is one row | each view asks everyone they follow | stars, and people who seldom look
- Both: stars are fetched, the rest is delivered | neither extreme hurts | two ways to build and to test | large social products
:::

::: trade B-tree or LSM tree? ([LSM trees](@lsm-trees))
- B-tree | steady reads, good ranges | scattered writes | reads and transactions lead
- LSM tree | very many writes, dense files | reads look in several places, and merging competes for the disk | writes lead
:::

::: trade One fact, one place? ([the data model](@data-model))
- Yes (normalised) | it cannot contradict itself | joins | the truth, always
- Copies where they are read | one read for one page | every change must reach all copies | reading is hundreds of times more frequent, and a delay is fine
:::

## Together or apart

::: trade One program or many services? ([services](@services))
- One program, clear modules | a call costs nothing, one transaction, one deploy | all are released together, and one leak stops all | up to a few teams
- Services | each team releases, scales and fails alone | the network is between you: timeouts, versions, traces | many teams, or parts with very different needs
:::

::: trade One database or shards? ([sharding](@sharding))
- One | joins, transactions and quiet nights | a wall somewhere ahead | as long as the sum says that it fits
- Shards by hash | even, and writes grow with machines | questions across all of them are slow | you always ask by the full key
- Shards by range | neighbours stay together | the newest range is hot | reading in order matters
:::

::: trade SQL or something else? ([choosing a store](@choose-store))
- Relational | any question, joins, transactions | one machine takes the writes until you split it | money, orders, questions that will change
- Key-value or wide-column | spreads over machines, very many writes | you must know the key and the question beforehand | sessions, messages, events
- Document | a nested thing in one read | the same fact in many documents | menus, profiles
:::

::: trade REST, gRPC or GraphQL? ([RPC and GraphQL](@rpc-graphql))
- REST | everyone can call it, every cache understands it | too much or too little in one answer | public, partners, simple products
- gRPC | small, typed, streams | browsers need a translator | between your own services
- GraphQL | each screen asks for exactly its fields | cost limits, caching and N+1 are now yours | many different screens on one web of data
:::

::: trade Where does the memory of a visit live? ([stateless servers](@stateless))
- In a token at the customer | no look, any number of servers | cannot be taken back before it ends | short lives, many services
- In a shared store | can be ended at once | one more thing that must be alive | logins, baskets
- In the server | nothing is faster | gone with the server | only copies
:::

## Safe or cheap

::: trade How many do you keep? ([availability](@availability))
- One and a backup | cheap | hours of repair, and the last hours of data | office tools
- Two zones or more | a building may burn | double machines, about 1 ms for each write across | what earns money
- Two regions or more | a city may go dark | copies that disagree or slow writes, and drills that people dislike | it must never stop, or customers are on two continents
:::

::: trade The other side is silent. What now? ([timeouts](@timeouts-retries))
- Try again | most hiccups disappear | double work, and a storm if everybody does it | it is [safe to repeat](@idempotency), with a pause and a limit
- Give up quickly ([circuit breaker](@circuit-breakers)) | your own threads survive | some requests fail that might have worked | the other side is really ill
- Answer without it | the page comes, a part is missing | somebody must decide what may be missing | suggestions, never a bill
:::

::: trade Too much comes in ([backpressure](@backpressure))
- Let it queue | nobody is refused | everyone waits, then all time out | a short rush, and a line with an end
- Refuse some, early | those inside are served well | angry people at the door | always, as the last wall
- Do less for each | everybody gets something | a poorer page, prepared beforehand | pictures and suggestions can go
:::

::: trade How does a new version go out? ([deploys](@deploys))
- All at once | done in a minute | a mistake hits everybody | tools for a few people
- A few first (canary) | a mistake hits a few | two versions at once, so data must fit both | the normal way
- A second full set (blue and green) | back in seconds | double machines for a while, and one database between them | rare, large steps
:::

## Open for change or plain

::: trade An `if` or a pattern? ([the pattern map](@pattern-map))
- `if` | everything on one page | each new kind opens tested code | two or three kinds, and you know them all
- A socket ([Strategy](@strategy), [Factory](@factory-method), ...) | new kinds without touching the old | one more jump for the reader | the third kind has arrived
:::

::: trade Inherit or put together? ([composition](@composition))
- Inherit | short, all shared code comes along | tied to one parent and to its insides | it truly *is* one, and the parent was made for it
- Put together | parts can be swapped and tested alone | more objects, some passing on of calls | nearly always
:::

::: trade Copy or share the code? ([DRY](@dry-kiss-yagni))
- Copy | both can go their own way | a mistake must be mended twice | they are alike by accident
- Share | one place to mend | both must agree for ever | it is the same **knowledge**, changed by the same people
:::

::: trade How do you keep two people apart? ([row locks](@db-locks))
- A version number, checked at the end | nobody waits | the loser works twice | they rarely meet
- A lock, taken first | nothing is wasted | everybody stands in line | they always meet, and briefly
:::

## With a box that guesses

::: trade A rule, a small model or a language model? ([ML or not](@ml-or-not))
- A rule | exact, free, explained in a sentence | you must know it | sums, rights, prices
- A small trained model | milliseconds, a number you can test | needs labels, and grows old | tables, the same question a million times
- A language model | free text, works on the first day | slow, dear, sometimes wrong in good style | language in, and errors can be caught
:::

::: trade How does your knowledge reach the model? ([RAG](@rag))
- All of it in the prompt | nothing to miss, nothing to build | dearer for each call | it is small
- Search, then answer (RAG) | millions of pages, with sources | a second system to measure: the search | many documents, and answers that must be checked
- Train the model further | a tone, a form | facts grow old inside it, no sources | *how* to speak, not *what* to know
:::

::: trade How much may it do alone? ([agents](@agent-patterns))
- One call | cheap and testable | only what fits into one look | more often than people think
- Fixed steps, some with a model | known way, known price | the unforeseen goes to a person | the steps can be listed
- An agent with tools | finds its own way | price and time vary, mistakes act | open tasks, honest feedback, and [limits](@guardrails)
:::

## The sentence to finish with

Take the last design you made at work. Say one of its decisions in the form from the top, all four parts. If you cannot fill in *"it costs us"*, you have found a price that nobody has noticed yet. If you cannot fill in *"I would change my mind if"*, it was not a decision but a habit.
