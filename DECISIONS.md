# Decisions

- **A plain real-time strategy first, one secret on top.** Players gather wheat and timber, hire people, fight with health bars and take villages. The only secret is who hides under the rival's hoods, above all which one is the king. Earlier versions (instant kills by role, flags only for kings, four kinds of forged clues) were hard to follow and were dropped.
- **Fighters act on their own.** Idle fighters attack rivals within 12 m. "Guard the king" makes them follow him.
- **An escort works.** A king with a fighter nearby takes half damage, and two raiders lose against four guards (see the tests).
- **How a king is found.** A fight drops the hood, the spy looks under hoods from 9 m, and kings leave golden footprints. A false crown forges them for a minute.
- **Only rival footprints are drawn**, in the rival's colour, and only where the rival walked unseen. Otherwise golden tracks would point at whoever is in plain sight.
- **Everyone can gather, peasants carry twice as much.** A king can pose as a farmhand.
- **Villages belong to whoever stands in them.** A wall, gates and bunting in the owner's colour make each one read as a single place.
- **Castle archers** cover the home green, so early rushes fail.
- **New name after every disappearance.** Rival units get a fresh random id whenever they come back into sight.
- **Hints weigh the odds.** The goal panel shows one next step and never sends a weak group against a castle.
- **Solo play runs the same `Room` in a worker of the page** (`client/src/desk.ts`), so that a step of the rules never costs a frame. It waits for a page that is three snapshots behind. Where a worker cannot start, the same desk stands in the page. The bot receives the filtered snapshot a human would get.
- **One Node process, no database.** Rooms live in memory. Use a single instance.
- **Loudness is measured, not guessed.** `scripts/levels.py` writes a gain for every file; volumes in `sfx.ts` and `music.ts` start from equal loudness.
- **Music comes from Warbell, effects are made for what they show.** A sound borrowed from another game's action always felt wrong: an arrow is not a sword swing. Tension changes only with what the player can perceive.
- **Style reference:** `reference/dolina.png`.

- **Every blow has a wind-up.** The rules announce it (`wind`), then it lands (`hit`), so animations, sounds and numbers match what really happened. Each role has one signature attack: sweep, fire on a marked spot, stab.
- **Fighters stand apart.** People in a fight keep 3 m from each other; a readable fight beats a realistic crush.
- **The battle bar** compares strength from what this player can see, so it never leaks who hides under a hood.
- **Towers are units that cannot move.** They share health, sight and targeting with people. They do not count as presence in a village.
- **Regions and skins differ in looks only.** Obstacles are symmetric under a half turn, except the houses of villages (below). Two equal skins are never shown together.
- **Lands of the stronghold mode grow into each other.** The painted border (`seam()` in `ground.ts`) wanders, leaves islands and mixes both colours over 13 m each way, and plants follow it through `landAt()`. `biomeAt()` stays the plain answer for everything else. Grass is muted, mottled and grows in drifts: bright even tufts looked like a cartoon.
- **Faces of a model never share a plane.** `unfight()` in `geo.ts` lifts the later one by a centimetre when a model is built; two overlapping faces in one plane flicker as the camera moves.
- **Worked ground under a building is `soil()`**, bumpy and with an edge that takes the colour of the land. A flat plate looks like a carpet on the grass.
- **Orders leave still marks at the goal and nothing on the way.** Moving dashes for a whole army were a nuisance.
- **Every village of the stronghold lands has its own plan, houses, square and landmark** (`PLANS` in `map.ts`, `THEMES` in `villages.ts`). Houses are therefore the one kind of obstacle without a mirrored twin. It stays fair because each village has four houses, so four workers, all outside the capture ring and clear of the roads; `tests/siege.test.ts` checks it. The plan is turned to where the roads leave the most room.
- **No triangles in the ground.** The meadows (`meadow()` in `ground.ts`), the shader over them and `soil()` under buildings used to be cut into flat pieces. From some distances their outlines were all one saw. Colours and light now run from one point into the next.
- **Nothing on the ground of these lands ends along a line.** `cover()` in `ground.ts` paints forest floors, yards, village ground, gravel, mud and field edges: the edge wanders, thins out and leaves crumbs. A forest floor follows its trees and village ground follows its houses, not a circle.
- **Weather is drawn from the match seed** and is the same for both: fog shortens sight, rain and storms wash footprints away.
- **One depth buffer feeds the post-processing**: contact shadows, haze, soft focus (high quality only). Low quality skips all of it.

