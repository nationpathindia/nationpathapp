import type { KidsLessonModule } from "../shared/types";

export interface RawKidsStorySpec {
  id: string;
  slug: string;
  title: string;
  hindiTitle: string;
  subject: KidsLessonModule["subject"];
  ageGroup: KidsLessonModule["ageGroup"];
  coverImage: string;
  summary: string;
  hindiSummary: string;
  p1: string;
  p2: string;
  p3: string;
  funFacts: [string, string, string];
  flashcards: Array<{ front: string; back: string }>;
  readingMinutes: number;
  quiz: Array<{
    q: string;
    options: [string, string, string, string];
    answerIdx: 0 | 1 | 2 | 3;
    explanation: string;
  }>;
}

export function buildStoryModule(spec: RawKidsStorySpec, indexOrder: number): KidsLessonModule {
  const pubDate = new Date(Date.UTC(2025, 0, 1 + (indexOrder % 28), 9, 0, 0)).toISOString();
  return {
    id: spec.id,
    slug: spec.slug,
    title: spec.title,
    hindiTitle: spec.hindiTitle,
    subject: spec.subject,
    ageGroup: spec.ageGroup,
    coverImage: spec.coverImage,
    summary: spec.summary,
    hindiSummary: spec.hindiSummary,
    content: `${spec.p1}\n\n${spec.p2}\n\n${spec.p3}`,
    funFacts: spec.funFacts,
    flashcards: spec.flashcards,
    readingMinutes: spec.readingMinutes,
    isFeatured: indexOrder < 3,
    publishedAt: pubDate,
    quiz: spec.quiz.map((item, qIdx) => ({
      id: `q-${spec.id}-${qIdx + 1}`,
      question: item.q,
      options: item.options,
      correctIndex: item.answerIdx,
      explanation: item.explanation,
    })),
  };
}

