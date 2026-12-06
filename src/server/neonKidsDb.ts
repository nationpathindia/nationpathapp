import crypto from "node:crypto";
import { Pool } from "pg";
import type { KidsFlashcard, KidsLessonModule, KidsQuizQuestion } from "../shared/types";
import { EXTRA_KIDS_STORIES } from "./kidsStoriesCatalog";

const SUBJECT_COVER_MAP: Record<KidsLessonModule["subject"], string> = {
  space_science: "/assets/kids/space.jpg",
  civics_constitution: "/assets/kids/civics.jpg",
  geography_atlas: "/assets/kids/atlas.jpg",
  vedic_math: "/assets/kids/maths.jpg",
  indian_history: "/assets/kids/history.jpg",
};

export function defaultCoverForSubject(subject: KidsLessonModule["subject"]): string {
  return SUBJECT_COVER_MAP[subject] || "/assets/kids/space.jpg";
}

const CORE_HERO_MODULES: KidsLessonModule[] = [
  {
    id: "kids-isro-chandrayaan",
    slug: "isro-space-explorers-chandrayaan-aditya",
    title: "ISRO Space Explorers: From Aryabhata to Chandrayaan-3",
    hindiTitle: "इसरो अंतरिक्ष खोजकर्ता: आर्यभट्ट से चंद्रयान-3 और आदित्य-एल1 तक",
    subject: "space_science",
    ageGroup: "10-14",
    coverImage: "/assets/kids/space_planets.jpg",
    summary:
      "Discover how India became the first nation to land near the Moon's South Pole and launched Aditya-L1 to study the Sun.",
    hindiSummary:
      "जानिए कैसे भारत चंद्रमा के दक्षिणी ध्रुव के पास उतरने वाला पहला देश बना और सूर्य के अध्ययन के लिए आदित्य-एल1 मिशन भेजा।",
    content:
      "India's space journey began in 1962 under Dr. Vikram Sarabhai, when rocket parts were famously transported on bicycles in Thumba, Kerala. In 1975, India launched its first satellite, Aryabhata, named after the ancient Indian mathematician and astronomer.\n\nIn August 2023, ISRO made world history with Chandrayaan-3. Its Vikram lander and Pragyan rover touched down softly near the lunar South Pole — a shadowed region where scientists study frozen water ice inside deep craters. Shortly after, India launched Aditya-L1 to a special orbital balance point called Lagrange Point 1, located 1.5 million kilometres from Earth, to watch solar storms without eclipses.\n\nNext on ISRO's horizon is Gaganyaan, India's first human spaceflight mission engineered in Bengaluru and Sriharikota.",
    funFacts: [
      "Chandrayaan-3's landing spot near the lunar South Pole was officially named Shiv Shakti Point.",
      "Pragyan rover carries a laser instrument called LIBS that confirmed traces of sulphur on the Moon.",
      "Sriharikota's Satish Dhawan Space Centre sits on an island along Andhra Pradesh's coast because launching eastward gets an extra speed boost from Earth's rotation.",
    ],
    flashcards: [
      {
        front: "Where did Chandrayaan-3's Vikram lander touch down on 23 August 2023?",
        back: "Near the lunar South Pole — officially named Shiv Shakti Point, making India the first country to soft-land there.",
      },
      {
        front: "Why is India's solar observatory stationed at Lagrange Point 1 (L1)?",
        back: "At 1.5 million km from Earth, L1 balances Sun and Earth gravity so Aditya-L1 watches the Sun 24x7 without any eclipse!",
      },
      {
        front: "Who is celebrated as the Father of India's Space Programme?",
        back: "Dr. Vikram Sarabhai, who founded INCOSPAR in 1962 in Thumba, Kerala — which later grew into ISRO.",
      },
    ],
    readingMinutes: 4,
    isFeatured: true,
    publishedAt: "2025-02-10T09:00:00.000Z",
    quiz: [
      {
        id: "q-isro-1",
        question: "What was the name of the robotic rover carried inside Chandrayaan-3's Vikram lander?",
        options: ["Vikram", "Pragyan", "Aditya", "Aryabhata"],
        correctIndex: 1,
        explanation: "Pragyan (meaning 'wisdom' in Sanskrit) rolled down from the Vikram lander to explore the Moon's surface.",
      },
      {
        id: "q-isro-2",
        question: "What star does India's Aditya-L1 space observatory study continuously?",
        options: ["The Moon", "Mars", "The Sun", "Jupiter"],
        correctIndex: 2,
        explanation: "Aditya means 'Sun' in Sanskrit; Aditya-L1 orbits Lagrange Point 1 to monitor solar activity.",
      },
      {
        id: "q-isro-3",
        question: "Who is widely honoured as the founding father of the Indian space programme?",
        options: ["Dr. Vikram Sarabhai", "Dr. C.V. Raman", "Srinivasa Ramanujan", "Jagadish Chandra Bose"],
        correctIndex: 0,
        explanation: "Dr. Vikram Sarabhai established INCOSPAR in 1962, which later became ISRO.",
      },
    ],
  },
  {
    id: "kids-civics-constitution",
    slug: "constitution-young-citizens-rights-duties",
    title: "Our Constitution: How India's Democracy Works for Young Citizens",
    hindiTitle: "हमारा संविधान: युवा नागरिकों के अधिकार, कर्तव्य और लोकतंत्र",
    subject: "civics_constitution",
    ageGroup: "10-14",
    coverImage: "/assets/kids/civics.jpg",
    summary:
      "Learn why January 26 is Republic Day, what the Preamble promises every citizen, and how Parliament makes laws.",
    hindiSummary:
      "समझें कि 26 जनवरी को गणतंत्र दिवस क्यों मनाया जाता है, प्रस्तावना हर नागरिक को क्या गारंटी देती है और संसद कानून कैसे बनाती है।",
    content:
      "On 26 November 1949, the Constituent Assembly led by Drafting Committee Chairman Dr. B.R. Ambedkar adopted the Constitution of India — the longest written constitution of any sovereign country in the world. It came into full effect on 26 January 1950, celebrated every year as Republic Day.\n\nThe Preamble opens with the words 'We, the People of India', guaranteeing Justice, Liberty, Equality, and Fraternity. Just as Fundamental Rights protect every citizen's freedom of speech, equality before law, and right to education (Article 21A for ages 6 to 14), Fundamental Duties remind us to protect India's forests, rivers, scientific temper, and public property.\n\nIndia follows a parliamentary system with two Houses in New Delhi — the Lok Sabha (elected directly by voters) and the Rajya Sabha (representing states and Union Territories).",
    funFacts: [
      "The original Constitution of India was handwritten in calligraphy by Prem Behari Narain Raizada in both English and Hindi — not printed!",
      "Artists from Shantiniketan led by Nandalal Bose illustrated the margins of the original manuscript with scenes from Indian history.",
      "Article 21A guarantees free and compulsory education as a Fundamental Right for all children aged 6 to 14.",
    ],
    flashcards: [
      {
        front: "Who handwritten-calligraphed the original Constitution of India in English and Hindi?",
        back: "Master calligrapher Prem Behari Narain Raizada, while Shantiniketan artists led by Nandalal Bose illustrated its pages.",
      },
      {
        front: "What does Article 21A guarantee for young citizens in India?",
        back: "Free and compulsory elementary education as a Fundamental Right for every child aged 6 to 14.",
      },
      {
        front: "Why do we celebrate 26 November as Samvidhan Divas (Constitution Day)?",
        back: "Because the Constituent Assembly formally adopted India's Constitution on 26 November 1949 before it took effect on 26 January 1950.",
      },
    ],
    readingMinutes: 5,
    isFeatured: true,
    publishedAt: "2025-02-08T09:00:00.000Z",
    quiz: [
      {
        id: "q-civ-1",
        question: "Who served as the Chairman of the Drafting Committee of India's Constitution?",
        options: ["Mahatma Gandhi", "Dr. B.R. Ambedkar", "Sardar Vallabhbhai Patel", "Dr. Rajendra Prasad"],
        correctIndex: 1,
        explanation: "Dr. Bhimrao Ramji Ambedkar chaired the Drafting Committee and guided the Constitution through debate and adoption.",
      },
      {
        id: "q-civ-2",
        question: "Which Fundamental Right is covered under Article 21A for children aged 6 to 14?",
        options: ["Right to Vote", "Right to Free and Compulsory Education", "Right to Property", "Right to Passport"],
        correctIndex: 1,
        explanation: "The 86th Constitutional Amendment added Article 21A making elementary education a Fundamental Right.",
      },
      {
        id: "q-civ-3",
        question: "Which date is observed every year as Constitution Day (Samvidhan Divas) in India?",
        options: ["15 August", "2 October", "26 November", "14 November"],
        correctIndex: 2,
        explanation: "The Constituent Assembly adopted the Constitution on 26 November 1949.",
      },
    ],
  },
  {
    id: "kids-geography-rivers",
    slug: "sacred-mighty-rivers-geography-india",
    title: "Atlas Adventure: Mighty Rivers & Mountain Passes of India",
    hindiTitle: "एटलस यात्रा: भारत की पवित्र नदियाँ, पर्वत और अनोखे द्वीप",
    subject: "geography_atlas",
    ageGroup: "6-9",
    coverImage: "/assets/kids/atlas.jpg",
    summary:
      "Trace the journey of the Ganga, Brahmaputra, Godavari, and Narmada from snowy peaks and plateaus to the sea.",
    hindiSummary:
      "हिमालय से लेकर दक्षिण भारत तक गंगा, ब्रह्मपुत्र, गोदावरी और नर्मदा नदियों की रोचक भौगोलिक यात्रा को नक्शे पर जानें।",
    content:
      "India's geography stretches from the towering Himalayas in the north to the warm Indian Ocean at Kanyakumari in the south. Our great rivers carry fresh water, fertile soil, and electricity to hundreds of millions of people.\n\nThe Himalayan rivers — the Ganga, Yamuna, and Brahmaputra — flow all year round because they are fed by both melting mountain glaciers and monsoon rains. Further south, peninsular rivers such as the Godavari (nicknamed Dakshin Ganga), Krishna, and Kaveri flow eastward into the Bay of Bengal.\n\nTwo famous rivers, the Narmada and the Tapi, flow westward through deep rift valleys into the Arabian Sea!",
    funFacts: [
      "Majuli in Assam, sitting in the Brahmaputra River, is the largest inhabited river island in the world.",
      "Unlike most peninsular rivers that flow east, the Narmada flows west into the Arabian Sea.",
      "Where the Ganga and Brahmaputra meet the Bay of Bengal lies the Sundarbans — the world's largest mangrove forest and home to the Royal Bengal Tiger.",
    ],
    flashcards: [
      {
        front: "Which two major Indian rivers flow westward into the Arabian Sea?",
        back: "The Narmada and the Tapi! They travel west through rocky rift valleys instead of flowing east.",
      },
      {
        front: "Where is Majuli, the world's largest inhabited river island?",
        back: "In Assam, surrounded by the mighty waters of the Brahmaputra River.",
      },
      {
        front: "Which river is called 'Dakshin Ganga' (Ganga of the South)?",
        back: "The Godavari River — at 1,465 km, it is India's longest peninsular river.",
      },
    ],
    readingMinutes: 3,
    isFeatured: false,
    publishedAt: "2025-02-05T09:00:00.000Z",
    quiz: [
      {
        id: "q-geo-1",
        question: "Which Indian river is affectionately known as 'Dakshin Ganga' (Ganga of the South)?",
        options: ["Kaveri", "Godavari", "Narmada", "Mahanadi"],
        correctIndex: 1,
        explanation: "At 1,465 km, the Godavari is the longest river in peninsular India and is called Dakshin Ganga.",
      },
      {
        id: "q-geo-2",
        question: "Which of these major Indian rivers flows westward into the Arabian Sea?",
        options: ["Narmada", "Yamuna", "Ganga", "Krishna"],
        correctIndex: 0,
        explanation: "Both the Narmada and Tapi flow westward through rift valleys into the Arabian Sea.",
      },
      {
        id: "q-geo-3",
        question: "Where is Majuli, the world's largest river island, located?",
        options: ["Kerala", "Gujarat", "Assam", "Rajasthan"],
        correctIndex: 2,
        explanation: "Majuli lies in the Brahmaputra River in the northeastern state of Assam.",
      },
    ],
  },
  {
    id: "kids-vedic-maths",
    slug: "vedic-maths-speed-multiplication-tricks",
    title: "Vedic Maths Lab: Multiply Numbers Ending in 5 in Two Seconds!",
    hindiTitle: "वैदिक गणित लैब: 2 सेकंड में तेज़ गुणा करने के जादुई सूत्र",
    subject: "vedic_math",
    ageGroup: "6-9",
    coverImage: "/assets/kids/maths.jpg",
    summary:
      "Master the Ekadhikena Purvena sutra to square two-digit numbers ending in 5 and multiply near 100 in your head.",
    hindiSummary:
      "'एकाधिकेन पूर्वेण' सूत्र सीखें और बिना कॉपी-पेन के 35×35, 75×75 तथा 11 से गुणा के मज़ेदार ट्रिक्स हल करें।",
    content:
      "Long before pocket calculators existed, Indian scholars built clever mental arithmetic shortcuts. One famous Vedic Maths rule is called 'Ekadhikena Purvena' — meaning 'By one more than the previous one'.\n\nWant to calculate 35 x 35 without paper? Step 1: Take the first digit (3) and multiply it by one more than itself (3 x 4 = 12). Step 2: Always place 25 at the end (since 5 x 5 = 25). Put them together: 1225!\n\nTry 75 x 75 right now: 7 x 8 = 56, attach 25 -> 5625! Once you spot the pattern, you can square any number ending in 5 faster than typing it on a phone.",
    funFacts: [
      "The numeral zero (0) as a full placeholder number was formalised in ancient India by Brahmagupta in 628 CE.",
      "With Ekadhikena Purvena, even 105 x 105 works mentally: 10 x 11 = 110, attach 25 -> 11,025!",
      "Multiplying any 2-digit number like 43 by 11 is easy too: add the digits (4+3=7) and place 7 in the middle -> 473.",
    ],
    flashcards: [
      {
        front: "Mental Challenge: What is 85 x 85 using Ekadhikena Purvena?",
        back: "8 x (8 + 1) = 72, then attach 25 -> 7,225 in two seconds!",
      },
      {
        front: "Quick Trick: How do you multiply 62 x 11 in your head?",
        back: "Add 6 + 2 = 8 and put 8 right in the middle -> 682!",
      },
      {
        front: "Who formalised the arithmetic rules for Zero (0) in 628 CE?",
        back: "Ancient Indian mathematician Brahmagupta in his classic treatise Brahmasphutasiddhanta.",
      },
    ],
    readingMinutes: 3,
    isFeatured: false,
    publishedAt: "2025-02-02T09:00:00.000Z",
    quiz: [
      {
        id: "q-math-1",
        question: "Using the Ekadhikena Purvena trick, what is 65 x 65?",
        options: ["3625", "4225", "4925", "4025"],
        correctIndex: 1,
        explanation: "6 x (6 + 1) = 6 x 7 = 42, and attach 25 -> 4225!",
      },
      {
        id: "q-math-2",
        question: "What is 54 x 11 using the middle-sum shortcut?",
        options: ["584", "594", "604", "554"],
        correctIndex: 1,
        explanation: "Place 5 + 4 = 9 between 5 and 4 to get 594.",
      },
      {
        id: "q-math-3",
        question: "Which ancient Indian mathematician wrote the rules for computing with Zero (0) in 628 CE?",
        options: ["Brahmagupta", "Chanakya", "Kalidasa", "Charaka"],
        correctIndex: 0,
        explanation: "Brahmagupta gave systematic arithmetic rules for zero and negative numbers in the Brahmasphutasiddhanta.",
      },
    ],
  },
  {
    id: "kids-history-harappa",
    slug: "harappa-dholavira-indus-valley-engineers",
    title: "Time Machine: The Smart Cities of Harappa, Lothal & Dholavira",
    hindiTitle: "टाइम मशीन: हड़प्पा, लोथल और धोलावीरा के प्राचीन स्मार्ट शहर",
    subject: "indian_history",
    ageGroup: "10-14",
    coverImage: "/assets/kids/history.jpg",
    summary:
      "Step back 4,500 years to see how Indus Valley cities built covered drains, dockyards, and rainwater reservoirs.",
    hindiSummary:
      "4,500 साल पीछे जाएं और देखें कि सिंधु घाटी के इंजीनियरों ने ढकी हुई नालियां, बंदरगाह और वर्षा जल जलाशय कैसे बनाए थे।",
    content:
      "Nearly 4,500 years ago, long before modern skyscrapers, builders along the Indus and Ghaggar-Hakra rivers created planned cities like Harappa, Mohenjo-daro, Kalibangan, Lothal, and Dholavira (in present-day Gujarat — now a UNESCO World Heritage Site).\n\nStreets crossed each other at neat right angles like a chessboard. Almost every brick house had its own courtyard, bathing room, and covered brick drains running along the street with inspection manholes for cleaning.\n\nIn coastal Lothal, engineers constructed one of the world's earliest tidal dockyards to trade carnelian beads and cotton cloth with Mesopotamia across the Arabian Sea!",
    funFacts: [
      "Every Harappan brick followed the same standard 1 : 2 : 4 ratio across cities separated by hundreds of kilometres.",
      "Dholavira in Kutch survived harsh droughts by carving giant stone rainwater reservoirs inside the city walls.",
      "A 10-character signboard made of milky white gypsum crystals was discovered above the North Gate of Dholavira.",
    ],
    flashcards: [
      {
        front: "Why was the Harappan brick size ratio 1 : 2 : 4 so smart?",
        back: "Thickness : Width : Length = 1 : 2 : 4 allowed strong interlocking walls and clean 90-degree corners across all cities.",
      },
      {
        front: "What remarkable maritime structure did engineers build in Lothal, Gujarat?",
        back: "One of the world's earliest tidal brick dockyards connected to the Gulf of Khambhat for sea trade.",
      },
      {
        front: "How did Dholavira store monsoon rainwater in dry Kutch?",
        back: "With deep rock-cut reservoirs and stone channels capturing every drop of seasonal rain inside the city walls.",
      },
    ],
    readingMinutes: 4,
    isFeatured: false,
    publishedAt: "2025-01-29T09:00:00.000Z",
    quiz: [
      {
        id: "q-hist-1",
        question: "Which Indus Valley site in Gujarat is famous for its ancient tidal brick dockyard?",
        options: ["Ropar", "Lothal", "Banawali", "Rakhigarhi"],
        correctIndex: 1,
        explanation: "Lothal near the Gulf of Khambhat had a large brick-lined tidal dockyard for maritime trade.",
      },
      {
        id: "q-hist-2",
        question: "What was the standard proportion of length, width, and thickness in Harappan baked bricks?",
        options: ["1 : 2 : 4", "1 : 3 : 9", "2 : 2 : 5", "1 : 1 : 2"],
        correctIndex: 0,
        explanation: "Standardized 1 : 2 : 4 ratio bricks allowed clean corners and rapid urban construction.",
      },
      {
        id: "q-hist-3",
        question: "How did the ancient citizens of Dholavira store water in the arid Rann of Kutch?",
        options: ["Plastic tanks", "Rock-cut rainwater reservoirs & stepwells", "Icebergs", "Pipelines from Delhi"],
        correctIndex: 1,
        explanation: "Dholavira featured an extraordinary network of stone channels and deep rock-cut rainwater reservoirs.",
      },
    ],
  },
  {
    id: "kids-science-tigers-solar",
    slug: "clean-energy-project-tiger-conservation-india",
    title: "Green India Lab: Solar Parks, Cheetahs & Saving the Bengal Tiger",
    hindiTitle: "हरित भारत लैब: सोलर पार्क और बंगाल टाइगर का संरक्षण",
    subject: "space_science",
    ageGroup: "6-9",
    coverImage: "/assets/kids/wildlife_nature.jpg",
    summary:
      "Explore how India protects over 75% of the world's wild tigers while building giant solar parks that power trains and homes.",
    hindiSummary:
      "जानिए भारत कैसे दुनिया के 75% से अधिक बाघों की रक्षा कर रहा है और विशाल सोलर पार्कों से मेट्रो ट्रेनें चला रहा है।",
    content:
      "Nature and clean technology are working together across India! Launched in 1973, Project Tiger has grown from 9 tiger reserves to more than 55 protected reserves — helping India host over 3,600 wild tigers today, the largest wild population anywhere on Earth.\n\nAt the same time, India is harnessing sunshine and wind to fight climate change. Huge solar parks in Bhadla (Rajasthan), Pavagada (Karnataka), and Rewa (Madhya Pradesh) turn sunlight into electricity — Rewa Solar Park even helps power the Delhi Metro trains!\n\nEvery student can join Green India at home by planting native trees, saving rainwater, and turning off unused lights.",
    funFacts: [
      "No two Bengal tigers share the exact same stripe pattern — their stripes are as unique as human fingerprints!",
      "Cochin International Airport in Kerala became the world's first airport powered 100% by solar energy.",
      "India leads the International Solar Alliance (headquartered in Gurugram) along with over 100 partner countries.",
    ],
    flashcards: [
      {
        front: "How can wildlife scientists tell individual Bengal tigers apart?",
        back: "Every tiger has a completely unique stripe pattern on its coat, just like a human fingerprint!",
      },
      {
        front: "Which Indian airport became the first in the world to run 100% on solar power?",
        back: "Cochin International Airport (CIAL) in Kerala achieved 100% solar operation back in 2015.",
      },
      {
        front: "When did Project Tiger launch and how many reserves protect tigers today?",
        back: "Launched in April 1973 with 9 reserves, it has grown to 55+ reserves protecting over 3,600 wild tigers!",
      },
    ],
    readingMinutes: 3,
    isFeatured: false,
    publishedAt: "2025-01-25T09:00:00.000Z",
    quiz: [
      {
        id: "q-eco-1",
        question: "Which airport in India became the world's first fully solar-powered airport?",
        options: ["Jaipur Airport", "Cochin International Airport", "Patna Airport", "Bhopal Airport"],
        correctIndex: 1,
        explanation: "Cochin International Airport (CIAL) in Kerala achieved 100% solar power in 2015.",
      },
      {
        id: "q-eco-2",
        question: "In which year was Project Tiger launched to protect wild tigers in India?",
        options: ["1947", "1973", "1999", "2010"],
        correctIndex: 1,
        explanation: "Project Tiger launched in April 1973 starting from Jim Corbett National Park.",
      },
      {
        id: "q-eco-3",
        question: "Where is the headquarters of the International Solar Alliance located?",
        options: ["Gurugram, Haryana", "Shimla, Himachal Pradesh", "Puri, Odisha", "Panaji, Goa"],
        correctIndex: 0,
        explanation: "The International Solar Alliance secretariat is headquartered in Gurugram, NCR.",
      },
    ],
  },
  {
    id: "kids-panchatantra-wisdom",
    slug: "panchatantra-clever-rabbit-and-wise-stories",
    title: "Panchatantra Tales: How a Clever Little Rabbit Outsmarted a Lion",
    hindiTitle: "पंचतंत्र की कहानियाँ: चतुर खरगोश ने अपनी बुद्धि से शेर को कैसे हराया",
    subject: "indian_history",
    ageGroup: "6-9",
    coverImage: "/assets/kids/panchatantra_forest.jpg",
    summary:
      "Read India's timeless 2,200-year-old Panchatantra fable teaching why quick thinking beats brute force.",
    hindiSummary:
      "भारत की 2,200 साल पुरानी पंचतंत्र की प्रसिद्ध कहानी पढ़ें जो सिखाती है कि बुद्धि बल से हमेशा बड़ी होती है।",
    content:
      "Over 2,200 years ago, scholar Vishnu Sharma compiled the Panchatantra — five books of clever animal fables written to teach young princes wisdom, friendship, and courage.\n\nIn one beloved story, a fierce lion named Bhasuraka terrorized a green forest. To stop daily chaos, the animals agreed one animal would visit him each day. When tiny Shashaka the rabbit's turn came, he walked slowly and arrived late! 'Why are you late?' roared the hungry lion. Shashaka bowed calmly: 'O King, another mighty lion stopped me in the woods and claimed to be the true ruler!'\n\nFurious, the lion demanded to see this rival. The clever rabbit led him to a deep stone well filled with clear water. Peering inside, the lion saw his own fierce reflection, roared in anger, heard his echo, and leaped straight into the well — saving the entire forest through calm intelligence!",
    funFacts: [
      "The word Panchatantra means 'Five Treatises' in Sanskrit — translated into more than 50 world languages!",
      "Many Aesop and Arabian fables share roots with ancient Indian Panchatantra and Jataka stories.",
      "Moral of the story: Staying calm under pressure helps you spot smart solutions that anger misses.",
    ],
    flashcards: [
      {
        front: "Who authored the timeless Sanskrit collection Panchatantra?",
        back: "Acharya Vishnu Sharma, who taught wisdom to young students through memorable animal stories.",
      },
      {
        front: "How did little Shashaka the rabbit defeat the boastful lion?",
        back: "By showing the lion his own reflection in a deep well so the lion's anger defeated himself!",
      },
      {
        front: "What does the Sanskrit word 'Panchatantra' mean?",
        back: "Pancha (Five) + Tantra (Principles/Books) — five practical guides for wise living and friendship.",
      },
    ],
    readingMinutes: 4,
    isFeatured: true,
    publishedAt: "2025-02-12T09:00:00.000Z",
    quiz: [
      {
        id: "q-panch-1",
        question: "Who is traditionally credited with compiling the Panchatantra fables?",
        options: ["Vishnu Sharma", "Panini", "Tansen", "Kabir"],
        correctIndex: 0,
        explanation: "Scholar Vishnu Sharma created the Panchatantra in Sanskrit to impart practical wisdom.",
      },
      {
        id: "q-panch-2",
        question: "What tricked the lion when he looked into the deep stone well?",
        options: ["A painting", "His own reflection in the water", "A giant frog", "Moonlight"],
        correctIndex: 1,
        explanation: "Mistaking his own reflection and echo for a rival lion, he jumped in without thinking!",
      },
      {
        id: "q-panch-3",
        question: "What key life lesson does the Clever Rabbit story teach us?",
        options: ["Shout louder", "Run away from problems", "Calm intelligence beats blind anger", "Sleep late"],
        correctIndex: 2,
        explanation: "Calm, creative thinking solves problems that strength alone cannot.",
      },
    ],
  },
  {
    id: "kids-great-indian-scientists",
    slug: "heroes-of-science-cv-raman-homi-bhabha-apj-kalam",
    title: "Heroes of Indian Science: C.V. Raman, Dr. Kalam & Rocket Pioneers",
    hindiTitle: "भारतीय विज्ञान के नायक: सी.वी. रमन, होमी भाभा और डॉ. ए.पी.जे. कलाम",
    subject: "space_science",
    ageGroup: "10-14",
    coverImage: "/assets/kids/science_inventors.jpg",
    summary:
      "Meet the Nobel Prize physicist who solved why the ocean looks blue and the 'Missile Man' who inspired millions of students.",
    hindiSummary:
      "नोबेल विजेता सी.वी. रमन (नीले समुद्र का रहस्य) और मिसाइल मैन डॉ. कलाम की प्रेरक कहानी जानें।",
    content:
      "Great discoveries often begin with a simple childhood question! In 1921, while sailing across the Mediterranean Sea, young physicist C.V. Raman wondered: 'Why is deep ocean water such a brilliant sapphire blue?' Using only simple prisms and lenses in his Kolkata laboratory, he proved that light changes wavelength when scattered by water molecules — a breakthrough called the Raman Effect, winning him Asia's first Nobel Prize in Science in 1930!\n\nYears later in Rameswaram, Tamil Nadu, young Avul Pakir Jainulabdeen Abdul Kalam woke at 4 a.m. to study mathematics and sell newspapers after school. Watching seabirds soar along the coast sparked his dream of flight. Dr. Kalam went on to lead India's first indigenous satellite launch vehicle SLV-3 (which put Rohini into orbit in 1980) and became the beloved People's President of India.\n\nEvery year on 28 February, India celebrates National Science Day in honour of the Raman Effect discovery!",
    funFacts: [
      "National Science Day is celebrated every 28 February to honour C.V. Raman's discovery in 1928.",
      "C.V. Raman used equipment worth barely Rs. 200 to make his Nobel Prize-winning discovery!",
      "Dr. A.P.J. Abdul Kalam's birthday (15 October) is celebrated as World Students' Day.",
    ],
    flashcards: [
      {
        front: "Why does India celebrate National Science Day on 28 February?",
        back: "To commemorate Sir C.V. Raman announcing the discovery of the Raman Effect on 28 February 1928.",
      },
      {
        front: "Which historic Indian rocket did Dr. A.P.J. Abdul Kalam lead as Project Director in 1980?",
        back: "SLV-3, which successfully placed India's Rohini satellite RS-1 into Earth orbit!",
      },
      {
        front: "What everyday wonder inspired C.V. Raman's Nobel Prize research?",
        back: "The sparkling deep blue colour of the Mediterranean Sea during his sea voyage in 1921.",
      },
    ],
    readingMinutes: 5,
    isFeatured: true,
    publishedAt: "2025-02-11T09:00:00.000Z",
    quiz: [
      {
        id: "q-sci-1",
        question: "In which year did Sir C.V. Raman win the Nobel Prize in Physics for the Raman Effect?",
        options: ["1915", "1930", "1947", "1969"],
        correctIndex: 1,
        explanation: "Sir C.V. Raman received the Nobel Prize in Physics in 1930.",
      },
      {
        id: "q-sci-2",
        question: "Which date is celebrated every year as India's National Science Day?",
        options: ["15 August", "28 February", "14 November", "5 September"],
        correctIndex: 1,
        explanation: "28 February marks the anniversary of C.V. Raman's announcement of the Raman Effect in 1928.",
      },
      {
        id: "q-sci-3",
        question: "Which coastal town in Tamil Nadu was Dr. A.P.J. Abdul Kalam's childhood home?",
        options: ["Rameswaram", "Kochi", "Visakhapatnam", "Konark"],
        correctIndex: 0,
        explanation: "Dr. Kalam grew up in the island town of Rameswaram, Tamil Nadu.",
      },
    ],
  },
  {
    id: "kids-vedic-number-patterns",
    slug: "number-magic-magic-squares-pingala-sequences",
    title: "Number Magic Lab: Magic Squares & Ancient Indian Sequences",
    hindiTitle: "संख्या जादू लैब: 3×3 मैजिक स्क्वायर और पिंगल की जादुई श्रृंखला",
    subject: "vedic_math",
    ageGroup: "10-14",
    coverImage: "/assets/kids/maths_playground.jpg",
    summary:
      "Unlock the secret behind 3x3 Magic Squares where every row, column, and diagonal equals 15, plus Pingala's Matrameru!",
    hindiSummary:
      "3×3 मैजिक स्क्वायर का रहस्य जानें जहाँ हर पंक्ति और विकर्ण का जोड़ 15 होता है, और पिंगल की संख्या श्रृंखला सीखें।",
    content:
      "Mathematics hides beautiful patterns inside ordinary numbers! Have you ever seen a 3x3 Magic Square filled with numbers 1 through 9 where every row, every column, and both diagonals add up to 15?\n\nHere is the secret: place 5 right in the center! Place the even corners (2, 4, 6, 8) around it so opposite corners add up to 10 (for example 2 opposite 8, and 4 opposite 6). Fill the remaining odd edges (1, 3, 7, 9) so every line adds to 15: top row 8-1-6, middle 3-5-7, bottom 4-9-2!\n\nEven earlier, around 200 BCE, Indian poet-mathematician Acharya Pingala studied rhythms in Sanskrit poetry and discovered the number pattern 1, 1, 2, 3, 5, 8, 13, 21 — called Matrameru centuries before it became known in Europe as the Fibonacci sequence!",
    funFacts: [
      "The 10th-century Parshvanatha temple in Khajuraho has a carved 4x4 magic square where every line sums to 34!",
      "In Pingala's Matrameru (Fibonacci) sequence, each number is the sum of the two numbers right before it: 8 + 13 = 21.",
      "Every 3x3 magic square using digits 1–9 MUST place 5 in the middle square and sum to 15.",
    ],
    flashcards: [
      {
        front: "In a classic 1-to-9 Magic Square, which digit MUST always sit in the center?",
        back: "5! Because 5 is the exact average of 1 through 9, and every line of three numbers totals 15.",
      },
      {
        front: "What is the next number in Pingala's Matrameru pattern: 1, 1, 2, 3, 5, 8, 13, ?",
        back: "21! Simply add the last two numbers together: 8 + 13 = 21.",
      },
      {
        front: "Who described binary rhythms & Matrameru sequences in India around 200 BCE?",
        back: "Acharya Pingala in his classic Sanskrit work Chandasutra.",
      },
    ],
    readingMinutes: 4,
    isFeatured: false,
    publishedAt: "2025-02-09T09:00:00.000Z",
    quiz: [
      {
        id: "q-num-1",
        question: "In a 3x3 Magic Square using digits 1 to 9, what is the magic total of each row and column?",
        options: ["12", "15", "18", "20"],
        correctIndex: 1,
        explanation: "Total of 1..9 is 45, divided across 3 rows equals 15 per row, column, and diagonal.",
      },
      {
        id: "q-num-2",
        question: "What comes next in the sequence 2, 3, 5, 8, 13, 21, ?",
        options: ["29", "32", "34", "42"],
        correctIndex: 2,
        explanation: "Each term equals the sum of the two preceding terms: 13 + 21 = 34.",
      },
      {
        id: "q-num-3",
        question: "Which digit sits at the center of a standard 1–9 Magic Square?",
        options: ["1", "5", "7", "9"],
        correctIndex: 1,
        explanation: "Placing 5 at the center balances opposite pairs (1+9, 2+8, 3+7, 4+6) to 15.",
      },
    ],
  },
  {
    id: "kids-monuments-atlas",
    slug: "wonders-of-india-konark-kaziranga-ajanta",
    title: "Wonders of India: Konark's Giant Sundial & Kaziranga's Rhinos",
    hindiTitle: "भारत के अजूबे: कोणार्क की विशाल धूप-घड़ी और काजीरंगा के गैंडे",
    subject: "geography_atlas",
    ageGroup: "6-9",
    coverImage: "/assets/kids/heritage_konark.jpg",
    summary:
      "Journey from Odisha's 24-wheel Sun Temple clock to Assam's Kaziranga grasslands and Karnataka's Western Ghats.",
    hindiSummary:
      "ओडिशा के कोणार्क सूर्य मंदिर की अनोखी धूप-घड़ी से लेकर असम के काजीरंगा नेशनल पार्क की सैर करें।",
    content:
      "India is home to over 40 UNESCO World Heritage Sites blending extraordinary nature, art, and science!\n\nOn the golden coast of Odisha stands the 13th-century Konark Sun Temple — carved to look like a colossal stone chariot pulled by seven galloping horses on 24 giant wheels. Look closely at those carved wheels: they aren't just decoration! Their spokes cast shadows like working sundials that tell accurate time to the minute using sunlight!\n\nHead northeast to Assam's Kaziranga National Park along the Brahmaputra floodplains, where tall elephant grass protects two-thirds of the world's Great One-Horned Rhinoceroses, along with wild elephants and swamp deer.",
    funFacts: [
      "Konark Sun Temple's 24 stone wheels are actually giant functional sundials readable from shadows!",
      "Kaziranga National Park in Assam protects more than 2,600 Great One-Horned Rhinoceroses.",
      "The Western Ghats mountain range is older than the Himalayas and hosts thousands of rare frogs, birds, and orchids.",
    ],
    flashcards: [
      {
        front: "Which famous Odisha monument features 24 carved stone wheels that work as sundials?",
        back: "The Konark Sun Temple, shaped like a giant celestial chariot along the Bay of Bengal.",
      },
      {
        front: "Which national park in Assam is famous worldwide for the Great One-Horned Rhinoceros?",
        back: "Kaziranga National Park, a UNESCO World Heritage Site along the Brahmaputra River.",
      },
      {
        front: "How many galloping stone horses are carved pulling the Konark Sun Temple chariot?",
        back: "Seven stone horses representing the seven days of the week (and seven colours of sunlight!).",
      },
    ],
    readingMinutes: 3,
    isFeatured: false,
    publishedAt: "2025-02-04T09:00:00.000Z",
    quiz: [
      {
        id: "q-won-1",
        question: "What practical scientific role do the 24 carved wheels of Konark Sun Temple perform?",
        options: ["Windmills", "Working sundial clocks", "Water pumps", "Compass needles"],
        correctIndex: 1,
        explanation: "The spokes of the Konark chariot wheels act as accurate sundials using sunlight shadows.",
      },
      {
        id: "q-won-2",
        question: "In which northeastern state is Kaziranga National Park located?",
        options: ["Assam", "Sikkim", "Tripura", "Mizoram"],
        correctIndex: 0,
        explanation: "Kaziranga National Park lies in Assam and shelters the world's largest population of one-horned rhinos.",
      },
      {
        id: "q-won-3",
        question: "Which animal is Kaziranga National Park most famous for conserving?",
        options: ["Snow Leopard", "Great One-Horned Rhinoceros", "Polar Bear", "Giraffe"],
        correctIndex: 1,
        explanation: "Over two-thirds of Earth's Great One-Horned Rhinoceroses live in Kaziranga.",
      },
    ],
  },
];

