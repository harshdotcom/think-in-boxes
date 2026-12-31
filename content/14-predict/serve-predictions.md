---
title: "Serving: from a file to an answer"
key: Serving
lead: "A trained model is a file. To be useful it has to answer in time, be replaced without anybody noticing, and be taken back within a minute. Decide first when to calculate: last night, now, or when something happens."
hook: "The new Maybe already does the whole job, and nobody eats what it cooks. First we compare a thousand of its answers with those of the old one."
links: "caching: a prediction made in advance is a cached answer and gets old like one; deploys: shadow and canary are the same steps as for code; latency: the budget in which the model gets its slice; circuit-breakers: what to do when the model is silent; llm-serving: the same questions when the model needs a GPU; proxy: the class design of the switch in front"
terms: "batch prediction = calculating answers for everybody in advance; online prediction = calculating the answer during the request; model registry = the list of all model versions with their origin and state; shadow = a new model gets real requests, and its answers are only written down; canary = a small share of real users gets the new version first; latency budget = the milliseconds each step may use; fallback = the simpler answer given when the model does not answer in time"
docs: "Raising the bar on ML model deployment safety, Uber, 2025 | https://www.uber.com/en-IN/blog/raising-the-bar-on-ml-model-deployment-safety/; Model registry, MLflow documentation | https://mlflow.org/docs/latest/ml/model-registry; The ML Test Score, Google, 2017 | https://static.googleusercontent.com/media/research.google.com/en//pubs/archive/aad9f93b86b7addfea4c419b9100c6cdd26cacea.pdf; Meet Michelangelo, Uber, 2017 | https://www.uber.com/en-DE/blog/michelangelo-machine-learning-platform/"
---
```scene alt="In front a solid Maybe hands a lunch box to a customer. Behind it a second Maybe in dashed outline of a shadow holds the same box over a bin. Juhi compares two lists."
const g=fog(); person(48,g,{i:1,look:'r',pose:'give',mood:'happy'}); maybe(160,g,{look:'l',mood:'happy',pose:'give',k:1.05}); dabba(102,g-52,{n:1,k:.55}); text(160,g+24,'version 7',{size:15}); path('M218 '+(g-150)+'V'+g,{c:'soft',w:3,dash:1}); maybe(284,g,{look:'r',mood:'happy',pose:'give',k:1.05}); text(284,g+24,'version 8, shadow',{size:15,c:'soft'}); box(332,g-78,42,46,'8: 31\n8: 24\n8: 40',{fill:'paper',size:13,r:2}); juhi(430,g,{look:'l',mood:'think',pose:'point'});
```

::: why
Training happens once a week and may take hours. Answering happens a thousand times a second and has some milliseconds. Between the two lies a file, and this file is not like normal code: you cannot read in it what it will do, no compiler complains, and a bad version does not crash. It answers, politely and wrongly. So everything around the file has to make up for that: a name for each version, a way to watch it work before it counts, and a quick way back.
:::

## Last night, now, or when it happens | when to compute | batch, online, streaming

::: trade When is the answer calculated?
- Batch: for everybody, every night | cheap machines, no hurry, reading is one look into a store | old by up to a day, and most answers are never read | tomorrow's portions, "you may also like" in a mail
- Online: during the request | knows the basket, the hour, the rain | a hard time limit, and capacity for the lunch peak | delivery time, fraud, ranking a page
- Streaming: when an event arrives | fresh, and the reader does not wait | state, late events, a job that never sleeps | "this order is now becoming late"
:::

How much of a batch is wasted? A quick sum, with assumed numbers:

```py run
customers = 30_000_000
active_today = 3_000_000
models_ms = 3.0  # one core, one customer's list
nightly = customers * models_ms / 1000 / 3600
live = active_today * models_ms / 1000 / 3600
peak = 1_000 * models_ms / 1000
print(f"batch:  {nightly:5.0f} core-hours a night, {live:.1f} of them used")
print(f"online: {peak:5.0f} cores busy at 1,000 requests a second")
```