- **Icons are renders of the models** (`world/portraits.ts`), redrawn in the chosen skins, so an icon looks like the thing on the map. Pictures come first in the interface; words appear only where a picture cannot do.
- **The bottom panel shows only who is selected**, one chip per kind, and the chips filter. The selection stays after every order; only a click elsewhere or Escape clears it.
- **Mouse as in Stronghold:** right drag always moves the map, a right click without movement is an order, and the screen edges scroll.
- **Nothing falls from the sky.** Rain and snow particles looked wrong when zoomed out and hid the fight. Weather is light, haze and sound.
- **People are drawn as instances** (`world/crowd.ts`) and effects are pooled, because creating and dropping materials in a fight stalled the picture. `Stage.pace` lowers the resolution when frames take longer than 23 ms.

- **Walls stop only the rival.** The owner's people walk through and the piece sinks like a gate. The path search treats rival walls as costly, not solid, so an army goes around or breaks the piece in its way and then carries on.
- **Pits are the second secret.** The snapshot leaves them out unless a spy stands within 9 m.
- **Surprises are fair.** Dens, shrines and landmarks mirror each other, chests appear in mirrored pairs, and only their content is random. Beasts are a third side that never gets a view.
- **Built for 70 a side.** Sight is a list of circles rebuilt twice a step, at most two people a step search for a way around while chasing, a group shares the leader's path, people off screen are not drawn, and snapshots are compressed.

- **A handicap, open to both.** Each seat plays easier, even or harder; the host sets both, the guest only their own, and any change cancels "ready". It scales income, work, damage given and taken, and the stock at the start. It never touches speed, sight or hoods, so it reveals nothing.
- **Fire that lands is an event of its own** (`blast`), sent to whoever sees the spot. Clients used to guess it from the wind-up, so a witch who fell still burned the grass.
- **Muted light.** Greens and blues are toned down in the last pass, shade is cold and firelight warm, close to the reference. Low quality tones its colours in the material shader.
- **High and Ultra** share a restrained filmic grade, glow and depth of field with a wide, sharp playing area. Ultra increases sampling quality and adds light shafts cut by the shadow map, reflections in the water, short contact shadows and thicker grass. The extra grass hides nobody; it is a matter of looks. Ultra drops its extras before lowering resolution; a slow machine later tries once to step back up.
- **Animals move by distance.** A gait advances with the ground covered, so a slow frame never makes a deer leap.
- **A gallery for models:** `gallery.html` under `npm run dev` shows every model on its own.

- **A crowd sounds like a few people.** Each kind of sound has a shortest gap (`GAP` in `client/src/sfx.ts`), steps and work stay far below fights, and what is out of earshot is silent. Someone who comes into view has not just dropped a hood, so nothing is heard.
- **Two languages, one source.** The Polish sentence is the key of its English version. Changing the language reloads the page, so it is offered only in the menu.
- **Voices keep the secret.** Only own people speak words. Cries of pain are the same for everybody, so a hood hides the voice too. They come from nine different men, chosen without a look at who was hit, and at most one cries out in pain every second or two: four takes of one actor made a battle sound like a single man with a bad back. One person talks at a time, and answers have a pause between them.
- **Three lords, three ways to wage war.** The player picks one for every bot in its row at the table. Gromisław marches early, often and without a ram, builds little and gives up sooner (`CFG.siege.lords`). He is the easier one: he won 12 of 48 matches against the baron, and 1 of 16 after the land for four came, but he leaves no peace at the start. His herald is a trumpet bent out of tune in post-processing, since the generator only plays clean notes. Countess Żałoba is the hardest: pits before both gates, up to fourteen archers, and soldiers who stay inside until somebody is at the wall, so that she still has an army when the assault breaks and can follow it home. She won 8 of 12 matches against the baron on the normal level, 2 were his and 2 a draw. Her first version only defended, and 8 of 9 matches ended in a draw: the spare archers have to march too. She is content with five villages, and that is where to hurt her.
- **The lords of the stronghold mode speak.** Baron Lichwa, Gromisław and Countess Żałoba live in the page only (`client/src/rival.ts`) and remark on what the player's own snapshot shows: villages changing hands, blood on either king, a long calm. They wait for the advisor and speak at most once in 75 seconds. After four minutes without a remark a lord talks about himself (`chat`), so a quiet match still has a rival in it, and he answers the player's offers in person instead of the advisor. Every line of a kind is heard before one comes back. The portraits load with the page and he waits for his face. Two remarks of the countess, about somebody in her pit and about a failed assault, come after 25, because they are about that very moment; the pits still stay unseen until somebody falls in.

