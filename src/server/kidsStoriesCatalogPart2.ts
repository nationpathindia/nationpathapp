import type { RawKidsStorySpec } from "./kidsStoriesCatalogPart1";

export const PART2_SPECS: RawKidsStorySpec[] = [
  // REMAINING 7 SPACE & SCIENCE
  {
    id: "kids-sci-aditya-coronal-mass",
    slug: "aditya-l1-solar-storms-auroras-sun-science",
    title: "Solar Wind & Auroras: Why Aditya-L1 Watches the Sun's Magnetic Storm Clouds",
    hindiTitle: "सौर तूफान और ध्रुवीय रोशनी: आदित्य-एल1 सूर्य के मौसम की निगरानी कैसे करता है?",
    subject: "space_science",
    ageGroup: "10-14",
    coverImage: "/assets/kids/space_planets.jpg",
    summary: "Discover how solar storms paint glowing green Auroras at Earth's poles and why ISRO parked Aditya-L1 to guard our satellites.",
    hindiSummary: "जानें सौर हवाएं पृथ्वी के ध्रुवों पर रंगीन ऑरोरा कैसे बनाती हैं और आदित्य-एल1 उपग्रहों की रक्षा कैसे करता है।",
    p1: "The Sun looks peacefully round in our morning sky, yet its outer atmosphere (the Corona) boils at over a million degrees and puffs out speedy streams of glowing particles called the Solar Wind! Sometimes magnetic loops snap and hurl giant clouds of energy across space called Coronal Mass Ejections.",
    p2: "When those speedy particles reach Earth, our planet's magnetic shield deflects them toward the icy North and South Poles — painting shimmering curtains of emerald green and violet light across the night sky called Auroras! Watching from 1.5 million kilometres away at Lagrange Point 1, ISRO's Aditya-L1 alerts scientists early if a fierce solar storm might disturb GPS signals or power grids.",
    p3: "Explorer Takeaway: Studying space weather protects everyday tools you rely on — from school weather forecasts to map navigation!",
    funFacts: [
      "Light leaving the Sun takes roughly 8 minutes and 20 seconds to reach Earth!",
      "A rare strong solar storm in May 2024 even painted glowing pink Auroras faintly above Ladakh's clear dark sky!",
      "At 1.5 million km away, Aditya-L1 sees the Sun continuously without eclipses or clouds getting in the way."
    ],
    flashcards: [
      { front: "How long does sunlight take to travel from the Sun to Earth?", back: "About 8 minutes and 20 seconds!" },
      { front: "What protects Earth from harmful direct solar storm blasts?", back: "Earth's invisible Magnetosphere (magnetic field) guiding particles safely toward the poles!" },
      { front: "What colourful polar sky glow happens when solar wind meets Earth's air?", back: "Auroras (Northern & Southern Lights)!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "How long does sunlight take to reach Earth?", options: ["1 second", "About 8 minutes 20 seconds", "3 days", "1 year"], answerIdx: 1, explanation: "Travelling at 300,000 km/s, sunlight crosses 150 million km in ~8 minutes 20 seconds." },
      { q: "What defends Earth's satellites and atmosphere from harsh solar wind gusts?", options: ["Clouds alone", "Earth's magnetic field (Magnetosphere)", "Ocean waves", "Mountains"], answerIdx: 1, explanation: "Earth's geomagnetic field deflects charged solar particles." },
      { q: "Which glowing curtains appear near the poles when solar particles strike upper air?", options: ["Auroras", "Comets", "Meteors", "Eclipses"], answerIdx: 0, explanation: "Solar particles excite oxygen and nitrogen atoms to create green and purple Auroras." }
    ]
  },
  {
    id: "kids-sci-sound-waves",
    slug: "science-of-sound-music-vibrations-tabla-sitar",
    title: "Vibrations & Music: How Air Carries Tabla Beats & Whispered Secrets to Your Ears",
    hindiTitle: "ध्वनि का विज्ञान: तबले की थाप और सितार की झंकार हमारे कानों तक कैसे पहुंचती है?",
    subject: "space_science",
    ageGroup: "6-9",
    coverImage: "/assets/kids/science_inventors.jpg",
    summary: "Touch your throat while humming to feel sound waves starting — and learn why astronauts in airless space cannot hear loud claps!",
    hindiSummary: "गुनगुनाते समय अपने गले को छूकर ध्वनि तरंगों को महसूस करें और जानें अंतरिक्ष में सन्नाटा क्यों रहता है।",
    p1: "Rest two gentle fingers lightly against your throat and hum your favourite song — feel that buzz? Every sound in our universe starts when something vibrates back and forth rapidly! Tap a crisp tabla head, pluck a stretched sitar string, or ring a school bell, and unseen ripples squeeze and stretch surrounding air molecules.",
    p2: "Those invisible ripples race through air at roughly 343 metres per second — even faster inside solid wooden desks or ocean water where whales sing across hundreds of kilometres! Yet here is a big space surprise: outside in the airless vacuum of space, there are NO air molecules to bump — so even a booming rocket launch sounds completely silent in deep space!",
    p3: "Explorer Takeaway: Respect your ears! Keep headphone music gentle and calm so delicate eardrums stay crystal clear for life.",
    funFacts: [
      "Sound travels over FOUR times faster underwater than through open air!",
      "Because space is a vacuum with no air molecules, astronauts use radio waves inside helmets to chat!",
      "Lightning flashes instantly to our eyes because light zooms nearly 900,000 times faster than thunder sound!"
    ],
    flashcards: [
      { front: "What creates every sound from birds chirping to drums beating?", back: "Rapid back-and-forth vibrations moving molecules in air, water, or solids!" },
      { front: "Why does thunder ALWAYS arrive seconds AFTER a flash of lightning?", back: "Light travels almost instantly (~300,000 km/s), while sound creeps through air at ~343 m/s!" },
      { front: "Why is outer space completely silent?", back: "Space is a near-vacuum without air molecules to carry sound waves!" }
    ],
    readingMinutes: 3,
    quiz: [
      { q: "What must every object do in order to produce sound?", options: ["Glow bright yellow", "Vibrate rapidly", "Freeze solid", "Turn magnetic"], answerIdx: 1, explanation: "Sound waves are created by vibrating objects pushing surrounding molecules." },
      { q: "Why is outer space completely quiet to human ears?", options: ["Microphones break", "It is too sunny", "There is no air medium to carry vibrations", "Planets absorb sound"], answerIdx: 2, explanation: "Sound cannot travel through an airless vacuum." },
      { q: "Through which medium does sound travel fastest?", options: ["Open air", "Solid iron or wood", "Empty space", "Cotton candy"], answerIdx: 1, explanation: "Tightly packed molecules in solids transmit vibrations fastest." }
    ]
  },
  {
    id: "kids-sci-magnets-compass",
    slug: "magnetism-compass-earth-giant-bar-magnet",
    title: "Invisible Force: How Earth Acts Like a Giant Compass Needle Magnet",
    hindiTitle: "अदृश्य चुंबक शक्ति: हमारी पृथ्वी एक विशाल चुंबक की तरह दिशा कैसे दिखाती है?",
    subject: "space_science",
    ageGroup: "6-9",
    coverImage: "/assets/kids/science_inventors.jpg",
    summary: "Play with North & South magnetic poles and see how sailors & migratory birds find home using Earth's hidden iron core.",
    hindiSummary: "जानें चुंबक के उत्तरी और दक्षिणी ध्रुव कैसे काम करते हैं और समुद्री नाविकों व प्रवासी पक्षियों को सही दिशा कैसे मिलती है।",
    p1: "Hold two fridge magnets close: flip them one way and SNAP — they leap together tightly; spin one magnet around and WHOOSH — an invisible cushion pushes them apart! Every magnet has two ends: a North Pole and a South Pole. Remember the golden magnet dance: 'Opposite poles attract; same poles push away!'",
    p2: "Deep beneath your feet, spinning swirling liquid iron inside Earth's outer core turns our entire planet into one colossal invisible bar magnet! That is why a tiny floating magnetic needle inside a traveller's compass spins dutifully to point North-South anywhere from Rajasthan dunes to Indian Ocean ships!",
    p3: "Explorer Takeaway: Even migratory Amur falcons and sea turtles carry tiny natural magnetic sensors inside their brains guiding journeys across continents!",
    funFacts: [
      "Chop a bar magnet right in half and you never get a lonely pole — BOTH halves instantly form a new North and South Pole!",
      "High-speed Maglev bullet trains float centimetres above tracks using super-powerful repelling electromagnets!",
      "Early iron-magnet navigation stones were called 'Lodestones' (meaning 'Way-Stones')!"
    ],
    flashcards: [
      { front: "What happens when you bring a magnet's North Pole near another North Pole?", back: "Like poles repel — they push smoothly apart!" },
      { front: "Which three everyday metals stick strongly to normal fridge magnets?", back: "Iron, Nickel, and Cobalt (steel contains iron too)!" },
      { front: "Why does a handheld compass needle always align North-South?", back: "Earth's spinning molten iron core surrounds our planet in a giant magnetic field!" }
    ],
    readingMinutes: 3,
    quiz: [
      { q: "What happens when a South magnetic pole faces another South magnetic pole?", options: ["They repel and push apart", "They melt", "They glow green", "They attract tightly"], answerIdx: 0, explanation: "Like magnetic poles always repel each other, while opposite poles attract." },
      { q: "Which layer inside Earth generates our planet's giant magnetic field?", options: ["Swirling liquid iron in the outer core", "Surface sand", "Ocean salt", "Mountain glaciers"], answerIdx: 0, explanation: "Convection currents of molten iron in Earth's outer core create Earth's geomagnetic field." },
      { q: "If you break a bar magnet into two halves, what do you get?", options: ["Two new complete magnets each having North & South", "Only a North half", "Plastic dust", "A non-magnetic stick"], answerIdx: 0, explanation: "Every broken magnet piece immediately has both a North and South pole." }
    ]
  },
  {
    id: "kids-sci-gravity-newton-bhaskara",
    slug: "gravity-bhaskara-ii-newton-why-orbit-works",
    title: "Gravity Secrets: Why Apples Fall Down While Satellites Stay Up in Space!",
    hindiTitle: "गुरुत्वाकर्षण का रहस्य: सेब नीचे क्यों गिरता है और उपग्रह अंतरिक्ष में तैरते क्यों रहते हैं?",
    subject: "space_science",
    ageGroup: "10-14",
    coverImage: "/assets/kids/space_planets.jpg",
    summary: "Travel from 12th-century astronomer Bhaskara II's 'Aakarshana Shakti' to Isaac Newton's orbit puzzle!",
    hindiSummary: "12वीं सदी के भारतीय गणितज्ञ भास्कराचार्य द्वितीय और न्यूटन के गुरुत्वाकर्षण सिद्धांत व सैटेलाइट ऑर्बिट का विज्ञान समझें।",
    p1: "Why don't kids standing in Australia or Tamil Nadu drop off into space if Earth is shaped like a big round globe? Because Earth pulls everything softly inward toward its very center with an invisible hug called Gravity! Centuries before Newton, Indian mathematician-astronomer Bhaskara II wrote in 1150 CE ('Siddhanta Shiromani') about Earth's 'Aakarshana Shakti' — attractive force holding stars and falling objects steady!",
    p2: "Then why doesn't the Moon or an ISRO weather satellite crash straight down onto Earth? Think of throwing a cricket ball forward: throw softly and it curves down ten steps away. Now launch a satellite rocket SIDEWAYS at over 28,000 kilometres per hour! As gravity pulls it gently downward, Earth's round surface curves away underneath just as fast — keeping satellites perpetually 'falling around Earth' in smooth Orbit!",
    p3: "Explorer Takeaway: Mass stays the same everywhere in space, yet Weight drops on smaller moons — on our Moon, you could jump six times higher!",
    funFacts: [
      "If you weigh 30 kg on Earth, on our Moon you would feel as light as 5 kg — and hop joyfully like a kangaroo!",
      "Bhaskara II described Earth's natural 'Aakarshana Shakti' (pulling force) 500 years before Sir Isaac Newton!",
      "To break completely free from Earth's gravity pull ('Escape Velocity'), a Mars or Sun probe must zoom faster than 11.2 km per second!"
    ],
    flashcards: [
      { front: "Why don't orbiting satellites fall straight down to Earth's ground?", back: "They race sideways so fast (~28,000 km/h) that Earth curves away underneath them as gravity pulls!" },
      { front: "Which 12th-century Indian scholar described Earth's 'Aakarshana Shakti'?", back: "Bhaskara II (Bhaskaracharya) in his treatise Siddhanta Shiromani (1150 CE)!" },
      { front: "If you stood on the Moon, how would gravity feel compared to Earth?", back: "Only one-sixth (1/6) as strong — letting astronauts bounce effortlessly!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "Who described Earth's 'Aakarshana Shakti' (pulling force) in Siddhanta Shiromani in 1150 CE?", options: ["Bhaskara II", "Chanakya", "Panini", "Tansen"], answerIdx: 0, explanation: "Mathematician Bhaskara II explained how Earth attracts heavy objects equally from all directions." },
      { q: "Why do orbiting satellites stay up in space without engines firing constantly?", options: ["There is zero gravity there", "High sideways speed balances gravity around Earth's curve", "Air pushes them", "Magnets hold them"], answerIdx: 1, explanation: "An orbit is a continuous sideways free-fall matching Earth's curvature." },
      { q: "How strong is Moon's surface gravity compared to Earth?", options: ["Equal", "Ten times stronger", "About one-sixth (1/6) as strong", "Twice as strong"], answerIdx: 2, explanation: "Because the Moon has much less mass than Earth, its gravity is about 1/6th." }
    ]
  },
  {
    id: "kids-sci-electricity-circuits",
    slug: "how-electricity-circuits-bulbs-clean-wind-solar-work",
    title: "Spark Quest: How Tiny Electrons Flow Through Closed Circuits to Light Your Study Lamp",
    hindiTitle: "बिजली का जादू: बंद परिपथ (Circuit) में इलेक्ट्रॉन दौड़कर बल्ब कैसे जलाते हैं?",
    subject: "space_science",
    ageGroup: "10-14",
    coverImage: "/assets/kids/science_inventors.jpg",
    summary: "Learn conductors vs insulators, why closed loops matter, and how solar panels & spinning turbines make everyday electric power.",
    hindiSummary: "जानें सुचालक और कुचालक क्या हैं, स्विच ऑन करते ही बल्ब कैसे जलता है और सौर ऊर्जा से बिजली कैसे बनती है।",
    p1: "Flip a wall switch and instantly bright LED light floods your room! What raced inside those plastic-coated copper wires? Billions of tiny negatively charged specks called Electrons flowing along like cyclists on a smooth circular race track! Every glowing bulb needs a complete unbroken loop called a Closed Circuit from battery or power station back again.",
    p2: "Materials that let electrons glide freely — like copper, silver, aluminum, and iron — are Conductors! Materials that guard hands safely by blocking electricity — like dry wood, rubber, glass, and plastic wire coatings — are Insulators! Today India generates huge clean electricity by spinning coastal wind turbines and using sunny rooftop photovoltaic solar cells that kick electrons straight into motion!",
    p3: "Explorer Takeaway: Never touch electric plugs with wet hands — pure dry skin insulates, while salty tap water conducts dangerously!",
    funFacts: [
      "Lightning bolts crackle with electricity carrying temperatures five times hotter than the Sun's outer surface!",
      "LED bulbs use roughly 80% less electric energy than old hot glass bulbs while lasting years longer!",
      "A single human brain runs constant tiny bio-electric signals using less power than a small refrigerator bulb (~20 watts)!"
    ],
    flashcards: [
      { front: "Why does turning OFF a light switch turn off the bulb instantly?", back: "Flipping the switch opens a tiny air gap, breaking the Closed Circuit loop!" },
      { front: "Name two good Electric Conductors and two safe Insulators.", back: "Conductors: Copper & Aluminum. Insulators: Rubber & Dry Plastic!" },
      { front: "Why do electric wires wear plastic jackets around copper inside?", back: "Copper conducts power efficiently inside while plastic insulates hands safely outside!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "What type of path MUST electrons have for a battery bulb to light up?", options: ["A broken loop", "A complete closed circuit", "Wooden wire", "Zero contact"], answerIdx: 1, explanation: "Current only flows around an unbroken closed conductive path." },
      { q: "Which material is a safe electrical INSULATOR used around copper wire cores?", options: ["Rubber / Plastic", "Silver", "Copper", "Aluminum"], answerIdx: 0, explanation: "Plastic and rubber resist electric current flow, protecting users." },
      { q: "Why should children NEVER touch switches with wet hands?", options: ["Water ruins buttons", "Tap water contains minerals that conduct electricity", "Light goes dim", "Batteries melt"], answerIdx: 1, explanation: "Dissolved salts in tap water conduct electricity dangerously to skin." }
    ]
  },
  {
    id: "kids-sci-fossils-dinosaurs-india",
    slug: "indian-dinosaurs-rajasaurus-narmada-fossils",
    title: "Dinosaurs of India! Meet Crowned Rajasaurus of the Narmada River Valley",
    hindiTitle: "भारत के प्राचीन डायनासोर: नर्मदा घाटी का 'राजासॉरस' और अद्भुत जीवाश्म",
    subject: "space_science",
    ageGroup: "6-9",
    coverImage: "/assets/kids/wildlife_nature.jpg",
    summary: "Did you know dinosaurs roamed Gujarat and Madhya Pradesh 67 million years ago? Discover fossil hunter Suresh Srivastava's Rajasaurus!",
    hindiSummary: "क्या आप जानते हैं 6.7 करोड़ साल पहले गुजरात और मध्य प्रदेश में 'राजासॉरस' नाम का मुकुटधारी डायनासोर घूमता था?",
    p1: "Close your eyes and wind time back 67 million years when India was a lush tropical island continent drifting northward across the ancient Tethys Ocean! Palm trees rustled along Narmada riverbanks — and lurking among leafy ferns walked a fierce 9-metre meat-eating dinosaur sporting a distinctive bony horn-crown atop its snout!",
    p2: "In the early 1980s, Geological Survey of India scientist Suresh Srivastava discovered remarkable dinosaur fossil bones near Rahioli in Gujarat's Balasinor valley alongside nesting fossil eggs! In 2003, Indian and international paleontologists officially named this majestic creature 'Rajasaurus narmadensis' — literally meaning 'Royal Lizard from the Narmada'! Even bigger herbivore titanosaurs like Jainosaurus munched tall treetops nearby!",
    p3: "Explorer Takeaway: Balasinor Dinosaur Fossil Park in Gujarat and Mandla Plant Fossils Park in Madhya Pradesh let students explore real prehistoric wonders today!",
    funFacts: [
      "Balasinor (Rahioli) in Gujarat holds one of the largest dinosaur egg-nesting sites anywhere on Earth!",
      "'Rajasaurus narmadensis' means 'King of Lizards from the Narmada River'!",
      "Modern birds — from sparrows to peacocks — are living evolutionary descendants of feathered dinosaurs!"
    ],
    flashcards: [
      { front: "What famous Indian dinosaur sporting a forehead crest was discovered near Gujarat's Narmada basin?", back: "Rajasaurus narmadensis ('Royal Lizard of the Narmada')!" },
      { front: "Where in India can kids visit one of the world's largest dinosaur fossil & egg parks?", back: "Balasinor (Rahioli) Dinosaur Fossil Park in Mahisagar, Gujarat!" },
      { front: "What modern feathered animals are living relatives of ancient dinosaurs?", back: "Birds! Paleontologists classify modern birds as avian dinosaurs." }
    ],
    readingMinutes: 3,
    quiz: [
      { q: "What does the name 'Rajasaurus narmadensis' mean?", options: ["River crocodile", "Royal Lizard from the Narmada", "Flying whale", "Frost lion"], answerIdx: 1, explanation: "Raja means king/royal and narmadensis honours the Narmada region." },
      { q: "Which Indian state hosts the famous Balasinor Dinosaur Fossil & Egg Park?", options: ["Gujarat", "Himachal Pradesh", "Nagaland", "Goa"], answerIdx: 0, explanation: "Rahioli near Balasinor in Gujarat preserves vast dinosaur nesting grounds." },
      { q: "Which living animals today share direct ancestry with ancient dinosaurs?", options: ["Frogs", "Birds", "Crabs", "Snails"], answerIdx: 1, explanation: "Birds evolved directly from small theropod dinosaurs." }
    ]
  },
  {
    id: "kids-sci-recycle-compost",
    slug: "zero-waste-earth-composting-worms-3rs",
    title: "Super Soil Makers: How Kitchen Peels & Earthworms Build Black Gold Compost",
    hindiTitle: "प्रकृति का जादू: रसोई के छिलकों और केंचुओं से जैविक खाद (कम्पोस्ट) कैसे बनती है?",
    subject: "space_science",
    ageGroup: "6-9",
    coverImage: "/assets/kids/wildlife_nature.jpg",
    summary: "Master the 3Rs (Reduce, Reuse, Recycle) and watch friendly red earthworms turn fruit peels into super-rich garden soil!",
    hindiSummary: "जानें कचरा अलग-अलग करने, कम करने और रसोई के छिलकों से पौधों के लिए जादुई खाद बनाने के आसान तरीके।",
    p1: "Wait before tossing banana peels, tea leaves, or apple cores into plastic trash! Inside mixed garbage dumps, wet food waste gets trapped under plastic and rots into smelly greenhouse gas — yet when sorted into a green bin, nature turns it into magic fertilizer called 'Black Gold Compost'!",
    p2: "How? Meet tiny soil microbes and friendly wiggly red earthworms (Vermicomposting)! Together they gently chew fallen dry leaves ('Browns') and moist fruit scraps ('Greens') into dark, sweet-smelling nutrient crumbs! Mixing a handful of compost into flowerpot soil makes tomatoes, tulsi, and marigolds bloom twice as bright without artificial sprays!",
    p3: "Explorer Takeaway: Remember the best eco-order: first REDUCE single-use plastic, next REUSE cloth bags & steel tiffins, then RECYCLE & COMPOST!",
    funFacts: [
      "Earthworms breathe cleanly through damp skin and till soil so air and monsoon water reach deep plant roots!",
      "Separating Wet Organic (Green Bin) and Dry Recyclables (Blue Bin) keeps Indian cities cleaner overnight!",
      "One recycled aluminum cold-drink can saves enough electricity to run a television for three whole hours!"
    ],
    flashcards: [
      { front: "What goes into the GREEN bin vs BLUE bin in clean Indian neighbourhoods?", back: "GREEN Bin = Wet kitchen/garden waste (compostable). BLUE Bin = Clean dry paper, glass, metal & plastic!" },
      { front: "What is Vermicomposting?", back: "Using helpful red earthworms to convert kitchen fruit/veggie scraps into rich organic fertilizer!" },
      { front: "Why does REDUCE come FIRST before RECYCLE in the 3Rs?", back: "Using fewer disposable items saves manufacturing energy and stops trash before it exists!" }
    ],
    readingMinutes: 3,
    quiz: [
      { q: "Which creatures help turn fruit peels and dry leaves into dark garden fertilizer in vermicomposting?", options: ["Termites only", "Friendly red earthworms & soil microbes", "Cockroaches", "Mosquitoes"], answerIdx: 1, explanation: "Earthworms and beneficial microbes break down organic waste into nutrient-rich castings." },
      { q: "What kind of waste belongs in the GREEN dustbin?", options: ["Broken glass bottles", "Wet fruit/vegetable peels & leftover food", "Old batteries", "Plastic wrappers"], answerIdx: 1, explanation: "Green bins collect biodegradable wet organic waste." },
      { q: "In the eco motto 'Reduce, Reuse, Recycle', which step helps Earth the MOST first?", options: ["Reduce waste from the start", "Burn plastic", "Throw into rivers", "Bury aluminum"], answerIdx: 0, explanation: "Reducing unnecessary consumption avoids pollution at the source." }
    ]
  },

  // REMAINING 8 INDIAN HERITAGE & PANCHATANTRA
  {
    id: "kids-hist-ramanujan-story",
    slug: "srinivasa-ramanujan-boy-who-knew-infinity-kumbakonam",
    title: "Srinivasa Ramanujan: The Boy Who Filled Slate After Slate With Number Music",
    hindiTitle: "श्रीनिवास रामानुजन: स्लेट पर जादुई संख्याएं लिखने वाले भारत के महान गणितज्ञ",
    subject: "indian_history",
    ageGroup: "10-14",
    coverImage: "/assets/kids/maths_playground.jpg",
    summary: "Celebrate National Mathematics Day (22 December) walking through Kumbakonam where teen prodigy Ramanujan saw numbers as loyal friends.",
    hindiSummary: "राष्ट्रीय गणित दिवस (22 दिसंबर): जानें तमिलनाडु के कुंभकोणम के रामानुजन कैसे पूरी दुनिया के महानतम गणितज्ञ बने।",
    p1: "In sunny Kumbakonam, Tamil Nadu, young Srinivasa Ramanujan couldn't afford stacks of expensive white paper — so he wrote equations all day across a grey chalk slate, wiped off corners with his elbow, and kept writing! Once when a primary teacher announced 'Any number divided by itself gives 1 — if 3 bananas are shared among 3 kids, each gets 1', sharp little Ramanujan raised his hand: 'Sir! If ZERO bananas are shared among ZERO friends, does each still get 1?!'",
    p2: "At just 16, borrowing a single library math book, Ramanujan independently rediscovered and invented nearly 3,900 sparkling formulas connecting infinite series and prime numbers! When his brave handwritten letters reached Cambridge mathematician G.H. Hardy in 1913, Hardy immediately recognized one-in-a-century genius and invited him to England, where every number seemed like Ramanujan's personal friend!",
    p3: "Explorer Takeaway: India celebrates National Mathematics Day every 22 December on Ramanujan's birthday — proving great ideas bloom wherever curious minds doodle!",
    funFacts: [
      "Famous Taxi Number 1729 is the smallest number expressible as the sum of two cubes in two ways: 1³+12³ AND 9³+10³!",
      "22 December — Ramanujan's birthday — is India's annual National Mathematics Day!",
      "Physicists today use Ramanujan's lost-notebook 'Mock Theta Functions' to study cosmic Black Holes!"
    ],
    flashcards: [
      { front: "Why is 1729 celebrated worldwide as the 'Hardy-Ramanujan Number'?", back: "It is the smallest number that can be written as the sum of two cubes in TWO different ways (1³+12³ and 9³+10³)!" },
      { front: "What national day marks Srinivasa Ramanujan's birthday on 22 December?", back: "India's National Mathematics Day!" },
      { front: "Why did teen Ramanujan use a chalk slate and elbow instead of paper notebooks?", back: "Paper was costly for his family, so he solved equations quickly on slate before copying winning formulas!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "On which date does India celebrate National Mathematics Day in honour of Srinivasa Ramanujan?", options: ["22 December", "28 February", "14 November", "2 October"], answerIdx: 0, explanation: "22 December marks Ramanujan's birth anniversary." },
      { q: "What makes 1729 the famous Hardy-Ramanujan Taxicab Number?", options: ["It is prime", "Smallest sum of two positive cubes in two distinct ways", "Largest even digit", "Zero square"], answerIdx: 1, explanation: "1729 = 1³ + 12³ = 9³ + 10³." },
      { q: "Which Tamil Nadu town was Ramanujan's childhood home?", options: ["Kumbakonam", "Ooty", "Coimbatore", "Salem"], answerIdx: 0, explanation: "He grew up and studied in Kumbakonam, Tamil Nadu." }
    ]
  },
  {
    id: "kids-hist-ahilyabai-holkar",
    slug: "devi-ahilyabai-holkar-queen-maheshwar-rivers",
    title: "Lokmata Ahilyabai Holkar: The Philosopher Queen Who Built Wells, Ghats & Peace",
    hindiTitle: "लोकमाता अहिल्याबाई होलकर: न्यायप्रिय शासन, महेश्वर साड़ी और जनकल्याण की मिसाल",
    subject: "indian_history",
    ageGroup: "10-14",
    coverImage: "/assets/kids/heritage_konark.jpg",
    summary: "Meet Maharashtra-born Queen of Malwa who transformed Maheshwar by Narmada into a peaceful haven of schools, handlooms, and stone ghats.",
    hindiSummary: "जानें लोकमाता अहिल्याबाई होलकर ने युद्ध से दूर रहकर सड़कों, धर्मशालाओं, नर्मदा घाटों और महेश्वरी बुनाई को कैसे बढ़ावा दिया।",
    p1: "In 1733, an 8-year-old village girl from Chondi (Ahmednagar district) named Ahilya happened to share temple food respectfully with the poor while Malwa ruler Malhar Rao Holkar watched nearby. Impressed by her honesty and fearless calm, Malhar Rao brought her into the royal Holkar family and made sure she learned reading, finance, and statecraft!",
    p2: "Taking charge after tragic losses, Devi Ahilyabai Holkar turned Maheshwar beside the calm Narmada River into one of India's best-governed, safest realms for nearly 30 years! Holding daily public court open to ordinary weavers and farmers, she avoided needless wars while constructing stone bathing ghats, highway rest-houses, shaded roads, and bringing talented weavers to start timeless Maheshwari silk-cotton handlooms!",
    p3: "Explorer Takeaway: True leadership isn't measured by loud armies — it shines in safe streets, fair courts, clean water ghats, and thriving local artisans!",
    funFacts: [
      "Famous lightweight Maheshwari handloom sarees trace their heritage directly to artisans invited by Ahilyabai Holkar!",
      "She sponsored repairs, dharamshalas, and stone ghats stretching all across India — from Somnath and Kashi to Rameswaram!",
      "Devi Ahilyabai Holkar Airport in Indore is named proudly in her honour."
    ],
    flashcards: [
      { front: "Along which river did Devi Ahilyabai Holkar establish her serene capital at Maheshwar?", back: "The holy Narmada River in Madhya Pradesh!" },
      { front: "Which beloved Indian handloom craft thrived under Ahilyabai Holkar's support?", back: "Graceful Maheshwari handloom sarees and textiles!" },
      { front: "How did people affectionately remember Queen Ahilyabai Holkar's 30-year rule?", back: "As 'Lokmata' (Mother of the People) for peace, roads, temples, and justice!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "Along which Indian river lies Ahilyabai Holkar's majestic capital fort at Maheshwar?", options: ["Narmada", "Ganga", "Kaveri", "Jhelum"], answerIdx: 0, explanation: "Maheshwar Ahilya Fort overlooks the serene Narmada River in Madhya Pradesh." },
      { q: "Which famous handloom weaving tradition did Queen Ahilyabai encourage at her capital?", options: ["Maheshwari handlooms", "Nylon carpets", "Scottish tartan", "Machine velvet"], answerIdx: 0, explanation: "She settled master weavers in Maheshwar, founding the famed Maheshwari weave." },
      { q: "Which airport in Madhya Pradesh bears Devi Ahilyabai Holkar's name?", options: ["Indore Airport", "Gwalior Airport", "Jabalpur Airport", "Rewa Airport"], answerIdx: 0, explanation: "Indore's Devi Ahilyabai Holkar Airport honours her legacy." }
    ]
  },
  {
    id: "kids-hist-kanak-chand-dhyan",
    slug: "major-dhyan-chand-hockey-wizard-national-sports-day",
    title: "Major Dhyan Chand: The Hockey Wizard Who Practised Under Moonlight!",
    hindiTitle: "मेजर ध्यानचंद: चांदनी रात में अभ्यास करने वाले हॉकी के जादूगर और राष्ट्रीय खेल दिवस",
    subject: "indian_history",
    ageGroup: "6-9",
    coverImage: "/assets/kids/civics_citizens.jpg",
    summary: "Learn why 29 August is National Sports Day and how young soldier Dhyan Singh earned the name 'Chand' (Moon) with pinpoint dribbling!",
    hindiSummary: "राष्ट्रीय खेल दिवस (29 अगस्त): जानें कैसे भारतीय सेना के जवान ध्यान सिंह चांदनी में अभ्यास करके विश्व के सर्वश्रेष्ठ हॉकी खिलाड़ी बने।",
    p1: "Young army sepoy Dhyan Singh didn't have floodlit stadiums after duty hours — so night after night, he waited for the bright silver Moon to climb overhead and practised dribbling a hockey ball neatly along empty railway tracks and parade grounds! Teammates teased fondly: 'Look at him practising under Chand (Moon)!' — sticking the lifelong name Dhyan Chand!",
    p2: "Did all those extra moonlight hours pay off? Ask history! Leading India's legendary field hockey team, Major Dhyan Chand powered India to THREE straight Olympic Gold Medals (1928 Amsterdam, 1932 Los Angeles, 1936 Berlin), scoring over 400 international goals! Spectators marvelled so deeply that once officials even checked inside his wooden hockey stick fearing hidden magnets — finding only wood and pure practiced magic!",
    p3: "Explorer Takeaway: India celebrates National Sports Day every 29 August on his birthday, and our highest sporting honour is the Major Dhyan Chand Khel Ratna Award!",
    funFacts: [
      "Every 29 August (Major Dhyan Chand's birthday) is celebrated as India's National Sports Day!",
      "His dazzling dribbling earned three consecutive Olympic Gold Medals for India: 1928, 1932, and 1936!",
      "India's premier National Sports Award was proudly renamed the Major Dhyan Chand Khel Ratna Award!"
    ],
    flashcards: [
      { front: "How did young Dhyan Singh earn the nickname 'Dhyan Chand' (Moon)?", back: "He practiced hockey dribbling late at night under bright moonlight after army duty!" },
      { front: "How many consecutive Olympic Gold Medals did Dhyan Chand help India win?", back: "Three straight Olympic Golds: 1928 (Amsterdam), 1932 (Los Angeles), and 1936 (Berlin)!" },
      { front: "What annual event does India celebrate on 29 August?", back: "National Sports Day (Rashtriya Khel Divas)!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "Why did fellow soldiers lovingly give Dhyan Singh the surname 'Chand' (Moon)?", options: ["He loved astronauts", "He practiced hockey night after night in moonlight", "He wore silver shoes", "He was born during an eclipse"], answerIdx: 1, explanation: "He trained intensely at night under the Moon after daily work." },
      { q: "In which sport did Major Dhyan Chand lead India to three straight Olympic Golds?", options: ["Cricket", "Field Hockey", "Football", "Tennis"], answerIdx: 1, explanation: "He is celebrated globally as the Wizard of Field Hockey." },
      { q: "When is India's National Sports Day celebrated every year?", options: ["29 August", "1 April", "14 November", "26 January"], answerIdx: 0, explanation: "29 August honours Major Dhyan Chand's birth anniversary." }
    ]
  },
  {
    id: "kids-hist-sarojini-naidu",
    slug: "sarojini-naidu-nightingale-palanquin-bearers-poetry",
    title: "Sarojini Naidu: The 'Nightingale of India' Who Sang Freedom Into Hearts",
    hindiTitle: "सरोजिनी नायडू: 'भारत कोकिला' की कविताएं और स्वतंत्रता संग्राम में नेतृत्व",
    subject: "indian_history",
    ageGroup: "10-14",
    coverImage: "/assets/kids/civics_citizens.jpg",
    summary: "Celebrate National Women's Day (13 Feb) exploring bright teen poet Sarojini Chattopadhyay who painted Indian bazaars in vivid verse.",
    hindiSummary: "जानें 12 साल की उम्र में ही कविताएं लिखने वाली सरोजिनी नायडू कैसे 'भारत की बुलबुल' और पहली महिला राज्यपाल बनीं।",
    p1: "Did you know little Sarojini Chattopadhyay penned a 1,300-line poem in just six days at age 12 when she couldn't solve an algebra puzzle cleanly? Born in Hyderabad in 1879, she spoke Urdu, Telugu, Bengali, Persian, and English fluently — weaving musical poems like 'The Palanquin Bearers' and 'In the Bazaars of Hyderabad' bursting with henna, bangles, sandalwood, and singing bells!",
    p2: "Mahatma Gandhi admired her musical poetry and sharp joyful humour so warmly that he called her 'Bharat Kokila' — the Nightingale of India! Stepping gracefully from quiet poetry libraries straight into peaceful Salt Satyagraha marches in 1930, she inspired women across India to vote and lead, later becoming Independent India's very first woman State Governor (Uttar Pradesh)!",
    p3: "Explorer Takeaway: Celebrate 13 February (National Women's Day in India) knowing that gentle words and bright art can move mountains peacefully!",
    funFacts: [
      "13 February (Sarojini Naidu's birthday) is celebrated across India as National Women's Day!",
      "She was the first Indian woman President of the Indian National Congress (1925, Kanpur) and first woman Governor of an Indian state!",
      "Her famous poem 'In the Bazaars of Hyderabad' still delights schoolchildren nationwide!"
    ],
    flashcards: [
      { front: "What loving title did Mahatma Gandhi give Sarojini Naidu?", back: "'Bharat Kokila' (Nightingale of India) for the music in her poetry!" },
      { front: "What historic first did Sarojini Naidu hold in Independent India in 1947?", back: "First woman Governor of an Indian state (United Provinces / Uttar Pradesh)!" },
      { front: "Which vibrant Hyderabad poem by Sarojini Naidu describes merchants, bangles, and spices?", back: "'In the Bazaars of Hyderabad'!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "Why is Sarojini Naidu lovingly called the 'Nightingale of India'?", options: ["Her rhythmic, lyrical poetry", "She trained pet birds", "She invented flutes", "She ruled Hyderabad"], answerIdx: 0, explanation: "Her musical poems capturing Indian life earned her the title Bharat Kokila." },
      { q: "What constitutional first did Sarojini Naidu achieve in 1947?", options: ["First woman Governor of an Indian state", "First astronaut", "First railway driver", "First Olympic swimmer"], answerIdx: 0, explanation: "She served as Governor of Uttar Pradesh (then United Provinces)." },
      { q: "On which date is National Women's Day celebrated in India on her birthday?", options: ["13 February", "1 May", "25 December", "10 October"], answerIdx: 0, explanation: "India celebrates 13 February as National Women's Day." }
    ]
  },
  {
    id: "kids-hist-stepwells-rani-ki-vav",
    slug: "rani-ki-vav-patan-gujarat-ancient-water-palace",
    title: "Inverted Palace Underground: How Queen Udayamati Built Gujarat's Rani Ki Vav Stepwell",
    hindiTitle: "धरती के नीचे उल्टा महल: गुजरात की विश्व धरोहर 'रानी की वाव' बावड़ी की कहानी",
    subject: "indian_history",
    ageGroup: "10-14",
    coverImage: "/assets/kids/heritage_konark.jpg",
    summary: "Walk down seven cool carved stone stories underground in Patan — an architectural marvel pictured right on India's ₹100 currency note!",
    hindiSummary: "जानें 11वीं सदी में रानी उदयामती ने पाटण में पानी बचाने के लिए 7 मंजिला कलात्मक बावड़ी कैसे बनवाई जो आज ₹100 के नोट पर छपी है।",
    p1: "Take out a crisp purple ₹100 Indian currency note and flip it to the back — see that stunning stepped stone palace with graceful pillars marching downward into calm cool shadows? That is Rani Ki Vav ('Queen's Stepwell') in Patan, Gujarat, commissioned around 1063 CE by Queen Udayamati to give thirsty desert travellers clean shaded water all year round!",
    p2: "Instead of soaring upward like a tall tower, Rani Ki Vav plunges SEVEN serene stone storeys deep beneath desert sun! Architects crafted it like an inverted temple honouring sacred water — lined with over 500 sculptural carvings while acting like a giant underground stone fridge keeping water cool and shielded from dry desert evaporation!",
    p3: "Explorer Takeaway: India's ancient baoris and stepwells teach smart water conservation: treasure, shade, and share every drop cleanly!",
    funFacts: [
      "Rani Ki Vav in Patan, Gujarat appears on the reverse of India's modern ₹100 banknote!",
      "Filled gently by Saraswati silt for centuries, archaeologists uncovered its 7 levels remarkably intact!",
      "It became a UNESCO World Heritage Site in 2014 celebrating community water architecture."
    ],
    flashcards: [
      { front: "On which Indian rupee banknote can you spot Patan's Rani Ki Vav?", back: "The purple ₹100 banknote!" },
      { front: "Why were stepwells (vavs / baoris) built deep underground in Gujarat & Rajasthan?", back: "To reach cool groundwater tables and prevent precious monsoon water from evaporating under fierce sun!" },
      { front: "Who commissioned Rani Ki Vav in Patan in the 11th century?", back: "Solanki Queen Udayamati in loving memory of King Bhima I!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "Which Indian currency note displays Rani Ki Vav on its reverse?", options: ["₹10 note", "₹100 note", "₹500 note", "₹20 note"], answerIdx: 1, explanation: "The modern purple ₹100 note showcases UNESCO site Rani Ki Vav." },
      { q: "How many subterranean storeys deep does Patan's Rani Ki Vav descend?", options: ["2 storeys", "7 storeys", "1 storey", "15 storeys"], answerIdx: 1, explanation: "Rani Ki Vav features seven levels of sculpted pavilions and steps." },
      { q: "What practical environmental purpose did ancient Indian stepwells serve?", options: ["Shaded year-round drinking water storage & cooling", "Gold smelting", "Salt drying", "Ice skating"], answerIdx: 0, explanation: "Stepwells accessed deep aquifers and sheltered water from evaporation." }
    ]
  },
  {
    id: "kids-hist-panchatantra-crab",
    slug: "panchatantra-clever-crab-greedy-crane-story",
    title: "The Clever Crab & The Greedy Crane: Don't Believe Fake Promises Without Checking!",
    hindiTitle: "चतुर केकड़ा और कपटी बगुला: बिना सोचे-समझे मीठे झांसे में न आने की सीख",
    subject: "indian_history",
    ageGroup: "6-9",
    coverImage: "/assets/kids/panchatantra_forest.jpg",
    summary: "Watch how a sharp-eyed pond crab spots the greedy heron's trick and saves remaining pond fishes from deception.",
    hindiSummary: "जानें कैसे एक चतुर केकड़े ने लालची बगुले की झूठी बात पकड़ ली और तालाब की मछलियों को बचाया।",
    p1: "Once an aging crane stood beside a drying pond sighing fake sad tears! 'Why are you crying, Uncle Crane?' asked worried little fish. 'Oh dear ones!' lied the sly crane, 'this pond will soon crack dry! Let me carry you one by one in my beak to a giant cool lotus lake over the hill!'",
    p2: "Instead of flying fishes to water, the tricky crane dropped onto a flat hill rock, gobbled each naive fish up, and returned licking his beak! Next volunteered a tough pond crab gripping calmly onto the crane's neck. Nearing the hillside rock covered in fish bones instead of silver lotus waves, the crab guessed the trick instantly! Pincher-claw tight around the crane's neck, he forced the bully to fly right back and let pond creatures know never to trust sweet traps blindly!",
    p3: "Explorer Takeaway: When someone offers something sounding 'too magical to be true' — online or on playgrounds — ask trusted parents or look for real evidence first!",
    funFacts: [
      "This classic Panchatantra tale comes from Book One ('Mitra-bheda') warning against sly flatterers!",
      "Real herons & cranes play helpful roles in healthy wetlands — though fables use animal masks to highlight human wisdom!",
      "Verifying strange claims before clicking or following is the core rule of modern Cyber Safety too!"
    ],
    flashcards: [
      { front: "What fake story did the greedy crane tell the small pond fishes?", back: "That the pond was drying up and he would fly them kindly to a giant lake!" },
      { front: "What clue on the hilltop warned the smart crab of danger?", back: "Seeing dry rocks covered with fish bones instead of lotus water!" },
      { front: "How does this fable apply to modern kids using smartphones?", back: "Never fall for sweet stranger promises or fake links without checking facts carefully!" }
    ],
    readingMinutes: 3,
    quiz: [
      { q: "What evidence on the hillside exposed the greedy crane's lie?", options: ["Fish bones piled on flat rock instead of lake water", "Heavy snowfall", "A broken nest", "A golden net"], answerIdx: 0, explanation: "Seeing bare rocks and bones proved there was no second lake." },
      { q: "Which pond creature saw through the crane's trick and stopped him?", options: ["A Frog", "A Clever Crab", "A Duck", "A Snail"], answerIdx: 1, explanation: "The observant crab refused to trust blindly and saved the remaining creatures." },
      { q: "What smart habit does this story build for kids?", options: ["Check evidence before trusting sweet-sounding claims", "Believe every stranger", "Cry daily", "Jump off rocks"], answerIdx: 0, explanation: "Always look for proof behind promises." }
    ]
  },
  {
    id: "kids-hist-tenali-ghosts",
    slug: "tenali-rama-thieves-watering-garden-story",
    title: "Tenali Rama's Clever Watering Plan: Turning Lazy Thieves Into Helpful Gardeners!",
    hindiTitle: "तेनालीराम और रात के चोर: जब चालाक चोरों ने खुद ही पूरे बगीचे में पानी डाल दिया!",
    subject: "indian_history",
    ageGroup: "6-9",
    coverImage: "/assets/kids/panchatantra_forest.jpg",
    summary: "Giggle as Tenali Rama spots burglars hiding in bushes outside his house and gets his entire mango orchard watered free overnight!",
    hindiSummary: "हंसी-मज़ाक भरी कहानी: जानें कैसे तेनालीराम ने अपने आंगन में छिपे चोरों से रातोंरात पूरे बगीचे की सिंचाई करवा ली!",
    p1: "During a scorching dry summer, Tenali Rama noticed shadows crouching quietly behind bamboo hedges around his backyard well! Realizing two burglars were waiting for midnight to sneak indoors, clever Tenali showed zero panic — instead calling loudly to his wife inside the house!",
    p2: "'Dear!' announced Tenali clearly enough for bush ears to hear, 'thieves are roaming town! Quick, let's lock our heavy chest of sparkling gold bangles and silver coins and drop it straight down the deep backyard well until morning!' Hearing a splash (actually Tenali dropping big heavy stones wrapped in old bags!), the thrilled thieves waited till snoring began, then eagerly spent the ENTIRE night drawing heavy buckets of cool well water and emptying them across Tenali's parched mango garden hunting gold! At dawn, Tenali walked out bowing cheerfully: 'Thank you, brothers, for watering every single tree cleanly!'",
    p3: "Explorer Takeaway: Never waste energy screaming at a surprise problem — pause with humour and turn unexpected troubles upside down!",
    funFacts: [
      "Tenali dropped plain garden stones wrapped in cloth — never risking a single gold coin!",
      "His thirsty mango and banana trees got thoroughly irrigated all night for zero cost!",
      "Tenali Rama tales originate from Tenali town in Andhra Pradesh's Guntur district."
    ],
    flashcards: [
      { front: "What did Tenali Rama actually drop into his well to fool the hiding thieves?", back: "Heavy stones wrapped in an old chest — sounding just like heavy treasure!" },
      { front: "Why did the thieves end up watering Tenali's entire garden all night?", back: "Trying desperately to bail the deep well completely dry so they could reach the bottom!" },
      { front: "In which modern state lies Tenali, birthplace of Tenali Ramakrishna?", back: "Andhra Pradesh!" }
    ],
    readingMinutes: 3,
    quiz: [
      { q: "What did Tenali Rama drop down his backyard well to trick eavesdropping thieves?", options: ["Real gold", "Heavy rocks wrapped in an old trunk", "Mangoes", "Lanterns"], answerIdx: 1, explanation: "A box of heavy rocks made thieves assume treasure sank below." },
      { q: "What helpful chore did the greedy thieves accidentally complete all night?", options: ["Built a fence", "Watered Tenali's dry orchard trees", "Painted his roof", "Cooked breakfast"], answerIdx: 1, explanation: "Bailing endless buckets from the well irrigated all his thirsty garden beds." },
      { q: "Where is Tenali town located?", options: ["Andhra Pradesh", "Uttarakhand", "Assam", "Rajasthan"], answerIdx: 0, explanation: "Tenali is a historic town in Andhra Pradesh." }
    ]
  },
  {
    id: "kids-hist-jataka-banyan-deer",
    slug: "jataka-tale-golden-banyan-deer-compassion",
    title: "The Golden Banyan Deer: How Compassion Protected an Entire Forest Herd",
    hindiTitle: "जातक कथा: दयालु स्वर्ण मृग जिसने अपनी करुणा से पूरे जंगल के जीवों को बचाया",
    subject: "indian_history",
    ageGroup: "6-9",
    coverImage: "/assets/kids/wildlife_nature.jpg",
    summary: "Read this compassionate ancient Jataka story where brave King Banyan steps up for a gentle mother deer — touching a King's heart forever.",
    hindiSummary: "प्राचीन जातक कथा पढ़ें जहाँ दयालु मृगराज के बलिदान और करुणा ने राजा का मन बदल दिया और जंगल सुरक्षित हो गया।",
    p1: "In ancient Banaras woodlands lived graceful Nyagrodha — the Golden Banyan Deer — leader of a peaceful herd of spotted deer beside mossy forest streams. When the local King began hunting relentlessly, gentle Banyan negotiated a quiet pact so terrified mothers wouldn't lose fawns randomly: one volunteer deer per day.",
    p2: "Months later, the lot sadly fell upon a mother doe carrying a newborn baby fawn! Kneeling calmly in tears before Banyan Deer, she begged only for two days until her baby could nibble green grass safely alone. Deeply moved, King Banyan stepped up HIMSELF onto the royal grass! Astounded seeing the noble golden leader ready to shield a stranger mother, the King dropped his bow forever, granting full sanctuary and safety to every deer, squirrel, and songbird across all forests!",
    p3: "Explorer Takeaway: Kindness towards gentler beings — stray dogs, injured birds, and shy classmates — transforms cruel bullies into protectors!",
    funFacts: [
      "Carved stone scenes of the Banyan Deer Jataka appear on ancient 2,100-year-old railings of Bharhut & Sanchi Stupas!",
      "India's Wildlife Protection Laws trace cultural roots straight back to ancient ahimsa & sanctuary tales like this!",
      "Jataka stories hold over 540 moral tales celebrated across Asia."
    ],
    flashcards: [
      { front: "Why did noble Banyan Deer offer his own life in place of a young mother doe?", back: "Out of selfless compassion so her tiny fawn could grow safely!" },
      { front: "How did the King react seeing Banyan Deer step forward to protect the mother?", back: "He was humbled, laid down his bow, and declared total wildlife safety across his kingdom!" },
      { front: "On which famous ancient Indian monument are Jataka stories carved in stone?", back: "Sanchi Stupa (Madhya Pradesh) and Bharhut Stupa railings!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "Why did Banyan Deer step forward in place of the frightened mother doe?", options: ["Selfless compassion for her newborn fawn", "He lost a race", "He wanted silver", "He disliked forests"], answerIdx: 0, explanation: "He stepped up out of deep kindness so the baby fawn wouldn't lose its mother." },
      { q: "What did the touched King promise after seeing Banyan Deer's kindness?", options: ["Complete wildlife protection across all woods", "Higher taxes", "Cutting trees", "More cages"], answerIdx: 0, explanation: "Moved by the deer's nobility, the King ended forest hunting permanently." },
      { q: "From which classic ancient collection does this kindness story originate?", options: ["Jataka Tales", "Roman Myths", "Viking Sagas", "Greek Legends"], answerIdx: 0, explanation: "This belongs to the traditional Buddhist Jataka Tales." }
    ]
  },

  // GEOGRAPHY & WILDLIFE ATLAS (First 10 of 21)
  {
    id: "kids-geo-himalayas-everest",
    slug: "himalayas-kanchenjunga-roof-world-asia-water",
    title: "Sky-High Sentinels: Kanchenjunga, Himalayan Glaciers & India's Water Tower",
    hindiTitle: "हिमालय और कंचनजंगा: आसमान छूते बर्फीले पहाड़ और भारत के मीठे पानी का भंडार",
    subject: "geography_atlas",
    ageGroup: "6-9",
    coverImage: "/assets/kids/wildlife_nature.jpg",
    summary: "Climb above misty pine forests to Sikkim's 8,586-metre Kanchenjunga and discover why the Himalayas shield India's monsoon rains!",
    hindiSummary: "सिक्किम की कंचनजंगा चोटी और हिमालय पर्वत की सैर करें और जानें कि हिमालय भारत की जलवायु की रक्षा कैसे करता है।",
    p1: "Stretching 2,400 kilometres like a sparkling snowy crown across northern India sit the mighty Himalayas — meaning 'Abode of Snow' in Sanskrit! Rising proudly in Sikkim on India's northeast border stands Mount Kanchenjunga (8,586 metres), the third-highest peak on Earth and the tallest mountain lying inside India's borders!",
    p2: "Beyond breathtaking views, the Himalayas act like two giant superpowers for India! First, their towering 8-kilometre ice walls block freezing Siberian winds from turning northern plains into icy tundra! Second, they catch warm monsoon rain clouds racing north from the Indian Ocean, storing millions of tonnes of frozen white glaciers (like Gangotri and Siachen) that slowly melt all summer to feed Ganga, Yamuna, Indus, and Brahmaputra!",
    p3: "Explorer Takeaway: Protecting Himalayan glaciers from litter and warming ensures millions of thirsty farms keep flowing clean all year!",
    funFacts: [
      "Surprisingly, marine fossil seashells are found high up on Himalayan rocks — proving those peaks once sat beneath an ancient ocean!",
      "Red pandas, snow leopards, and golden eagles thrive among quiet Himalayan rhododendron slopes!",
      "Mt. Everest sits on the Nepal-Tibet border (8,848.86 m), while Kanchenjunga watches over Sikkim (8,586 m)!"
    ],
    flashcards: [
      { front: "What does the Sanskrit name 'Hima + Alaya' (Himalaya) mean?", back: "'Abode of Snow'!" },
      { front: "Which towering 8,586-metre peak in Sikkim is India's highest Himalayan summit?", back: "Mount Kanchenjunga — third highest mountain on Planet Earth!" },
      { front: "How do Himalayan mountains protect India's weather and rivers?", back: "They block freezing Central Asian winds AND trap monsoon clouds to feed snow glaciers!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "In which Indian state does towering Mount Kanchenjunga stand?", options: ["Sikkim", "Gujarat", "Kerala", "Goa"], answerIdx: 0, explanation: "Mount Kanchenjunga sits in Sikkim along the India-Nepal border." },
      { q: "Why do scientists occasionally find ancient ocean seashells inside high Himalayan rocks?", options: ["Giants carried them", "The region rose from an ancient seafloor millions of years ago", "Birds dropped pearls", "Volcanoes painted shells"], answerIdx: 1, explanation: "The Himalayas folded up from the ancient Tethys seabed." },
      { q: "What vital everyday role do Himalayan glaciers play during hot dry summers?", options: ["Release steady snowmelt feeding perennial northern rivers", "Stop clouds", "Create desert dunes", "Heat ocean tides"], answerIdx: 0, explanation: "Glaciers slowly release fresh meltwater into Ganga, Yamuna, and Indus tributaries." }
    ]
  },
  {
    id: "kids-geo-thar-desert",
    slug: "thar-great-indian-desert-jaisalmer-camel-adaptations",
    title: "Golden Dunes: Clever Creatures & Stepwells of Rajasthan's Thar Desert",
    hindiTitle: "सुनहरा थार मरुस्थल: रेगिस्तान में ऊंट, खेजड़ी और टांका जल-संरक्षण का विज्ञान",
    subject: "geography_atlas",
    ageGroup: "6-9",
    coverImage: "/assets/kids/atlas.jpg",
    summary: "Ride across Jaisalmer's singing golden sands to learn how camels, Great Indian Bustards, and Khejri trees thrive on tiny drops of rain.",
    hindiSummary: "जैसलमेर के थार रेगिस्तान में ऊंट की अनूठी बनावट, खेजड़ी के पेड़ और बारिश की हर बूंद सहेजने की परंपरा जानें।",
    p1: "Welcome to western Rajasthan's dazzling Thar — the Great Indian Desert, stretching towards Rann of Kutch and dotted with golden forts like Jaisalmer ('Sonar Quila')! Though summer afternoons bake sandy dunes past 45 degrees Celsius, cool starry desert nights can drop crisp and chilly because sand holds zero water to store heat.",
    p2: "How do animals survive cleanly on scant rainfall? Meet the Camel — 'Ship of the Desert' — rocking broad padded feet that don't sink in soft dunes, double-long eyelashes blocking sandstorms, and a fatty hump storing energy for days! Meanwhile Rajasthan's sacred Khejri tree sinks deep thirsty roots, sheltering blackbucks, desert foxes, and families using clever underground rainwater tanks called 'Tankas'!",
    p3: "Explorer Takeaway: Desert elders in India invented rooftop rainwater harvesting centuries ago — every drop counts!",
    funFacts: [
      "Contrary to myth, a camel's hump stores fat energy — NOT liquid water!",
      "Rajasthan's Bishnoi community famously guards Khejri trees and blackbucks as sacred family!",
      "Bhadla Solar Park right in sunny Jodhpur district ranks among Earth's giant clean solar electricity parks!"
    ],
    flashcards: [
      { front: "What does a camel's famous back hump actually store?", back: "Rich fat energy reserves — NOT sloshing water!" },
      { front: "Why do desert camels have wide spongy footpads and double eyelashes?", back: "Broad pads stop sinking into sand while extra-long lashes shield eyes from dust storms!" },
      { front: "What is an underground desert rainwater cistern in western Rajasthan called?", back: "A 'Tanka' or 'Kund' — storing sparkling cool monsoon drops all year!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "What is stored inside a desert camel's hump?", options: ["Fat energy reserves", "Ice cubes", "Ocean saltwater", "Green leaves"], answerIdx: 0, explanation: "Camel humps store fat that supplies energy and metabolic water over long journeys." },
      { q: "Which Indian state holds most of the Great Indian Thar Desert?", options: ["Rajasthan", "West Bengal", "Assam", "Tamil Nadu"], answerIdx: 0, explanation: "The Thar Desert spans western Rajasthan and parts of Gujarat, Punjab & Haryana." },
      { q: "Which golden Rajasthan hill fort shines at twilight like yellow sandstone gold?", options: ["Jaisalmer Fort (Sonar Quila)", "Red Fort", "Golconda", "Bekal Fort"], answerIdx: 0, explanation: "Jaisalmer Fort built of yellow sandstone is called Sonar Quila." }
    ]
  },
  {
    id: "kids-geo-andaman-coral",
    slug: "andaman-nicobar-emerald-islands-corals-cellular-jail",
    title: "Emerald Bay: Coral Kingdoms & Heroes of the Andaman & Nicobar Islands",
    hindiTitle: "बंगाल की खाड़ी के मोती: अंडमान-निकोबार के मूंगे (Coral Reefs) और स्वराज द्वीप",
    subject: "geography_atlas",
    ageGroup: "10-14",
    coverImage: "/assets/kids/ocean_discovery.jpg",
    summary: "Sail across 572 lush islands from Swaraj Dweep beaches to glowing coral gardens and learn why coral reefs are living ocean rainforests!",
    hindiSummary: "जानें अंडमान-निकोबार के 572 द्वीप, वहां के जीवंत मूंगा चट्टान (कोरल रीफ) और स्वतंत्रता संग्राम से जुड़ा गौरवशाली इतिहास।",
    p1: "Far southeast across the sparkling Bay of Bengal floats a dazzling green necklace of 572 islands — India's Andaman and Nicobar Islands! Did you know Port Blair (Sri Vijaya Puram) sits closer to Myanmar and Indonesia than to mainland Chennai? Lush tropical rainforests drape emerald hills straight down to powdery white beaches.",
    p2: "Dip a clear glass mask beneath Radhanagar or Jolly Buoy waves and a rainbow city explodes before your eyes! Corals look like colourful underwater rocks, yet they are actually LIVING colonies of tiny soft sea animals (Polyps) sharing sunny limestone reefs with clownfish, parrotfish, and endangered Dugongs ('sea cows')! On land, historic Cellular Jail stands solemnly honouring brave Indian freedom fighters!",
    p3: "Explorer Takeaway: Coral reefs shield coasts from cyclones and shelter 25% of all ocean fish — never step on or break living corals when swimming!",
    funFacts: [
      "Corals aren't stones or plants — they are tiny living marine animals sharing homes with colourful algae!",
      "India's southernmost geographical point — Indira Point — lies at Great Nicobar Island!",
      "Swaraj Dweep (Havelock Island) and Shaheed Dweep honour India's freedom heritage!"
    ],
    flashcards: [
      { front: "Are coral reefs rocks, plants, or living animals?", back: "Living colonies of tiny marine animals called Coral Polyps!" },
      { front: "Where is Indira Point — the southernmost tip of all India (including islands)?", back: "Great Nicobar Island in the Andaman & Nicobar archipelago!" },
      { front: "What gentle endangered vegetarian marine mammal lives near Andaman seagrass beds?", back: "The Dugong (gentle Sea Cow) — also Tamil Nadu & Andaman's treasured marine gem!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "What kind of living organisms build underwater coral reefs?", options: ["Coral Polyps (tiny marine animals)", "Oak trees", "Freshwater crabs", "Starfish bones"], answerIdx: 0, explanation: "Reef-building coral polyps secrete protective limestone skeletons." },
      { q: "Where is India's southernmost point, Indira Point, situated?", options: ["Kanyakumari", "Great Nicobar Island", "Mumbai", "Daman"], answerIdx: 1, explanation: "Indira Point on Great Nicobar sits at 6°45'N latitude, south of Kanyakumari." },
      { q: "Which ocean/bay surrounds the Andaman & Nicobar Islands?", options: ["Bay of Bengal & Andaman Sea", "Arabian Sea", "Arctic Ocean", "Red Sea"], answerIdx: 0, explanation: "Andaman & Nicobar islands lie between the Bay of Bengal and Andaman Sea." }
    ]
  },
  {
    id: "kids-geo-living-root-bridges",
    slug: "meghalaya-living-root-bridges-khasi-engineering",
    title: "Growing Bridges! How Meghalaya's Villagers Weave Living Tree Roots Across Monsoon Rivers",
    hindiTitle: "जीवित जड़ों के पुल: मेघालय में पेड़ों की जड़ों से बने अनोखे प्राकृतिक पुल",
    subject: "geography_atlas",
    ageGroup: "10-14",
    coverImage: "/assets/kids/wildlife_nature.jpg",
    summary: "Walk carefully across Jingkieng Jri — 200-year-old bridges grown patiently from rubber-fig aerial roots in the rainiest hills on Earth!",
    hindiSummary: "मेघालय की खासी पहाड़ियों में रबर के पेड़ों की जड़ों को गूंथकर बनाए गए सैकड़ों साल पुराने मजबूत पुलों का अजूबा देखें।",
    p1: "In Meghalaya's misty green hills around Cherrapunji (Sohra) and Mawsynram — the wettest places on Planet Earth — monsoon rivers roar fast and wide every summer! Ordinary bamboo or wooden bridges rot swiftly in constant rain, and steel rusts. So centuries ago, Khasi and Jaintia elders asked nature a brilliant question: 'Why build dead bridges when living trees get STRONGER every rainy season?'",
    p2: "Guiding supple aerial roots of the Indian Rubber Fig tree (Ficus elastica) gently inside hollowed betel-nut trunks across rushing streams, villagers patiently braid new roots for 15 to 30 years until a sturdy green walkway weaves solid above roaring waterfalls! The older a 'Jingkieng Jri' Living Root Bridge gets, the thicker and stronger its living wood grows — carrying dozens of villagers safely for over 300 years!",
    p3: "Explorer Takeaway: True sustainability works WITH nature's patience rather than fighting against forests!",
    funFacts: [
      "Famous Umshiang Double-Decker Living Root Bridge in Nongriat, Meghalaya climbs two graceful tiers right above a turquoise pool!",
      "Mawsynram & Sohra in Meghalaya receive the highest average annual rainfall anywhere on Earth!",
      "Unlike dead timber, Living Root Bridges literally heal themselves and gain strength every decade!"
    ],
    flashcards: [
      { front: "Which tree's aerial roots weave Meghalaya's Living Root Bridges?", back: "Ficus elastica (Indian Rubber Fig Tree)!" },
      { front: "What makes Living Root Bridges superior to ordinary bamboo bridges in Meghalaya's heavy rain?", back: "They NEVER rot — living roots thicken and grow STRONGER every rainy monsoon!" },
      { front: "What are these woven bridges called in the Khasi language?", back: "'Jingkieng Jri' — celebrated across Nongriat and Mawlynnong!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "In which northeastern Indian state are Living Root Bridges (Jingkieng Jri) grown?", options: ["Meghalaya", "Punjab", "Goa", "Rajasthan"], answerIdx: 0, explanation: "Khasi and Jaintia communities in Meghalaya cultivate living root bridges." },
      { q: "Which tree grows the strong aerial roots used to weave these bridges?", options: ["Banyan pine", "Ficus elastica (Rubber Fig)", "Coconut palm", "Mango"], answerIdx: 1, explanation: "Supple aerial roots of Ficus elastica intertwine across streams." },
      { q: "What extraordinary advantage do living root bridges have over bamboo bridges?", options: ["They grow stronger with age instead of rotting in rain", "They fly away", "They freeze water", "They cost steel"], answerIdx: 0, explanation: "Because they stay alive, root bridges strengthen decade after decade." }
    ]
  },
  {
    id: "kids-geo-gir-lions",
    slug: "gir-forest-asiatic-lion-conservation-gujarat",
    title: "Roar of Sasan Gir: Saving the Last Wild Asiatic Lions in Gujarat",
    hindiTitle: "सासन गिर के बब्बर शेर: गुजरात में एशियाई शेरों के संरक्षण की शानदार सफलता",
    subject: "geography_atlas",
    ageGroup: "6-9",
    coverImage: "/assets/kids/wildlife_nature.jpg",
    summary: "Visit Sasan Gir dry-teak forest — the ONLY place on Earth outside Africa where wild lions roam free alongside friendly Maldhari herders!",
    hindiSummary: "जानें दुनिया में अफ्रीका के बाहर केवल गुजरात के गिर जंगल में ही जंगली बब्बर शेर कैसे रहते हैं और उनकी संख्या कैसे बढ़ी।",
    p1: "Pop quiz! Apart from distant Africa, where on the entire planet can you hear a wild lion's thunderous morning roar echoing through green forest trees? Only ONE home left on Earth: Gujarat's Sasan Gir National Park on the Saurashtra peninsula!",
    p2: "A century ago, over-hunting left fewer than twenty wild Asiatic Lions clinging to survival! Thanks to early protection by Junagadh rulers, tireless Gujarat forest rangers, and peaceful coexistence with local Maldhari pastoral families, Gir's proud lions bounced all the way back to nearly 700 wild individuals today! Spot how Asiatic Lions look slightly distinct too: a neat belly fold of skin running under their tummy and slightly shorter manes showing crisp round ears.",
    p3: "Explorer Takeaway: Community kindness and wildlife corridors turn shrinking habitats into thriving sanctuaries!",
    funFacts: [
      "Sasan Gir in Gujarat is the ONLY wild home of the Asiatic Lion anywhere on Planet Earth!",
      "Wildlife censuses show wild lion counts rebounding safely above 670 lions across Gir and Saurashtra!",
      "Unlike solitary Bengal tigers, lions live and hunt together in friendly family groups called Prides!"
    ],
    flashcards: [
      { front: "Where is the ONLY wild habitat of the Asiatic Lion left on Earth?", back: "Gir National Park & Sanctuary (Sasan Gir) in Gujarat!" },
      { front: "What is a social family group of lions called?", back: "A Pride!" },
      { front: "What physical clue helps spot an Asiatic Lion compared to an African Lion?", back: "A distinct longitudinal fold of skin running along its belly and slightly sparser mane showing ears!" }
    ],
    readingMinutes: 3,
    quiz: [
      { q: "Which Indian national park is the only wild home of the Asiatic Lion?", options: ["Jim Corbett (Uttarakhand)", "Sasan Gir (Gujarat)", "Sundarbans (Bengal)", "Silent Valley (Kerala)"], answerIdx: 1, explanation: "Sasan Gir in Gujarat protects the world's sole wild population of Asiatic Lions." },
      { q: "What is a family group of lions living together called?", options: ["A Herd", "A Pride", "A Flock", "A Pod"], answerIdx: 1, explanation: "Lions uniquely live in cooperative social prides." },
      { q: "Roughly how many wild Asiatic Lions roam Saurashtra today thanks to conservation?", options: ["Under 10", "Nearly 700 lions", "50,000", "Zero"], answerIdx: 1, explanation: "Conservation raised numbers from barely a score to ~674+." }
    ]
  },
  {
    id: "kids-geo-snow-leopard",
    slug: "snow-leopard-ladakh-ghost-of-mountains",
    title: "Ghost of the Himalayas: How the Shy Snow Leopard Rules Freezing Mountain Cliffs",
    hindiTitle: "पहाड़ों का अदृश्य रक्षक: लद्दाख और हिमाचल के बर्फीले तेंदुए (Snow Leopard) का जीवन",
    subject: "geography_atlas",
    ageGroup: "10-14",
    coverImage: "/assets/kids/wildlife_nature.jpg",
    summary: "Track pale grey pawprints above 4,000 metres in Hemis National Park & Spiti Valley to discover nature's smartest cold-weather survival gear!",
    hindiSummary: "लद्दाख के हेमिस नेशनल पार्क और स्पीति की बर्फीली चट्टानों में रहने वाले दुर्लभ स्नो लेपर्ड की अनोखी खूबियाँ जानें।",
    p1: "High above leafy pine forests at 4,000 metres in snowy Ladakh, Spiti Valley, and Arunachal peaks, wind bites sharp and rock turns silver-grey. Blending right into icy ledges so invisibly that mountaineers call it the 'Ghost of the Mountains' glides India's shy Snow Leopard!",
    p2: "Every single body part of this quiet climber acts like winter mountaineering gear! Massive fur-lined paws act like wide snowshoes spreading weight over soft powder. Its thick plush tail nearly equals its whole body length — steering balance during 15-metre cliff leaps AND wrapping snugly like a warm fur scarf around its nose while sleeping in sub-zero blizzards! And protecting blue sheep ('Bharal') keeps this majestic apex cat healthy.",
    p3: "Explorer Takeaway: India's Hemis National Park (Ladakh) is celebrated worldwide as the Snow Leopard Capital!",
    funFacts: [
      "Snow leopards CANNOT roar like lions — instead they purr, puff ('chuff'), and call gently across ridges!",
      "Their super-fluffy metre-long tail doubles as a balancing rudder AND a warm winter blanket!",
      "India's largest national park — Hemis National Park in Ladakh — leads global snow leopard research!"
    ],
    flashcards: [
      { front: "Why do hikers call the Snow Leopard the 'Ghost of the Mountains'?", back: "Its pale grey rosette coat blends seamlessly into snowy granite boulders at high altitude!" },
      { front: "What surprising winter trick does a Snow Leopard do with its giant fluffy tail?", back: "Wraps it warmly across its face and nose like a fur muffler while sleeping!" },
      { front: "Which National Park in Ladakh is famous globally as India's Snow Leopard capital?", back: "Hemis National Park in Ladakh!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "Which Indian national park in Ladakh is famous as the 'Snow Leopard Capital'?", options: ["Hemis National Park", "Ranthambore", "Bandipur", "Chilika"], answerIdx: 0, explanation: "Hemis National Park in Ladakh holds high densities of wild snow leopards." },
      { q: "What sound can a Snow Leopard NOT make unlike lions and tigers?", options: ["Purr", "Roar loudly", "Hiss", "Chuff"], answerIdx: 1, explanation: "Snow leopards lack the vocal anatomy needed for a true lion-like roar." },
      { q: "How do snow leopards use their thick long tails during freezing winters?", options: ["Swim lakes", "Balance leaps & wrap warmly over their face", "Dig deep caves", "Sweep pine cones"], answerIdx: 1, explanation: "Their tail aids cliff agility and insulates their nose against icy air." }
    ]
  },
  {
    id: "kids-geo-olive-ridley",
    slug: "olive-ridley-turtles-gahirmatha-odisha-nesting",
    title: "Moonlight March: Millions of Baby Olive Ridley Turtles Hatching on Odisha Shores",
    hindiTitle: "ओडिशा के सागर तट पर चमत्कार: लाखों ऑलिव रिडले कछुओं के नन्हे बच्चों की समुद्र यात्रा",
    subject: "geography_atlas",
    ageGroup: "6-9",
    coverImage: "/assets/kids/ocean_discovery.jpg",
    summary: "Witness 'Arribada' along Gahirmatha & Rushikulya beaches where sea turtles return faithfully to the exact sandy coast where they hatched!",
    hindiSummary: "जानें हर साल ओडिशा के गहिरमाथा और रुशिकुल्या तटों पर लाखों कछुए अंडे देने कैसे आते हैं और नन्हे कछुए सागर की ओर कैसे बढ़ते हैं।",
    p1: "Imagine standing quietly under moonlit stars along Odisha's golden Gahirmatha or Rushikulya beach when suddenly hundreds of thousands of Olive Ridley sea turtles crawl gently out of silver ocean surf together! Scientists call this awe-inspiring mass nesting festival 'Arribada' (Spanish for 'Arrival').",
    p2: "Using rear flippers like neat beach shovels, each mother turtle scoops a flask-shaped pit in dry sand, lays around 100 soft round ping-pong-ball eggs, pats sand smoothly over top, and glides back to sea! Fifty days later, tiny thumb-sized hatchlings scramble out under starry skies — guided naturally toward bright moonlight shimmering on ocean waves! Local kids and fishermen help switch off glaring beach streetlamps during hatching weeks so babies never crawl towards roads by mistake!",
    p3: "Explorer Takeaway: Turning off unnecessary coastal lights during turtle nesting season saves thousands of tiny baby turtles!",
    funFacts: [
      "Gahirmatha Marine Sanctuary in Odisha is the world's largest mass nesting beach for Olive Ridley turtles!",
      "Baby turtles use Earth's magnetic field like an internal compass to navigate oceans and return decades later!",
      "Nest temperature decides hatchling gender gently: warmer sand brings more females, cooler sand more males!"
    ],
    flashcards: [
      { front: "What is the mass nesting gathering of Olive Ridley turtles in Odisha called?", back: "'Arribada' — happening along Gahirmatha, Devi, and Rushikulya beaches!" },
      { front: "How do newborn turtle babies find the ocean at midnight?", back: "They crawl towards the brightest natural horizon — starlight & moonlight glittering over sea waves!" },
      { front: "How can coastal towns protect tiny newly hatched sea turtles?", back: "Keep bright white beachfront lights dimmed during hatching nights and clean plastic off sands!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "Which Indian coastal state hosts the world's largest mass Olive Ridley turtle nesting at Gahirmatha?", options: ["Odisha", "Gujarat", "Punjab", "Bihar"], answerIdx: 0, explanation: "Odisha's Gahirmatha and Rushikulya coasts host giant annual Arribadas." },
      { q: "What word describes thousands of sea turtles nesting together on one beach?", options: ["Monsoon", "Arribada", "Tsunami", "Aurora"], answerIdx: 1, explanation: "Arribada means 'mass arrival' in Spanish." },
      { q: "Why should bright artificial lights near nesting beaches be shaded during hatching nights?", options: ["Turtles like reading", "Bright streetlamps confuse babies away from ocean moonlight", "Sand turns hot", "Crabs bite cables"], answerIdx: 1, explanation: "Hatchlings instinctively follow the brightest horizon — ocean reflection — and streetlights disorient them." }
    ]
  },
  {
    id: "kids-geo-loktak-manipur",
    slug: "loktak-floating-lake-phumdis-sangai-deer-manipur",
    title: "Floating Gardens: Loktak Lake's Bouncing 'Phumdis' & Manipur's Dancing Sangai Deer",
    hindiTitle: "मणिपुर की तैरती झील: लोकटक के 'फुमदी' द्वीप और नाचते हुए संगाई हिरण",
    subject: "geography_atlas",
    ageGroup: "10-14",
    coverImage: "/assets/kids/wildlife_nature.jpg",
    summary: "Step aboard floating sponge-islands in Northeast India's largest freshwater lake — home to the world's ONLY floating national park!",
    hindiSummary: "भारत के एकमात्र तैरते राष्ट्रीय उद्यान 'केबुल लामजाओ' (मणिपुर) और सुंदर संगाई हिरण की अनोखी दुनिया देखें।",
    p1: "Can an entire football-field-sized green island float peacefully atop a crystal blue lake? Yes — welcome to Manipur's enchanting Loktak Lake, the largest freshwater lake in Northeast India! Scattered across Loktak float circular green mats called 'Phumdis' — thick spongy carpets woven tightly from water plants, organic soil, and grass roots!",
    p2: "Local fisherfolk build cozy thatched huts right atop larger phumdis! Even more astonishing sits Keibul Lamjao National Park on Loktak's southern waters — Earth's ONLY Floating National Park! Prancing carefully across gently bouncing phumdi grass lives the rare antlered Sangai — Manipur's beloved 'Dancing Deer' (earning its grace from balancing delicately on springy floating roots)!",
    p3: "Explorer Takeaway: Wetlands act like Earth's natural flood sponges and fish nurseries — keeping Loktak pure protects Manipur's living treasure!",
    funFacts: [
      "Keibul Lamjao National Park on Loktak Lake is the ONLY floating national park anywhere on Earth!",
      "Phumdis look springy underfoot because tangled roots trap helpful gas bubbles making them float effortlessly!",
      "Manipur honours the rare Sangai brow-antlered deer as its beloved State Animal!"
    ],
    flashcards: [
      { front: "What are the thick floating green mats of vegetation on Loktak Lake called?", back: "'Phumdis' — woven naturally from marsh plants, soil, and buoyant roots!" },
      { front: "What makes Keibul Lamjao National Park unique in the entire world?", back: "It is Earth's ONLY Floating National Park!" },
      { front: "Why is Manipur's rare Sangai deer nicknamed the 'Dancing Deer'?", back: "It steps delicately across gently bobbing phumdi islands looking as if dancing!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "In which Indian state does famous Loktak Lake with floating Phumdis lie?", options: ["Manipur", "Kerala", "Sikkim", "Tripura"], answerIdx: 0, explanation: "Loktak Lake and Keibul Lamjao National Park are located in Manipur." },
      { q: "What makes Keibul Lamjao National Park globally one-of-a-kind?", options: ["World's only floating national park", "Coldest polar ice cap", "Deepest sand canyon", "Underground volcano park"], answerIdx: 0, explanation: "Its entire park ecosystem rests atop buoyant phumdi mats." },
      { q: "Which rare endangered animal is known as Manipur's 'Dancing Deer'?", options: ["Sangai deer", "Red panda", "Snow stag", "Nilgai"], answerIdx: 0, explanation: "The brow-antlered Sangai delicately balances over bouncing phumdis." }
    ]
  },
  {
    id: "kids-geo-ganga-dolphin",
    slug: "gangetic-river-dolphin-susu-echolocation-india",
    title: "Meet Susu! Why India's Blind National Aquatic Dolphin 'Sees' With Sound Echoes",
    hindiTitle: "भारत की राष्ट्रीय जलीय जीव 'सूसु': आंखों से नहीं, ध्वनि तरंगों से देखने वाली गंगा डॉल्फिन",
    subject: "geography_atlas",
    ageGroup: "10-14",
    coverImage: "/assets/kids/wildlife_nature.jpg",
    summary: "Say hello to India's National Aquatic Animal — the shy Ganga & Brahmaputra river dolphin that navigates muddy floods using sonar clicks!",
    hindiSummary: "जानें भारत के राष्ट्रीय जलीय जीव 'गंगा डॉल्फिन' की अनोखी इकोलोकेशन शक्ति और नदियों को स्वच्छ रखने में इसका महत्व।",
    p1: "Did you know dolphins don't only splash in salty blue oceans? Living peacefully inside deep swirling freshwater pools of our Ganga, Yamuna, Chambal, and Brahmaputra rivers swims India's own National Aquatic Animal: the shy Gangetic River Dolphin, nicknamed 'Susu' from the soft breathing puff sound it makes surfacing every minute for fresh air!",
    p2: "Over millions of years swimming inside cloudy monsoon river silt, Gangetic Dolphins practically lost lenses in their tiny eyes and became effectively blind! So how do they chase fast fish or dodge sunken logs? Just like submarines and bats, Susu clicks rapid high-pitched underwater whistles and listens closely to tiny echoes bouncing back — building a crisp 3D sound map ('Echolocation')!",
    p3: "Explorer Takeaway: Dolphins only survive in healthy, plastic-free freshwater pools — saving Susu keeps drinking rivers healthy for millions of Indians too!",
    funFacts: [
      "The Gangetic River Dolphin was declared India's official National Aquatic Animal in 2009!",
      "Vikramshila Gangetic Dolphin Sanctuary in Bihar is Asia's premier freshwater dolphin refuge!",
      "It can ONLY live in clean freshwater — making it a living scorecard for Ganga & Brahmaputra river health!"
    ],
    flashcards: [
      { front: "Why do river villages affectionately call the Gangetic Dolphin 'Susu'?", back: "From the gentle puffing sound ('su-su!') it makes breathing air at the river surface!" },
      { front: "How does the virtually blind Ganga River Dolphin hunt cleanly in murky water?", back: "Using Echolocation (natural biological sonar clicks bouncing off riverbanks & fishes)!" },
      { front: "What national honour does the Gangetic River Dolphin hold?", back: "India's official National Aquatic Animal!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "Which sense does India's Gangetic River Dolphin rely on instead of eyesight?", options: ["Echolocation (sound echoes)", "Infrared vision", "Wing flapping", "Static sparks"], answerIdx: 0, explanation: "It emits ultrasonic clicks and reads returning echoes like sonar." },
      { q: "What official national status does the Gangetic River Dolphin hold in India?", options: ["National Aquatic Animal", "National Land Bird", "National Desert Insect", "National Tree"], answerIdx: 0, explanation: "Declared India's National Aquatic Animal in 2009." },
      { q: "In which eastern Indian state is the famed Vikramshila Gangetic Dolphin Sanctuary located?", options: ["Bihar", "Goa", "Rajasthan", "Karnataka"], answerIdx: 0, explanation: "Located along the Ganga near Bhagalpur in Bihar." }
    ]
  },
  {
    id: "kids-geo-lonar-crater",
    slug: "lonar-crater-lake-maharashtra-meteorite-space-rock",
    title: "When Space Kissed Maharashtra: The Sparkling Emerald Mystery of Lonar Crater Lake",
    hindiTitle: "जब अंतरिक्ष से गिरा उल्कापिंड: महाराष्ट्र की अनोखी 'लोनार झील' का रहस्य",
    subject: "geography_atlas",
    ageGroup: "10-14",
    coverImage: "/assets/kids/atlas.jpg",
    summary: "Peer over a giant 1.8-km circular bowl carved by a hyper-speed space asteroid 50,000 years ago — and see why flamingos love its twin-water lake!",
    hindiSummary: "जानें 50,000 साल पहले अंतरिक्ष से गिरे विशाल उल्कापिंड ने महाराष्ट्र के बुलढाणा में कैसे रहस्यमयी लोनार क्रेटर झील बनाई।",
    p1: "Hop onto a viewing ridge in Buldhana district, Maharashtra, and stare in wonder at a near-perfect circular bowl plunging 150 metres deep — nearly two kilometres wide and brimming with calm emerald green water! This isn't an ordinary pond or old volcano: around 50,000 years ago, a blazing space meteorite hurtled down at 90,000 kilometres per hour and blasted cleanly into hard volcanic Deccan basalt rock!",
    p2: "Lonar Lake is so scientifically rare — Earth's ONLY known hyper-velocity impact crater in basaltic rock — that NASA & ISRO geologists study its rock minerals to understand craters on our Moon and Mars! Even stranger: Lonar holds TWO distinct layers inside ONE lake — salty alkaline water down low and neutral mild water along shallow edges where tiny pink spirulina microbes and rosy flamingos gather!",
    p3: "Explorer Takeaway: You don't need a rocket ship to examine an asteroid impact — Maharashtra's Lonar Ramsar wetland lets students walk inside real cosmic history!",
    funFacts: [
      "Lonar Lake is the ONLY confirmed hyper-velocity meteorite impact crater carved in volcanic basalt rock anywhere on Earth!",
      "In 2020, harmless microscopic salt-loving Haloarchaea briefly painted Lonar's surface astonishing bubblegum pink!",
      "Compasses behave slightly oddly near magnetic shock-altered basalt boulders right inside Lonar crater!"
    ],
    flashcards: [
      { front: "What cosmic event blasted Lonar Crater Lake in Maharashtra ~50,000 years ago?", back: "A hyper-speed space meteorite impact smashing straight into basaltic Deccan bedrock!" },
      { front: "Why do ISRO & planetary scientists study Lonar Lake's rocks?", back: "It is Earth's only basalt meteorite crater — just like impact craters found on Mars and the Moon!" },
      { front: "What made Lonar Lake briefly turn striking pink in 2020?", back: "Natural salt-loving microorganisms (Haloarchaea) blooming in concentrated sunny water!" }
    ],
    readingMinutes: 4,
    quiz: [
      { q: "What created Maharashtra's giant circular Lonar Crater Lake?", options: ["Ancient human diggers", "A high-speed meteorite impact from space", "A melting iceberg", "A river whirlpool"], answerIdx: 1, explanation: "A massive meteorite struck volcanic basalt rock ~50,000 years ago." },
      { q: "Why is Lonar Crater uniquely valuable to Mars and Moon researchers?", options: ["Only basalt impact crater on Earth", "Always frozen", "Full of submarines", "Deepest ocean trench"], answerIdx: 0, explanation: "Its basalt composition mirrors crater terrains on Mars and the Moon." },
      { q: "What natural tiny lifeforms occasionally give Lonar Lake a reddish-pink hue?", options: ["Salt-loving microbes (Haloarchaea)", "Red autumn oak leaves", "Crushed bricks", "Coral skeletons"], answerIdx: 0, explanation: "Halophilic archaea pigments flare when salinity rises in dry summer heat." }
    ]
  },
];
