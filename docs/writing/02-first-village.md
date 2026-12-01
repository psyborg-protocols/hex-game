# Writing review 2: the first village

Everything a player reads at their first village: arriving, the elder's ask, the market, the
workshop and its shifts, errands, the notice board, and a bed for the night.

**How to mark it up.** Reply by number: `2.4 ok`, `5.3 → "your line"`, or `6.2 drop`.
**✋** marked a call I'd rather you made. **done** marks lines already settled, to confirm or
overrule. **A line you don't answer takes the Proposed version.**

The rules we're working to:
- No numbers, levels or menu names in speech, narration or thoughts. Exact figures only where
  you ask for them: on hover, in the market's price tags, in the pack and craft screens.
- Original and right for the setting, nothing colloquial. Plain statements over idiom.
- Show, don't tell: an icon over a word where one says it.

---

## Answered and applied (1 December)

Your answers are in; lines you left take the Proposed version. What changed in the game:

- **F** kept: the notice board stays. 3.1 (reading the rock) is cut; 3.2 now reads "A village
  that trusts you lets you use its hearth, its workbench or its forge while you are there."
- **G** the master no longer speaks on a beat: each turn of a shift has an even chance, about
  0.8 lines a shift in all (`MASTER_SPEAKS` in jobs.js).
- **1.1** "Oho! A village!" **1.3** no words for trust: pointing at a village shows its name in
  gold if it trusts you, a dull red if not. **1.4** (changed later) "Visit Bramstead" for every village,
  and beside it "Trade at Bramstead", which walks you in to the market, where the village trusts
  you.
- **2.5** "You don't have enough yet."
- **4, the market.** The number on a good is now how many the stall has left, not how many you
  carry. A village's own plain goods (a farm's grain, a mason's stone) never run out and show no
  number; its own tools and gear are two of each, anything it buys in from elsewhere a few, and
  sold out greys the slot. What you sell them goes back on the stall. Every moon the stall is
  stocked afresh. Buying says nothing (the purse drops, the thing is in your pack); selling
  floats "+2 gold"; "You can't afford that."; a lent tool "isn't yours to sell. It belongs to the
  carpenter."
- **5.1** the job's name once, as the card's title, your rank under it. **5.3** the wage
  exactly: "It pays 3 gold and fresh bread." / "It pays 3 gold, and you learn something of the
  trade." **5.7** "An apprentice who serves well becomes a journeyman, and is given an iron axe of
  their own." **5.8** gone from the card: a journeyman finds "Journeyman's discount" at the foot
  of the market, with the lower prices in green.
- **6.1** "At the carpenter's shop in Ashford", with a bead per turn lit as it passes, and a
  sound of the trade each turn (a knock of wood, a chip of stone, an anvil's ring, a thump of
  dough, a mug's clink). **6.2, 6.3, 6.8** as proposed (the shift's gains float one after
  another). **6.13 to 6.17** as proposed, "a lord's wall".
- **Better journeyman gifts:** carpenter an iron axe, mason a pickaxe, smith iron tongs,
  innkeeper a leather pack. The baker still gives none (a shift there pays in bread).
- **7.3, 7.4, 7.7** as proposed. **7.8** "You let the carpenter of Ashford down."
- **8.2** the price is a coin beside "Sleep at Ashford". **8.3, 8.4** as proposed.

## 1. Arriving

| # | Where | Now | Proposed |
|---|---|---|---|
| 1.1 | Thought, first village seen | A village. If they come to trust me, I could trade there, or find work. | done |
| 1.2 | Over you, on arrival | Bramstead | (keep) |
| 1.3 | Pointing at a village | Bramstead, farmers · trusts you | Bramstead, farmers · friends ✋ ("trusts you" reads like a status flag) |
| 1.4 | Action wheel, outside | Visit Bramstead / Trade at Bramstead | Visit Bramstead, always. What happens inside says the rest. |
| 1.5 | Action wheel, inside | Market · (workshop) · Inn · Notice Board · Leave | (keep) |

## 2. The elder's card (a stranger)