- **A calm picture while the view moves.** Shadows snap to whole texels along the light, grass takes the light of the ground, and `post.ts` blends each frame with the ones before. People and beasts mark themselves in alpha and are left out, or they would smear.

- **Mostly sunshine.** Evening starts at nine minutes and comes together with the closing fog. Bad weather, fog most often, lasts about a minute at a time.
- **Debug window (F3).** Light, weather and speed for tuning by eye. Resources, speed and weather of the match change only in training; in a duel it touches only the own picture.

## Stronghold mode, first version
- **Two games, one engine.** `Siege` extends `Sim` and overrides small protected methods; the hooded mode keeps its rules and its tests. New stronghold features belong in `siege.ts` and `CFG.siege`.
- **A land for each match.** Everything in `map.ts` is a live binding, and a simulation calls `useMap` before it does anything, so a server can host both lands at once. Never copy a map value into a constant outside a function; use `onMap`.
- **No hoods here.** Bluffing and walls pull in different directions, so in this mode everyone is in plain sight, and there are no footprints and no closing fog.
- **Grid of four metres.** Walls are edges of the grid and bend around a corner in one drag. Own walls stop their owner, which gives gates a purpose. The fence map keeps soft bits (rivals break through) apart from hard bits (nobody passes).
- **Villages work by themselves.** One worker for every standing house carries goods to the granary. They are not under command and do not count towards the limit, but they can be ambushed on the road.
- **Houses, lairs and the wild growth give way.** Whatever stands on open land can be removed. Only the keep and the granary cannot.
- **Rams, not swords.** People strike walls at a fifth of their strength, so a good castle needs siege engines.
- **Stronghold battle audio.** Approaching armies and keeps never start a musical cue. Only a large fight with local hits ducks the playing track by 8 dB, with a five-second hold. Smaller fights keep the music and the sound field together. Visible volleys count even without soldiers on the walls. The field sounds follow the camera (`client/src/tension.ts`, `client/src/sfx.ts`).
- **An economy of buildings.** Nobody orders peasants around here. People arrive while there is room and wheat, take the empty places at huts, farms and quarries, and wait at the fire otherwise. A soldier is one of those who wait. Everybody eats, so a big army needs farms.
- **Bread is what soldiers cost.** Grain used to pile up by the thousand. Now a mill turns it into flour and a bakery turns that into bread, so the surplus becomes an army and there are two more buildings worth burning. The mill always leaves some grain for the people to eat.
- **Huts get dearer one by one, forests grow back slowly.** A hard limit on huts was reached in every match. Now the price and the forests set the limit, and a forest feeds about one hut.
- **Peasants build.** A site is only a plan until the first peasant swings his hammer: rivals do not see it, it blocks nobody, gives no sight and costs nothing to give up. One may plan anywhere within `land` metres of the own keep, and quarries and mines on any deposit except near a rival keep; an unseen building in the way shows only when the builder gets there, so a refusal never gives anything away. Rival soldiers within `foeGap` stop the work and may smash the scaffold. Every site gets one builder before any gets a second; when nobody is free, up to `draft` workers leave their places, otherwise a full economy could never grow. Every refusal says why. Workplaces matter by distance: a woodcutter walks to the forest, to his hut and to the granary.
- **Stone** comes from quarries and pays for strong walls and better towers. A quarry stands only on a pale outcrop, as a mine stands only on ore, so the outcrops are worth a fight. Slow quarries on plain grass made them pointless.
- **Iron makes the middle of the land worth a war.** Bread alone let everybody sit at home. A mine stands only on a deposit (`ORES` in `map.ts`): a poor one lies close to every keep, so nobody is locked out of knights, and rich ones, 2.2 times faster, lie between the castles. The smith needs iron and wood, and rests when there are 30 arms in store, so he does not burn all the timber.
- **Arms are for knights and riders only.** A spearman, an archer and a bomber cost none, so whoever loses his mine still has an army. Bows and armour as separate goods were left out: more to read, nothing new to decide. Everyone starts with a few arms so that the first knights do not wait.
- **Horses, spears, bows.** A rider is the fastest and strikes 1.9 times as hard after nine metres at a run, and is strong against everybody who shoots. A spearman is cheap and more than twice as hard on riders, and arrows are hard on him. The table is `versus` in `config.ts`. Riders do not climb walls and do not wait for the rest of a column.
- **The height of the land is a rule** (`shared/relief.ts`). It used to live in the page only. Hills are symmetric, nothing stands on a steep slope, and whoever is higher strikes up to a quarter harder and shoots up to 4 m farther (`CFG.siege.slope`, `CFG.siege.hill`). Walls bear steeper ground than houses. The yard of a castle is always level, so every plan of a castle still fits.
- **Lands with one idea each.** The pass is snow with a plateau that commands both ways through and holds the only free outcrop; the balk puts two castles 150 m apart with one village between them. Each has one biome and a few spots of others: all seven at once was too much to look at.
- **Heights made by hand are mounds** (`MOUNDS` in `map.ts`): a level top, crags nobody climbs, and ramps. Bots do not hold the plateau on purpose yet.
- **Castles at each other's gates** (`CFG.siege.close`) go to war sooner and their kings are less tough. With the usual numbers 5 of 9 matches of two barons on the balk were a draw, afterwards 1 of 12.
- **The row of lands at the table is always there**, also when there is nothing to choose, so that the page never moves.
- **Bots look for a level place for their extra cottages.** With fixed places half of them fell on slopes; the castle stopped at 60 people, and hard Gromisław won 3 of 16 matches against an easy one instead of all.
- **Losses hurt.** New people come every nine seconds. When they came every five, most sieges between bots never ended.
- **Faint tracks, no roads.** Players build where they like, so the realm shows only trodden grass between villages, and no lamps.
- **Left for later:** people on top of walls, a moat, gold, a catapult, rebuilding of village houses.

