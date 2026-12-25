# Snowflakes

*An art project by Sebastian Haase*

What would a week of weather look like if you could hold it in your hand?

In **Snowflakes**, a small disc of ice grows into a digital crystal. For the first edition, I want to give you the seed while the shape is still anyone’s guess.

![Five views of the same simulated crystal as a small round seed grows into a pale, six-sided plate](prototype/edition/sequence.png)

*Study 01. The same crystal seen from the same angle at five stages of growth.*

## A week in one place

When you start a snowflake, you choose a weather station near you. For the next seven days, the crystal takes its weather from that spot. You can leave on the morning train. The snowflake stays behind.

The week is divided into four observation periods. At the end of each one, the temperature and humidity recorded there guide the next stage of growth. Each layer of ice builds on the last. By the end of the week, you’ll have a 3D model you can turn in the light and a record of the weather it grew through.

I’m curious how much of a place you’ll recognise in the finished crystal. If you and a friend start one on the same morning in different towns, when will you first see a difference?

## See where the project stands

[**Try the growth studio**](https://kuchengnom.github.io/snowflakes/prototype/timeline.html) · [Read the artist’s proposal](docs/concept.md) · [Follow the lab notes](https://kuchengnom.github.io/snowflakes/)

The studio lets you change the growing conditions yourself. Try moving a point on the growth timeline earlier or later, then play it again. Watch what happens at the edges. The controls are in German, and the 3D simulation needs a browser with WebGPU.

The first edition is still in development. **Study 01** used invented data to test how a crystal grows and how to save it. The result was the broad, almost unbranched plate pictured above. You can [download the 3D model](prototype/edition/model.glb) or [explore the study files](prototype/edition/).

## What the token does

The plan is to issue a digital token on Solana when you receive the seed. It will keep a record of the four observations and link to the finished artwork. The weather comes from the place you chose.

So far, I’ve tested issuing a token in a local simulation. There’s no public mint yet, and you don’t need a wallet to explore the project.

## A closer look

The studio draws on a [model of snow crystal growth](https://doi.org/10.1038/s41524-017-0015-1) by Demange and colleagues (2017). Choosing how to translate local weather into growing conditions is part of the artwork. A crystal can grow through a week of summer sunshine.

We are also studying [monman53’s snowflake simulator](https://github.com/monman53/snowflake), which uses the lattice model of Gravner and Griffeath, and [Vivian Wu’s Snowflake Generator](https://viviariums.com/projects/snowflake/), a shader-based visual design. Both are inspiring references for growth and presentation; they use different approaches from the three-dimensional phase-field solver. For a future snowfall view, [SnowSystemThreeJS by achrefelouafi](https://github.com/achrefelouafi/SnowSystemThreeJS) is a further visual reference.

- [Experiment log](https://kuchengnom.github.io/snowflakes/log/) — what worked and what went wrong, in German
- [How the model works](docs/model.md) — the science behind the simulation, in German
- [How the token and artwork fit together](docs/solana-program.md) — the proposed design and the first mint rehearsal
