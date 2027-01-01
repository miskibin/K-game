import { table } from './lang.ts';
import { MAP } from '../../shared/map.ts';
import type { Equipment, Fate, FateNews, GameMode, Boon, EndReason, Role, Land } from '../../shared/types.ts';
import { CFG } from '../../shared/config.ts';

const arsenal=CFG.siege.arsenal;
const factors={bows:arsenal.arrow,shields:arsenal.block,armor:arsenal.protection,gears:arsenal.siege};
export function equipmentTip(kit:Equipment){
  const percent=Math.round(Math.abs(1-factors[kit])*100);
  return GOODS[kit][1].replace('{n}',String(percent)).replace('{wood}',String(arsenal.partsSaving));
}

/** Every sentence the players read. */
export const ROLE: Record<Role, string> = table({ barn: 'Spichlerz', depot: 'Skład', armory: 'Zbrojownia', bowyer: 'Łuczarnia', shieldmaker: 'Tarczownia', armorer: 'Płatnerz', engineer: 'Machinownia', orchard: 'Ogród', hopyard: 'Chmielnik', brewery: 'Browar', inn: 'Karczma', market: 'Targowisko',  king: 'Król', knight: 'Rycerz', templar: 'Templariusz', medic: 'Medyk', thief: 'Szpieg', witch: 'Wiedźma', peasant: 'Chłop', tower: 'Strażnica', wall: 'Mur', trap: 'Wilczy dół', wolf: 'Dziki zwierz', troll: 'Troll', gate: 'Brama', barracks: 'Koszary', cottage: 'Chata', house: 'Dom', lair: 'Jaskinia bestii', ram: 'Taran', catapult: 'Katapulta', hut: 'Chata drwala', farm: 'Farma', quarry: 'Kamieniołom', mill: 'Młyn', bakery: 'Piekarnia', archer: 'Łucznik', bomber: 'Bombiarz', spear: 'Włócznik', rider: 'Husarz', shaft: 'Kopalnia', smithy: 'Kuźnia', well: 'Studnia', playground: 'Plac zabaw', dogrun: 'Tor przeszkód', dogpond: 'Staw dla psów', dog: 'Jamnik' });
export const MANY: Record<Role, string> = table({ barn: 'Spichlerze', depot: 'Składy', armory: 'Zbrojownie', bowyer: 'Łuczarnie', shieldmaker: 'Tarczownie', armorer: 'Płatnerze', engineer: 'Machinownie', orchard: 'Ogrody', hopyard: 'Chmielniki', brewery: 'Browary', inn: 'Karczmy', market: 'Targowiska',  king: 'Król', knight: 'Rycerze', templar: 'Templariusze', medic: 'Medycy', thief: 'Szpiedzy', witch: 'Wiedźmy', peasant: 'Chłopi', tower: 'Strażnice', wall: 'Mury', trap: 'Wilcze doły', wolf: 'Wilki', troll: 'Trolle', gate: 'Bramy', barracks: 'Koszary', cottage: 'Chaty', house: 'Domy', lair: 'Jaskinie', ram: 'Tarany', catapult: 'Katapulty', hut: 'Chaty drwali', farm: 'Farmy', quarry: 'Kamieniołomy', mill: 'Młyny', bakery: 'Piekarnie', archer: 'Łucznicy', bomber: 'Bombiarze', spear: 'Włócznicy', rider: 'Husarze', shaft: 'Kopalnie', smithy: 'Kuźnie', well: 'Studnie', playground: 'Place zabaw', dogrun: 'Tory przeszkód', dogpond: 'Stawy dla psów', dog: 'Jamniki' });
export const SKY = table({ sun: 'Pogodnie', rain: 'Deszcz zmywa ślady', fog: 'Mgła: widać bliżej', storm: 'Burza zmywa ślady' });
const RULER = table({ king: 'Król', queen: 'Królowa', fell: ['Twój król poległ', 'Twoja królowa poległa'], beaten: ['Wrogi król pokonany', 'Wroga królowa pokonana'], itIs: ['To wrogi król!', 'To wroga królowa!'] });
export const ruler = (queen = false) => (queen ? RULER.queen : RULER.king);
/** Names the own ruler everywhere. */
export function crown(queen: boolean) { ROLE.king = MANY.king = ruler(queen); }
export const fell = (queen: boolean) => RULER.fell[queen ? 1 : 0], beaten = (queen: boolean) => RULER.beaten[queen ? 1 : 0], itIs = (queen: boolean) => RULER.itIs[queen ? 1 : 0];
/** The one thing each role is for. */
export const SKILL: Record<Role, string> = table({
  barn: 'Tu trafia zboże, mąka, chleb, owoce i piwo. Stawiaj go blisko farm, młyna i piekarni: im krótsza droga, tym więcej jedzenia.', depot: 'Tu trafia drewno, kamień i żelazo. Kliknij skład, by kupować i sprzedawać towary. Stawiaj go blisko drwali i warsztatów: im krótsza droga, tym więcej surowców.', armory: 'Tu pracownicy odnoszą broń, łuki, tarcze, pancerze i mechanizmy. Mieści się ich dwa razy więcej.',
  bowyer: 'Wyrabia łuki dla łuczników. Gotowy łuk zastępuje drewno przy rekrutacji.', shieldmaker: 'Robi tarcze dla włóczników. Gotowa tarcza zastępuje drewno przy rekrutacji.', armorer: 'Wykuwa pancerze dla rycerzy, husarzy i templariuszy.', engineer: 'Składa mechanizmy do taranów i katapult.',
  orchard: 'Daje owoce lub warzywa. Dobuduj działkę obok, by powiększyć tę samą uprawę.', hopyard: 'Dostarcza szyszek chmielu do browaru.', brewery: 'Warzy piwo z chmielu, zużywając drewno.', inn: 'Karczmarz przynosi piwo ze spichlerza. Każda runda poprawia nastrój na 32 sekundy.', market: 'Sam kupuje, czego brakuje, i sprzedaje nadwyżki. Kliknij, aby ustawić progi. Ręcznie handlujesz w zamku także bez niego.',
  catapult: 'Ostrzeliwuje budynki z dystansu. Z bliska nie strzela. Potrzebuje osłony.',
  king: 'Gdy zginie, przegrywasz.', knight: 'Zmiata wszystkich dookoła.', templar: 'Co czwarty cios w walce razi grupę. Osłania pobliskich sojuszników z wyjątkiem władców, templariuszy i machin.', medic: 'Sam podchodzi do rannych i leczy ich. Nie walczy, więc trzymaj go za wojskiem.', thief: 'Zagląda pod kaptury i dźga zajętych walką.', witch: 'Zrzuca ogień na całą grupę.', peasant: 'Zbiera i buduje.', tower: 'Strzela do wrogów w zasięgu.', wall: 'Przepuszcza tylko swoich.', trap: 'Rywal go nie widzi.', wolf: 'Pilnuje leża. ', troll: 'Bije mocno, ale strzeże skarbu. ', gate: 'Przepuszcza Twoich ludzi, zatrzymuje obcych.', barracks: 'Tu najmujesz żołnierzy.', cottage: '6–10 miejsc. Im bliżej zamku, tym więcej.', house: 'Mieszka tu jeden pracownik wioski.', lair: 'Zburz ją, a bestie nie wrócą.', ram: 'Kruszy mury i domy. Ludzi nie rusza.', hut: 'Drwal ścina drzewa. Stawiaj blisko lasu. Każda kolejna jest droższa.', farm: 'Dwoje ludzi uprawia zboże.', quarry: 'Daje kamień. Stoi tylko na jasnych skałach.', mill: 'Miele zboże na mąkę. Stawiaj blisko spichlerza.', bakery: 'Piecze z mąki chleb dla wojska. Stawiaj blisko spichlerza.', archer: 'Strzela z daleka, a z muru jeszcze dalej.', bomber: 'Rzuca małe bomby w grupę i w mury. Gdy padnie, ostatnia i tak wybucha.',
  spear: 'Tani. Zatrzymuje konnych długą włócznią.', rider: 'Szarża odpycha wrogów. Włócznik utrzymuje pozycję i mocno rani konnych.', shaft: 'Dwóch górników wydobywa żelazo. Na bogatym złożu pracują szybciej.', smithy: 'Kowal robi z żelaza i drewna broń dla rycerzy, husarzy i templariuszy.', dogrun: 'Szczeniaki skaczą przez płotki. Pełne leczenie obrońców trwa o 30 s krócej.', dogpond: 'Szczeniaki gonią piłkę nad wodą. Pełne leczenie obrońców trwa o 30 s krócej.', well: 'Studnia gasi pożary w promieniu 42 m. Po ugaszeniu budynek jest odporny na ogień przez 20 s.', playground: 'Bawią się tu cztery małe jamniki. Gdy ktoś zaatakuje władcę, wybiegną go bronić i wezmą ciosy na siebie.', dog: 'Broni swojego władcy. Najpierw pokonaj jamniki.',
});
/** The same people do other things in the stronghold mode. */
export const SIEGE_SKILL: Partial<Record<Role, string>> = table({ king: 'Po śmierci władcy tracisz dowodzenie. Sojusznicy mogą nadal wygrać.', knight: 'W walce co czwarty cios trafia grupę przeciwników wokół celu.', tower: 'Baszta z łucznikami.', peasant: 'Sam przychodzi i sam znajduje pracę.', wall: 'Zatrzymuje wszystkich. Przeciągnij prosto lub pod kątem 45°. Ctrl wymusza zakręt 90°, Shift kontynuuje mur.' });
const REALM = table(['Wrzosowa Wioska', 'Jesienna Wioska', 'Śnieżna Wioska', 'Lodowa Wioska', 'Gliniana Wioska', 'Palmowa Wioska', 'Bagienna Wioska', 'Olchowa Wioska']);
const PASS = table(['Roztopiona Wioska', 'Zaspana Wioska', 'Brzozowa Wioska', 'Zawiana Wioska', 'Lodowa Wioska', 'Mroźna Wioska']);
const BALK = table(['Wrzosowa Wioska', 'Klonowa Wioska', 'Polna Wioska', 'Rdzawa Wioska', 'Sporna Wioska']);
const MIRE = table(['Wyspa']);
const WELLS = table(['Daktylowa Wioska', 'Gliniana Wioska', 'Palmowa Wioska', 'Wioska Karawan', 'Słona Wioska', 'Wioska pod Skałą']);
const CHERRY = table(['Wioska pod Wiśnią', 'Wioska nad Brodem', 'Wyspa']);
const BELLS = table(['Dzwonniki', 'Złoty Brzeg', 'Stara Przystań', 'Zatoka Czapli', 'Modrzewie', 'Srebrna Grań', 'Wrzosowe Łąki', 'Za Lasem']);
const FEN = table(['Torfowa Wioska', 'Wioska na Palach']);
const MARKET = table(['Lipowa Wioska', 'Wiśniowa Wioska', 'Ogrodowa Wioska', 'Pszczela Wioska', 'Dzielnica Piekarzy', 'Dzielnica Tkaczy', 'Dzielnica Kowali', 'Dzielnica Rybaków', 'Morelowe Pole', 'Śliwkowe Pole', 'Różane Pole', 'Jabłoniowe Pole']);
/** Lands of the stronghold mode and of the hoods, for the table. */
export const LANDS: Record<Land, [string, string]> = table({
  realm: ['Wielka rzeka', 'Wszystkie krainy i rzeka między zamkami. Dużo miejsca.'], pass: ['Biała przełęcz', 'Śnieg i dwie zielone łąki. Jedyne skały leżą na płaskowyżu między zamkami.'], balk: ['Miedza', 'Złote pola i zamki blisko siebie. Skał prawie nie ma, więc o kamień trudno.'],
  crown: ['Korona', 'Cztery krainy wokół wyspy.'], valley: ['Dolina', 'Kręta rzeka i wyspa pośrodku.'], glen: ['Rozstaje', 'Dwie rzeki, które się krzyżują.'],
  mire: ['Rozlewisko', 'Prawie sama woda. Każdy ma wyspę, a las, skały i wioska są za mostami.'],
  wells: ['Trzy studnie', 'Czerwona pustynia. Przy zamku rośnie garść palm, reszta drewna jest w oazach.'],
  eagles: ['Orle Gniazda', 'Dwie twierdze nad wodospadami. Szturmuj środkowe siodło albo obejdź obronę serpentynami.'],
  gorge: ['Wąwóz', 'Nierówna: jeden zamek w wąwozie z kamieniem, drugi wysoko, z miejscem i lasem. Bez wiosek.'],
  cherry: ['Wiśniowa rzeka', 'Mała dolina i jedna wioska na wyspie. Drewno i kamień są, żelaza nie ma wcale.'],
  bells: ['Zatopione dzwony', 'Przy mostach leżą bogate złoża żelaza. Gdy wróg zajmie przeprawy, obejdź zatoki przez osady drwali.'],
  fen: ['Rudne bagno', 'Małe bagno z trzema suchymi przejściami. Pełno żelaza i ani jednej skały.'],
  market: ['Targowisko', 'Bogate miasto w środku. Dwa zamki mają kamień, dwa drewno.'],
  any: ['Losowa', 'Jedna z map, dowiesz się na miejscu.'],
});
const CROWN = table(['Lipowa Wioska', 'Śnieżna Wioska', 'Palmowa Wioska', 'Jesienna Wioska', 'Dębowe Pole', 'Lodowe Pole', 'Gliniane Pole', 'Klonowe Pole']);
export const hamlet = (i: number) => (MAP === 'realm' ? REALM : MAP === 'pass' ? PASS : MAP === 'balk' ? BALK : MAP === 'crown' ? CROWN : MAP === 'mire' ? MIRE : MAP === 'market' ? MARKET : MAP === 'wells' ? WELLS : MAP === 'cherry' ? CHERRY : MAP === 'bells' ? BELLS : MAP === 'fen' ? FEN : MAP === 'glen' ? [...CROWN.slice(0, 4), 'Wyspa', ...CROWN.slice(4)] : HAMLET)[i];
const HAMLET = table(['Lipowa Wioska', 'Wyspa', 'Gliniana Wioska', 'Śnieżna Wioska', 'Bagienna Wioska', 'Lodowy Przysiółek', 'Olchowy Przysiółek']);
/** Questions of the advisor, read by him word for word, and the two ways to answer. */
export const FATE: Record<Fate, [string, string, string]> = table({
  merchant: ['Kupiec sprzedaje kamień za bezcen, panie. Kamień wygląda na nasz.', 'Kup', 'Zatrzymaj kupca'], refugees: ['Uchodźcy pod bramą, panie. Głodni, lecz uprzejmi.', 'Wpuść', 'Odpraw'], loggers: ['Drwale żądają przerwy, panie. Drzewa ich popierają.', 'Niech odpoczną', 'Do pracy'],
  cake: ['Piekarz upiekł tort z twoją podobizną, panie. Podobieństwo jest niefortunne.', 'Zjedz', 'Oddaj wojsku'], birthday: ['Rywal ma dziś urodziny, panie. Wypada coś wysłać.', 'Wyślij chleb', 'Wyślij pustą skrzynię'], granary: ['Rywal zostawił otwarty spichlerz, panie. To pułapka albo cud.', 'Okradnij', 'Uprzedź go'],
  bet: ['Zakład, panie. Kto pierwszy zajmie kolejną wioskę, bierze drewno obu stron.', 'Przyjmij', 'Odmów'], auction: ['Wóz kamienia dostanie ten, kto da więcej, panie. Przegrany też płaci.', 'Licytuj wysoko', 'Licytuj nisko'], cook: ['Kucharz grozi odejściem do rywala, panie. Zabierze przepisy.', 'Daj podwyżkę', 'Droga wolna'],
  loan: ['Rywal pyta, czy pożyczymy mu drewno, panie. Pytał z uśmiechem.', 'Pożycz', 'Odmów'], goat: ['Cudza koza zjadła nasz sztandar, panie. Skruchy nie okazuje.', 'Zatrzymaj kozę', 'Wystaw rachunek'], letter: ['Przejęliśmy list miłosny z zamku rywala, panie. Jest okropny.', 'Odeślij', 'Odczytaj na rynku'],
  debt: ['Pora oddać pożyczone drewno, panie. Z odsetkami.', 'Oddaj', 'Zapomnij o tym'], bill: ['Przyszedł rachunek za sztandar, panie. Zjadła go nasza koza.', 'Zapłać', 'Odmów'],
});
/** What an answer brings besides goods, where that is no secret. */
export const FATE_NOTE: Partial<Record<Fate, [string, string]>> = table({
  merchant: ['', 'handel ustanie na 5 minut'], refugees: ['+6 ludzi', 'pójdą do rywala'], loggers: ['przerwa, potem szybsza praca', 'dwóch może odejść'], cake: ['władca wraca do zdrowia', 'wojsko bije mocniej'], granary: ['pół na pół', ''], bet: ['kto pierwszy', ''], auction: ['', 'jeśli rywal nie da więcej'], cook: ['', 'zyska rywal'], loan: ['zwróci więcej albo wcale', ''], letter: ['', 'wojsko bije mocniej'],
});
export const FATE_NEWS: Record<FateNews, string> = table({
  guests: '{name} odprawia uchodźców. Przyszli do nas', gift: '{name} przysyła chleb na Twoje urodziny', empty: '{name} przysyła pustą skrzynię na Twoje urodziny', robbed: '{name} okrada nasz spichlerz', loot: 'Spichlerz okradziony. {name} jeszcze śpi', caught: '{name} łapie naszych złodziei i zatrzymuje ich u siebie', captives: '{name} przysyła złodziei. Zostają u nas', warned: '{name} ostrzega, że nasz spichlerz stoi otworem', thanks: '{name} dziękuje kamieniem',
  betOn: 'Zakład stoi: {name}', betOff: '{name} boi się zakładu', betWon: 'Zakład wygrany. {name} płaci', betLost: '{name} wygrywa zakład', bidWon: 'Kamień jest nasz. {name} dał mniej', bidLost: '{name} dał więcej i bierze kamień', bidTie: '{name} dał tyle samo. Kupiec odjechał ze wszystkim',
  cook: 'Kucharz odszedł do nas. {name} zostaje bez obiadu', lent: '{name} pożycza nam drewno', noLoan: '{name} nie pożyczy nam drewna', repaid: '{name} oddaje dług z odsetkami', unpaid: '{name} nie pamięta o żadnym długu', goat: '{name} zatrzymuje naszą kozę', paid: '{name} płaci za sztandar', unpaidBill: '{name} nie płaci za własną kozę',
  letter: '{name} odsyła nasz list miłosny', readout: '{name} czyta na rynku nasz list: „Twe oczy są jak studnie, obie zamulone”', quit: 'Dwóch drwali odeszło', shunned: 'Kupcy omijają nas przez 5 minut', alone: 'Doradca zdecydował sam',
});
/** Why the advisor asks for it: the line under his advice in the stronghold mode. */
export const WHY: Partial<Record<string, string>> = table({
  hut: 'Drewna potrzebujesz do większości budów.', well: 'Studnia chroni pobliskie budynki przed pożarem.', playground: 'Jamniki obronią władcę, gdy ktoś go zaatakuje.', farm: 'Zboże służy do jedzenia i produkcji mąki.', barracks: 'Tu wolni ludzie zostają żołnierzami.', flag: 'Zajęta wioska sama przysyła zapasy.', food: 'Głodni ludzie odchodzą.',
  cottage: 'Chata zwiększy liczbę miejsc w osadzie.', mill: 'Mąka to pierwszy krok do chleba.', bakery: 'Chlebem płacisz żołnierzom.', quarry: 'Kamień wzmacnia mury i baszty.', shaft: 'Z żelaza kuźnia robi broń.', smithy: 'Broń dla rycerzy, husarzy i templariuszy.',
  wall: 'Mur zatrzyma pierwszy atak.', gate: 'Bez niej Twoi ludzie nie przejdą przez mur.', tower: 'Łucznicy z baszty bronią zamku sami.', knight: 'Zostaw część wojska do obrony zamku.', archer: 'Z muru strzelają dalej.', ram: 'Taran szybko kruszy mury i bramy.',
  fort: 'Odblokowuje nowe budynki i ulepszenia.', stone: 'Bez niego uszkodzone mury się nie naprawią.', wood: 'Bez niego uszkodzone mury się nie naprawią.', fight: 'Osłaniaj taran w drodze pod mur.',
});
/** Each kind of goods: its name, where it comes from and what it is for. */
export const GOODS: Record<import('../../shared/types.ts').Goods, [string, string]> = table({
  bows: ['Łuki', 'Łucznik zadaje jednostkom o {n}% więcej obrażeń.'],
  shields: ['Tarcze', 'Włócznik otrzymuje o {n}% mniej obrażeń od strzał.'],
  armor: ['Pancerze', 'Rycerz, husarz lub templariusz otrzymuje o {n}% mniej obrażeń.'],
  gears: ['Mechanizmy', 'Taran lub katapulta kosztuje o {wood} drewna mniej i zadaje budynkom o {n}% więcej obrażeń.'],
  apples: ['Owoce i warzywa', 'Urozmaicają posiłki i oszczędzają zboże.'],
  hops: ['Chmiel', 'Browar warzy z niego piwo.'],
  ale: ['Piwo', 'Karczmarz podaje je mieszkańcom.'],
  gold: ['Złoto', 'Z podatków i handlu. Płacisz nim za wojsko i rozbudowę zamku.'],
  food: ['Zboże', 'Rośnie na farmach. Jedzą je ludzie, a młyn miele z niego mąkę.'], flour: ['Mąka', 'Powstaje w młynie. Piekarnia piecze z niej chleb.'], bread: ['Chleb', 'Powstaje w piekarni. Płacisz nim żołnierzom.'],
  wood: ['Drewno', 'Drwale dostarczają drewno na budowę i do warsztatów.'], stone: ['Kamień', 'Pochodzi z kamieniołomu. Wzmacnia mury i baszty.'],
  iron: ['Żelazo', 'Kopią je górnicy na złożach rudy. Kuźnia robi z niego broń.'], arms: ['Broń', 'Kuźnia zaopatruje w broń rycerzy, husarzy i templariuszy.'],
});
export const DENIED = table({ march: 'Armia w marszu nie buduje i nie handluje', yard: 'Dostaw sekcję do boku gotowego placu zabaw', spent: 'Brak wolnych ludzi, a osada jest już największa. Wstrzymaj któryś warsztat, by zwolnić ręce', full: 'Osada jest już największa. Kolejne miejsca nic nie dadzą', bows: 'Brakuje łuków', shields: 'Brakuje tarcz', armor: 'Brakuje pancerzy', gears: 'Brakuje mechanizmów', apples: 'Za mało owoców i warzyw', ale: 'Za mało piwa', hops: 'Za mało chmielu', gold: 'Za mało złota', market: 'Zbuduj targowisko', keep: 'Potrzebna Warownia (H)', citadel: 'Potrzebna Cytadela (H)',  food: 'Za mało zboża', wood: 'Za mało drewna', limit: 'Brak miejsca dla ludzi', barracks: 'Najpierw postaw koszary', stone: 'Za mało kamienia', flour: 'Za mało mąki', bread: 'Za mało chleba. Upiecz go lub kup w zamku', hands: 'Brak wolnych ludzi. Postaw lub rozbuduj chatę', shunned: 'Kupcy omijają nas z daleka', place: 'Tu nie można budować', ground: 'Tu się nie zmieści: przeszkadza las, pole, skały, wioska albo woda', steep: 'Tu jest za stromo', far: 'Za daleko od Twojego zamku. Dalej mogą stać tylko uprawy, chaty drwali, kamieniołomy i kopalnie', close: 'Wróg jest za blisko', castle: 'Za blisko wrogiego zamku', taken: 'To miejsce jest już zajęte', many: 'Więcej już nie można', ore: 'Kopalnia stoi tylko na rudzie', rock: 'Kamieniołom stoi tylko na jasnych skałach', ally: 'W tej potyczce wydobywa to tylko jedna strona. Wymień się z sojusznikiem', iron: 'Za mało żelaza', arms: 'Za mało broni. Wyprodukuj ją w kuźni lub kup w zamku' });
export const BOON: Record<Boon, [string, string]> = table({ might: ['Dar siły', 'Twoi ludzie biją mocniej'], swift: ['Dar szybkości', 'Twoi ludzie biegną szybciej'], sight: ['Dar wzroku', 'Widzisz wszystkich w dolinie'] });
export const BOON_COLOR: Record<Boon, string> = { might: '#ff8a5c', swift: '#7fe0ff', sight: '#ffe27a' };
/** Why it is over, for the winners and for the others. */
export const REASON: Record<EndReason, [string, string]> = table({
  king: ['Ostatni wrogi władca został pokonany.', 'Twoja strona straciła władcę.'],
  zone: ['Wrogi władca zgubił się we mgle.', 'Twój władca zgubił się we mgle.'],
  hamlets: ['Czas minął, a Ty masz więcej wiosek.', 'Czas minął, a rywal ma więcej wiosek.'],
  goods: ['Czas minął, a Ty masz większe zbiory.', 'Czas minął, a rywal ma większe zbiory.'],
  left: ['Rywal opuścił grę.', 'Opuszczono grę.'],
  surrender: ['Rywal się poddał.', 'Partia poddana.'],
  dawn: ['Słońce wzeszło, a zamek stoi.', 'Słońce wzeszło nad cudzym zamkiem.'],
  dusk: ['Zapadł zmrok, a zamek się obronił.', 'Zapadł zmrok, a wrogi zamek wciąż stoi.'],
  rout: ['Wroga armia poszła w rozsypkę.', 'Twoja armia poszła w rozsypkę.'],
  purse: ['Wasze skarbce są najcięższe.', 'Rywale pierwsi zebrali złoto.'],
  toll: ['Dzwony zabiły dla was.', 'Dzwony zabiły dla rywali.'],
  draw: ['Nikt nie okazał się sprytniejszy.', 'Nikt nie okazał się sprytniejszy.'],
});
export const RULES = table([
  'Chłopi zbierają zboże i drewno, a Ty najmujesz za nie ludzi.', 'Wioskę zajmuje postać, która postoi w niej 8 sekund bez wroga.', 'Król ze strażą traci połowę życia od ciosu.', 'Kaptur spada w walce i przy szpiegu.', 'Król zostawia złote ślady.',
  'Mgła skraca wzrok, a deszcz zmywa ślady.', 'Skrzynie, leża zwierząt i kamienne kręgi kryją nagrody.', 'Mur przepuszcza swoich, a wilczego dołu rywal nie widzi.', 'Po 10 minutach dolina zamyka się wokół wyspy.',
]);
export const STEPS = table([
  { title: 'Ruch', body: 'Kliknij rycerza, a potem prawym przyciskiem jasny krąg.' },
  { title: 'Zboże', body: 'Kliknij chłopa, a potem prawym pole.' },
  { title: 'Drewno', body: 'Teraz wyślij go do pomarańczowego lasu.' },
  { title: 'Nowy rycerz', body: 'Najmij rycerza: ostatni portret w prawym dolnym rogu.' },
  { title: 'Wioska', body: 'Wyślij rycerza do wioski i poczekaj, aż flaga będzie Twoja.' },
  { title: 'Strażnica', body: 'Kliknij chłopa, ikonę wieży na dole i miejsce w kręgu.' },
  { title: 'Złote ślady', body: 'Zostawia je król. Wyślij rycerza w krąg i najedź na ślady kursorem.' },
  { title: 'Atak', body: 'Zaznacz obu rycerzy ramką i kliknij prawym kogoś na wyspie.' },
]);
export const time = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