## Balance, bot against bot
Stronghold mode with iron, riders and spearmen, 32 matches: blue won 50%, red 41%, 9% were a draw, median 22 minutes. Two against two, 12 matches: 4 to 7 and one draw, median 27 minutes.

Before that, stronghold mode with the economy of buildings, 32 matches: blue won 19, red 13; the last 20 of them ended 10 to 10. All were decided, between 10 and 34 minutes, usually about 17.

Hooded mode:
Even against even, 40 matches: blue 55%, red 45%, within the noise of this sample. Median about 15 minutes. One step of handicap wins about 70% of matches for the favoured side (light against even 67% of 40, even against heavy 72% of 32), two steps about 88% of 16. Bots do not tell whether the game is fun: tune `shared/config.ts` after real matches.
- **Walls carry people.** The steps are inside gates and towers, so a wall without either cannot be manned. Up there bows reach farther and arrows from below hurt less; swords reach nobody there. A wall is opened by rams, catapults and bombs.
- **No spies and no ladders in the stronghold.** There were too many kinds of soldiers to choose from. Spies stay among the hoods. Nobody sees a wolf pit in advance any more.
- **The bot assaults together.** Soldiers and rams meet out of bowshot, then walk to the wall side by side. When they arrived one by one, most sieges ended in a stalemate.
- **Distances of a stronghold are measured from the keep**, not from the courtyard: both keeps face the camera, so the courtyards are not mirror images.
- **Looks are chosen by position** (`look` in `world/fort.ts`), so both players see the same cottage and the server knows nothing about it.
- **Small things are drawn only from nearby.** Patches of grass and flowers know how far away they are worth drawing (`Woods.thin`), and from high up people leave their weapons out and shadows refresh less often.
- **People leap onto walls.** Stairs meant that a right click did nothing until a gate or a tower was in the right place. Any wall can be manned now, and own walls come first when somebody right-clicks near one.
- **Building has two stages**: scaffolding that rises storey by storey, then the finished house in a cloud of dust. Stretching the finished model upwards looked wrong.
- **Work is drawn where it happens** (`world/trades.ts`): the rules only know that somebody works in a forest or a quarry, and the page finds him a tree, a rock or a row. Limbs have joints, feet follow the ground covered, and tools report the moment they hit, so sounds and chips keep time.
- **Nobody stands about without a reason.** People without a place help to build and mend, sit by the fire or stroll; at most ten wait at once.
- **The land is an island** (`world/coast.ts`, `world/beyond.ts`). The country that used to go on behind the cliffs was drawn more simply than the map, and it showed.
- **Mountains are drawn with a brush, not a ruler.** Mounds are bent, ragged lines of changing width that rise to a crest; a straight ridge with a flat top read as a ditch.
- **Out of sight means darker, not paler.** A pale fog of war washed out the whole picture.
- **Music rests.** A piece plays for a minute or two, fades, and leaves the wind and the birds alone for a while.
- **Dachshunds take no part in the rules.** They follow the king only in the stronghold mode; in the hooded one they stay at the castle, or they would give him away.

