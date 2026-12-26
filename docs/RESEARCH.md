# Matching study

## Question

Does a weighted score of distance, skill and trust bring help sooner than simpler ways of choosing a volunteer?

## Methods compared

| Method | Order in which volunteers are asked |
| --- | --- |
| Random | Any order |
| Nearest | Closest first |
| Nearest with the skill | People with the skill first, closest first among them |
| Weighted score | Highest score first: 0.40 distance, 0.35 skill, 0.25 trust |

"Nearest with the skill" is there on purpose. Without it, a gain that comes only from checking skills could be credited to the whole score.

**Distance** is `exp(-km / 1.5)`. **Skill** is 1 or 0. **Trust** is 70% finish rate and 30% average rating. New volunteers start near the middle, as if they had finished 3 of 5 tasks and had two ratings of 4.

## Simulation

Each ward is a 3 km square with 30 volunteers and 60 requests in a 14-hour day. Every method meets the same wards, people, requests and luck, so differences are paired. Volunteers are asked one at a time, up to 12 for each request.

What is assumed:

- Each volunteer has a hidden reliability. The trust score sees only their past record.
- A reply takes 2 minutes. No reply wastes 10 minutes.
- A volunteer without the skill, or already helping someone, says no.
- Helpers travel at 15 km/h on roads 1.4 times the straight distance.
- A volunteer has each skill with a chance of 40%.
- If nobody can be found, the wait counts as 120 minutes.

## Results

1,000 wards, seed 2026. Values are means over wards with 95% intervals.

| Method | Median response (min) | Slowest tenth (min) | Helped within 30 min | People asked |
| --- | ---: | ---: | ---: | ---: |
| Random | 20.5 ± 0.2 | 51.2 ± 0.9 | 71.5% | 3.92 |
| Nearest | 14.4 ± 0.2 | 47.2 ± 1.0 | 78.6% | 3.84 |
| Nearest with the skill | 6.1 ± 0.1 | 22.5 ± 0.3 | 96.1% | 1.59 |
| Weighted score | 6.1 ± 0.1 | 21.4 ± 0.3 | 96.6% | 1.57 |

Paired difference, weighted score minus the other method:

| Compared with | Median (min) | Slowest tenth (min) |
| --- | ---: | ---: |
| Nearest | -8.31 (-8.50 to -8.13) | -25.79 (-26.66 to -24.92) |
| Nearest with the skill | +0.05 (+0.01 to +0.08) | -1.18 (-1.39 to -0.97) |

## What this shows

- Against plain nearest, the weighted score is much faster. **Almost all of that gain comes from checking the skill.**
- Trust does not improve the typical response. It shortens the slowest tenth of requests by about 1.2 minutes, by avoiding people who often do not reply.
- So trust is a safeguard against long waits, not a way to be faster in general.

Repeat it with:

```bash
npm run simulate -- --wards 1000
```

## Limits

- These are simulated results. They depend on the assumptions above and say nothing certain about a real ward.
- The app asks three volunteers at once, while the simulation asks one at a time, which makes the order matter more.
- Real volunteers do not live at random points, and roads, canals and ferries change travel time.
- Weights were chosen by judgement, not tuned.

## Ideas to extend it

1. Change one weight at a time and plot the response time.
2. Ask three people at once in the simulation, as the app does.
3. Vary the share of unreliable volunteers and find where trust starts to matter for the median.
4. Check fairness: does the score keep asking the same few people?
5. With consent and college approval, test the check-in screen with a few elderly users and record time and errors.