export const LEVEL = table({ light: 'Łatwiej', even: 'Równo', heavy: 'Trudniej' });
export const LEVEL_INFO = table({ light: 'szybciej zbierasz, mocniej bijesz, więcej wytrzymujesz i masz większy zapas na start.', even: 'zwykłe zasady, bez ułatwień i utrudnień.', heavy: 'wolniej zbierasz, słabiej bijesz i mniej wytrzymujesz.' });

export const MODE: Record<GameMode, [string, string]> = table({ siege: ['Twierdza', 'Budujesz zamek od zera, wioski pracują dla Ciebie, a mury kruszy taran.'], hoods: ['Kaptury', 'Szukasz władcy ukrytego wśród ludzi w kapturach.'] });
export const SIEGE_RULES = table([
  'Zaczynasz z samą wieżą. Najpierw postaw spichlerz i skład. Są darmowe, a ludzie noszą tam wszystko pieszo, więc miejsce ma znaczenie.', 'Dopóki nie ma spichlerza lub składu, towary trafiają na plac przed wieżą. Zdjęty dach pokazuje, ile czego masz w środku. Rywal tego nie widzi.', 'Budujesz na siatce, wewnątrz kwadratu wokół zamku. Dalej mogą stać tylko chaty drwali, farmy, ogrody, chmielniki, kamieniołomy i kopalnie. Chłop idzie na miejsce i stawia budynek, a rusztowanie wróg może rozbić. Gdy wrogie wojsko stoi obok, budowa czeka.', 'Nowi ludzie przychodzą, gdy jest miejsce i jedzenie, a na pracę czeka mniej niż 10 osób. Chata daje 6–10 miejsc, więcej blisko zamku. Piętro dodaje 5 miejsc.', 'Pierwsza chata drwala jest darmowa. Chłopi sami znajdują pracę. Wstrzymaj produkcję w zakładzie, by zwolnić pracowników.', 'Młyn miele zboże na mąkę, a piekarnia piecze z niej chleb. Większość żołnierzy najmujesz za chleb. Husarze i templariusze kosztują złoto i broń.', 'Kopalnia dostarcza żelazo do kuźni. Na mapach bez rudy możesz kupić żelazo lub gotową broń w zamku (H).',
  'Wolny człowiek z ogniska może zostać żołnierzem w koszarach.', 'Mieszkańcy jedzą zboże oraz owoce i warzywa. Urozmaicone posiłki poprawiają nastrój. Gdy brakuje jedzenia, ludzie odchodzą.', 'Kamień wzmacnia mury i baszty. Kamienny mur jest drogi, ale wytrzymuje cztery razy więcej niż drewniany. Kamieniołom postawisz tylko na jasnych skałach.', 'Na stromym zboczu nic nie stanie. Kto walczy z góry, bije mocniej, a łucznicy strzelają stamtąd dalej.', 'Zajęta wioska pracuje dla Ciebie sama.', 'Zwój (V) otwiera dyplomację: handel, sojusze i zdradę.',
  'Statek kupiecki opływa kraj co dziewięć minut. Gdy zobaczy na brzegu, z dala od zamku, władcę prawie bez straży, dzwoni i zdradza to miejsce wszystkim.',
  'Mur zatrzymuje wszystkich, także Twoich. Zostaw bramę.', 'Kliknij prawym przyciskiem własny mur, żeby obsadzić go piechotą. Husarze i machiny zostają na ziemi.', 'Na murze strzela się dalej, a strzały z dołu ranią słabiej.', 'Taran szybko niszczy mury i jest odporny na ostrzał z łuków. Piechota musi go osłaniać w zwarciu.', 'Mury, bramy i baszty naprawiają się same. Potrzebują drewna, a po ulepszeniu także kamienia.', 'Na dłuższych trasach większe oddziały maszerują razem w tempie najwolniejszej jednostki. W odwrocie pod zamek każdy biegnie sam.', 'Klawisz Z zmienia zachowanie żołnierzy. W szale ścigają wrogów i niszczą budynki. Gdy pilnują pozycji, walczą tuż przy niej i wracają na miejsce.', 'Husarz w szarży bije prawie dwa razy mocniej. Włócznicy wytrzymują szarżę bez odepchnięcia i dodatkowych obrażeń.',
  'Plac zabaw to cztery małe jamniki. Gdy ktoś zaatakuje władcę, bronią go i biorą na siebie ciosy, więc najpierw trzeba pokonać je. Pokonane wracają leczyć się na plac.',
]);

