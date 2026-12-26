# Ayalpakkam: a ward-level neighbour help network with explainable volunteer matching

**Students:** [names and register numbers]
**Guide:** [name]
**Course:** MCA, final semester

## Abstract

Kerala is ageing faster than most of India. Projections used in the state's Elderly Budget put people aged 60 and above at 18.7% of the population in 2026, against 11.4% nationally [1]. Many live alone while their children work elsewhere, and worry about who would help in an emergency at night [2].

Ayalpakkam is a web application that connects the homes of one ward. Elderly residents confirm each morning that they are fine by pressing one button. When a check-in is missed, the system tells the family, then the neighbour, then nearby verified volunteers and the ward coordinator, and stops as soon as someone responds. Residents can also request help with medicine, hospital rides, blood, online forms, food and small repairs. During floods, the coordinator gets a rescue order based on mobility, medical needs and the risk to each house.

Volunteers are chosen by a transparent score that combines distance, skill and trust. The coordinator can see each part of the score. The project studies whether this score reduces response time compared with random, nearest, and nearest-with-the-skill selection, using a repeatable simulation of 1,000 wards.

The system uses React, Node.js, Express and PostgreSQL, and works in English, Malayalam, Hindi and Bengali.

**Keywords:** elderly care, volunteer matching, community networks, disaster response, simulation, multilingual interface

## Objectives

1. Detect a missed daily check-in and bring a person to the house without a call centre.
2. Match requests to volunteers in a way that people can inspect and question.
3. Give ward coordinators a clear rescue order during floods.
4. Work for people with limited reading, eyesight or experience with phones, in four languages.
5. Measure how the choice of matching method changes response time.

## Modules

| Module | Main functions |
| --- | --- |
| Accounts and access | Registration by role, login, sessions, family codes, volunteer verification |
| Daily check-in | One-button check-in, screen reading, stepwise alerts, visit outcome, 14-day history |
| Help requests | Create, match, offer, accept, track, finish, rate |
| Matching | Distance, skill and trust scores, with the reasons shown |
| Flood mode | Ward alert, rescue order, live status for each house |
| Ward dashboard | House overview, open alerts, volunteers, request figures |
| Research | Simulation of four matching methods, with 95% intervals |

## Research question

Does a weighted score of distance, skill and trust reduce the time until help arrives, compared with choosing the nearest volunteer?

The method, results and limits are in [RESEARCH.md](RESEARCH.md).

## References

1. Policy Circle, on Kerala's Elderly Budget 2026-27. https://www.policycircle.org/opinion/kerala-elderly-welfare/amp/
2. ThePrint / PTI, "Kerala polls: Ageing voters in state seek security, dignity", April 2026. https://theprint.in/india/kerala-polls-ageing-voters-in-state-seek-security-dignity/2896450