| # | Where | Now | Proposed |
|---|---|---|---|
| 2.1 | First visit (one of three, per village) | "We don't trust strangers. We are running a little short on berries, though..." / "We don't know you, and we won't trade with anyone we don't know. Still, we could use some berries..." / "Strangers get nothing here. Though we are short of berries this season..." | done (yours) |
| 2.2 | Later visits | "What have you got for us?" / "Have you got anything for us?" | done (yours) |
| 2.3 | The ask | (item in a slot) 4, a bead for each you carry · [Hand them over] | (keep: it shows rather than tells) |
| 2.4 | Handing over | The elder takes what you brought. "You'll do. Our stalls are open to you now, and so is our door." | (keep) |
| 2.5 | Not enough (the button is greyed, so rarely seen) | They need 4 Log. You have 2. | You don't have enough yet. |
| 2.6 | Already trusted | They already trust you. | (keep) |

## 3. The notice board (if F keeps it)

| # | Now | Proposed |
|---|---|---|
| 3.1 | Those who look closely at the world learn to read the rock, and the rock tells them where the ore lies. | (keep; it hints at Prospect without naming it) |
| 3.2 | Be a friend to a village, and its hearth, its workbench or its forge is yours to use while you stay. | A village that trusts you will let you work at its bench. |
| 3.3 | Most villages will take on a willing pair of hands for half a day, once they know you. | (keep) |
| 3.4 | Button: Read another | done |

## 4. The market card

The stall is now a row of goods in sunken slots, each with a coin price; your gold in the
corner; "Sell from your pack." and the pack open beside it, each item showing its price.

| # | Where | Now | Proposed |
|---|---|---|---|
| 4.1 | Under the goods | Sell from your pack. | (keep) |
| 4.2 | Bought | Bought Stone Axe for 6g. | No sentence: the coin counter drops and the item goes into the pack ✋ |
| 4.3 | Sold | Sold Log for 2g. | +2 gold, floating (no sentence) |
| 4.4 | Can't afford (dimmed, still clickable) | Not enough gold. | You can't afford that. |
| 4.5 | No room | No room to carry it. | (keep) |
| 4.6 | Raided | Raiders came through in the night. The stalls are smashed; come back tomorrow. | done |
| 4.7 | Selling a lent tool | That Stone Axe was lent to you by Ashford. It is not yours to sell. | That axe isn't yours to sell. It belongs to the carpenter. |
| 4.8 | Selling a structure | That is not yours to sell. | (keep) |

## 5. The workshop card

| # | Where | Now | Proposed |
|---|---|---|---|
| 5.1 | Heading | Carpenter's Shop (card title), then again inside: Carpenter's Shop · Hand | Card title only; your rank under it ("Hand") ✋ is "Hand" clear as the first rank? |
| 5.2 | About | The carpenter will take on a helper for half a day's work. / (inn) The innkeeper needs hands for the supper trade, from late afternoon into the night. | done |
| 5.3 | Pay, in words (figures on hover) | The work pays a few coins and something of woodworking. | The work pays a few coins, and you would learn something of the trade. (bakery: "...and fresh bread"; inn: "...and a bed for the night") |
| 5.4 | Buttons | Work half a day / Work the evening | done |
| 5.5 | Refusals | Nobody here is hiring. · The carpenter turns away from you. You will not be taken on here again for some days yet. · The raiders have been through. Nobody is working today. · You have worked your half-day. The rest of it is your own. · Not tonight. The whole village is barring its doors against the raid. · The supper trade starts late in the afternoon. Come back then. · The supper trade is already under way. Come back tomorrow afternoon. · The workshop is shut for the night. Come back in the morning. · Too little daylight left for a half-day's work. Come back in the morning. | (keep all) |
| 5.6 | Next rank, as a hand | Keep coming back, and the carpenter may take you on as an apprentice. | (keep) |
| 5.7 | Next rank, as an apprentice | Prove yourself on an errand and keep at it, and in time you will be a journeyman. The carpenter's journeymen work with tools of their own. | Drop the second sentence: let the gift be a surprise. |
| 5.8 | As a journeyman | As a journeyman, you pay at the stalls what their own people pay. | (keep) |

## 6. A shift