export const PART1_SPECS: RawKidsStorySpec[] = [
  // ================= SPACE & GREEN SCIENCE (21 STORIES) =================
  {
    id: "kids-space-mercury",
    slug: "mercury-speedy-planet-near-sun",
    title: "Mercury: The Speedy Little Planet Closest to the Sun",
    hindiTitle: "बुध ग्रह: सूर्य के सबसे करीब दौड़ने वाला तेज़ ग्रह",
    subject: "space_science",
    ageGroup: "6-9",
    coverImage: "/assets/kids/space_planets.jpg",
    summary: "Meet Mercury, the smallest and fastest planet in our Solar System that finishes one year in just 88 Earth days.",
    hindiSummary: "सौरमंडल के सबसे छोटे और सबसे तेज़ ग्रह बुध से मिलें, जो केवल 88 दिनों में सूर्य का चक्कर पूरा कर लेता है।",
    p1: "Zoom close to the glowing center of our Solar System and you will spot tiny Mercury, the closest planet to the Sun and barely wider than Earth's Atlantic Ocean. Because it has almost no blanket of air to trap heat, Mercury swings from sizzling 430 degrees Celsius at noon to freezing minus 180 degrees Celsius at night!",
    p2: "Even though it is small, Mercury races around the Sun faster than any other world at nearly 47 kilometres every single second! That means your birthday on Mercury would arrive every 88 Earth days — a 10-year-old on Earth would already be over 40 Mercury years old.",
    p3: "Explorer Takeaway: Looking closely at Mercury teaches young astronomers how atmospheres keep planets cosy and safe, just like Earth's protective sky keeps our days and nights comfortable.",
    funFacts: [
      "One solar day on Mercury (sunrise to sunrise) lasts longer than its entire year — 176 Earth days!",
      "A giant bowl-shaped crater on Mercury called Caloris Basin is wider than Maharashtra!",
      "NASA's MESSENGER spacecraft found frozen water ice hidden inside deep polar craters where sunlight never reaches."
    ],
    flashcards: [
      { front: "How many Earth days does Mercury take to orbit the Sun once?", back: "Only 88 Earth days — making it the fastest planet around the Sun!" },
      { front: "Why do temperatures drop so sharply on Mercury at night?", back: "Because Mercury has almost no atmosphere (exosphere) to trap daytime heat." },
      { front: "What surprising thing did spacecraft find inside Mercury's polar craters?", back: "Frozen water ice hiding in permanent shadows!" }
    ],
    readingMinutes: 3,
    quiz: [
      { q: "How many Earth days make one year on Mercury?", options: ["365 days", "88 days", "225 days", "12 days"], answerIdx: 1, explanation: "Mercury completes its orbit around the Sun in just 88 Earth days." },
      { q: "Why is Mercury NOT the hottest planet even though it is closest to the Sun?", options: ["It has thick glaciers", "It lacks a thick atmosphere to trap heat", "It spins backwards", "It sits in Earth's shadow"], answerIdx: 1, explanation: "Without a thick greenhouse atmosphere like Venus, Mercury loses heat quickly at night." },
      { q: "Which spacecraft orbited Mercury and mapped its surface craters?", options: ["MESSENGER", "Voyager 1", "Mangalyaan", "Hubble"], answerIdx: 0, explanation: "MESSENGER orbited Mercury from 2011 to 2015 and discovered polar water ice." }
    ]
  },
  {
    id: "kids-space-venus",
    slug: "venus-bright-morning-star-mystery",
    title: "Venus: Why Earth's Twin Glows Like the Evening Star",
    hindiTitle: "शुक्र ग्रह: आकाश में सबसे चमकदार दिखने वाला सुबह-शाम का तारा",
    subject: "space_science",
    ageGroup: "6-9",
    coverImage: "/assets/kids/space_planets.jpg",
    summary: "Learn why Venus outshines every star in the twilight sky, spins backwards, and holds thick golden clouds.",
    hindiSummary: "जानिए शुक्र ग्रह शाम और भोर के आकाश में इतना चमकदार क्यों दिखता है और उल्टी दिशा में क्यों घूमता है।",
    p1: "Have you ever spotted a brilliant white diamond shining near the Moon right after sunset or before sunrise? That isn't a star — it is planet Venus! Because Venus is wrapped in thick creamy clouds that bounce sunlight like a giant mirror, it is the brightest planet visible from Earth.",
    p2: "Venus is nearly the exact same size as Earth, so scientists call it Earth's twin. Yet two surprises make it wildly different: its thick carbon-dioxide sky acts like a super blanket making Venus hotter than Mercury (465 degrees Celsius!), and Venus spins backwards compared to Earth, meaning the Sun rises in the west there!",
    p3: "Explorer Takeaway: Studying Venus helps scientists understand why caring for Earth's air balance keeps our rivers, forests, and cities cool and full of life.",
    funFacts: [
      "On Venus, one spin takes 243 Earth days — longer than its 225-day trip around the Sun!",
      "Venus has more than 1,600 major volcanoes scattered across rocky plains.",
      "ISRO is studying plans for a future Shukrayaan Venus mission to explore its swirling upper clouds."
    ],
    flashcards: [
      { front: "Why does Venus shine brighter than any star in our night sky?", back: "Its thick clouds reflect over 75% of the sunlight that hits them!" },
      { front: "Which direction does the Sun rise on Venus?", back: "In the West — because Venus rotates backwards compared to Earth!" },
      { front: "Why is Venus hotter than Mercury?", back: "Its super-thick carbon dioxide atmosphere traps heat like a giant greenhouse." }
    ],
    readingMinutes: 3,
    quiz: [
      { q: "Why is Venus called the Morning Star or Evening Star?", options: ["It glows from lava", "Thick clouds reflect sunlight brightly near dawn and dusk", "It orbits the Moon", "It is bigger than Jupiter"], answerIdx: 1, explanation: "Venus's reflective clouds make it the brightest planet seen before sunrise or after sunset." },
      { q: "What happens at sunrise on Venus?", options: ["Sun rises in the West", "There is no Sun", "Two suns rise", "Day lasts 1 hour"], answerIdx: 0, explanation: "Venus rotates clockwise (retrograde), opposite to Earth's spin." },
      { q: "What gas traps extreme heat on Venus?", options: ["Oxygen", "Helium", "Carbon Dioxide", "Neon"], answerIdx: 2, explanation: "Venus's 96% carbon dioxide atmosphere creates a runaway greenhouse effect." }
    ]
  },
  {
    id: "kids-space-mars-rovers",
    slug: "mars-red-planet-mangalyaan-rovers",
    title: "Mars Adventures: Mangalyaan & Robotic Explorers on the Red Planet",
    hindiTitle: "मंगल ग्रह की सैर: मंगलयान और लाल ग्रह पर घूमते रोबोट रोवर",
    subject: "space_science",
    ageGroup: "6-9",
    coverImage: "/assets/kids/space_planets.jpg",
    summary: "Explore rusty red canyons, the tallest volcano in the Solar System, and India's historic Mangalyaan mission.",
    hindiSummary: "सौरमंडल के सबसे ऊंचे ज्वालामुखी और भारत के ऐतिहासिक मंगलयान मिशन की रोमांचक कहानी जानें।",
    p1: "Why does Mars glow rusty orange in our night sky? Because its dusty soil is packed with iron oxide — the exact same mineral that makes iron rust! Mars has polar ice caps, dusty whirlwinds, and Olympus Mons, a mega volcano nearly three times taller than Mount Everest!",
    p2: "In November 2013, ISRO launched India's Mars Orbiter Mission (Mangalyaan), making India the first nation in history to reach Martian orbit on its very first attempt — and for less money than making a Hollywood space movie! Down on the surface, wheeled robots like Curiosity and Perseverance snap selfies and test rocks for ancient riverbeds.",
    p3: "Explorer Takeaway: Mangalyaan proved to every student in India that smart engineering and teamwork can reach distant planets on a frugal budget.",
    funFacts: [
      "A day on Mars (called a 'Sol') lasts 24 hours and 39 minutes — almost identical to Earth!",
      "Valles Marineris canyon on Mars is long enough to stretch from Kashmir to Kanyakumari and back!",
      "Mars has two tiny potato-shaped moons named Phobos and Deimos."
    ],
    flashcards: [
      { front: "Why does Mars appear red when seen through a telescope?", back: "Its soil is rich in iron oxide dust (rust) covering plains and blowing in winds." },
      { front: "What world record did India's Mangalyaan set in September 2014?", back: "India became the first nation on Earth to enter Mars orbit on its very first attempt!" },
      { front: "What is the tallest mountain on Mars and in the Solar System?", back: "Olympus Mons — rising roughly 22 km high, nearly three Mount Everests stacked!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "What mineral gives Mars its famous red-orange colour?", options: ["Gold dust", "Iron oxide (rust)", "Copper", "Limestone"], answerIdx: 1, explanation: "Iron oxide dust across Martian soil gives the planet its rusty red glow." },
      { q: "What achievement made ISRO's Mangalyaan famous worldwide?", options: ["Landed astronauts", "Reached Mars orbit on India's first try", "Flew to Pluto", "Built a Moon base"], answerIdx: 1, explanation: "India achieved Mars orbital insertion on its maiden attempt in September 2014." },
      { q: "What are the two small moons of Mars called?", options: ["Titan & Europa", "Phobos & Deimos", "Io & Ganymede", "Vikram & Pragyan"], answerIdx: 1, explanation: "Mars has two small rocky moons named Phobos and Deimos." }
    ]
  },
  {
    id: "kids-space-jupiter",
    slug: "jupiter-king-of-planets-red-spot",
    title: "Jupiter: The Giant Storm King of Our Solar System",
    hindiTitle: "बृहस्पति ग्रह: हमारे सौरमंडल का विशालकाय तूफानी राजा",
    subject: "space_science",
    ageGroup: "10-14",
    coverImage: "/assets/kids/space_planets.jpg",
    summary: "Dive into Jupiter's swirling clouds, a hurricane larger than Earth raging for centuries, and 95 icy moons.",
    hindiSummary: "जानें बृहस्पति के विशाल लाल तूफान और बर्फीले समुद्रों वाले चंद्रमाओं के अनोखे रहस्य।",
    p1: "Imagine a planet so enormous that more than 1,300 Earths could fit inside it! Welcome to Jupiter, the fifth planet from the Sun and the largest gas giant in our Solar System. Unlike rocky Earth, Jupiter has no solid ground to stand on — it is mostly swirling hydrogen and helium gas.",
    p2: "Look at Jupiter's colorful cream and rust bands through binoculars and you can spy the Great Red Spot — a giant spinning storm wider than our entire planet Earth that astronomers have watched raging for over 300 years! Even stranger, Jupiter spins so fast that one whole day there lasts under 10 hours.",
    p3: "Explorer Takeaway: Jupiter's mighty gravity acts like a cosmic shield, pulling stray comets away from inner planets like Earth!",
    funFacts: [
      "One day on Jupiter takes only 9 hours and 55 minutes — the shortest day of any Solar System planet!",
      "Jupiter's moon Europa hides a salty liquid ocean beneath a thick shell of sparkling ice.",
      "Jupiter has more than 95 confirmed moons, with Ganymede being larger than planet Mercury!"
    ],
    flashcards: [
      { front: "What is the Great Red Spot on Jupiter?", back: "A colossal high-pressure storm wider than Earth that has raged for over three centuries!" },
      { front: "Which Jovian moon is larger than planet Mercury?", back: "Ganymede — the largest moon in our entire Solar System." },
      { front: "How long does it take Jupiter to complete one full spin (day)?", back: "Less than 10 Earth hours (about 9 hours 55 minutes)!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "What is Jupiter mostly made of?", options: ["Solid granite rock", "Hydrogen and helium gases", "Liquid copper", "Frozen ice only"], answerIdx: 1, explanation: "Jupiter is a gas giant composed primarily of hydrogen and helium." },
      { q: "What makes Jupiter's Great Red Spot extraordinary?", options: ["It is a forest", "It is a storm bigger than Earth raging for centuries", "It is a human city", "It is a giant crater"], answerIdx: 1, explanation: "The Great Red Spot is an enormous anticyclonic storm wider than Earth." },
      { q: "Which moon of Jupiter hides a vast subsurface ocean?", options: ["Europa", "Phobos", "Triton", "Charon"], answerIdx: 0, explanation: "Europa has a smooth icy crust covering a deep global saltwater ocean." }
    ]
  },
  {
    id: "kids-space-saturn",
    slug: "saturn-icy-rings-titan-exploration",
    title: "Saturn's Sparkling Rings: Ice Jewels Around a Golden Giant",
    hindiTitle: "शनि ग्रह के चमकदार छल्ले: बर्फीले हीरों से बना अद्भुत ताज",
    subject: "space_science",
    ageGroup: "6-9",
    coverImage: "/assets/kids/space_planets.jpg",
    summary: "Find out what Saturn's dazzling rings are really made of, why Saturn would float on water, and meet Titan.",
    hindiSummary: "जानें शनि के चमकीले छल्ले किस चीज से बने हैं और यह ग्रह पानी से भी हल्का क्यों है।",
    p1: "No object in a telescope delights kids faster than Saturn wearing its wide, shimmering crown of rings! Those rings look like solid golden hoops from afar, but up close they are actually billions of chunks of sparkling water ice and snowy dust — some tiny as sugar grains and others big as school buses!",
    p2: "Even though Saturn's rings stretch wider than the distance from Earth to the Moon, they are amazingly thin — often thinner than a 10-storey building! And here is a wild physics secret: Saturn is mostly light gas, giving it a density lower than liquid water — meaning in an impossibly huge bathtub, Saturn would float!",
    p3: "Explorer Takeaway: Patience in observing details turns blurry shapes into breathtaking discoveries — just as Galileo did when he first glimpsed Saturn's rings in 1610.",
    funFacts: [
      "Saturn is the only planet in our Solar System less dense than liquid water!",
      "At Saturn's north pole swirls a mysterious six-sided jet stream shaped like a perfect hexagon!",
      "Saturn's moon Enceladus shoots sparkling geysers of water ice far out into space."
    ],
    flashcards: [
      { front: "What are Saturn's iconic rings made of?", back: "Billions of orbiting chunks of sparkling water ice, frost, and rocky dust." },
      { front: "What unusual shape swirls around Saturn's north pole?", back: "A giant six-sided storm shaped like a crisp hexagon!" },
      { front: "Why do scientists say Saturn could theoretically float on water?", back: "Its average density is lower than liquid water (about 0.69 grams per cubic cm)." }
    ],
    readingMinutes: 3,
    quiz: [
      { q: "What materials make up Saturn's bright rings?", options: ["Molten lava", "Billions of ice and dust chunks", "Solid gold bars", "Cotton clouds"], answerIdx: 1, explanation: "Saturn's rings consist of countless icy fragments and dust particles orbiting the equator." },
      { q: "Which spacecraft orbited Saturn for 13 years and dropped a probe onto Titan?", options: ["Cassini-Huygens", "Chandrayaan-1", "Apollo 11", "Sputnik"], answerIdx: 0, explanation: "NASA-ESA's Cassini mission studied Saturn from 2004 to 2017." },
      { q: "What special property makes Saturn unique among Solar System planets?", options: ["It is closest to Sun", "It is less dense than liquid water", "It has zero moons", "It is made of iron"], answerIdx: 1, explanation: "Saturn's average density is lower than water's density." }
    ]
  },
  {
    id: "kids-space-ice-giants",
    slug: "uranus-neptune-blue-ice-giants",
    title: "Uranus & Neptune: The Sideways Roller & Supersonic Ice Giants",
    hindiTitle: "अरुण और वरुण: तिरछे घूमने वाले नीले बर्फीले ग्रह",
    subject: "space_science",
    ageGroup: "10-14",
    coverImage: "/assets/kids/space_planets.jpg",
    summary: "Travel to the chilly outer edge of our Solar System where Uranus rolls on its side and Neptune blows 2,000 km/h winds.",
    hindiSummary: "सौरमंडल के बर्फीले छोर की यात्रा करें जहाँ अरुण करवट लेटकर घूमता है और वरुण पर सबसे तेज़ हवाएं चलती हैं।",
    p1: "Far past Saturn live the two chilly Ice Giants: pale aqua Uranus and deep cobalt Neptune! Unlike gas giants Jupiter and Saturn, Uranus and Neptune hold slushy mantles of water, ammonia, and methane ices beneath swirling blue skies. Methane gas absorbs red light and bounces blue light back to our eyes!",
    p2: "Uranus has the funniest quirk in space: instead of spinning upright like a top, it is tilted almost completely sideways at 98 degrees — as if rolling around the Sun like a bowling ball! Meanwhile, distant Neptune blasts the fastest winds anywhere in our Solar System, tearing across clouds at over 2,000 kilometres per hour!",
    p3: "Explorer Takeaway: Neptune was the first planet found by mathematical calculation before anyone ever spotted it in a telescope — showing how math predicts the unseen universe!",
    funFacts: [
      "One season on tilted Uranus lasts 21 Earth years of non-stop sunlight followed by 21 years of winter darkness!",
      "Neptune takes 165 Earth years to finish just ONE orbit around the Sun!",
      "Voyager 2 is the only spacecraft ever to fly past both Uranus and Neptune."
    ],
    flashcards: [
      { front: "Why do Uranus and Neptune glow bright aqua and royal blue?", back: "Methane gas in their upper clouds absorbs red sunlight and reflects blue light!" },
      { front: "What makes Uranus's spin different from every other planet?", back: "It tilts sideways at 98 degrees, rolling along its orbit like a spinning ball!" },
      { front: "How was Neptune discovered in 1846?", back: "Mathematicians noticed gravity tugging Uranus and calculated right where Neptune had to be!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "Which gas gives Uranus and Neptune their blue colour?", options: ["Nitrogen", "Methane", "Oxygen", "Argon"], answerIdx: 1, explanation: "Methane clouds absorb red wavelengths and scatter blue light." },
      { q: "Which planet rolls almost completely on its side around the Sun?", options: ["Mars", "Uranus", "Jupiter", "Mercury"], answerIdx: 1, explanation: "Uranus has an axial tilt of about 98 degrees." },
      { q: "Which spacecraft is the only probe ever to visit Uranus and Neptune?", options: ["Voyager 2", "Apollo 13", "Mangalyaan", "Juno"], answerIdx: 0, explanation: "Voyager 2 flew past Uranus in 1986 and Neptune in 1989." }
    ]
  },
  {
    id: "kids-space-moon-eclipses",
    slug: "phases-of-moon-solar-lunar-eclipses",
    title: "Moon Magic: Why the Moon Changes Shapes & What Causes Eclipses",
    hindiTitle: "चंद्रमा का जादू: चांद का आकार क्यों बदलता है और ग्रहण कैसे लगते हैं?",
    subject: "space_science",
    ageGroup: "6-9",
    coverImage: "/assets/kids/space_planets.jpg",
    summary: "Understand crescent, full, and new moons plus why India's ancient astronomers predicted eclipses cleanly without fear.",
    hindiSummary: "अमावस्या, पूर्णिमा और सूर्य-चंद्र ग्रहण के पीछे के आसान वैज्ञानिक कारण समझें।",
    p1: "Watch the night sky for a month and the Moon seems to transform from a fingernail crescent to a bright silver dinner plate and back again! Does the Moon actually grow and shrink? Not at all! Half of the Moon is always lit by the Sun — as the Moon orbits Earth every 29.5 days, we simply view different angles of its sunlit face.",
    p2: "Sometimes Earth, the Moon, and the Sun line up in a straight cosmic row! When the Moon passes between Sun and Earth, it casts a shadow bringing a Solar Eclipse. When Earth steps between Sun and Moon, Earth's copper-red shadow paints the Full Moon during a Lunar Eclipse — explained scientifically in India over 1,500 years ago by Aryabhata!",
    p3: "Explorer Takeaway: Never look directly at the Sun during a solar eclipse with naked eyes; always use certified eclipse glasses or a pinhole paper projector!",
    funFacts: [
      "The Moon drifts slowly away from Earth by about 3.8 centimetres every year — roughly as fast as your fingernails grow!",
      "In 499 CE, Aryabhata proved eclipses are caused by planetary shadows rather than mythical monsters.",
      "You always see the same side of the Moon from Earth because its spin matches its orbit speed!"
    ],
    flashcards: [
      { front: "Why does the Moon appear to change shape from crescent to full?", back: "We see changing angles of the Moon's sunlit half as it orbits Earth every ~29.5 days." },
      { front: "What happens during a Lunar Eclipse?", back: "Earth passes right between the Sun and Moon, casting Earth's shadow across the Moon." },
      { front: "Which ancient Indian scientist proved eclipses are geometric shadows in 499 CE?", back: "Aryabhata in his astronomical treatise Aryabhatiya!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "Roughly how many days does one full cycle of Moon phases (New Moon to New Moon) take?", options: ["7 days", "29.5 days", "90 days", "365 days"], answerIdx: 1, explanation: "A lunar synodic month takes about 29.5 days." },
      { q: "Which object stands in the middle during a Lunar Eclipse?", options: ["Mercury", "The Sun", "Earth", "Mars"], answerIdx: 2, explanation: "Earth sits between the Sun and Full Moon during a lunar eclipse." },
      { q: "How should kids safely watch a Solar Eclipse?", options: ["Through binoculars", "With certified eclipse glasses or pinhole projector", "Staring straight up", "Through plain sunglasses"], answerIdx: 1, explanation: "Ordinary sunglasses do not protect eyes from solar radiation; certified ISO solar viewers or pinhole projection must be used." }
    ]
  },
  {
    id: "kids-space-gaganyaan",
    slug: "gaganyaan-india-human-spaceflight-astronauts",
    title: "Mission Gaganyaan: Training India's Vyomnauts for Orbit",
    hindiTitle: "मिशन गगनयान: अंतरिक्ष की उड़ान के लिए भारतीय अंतरिक्ष यात्रियों की तैयारी",
    subject: "space_science",
    ageGroup: "10-14",
    coverImage: "/assets/kids/space_planets.jpg",
    summary: "Peek inside ISRO's Gaganyaan crew module, Vyommitra humanoid robot, and how astronauts prepare to live in microgravity.",
    hindiSummary: "इसरो के गगनयान कैप्सूल, व्योममित्र रोबोट और भारत के पहले मानव अंतरिक्ष मिशन की रोमांचक तैयारी जानें।",
    p1: "Since 1984 when Wing Commander Rakesh Sharma flew into space aboard Soyuz T-11 and replied 'Sare Jahan Se Accha' when asked how India looked from above, Indian students dreamed of Indian astronauts flying on an Indian rocket! Mission Gaganyaan turns that dream into engineering reality.",
    p2: "Powered by the giant human-rated LVM3 rocket launching from Sriharikota, Gaganyaan's crew capsule carries life-support air systems, heat shields for roaring back into Earth's atmosphere, and giant orange-and-white parachutes for splashdown in the ocean. Before humans board, ISRO flies Vyommitra — a friendly half-humanoid robot that tests switches and cabin safety!",
    p3: "Explorer Takeaway: Becoming an astronaut takes curiosity in math, fitness, calm problem-solving, and caring deeply for teammates.",
    funFacts: [
      "In 1984, Rakesh Sharma became the first Indian citizen in space and practiced zero-gravity yoga!",
      "Vyommitra gets her name from Sanskrit words 'Vyoma' (Space) and 'Mitra' (Friend)!",
      "Astronauts grow roughly 3 to 5 cm taller temporarily in zero gravity because their spines stretch out!"
    ],
    flashcards: [
      { front: "Who was the first Indian citizen to travel to space in 1984?", back: "Wing Commander Rakesh Sharma, who told India 'Sare Jahan Se Accha' from orbit!" },
      { front: "What does the name of ISRO's astronaut test robot 'Vyommitra' mean?", back: "'Space Friend' — from Sanskrit Vyoma (Space) + Mitra (Friend)." },
      { front: "Which heavy ISRO rocket launches the Gaganyaan crew module?", back: "Human-Rated LVM3 (Launch Vehicle Mark-3) from Sriharikota." }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "What did Rakesh Sharma reply when asked how India looked from space in 1984?", options: ["Blue Marble", "Sare Jahan Se Accha", "Namaste Earth", "Very Shiny"], answerIdx: 1, explanation: "He famously quoted poet Allama Iqbal's line: 'Sare Jahan Se Accha'." },
      { q: "What is Vyommitra in ISRO's Gaganyaan mission?", options: ["A moon crater", "A humanoid spaceflight test robot", "A comet", "A fuel tank"], answerIdx: 1, explanation: "Vyommitra is ISRO's robot designed to test cabin controls before human flight." },
      { q: "Why do astronauts temporarily measure taller in space?", options: ["Bigger boots", "Zero gravity lets spinal discs expand", "Longer hair", "Space radiation"], answerIdx: 1, explanation: "Without gravity compressing the spine, astronauts stretch up to 5 cm taller!" }
    ]
  },
  {
    id: "kids-space-kalpana-chawla",
    slug: "kalpana-chawla-karnal-to-stars-inspiration",
    title: "Kalpana Chawla: From Sketching Airplanes in Karnal to Orbiting Earth",
    hindiTitle: "कल्पना चावला: करनाल की बच्ची से अंतरिक्ष की चमकती सितारा बनने की कहानी",
    subject: "space_science",
    ageGroup: "6-9",
    coverImage: "/assets/kids/science_inventors.jpg",
    summary: "Follow the inspiring journey of Karnal schoolgirl Kalpana Chawla who flew twice into orbit as the first India-born woman astronaut.",
    hindiSummary: "हरियाणा के करनाल में विमान के चित्र बनाने वाली लड़की से अंतरिक्ष यात्री बनने तक कल्पना चावला की प्रेरक कहानी।",
    p1: "Growing up in Karnal, Haryana, young Kalpana Chawla didn't just play — she loved bicycling, stargazing on hot summer terraces, and drawing bright airplanes in her school notebooks! Her father cheered her on to join flying clubs and study aeronautical engineering at Punjab Engineering College in Chandigarh.",
    p2: "In 1997, Kalpana Chawla blasted off aboard Space Shuttle Columbia, orbiting Earth 252 times and travelling over 10 million kilometres! When she looked down across the golden Himalayas and Indian Ocean, she carried a message encouraging children everywhere: 'The path from dreams to success does exist — may you have the vision to find it!'",
    p3: "Explorer Takeaway: Never think a dream is too big for your hometown — curiosity in school notebooks can carry you past the clouds!",
    funFacts: [
      "India named its weather satellite series METSAT-1 as 'Kalpana-1' in 2003 in her honour.",
      "Asteroid 51826 Kalpanachawla orbits peacefully in the main asteroid belt between Mars and Jupiter.",
      "She could fly gliders, seaplanes, and multi-engine jets before becoming a NASA astronaut."
    ],
    flashcards: [
      { front: "In which Haryana town was Kalpana Chawla born and raised?", back: "Karnal, Haryana — where she loved drawing planes and visiting local flying clubs!" },
      { front: "How did India honour Kalpana Chawla in space satellites?", back: "By renaming weather satellite METSAT-1 as 'Kalpana-1' in 2003." },
      { front: "Where did Kalpana Chawla earn her Bachelor's degree in Aeronautical Engineering?", back: "Punjab Engineering College (PEC), Chandigarh!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "In which Indian city did Kalpana Chawla complete her Aeronautical Engineering degree?", options: ["Chandigarh (PEC)", "Jaipur", "Bhopal", "Lucknow"], answerIdx: 0, explanation: "She graduated in Aeronautical Engineering from Punjab Engineering College, Chandigarh." },
      { q: "What did India rename weather satellite METSAT-1 in her honour?", options: ["Aryabhata-2", "Kalpana-1", "Gagan-1", "Surya-1"], answerIdx: 1, explanation: "METSAT-1 was officially named Kalpana-1." },
      { q: "Which Space Shuttle carried Kalpana Chawla into space?", options: ["Columbia", "Vikram", "Voyager", "Sputnik"], answerIdx: 0, explanation: "She flew aboard Space Shuttle Columbia in 1997 and 2003." }
    ]
  },
  {
    id: "kids-space-comets",
    slug: "comets-asteroids-meteors-shooting-stars",
    title: "Space Snowballs: Comets, Asteroids & Real Shooting Stars",
    hindiTitle: "अंतरिक्ष के बर्फीले गोले: धूमकेतु, क्षुद्रग्रह और टूटते तारों का सच",
    subject: "space_science",
    ageGroup: "10-14",
    coverImage: "/assets/kids/space_planets.jpg",
    summary: "Tell apart rocky asteroids, icy glowing comets with double tails, and bright meteors streaking across night skies.",
    hindiSummary: "जानें क्षुद्रग्रह, पूंछ वाले धूमकेतु और आकाश में चमकने वाले टूटते तारों (उल्का) में क्या अंतर होता है।",
    p1: "When you see a quick silver streak zip across the night sky, people call it a 'shooting star' — yet stars don't fall! That flash is actually a tiny grain of space dust, often smaller than a pea, burning up brilliantly as it hits Earth's upper atmosphere at 40 kilometres per second! Scientists call that flash a meteor.",
    p2: "Space visitors come in two main families: rocky Asteroids (mostly orbiting in a belt between Mars and Jupiter) and icy Comets (cosmic 'dirty snowballs' of water ice, frozen gases, and dust). When a comet swings close to the Sun, solar warmth turns its ice straight into glowing gas, growing twin tails stretching millions of kilometres!",
    p3: "Explorer Takeaway: Every meteorite that lands on Earth is a free cosmic museum specimen revealing clues from 4.6 billion years ago when planets were born!",
    funFacts: [
      "A comet's glowing tail ALWAYS points away from the Sun — blown backward by solar wind, even when moving away!",
      "Famous Halley's Comet swings near Earth roughly every 76 years and returns next in 2061!",
      "Lonar Lake in Maharashtra was carved 50,000 years ago when a giant space meteorite slammed into volcanic basalt rock!"
    ],
    flashcards: [
      { front: "What really causes a 'shooting star' streak in the night sky?", back: "A tiny piece of space dust (meteoroid) heating and glowing as it hits Earth's air — called a meteor!" },
      { front: "Which direction does a comet's tail ALWAYS point?", back: "Away from the Sun, pushed backward by sunlight and solar wind!" },
      { front: "Where is most of our Solar System's Asteroid Belt located?", back: "Orbiting quietly between Mars and Jupiter." }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "Which direction does a comet's bright tail point?", options: ["Always towards the Sun", "Always away from the Sun", "Down towards Earth", "In circles"], answerIdx: 1, explanation: "Solar radiation and wind push comet gas and dust away from the Sun." },
      { q: "Between which two planets lies the main Asteroid Belt?", options: ["Earth & Venus", "Mars & Jupiter", "Saturn & Uranus", "Mercury & Sun"], answerIdx: 1, explanation: "Millions of rocky asteroids orbit in the belt between Mars and Jupiter." },
      { q: "In what year is famous Halley's Comet expected to shine brightly near Earth again?", options: ["2030", "2061", "2150", "2099"], answerIdx: 1, explanation: "Halley's Comet orbits roughly every 76 years and returns in 2061." }
    ]
  },
  {
    id: "kids-sci-jc-bose",
    slug: "jagadish-chandra-bose-plants-wireless-radio",
    title: "Jagadish Chandra Bose: The Scientist Who Proved Plants Feel & Pioneered Radio",
    hindiTitle: "जगदीश चंद्र बोस: पौधों में संवेदना और वायरलेस रेडियो के महान भारतीय वैज्ञानिक",
    subject: "space_science",
    ageGroup: "10-14",
    coverImage: "/assets/kids/science_inventors.jpg",
    summary: "Discover how Acharya J.C. Bose invented the Crescograph to show plant life pulses and demonstrated wireless waves in 1895.",
    hindiSummary: "जानें कैसे आचार्य जगदीश चंद्र बोस ने क्रेस्कोग्राफ यंत्र से पौधों की वृद्धि मापी और रेडियो तरंगों का प्रदर्शन किया।",
    p1: "Did you know that the wireless Wi-Fi and Bluetooth signals connecting phones today share pioneering roots with Kolkata physicist Acharya Jagadish Chandra Bose? Back in 1895 at Kolkata Town Hall, J.C. Bose sent invisible millimeter radio waves straight through three solid walls to ring a bell and ignite gunpowder from across a hall!",
    p2: "Soon after, Bose turned his curiosity to living green gardens. He invented an ultra-delicate brass instrument called the Crescograph that magnified a plant's tiny growth by 10,000 times! Watching the needle quiver on smoked glass, he proved plants react smoothly to warm sunlight, gentle music, cold drops, and rough cuts just like living nervous systems.",
    p3: "Explorer Takeaway: True scientists treat every living leaf with respect — and Bose refused to hoard patents, sharing his inventions freely for humanity!",
    funFacts: [
      "A giant crater on the far side of the Moon is officially named 'Bose Crater' in honour of J.C. Bose!",
      "Bose's 1895 wireless radio demo used 60 GHz millimeter waves — frequencies now used in modern 5G and space links!",
      "He founded the Bose Institute in Kolkata in 1917, still a premier science research center today."
    ],
    flashcards: [
      { front: "What did Acharya J.C. Bose's Crescograph instrument measure?", back: "Tiny movements and growth in plants — magnifying movement 10,000 times!" },
      { front: "What historic public demonstration did J.C. Bose perform at Kolkata Town Hall in 1895?", back: "He sent wireless radio waves through walls to ring a bell without any connecting wires!" },
      { front: "How did lunar astronomers honour J.C. Bose on the Moon?", back: "By naming a 91-km lunar crater 'Bose Crater' in his memory." }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "Which delicate instrument did Jagadish Chandra Bose invent to record plant growth?", options: ["Barometer", "Crescograph", "Stethoscope", "Odometer"], answerIdx: 1, explanation: "The Crescograph magnified plant movements up to 10,000 times." },
      { q: "In which city did J.C. Bose demonstrate wireless radio waves in 1895?", options: ["Kolkata", "Chennai", "Pune", "Ahmedabad"], answerIdx: 0, explanation: "He staged his famous wireless demonstration at Calcutta (Kolkata) Town Hall." },
      { q: "Which cosmic feature bears J.C. Bose's name?", options: ["A ring of Saturn", "A crater on the Moon", "A comet tail", "A galaxy"], answerIdx: 1, explanation: "Bose Crater lies on the far side of the Moon." }
    ]
  },
  {
    id: "kids-sci-tessy-thomas",
    slug: "tessy-thomas-missile-woman-of-india-drdo",
    title: "Dr. Tessy Thomas: The 'Missile Woman of India' Reaching for the Skies",
    hindiTitle: "डॉ. टेसी थॉमस: भारत की 'मिसाइल वुमन' की प्रेरणादायक कहानी",
    subject: "space_science",
    ageGroup: "10-14",
    coverImage: "/assets/kids/science_inventors.jpg",
    summary: "Meet Kerala-born aerospace engineer Dr. Tessy Thomas, who walked past Thumba rockets as a child and later led Agni-IV & Agni-V.",
    hindiSummary: "जानें केरल में रॉकेट उड़ते देख बड़ी हुईं डॉ. टेसी थॉमस कैसे भारत के अग्नि मिसाइल कार्यक्रम की प्रमुख बनीं।",
    p1: "Growing up in Alappuzha near Kerala's coast, young Tessy Thomas watched silver sounding rockets soar into the sky from nearby Thumba Equatorial Rocket Launching Station! Inspired by science teachers and Dr. A.P.J. Abdul Kalam, she loved solving tough math equations and earned advanced degrees in engineering and guided missiles.",
    p2: "Joining DRDO, Dr. Tessy Thomas mastered aerospace guidance — designing smart onboard brains and super-tough carbon heat shields so long-range missiles survive scorching 3,000-degree re-entry heat without melting! She made history as the first woman scientist to head an Indian long-range missile project (Agni-IV and Agni-V).",
    p3: "Explorer Takeaway: Science never asks whether you are a boy or girl — only how curious, persistent, and courageous your mind is!",
    funFacts: [
      "Dr. Tessy Thomas is widely celebrated alongside Dr. Kalam as the 'Agni Putri' and 'Missile Woman of India'!",
      "Re-entry heat shields have to withstand temperatures hotter than glowing volcanic lava — over 3,000 degrees Celsius!",
      "She also received the Lal Bahadur Shastri National Award for Excellence in Public Administration."
    ],
    flashcards: [
      { front: "Why is Dr. Tessy Thomas famously nicknamed the 'Missile Woman of India'?", back: "She became the first woman Project Director to lead India's Agni-IV and Agni-V systems at DRDO!" },
      { front: "Which coastal rocket station near her childhood in Kerala inspired Dr. Tessy Thomas?", back: "Thumba Equatorial Rocket Launching Station (TERLS) near Thiruvananthapuram." },
      { front: "What key engineering challenge did she solve for re-entry vehicles?", back: "Guidance stability and heat-shield protection capable of surviving 3,000°C re-entry heat." }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "Which Indian rocket/defence research organization did Dr. Tessy Thomas lead missile projects for?", options: ["RBI", "DRDO", "ONGC", "SEBI"], answerIdx: 1, explanation: "Dr. Tessy Thomas served as Project Director and Director General at DRDO." },
      { q: "Which milestone made her the first woman leader in its field in India?", options: ["Headed Agni-IV & Agni-V projects", "Captained a submarine", "Painted Konark Temple", "Won Olympic hockey"], answerIdx: 0, explanation: "She was the first woman scientist to lead a major Indian strategic missile project." },
      { q: "From which state did Dr. Tessy Thomas hail?", options: ["Kerala", "Punjab", "Odisha", "Sikkim"], answerIdx: 0, explanation: "She grew up in Alappuzha, Kerala." }
    ]
  },
  {
    id: "kids-sci-rainbow-prism",
    slug: "how-rainbows-form-refraction-physics",
    title: "Sky Science: How Sunlight & Raindrops Paint a Seven-Colour Rainbow",
    hindiTitle: "आकाश का विज्ञान: धूप और पानी की बूंदें सात रंगों का इंद्रधनुष कैसे बनाती हैं?",
    subject: "space_science",
    ageGroup: "6-9",
    coverImage: "/assets/kids/science_inventors.jpg",
    summary: "Uncover the magic of VIBGYOR: how clear white sunlight actually hides violet, blue, green, yellow, orange, and red inside!",
    hindiSummary: "जानें सफेद दिखने वाली धूप में 7 रंग कैसे छिपे होते हैं और बारिश के बाद इंद्रधनुष कैसे बनता है।",
    p1: "Why does a rainbow appear only when the Sun shines while rain is still falling? White sunlight looks plain, yet it is actually a bundle of seven glowing colours travelling together: Violet, Indigo, Blue, Green, Yellow, Orange, and Red (VIBGYOR)!",
    p2: "When a beam of sunlight slips into a tiny round raindrop, the droplet bends the light (refraction), bounces it off the back inside wall like a tiny curved mirror (reflection), and bends it again coming out! Because violet light bends slightly sharper than red light, the seven colours fan apart into a breathtaking colourful arch in the sky opposite the Sun.",
    p3: "Explorer Takeaway: You can make your own mini rainbow at home anytime using a clear glass of water, a sunny window, and white paper!",
    funFacts: [
      "From an airplane window high above clouds, pilots sometimes see a rainbow forming a COMPLETE full circle!",
      "Stand with your back to the Sun whenever you hunt for a rainbow — it always appears opposite the Sun!",
      "Sometimes a fainter 'double rainbow' arches outside the main one with its colours flipped upside-down (Red inside, Violet outside)!"
    ],
    flashcards: [
      { front: "What do the 7 letters of VIBGYOR stand for?", back: "Violet, Indigo, Blue, Green, Yellow, Orange, Red — the seven visible rainbow colours!" },
      { front: "Where must the Sun be behind you to spot a rainbow?", back: "Behind your back! Rainbows always form in sunlit raindrops opposite the Sun." },
      { front: "Which colour bends the least (sits at the outer top edge) of a primary rainbow?", back: "Red sits along the outer top arch, while Violet sits along the inner arch." }
    ],
    readingMinutes: 3,
    quiz: [
      { q: "Which optical process inside raindrops separates white sunlight into 7 rainbow colours?", options: ["Magnetism", "Refraction and internal reflection", "Freezing", "Sound echo"], answerIdx: 1, explanation: "Raindrops refract (bend) light, reflect it internally, and disperse its 7 wavelengths." },
      { q: "Where is the Sun located when you see a rainbow in front of you?", options: ["Directly overhead", "Behind your back", "Inside the rainbow", "Below the horizon only"], answerIdx: 1, explanation: "Rainbows appear in the sky opposite the Sun's direction." },
      { q: "What shape is a full rainbow when seen from an airplane high up?", options: ["Triangle", "Square", "Complete circle", "Straight line"], answerIdx: 2, explanation: "Without the ground blocking the bottom half, a rainbow forms a full 360-degree ring!" }
    ]
  },
  {
    id: "kids-sci-sky-blue",
    slug: "why-is-the-sky-blue-rayleigh-raman-scattering",
    title: "Curiosity Lab: Why Is the Sky Blue by Noon & Fiery Orange at Sunset?",
    hindiTitle: "कौतुक प्रयोगशाला: दोपहर में आसमान नीला और शाम को लाल-नारंगी क्यों होता है?",
    subject: "space_science",
    ageGroup: "10-14",
    coverImage: "/assets/kids/science_inventors.jpg",
    summary: "Learn how tiny nitrogen and oxygen air molecules scatter short blue light waves all day while golden reds win at dusk.",
    hindiSummary: "समझें कि हवा के छोटे कण नीली किरणों को कैसे फैलाते हैं जिससे दिन में आकाश नीला और सूर्यास्त सुनहरा दिखता है।",
    p1: "Have you ever wondered why Earth boasts a cheerful azure sky while astronauts on the Moon see a pitch-black sky even at sunny noon? The secret sits right above our heads: Earth's blanket of air! Our atmosphere is packed with billions of invisible nitrogen and oxygen gas molecules.",
    p2: "Sunlight travels in tiny waves: red light moves in long gentle waves, while blue and violet light ripple in short choppy waves. When sunlight hits air molecules, long red waves sail mostly straight past, while choppy blue waves bump and scatter in every direction across the sky! At sunset, sunlight travels through far more air sideways, scattering blue away and leaving glowing crimson and gold!",
    p3: "Explorer Takeaway: Never be embarrassed to ask 'simple' childlike questions like 'Why is the sky blue?' — answering questions like that built modern physics!",
    funFacts: [
      "Without an atmosphere on the Moon, astronauts see black space and twinkling stars even at bright lunar noon!",
      "Blue light waves scatter nearly 10 times more strongly in air than long red light waves!",
      "After volcanic dust or monsoon mist cleans the air, sunsets glow extra brilliant pink and amber!"
    ],
    flashcards: [
      { front: "Why does Earth's daytime sky look bright blue?", back: "Air molecules scatter short-wavelength blue sunlight in every direction across the sky!" },
      { front: "Why does the setting Sun glow orange and red?", back: "Sunlight travels through a thicker slice of air at dusk, scattering blue light out and letting red pass through." },
      { front: "What colour is the sky on the Moon at noon?", back: "Pitch black — because the Moon has no atmosphere to scatter sunlight!" }
    ],
    readingMinutes: 3,
    quiz: [
      { q: "Why is Earth's daytime sky blue?", options: ["Water reflects off oceans", "Gas molecules scatter short blue sunlight waves", "Clouds are painted blue", "Gravity pulls blue downward"], answerIdx: 1, explanation: "Rayleigh scattering by nitrogen and oxygen molecules scatters shorter blue wavelengths." },
      { q: "What colour is the daytime sky seen from the Moon's surface?", options: ["Bright sky blue", "Pitch black", "Neon green", "Bright yellow"], answerIdx: 1, explanation: "With no air to scatter sunlight, the Moon's sky remains dark black even during daytime." },
      { q: "Why do sunsets turn fiery orange and red?", options: ["The Sun cools down at night", "Sunlight passes through more air sideways, scattering away blue light", "Birds flap dust up", "Moonlight mixes with Sun"], answerIdx: 1, explanation: "Longer path through air scatters away blue/violet light, leaving red and orange hues." }
    ]
  },
  {
    id: "kids-sci-photosynthesis",
    slug: "photosynthesis-leaf-solar-kitchen-magic",
    title: "Green Kitchens: How Every Leaf Cooks Sunlight Into Oxygen & Sugar",
    hindiTitle: "पौधों की हरित रसोई: पत्तियाँ धूप और पानी से भोजन और ऑक्सीजन कैसे बनाती हैं?",
    subject: "space_science",
    ageGroup: "6-9",
    coverImage: "/assets/kids/wildlife_nature.jpg",
    summary: "Shrink down inside a green peepal leaf to watch chlorophyll solar panels bake sugar and puff fresh oxygen for Earth!",
    hindiSummary: "जानें पेड़ की हर पत्ती सूरज की रोशनी, पानी और हवा से हमारे लिए जीवनदायी ऑक्सीजन और भोजन कैसे बनाती है।",
    p1: "Look at the big peepal or mango tree outside your window — you are staring at a silent solar-powered food factory! Unlike humans who visit kitchens or markets, green plants cook their own meals right inside their leaves using a clever chemical recipe called Photosynthesis ('putting together with light').",
    p2: "Tiny green helpers called Chlorophyll inside each leaf soak up golden sunlight. Tree roots sip water from the soil, while microscopic leaf pores (called stomata) breathe in carbon dioxide gas from the air. Inside that leaf kitchen, sunlight blends water and air into sweet plant food (glucose) — and puffs clean fresh oxygen right out for us to breathe!",
    p3: "Explorer Takeaway: One mature leafy tree can produce enough fresh oxygen each year for two people — planting native saplings is giving Earth a breath of life!",
    funFacts: [
      "The tiny breathing mouths on the underside of leaves are called 'Stomata'!",
      "Over 50% of Earth's oxygen actually comes from microscopic green ocean algae called phytoplankton!",
      "In autumn, leaves turn yellow and orange when green chlorophyll fades and hides warmer pigments beneath."
    ],
    flashcards: [
      { front: "What three ingredients do leaves need for Photosynthesis?", back: "Sunlight + Water (from roots) + Carbon Dioxide (from air)!" },
      { front: "What green pigment inside leaves catches sunlight like a solar panel?", back: "Chlorophyll!" },
      { front: "What life-saving gas do leaves release into the sky after making food?", back: "Clean Oxygen (O2)!" }
    ],
    readingMinutes: 3,
    quiz: [
      { q: "Which gas do green plants absorb from air to make food during photosynthesis?", options: ["Carbon Dioxide", "Helium", "Argon", "Neon"], answerIdx: 0, explanation: "Plants take in carbon dioxide through leaf stomata and release oxygen." },
      { q: "What green pigment lets leaves capture sunlight energy?", options: ["Hemoglobin", "Chlorophyll", "Calcium", "Nitrogen"], answerIdx: 1, explanation: "Chlorophyll absorbs light energy to drive photosynthesis." },
      { q: "What are the tiny microscopic pores on leaves that exchange gases called?", options: ["Craters", "Stomata", "Pistons", "Gills"], answerIdx: 1, explanation: "Stomata are tiny leaf openings for gas intake and water vapour release." }
    ]
  },
  {
    id: "kids-sci-volcanoes",
    slug: "volcanoes-tectonic-plates-barren-island-india",
    title: "Fire Under Our Feet: Volcanoes, Earthquakes & India's Own Barren Island",
    hindiTitle: "धरती के नीचे की आग: ज्वालामुखी, टेक्टोनिक प्लेट्स और भारत का बैरेन द्वीप",
    subject: "space_science",
    ageGroup: "10-14",
    coverImage: "/assets/kids/ocean_discovery.jpg",
    summary: "Peek beneath Earth's puzzle-piece crust to see how Himalayas rise slowly and discover South Asia's only active volcano in Andaman!",
    hindiSummary: "धरती के भीतर की परतों, हिमालय के निर्माण और अंडमान में स्थित भारत के एकमात्र सक्रिय ज्वालामुखी को जानें।",
    p1: "Earth feels rock-solid beneath your sneakers, yet our planet's outer shell (the crust) isn't one solid coconut shell — it is cracked into giant rocky puzzle pieces called Tectonic Plates! Those plates creep slowly atop warm semi-molten mantle rock about as fast as your fingernails grow.",
    p2: "When India's tectonic plate slowly bumped into Asia millions of years ago, rock folded skyward to build the towering Himalayas! Elsewhere, molten magma squeezes up through cracks to form volcanoes. Did you know India has its very own live active volcano? Far out in the Andaman Sea sits Barren Island — South Asia's only active volcano, puffing steam above bright turquoise coral waters!",
    p3: "Explorer Takeaway: Understanding Earth's moving plates helps engineers build earthquake-safe schools and early warning buoys across coastal India.",
    funFacts: [
      "Underground molten rock is called Magma — once it bursts out into open air, scientists call it Lava!",
      "Mount Everest still rises roughly 4 millimetres taller every single year as tectonic plates gently push!",
      "65 million years ago, ancient volcanic lava flows in western India built the famous step-like Deccan Traps hills!"
    ],
    flashcards: [
      { front: "What is the difference between Magma and Lava?", back: "Magma is molten rock still underground; once it erupts above the surface, it is called Lava!" },
      { front: "Where is India's (and South Asia's) only active volcano located?", back: "Barren Island in the Andaman & Nicobar Islands in the Bay of Bengal!" },
      { front: "What pushed up the towering Himalayan mountain range?", back: "The Indian tectonic plate slowly colliding into the Eurasian plate over millions of years!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "Where is India's only confirmed active volcano located?", options: ["Mount Abu", "Barren Island (Andaman)", "Dal Lake", "Nilgiri Hills"], answerIdx: 1, explanation: "Barren Island in the Andaman Sea is South Asia's only active volcano." },
      { q: "What is underground melted rock called BEFORE it erupts out of a volcano?", options: ["Granite", "Magma", "Chalk", "Quartz"], answerIdx: 1, explanation: "Molten rock below Earth's surface is magma; above ground it becomes lava." },
      { q: "Which colossal mountain range formed when the Indian plate collided with Asia?", options: ["The Andes", "The Himalayas", "The Rockies", "The Alps"], answerIdx: 1, explanation: "The collision of India and Eurasia folded Earth's crust into the Himalayas." }
    ]
  },
  {
    id: "kids-sci-deep-ocean",
    slug: "deep-ocean-bioluminescence-samudrayaan",
    title: "Ocean Explorers: Glowing Deep-Sea Creatures & India's Samudrayaan Submarine",
    hindiTitle: "समुद्र के खोजकर्ता: अंधेरे सागर में चमकने वाले जीव और भारत का समुद्रयान मिशन",
    subject: "space_science",
    ageGroup: "10-14",
    coverImage: "/assets/kids/ocean_discovery.jpg",
    summary: "Dive 6,000 metres deep in India's Matsya-6000 submersible to meet glowing jellyfish and coral reef guardians.",
    hindiSummary: "भारत की मत्स्य-6000 पनडुब्बी के साथ समुद्र की 6,000 मीटर गहराई में चमकने वाले रहस्यमय जीवों से मिलें।",
    p1: "Did you know humans have detailed maps of Mars, yet over 80% of our own planet's deep ocean floor remains unexplored? Dive past sunny coral reefs where sea turtles glide, down past 1,000 metres into the Midnight Zone — a chilly world where sunlight never reaches and pressure feels like elephants standing on your thumb!",
    p2: "To light up this dark world, over 75% of deep-sea animals make their own living neon light called Bioluminescence — flashing electric blue jellyfish tendrils and glowing anglerfish lures! Now Indian ocean engineers at NIOT Chennai are building Matsya-6000 for Mission Samudrayaan: a titanium sphere carrying three explorers 6 kilometres beneath the Indian Ocean!",
    p3: "Explorer Takeaway: Keeping plastic bottles and wrappers out of drains protects ocean corals, sea turtles, and glowing sea creatures for generations!",
    funFacts: [
      "Bioluminescence is 'cold light' created chemically — fireflies on land and jellyfish at sea share this superpower!",
      "India's Samudrayaan submersible 'Matsya-6000' uses a super-strong titanium sphere to withstand 600 times normal air pressure!",
      "The longest mountain chain on Earth isn't on land — the Mid-Ocean Ridge winds 65,000 km underwater!"
    ],
    flashcards: [
      { front: "What is 'Bioluminescence' in deep-sea creatures?", back: "The amazing ability of living organisms (like jellyfish & fireflies) to glow with natural chemical light!" },
      { front: "What is India's deep-ocean 6,000-metre crewed mission called?", back: "Samudrayaan, using the titanium submersible Matsya-6000!" },
      { front: "Why shouldn't plastic bags reach storm drains or beaches?", back: "Sea turtles mistake floating plastic bags for jellyfish and rivers carry plastic straight into oceans!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "What is the ability of deep-sea fish and jellyfish to produce their own glow called?", options: ["Photosynthesis", "Bioluminescence", "Evaporation", "Magnetism"], answerIdx: 1, explanation: "Bioluminescence is light produced by chemical reactions inside living creatures." },
      { q: "What is the name of India's deep-sea crewed submersible designed to dive 6,000 metres?", options: ["Matsya-6000", "Chandrayaan", "Vikrant", "Agni-5"], answerIdx: 0, explanation: "Matsya-6000 is being developed by NIOT Chennai under the Samudrayaan mission." },
      { q: "Why do plastic bags pose a big danger to sea turtles?", options: ["Turtles mistake them for jellyfish food", "They block sunlight only", "They weigh anchors down", "They freeze water"], answerIdx: 0, explanation: "Floating plastic bags look remarkably like jellyfish, a sea turtle's favourite meal." }
    ]
  },
  {
    id: "kids-sci-honeybees",
    slug: "honeybees-pollination-hexagon-engineering",
    title: "Tiny Architects: Why Honeybees Build Perfect Hexagons & Feed the World",
    hindiTitle: "नन्हे इंजीनियर: मधुमक्खियाँ षट्कोण (Hexagon) छत्ते क्यों बनाती हैं और खेती कैसे बचाती हैं?",
    subject: "space_science",
    ageGroup: "6-9",
    coverImage: "/assets/kids/wildlife_nature.jpg",
    summary: "Discover how buzzing honeybees communicate flower maps through waggle dances and build nature's smartest 6-sided honeycomb.",
    hindiSummary: "जानें मधुमक्खियाँ अपने छत्ते में 6 भुजाओं वाले कोष्ठक क्यों बनाती हैं और हमारे फलों-सब्जियों में उनका क्या योगदान है।",
    p1: "Next time you crunch a crisp Kashmiri apple, scoop yellow mango, or bite fresh cucumber, thank a tiny buzzing insect: the honeybee! About one-third of all the nutritious food bites humans eat depend on bees, butterflies, and birds carrying golden pollen dust from blossom to blossom (Pollination).",
    p2: "Honeybees are also master mathematicians and engineers! Inside their hive, worker bees mould beeswax into tightly packed six-sided Hexagons — never circles or pentagons. Why? Because hexagons fit edge-to-edge with zero wasted gaps while holding the maximum sweet honey using the least possible wax! Even cooler: scout bees perform a figure-8 'Waggle Dance' telling hive-mates the exact angle and distance to juicy flowers!",
    p3: "Explorer Takeaway: Planting small marigold, tulsi, or sunflower pots on your balcony gives thirsty urban bees welcome nectar stops!",
    funFacts: [
      "A single honeybee colony can pollinate 300 million flowers in just one sunny day!",
      "To make one small spoonful of honey, bees visit thousands of blossoms and beat wings 200 times a second!",
      "Honey never spoils — edible golden honey was found inside 3,000-year-old ancient pots!"
    ],
    flashcards: [
      { front: "Why do honeybees use 6-sided Hexagon cells in their honeycomb?", back: "Hexagons pack together with zero wasted gaps and hold maximum honey using minimum wax!" },
      { front: "How does a scout bee tell sister bees where fresh flowers are blooming?", back: "By performing a figure-8 'Waggle Dance' showing direction relative to the Sun and distance!" },
      { front: "What vital farm job do bees do while sipping sweet flower nectar?", back: "Pollination — carrying pollen between flowers so fruits, nuts, and seeds can grow!" }
    ],
    readingMinutes: 3,
    quiz: [
      { q: "What geometric shape do honeybees use for their honeycomb cells?", options: ["Circles", "Pentagons", "Hexagons (6 sides)", "Triangles"], answerIdx: 2, explanation: "Hexagons tile seamlessly without gaps and minimize wax needed." },
      { q: "How do honeybees share the exact location of good flowers with their hive?", options: ["Barking", "Waggle Dance", "Writing notes", "Tapping leaves"], answerIdx: 1, explanation: "Bees perform a figure-8 waggle dance indicating direction and distance." },
      { q: "What crucial gift does pollination give farmers and families?", options: ["Rainstorms", "Fruits, vegetables & seeds growing", "Salty water", "More stones"], answerIdx: 1, explanation: "Pollination fertilizes blossoms so fruits, vegetables, and seeds develop." }
    ]
  },
  {
    id: "kids-sci-pslv-workhorse",
    slug: "isro-pslv-polar-rocket-record-104-satellites",
    title: "India's Sky Truck: How PSLV Rockets Launched 104 Satellites in One Ride!",
    hindiTitle: "इसरो का भरोसेमंद रॉकेट: पीएसएलवी (PSLV) ने एक साथ 104 सैटेलाइट कैसे छोड़े?",
    subject: "space_science",
    ageGroup: "10-14",
    coverImage: "/assets/kids/space.jpg",
    summary: "Learn how multistage rockets shed empty fuel tanks like relay runners and watch how PSLV-C37 broke a world spaceflight record.",
    hindiSummary: "जानें मल्टी-स्टेज रॉकेट कैसे काम करते हैं और 2017 में भारत के PSLV रॉकेट ने 104 उपग्रह एक साथ भेजकर विश्व रिकॉर्ड कैसे बनाया।",
    p1: "Why don't rockets climb into space like regular jet airplanes? Because airplanes need air wings to fly — whereas rockets carry their own oxygen and blast straight up above all air! Wait — if fuel tanks are super heavy, carrying empty tanks all the way to orbit wastes energy. So clever rocket engineers stack rockets in 'Stages'!",
    p2: "Meet ISRO's Polar Satellite Launch Vehicle (PSLV), nicknamed 'India's Workhorse Rocket' for dozens of flawless flights! PSLV fires four distinct stages — dropping empty solid and liquid stages safely into the ocean as it climbs higher and lighter. In February 2017, PSLV-C37 dazzled the world by releasing 104 satellites into crisp orbit during a single 18-minute ride, including student nanosatellites!",
    p3: "Explorer Takeaway: Just like a rocket sheds heavy empty weight stage-by-stage to reach orbit, letting go of distractions helps you soar towards big goals!",
    funFacts: [
      "PSLV launched both India's historic Chandrayaan-1 Moon probe (2008) AND Mangalyaan Mars probe (2013)!",
      "Sriharikota sits close to Earth's equator, giving eastward rockets a free 1,600 km/h speed boost from Earth's spin!",
      "In 2017, PSLV-C37 launched satellites for 7 different countries in a single record flight."
    ],
    flashcards: [
      { front: "Why are big space rockets built in 3 or 4 separable 'stages'?", back: "To drop heavy empty fuel tanks mid-flight so the upper rocket accelerates much faster with less weight!" },
      { front: "How many satellites did ISRO's PSLV-C37 place into orbit in one launch in 2017?", back: "104 satellites in a single launch — setting an unforgettable world milestone!" },
      { front: "Which famous deep-space Indian missions blasted off atop a PSLV rocket?", back: "Both Chandrayaan-1 (Moon, 2008) and Mangalyaan (Mars, 2013) plus Aditya-L1 (Sun, 2023)!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "Why do space rockets drop empty lower stages on their climb to orbit?", options: ["To save fuel by shedding dead weight", "To make thunder louder", "To hit clouds", "Because screws fall loose"], answerIdx: 0, explanation: "Dropping empty tanks lightens the vehicle so upper stages reach orbital speed efficiently." },
      { q: "How many satellites did PSLV-C37 carry in February 2017?", options: ["12", "50", "104", "8"], answerIdx: 2, explanation: "PSLV-C37 deployed 104 satellites smoothly in one mission." },
      { q: "From which island spaceport does ISRO launch PSLV rockets?", options: ["Sriharikota (Andhra Pradesh)", "Port Blair", "Diu", "Rameswaram"], answerIdx: 0, explanation: "Satish Dhawan Space Centre (SDSC) is on Sriharikota island in Andhra Pradesh." }
    ]
  },
  {
    id: "kids-sci-water-cycle",
    slug: "monsoon-water-cycle-cloud-raindrop-journey",
    title: "A Raindrop's Round Trip: How Sunshine Lifts Ocean Water Into Monsoon Rain",
    hindiTitle: "पानी की बूंद की अनोखी यात्रा: समंदर से बादल और फिर खेतों में मानसून बारिश",
    subject: "space_science",
    ageGroup: "6-9",
    coverImage: "/assets/kids/atlas.jpg",
    summary: "Follow little Boondi the Water Drop through Evaporation, Condensation, Precipitation, and groundwater recharge!",
    hindiSummary: "पानी की नन्ही बूंद 'बूंदी' के साथ वाष्पीकरण, संघनन और मानसून वर्षा के चक्र को आसानी से समझें।",
    p1: "Take a sip of cool drinking water — astonishingly, that exact water drop may have once splashed dinosaurs or floated in Himalayan snow! Earth recycles the same water endlessly using a giant invisible engine powered by the Sun called the Water Cycle.",
    p2: "First comes Evaporation: warm tropical sunbeams tickle blue Indian Ocean water into rising invisible water vapour. High in the cool sky comes Condensation: vapour chills around tiny dust specks to pack into puffy monsoon clouds. Finally comes Precipitation: heavy cool droplets tumble back down as refreshing rain, snowing mountain peaks and filling village wells, rivers, and soil aquifers!",
    p3: "Explorer Takeaway: Saving rainwater in rooftops and turning off dripping taps keeps Earth's fresh groundwater healthy for every farm and family!",
    funFacts: [
      "Only about 3% of Earth's water is fresh water — and most of that sits frozen inside polar glaciers!",
      "A single big fluffy cumulus monsoon cloud can weigh as much as 100 elephants (over 500 tonnes of water)!",
      "Trees also puff moisture skyward through leaves — a process scientists call Transpiration!"
    ],
    flashcards: [
      { front: "What turns liquid ocean water into rising invisible vapour on a sunny day?", back: "Evaporation — powered by heat energy from the Sun!" },
      { front: "What forms puffy clouds when warm water vapour cools down high in the sky?", back: "Condensation — vapour turns back into tiny liquid droplets or ice crystals!" },
      { front: "What covers rain, hail, sleet, and snow falling back to Earth?", back: "Precipitation!" }
    ],
    readingMinutes: 3,
    quiz: [
      { q: "Which energy source drives Earth's continuous Water Cycle?", options: ["Wind turbines", "Heat from the Sun", "Volcanoes only", "Car engines"], answerIdx: 1, explanation: "Solar heat evaporates ocean water to keep the global water cycle moving." },
      { q: "What is the change of cool water vapour back into cloud droplets called?", options: ["Evaporation", "Condensation", "Magnetism", "Melting"], answerIdx: 1, explanation: "Condensation cools water vapour into tiny cloud droplets." },
      { q: "Roughly what percentage of all water on Earth is freshwater?", options: ["97%", "50%", "About 3%", "25%"], answerIdx: 2, explanation: "97% of Earth's water is salty ocean water; only about 3% is freshwater." }
    ]
  },
  {
    id: "kids-sci-human-heart",
    slug: "amazing-human-heart-pulse-science-story",
    title: "Inside You: The Tireless Pumping Engine Calling Beat-Beat Inside Your Chest",
    hindiTitle: "हमारे शरीर का चमत्कार: बिना रुके धड़कने वाला अद्भुत दिल और रक्त संचार",
    subject: "space_science",
    ageGroup: "10-14",
    coverImage: "/assets/kids/science_inventors.jpg",
    summary: "Shrink down like a red blood cell to ride through four heart chambers delivering oxygen from lungs to fingertips!",
    hindiSummary: "जानें मुट्ठी के आकार का हमारा हृदय रोज़ लगभग 1,00,000 बार कैसे धड़कता है और पूरे शरीर में ऑक्सीजन पहुंचाता है।",
    p1: "Make a tight fist with your hand and place it gently slightly left of the middle of your chest — that's roughly the size of your own mighty Human Heart! Even while you sleep peacefully or sprint across a playground, your heart muscle never takes a single weekend holiday.",
    p2: "Inside sit four clever rooms: two receiving upper chambers (atria) and two strong pumping lower chambers (ventricles). First, oxygen-poor blood gets pumped gently to your lungs to pick up fresh air. Back inside the heart, the powerful left chamber blasts bright red oxygen-rich blood through thousands of kilometres of tiny highways (arteries) down to your toes and up to your thinking brain!",
    p3: "Explorer Takeaway: Skipping rope, playing football, munching colourful fruits, and sleeping soundly keep your four-chamber heart super strong!",
    funFacts: [
      "Your heart beats roughly 100,000 times every single day — pumping around 7,200 litres of blood!",
      "The familiar 'lub-dub' sound heard through a doctor's stethoscope is actually heart valves snapping shut smoothly!",
      "Laid end-to-end, all blood vessels inside one person could circle Earth's equator over twice!"
    ],
    flashcards: [
      { front: "How many chambers (rooms) does the human heart have?", back: "Four chambers: two upper Atria (receivers) and two lower Ventricles (pumps)!" },
      { front: "Which organs supply fresh oxygen to dark blood returning to the heart?", back: "Your left and right Lungs!" },
      { front: "What actually makes the 'lub-dub' heartbeat sound?", back: "One-way heart valves snapping shut cleanly to stop blood from flowing backwards!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "How many chambers inside the human heart work together to pump blood?", options: ["2", "3", "4", "6"], answerIdx: 2, explanation: "Humans have a 4-chambered heart: left/right atria and left/right ventricles." },
      { q: "Where does blood travel from the right side of the heart to collect fresh oxygen?", options: ["Stomach", "Lungs", "Ears", "Fingernails"], answerIdx: 1, explanation: "The right ventricle pumps blood to the lungs to absorb fresh oxygen." },
      { q: "What causes the classic 'lub-dub' sound heard with a stethoscope?", options: ["Bones knocking", "Heart valves closing smoothly", "Lungs sneezing", "Teeth chattering"], answerIdx: 1, explanation: "Closing heart valves create the distinct two-beat lub-dub sound." }
    ]
  },

  // ================= MORAL FABLES & INDIAN HERITAGE (21 STORIES) =================
  {
    id: "kids-hist-tenali-brinjals",
    slug: "tenali-rama-golden-brinjal-honesty-story",
    title: "Tenali Rama & The King's Special Brinjals: Wit Meets Warm Honesty",
    hindiTitle: "तेनालीराम की चतुराई: राजा के खास बैंगन और बुद्धिमानी की मजेदार कहानी",
    subject: "indian_history",
    ageGroup: "6-9",
    coverImage: "/assets/kids/panchatantra_forest.jpg",
    summary: "Laugh along with clever court poet Tenali Rama from Vijayanagara as he outwits a jealous minister's trap without telling a lie!",
    hindiSummary: "विजयनगर के चतुर तेनालीराम ने बिना झूठ बोले ईर्ष्यालु मंत्री की चाल को अपनी हंसी-मज़ाक और बुद्धि से कैसे मात दी!",
    p1: "Five hundred years ago in the prosperous southern empire of Vijayanagara ruled wise Emperor Krishnadevaraya — and his wittiest poet-advisor, Tenali Ramakrishna! One royal garden grew rare purple brinjals so delicious that guards watched them day and night, and even royal guests rarely tasted them.",
    p2: "One evening, Tenali Rama's wife cooked a pinch of the royal brinjals after his young son begged to try them. Knowing jealous ministers were watching to trap him, Tenali dressed his boy in rain-soaked clothes on a sunny night, poured water over the roof while serving brinjal curry, and told his son: 'Look! Isn't it raining hard?' When the angry King questioned him the next morning, Tenali calmly replied: 'Check my little son, Your Majesty — ask him whether it rained outside while he ate! I never tricked him about the taste, only protected a promise!' The boy swore it had poured all night, making the King burst out laughing at Tenali's theatrical cleverness — and gifting Tenali a royal basket of brinjals!",
    p3: "Explorer Takeaway: Good humour and sharp thinking can defuse tense moments peacefully while teaching folks to share kindness freely.",
    funFacts: [
      "Tenali Ramakrishna was one of the famed 'Ashtadiggajas' — eight scholarly poets at Vijayanagara's court in Hampi!",
      "Hampi's stone ruins in Karnataka — with its iconic stone chariot — remain a UNESCO World Heritage treasure.",
      "Tales of Tenali Rama teach kids observation skills, quick wordplay, and calm courage!"
    ],
    flashcards: [
      { front: "Which famous 16th-century empire did Tenali Ramakrishna and Krishnadevaraya belong to?", back: "The Vijayanagara Empire, whose capital was glorious Hampi in Karnataka!" },
      { front: "What were the eight celebrated poets in Krishnadevaraya's court called?", back: "The 'Ashtadiggajas' (Eight Scholarly Giants)!" },
      { front: "What core strength did Tenali Rama use to solve tricky court puzzles?", back: "Sharp observation, playful wit, and calm presence of mind!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "Which Indian emperor's court featured witty advisor Tenali Rama?", options: ["Akbar", "Krishnadevaraya of Vijayanagara", "Harsha", "Tipu Sultan"], answerIdx: 1, explanation: "Tenali Ramakrishna served Emperor Krishnadevaraya of Vijayanagara." },
      { q: "Where are the historic stone ruins of Vijayanagara's capital located today?", options: ["Hampi, Karnataka", "Agra, UP", "Shimla, HP", "Puri, Odisha"], answerIdx: 0, explanation: "Vijayanagara's capital ruins stand at Hampi, Karnataka." },
      { q: "What quality helped Tenali Rama shine in tough royal riddles?", options: ["Quick wit and keen observation", "Shouting loudly", "Running away", "Hiding gold"], answerIdx: 0, explanation: "Tenali solved court dilemmas through clever observation and peaceful humour." }
    ]
  },
  {
    id: "kids-hist-birbal-line",
    slug: "akbar-birbal-shorten-line-without-erasing",
    title: "Birbal's Genius Line: How to Make Any Line Shorter Without Touching It",
    hindiTitle: "अकबर और बीरबल: बिना मिटाए लकीर को छोटा करने की अनोखी पहेली",
    subject: "indian_history",
    ageGroup: "6-9",
    coverImage: "/assets/kids/heritage_konark.jpg",
    summary: "Solve Emperor Akbar's famous court challenge just like Birbal — showing how helping others shine beats tearing anyone down!",
    hindiSummary: "सम्राट अकबर के दरबार की प्रसिद्ध पहेली: बिना हाथ लगाए रेखा को छोटा कैसे करें? बीरबल का सुंदर उत्तर पढ़ें।",
    p1: "One morning in Agra's Red Fort court, Emperor Akbar picked up charcoal and drew a crisp straight line six inches long on the marble floor. Turning to his courtiers, he challenged everyone: 'Make my line shorter — WITHOUT erasing, rubbing, or touching a single speck of it!'",
    p2: "One minister stared silently; another scratched his beard thinking of magic tricks. At last, wise Birbal stepped forward smiling, took the chalk, and smoothly drew a brand-new line twice as long right beside Akbar's mark! 'See, Your Majesty,' bowed Birbal cheerfully. 'Without touching your line at all, yours now looks shorter beside a taller one!'",
    p3: "Explorer Takeaway: In school and life, you never need to pull classmates down to look smart — just focus on growing taller through your own learning and kindness!",
    funFacts: [
      "Birbal's real name was Mahesh Das, famed for wit, poetry, and fairness across medieval India.",
      "Drawing a longer line is a timeless lesson in creative lateral thinking ('thinking outside the box')!",
      "Akbar and Birbal stories have been told across Indian families in dozens of languages for over 400 years."
    ],
    flashcards: [
      { front: "How did Birbal make Emperor Akbar's floor line shorter without erasing it?", back: "He drew a much longer line right next to it!" },
      { front: "What was Birbal's birth name before receiving the title Birbal?", back: "Mahesh Das!" },
      { front: "What real-life value does Birbal's longer line teach students?", back: "Grow taller through your own hard work rather than pulling others down!" }
    ],
    readingMinutes: 3,
    quiz: [
      { q: "How did Birbal solve the challenge of shortening Akbar's line without touching it?", options: ["Blew dust on it", "Drew a longer line next to it", "Covered it with cloth", "Cut the marble"], answerIdx: 1, explanation: "Drawing a longer line alongside made the original line shorter by comparison." },
      { q: "What was Birbal's original birth name?", options: ["Mahesh Das", "Tansen", "Kabir", "Todar Mal"], answerIdx: 0, explanation: "Birbal was born as Mahesh Das." },
      { q: "What kind of thinking does this riddle celebrate?", options: ["Lateral creative thinking", "Copying friends", "Anger", "Giving up early"], answerIdx: 0, explanation: "Looking beyond obvious rules reveals simple creative solutions." }
    ]
  },
  {
    id: "kids-hist-monkey-croc",
    slug: "panchatantra-monkey-crocodile-jamun-friendship",
    title: "Panchatantra Classic: The Jamun-Tree Monkey & The Foolish Crocodile",
    hindiTitle: "पंचतंत्र कहानी: जामुन के पेड़ वाला चतुर बंदर और लालची मगरमच्छ",
    subject: "indian_history",
    ageGroup: "6-9",
    coverImage: "/assets/kids/panchatantra_forest.jpg",
    summary: "See how a quick-thinking riverside monkey keeps his heart safe when a friend breaks his trust mid-river!",
    hindiSummary: "जानें कैसे नर्मद नदी किनारे जामुन खाकर रहने वाले बंदर ने अपनी चतुराई से मगरमच्छ के धोखे से अपनी जान बचाई।",
    p1: "Once a cheerful monkey lived atop a shady jamun tree hanging over a sparkling blue river, tossing sweet purple fruit down to a crocodile who swam by daily. Soon the crocodile's wife tasted the sugary jamuns and grew greedy: 'If the fruit is so sweet, imagine how delicious the monkey's heart must taste! Bring him home tonight!'",
    p2: "Reluctantly, the crocodile invited the monkey onto his scaly back for a dinner trip. Halfway across the deep swirling river, the crocodile blurted out the secret plot! Did the monkey panic and splash blindly? No! Thinking fast, he slapped his forehead: 'Oh silly friend! Why didn't you tell me earlier? I left my heart tucked safely inside the hollow branch back on the jamun tree! Swim back quick so I can fetch it!' Foolishly believing him, the crocodile paddled right back — and with one nimble leap, the monkey vaulted safely back into high leaves!",
    p3: "Explorer Takeaway: Never lose your cool in a tricky spot — calm thinking gives you wings when brute strength traps you!",
    funFacts: [
      "This beloved tale comes from Book Four ('Labdhapranasam' — Loss of Gains) of Vishnu Sharma's Panchatantra!",
      "Jamun fruit is rich in iron and vitamin C — India's favourite purple monsoon berry!",
      "Many folk storytellers around the world adapted this monkey-and-crocodile bridge trick."
    ],
    flashcards: [
      { front: "What clever excuse convinced the crocodile to swim back to the riverbank?", back: "The monkey claimed he had left his heart stored inside the jamun tree trunk!" },
      { front: "Which sweet purple fruit helped start their friendship?", back: "Sweet ripe Jamuns (Java plums) growing over the river!" },
      { front: "What key life skill saved the monkey in mid-river?", back: "Staying calm instead of panicking under sudden betrayal!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "What sweet fruit did the monkey share daily with the crocodile?", options: ["Coconut", "Jamun", "Pineapple", "Almond"], answerIdx: 1, explanation: "The monkey tossed sweet jamun fruits from his riverside tree." },
      { q: "How did the monkey convince the crocodile to return to shore?", options: ["Promised gold", "Claimed he left his heart in the tree", "Called an elephant", "Sang a lullaby"], answerIdx: 1, explanation: "He pretended his heart was hanging back on the jamun tree branch." },
      { q: "What lesson does this Panchatantra story teach?", options: ["Quick calm thinking overcomes danger", "Never eat fruit", "Always trust greed", "Never swim"], answerIdx: 0, explanation: "Presence of mind helps solve sudden emergencies." }
    ]
  },
  {
    id: "kids-hist-four-friends",
    slug: "panchatantra-four-friends-teamwork-deer-crow-mouse-turtle",
    title: "Panchatantra Unity: Four Unlikely Forest Friends Save Each Other",
    hindiTitle: "पंचतंत्र: कौआ, चूहा, कछुआ और हिरण — चार दोस्तों की अटूट एकता",
    subject: "indian_history",
    ageGroup: "6-9",
    coverImage: "/assets/kids/panchatantra_forest.jpg",
    summary: "Watch Hiranya the mouse, Laghupatanaka the crow, Mantharaka the turtle, and Chitranga the deer team up to outsmart a hunter!",
    hindiSummary: "देखें कैसे चार अलग-अलग दोस्तों ने अपनी अलग-अलग खूबियों को मिलाकर शिकारी के जाल से एक-दूसरे को बचाया।",
    p1: "Can a little grey mouse, a black crow, a slow water turtle, and a swift spotted deer become best friends? In Panchatantra's Book Two ('Mitralabha' — Gaining Friends), their friendship proves how teamwork beats any lone giant! Every afternoon they met under green banyan shade beside a lotus pond.",
    p2: "One evening, Chitranga the deer was trapped inside a hunter's rope net! Right away, the crow flew high as lookout, while the tiny mouse gnawed every tough knot free with sharp teeth. When their slow turtle friend later got caught in a hunter's bag, Chitranga acted decoy beside the path while the crow pretended to peck — tempting the hunter to drop his bag so the mouse freed the turtle and all four vanished safely into woods!",
    p3: "Explorer Takeaway: Everyone has a unique superpower — a fast thinker, a gentle helper, a keen lookout! Together, classmates achieve what no one can alone.",
    funFacts: [
      "Panchatantra Book Two is titled 'Mitralabha', dedicated completely to loyal friendship and teamwork!",
      "Each friend contributed a distinct skill: eyesight (crow), teeth (mouse), speed (deer), and patience (turtle).",
      "Sanskrit scholars exported Panchatantra tales across Persia, Arabia, and medieval Europe!"
    ],
    flashcards: [
      { front: "Which four forest creatures formed the teamwork squad in Mitralabha?", back: "A Crow (lookout), Mouse (rope-chewer), Deer (runner), and Turtle (loyal friend)!" },
      { front: "How did the tiny mouse help rescue the trapped deer?", back: "By gnawing cleanly through the hunter's thick rope net!" },
      { front: "What is the main moral of 'The Four Friends'?", back: "True teamwork combines different strengths so everyone stays safe!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "Which small animal chewed through the hunter's ropes to free the deer?", options: ["Turtle", "Mouse", "Frog", "Owl"], answerIdx: 1, explanation: "Hiranya the little mouse nibbled through the tough hunter's net." },
      { q: "Which friend acted as the high aerial scout keeping watch?", options: ["The Crow", "The Turtle", "The Deer", "The Fish"], answerIdx: 0, explanation: "The crow flew above the trees to spot dangers and guide the team." },
      { q: "What core moral shines through the Four Friends tale?", options: ["Unity and diverse teamwork overcome big dangers", "Stay alone always", "Speed is everything", "Never share shade"], answerIdx: 0, explanation: "Everyone's unique strength counts in loyal teamwork." }
    ]
  },
  {
    id: "kids-hist-blue-jackal",
    slug: "panchatantra-blue-jackal-honesty-story",
    title: "The Blue Jackal's Secret: Why True Character Outlasts Costumes",
    hindiTitle: "नीला सियार: दिखावे का रंग उतरने पर सच कैसे सामने आता है?",
    subject: "indian_history",
    ageGroup: "6-9",
    coverImage: "/assets/kids/panchatantra_forest.jpg",
    summary: "Laugh at greedy Chandarava the jackal who fell into indigo dye and pretended to be King — until one howl gave him away!",
    hindiSummary: "नील के बर्तन में गिरकर जंगल का राजा बनने का नाटक करने वाले सियार की सीख भरी कहानी पढ़ें।",
    p1: "Once a cunning jackal named Chandarava wandered into a village at dusk searching for scraps. Chased by barking dogs, he tumbled splash-first right into a cloth dyer's big tub brimming with bright blue indigo dye! Climbing out soaked from ears to tail, he looked completely royal blue — unrecognizable to every animal in the woods!",
    p2: "Amazed by his cobalt coat, lions and elephants bowed low before 'King Blue'! Enjoying feasts without working, the blue jackal sadly chased away his own humble jackal cousins so nobody would guess his past. One silver full-moon night, distant jackals howled joyfully in the valley — and forgetting his royal disguise, Chandarava threw back his head and howled 'Awoooo!' right along with them! Hearing his true voice, the forest animals laughed him out of court!",
    p3: "Explorer Takeaway: Never pretend to be someone you aren't or forget loyal friends — real respect comes from honesty and kindness, not flashy paint!",
    funFacts: [
      "Natural Indigo dye ('Neel') was famously grown and crafted across India for centuries to tint deep blue textiles!",
      "In nature, animals recognise pack members more by unique voice calls than by colour alone.",
      "Panchatantra calls this story 'The Jackal Who Became King by Dye' — warning against pride and dishonesty."
    ],
    flashcards: [
      { front: "How did Chandarava the jackal turn bright royal blue?", back: "He accidentally fell head-first into a village dyer's vat of indigo dye!" },
      { front: "What finally revealed his true identity to the lions and tigers?", back: "He couldn't resist howling like a jackal under the full moon!" },
      { front: "What wisdom does The Blue Jackal teach students?", back: "Fake disguises fade fast — stay proud of who you truly are and loyal to your friends!" }
    ],
    readingMinutes: 3,
    quiz: [
      { q: "What liquid turned the cunning jackal bright blue?", options: ["Blueberry juice", "A cloth dyer's indigo tub", "Paintbrush ink", "Deep lake water"], answerIdx: 1, explanation: "Fleeing village dogs, he landed inside a tub of indigo blue dye." },
      { q: "How did the forest animals finally discover he wasn't a real King?", options: ["Rain washed him", "He howled loudly with other jackals", "A mirror cracked", "He lost his crown"], answerIdx: 1, explanation: "His natural jackal howl exposed his true identity!" },
      { q: "What moral does this story share?", options: ["Truth and humility always outlast false show-off", "Always dye your fur", "Hide from your family", "Only howl at noon"], answerIdx: 0, explanation: "Fake boasts eventually collapse; honesty is lasting." }
    ]
  },
  {
    id: "kids-hist-talkative-tortoise",
    slug: "panchatantra-talkative-tortoise-self-control",
    title: "The Talkative Tortoise: Why Knowing When to Listen Saves the Day",
    hindiTitle: "बातूनी कछुआ: कब बोलना और कब चुप रहना जरूरी है — पंचतंत्र की सीख",
    subject: "indian_history",
    ageGroup: "6-9",
    coverImage: "/assets/kids/panchatantra_forest.jpg",
    summary: "Join two kind swans carrying their tortoise pal across golden clouds — with one crucial rule: keep your mouth shut!",
    hindiSummary: "दो हंसों के साथ उड़ते कछुए की कहानी जो हमें सही समय पर शांत रहने और आत्म-नियंत्रण की सीख देती है।",
    p1: "During a dry summer when their forest lake began shrinking, two graceful white swans prepared to fly south to lush emerald waters. Their chatty friend Kambugreeva the tortoise begged to come along: 'Take me too, friends — I don't have wings!'",
    p2: "Cleverly, the swans held a strong wooden stick between their beaks and told the tortoise: 'Grip the middle tightly with your teeth! Promise NOT to open your mouth while we fly high!' Up they soared over sparkling valleys and village rooftops! Looking up, village kids cheered in wonder: 'Look! Two birds carrying a flying turtle!' Proud and eager to boast back, the tortoise opened his mouth to reply — and tumbled straight off the stick into soft haystack below!",
    p3: "Explorer Takeaway: Listening carefully and controlling impulsive replies keeps you safe in classrooms, games, and friendships!",
    funFacts: [
      "Self-control ('Sanyama') is celebrated across Panchatantra and Buddhist Jataka stories.",
      "The tortoise's Sanskrit name in the fable is 'Kambugreeva' (Shell-Neck)!",
      "Modern engineers call distracting chatter during critical tasks 'loss of focus' — stay locked on until landing safely!"
    ],
    flashcards: [
      { front: "How did two swans help their wingless tortoise friend fly?", back: "They gripped the ends of a strong stick while he held the middle tightly with his jaws!" },
      { front: "What single rule did the swans warn the tortoise to obey mid-flight?", back: "Keep your mouth shut and never speak until we land!" },
      { front: "Why did the tortoise lose his grip over the village?", back: "He opened his mouth to reply to cheering villagers below!" }
    ],
    readingMinutes: 3,
    quiz: [
      { q: "How did the swans carry the tortoise across the sky?", options: ["In a basket", "Both swans held ends of a wooden stick the tortoise bit onto", "On a carpet", "Inside a cloud"], answerIdx: 1, explanation: "The swans gripped each end of a stick while the tortoise held the center." },
      { q: "Why did the tortoise fall mid-flight?", options: ["The stick snapped", "He opened his mouth to talk back to villagers", "A storm hit", "He fell asleep"], answerIdx: 1, explanation: "He broke his silence rule and lost his grip." },
      { q: "What important habit does this tale teach?", options: ["Focus and self-control in big moments", "Always shout loudly", "Never travel with swans", "Never eat dinner"], answerIdx: 0, explanation: "Staying quiet and focused keeps promises safe." }
    ]
  },
  {
    id: "kids-hist-loyal-mongoose",
    slug: "panchatantra-brahmin-wife-loyal-mongoose-patience",
    title: "Think Before You Act: The Story of the Loyal Mongoose",
    hindiTitle: "सोच-समझकर काम करो: वफादार नेवले और जल्दबाजी से बचने की सीख",
    subject: "indian_history",
    ageGroup: "10-14",
    coverImage: "/assets/kids/panchatantra_forest.jpg",
    summary: "Learn why Panchatantra warns every young reader never to jump to angry conclusions before checking the whole truth.",
    hindiSummary: "पंचतंत्र की मार्मिक कथा जो हमें सिखाती है कि बिना पूरी बात जाने गुस्से में कोई बड़ा कदम कभी नहीं उठाना चाहिए।",
    p1: "In a quiet riverside cottage lived a warm-hearted family who raised a playful pet mongoose alongside their tiny sleeping baby. The mongoose grew gentle and fiercely protective over the cradle.",
    p2: "One sunny noon, the mother stepped down to fetch drinking water while the mongoose stood guard. Suddenly a venomous black cobra slithered silently toward the baby's cradle! Braving danger, the loyal mongoose fought off the snake and saved the baby, then ran proudly to the doorway to greet his owner! Seeing red stains on the mongoose's paws before stepping inside to look, the mother panicked in hasty anger and struck with her heavy pot — only to walk inside moments later, see her baby laughing safely beside the defeated snake, and weep realizing her awful rush!",
    p3: "Explorer Takeaway: Whenever you see something upsetting at school or home, take three deep breaths and ask for all facts before blaming anyone!",
    funFacts: [
      "In Panchatantra Book Five ('Aparikshitakaraka' — Hasty Action), every story warns against acting without checking facts!",
      "In real ecosystems, Indian grey mongooses naturally defend rural farms from cobras thanks to lightning-fast reflexes.",
      "Pause-Think-Verify is the golden rule of both journalism and wise friendship!"
    ],
    flashcards: [
      { front: "Why did the loyal mongoose greet the mother at the cottage door?", back: "He had bravely protected her sleeping baby from a dangerous cobra!" },
      { front: "What tragic mistake did the mother make before checking the cradle?", back: "She jumped to a panicked conclusion without verifying what really happened inside!" },
      { front: "What golden rule does Panchatantra Book 5 ('Aparikshitakaraka') teach?", back: "Never judge or punish hastily — check all facts peacefully first!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "What did the pet mongoose actually protect the sleeping baby from?", options: ["Rain", "A venomous cobra snake", "A wild cat", "Darkness"], answerIdx: 1, explanation: "The loyal mongoose defended the cradle from a dangerous snake." },
      { q: "What mistake caused tragedy in the doorway?", options: ["Forgetting to lock doors", "Jumping to an angry conclusion without checking facts", "Too much rain", "Giving wrong medicine"], answerIdx: 1, explanation: "Acting in panic before seeing the truth caused irreversible regret." },
      { q: "How should young citizens handle surprising or upsetting rumours?", options: ["Pause, ask questions, and verify facts first", "Shout immediately", "Spread guesses", "Break things"], answerIdx: 0, explanation: "Always check the full truth before reacting." }
    ]
  },
  {
    id: "kids-hist-ashoka-peace",
    slug: "emperor-ashoka-kalinga-peace-dhamma-pillars",
    title: "Emperor Ashoka: From Fierce Conqueror to Champion of Peace & Animal Kindness",
    hindiTitle: "सम्राट अशोक: कलिंग युद्ध के बाद शांति और अहिंसा के महान दूत बनने की कहानी",
    subject: "indian_history",
    ageGroup: "10-14",
    coverImage: "/assets/kids/heritage_konark.jpg",
    summary: "See how witnessing sorrow after the Kalinga war changed Mauryan Emperor Ashoka into a builder of hospitals, shade trees, and India's Lion Emblem.",
    hindiSummary: "जानें कैसे कलिंग युद्ध के बाद सम्राट अशोक ने युद्ध त्यागकर अस्पताल, छायादार पेड़ और विश्व शांति का संदेश फैलाया।",
    p1: "Over 2,250 years ago, Emperor Ashoka ruled the giant Mauryan Empire stretching from Afghanistan across nearly all of India. After winning a bloody battle at Kalinga (present-day Odisha), Ashoka walked across the quiet battlefield — and felt deep sorrow seeing how much pain war brought families.",
    p2: "Right there, Ashoka made a bold, courageous promise: no more wars of conquest! Instead of boasting about swords on stone pillars, he carved messages of 'Dhamma' (kindness, truth, respect for all religions) in local everyday languages like Prakrit so ordinary farmers could read them! He dug shaded roadside wells, planted fruit trees for travellers, and opened the world's earliest animal hospitals — long before modern wildlife laws!",
    p3: "Explorer Takeaway: India's National Emblem (four proud lions at Sarnath) and the 24-spoke Ashoka Chakra on our Tricolour celebrate his message of peace and justice!",
    funFacts: [
      "Ashoka's stone Pillar Capital from Sarnath became India's official National Emblem in 1950!",
      "He carved rock and pillar edicts in Brahmi, Kharoshthi, Greek, and Aramaic scripts so diverse regions could understand!",
      "His daughter Sanghamitra and son Mahinda carried olive-like peace saplings (Bodhi tree) to Sri Lanka!"
    ],
    flashcards: [
      { front: "Which battle in Odisha transformed Emperor Ashoka from warrior to peace leader?", back: "The Battle of Kalinga (around 261 BCE)!" },
      { front: "Where does India's four-lion National Emblem originally come from?", back: "Emperor Ashoka's polished sandstone Lion Capital at Sarnath near Varanasi!" },
      { front: "What unique public welfare services did Ashoka carve on his rock edicts?", back: "Free hospitals for BOTH humans and animals, roadside shade trees, and fresh wells!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "Which war caused Emperor Ashoka to renounce violence and adopt Dhamma?", options: ["Panipat", "Kalinga War", "Plassey", "Kargil"], answerIdx: 1, explanation: "Witnessing devastation after the Kalinga war changed Ashoka's heart." },
      { q: "Which modern Indian symbol comes from Ashoka's pillar at Sarnath?", options: ["Four-Lion National Emblem & Chakra", "Taj Mahal", "Gateway of India", "Red Fort"], answerIdx: 0, explanation: "The Sarnath Lion Capital is India's National Emblem and carries the 24-spoke Ashoka Chakra." },
      { q: "In which language did Ashoka mainly carve his messages so common villagers could read them?", options: ["Latin", "Prakrit (in Brahmi script)", "French", "Russian"], answerIdx: 1, explanation: "He chose everyday spoken Prakrit rather than elitist court language alone." }
    ]
  },
  {
    id: "kids-hist-rani-lakshmibai",
    slug: "rani-lakshmibai-jhansi-courage-1857",
    title: "Rani Lakshmibai of Jhansi: Fearless Courage on Horseback",
    hindiTitle: "झाँसी की रानी लक्ष्मीबाई: मणिकर्णिका से स्वतंत्रता संग्राम की अमर वीरांगना",
    subject: "indian_history",
    ageGroup: "10-14",
    coverImage: "/assets/kids/heritage_konark.jpg",
    summary: "Ride alongside young Manu (Manikarnika) learning horseback riding, archery, and leadership as Queen of Jhansi.",
    hindiSummary: "बचपन की नन्ही मनु से लेकर 'मैं अपनी झाँसी नहीं दूंगी' कहने वाली रानी लक्ष्मीबाई के अदम्य साहस की गाथा पढ़ें।",
    p1: "Born as Manikarnika Tambe in Varanasi and affectionately nicknamed 'Manu', she didn't spend childhood only playing with dolls — alongside boys, young Manu mastered horse riding, swordplay, and keen reading! Married to Maharaja Gangadhar Rao, she became the brave young Queen Lakshmibai of Jhansi.",
    p2: "When British officers tried to unfairly annex her kingdom using the 'Doctrine of Lapse' in 1854, Queen Lakshmibai declared boldly: 'Main apni Jhansi nahi doongi!' ('I will not give up my Jhansi!'). During the great uprising of 1857, she personally trained women soldiers like Jhalkari Bai, strengthened fortress walls, and rode her trusty horse Badal leaping fearlessly off Jhansi Fort walls to keep India's freedom flame alive!",
    p3: "Explorer Takeaway: Real courage means standing up calmly for fairness and protecting those who count on you!",
    funFacts: [
      "Poetess Subhadra Kumari Chauhan's iconic Hindi poem 'Khub Ladi Mardani Woh To Jhansi Wali Rani Thi' keeps her spirit singing in every school!",
      "Queen Lakshmibai raised a loyal women's regiment featuring heroines like Jhalkari Bai.",
      "Every 18 June is remembered across Jhansi and Gwalior in honour of her supreme sacrifice."
    ],
    flashcards: [
      { front: "What was Rani Lakshmibai's childhood nickname?", back: "Manu (her full birth name was Manikarnika Tambe)!" },
      { front: "What famous vow did she declare when Jhansi's throne was threatened?", back: "'Main apni Jhansi nahi doongi!' (I shall never surrender my Jhansi!)" },
      { front: "Who wrote the famous Hindi poem celebrating Rani Lakshmibai?", back: "Subhadra Kumari Chauhan ('Jhansi Ki Rani')!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "What was Rani Lakshmibai's birth name before becoming Queen of Jhansi?", options: ["Ahilyabai", "Manikarnika Tambe (Manu)", "Razia", "Durgavati"], answerIdx: 1, explanation: "Born Manikarnika Tambe, she was affectionately called Manu." },
      { q: "Which famous Hindi poetess wrote 'Khub Ladi Mardani' for Rani Lakshmibai?", options: ["Mahadevi Verma", "Subhadra Kumari Chauhan", "Sarojini Naidu", "Meera Bai"], answerIdx: 1, explanation: "Subhadra Kumari Chauhan wrote the immortal ballad on Jhansi Ki Rani." },
      { q: "Which brave woman warrior disguised herself as the Queen to guard Jhansi's exit?", options: ["Jhalkari Bai", "Noor Jahan", "Kalpana", "Padmini"], answerIdx: 0, explanation: "Dalit heroine Jhalkari Bai bravely fought in the Queen's armour to buy time." }
    ]
  },
  {
    id: "kids-hist-velu-nachiyar",
    slug: "rani-velu-nachiyar-first-queen-freedom-india",
    title: "Rani Velu Nachiyar: The Multilingual Warrior Queen Who Reclaimed Sivagangai",
    hindiTitle: "रानी वेलु नाचियार: भारत की पहली वीरांगना जिन्होंने अंग्रेज़ों को हराकर अपना राज्य वापस जीता",
    subject: "indian_history",
    ageGroup: "10-14",
    coverImage: "/assets/kids/heritage_konark.jpg",
    summary: "Meet Tamil Nadu's brilliant 18th-century queen who spoke 4 languages, mastered Silambam martial arts, and built a winning alliance in 1780!",
    hindiSummary: "तमिलनाडु की महान रानी वेलु नाचियार की कहानी जिन्होंने कई भाषाएं सीखीं और 1780 में अंग्रेजों से शिवगंगा किला वापस जीता।",
    p1: "Nearly 80 years BEFORE 1857, a brilliant southern queen stood up first to foreign colonial rule in India! Born princess of Ramanathapuram in Tamil Nadu, Rani Velu Nachiyar wasn't just trained in Silambam stick fighting, horse riding, and archery — she spoke fluent Tamil, English, French, and Urdu!",
    p2: "When British troops unfairly seized Sivagangai palace in 1772, Velu Nachiyar spent eight patient years uniting allies cleanly instead of rushing unprepared. Forming an all-women military brigade called Udaiyaal led by fearless Kuyili, she marched back in 1780, reclaimed Sivagangai fort, and ruled justly for a decade as Veeramangai ('Brave Heroine')!",
    p3: "Explorer Takeaway: Strategic planning, learning multiple languages, and loyal teamwork helped India's earliest freedom queen win against giant odds!",
    funFacts: [
      "Historians celebrate Rani Velu Nachiyar as 'Veeramangai' — the very first queen in India to defeat British forces and regain her kingdom in 1780!",
      "Her brave women's regiment was named 'Udaiyaal' in honour of a loyal scout girl.",
      "India issued a commemorative postage stamp celebrating Rani Velu Nachiyar in 2008!"
    ],
    flashcards: [
      { front: "In which southern state is Rani Velu Nachiyar celebrated as 'Veeramangai'?", back: "Tamil Nadu — as Queen of Sivagangai!" },
      { front: "Which languages did Rani Velu Nachiyar study fluently?", back: "Tamil, English, French, and Urdu alongside Silambam martial skills!" },
      { front: "What historic victory did she achieve in 1780?", back: "She successfully defeated East India Company troops to win back Sivagangai!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "Which kingdom in Tamil Nadu did Rani Velu Nachiyar reclaim in 1780?", options: ["Sivagangai", "Mysore", "Gwalior", "Jaipur"], answerIdx: 0, explanation: "She liberated and ruled Sivagangai almost 80 years prior to 1857." },
      { q: "What traditional Tamil martial art did Rani Velu Nachiyar master?", options: ["Silambam", "Judo", "Karate", "Sumo"], answerIdx: 0, explanation: "She trained in Silambam (staff fighting), horse riding, and archery." },
      { q: "What loving title do people call Rani Velu Nachiyar?", options: ["Veeramangai (Brave Heroine)", "Nightingale", "Frontier Queen", "Grand Duchess"], answerIdx: 0, explanation: "She is honoured in Tamil history as Veeramangai." }
    ]
  },
  {
    id: "kids-hist-birsa-munda",
    slug: "bhagwan-birsa-munda-tribal-forest-hero",
    title: "Birsa Munda: The Young Flute-Player Who Protected Jharkhand's Forests",
    hindiTitle: "बिरसा मुंडा: जंगलों और आदिवासियों के अधिकारों की रक्षा करने वाले युवा नायक",
    subject: "indian_history",
    ageGroup: "10-14",
    coverImage: "/assets/kids/wildlife_nature.jpg",
    summary: "Remembering Janjatiya Gaurav Divas: how 25-year-old Birsa Munda united villagers to save ancestral forests and human dignity.",
    hindiSummary: "जानें केवल 25 वर्ष के युवा बिरसा मुंडा ने झारखंड के जंगलों और आदिवासी समाज के सम्मान के लिए 'उलगुलान' आंदोलन कैसे चलाया।",
    p1: "In the green sal forests of Jharkhand's Ulihatu village, young Birsa Munda loved tending grazing sheep while playing sweet bamboo flute melodies. Yet as he grew up, he watched unfair outsiders grab villagers' ancestral rice fields and cut ancient sacred woods without mercy.",
    p2: "Only in his early twenties, Birsa inspired villagers to stand proud, quit harmful habits, grow clean crops, and raise the peaceful yet unstoppable 'Ulgulan' (Great Tumult) demanding 'Abua Raj' — local self-rule and forest justice! Even though he passed away at just 25 in Ranchi Jail in 1900, his courage won India's Chotanagpur Tenancy Act protecting tribal farmland!",
    p3: "Explorer Takeaway: Every year on his birthday (15 November), India celebrates Janjatiya Gaurav Divas — honouring indigenous guardians of our forests and biodiversity!",
    funFacts: [
      "15 November (Birsa Munda's birth anniversary) is celebrated nationwide as Janjatiya Gaurav Divas!",
      "His movement 'Ulgulan' inspired the historic Chotanagpur Tenancy Act of 1908 protecting tribal land.",
      "People lovingly remember him as 'Dharti Aaba' — Father of the Earth!"
    ],
    flashcards: [
      { front: "What affectionate title did villagers give Birsa Munda?", back: "'Dharti Aaba' (Father of the Earth) for defending forests and land!" },
      { front: "What national day is observed on Birsa Munda's birthday (15 November)?", back: "Janjatiya Gaurav Divas (Tribal Pride Day)!" },
      { front: "What did 'Ulgulan' mean in Birsa Munda's movement?", back: "'The Great Awakening / Tumult' for fairness and forest dignity!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "Which Indian state includes Ulihatu, the birthplace of Birsa Munda?", options: ["Jharkhand", "Goa", "Punjab", "Kerala"], answerIdx: 0, explanation: "Birsa Munda was born in Ulihatu in Khunti district of Jharkhand." },
      { q: "What special day does India celebrate every 15 November on his birth anniversary?", options: ["National Sports Day", "Janjatiya Gaurav Divas", "Teachers' Day", "Environment Day"], answerIdx: 1, explanation: "15 November honours tribal heritage as Janjatiya Gaurav Divas." },
      { q: "By what loving name do people remember Birsa Munda?", options: ["Dharti Aaba", "Sher-e-Hind", "Iron Man", "Guruji"], answerIdx: 0, explanation: "Villagers revered him as Dharti Aaba — Father of the Earth." }
    ]
  },
  {
    id: "kids-hist-bhagat-singh",
    slug: "shaheed-bhagat-singh-books-courage-youth",
    title: "Shaheed Bhagat Singh: The Scholar Revolutionary Who Loved Books as Much as Courage",
    hindiTitle: "शहीद भगत सिंह: किताबों से गहरा प्रेम और देश के लिए निडर बलिदान",
    subject: "indian_history",
    ageGroup: "10-14",
    coverImage: "/assets/kids/heritage_konark.jpg",
    summary: "Did you know young Bhagat Singh carried a library of books wherever he travelled? Discover his love for knowledge and equality.",
    hindiSummary: "क्या आप जानते हैं भगत सिंह हमेशा अपने झोले में किताबें रखते थे? उनकी निडरता और ज्ञान-प्रेम की कहानी जानें।",
    p1: "Walking with his father along green Punjab fields as a little four-year-old, Bhagat Singh planted tiny twigs in the mud! 'What are you sowing, son?' smiled his father. Little Bhagat answered firmly: 'I am planting guns to chase unfair rulers away!' Growing up in Banga and Lahore, he became known not only for fearless bravery, but also as one of India's sharpest young readers.",
    p2: "Bhagat Singh believed true freedom meant equality, education for farmers, and scientific thinking instead of blind superstition. He read history, science, and poetry constantly — even writing letters requesting fresh books right up to his final morning in March 1931 at age 23 alongside brave comrades Rajguru and Sukhdev!",
    p3: "Explorer Takeaway: Real heroes pair brave hearts with sharp, well-read minds — keep reading widely so you can build a fairer India!",
    funFacts: [
      "Along with Sukhdev and Rajguru, Bhagat Singh wrote essays stressing reading and critical thinking for Indian youth.",
      "Every 23 March is observed respectfully as Shaheed Diwas (Martyrs' Day).",
      "Chandigarh International Airport is named Shaheed Bhagat Singh International Airport in his honour!"
    ],
    flashcards: [
      { front: "What favourite habit kept Bhagat Singh's mind razor-sharp even in prison?", back: "Voracious reading — he borrowed and studied hundreds of history, science, and philosophy books!" },
      { front: "Which two brave comrades stood beside Bhagat Singh on 23 March 1931?", back: "Shivaram Rajguru and Sukhdev Thapar!" },
      { front: "What airport in North India proudly bears Bhagat Singh's name?", back: "Shaheed Bhagat Singh International Airport in Chandigarh / Mohali!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "Which hobby did Bhagat Singh treasure deeply alongside his courage?", options: ["Reading books and writing essays", "Collecting diamonds", "Racing yachts", "Selling spices"], answerIdx: 0, explanation: "Bhagat Singh was an avid scholar who studied hundreds of books." },
      { q: "Which two freedom fighters shared his sacrifice on 23 March 1931?", options: ["Sukhdev & Rajguru", "Tilak & Gokhale", "Tagore & Bose", "Nehru & Patel"], answerIdx: 0, explanation: "Bhagat Singh, Rajguru, and Sukhdev were martyred together on 23 March 1931." },
      { q: "What date is honoured annually in memory of them as Shaheed Diwas?", options: ["23 March", "1 May", "20 June", "10 December"], answerIdx: 0, explanation: "23 March marks their martyrdom anniversary." }
    ]
  },
  {
    id: "kids-hist-netaji",
    slug: "netaji-subhas-chandra-bose-jai-hind-azad-hind",
    title: "Netaji Subhas Chandra Bose: 'Jai Hind' & India's First Free Government",
    hindiTitle: "नेताजी सुभाष चंद्र बोस: 'जय हिंद' का नारा और आज़ाद हिंद फौज का शौर्य",
    subject: "indian_history",
    ageGroup: "10-14",
    coverImage: "/assets/kids/civics_citizens.jpg",
    summary: "Celebrate Parakram Diwas (23 January) learning how Netaji turned down a comfortable colonial job to lead Azad Hind Fauj and coin 'Jai Hind'.",
    hindiSummary: "पराक्रम दिवस (23 जनवरी): जानें नेताजी ने आरामदायक नौकरी छोड़ आज़ाद हिंद फौज का गठन और 'जय हिंद' का मंत्र कैसे दिया।",
    p1: "Born on 23 January 1897 in Cuttack, Odisha, brilliant student Subhas Chandra Bose stunned England by ranking 4th in the super-tough Indian Civil Service exam — and then shocked everyone by resigning right away! Why? Because his heart refused to work under foreign rule when his motherland longed for freedom.",
    p2: "Travelling bravely across continents during World War II, Netaji reorganized the Indian National Army (Azad Hind Fauj) including the pioneering all-women Rani of Jhansi Regiment! In 1943, he proclaimed India's Provisional Government of Free India in Singapore and hoisted the tricolour in Andaman & Nicobar — gifting all Indians our proud unifying greeting: 'Jai Hind!'",
    p3: "Explorer Takeaway: Every 23 January, India celebrates Parakram Diwas — reminding students that bold resolve unites diverse citizens as one family!",
    funFacts: [
      "Netaji popularized 'Jai Hind!' (Victory to India!) — still our official national salute!",
      "A grand black granite statue of Netaji now stands proudly beneath India Gate's canopy in New Delhi.",
      "23 January is celebrated every year as Parakram Diwas (Day of Valour)!"
    ],
    flashcards: [
      { front: "Why did Subhas Chandra Bose resign after ranking 4th in the prestigious ICS exam?", back: "He refused to serve colonial rulers and dedicated his life to winning India's independence!" },
      { front: "What proud greeting did Netaji & Azad Hind Fauj popularize for all Indians?", back: "'Jai Hind!' (Victory to India)!" },
      { front: "What is the name of Netaji's birth anniversary celebration on 23 January?", back: "Parakram Diwas (Day of Valour)!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "In which Odisha city was Netaji Subhas Chandra Bose born?", options: ["Cuttack", "Bhubaneswar", "Rourkela", "Puri"], answerIdx: 0, explanation: "He was born in Cuttack, Odisha on 23 January 1897." },
      { q: "What all-women regiment served inside Netaji's Azad Hind Fauj?", options: ["Rani of Jhansi Regiment", "Snow Tiger Squad", "Solar Wing", "Ganga Scouts"], answerIdx: 0, explanation: "Captain Lakshmi Sahgal led the Rani of Jhansi Regiment." },
      { q: "What national day does India observe on 23 January?", options: ["Parakram Diwas", "Science Day", "Army Day", "Navy Day"], answerIdx: 0, explanation: "India celebrates 23 January as Parakram Diwas." }
    ]
  },
  {
    id: "kids-hist-sardar-patel",
    slug: "sardar-vallabhbhai-patel-iron-man-unity",
    title: "Sardar Vallabhbhai Patel: How the 'Iron Man of India' United 562 Kingdoms Into One Map",
    hindiTitle: "सरदार वल्लभभाई पटेल: भारत के लौह पुरुष ने 562 रियासतों को एक सूत्र में कैसे पिरोया?",
    subject: "indian_history",
    ageGroup: "10-14",
    coverImage: "/assets/kids/heritage_konark.jpg",
    summary: "Explore Ekta Diwas (31 October) and see how Sardar Patel peacefully stitched hundreds of princely states into one united Republic!",
    hindiSummary: "जानें भारत के प्रथम उप-प्रधानमंत्री सरदार पटेल ने अपनी दूरदर्शिता से सैकड़ों रियासतों को जोड़कर अखंड भारत कैसे बनाया।",
    p1: "Imagine if driving from Delhi to Jaipur, Hyderabad, or Rajkot meant crossing dozens of separate mini-countries with separate passports and currencies! That was the puzzle facing India in August 1947, when 562 separate princely states dotted our map alongside British provinces.",
    p2: "Enter India's first Deputy Prime Minister & Home Minister, Sardar Vallabhbhai Patel! Earlier famous for standing firmly beside Gujarat's Bardoli farmers in 1928 (where village women honoured him with the title 'Sardar' — Leader), Patel spoke gently yet firmly to Maharajas and Nawabs across India. Within just months, using warm diplomacy and patience, he peacefully united virtually every single state into today's seamless Indian map!",
    p3: "Explorer Takeaway: India honours 31 October as Rashtriya Ekta Diwas (National Unity Day), marked by the towering 182-metre Statue of Unity in Gujarat!",
    funFacts: [
      "At 182 metres tall beside the Narmada River in Kevadia, the Statue of Unity is the world's tallest statue!",
      "Village women during the 1928 Bardoli Satyagraha gave Vallabhbhai Patel the loving title 'Sardar'!",
      "31 October is celebrated across Indian schools as Rashtriya Ekta Diwas (National Unity Day)."
    ],
    flashcards: [
      { front: "Why is Sardar Vallabhbhai Patel celebrated as the Architect of United India?", back: "He peacefully integrated over 560 princely states into one unified Republic of India!" },
      { front: "Where did Vallabhbhai Patel earn the honorary title 'Sardar' in 1928?", back: "From grateful farming families during the Bardoli Satyagraha in Gujarat!" },
      { front: "How tall is the Statue of Unity in Gujarat?", back: "182 metres — the tallest statue on Earth!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "How many princely states did Sardar Patel help integrate to form united modern India?", options: ["Only 12", "Over 560 states", "25 states", "3 states"], answerIdx: 1, explanation: "Around 562 princely states were unified into the Indian Union." },
      { q: "Which 1928 farmer movement earned Patel the title 'Sardar'?", options: ["Bardoli Satyagraha", "Salt March", "Quit India", "Champaran"], answerIdx: 0, explanation: "Farmers and women of Bardoli gave him the title 'Sardar'." },
      { q: "What national occasion is marked every 31 October in his memory?", options: ["Rashtriya Ekta Diwas (National Unity Day)", "Space Day", "Constitution Day", "Yoga Day"], answerIdx: 0, explanation: "31 October is celebrated as Rashtriya Ekta Diwas." }
    ]
  },
  {
    id: "kids-hist-shivaji-maharaj",
    slug: "chhatrapati-shivaji-maharaj-swarajya-sea-forts",
    title: "Chhatrapati Shivaji Maharaj: Master of Mountain Forts & Father of the Indian Navy",
    hindiTitle: "छत्रपति शिवाजी महाराज: पहाड़ी किलों के रणनीतिकार और भारतीय नौसेना के जनक",
    subject: "indian_history",
    ageGroup: "10-14",
    coverImage: "/assets/kids/heritage_konark.jpg",
    summary: "Climb Raigad's sky-high clouds and sail out to Sindhudurg sea fort to discover why Shivaji Maharaj built coastal defence fleets!",
    hindiSummary: "जानें छत्रपति शिवाजी महाराज ने पहाड़ी किलों, सुशासन और शक्तिशाली नौसेना (सिंधुदुर्ग) से स्वराज्य कैसे बनाया।",
    p1: "High atop misty Sahyadri mountain cliffs in Maharashtra stand towering stone fortresses like Raigad, Pratapgad, and Sinhagad — built to watch mountain passes for miles around! Nearly 350 years ago, young Chhatrapati Shivaji Maharaj and his loyal Mavala companions forged 'Swarajya' (self-rule) built on fairness, farmer protection, and lightning-fast guerrilla strategy.",
    p2: "Even smarter: Shivaji Maharaj realized early that whoever guards the deep Arabian Sea protects the entire homeland! So in the 1650s he constructed coastal fortresses right inside ocean waves — like mighty Sindhudurg built on rocky Kurte Island using molten lead in mortar — earning him timeless honour as the Father of the Modern Indian Navy!",
    p3: "Explorer Takeaway: Today the Indian Navy's proud new white ensign displays an octagonal seal directly inspired by Shivaji Maharaj's Rajmudra royal seal!",
    funFacts: [
      "In 2022, the Indian Navy adopted a new octagonal naval ensign inspired by Chhatrapati Shivaji Maharaj's royal seal!",
      "Sindhudurg Sea Fort's zigzag walls and hidden underwater entrance baffled enemy ships for centuries!",
      "Shivaji Maharaj ordered strict rules protecting all innocent villagers, crops, and places of worship during campaigns."
    ],
    flashcards: [
      { front: "Why is Chhatrapati Shivaji Maharaj honoured as the Father of the Indian Navy?", back: "He built strong naval dockyards and unconquerable sea forts like Sindhudurg & Vijaydurg in the 1600s!" },
      { front: "Which hill fort served as the grand capital of Shivaji Maharaj's Swarajya in 1674?", back: "Raigad Fort in the Sahyadri hills!" },
      { front: "How did the Indian Navy honour Shivaji Maharaj in 2022?", back: "By modelling the Navy's octagonal ensign emblem after his Rajmudra seal!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "Which famous sea fort in coastal Maharashtra was built by Shivaji Maharaj on an ocean island?", options: ["Sindhudurg", "Amer Fort", "Golconda", "Mehrangarh"], answerIdx: 0, explanation: "Sindhudurg off Malvan coast is a masterpiece of Maratha naval architecture." },
      { q: "Where was Shivaji Maharaj crowned Chhatrapati in 1674?", options: ["Raigad Fort", "Agra Fort", "Red Fort", "Chittorgarh"], answerIdx: 0, explanation: "Raigad Fort served as the Maratha Swarajya capital." },
      { q: "Which Indian armed force's octagonal emblem honours Shivaji Maharaj's royal seal?", options: ["Indian Navy", "Border Roads", "Traffic Police", "Coast Lighthouse"], answerIdx: 0, explanation: "The Indian Navy ensign features the octagonal Rajmudra motif." }
    ]
  },
  {
    id: "kids-hist-nalanda",
    slug: "nalanda-ancient-university-worlds-first-campus",
    title: "Nalanda: India's 1,500-Year-Old Residential University & Sky-High Libraries",
    hindiTitle: "नालंदा विश्वविद्यालय: प्राचीन भारत का गौरवशाली ज्ञान मंदिर और विशाल पुस्तकालय",
    subject: "indian_history",
    ageGroup: "10-14",
    coverImage: "/assets/kids/heritage_konark.jpg",
    summary: "Walk through ancient Nalanda Mahavihara in Bihar where 10,000 students from across Asia studied astronomy, medicine, and logic.",
    hindiSummary: "जानें 1,500 साल पहले बिहार के नालंदा विश्वविद्यालय में दुनिया भर के 10,000 छात्र निःशुल्क शिक्षा कैसे ग्रहण करते थे।",
    p1: "Imagine a bustling university campus built over 1,500 years ago — complete with red-brick dormitories, lotus ponds, debate courtyards, astronomical observatories, and nine-storey manuscript libraries! Welcome to ancient Nalanda Mahavihara in Bihar, founded around the 5th century CE and shining brightly for over 700 years!",
    p2: "More than 10,000 students and 1,500 teachers lived together at Nalanda, arriving overland and by sea from China, Korea, Japan, Tibet, Indonesia, and Central Asia! Admission was strictly by thoughtful oral debate at the front gate — yet once admitted, food, rooms, books, and medicine were 100% free! Scholars like Xuanzang wrote awestruck journals praising its towering three-building library complex called Dharmaganja ('Treasury of Truth').",
    p3: "Explorer Takeaway: Today Nalanda is both a UNESCO World Heritage site and a revived modern international university — proving knowledge thrives when shared openly across borders!",
    funFacts: [
      "Nalanda's grand library complex Dharmaganja held three famous multi-storey buildings: Ratnasagara, Ratnodadhi, and Ratnaranjaka!",
      "At Nalanda, tuition, hostels, food, and healthcare were completely free for every admitted student!",
      "Mathematician-astronomer Aryabhata is closely linked with ancient Bihar's famed scholarly tradition around Nalanda & Kusumapura."
    ],
    flashcards: [
      { front: "In which eastern Indian state do the ruins of ancient Nalanda University stand?", back: "Bihar (near Rajgir, about 90 km southeast of Patna)!" },
      { front: "What did Nalanda call its celebrated three-building library complex?", back: "Dharmaganja — including Ratnasagara ('Ocean of Jewels'), Ratnodadhi, and Ratnaranjaka!" },
      { front: "How did ancient Nalanda select new students at the entrance gate?", back: "Through scholarly oral interviews/debates led by the Gatekeeper Scholar ('Dwarapala')!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "In which Indian state is historic Nalanda University located?", options: ["Bihar", "Punjab", "Gujarat", "Kerala"], answerIdx: 0, explanation: "Nalanda is located in Bihar and is a UNESCO World Heritage Site." },
      { q: "What was the collective name of Nalanda's towering ancient libraries?", options: ["Dharmaganja", "Takshashila", "Indraprastha", "Konark"], answerIdx: 0, explanation: "Dharmaganja housed hundreds of thousands of palm-leaf manuscripts." },
      { q: "How much tuition fee did admitted scholars pay at ancient Nalanda?", options: ["Zero — education, meals & rooms were free", "100 gold coins", "Half their farm", "One horse"], answerIdx: 0, explanation: "Royal village grants funded free education, food, and lodging for scholars." }
    ]
  },
  {
    id: "kids-hist-tagore",
    slug: "rabindranath-tagore-shantiniketan-open-air-school",
    title: "Gurudev Rabindranath Tagore: The School Under Mango Trees Where Learning Sang",
    hindiTitle: "गुरुदेव रवींद्रनाथ टैगोर: आम के पेड़ों के नीचे चलने वाला अनोखा 'शांतिनिकेतन' स्कूल",
    subject: "indian_history",
    ageGroup: "6-9",
    coverImage: "/assets/kids/panchatantra_forest.jpg",
    summary: "Visit Shantiniketan where classes sat under leafy neem and mango trees, discover how Tagore won Asia's first Nobel Prize, and wrote two national anthems!",
    hindiSummary: "जानें गुरुदेव रवींद्रनाथ टैगोर ने बंद कमरों के बजाय प्रकृति की गोद में शांतिनिकेतन कैसे बनाया और गीतांजलि पर नोबेल जीता।",
    p1: "Young Rabindranath Tagore hated cramped, joyless classrooms with strict canes and dusty walls! He dreamed of a cheerful school where birds sang overhead, cool breezes whispered through mango leaves, and kids learned painting, pottery, science, and poetry joyfully outdoors. In 1901, he founded that dream school in West Bengal — Shantiniketan ('Abode of Peace')!",
    p2: "In 1913, Tagore's poetic book 'Gitanjali' won him the Nobel Prize in Literature — making him the very first non-European and first Asian ever to win a Nobel Prize! Even more extraordinary: Tagore's inspiring songs became the official National Anthems of TWO countries — India's 'Jana Gana Mana' and Bangladesh's 'Amar Shonar Bangla'!",
    p3: "Explorer Takeaway: Learning happens everywhere — under open skies, beside gardens, and inside stories — not only during exam week!",
    funFacts: [
      "Shantiniketan's Visva-Bharati campus in West Bengal became a UNESCO World Heritage Site in 2023!",
      "Rabindranath Tagore composed over 2,200 songs (Rabindra Sangeet) and painted thousands of artworks!",
      "Mahatma Gandhi affectionately honoured Tagore with the title 'Gurudev' (Revered Teacher)!"
    ],
    flashcards: [
      { front: "What special name did Rabindranath Tagore give his open-air school in Bengal?", back: "Shantiniketan ('Abode of Peace') — now part of Visva-Bharati University!" },
      { front: "Which poem collection won Tagore Asia's first Nobel Prize in 1913?", back: "'Gitanjali' (Song Offerings)!" },
      { front: "Which two nations chose Rabindranath Tagore's compositions as their National Anthems?", back: "India ('Jana Gana Mana') and Bangladesh ('Amar Shonar Bangla')!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "In which year did Rabindranath Tagore become Asia's first Nobel Laureate?", options: ["1913", "1947", "1901", "1930"], answerIdx: 0, explanation: "Tagore received the 1913 Nobel Prize in Literature for Gitanjali." },
      { q: "Where did students attend classes in Tagore's Shantiniketan?", options: ["Under leafy trees outdoors", "Inside dark basements", "On tall ships", "Only online"], answerIdx: 0, explanation: "Tagore championed open-air learning under the shade of trees in nature." },
      { q: "Which Indian national song was composed by Rabindranath Tagore?", options: ["Jana Gana Mana", "Saare Jahan Se Accha", "Aye Mere Watan", "Chak De"], answerIdx: 0, explanation: "Tagore composed India's National Anthem, Jana Gana Mana." }
    ]
  },
  {
    id: "kids-hist-vivekananda",
    slug: "swami-vivekananda-fearlessness-chicago-youth",
    title: "Swami Vivekananda: 'Arise, Awake!' & Winning Hearts With Kindness",
    hindiTitle: "स्वामी विवेकानंद: निडर युवा नरेंद्र से शिकागो तक भारतीय संस्कृति के चमकते दूत",
    subject: "indian_history",
    ageGroup: "10-14",
    coverImage: "/assets/kids/civics_citizens.jpg",
    summary: "Learn how fearless young Narendranath Datta swam to Kanyakumari's sea rock and cheered the world with 'Sisters and Brothers of America' on National Youth Day.",
    hindiSummary: "राष्ट्रीय युवा दिवस (12 जनवरी): जानें निडर बालक नरेंद्र कैसे स्वामी विवेकानंद बने और विश्व को सद्भाव का संदेश दिया।",
    p1: "Even as playful young Narendranath Datta in Kolkata, he never panicked! Once when older boys yelled 'Watch out, a ghost lives up in that champak tree!', Naren climbed straight up the branches to verify for himself — then chuckled down: 'No ghost here, friends, just ripe flowers!' That spirit of fearless curiosity stayed with him forever.",
    p2: "Swimming solo through crashing waves to a lone granite rock at Kanyakumari in 1892, Swami Vivekananda realized true strength meant serving poor villages through education and self-belief. Months later in September 1893 at Chicago's World Parliament of Religions, his first five warm words — 'Sisters and Brothers of America!' — sparked thunderous standing applause for nearly two whole minutes!",
    p3: "Explorer Takeaway: Celebrate National Youth Day every 12 January remembering his famous call: 'Arise, awake, and stop not till the goal is reached!'",
    funFacts: [
      "12 January (Swami Vivekananda's birthday) is celebrated nationwide across India as National Youth Day!",
      "At Kanyakumari where three Indian waters meet stands the majestic Vivekananda Rock Memorial!",
      "Vivekananda had an astonishing photographic memory — able to absorb thick encyclopedia books rapidly!"
    ],
    flashcards: [
      { front: "What five opening words of Swami Vivekananda won massive applause in Chicago in 1893?", back: "'Sisters and Brothers of America!' — radiating instant warmth and brotherhood!" },
      { front: "What national occasion is celebrated every 12 January in honour of Vivekananda?", back: "National Youth Day (Rashtriya Yuva Diwas)!" },
      { front: "What was Swami Vivekananda's childhood name in Kolkata?", back: "Narendranath Datta!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "On which date is National Youth Day celebrated in honour of Swami Vivekananda?", options: ["12 January", "15 August", "2 October", "5 June"], answerIdx: 0, explanation: "India celebrates 12 January as National Youth Day." },
      { q: "In which southern coastal tip of India stands the Vivekananda Rock Memorial?", options: ["Kanyakumari, Tamil Nadu", "Puri, Odisha", "Dwarka, Gujarat", "Mumbai, Maharashtra"], answerIdx: 0, explanation: "He meditated on the sea rock at Kanyakumari in 1892." },
      { q: "Which motto best captures Swami Vivekananda's message to students?", options: ["Arise, awake, and stop not till the goal is reached", "Sleep until noon", "Never ask questions", "Fear every shadow"], answerIdx: 0, explanation: "He inspired youth with confidence, service, and fearless perseverance." }
    ]
  },
  {
    id: "kids-hist-harishchandra",
    slug: "raja-harishchandra-truthfulness-moral-story",
    title: "King Harishchandra: Why Speaking Truth Shines Brighter Than Gold Crowns",
    hindiTitle: "सत्यवादी राजा हरिश्चंद्र: जीवन की सबसे कठिन परीक्षा में भी सच का साथ",
    subject: "indian_history",
    ageGroup: "6-9",
    coverImage: "/assets/kids/heritage_konark.jpg",
    summary: "Discover the classic Indian tale of King Harishchandra, whose unwavering truthfulness inspired young Mahatma Gandhi to love honesty!",
    hindiSummary: "जानें सत्यवादी राजा हरिश्चंद्र की प्रसिद्ध कहानी, जिससे प्रेरित होकर महात्मा गांधी ने आजीवन सच बोलने का संकल्प लिया।",
    p1: "Long ago in ancient Ayodhya ruled noble King Harishchandra, loved throughout the land because he never broke a single promise — not even to win a crown or save himself from trouble! Once, testing whether the King's honesty was truly unbreakable, strict sage Vishwamitra asked Harishchandra to give away his entire golden palace, kingdom, and treasury.",
    p2: "Harishchandra smiled peacefully, gave up his royal silks, and worked humbly with his loyal Queen Taramati and son Rohitashwa to honour his word honestly. No matter how difficult their days grew, Harishchandra never spoke a single lie or cheated anyone by one coin! Impressed beyond words, sage Vishwamitra returned his crown and blessed his family across history!",
    p3: "Explorer Takeaway: In his autobiography, Mahatma Gandhi wrote that watching a play on Raja Harishchandra as a boy inspired him to follow Truth his whole life!",
    funFacts: [
      "Mahatma Gandhi wrote in 'My Experiments with Truth' how deeply the story of Raja Harishchandra moved his childhood heart!",
      "India's very first full-length silent feature film made by Dadasaheb Phalke in 1913 was named 'Raja Harishchandra'!",
      "Our national motto 'Satyameva Jayate' means 'Truth Alone Triumphs'!"
    ],
    flashcards: [
      { front: "Which national motto beneath India's emblem celebrates Harishchandra's greatest virtue?", back: "'Satyameva Jayate' — Truth Alone Triumphs!" },
      { front: "What was India's very first full-length feature film made in 1913?", back: "'Raja Harishchandra', directed by pioneer Dadasaheb Phalke!" },
      { front: "Which great Indian leader drew lifelong inspiration from watching Harishchandra's play as a child?", back: "Mahatma Gandhi!" }
    ],
    readingMinutes: 3,
    quiz: [
      { q: "What great virtue made King Harishchandra legendary across India?", options: ["Absolute truthfulness & keeping promises", "Fastest runner", "Loudest singer", "Tallest tower"], answerIdx: 0, explanation: "Harishchandra sacrificed riches rather than break a truthful promise." },
      { q: "Which pioneering 1913 Indian cinema milestone was titled 'Raja Harishchandra'?", options: ["India's first full-length feature film", "First colour radio show", "First cricket trophy", "First railway engine"], answerIdx: 0, explanation: "Dadasaheb Phalke released Raja Harishchandra in 1913." },
      { q: "What does India's motto 'Satyameva Jayate' translate to?", options: ["Gold always shines", "Truth alone triumphs", "Work less daily", "Run fast always"], answerIdx: 1, explanation: "Satyameva Jayate from the Mundaka Upanishad means Truth Alone Triumphs." }
    ]
  },
  {
    id: "kids-hist-ellora-kailasa",
    slug: "ellora-kailasa-temple-top-down-carvers",
    title: "Carved From One Mountain: The Mystery of Ellora's Upside-Down Kailasa Temple",
    hindiTitle: "पहाड़ तराशकर बना अजूबा: एलोरा के कैलाश मंदिर की अद्भुत भारतीय इंजीनियरिंग",
    subject: "indian_history",
    ageGroup: "10-14",
    coverImage: "/assets/kids/heritage_konark.jpg",
    summary: "Marvel at Maharashtra's 1,200-year-old Kailasa Temple carved TOP-DOWN out of a single living basalt cliff without adding a single loose brick!",
    hindiSummary: "जानें 1,200 साल पहले एलोरा के कारीगरों ने सिर्फ एक विशाल चट्टान को ऊपर से नीचे तराशकर पूरा मंदिर कैसे गढ़ दिया!",
    p1: "Usually when masons build a tall house, they stack bricks from the ground floor up towards the roof. Now travel to Ellora Caves near Chhatrapati Sambhajinagar (Maharashtra) to see the opposite miracle: the 8th-century Kailasa Temple (Cave 16), sculpted entirely TOP-DOWN out of ONE single mountain of black volcanic basalt rock!",
    p2: "Picture ancient sculptors standing atop a solid cliff, planning every archway, balcony, elephant pillar, and soaring spire in advance — because one wrong chisel blow couldn't be glued back! Removing over 200,000 tonnes of solid rock purely with iron hammers and chisels, master artisans under King Krishna I left behind a soaring multi-storey courtyard miracle!",
    p3: "Explorer Takeaway: Ellora is a shining example of careful blueprint planning — think ahead clearly before taking your first big swing!",
    funFacts: [
      "Ellora features 34 monumental caves carved side-by-side celebrating Hindu, Buddhist, and Jain traditions in harmony!",
      "At least 200,000 tonnes of solid volcanic rock were hand-chiseled out from above to reveal Kailasa Temple!",
      "Kailasa Temple stands roughly twice the footprint size of the Parthenon in Athens!"
    ],
    flashcards: [
      { front: "What makes Ellora's Cave 16 (Kailasa Temple) an engineering wonder of the world?", back: "It was carved top-down from ONE single giant volcanic cliff — zero stacked bricks or mortar!" },
      { front: "Which three ancient Indian traditions appear side-by-side in harmony at Ellora Caves?", back: "Buddhist, Hindu, and Jain rock-cut sanctuaries!" },
      { front: "In which Indian state is the Ellora UNESCO World Heritage Site located?", back: "Maharashtra!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "In what direction did master artisans sculpt the Kailasa Temple at Ellora?", options: ["Top-down out of one solid mountain", "Bottom-up using wooden bricks", "By 3D printing glass", "Underwater"], answerIdx: 0, explanation: "Monolithic Kailasa Temple was carved top-down from a single basalt cliff." },
      { q: "Which Indian state hosts both Ajanta and Ellora UNESCO World Heritage Caves?", options: ["Maharashtra", "Assam", "Rajasthan", "Haryana"], answerIdx: 0, explanation: "Ajanta and Ellora caves are located in Maharashtra." },
      { q: "What three religious traditions share Ellora's cliffside caves harmoniously?", options: ["Hindu, Buddhist, and Jain", "Only Roman", "Only Egyptian", "None"], answerIdx: 0, explanation: "Ellora hosts Hindu, Buddhist, and Jain monuments in a single continuous cliff." }
    ]
  },
  {
    id: "kids-hist-chola-bronzes",
    slug: "chola-bronzes-lost-wax-brihadeeswarar-thanjavur",
    title: "Chola Wonders: Floating 80-Tonne Stones & Ancient Lost-Wax Art",
    hindiTitle: "चोल साम्राज्य का कमाल: तंजौर मंदिर की 80 टन की चोटी और प्राचीन कांस्य कला",
    subject: "indian_history",
    ageGroup: "10-14",
    coverImage: "/assets/kids/heritage_konark.jpg",
    summary: "Visit 1,000-year-old Brihadeeswarar Temple in Thanjavur and see how ancient Tamil sculptors poured molten bronze without modern cranes!",
    hindiSummary: "1,000 साल पुराने तंजौर के बृहदेश्वर मंदिर और चोल काल की अद्भुत कांस्य मूर्ति निर्माण तकनीक के बारे में जानें।",
    p1: "Standing tall in Thanjavur, Tamil Nadu, is the breathtaking 1,000-year-old Brihadeeswarar Temple built by Emperor Rajaraja Chola I in 1010 CE! Look straight up 66 metres to the granite dome at the very top: that rounded capstone weighs roughly 80 tonnes — heavy as a herd of 15 adult elephants! How did builders lift it up before steam cranes existed?",
    p2: "Engineers built a smooth, gently sloping earth ramp stretching nearly 6 kilometres from a nearby village right up to the roof! Teams of elephants and oxen calmly pulled rollers along that gradual ramp until the granite capstone clicked home! Across the same workshops, Tamil artisans crafted graceful Chola bronze sculptures using 'Lost-Wax Casting' (Madhuchhishta Vidhana) — shaping detailed beeswax figures coated in river clay!",
    p3: "Explorer Takeaway: Breaking a giant impossible-looking challenge into a gentle long ramp makes every heavy goal climbable step by step!",
    funFacts: [
      "Brihadeeswarar Temple has survived earthquakes and monsoons for over 1,000 years with zero mortar — stones interlock like giant puzzle blocks!",
      "At high noon, the temple's towering main vimana dome casts remarkably crisp, balanced shadows around its courtyard!",
      "Swamimalai village near Thanjavur STILL practices ancient Chola lost-wax bronze crafting today!"
    ],
    flashcards: [
      { front: "How did Chola engineers raise an 80-tonne granite dome 66 metres up without cranes?", back: "By pulling rollers up a 6-kilometre gently sloping earthen ramp!" },
      { front: "What traditional sculpting technique created famous Chola bronze statues?", back: "Lost-Wax Casting (Madhuchhishta Vidhana), using beeswax models inside river-clay moulds!" },
      { front: "Where does the 1,000-year-old Brihadeeswarar Temple stand?", back: "Thanjavur, Tamil Nadu — a UNESCO World Heritage Great Living Chola Temple!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "How did Chola builders hoist an 80-tonne stone dome atop Brihadeeswarar Temple in 1010 CE?", options: ["Using helicopters", "Pulling it up a long, gentle 6-km ramp", "Floating balloons", "Lightning"], answerIdx: 1, explanation: "Builders constructed a long gradual inclined plane so oxen and elephants could roll it up safely." },
      { q: "What sculpting method produced graceful Chola bronze statues?", options: ["Lost-wax casting", "Paper mache", "Ice carving", "Plastic moulding"], answerIdx: 0, explanation: "Beeswax carvings encased in clay moulds were melted out and filled with molten bronze." },
      { q: "In which Tamil Nadu town does Brihadeeswarar Temple stand?", options: ["Thanjavur", "Ooty", "Hampi", "Kochi"], answerIdx: 0, explanation: "Brihadeeswarar Temple sits in Thanjavur, Tamil Nadu." }
    ]
  },
];