## Three and four players

- **Teams instead of a second player on the same castle.** Everybody has a castle and a ruler of his own; allies share their sight and pass each other's gates. A lost ruler takes the kingdom along, and its player watches the rest.
- **Square lands for more than two.** Each corner is a reflection of the first, so every castle has the same villages, forests and stone. Allies always get neighbouring corners.
- **Smaller kingdoms, weaker rulers.** With four kingdoms each holds fewer people, villages bring more and rulers are less tough, so that a siege ends (`roomCrowd`, `haulCrowd`, `kingToughCrowd`).
- **A look is only a look.** Colours, hair, extras and the queen change no number. Under the hood everybody is alike, whatever was chosen.
- **Rings on the ground only under the pointer and the selected.** A ring under everybody made people look like tokens.
- **Rival buildings are seen from farther away than people** (`sightHouse`).
- **Diplomacy only in the stronghold mode.** Allies see each other's people, and in the hoods mode that would give the king away. Goods can go to anybody, rivals included. An alliance needs one side that stands alone and somebody left to fight, so the match always has an end.
- **The last screen fits without scrolling.** One card per kingdom, one chip per kind of unit (left / ever served). A second page shows goods over time; the books (`Summary.goods`) reach the players only when the match is over.
- **A pact is not a shared victory.** Only a team chosen at the table (`sworn`) wins together. When nobody but friends by pact is left, the match goes on, and a bot ends the pact after a while (`truce`). Such an end is no betrayal: everybody keeps his soldiers.
- **Betrayal costs the whole army, and nothing says so.** The soldiers go over to the betrayed ally and turn on their old king after a few seconds. The page only asks "Na pewno?"; do not add a hint to the panel, the rules or the README. That surprise was asked for.
- **Bots answer everybody and address only people.** They weigh goods by what they are short of, want a margin from rivals and never trust anybody who has betrayed once.
- **One bar with three pages at the bottom.** Economy, defence and army, each thing with its name, key and price. Nothing is greyed out in silence: a click says what is missing. Arrows show how wheat becomes bread, the purses show income per minute, and a workplace that waits says for what.
- **Questions of the advisor are rare and simple** (`CFG.siege.fate`): one in 7–9 minutes, never in a fight, no repeats until all have been asked. They only move goods, people and news, or use a blessing that exists already. Ideas that need new rules for fighting or walking were turned down on purpose.
- **His questions are voiced in Polish only.** The English version shows the text.
- **The witch does not speak.** Her voice was not liked. Workers of the stronghold talk instead: rarely on their own, and whenever they are clicked.
- **The store shows what is in it.** A granary for grain, flour and bread, and a storehouse for timber and stone. The doors stand open while there is something inside. The stores of others keep their doors shut, because stocks are a secret.
- **A trade is a small scene, not a gesture.** The miller tips sacks into the hopper and shovels flour; the baker kneads, bakes and lays out loaves. The steps are in `duty()`, and the strokes move things in `MOVING` (dough, flour bin, loaves).
- **The hussar is a figure on a horse** (`world/rider.ts`). His legs are placed by where the hooves stand, walk and gallop are different gaits, the lance comes down when somebody is ahead, and on a fall the horse goes down and throws him. Each hoof beat raises dust and makes a sound.
- **The smith works in three steps:** bellows, hammer, water. The glow of the blade, sparks and steam follow his strokes, and so does the sound. The rack fills as he works. It is scenery and does not show the stock.
- **Sounds of the mine, the smithy and the hooves are computed, not recorded.** They were made from noise, tones and existing files of the game.
- **The panels are small on purpose.** Seven kinds of goods, eight workplaces and nine things to hire made the bars crowd the picture, so icons, cards, buttons and the map shrank by about a quarter. A new element has to fit a window 1024 wide.
- **Small things answer a touch.** Hens, the cat by the granary, wild animals, buildings and the doors of the store react to a click. They change nothing in the rules. New ones should be few, quiet and cheap.
- **The camera stops at 210.** Seeing the whole land at once was slow and pointless; the small map does that.
- **No roads painted across the stronghold lands.** They were taken out on purpose; people walk where they like.
- **The barracks have a yard** (12 by 16 m, a house and fenced ground in front of it). The three recruits are scenery in `drill.ts`: always as many, so a rival learns nothing from them, and they run inside when enemies come close. They stop resting while soldiers are being trained.
- **Workshops hum only for their own side.** A sound of a rival's mill would tell that somebody works there.
- **The stronghold mode comes first.** It is the one being developed; the hooded mode only has to keep working.
- **Room for hundreds of people.** Sight is kept in squares of 12 m, a group shares the way of its leaders instead of everybody looking for his own, and open land around a fence is remembered until the fence changes. `npm run bench` shows what a crowd costs.
- **Snapshots travel as differences** (`shared/wire.ts`), one packer per connection, made only from what `view()` has let out. The first one after joining is whole.
- **Shadows and silhouettes use rougher shapes, and so do people far away** (`client/src/world/coarse.ts`). The step comes when the difference is about one pixel. All figures go through the same function, so hooded ones stay alike.
- **Three levels of bots, none of which cheats** (`CFG.bots.skill`). Easy looks at the land rarely, leads a small army and builds in wood only. Hard looks often, strikes the weakest, saves the wounded, leaves a lost fight and marches with more people after a march that failed.
- **Three styles, chosen for each bot** (`CFG.siege.lords`): the patient baron, hasty Gromisław and Countess Żałoba, who waits for guests. Where three or four kingdoms play, she keeps the castle of her land and adds pits before its front gates. Level and style are separate choices.
- **A castle that has just lost its army is attacked at once** by normal and hard bots (`CFG.bots.counter`), and nobody waits for more soldiers when there is no room for them. Without this, matches of bots went on for forty minutes.
- **An army forms ranks on its own** (`shared/march.ts`, `CFG.siege.march`), only in the stronghold mode and without any button. Five or more people who go 30 metres or farther walk in ranks: blades, then thieves and the king in the middle, then bombers and archers. They close up in gates and on bridges. The march starts at once and the formation comes on the way, so that a retreat is never late.
- **The army goes at the pace of its slowest, and home everybody runs for himself** (`CFG.siege.march`). Rams roll behind the ranks and are never left alone; when a third of the people fight, the rest nearly stops. A move that ends near the own castle may be a retreat, so nobody waits there.
- **Each role has a pace of its own, in the stronghold only** (`CFG.siege.pace`). Among the hoods everybody walks alike, or the pace would give the role away.
- **Bombers instead of witches in the stronghold** (`bomber`). Small bombs, a short throw, good against walls. When one falls, the bombs he carried go off. The witch stays among the hoods.
- **Two stances besides the usual one** (`CFG.siege.stance`): fury chases every rival, also on the march; hold keeps the place. Only the owner sees them (`MyUnit.stance`). Bots use neither: with fury Gromisław threw his people away one by one, and a third of the matches ended in a draw instead of one in twelve.
- **Whoever has enough people on him is left to them**, except by the furious and those who hold. When everybody near ran to every fight, defenders could not be beaten and six matches of ten were draws.
- **A line of battle** (`Siege.line`, `CFG.siege.line`): people sent at one target arrive together, swords first, and archers and bombers step back behind the swords between two shots. Without swords nearby they stand and fight, so that archers alone cannot run in circles for ever.
- **Shields and bows are held upright, whatever the arm does, and long tools go around the body** (`Figure.grasp`). They used to turn with the arm: a bow lay flat at the shot, a shield looked like a tray, and swords went through helmets. Both hands of an archer are placed on the bow and the string.
- **Stronghold pursuit.** A damaging hit slows a fighter by 20% for 0.6 seconds. More hits refresh it without stacking. Archers use their full firing range even when other soldiers cover the target. Fury engages visible defenders within 28 metres, then hostile buildings. Explicit targets and retreats home take precedence.
- **Sound controls.** Effects cover UI and combat, world ambience includes weather, work and steps, and the voice control covers dialogue, animal calls and battle cries. One speaker comments on a village changing hands.
- **The view from above is not silent.** Town, workshop, village and nature sounds used to stop at a zoom of 120, close to where most of a match is played. Now they fade slowly and never go silent, and the listening circle grows with the height (`earshot`), since more of the land is on the screen. Workshops still sound only for the own side.
- **The camera turns with Ctrl and a drag**, and Home points it north again. Panning, stereo and the shadow box follow the turned view. Ctrl with a click keeps its old meaning.
- **One barracks per kingdom**, including the construction site. A Templar trains for four knights’ worth of bread and arms and takes one place in the army. His 320 health, 36 damage and fourth-blow sweep let him defeat two knights in the open and fall to three. On normal and hard the lords can hire one per five regular knights when they can still afford a replacement knight.
- **The host may run the match** (`shared/engine.ts`), in the stronghold mode only. The table, its secret tokens and pauses stay on the server, which passes on views packed by the host's computer, so no port is opened and no address is shown. That computer knows everything, so the server is the default in a browser, everybody at the table sees the choice, and the hooded mode, which is all about a secret, has none. The installed game chooses the host, because that is what people install it for.
- **What the host's computer says is not trusted.** The server passes on only views and the end of the match, never with `<` or a backslash in them, since other people's pages show them. The host can still cheat in his own match.
- **A match dies with the computer that runs it.** A short break of the line is waited out; otherwise everybody returns to the table and the server is chosen for the next match.
- **Page, application and server compare a hash of `shared/`**, because an installed game may be older than the server.