/** What the own ruler says about dachshunds in the stronghold mode. The order of the lines is the order of the files `<king or queen>-<cue>-<n>.ogg`. */
export const RULERS = table({
  king: {
    dogs: ['Dobry piesek. Straż niech patrzy i się uczy.', 'Długi, uparty i wiecznie głodny. Urodzony następca tronu.', 'Nikomu ani słowa, że go głaskałem.'],
    pet: ['Ostrożnie. Za tego psa oddałem prowincję.'],
    pack: ['Bierzcie ich! Po kostkach!', 'Jamniki, do mnie! Wreszcie ktoś mnie broni!'],
    thanks: ['Uratowały mnie jamniki. Straż przyszła popatrzeć.', 'Od dziś jamniki jedzą przy moim stole. Straż pod stołem.'],
  },
  queen: {
    dogs: ['Kto jest moim skarbem? Nie ty, skarbniku.', 'Krótkie nóżki, długi rodowód. Jak połowa dworu.', 'Kładź się na sukni, kochanie. Szyli ją tylko rok.'],
    pet: ['Możesz pogłaskać. Raz.'],
    pack: ['Do kostek, moje kochane! Do kostek!', 'Brać ich! Tylko się nie pobrudźcie, słoneczka!'],
    thanks: ['Moi mali rycerze. Duzi niech się wstydzą.', 'Po kiełbasie dla każdego jamnika. Straży wystarczy zapach.'],
  },
});
/** The lords behind the bot in the stronghold mode. The order of the lines is the order of the files `<lord>-<cue>-<n>.ogg`. */
/** The skirmishes of the trail: the place, what it is about, what the lord says before, and what he says when he has lost. */
export const TRAIL_TEXT = table({
  ford: ['Bród pod wiśniami', 'Gromisław wypowiedział wojnę, bo twoja wiśnia zrzuciła płatek na jego brzeg. Żelaza tu nie ma, więc szykuj łuki i włócznie. Most jest wąski, a wzgórze z młynem widzi go w całości.', 'Ten płatek mnie zniewolił! To znaczy znieważył! Do broni!', 'Zwyciężyłem w odwrocie! Najszybszy odwrót w historii!'],
  bog: ['Rudne bagno', 'Baron twierdzi, że bagno jest zastawem za dług twojego dziadka. Rudy starczy dla wszystkich, ale skał nie ma, więc mury będą z drewna. Najlepsze złoża leżą na dwóch pagórkach.', 'Pożyczył dwa jajka. Z odsetkami wyszło bagno.', 'Odpisuję bagno jako stratę. Ciebie jeszcze nie.'],
  pass: ['Biała przełęcz', 'Gromisław wrócił, tym razem w futrze. Jedyne skały leżą na płaskowyżu między zamkami, a kto tam stoi, strzela w dół na obie drogi.', 'Zima jest po mojej stronie! Umawialiśmy się!', 'Nogi mi zmarzły! Tylko dlatego przestaję wygrywać!'],
  wells: ['Trzy studnie', 'Gromisław i Baron podpisali sojusz. Jeden go nie przeczytał, drugi napisał go drobnym drukiem. Masz kamień i zapasy. Przy zamku rośnie kilka palm, po więcej drewna ruszaj do oaz.', 'Dwóch na jednego. Koszty dzielimy, zyski nie.', 'Sojusz rozwiązany. Rachunek wysyłam wspólnikowi.'],
  height: ['Dwór Hrabiny', 'Hrabina zaprasza na podwieczorek do zamku na wysokości. Ma dużo miejsca i las, ty masz kamień i ciasny wąwóz z trzema wejściami. Zatrzymaj jej gości, potem wejdź na górę.', 'Przyjdź, kochanie. Miejsce przy stole już wykopane.', 'Koniec podwieczorku? Szkoda. Dół był na wymiar.'],
  night: ['Wilcza noc', 'Hrabina kazała rozrzucić mięso pod twoją bramą i życzy spokojnej nocy. Sama siedzi w oknie i nie rusza się z miejsca. Wilki i trolle przyjdą trzema drogami, za każdym razem inną. Wytrwaj do świtu.', 'Zostaw bramę otwartą, kochanie. Goście nie lubią czekać.', 'Już świta? A ja zamówiłam wieńce na rano.'],
  march: ['Marsz bez powrotu', 'Skarbiec jest pusty, budowniczowie uciekli, została armia. Zamek Barona stoi gotowy za rzeką. Odbijaj wioski po drodze: każda da ochotników i opatrzy rannych. Zdążysz przed zmrokiem albo wcale, bo nocą przyjdą posiłki.', 'Nie masz murów, nie masz chleba. Masz za to termin.', 'Zamek wpisuję w straty. Siebie też.'],
  fair: ['Złoty jarmark', 'Na czas jarmarku nikt nie śmie dobyć miecza. Wygra drużyna, która pierwsza zbierze złoto w skarbcach. Co chwilę kupcy szaleją za innym towarem i płacą potrójnie. Ty masz żelazo, Baron ma kamień, więc handlujcie też ze sobą.', 'Kupię cały jarmark! Potem go sprzedam! Sobie!', 'Kupię sobie własny targ. Mniejszy. Bez was.'],
  bells: ['Dzwony nad wodą', 'Co minutę odzywa się dzwon zatopionego miasta i liczy wioski każdej drużyny. Wygra ta, która pierwsza uzbiera dość uderzeń. Liczy się tylko chwila bicia, więc nie siedź za murem: odbijaj wioski tuż przed nim.', 'Dzwony będą biły na moją cześć! Głośno!', 'Niech sobie dzwonią. Zatykam uszy i odchodzę.'],
});
export const GRADE = table({ easy: 'Łatwy', normal: 'Normalny', hard: 'Trudny' });
export const LORDS = table({
  baron: {
    name: 'Baron Lichwa',
    about: 'Cierpliwy. Najpierw mury, potem rachunek.',
    lines: {
      start: ['Nie przeszkadzaj sobie. Ja tylko wyceniam zamek.', 'Ładna ziemia. Szkoda, że chwilowo twoja.'],
      took: ['Biorę wioskę. Potraktuj to jako odsetki.', 'Ludzie nie stawiali oporu. Znali twoje podatki.'],
      lost: ['Zatrzymaj ją. Dopiszę do rachunku.', 'Wioska twoja. Teraz zobaczysz, ile kosztuje.'],
      hurt: ['Nie umieraj za szybko. Wycena jeszcze trwa.', 'Krwawisz na mój przyszły dywan.'],
      bleed: ['Zapamiętam to. Z datą i kwotą.', 'Drogo mnie to kosztuje. Ciebie będzie drożej.'],
      bored: ['Cicho u ciebie. Oszczędzasz czy już po wszystkim?', 'Buduj, buduj. Podnosisz mi wartość.'],
      chat: ['Budujesz bez planu. Doliczę nadzór.', 'Zamek masz solidny. Przyjmę go w zastaw.', 'Nie śpię po nocach. Liczę twoje długi.', 'Twój doradca prosił mnie o posadę. Ma dobre referencje.', 'Wojna jest droga. Na szczęście ty płacisz.', 'Mój skryba cię lubi. Zużył na ciebie cały atrament.'],
      deal: ['Umowa stoi. Drobny druk doślę później.', 'Miło się handluje. Gorzej się spłaca.'],
      refused: ['Odmawiam. Rozpatrzenie wniosku było płatne.', 'Nie. Na taki żart potrzebujesz poręczyciela.'],
      win: ['Rachunek zamknięty. Zamek też.'],
      lose: ['Wygrana jest twoja. Moje długi też.'],
    },
  },
  gromislaw: {
    name: 'Gromisław Niezwyciężony',
    about: 'Atakuje za wcześnie i za często.',
    lines: {
      start: ['Jestem Gromisław Niezwyciężony! Dziewięć bitew, zero przyznanych porażek!', 'Poddaj się od razu! Mam zamówioną ucztę na szóstą!'],
      took: ['Wioska zdobyta! Broniła jej koza. Zawzięta!', 'Moja! Pomnik postawić tam, gdzie była studnia!'],
      lost: ['Oddałem ją celowo! Miała brzydki widok!', 'To nie odwrót! To natarcie w stronę domu!'],
      hurt: ['Trafiony! Celowałem w konia, ale zaliczam!', 'Krwawisz! Stój prosto, malarz nie nadąża!'],
      bleed: ['To nie krew! To nadmiar odwagi!', 'Draśnięcie! Medyka! Dwóch medyków!'],
      bored: ['Czemu nikt nie walczy?! Już się przebrałem!', 'Cisza przed burzą! Burza to ja! Zaraz wracam!'],
      chat: ['Dziś rano pokonałem śniadanie! Walczyło do końca!', 'Mój koń też jest niezwyciężony! Dlatego nie wychodzi ze stajni!', 'Piszą o mnie pieśń! Na razie mają refren!', 'Zgubiłem mapę! To znaczy: mapa zgubiła mnie!', 'Mam plan! Jest tajny! Nawet ja go nie znam!', 'Nie boję się niczego! Kto zgasił świecę?!'],
      deal: ['Umowa! Wynegocjowałem ją mieczem! Prawie!', 'Bierz! Gromisław jest hojny! I źle liczy!'],
      refused: ['Odmawiam! O co pytałeś?!', 'Nie! I to jest moje ostatnie może!'],
      win: ['Zwycięstwo! Nareszcie prawdziwe!'],
      lose: ['Remis! Zapisać: remis!'],
    },
  },
  hrabina: {
    name: 'Hrabina Żałoba',
    about: 'Zaprasza pod mury. Kopie doły i czeka.',
    lines: {
      start: ['Wejdź, kochanie. Uważaj na trawnik.', 'Przyszłam wcześniej. Wieniec trzeba zamówić na wymiar.'],
      took: ['Wioskę zabieram. Będziesz miał krótszy testament.', 'Ci ludzie potrzebowali kobiecej ręki. Czarne im rozdam.'],
      lost: ['Weź ją, weź. Trzeci mąż też był zachłanny.', 'Smacznego, kochanie. Studni bym nie próbowała.'],
      hurt: ['Zbladłeś, mój drogi. Do trumny będzie pasować.', 'Nie krwaw na stojąco. To nie wypada.'],
      bleed: ['To mój szósty. Zaczynałam się przywiązywać.', 'Ostrożnie z mężem. Jeszcze nie podpisał.'],
      pit: ['Mówiłam: uważaj na trawnik.', 'Och. Znalazłeś czwartego męża.'],
      routed: ['Już wychodzicie? Dopiero nakryłam.', 'Zostawiliście u mnie kolegów. Dosypię ziemi.'],
      bored: ['Tak tu cicho. Jak u mnie po kolacji.', 'Nie śpiesz się, kochanie. Herbata musi naciągnąć.'],
      chat: ['Upiekłam ciasto. Goście nie wstali od stołu.', 'Drugi mąż też lubił budować. Leży pod tarasem.', 'Masz piękne rysy, kochanie. Mój rzeźbiarz robi maski pośmiertne.', 'Róże w tym roku dopisały. Dobra ziemia, sami znajomi.', 'Ćwiczę przemowę na twój pogrzeb. Wzruszam się w dobrych miejscach.', 'Szósty mąż kaszle. Zamówiłam chór.'],
      deal: ['Interesy z tobą to przyjemność. Nie jedz wszystkiego naraz.', 'Zgoda, kochanie. Pokwitowanie włożę ci do trumny.'],
      refused: ['Nie, kochanie. Pozostali też prosili.', 'Odmawiam. Ale na herbatę zapraszam.'],
      win: ['Piękna uroczystość. Szkoda, że nie dotrwałeś.'],
      lose: ['Trudno. Czarne i tak już mam na sobie.'],
    },
  },
});