| # | Where | Now | Proposed |
|---|---|---|---|
| 6.1 | The banner | Working at the Carpenter's Shop in Ashford · turn 2 of 6 | At the carpenter's shop in Ashford, with six beads filling in as the turns pass, like the day's clock |
| 6.2 | Reporting in | You report to the carpenter at the carpenter's shop. | You report to the carpenter. |
| 6.3 | First shift | The carpenter looks you over. "I don't know you, but I can use another pair of hands. Show me what yours can do." | "I can use another pair of hands. Show me what yours can do." (they know you now: only a trusted village hires) |
| 6.4 | Hurt | You are hurt. The shift is over. | (keep) |
| 6.5 | Raided | Raiders! Everyone runs for the walls. | (keep) |
| 6.6 | Stop | You down tools early. (+ You are paid for the time you put in.) | (keep) |
| 6.7 | Done (narration) | The work is done, and the carpenter pays you. (bakery: ...with something from the oven besides) | (keep) |
| 6.8 | Done (floats) | + 3 gold, 2 Bread, woodworking | +3 gold · +2 Bread · +3 Woodworking, as separate floats like "+7 Mind" |
| 6.9 | Taught all they can | "There is little more I can teach you at this bench. The rest comes from your own hands." | (keep) |
| 6.10 | Apprentice (card) | Apprentice carpenter — "You keep coming back, and you keep getting better. From today, you are my apprentice." | (keep) |
| 6.11 | Journeyman (card) | Journeyman carpenter — "You have earned the name of journeyman. This stone axe is yours now. Make good things with it." | (keep) |
| 6.12 | Gift, pack full | The carpenter has a stone axe for you, if you can make room to carry it. | (keep) |

**The masters' lines.** Eight a trade, all fine but these:

| # | Trade | Now | Proposed |
|---|---|---|---|
| 6.13 | Baker | Whole village eats what comes out of this oven. That is a fine thing to be part of. | The whole village eats what comes out of this oven. That is a fine thing to be part of. |
| 6.14 | Baker | Flour on your nose already. You'll do. | There is flour on your nose already. You will do. |
| 6.15 | Innkeeper | Watch how the old cook seasons the pot. That is half of homesteading, right there. | Watch how the old cook seasons the pot. Half of keeping a house is in that. |
| 6.16 | Smith | Watch the colour, not the clock. Cherry red, then strike. | Watch the colour of the iron. Cherry red, then strike. ("clock" is out of place) |
| 6.17 | Mason | That block would sit in a castle wall. Well done. | That block would sit well in a lord's wall. ✋ or keep "castle" |

## 7. Errands

| # | Where | Now | Proposed |
|---|---|---|---|
| 7.1 | Given | An errand for Ashford. "Bring me four logs. I need them here by the day after tomorrow, around midday. Take my stone axe, and see that it comes back to me." | done |
| 7.2 | Workshop card, heading | Errand · due the day after tomorrow, around midday | done |
| 7.3 | Workshop card, rows | (log icon) 4 × Log · you have 2 | (log icon in a slot) 4, with beads like the elder's ask |
| 7.4 | Workshop card, the loan | Lent to you: Stone Axe. It goes back when you hand in. / Bring it all, then hand it over here. | The carpenter's stone axe goes back with them. / (drop the second: the button says it) |
| 7.5 | Short | You are still short: two logs. | (keep) |
| 7.6 | Handed in | "Just what I needed. Here, this is yours." You hand back the stone axe. (+ 7 gold) | (keep) |
| 7.7 | Corner note | Errand for Ashford: 4 Log ✓ · due tomorrow, around midday | Ashford: (log icon) 4 ✓ · tomorrow, around midday |
| 7.8 | Missed | You let Ashford down: the errand is overdue. "I asked for them in good time, and you never came. Find your work elsewhere for a while." | You let Ashford down. "I asked for them in good time, and you never came. Find your work elsewhere for a while." |
| 7.9 | Tool taken back | Ashford takes back what it lent. "You kept my stone axe. I will have that back." | (keep) |

## 8. A bed for the night

| # | Where | Now | Proposed |
|---|---|---|---|
| 8.1 | Inn card | Beds are for after nightfall. / A warm bed until morning. / A bed is yours tonight, for the evening's work. · [Take a bed (coin) 5] | done |
| 8.2 | Action wheel | Sleep at Ashford (5g) | Sleep at Ashford, with the coin icon and 5 ✋ or no price at all |
| 8.3 | Can't pay | Sleeping in Ashford costs 5 gold. | You can't afford a bed in Ashford. |
| 8.4 | Waking | You paid for a bed at Ashford, and slept warm. / You slept in a bed at Ashford, on the house. | (keep the first) / You slept in a bed at the inn, for your evening's work. |

---

## Left over from the first draft's layout notes

The village redo dealt with most of them: the stacked screen is now separate cards, the market
is slots with coin tags, and the elder speaks first. Still open:
- The staff price is a struck-through number on the tag; a small mark on the stall might say
  "staff price" better.
- The workshop card shows the job's name twice (5.1).
