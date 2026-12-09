# Plateful design notes

Plateful is a photo-first nutrition coach. People open it three to six times a day, usually holding a plate in the other hand. So every screen has to answer one question fast: how much is left today, and does this meal fit?

## What the category does, and where it falls short

We looked at Cal AI, MacroFactor, Yazio and Lose It! before designing.

- **Cal AI** proved that one photo is the fastest way to log. The research also points to its weak spots:
  - Mixed dishes and hidden cooking oil are where photo estimates go wrong.
  - Its billing screen was criticised for showing a weekly price more prominently than the amount actually charged.
- **MacroFactor** turns a photo into editable foods on a "plate" view. It also trends weight instead of reacting to each weigh-in.
- **Yazio** and **Lose It!** lean on bright green and orange brand colors, calorie rings and stacks of rounded cards.

Plateful takes the good parts and answers the weak ones:

- The scan result shows its confidence.
- Every item stays editable.
- It asks about the oil it can't see.
- The paywall shows the amount you're billed first.

## Tokens

### Color

| Name     | Hex       | Role                                                        |
| -------- | --------- | ----------------------------------------------------------- |
| Aubergine | `#2B1830` | Ink, primary buttons, the label's heavy rules              |
| Plum gray | `#6E6472` | Secondary text                                             |
| Plate     | `#FFFFFF` | Surfaces                                                   |
| Linen     | `#F2F1EE` | Grouped background behind surfaces                         |
| Beet      | `#B3365B` | Protein, and the "over target" state                       |
| Saffron   | `#D99A1E` | Carbs, and the one highlight color                         |
| Olive     | `#6F7F2A` | Fat, and "on track" states                                 |

The palette comes from produce, not from a health-app template. Aubergine replaces black, and the three macro colors are a beet, a spice and an olive. Macros are always labeled in text too, never by color alone.

### Type

- **Libre Franklin** for everything you read as data. Franklin Gothic is the face of the US Nutrition Facts label, so heavy 800 and 900 numerals feel like nutrition before you read them.
  - Large numbers use tabular figures.
- **Newsreader** for the coach's voice only. Coach replies are set in a reading serif so advice reads differently from numbers.

Scale (pt): 12 / 13 / 15 / 17 / 20 / 28 / 44 / 64. Body is 15 on 22.

### Shape

There's no single radius:

- Photos are 14.
- Sheets are 24 at the top only.
- Chips are pills.
- The nutrition panel is square with ruled lines, the way a printed label is.

Separation comes from hairlines and spacing, not shadows. The only shadow is under the floating Scan button.

## Layout ideas we compared

```
A. Ring hero (the category default)       B. Budget numeral + plate bar (chosen)
   ┌───────────────┐                         1,240
   │    (  ◯  )    │                         kcal left of 2,100
   │  1,240 left   │                         [██ breakfast|█ snack|░░░░░░░░]
   └───────────────┘                         Protein ─────────  62 / 140 g
   [P ring][C ring][F ring]                  Carbs   ───────    151 / 230 g
                                             Fat     ────        38 / 70 g
```

We chose B:

- The plate bar shows what the day is made of, meal by meal.
- A ring only shows a ratio.

Content is left aligned throughout, and numbers are right aligned in their rows.

## Revision, 2026-12-09

The first pass leaned on white pages, hairline rules and a boxed, printed-label panel. Reviewed as screenshots it read dated, more like a form than a current app. The second pass keeps the palette and type and changes the structure:

- **Layered surfaces.** White cards (22 pt radius) sit on the linen ground; there are no shadows.
- **One dark hero.** Today opens with an aubergine card: the calories left, the plate bar in saffron and three macro rings. Rings appear only here and in the weekly averages, where a ratio is the point.
- **The scan result** became a card: calories, a stacked protein, carbs and fat bar, three tinted macro tiles with the share of the day, and a confidence meter. The heavy label rules are gone; the label's grammar survives in the bold calorie line.
- **Progress** has a gradient area under the trend line, a range switch, and stat tiles.
- **The plan** shows each meal as a card with a slot icon, macro chips and a "Log this meal" action.

## The one bold thing (first pass)

The scan result's **nutrition estimate panel**. It borrows the label's grammar:

- an 8 pt aubergine rule;
- a heavy calorie line;
- ruled macro rows with a percent of the day's target.

It stays honest by:

- calling itself an estimate;
- showing the model's confidence.

Everything around it stays quiet.

## Motion

- The calorie numeral counts to its new value after you log a meal. That's the one orchestrated moment.
- Everything else moves only in answer to a touch:
  - a press scales to 0.97;
  - a logged meal slides into the timeline;
  - the coach's reply streams in word by word.
- Reduced motion turns all of it into instant changes.

## Copy rules

- Sentence case everywhere, and no all-caps labels.
- Buttons say what happens: "Log meal", "Save weigh-in", "Start 7-day trial".
- Errors say what went wrong and what to do next. Empty states invite the first action.