const SEEDED_KIDS_MODULES: KidsLessonModule[] = [
  ...CORE_HERO_MODULES,
  ...EXTRA_KIDS_STORIES,
];

let pool: Pool | null = null;
let schemaEnsured = false;
const memoryModules: KidsLessonModule[] = SEEDED_KIDS_MODULES.map((m) => ({ ...m }));

function getKidsPool(): Pool | null {
  const connStr =
    process.env.DATABASE_URL?.trim() ||
    process.env.SUPABASE_DB_URL?.trim() ||
    process.env.NEON_DATABASE_URL?.trim();
  if (!connStr) return null;
  if (!pool) {
    pool = new Pool({
      connectionString: connStr,
      ssl: { rejectUnauthorized: false },
      max: 6,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 8_000,
    });
  }
  return pool;
}

export function isNeonKidsConfigured(): boolean {
  return Boolean(
    process.env.DATABASE_URL?.trim() ||
      process.env.SUPABASE_DB_URL?.trim() ||
      process.env.NEON_DATABASE_URL?.trim()
  );
}

export async function ensureKidsSchema(): Promise<boolean> {
  const pgPool = getKidsPool();
  if (!pgPool) return false;
  if (schemaEnsured) return true;

  await pgPool.query(`CREATE SCHEMA IF NOT EXISTS cms;`);
  await pgPool.query(`
    CREATE TABLE IF NOT EXISTS cms.kids_learning_modules (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      hindi_title TEXT,
      subject TEXT NOT NULL,
      age_group TEXT NOT NULL,
      summary TEXT NOT NULL,
      hindi_summary TEXT,
      content TEXT NOT NULL,
      cover_image TEXT,
      fun_facts JSONB NOT NULL DEFAULT '[]'::jsonb,
      flashcards JSONB NOT NULL DEFAULT '[]'::jsonb,
      reading_minutes INTEGER NOT NULL DEFAULT 3,
      quiz JSONB NOT NULL DEFAULT '[]'::jsonb,
      is_featured BOOLEAN NOT NULL DEFAULT FALSE,
      published_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await pgPool.query(`ALTER TABLE cms.kids_learning_modules ADD COLUMN IF NOT EXISTS cover_image TEXT;`);
  await pgPool.query(`ALTER TABLE cms.kids_learning_modules ADD COLUMN IF NOT EXISTS hindi_title TEXT;`);
  await pgPool.query(`ALTER TABLE cms.kids_learning_modules ADD COLUMN IF NOT EXISTS hindi_summary TEXT;`);
  await pgPool.query(`ALTER TABLE cms.kids_learning_modules ADD COLUMN IF NOT EXISTS flashcards JSONB NOT NULL DEFAULT '[]'::jsonb;`);

  await pgPool.query(`
    CREATE TABLE IF NOT EXISTS cms.kids_quiz_submissions (
      id TEXT PRIMARY KEY,
      lesson_id TEXT NOT NULL,
      total_questions INTEGER NOT NULL,
      correct_count INTEGER NOT NULL,
      score_percent INTEGER NOT NULL,
      submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  const existingCountRes = await pgPool.query(
    `SELECT COUNT(*)::int AS cnt FROM cms.kids_learning_modules`
  );
  const existingCount = Number(existingCountRes.rows[0]?.cnt || 0);

  if (existingCount < SEEDED_KIDS_MODULES.length) {
    const payload = SEEDED_KIDS_MODULES.map((mod) => ({
      id: mod.id,
      slug: mod.slug,
      title: mod.title,
      hindi_title: mod.hindiTitle || null,
      subject: mod.subject,
      age_group: mod.ageGroup,
      summary: mod.summary,
      hindi_summary: mod.hindiSummary || null,
      content: mod.content,
      cover_image: mod.coverImage || defaultCoverForSubject(mod.subject),
      fun_facts: mod.funFacts,
      flashcards: mod.flashcards || [],
      reading_minutes: mod.readingMinutes,
      quiz: mod.quiz,
      is_featured: mod.isFeatured,
      published_at: mod.publishedAt,
    }));

    await pgPool.query(
      `INSERT INTO cms.kids_learning_modules
        (id, slug, title, hindi_title, subject, age_group, summary, hindi_summary, content, cover_image, fun_facts, flashcards, reading_minutes, quiz, is_featured, published_at)
       SELECT
        id, slug, title, hindi_title, subject, age_group, summary, hindi_summary, content, cover_image, fun_facts, flashcards, reading_minutes, quiz, is_featured, published_at
       FROM jsonb_to_recordset($1::jsonb) AS t(
        id text,
        slug text,
        title text,
        hindi_title text,
        subject text,
        age_group text,
        summary text,
        hindi_summary text,
        content text,
        cover_image text,
        fun_facts jsonb,
        flashcards jsonb,
        reading_minutes integer,
        quiz jsonb,
        is_featured boolean,
        published_at timestamptz
       )
       ON CONFLICT (id) DO UPDATE SET
        cover_image = CASE
          WHEN cms.kids_learning_modules.cover_image IS NULL OR cms.kids_learning_modules.cover_image LIKE '/assets/kids/%'
          THEN EXCLUDED.cover_image
          ELSE cms.kids_learning_modules.cover_image
        END,
        hindi_title = COALESCE(cms.kids_learning_modules.hindi_title, EXCLUDED.hindi_title),
        hindi_summary = COALESCE(cms.kids_learning_modules.hindi_summary, EXCLUDED.hindi_summary),
        flashcards = CASE
          WHEN jsonb_array_length(COALESCE(cms.kids_learning_modules.flashcards, '[]'::jsonb)) = 0
          THEN EXCLUDED.flashcards
          ELSE cms.kids_learning_modules.flashcards
        END`,
      [JSON.stringify(payload)]
    );
  }

  schemaEnsured = true;
  return true;
}

function mapRowToModule(row: Record<string, unknown>): KidsLessonModule {
  const subject = row.subject as KidsLessonModule["subject"];
  return {
    id: String(row.id),
    slug: String(row.slug),
    title: String(row.title),
    hindiTitle: row.hindi_title ? String(row.hindi_title) : undefined,
    subject,
    ageGroup: row.age_group as KidsLessonModule["ageGroup"],
    summary: String(row.summary),
    hindiSummary: row.hindi_summary ? String(row.hindi_summary) : undefined,
    content: String(row.content),
    coverImage: row.cover_image ? String(row.cover_image) : defaultCoverForSubject(subject),
    funFacts: Array.isArray(row.fun_facts) ? (row.fun_facts as string[]) : [],
    flashcards: Array.isArray(row.flashcards) ? (row.flashcards as KidsFlashcard[]) : [],
    readingMinutes: Number(row.reading_minutes || 3),
    quiz: Array.isArray(row.quiz) ? (row.quiz as KidsQuizQuestion[]) : [],
    isFeatured: Boolean(row.is_featured),
    publishedAt: row.published_at ? new Date(String(row.published_at)).toISOString() : new Date().toISOString(),
  };
}

export async function listKidsModules(filters?: {
  ageGroup?: string;
  subject?: string;
}): Promise<{ modules: KidsLessonModule[]; source: "supabase_postgres" | "memory_preview" }> {
  const pgPool = getKidsPool();
  if (pgPool) {
    try {
      await ensureKidsSchema();
      const whereParts: string[] = [];
      const values: unknown[] = [];
      if (filters?.ageGroup && filters.ageGroup !== "all") {
        values.push(filters.ageGroup);
        whereParts.push(`age_group = $${values.length}`);
      }
      if (filters?.subject && filters.subject !== "all") {
        values.push(filters.subject);
        whereParts.push(`subject = $${values.length}`);
      }
      const whereSql = whereParts.length ? `WHERE ${whereParts.join(" AND ")}` : "";
      const res = await pgPool.query(
        `SELECT id, slug, title, hindi_title, subject, age_group, summary, hindi_summary, content, cover_image, fun_facts, flashcards, reading_minutes, quiz, is_featured, published_at
         FROM cms.kids_learning_modules
         ${whereSql}
         ORDER BY is_featured DESC, published_at DESC`,
        values
      );
      return {
        modules: res.rows.map((r) => mapRowToModule(r as Record<string, unknown>)),
        source: "supabase_postgres",
      };
    } catch (err) {
      console.error("[SupabaseKids] Falling back to curated preview modules:", err instanceof Error ? err.message : err);
    }
  }

  let filtered = [...memoryModules];
  if (filters?.ageGroup && filters.ageGroup !== "all") {
    filtered = filtered.filter((m) => m.ageGroup === filters.ageGroup);
  }
  if (filters?.subject && filters.subject !== "all") {
    filtered = filtered.filter((m) => m.subject === filters.subject);
  }
  filtered.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured));
  return { modules: filtered, source: "memory_preview" };
}