## Stronghold commands, diplomacy and sieges

- A move with Shift appends ground coordinates. A patrol repeats a leg in each direction and engages according to stance. Only the owner sees the route and the rally point. Watchmen on walls cannot start a route. Pings are separate from visibility. They neither scout nor target units.
- Trade and pact decisions use only the ruler's view. A substantial completed deal, a gift or an honoured debt can help. Unpaid bills and theft temporarily outweigh goodwill. A betrayal still prevents a pact. The refusal timer is per ruler, so sending the same request over and over does not roll dice.
- After the opening a bot aims for its team's share of villages. A shortage can justify another raid. After a failed assault in a duel the small raiding party can also cut the rival's supplies while the main force regroups. After a loss the bot waits before retaking that flag. A late failed march calls for a larger group, with exceptions for a counterattack and a full castle. On large duel maps the next column approaches from another flank. Human players keep the same capture times and victory condition.
- Catapults can hit spotted rival buildings, cannot shoot people or climb a wall and need an escort. A stone can be interrupted during wind-up. Its impact hides the firing position from anyone who cannot see the launcher. Only a damaged, completed civilian building or barracks may burn. Fire has a fixed duration, never stacks and ends in rain or on an alliance. Debris comes from observed losses and never blocks paths.
- In four-way stronghold games the match seed rotates the four defensive plans together. No seat owns a particular opening. The initial enemy has no switching bonus. Later decisions use public village counts and respect a committed expedition. Rams prefer damaged defences and artillery can target only spotted structures.
- A demand pauses the claimant at one flag. A concession binds only the signatories and only the villages held when the agreement starts. Loss to a third party removes that village from protection. Soldiers can still fight. The recipient chooses the village or a fixed payment. All terms, payments and expiry times are checked by the simulation. A negotiated handover does not win a conquest wager.
- Bots in a room can coordinate with an existing ally. They never initiate extortion, trade or alliances with another bot. A joint attack is a shared objective with a departure time. Neither side gets control of the other's army.
- In a duel, control of all but one village on a multi-village map can justify a second catapult. A short bombardment gives the guns time to disable towers before the assault. Losing control, losing the guns or running out of time ends this option. It never grants sight or free units.
- On a larger map, two failed expeditions also justify this tactic once only two rulers remain and the opening has passed. The army still needs to pay for artillery and bring it into range.
- On Crown, a distant enemy at the edge of a countess's defences can call the local reserve into position. This must not suspend an expedition already under way at the other end of the map. A threat inside the engagement radius still gets the defenders' immediate attention.
- Lord strength and starting positions may differ by design. Compare rulers in the same seats across seeds. Four-player crossed trials rotate the castle plans independently without changing the map or the simulation seed.
- If terrain blocks the first essential building, try nearby legal plots and reserve space for the planned walls. The bot still pays the usual price and submits a regular build order. Keep mines and quarries on their deposits.