Both are small here, so take what gives the better answer. With a model that needs 300 ms, all numbers are a hundred times larger and the question becomes real. Often the best is a **mix**: the slow part at night (the vectors of all dishes), the quick part now (the score with today's basket).

## A few milliseconds, well divided | latency budget | features first, model second, and a deadline

```time unit=ms max=60 alt="A line of 60 milliseconds. The user's features take 8, beside them the search for candidates takes 15. Then come 8 for the features of 300 dishes, 12 for the model, 3 for sorting, and a reserve until the deadline at 50." cap="A budget for ranking a page. Assumed numbers; write your own down before you build."
"Candidates" 0..15 "15" b
"Features" 0..8 "user: 8" y
"Features" 15..23 "for 300 dishes" y
"Model" 23..35 "12" b
"Rules, sort" 35..38 "" g
"Reserve" 38..50 "for the slow 1%" v
at 50 "deadline: fallback"
```

Uber gave numbers for its platform in 2017: a prediction took under 5 ms at the 95th percentile when no features had to be fetched, and under 10 ms when they came from the online store. So often it is not the model that costs the time but **collecting its facts**. Fetch them in one call, for all candidates together.

::: trade Where does the model live?
- Inside the service, as a library | no network call, nothing more to run | every new model is a deploy of the service, in its language, with its memory | small models, one user
- In a service of its own | one place for all versions, scales and fails alone | a network hop and one more thing that can be silent | several users, GPUs, a team for models
- Inside the phone | works without a network, costs you nothing | old versions live for months, and everybody can take the file apart | keyboard, camera
:::

## A version is more than a file | model registry | weights, features, data, threshold, and who said yes

```er alt="A model has many versions. Each version stores the weights file, code commit, training data range, feature list, threshold, test marks and state. An alias table points from a name like live to one version. Predictions carry the version."
table versions @0,0
id int PK
weights_file text
code_commit text
trained_on daterange
feature_list text[]
threshold real
marks jsonb
approved_by text
table aliases @1,0
name text PK
version_id int FK
changed_at timestamptz
table predictions @1,1.3
order_id bigint
version_id int FK
score real
versions 1--0..* aliases "live, shadow, old"
versions 1--0..* predictions "made by"
```

This table is called a **model registry**. The service does not ask for "version 7". It asks for "the one called *live*", and moving this name is the whole release. In MLflow, an open-source registry, such a movable name is called an **alias**. The way back is the same step in the other direction, and it takes seconds, because the old file is still there.

Note what else belongs to a version: the list of features and the **threshold**. A new model with the old threshold is a third thing that nobody has tested. And each prediction is stored with its version, or else you can never find out later which one was so sure about the wrong order.

## Shadow, canary, everybody | release | watch it in silence, then with few, then with all

```state gx=70 alt="A model version is tested offline, then runs as shadow, then as canary, then live. From shadow and canary it can be rejected, and from live it can be rolled back."
[*] @0,0
off: state "Tested\noffline" @0.9,0
sh: state "Shadow" @2,0
ca: state "Canary 5%" @3,0
li: final "Live" @4,0
no: bad "Rejected" @2.5,1.3
[*] -> off
off -> sh "beats v7"
sh -> ca "sane, quick"
ca -> li "test won"
sh -> no "odd scores"
ca -> no "harm"
li -> no "roll back" {from=b to=r}
```

**Offline** it must beat the live model on data from after its training. **Shadow** means: it gets a copy of real requests, answers, and the answer goes only into the log. This finds what no offline test can: a feature that is empty in real life, too slow answers, scores twice as high as before. It cannot tell whether customers *like* the answers. For that, **canary**: 1 to 5% of real users, with an automatic stop. Then the [experiment](@experiments), then all. Uber reported in 2025 that shadow tests cover more than 75% of its critical online models, and that its platform goes back by itself when errors or answer times pass a limit.

Here is the switch in front, small enough to type:

```py run type as=switch hl="ticket = || except Exception || self.log.append"
import zlib
from collections.abc import Callable
from dataclasses import dataclass, field

Model = Callable[[dict[str, float]], float]


@dataclass
class Switch:
    live: Model
    fallback: Model
    new: Model | None = None
    canary: int = 0  # percent of customers; 0 means shadow
    log: list[tuple[str, float]] = field(default_factory=list)

    def ask(self, customer: str, facts: dict[str, float]) -> float:
        ticket = zlib.crc32(customer.encode()) % 100
        use_new = self.new is not None and ticket < self.canary
        try:
            answer = (self.new if use_new else self.live)(facts)  # type: ignore
        except Exception:
            return self.fallback(facts)
        if self.new and not use_new:
            try:  # later and elsewhere in real life, never in the way
                self.log.append((customer, self.new(facts) - answer))
            except Exception:
                self.log.append((customer, float("nan")))
        return answer
```

```py run after=switch
def v7(facts: dict[str, float]) -> float:
    return 12 + 4 * facts["km"]


def v8(facts: dict[str, float]) -> float:
    return 11 + 4 * facts["km"] + 0.8 * facts["waiting"]  # a new fact


switch = Switch(live=v7, fallback=lambda facts: 35.0, new=v8)
print("shadow:", switch.ask("asha", {"km": 3.0, "waiting": 5}))
print("shadow:", switch.ask("ravi", {"km": 2.0}))  # nobody fills it yet
print("log:   ", switch.log)
switch.canary = 100
print("canary:", switch.ask("ravi", {"km": 2.0}))
```

Ravi's app does not send `waiting`. In the shadow phase it cost nothing and stands in the log. In the canary phase the fallback saved the page. Notice two more things. The customer is chosen by a **hash**, so Ravi sees the same version all day. And in a real system the shadow call happens *after* the answer, on other machines, or else the test slows down the patient.

## When it says nothing | fallback | a duller answer in time beats a clever one too late

```layers alt="A ladder of answers from best to simplest: the live model, last known answer, average per kitchen, a fixed text." cap="Each step is worse, quicker and safer than the one above it."
"The live model" "31 minutes, in 12 ms" b
"The answer from a minute ago" "same kitchen, same distance" y
"A table" "average of the kitchen: 34" g
"A fixed answer" "35 to 50 minutes" n
```

Decide this ladder **before** the launch, and for each use ask who is hurt. If ranking falls silent, show the popular dishes, and hardly anybody notices. If the fraud check falls silent, "let all pass" costs money and "block all" costs customers, so there the fallback is a set of [hard rules](@a-fraud). And count how often the fallback answers. A model that answers in only 70% of the cases looks healthy on every other chart.

::: gadbad Two maps
Dabba releases version 8 of the two-tower model. The service with the new *user* tower goes live at 10:00. The night job that calculates all *dish* vectors with the new dish tower runs at 02:00. What do customers see from ten to two?
---
Nonsense, served fast. The user stands on the new map, the dishes on the old one, and "near" has no meaning between two maps. No error appears, since both are lists of 64 numbers. Orders fall.

Vectors carry their version, and the index refuses a question from another version. For a release, build the **new index beside the old one**, let the new tower ask only there, and switch both with one alias. The same holds for every pair that must fit together: model and threshold, model and feature list, model and calibration curve. Release the pair, and keep the old pair until you are sure.
:::

::: bhola Before Diwali!
"The new model is better, you say. In two days comes Diwali with three times the orders. Switch it on for everybody today!" What do you propose?
---
Shadow, starting now: two days of real load, at no risk. No switch during the festival. The model has never seen such days, a comparison during them says little about normal days, and nobody has time to look. The gain of a few days is small, a bad guess at the largest peak of the year is not. After the festival: 5%, then more. Then keep these days as a test set. Next year, "how did it do on last Diwali's data?" is the first question.
:::

::: draw Three wishes, three ways
Draw for each wish when the prediction is made and where the answer waits: (1) portions to cook tomorrow, (2) minutes until arrival at the moment of the order, (3) a message to the customer when a running order becomes late.
---
```arch alt="First: a night job writes portions into a table that the kitchen screen reads. Second: the order service asks the model during the request. Third: events of a running order go to a stream job that asks the model again and sends a message."
a1: cron "Night job" "model for 20,000\nkitchens" @0,0
a2: db "Portions" @1,0
a3: client "Kitchen screen" "at 6:00" @2,0
b1: client "Customer app" @0,1
b2: app "Order service" @1,1
b3: model "Model" "20 ms" @2,1
c1: log "Order events" "cooking, picked up" @0,2
c2: worker "Stream job" "asks again at\neach event" @1,2 {c=m}
c3: queue "Messages" "\"10 min later\"" @2,2
a1 -> a2
a2 -> a3
b1 -> b2
b2 -> b3 "waits"
c1 -> c2
c2 ~> c3
```
The first needs 20,000 answers once a day, so batch. The second depends on the basket and the minute. The third has no request at all: nobody asks, so an event must start it. Same data, partly even the same model, and three different systems.
:::

::: quiz A new model runs in the shadow for a week and everything looks sane. What do you still not know?
- [ ] Whether it is quick enough under real load
- [ ] Whether all its features are filled in real life
- [x] Whether customers behave better with its answers
---
Nobody has seen its answers yet, so nobody could react. Speed, missing features and odd scores show up in the shadow. The effect on people needs people.
:::