export async function createKidsModule(input: {
  title: string;
  hindiTitle?: string;
  subject: KidsLessonModule["subject"];
  ageGroup: KidsLessonModule["ageGroup"];
  summary: string;
  hindiSummary?: string;
  content: string;
  coverImage?: string;
  funFacts?: string[];
  flashcards?: KidsFlashcard[];
  readingMinutes?: number;
  quiz?: KidsQuizQuestion[];
  isFeatured?: boolean;
}): Promise<{ module: KidsLessonModule; source: "supabase_postgres" | "memory_preview" }> {
  const slugBase = input.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  const mod: KidsLessonModule = {
    id: `kids-${crypto.randomUUID().slice(0, 8)}`,
    slug: `${slugBase || "lesson"}-${crypto.randomUUID().slice(0, 4)}`,
    title: input.title.trim(),
    hindiTitle: input.hindiTitle?.trim() || undefined,
    subject: input.subject,
    ageGroup: input.ageGroup,
    summary: input.summary.trim(),
    hindiSummary: input.hindiSummary?.trim() || undefined,
    content: input.content.trim(),
    coverImage: input.coverImage?.trim() || defaultCoverForSubject(input.subject),
    funFacts: (input.funFacts || []).filter(Boolean).slice(0, 6),
    flashcards: (input.flashcards || [])
      .filter((fc) => fc.front.trim() && fc.back.trim())
      .slice(0, 8),
    readingMinutes: Math.max(1, Math.min(20, input.readingMinutes || 3)),
    quiz: input.quiz || [],
    isFeatured: Boolean(input.isFeatured),
    publishedAt: new Date().toISOString(),
  };

  memoryModules.unshift(mod);

  const pgPool = getKidsPool();
  if (pgPool) {
    try {
      await ensureKidsSchema();
      await pgPool.query(
        `INSERT INTO cms.kids_learning_modules
          (id, slug, title, hindi_title, subject, age_group, summary, hindi_summary, content, cover_image, fun_facts, flashcards, reading_minutes, quiz, is_featured, published_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12::jsonb, $13, $14::jsonb, $15, $16)`,
        [
          mod.id,
          mod.slug,
          mod.title,
          mod.hindiTitle || null,
          mod.subject,
          mod.ageGroup,
          mod.summary,
          mod.hindiSummary || null,
          mod.content,
          mod.coverImage || defaultCoverForSubject(mod.subject),
          JSON.stringify(mod.funFacts),
          JSON.stringify(mod.flashcards || []),
          mod.readingMinutes,
          JSON.stringify(mod.quiz),
          mod.isFeatured,
          mod.publishedAt,
        ]
      );
      return { module: mod, source: "supabase_postgres" };
    } catch (err) {
      console.error("[SupabaseKids] Insert fallback to memory:", err instanceof Error ? err.message : err);
    }
  }

  return { module: mod, source: "memory_preview" };
}

export async function updateKidsModule(
  id: string,
  patch: {
    title?: string;
    hindiTitle?: string;
    subject?: KidsLessonModule["subject"];
    ageGroup?: KidsLessonModule["ageGroup"];
    summary?: string;
    hindiSummary?: string;
    content?: string;
    coverImage?: string;
    funFacts?: string[];
    flashcards?: KidsFlashcard[];
    readingMinutes?: number;
    quiz?: KidsQuizQuestion[];
    isFeatured?: boolean;
  }
): Promise<{ module: KidsLessonModule; source: "supabase_postgres" | "memory_preview" } | null> {
  const idx = memoryModules.findIndex((m) => m.id === id);
  const existingMem = idx >= 0 ? memoryModules[idx] : undefined;

  const pgPool = getKidsPool();
  if (pgPool) {
    try {
      await ensureKidsSchema();
      const currentRes = await pgPool.query(
        `SELECT id, slug, title, hindi_title, subject, age_group, summary, hindi_summary, content, cover_image, fun_facts, flashcards, reading_minutes, quiz, is_featured, published_at
         FROM cms.kids_learning_modules WHERE id = $1 LIMIT 1`,
        [id]
      );
      if (currentRes.rows.length > 0) {
        const current = mapRowToModule(currentRes.rows[0] as Record<string, unknown>);
        const nextSubject = patch.subject ?? current.subject;
        const merged: KidsLessonModule = {
          ...current,
          title: patch.title !== undefined ? patch.title.trim() : current.title,
          hindiTitle: patch.hindiTitle !== undefined ? patch.hindiTitle.trim() || undefined : current.hindiTitle,
          subject: nextSubject,
          ageGroup: patch.ageGroup ?? current.ageGroup,
          summary: patch.summary !== undefined ? patch.summary.trim() : current.summary,
          hindiSummary: patch.hindiSummary !== undefined ? patch.hindiSummary.trim() || undefined : current.hindiSummary,
          content: patch.content !== undefined ? patch.content.trim() : current.content,
          coverImage: patch.coverImage !== undefined ? patch.coverImage.trim() || defaultCoverForSubject(nextSubject) : current.coverImage,
          funFacts: patch.funFacts !== undefined ? patch.funFacts.filter(Boolean).slice(0, 6) : current.funFacts,
          flashcards:
            patch.flashcards !== undefined
              ? patch.flashcards.filter((fc) => fc.front.trim() && fc.back.trim()).slice(0, 8)
              : current.flashcards,
          readingMinutes:
            patch.readingMinutes !== undefined ? Math.max(1, Math.min(20, patch.readingMinutes)) : current.readingMinutes,
          quiz: patch.quiz !== undefined ? patch.quiz : current.quiz,
          isFeatured: patch.isFeatured !== undefined ? Boolean(patch.isFeatured) : current.isFeatured,
        };

        await pgPool.query(
          `UPDATE cms.kids_learning_modules
           SET title = $2,
               hindi_title = $3,
               subject = $4,
               age_group = $5,
               summary = $6,
               hindi_summary = $7,
               content = $8,
               cover_image = $9,
               fun_facts = $10::jsonb,
               flashcards = $11::jsonb,
               reading_minutes = $12,
               quiz = $13::jsonb,
               is_featured = $14
           WHERE id = $1`,
          [
            id,
            merged.title,
            merged.hindiTitle || null,
            merged.subject,
            merged.ageGroup,
            merged.summary,
            merged.hindiSummary || null,
            merged.content,
            merged.coverImage || defaultCoverForSubject(merged.subject),
            JSON.stringify(merged.funFacts),
            JSON.stringify(merged.flashcards || []),
            merged.readingMinutes,
            JSON.stringify(merged.quiz),
            merged.isFeatured,
          ]
        );
        if (idx >= 0) memoryModules[idx] = merged;
        return { module: merged, source: "supabase_postgres" };
      }
    } catch (err) {
      console.error("[SupabaseKids] Update fallback to memory:", err instanceof Error ? err.message : err);
    }
  }

  if (!existingMem) return null;
  const nextSubject = patch.subject ?? existingMem.subject;
  const updated: KidsLessonModule = {
    ...existingMem,
    title: patch.title !== undefined ? patch.title.trim() : existingMem.title,
    hindiTitle: patch.hindiTitle !== undefined ? patch.hindiTitle.trim() || undefined : existingMem.hindiTitle,
    subject: nextSubject,
    ageGroup: patch.ageGroup ?? existingMem.ageGroup,
    summary: patch.summary !== undefined ? patch.summary.trim() : existingMem.summary,
    hindiSummary: patch.hindiSummary !== undefined ? patch.hindiSummary.trim() || undefined : existingMem.hindiSummary,
    content: patch.content !== undefined ? patch.content.trim() : existingMem.content,
    coverImage: patch.coverImage !== undefined ? patch.coverImage.trim() || defaultCoverForSubject(nextSubject) : existingMem.coverImage,
    funFacts: patch.funFacts !== undefined ? patch.funFacts.filter(Boolean).slice(0, 6) : existingMem.funFacts,
    flashcards:
      patch.flashcards !== undefined
        ? patch.flashcards.filter((fc) => fc.front.trim() && fc.back.trim()).slice(0, 8)
        : existingMem.flashcards,
    readingMinutes:
      patch.readingMinutes !== undefined ? Math.max(1, Math.min(20, patch.readingMinutes)) : existingMem.readingMinutes,
    quiz: patch.quiz !== undefined ? patch.quiz : existingMem.quiz,
    isFeatured: patch.isFeatured !== undefined ? Boolean(patch.isFeatured) : existingMem.isFeatured,
  };
  memoryModules[idx] = updated;
  return { module: updated, source: "memory_preview" };
}

export async function deleteKidsModule(
  id: string
): Promise<{ deleted: boolean; source: "supabase_postgres" | "memory_preview" }> {
  const memIdx = memoryModules.findIndex((m) => m.id === id);
  if (memIdx >= 0) {
    memoryModules.splice(memIdx, 1);
  }

  const pgPool = getKidsPool();
  if (pgPool) {
    try {
      await ensureKidsSchema();
      const delRes = await pgPool.query("DELETE FROM cms.kids_learning_modules WHERE id = $1", [id]);
      return { deleted: (delRes.rowCount || 0) > 0 || memIdx >= 0, source: "supabase_postgres" };
    } catch (err) {
      console.error("[SupabaseKids] Delete fallback to memory:", err instanceof Error ? err.message : err);
    }
  }

  return { deleted: memIdx >= 0, source: "memory_preview" };
}

export async function submitKidsQuiz(input: {
  lessonId: string;
  answers: Record<string, number>;
}): Promise<{
  lessonId: string;
  totalQuestions: number;
  correctCount: number;
  scorePercent: number;
  feedback: Array<{
    questionId: string;
    selectedIndex: number;
    correctIndex: number;
    correct: boolean;
    explanation: string;
  }>;
  persistedToSupabase: boolean;
  persistedToNeon: boolean;
} | null> {
  const { modules } = await listKidsModules();
  const lesson = modules.find((m) => m.id === input.lessonId || m.slug === input.lessonId);
  if (!lesson) return null;

  const feedback = lesson.quiz.map((q) => {
    const selectedIndex = typeof input.answers[q.id] === "number" ? input.answers[q.id] : -1;
    const correct = selectedIndex === q.correctIndex;
    return {
      questionId: q.id,
      selectedIndex,
      correctIndex: q.correctIndex,
      correct,
      explanation: q.explanation,
    };
  });

  const totalQuestions = feedback.length;
  const correctCount = feedback.filter((f) => f.correct).length;
  const scorePercent = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;

  let persisted = false;
  const pgPool = getKidsPool();
  if (pgPool) {
    try {
      await ensureKidsSchema();
      await pgPool.query(
        `INSERT INTO cms.kids_quiz_submissions
          (id, lesson_id, total_questions, correct_count, score_percent)
         VALUES ($1, $2, $3, $4, $5)`,
        [`ksub-${crypto.randomUUID().slice(0, 8)}`, lesson.id, totalQuestions, correctCount, scorePercent]
      );
      persisted = true;
    } catch (err) {
      console.error("[SupabaseKids] Quiz submission log error:", err instanceof Error ? err.message : err);
    }
  }

  return {
    lessonId: lesson.id,
    totalQuestions,
    correctCount,
    scorePercent,
    feedback,
    persistedToSupabase: persisted,
    persistedToNeon: persisted,
  };
}
