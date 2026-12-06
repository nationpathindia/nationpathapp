import type {
  AdSlot,
  Article,
  AuthUser,
  Category,
  ElectionParty,
  ElectionRecord,
  IngestedFeedItem,
  LiveEvent,
  NewsSource,
  NewsStory,
  NewsletterCampaign,
  Poll,
  PosterDesign,
  Subcategory,
} from "../shared/types";

export const SEED_CATEGORIES: Category[] = [
  { id: "cat-national", name: "National", slug: "national", description: "National governance, policy, parliamentary affairs, and states across India.", seoTitle: "National News India — Governance, States & Policy", seoDescription: "Read verified India news covering national governance, Supreme Court rulings, states, infrastructure corridors, and public policy.", color: "#163C80", priority: 1, showInMenu: true, status: "active" },
  { id: "cat-international", name: "International", slug: "international", description: "Global diplomacy, Indo-Pacific alliances, multilateral summits, and international affairs.", seoTitle: "International News & Global Diplomacy — Indo-Pacific & World", seoDescription: "Global diplomacy, Indo-Pacific security accords, trade partnerships, and international affairs from an Indian perspective.", color: "#1E40AF", priority: 2, showInMenu: true, status: "active" },
  { id: "cat-politics", name: "Politics", slug: "politics", description: "Electoral strategy, legislative debates, constitutional developments, and governance.", seoTitle: "Indian Politics — Parliament, Bills, Cabinet & Elections", seoDescription: "Authoritative coverage of Parliament sessions, legislative bills, coalition dynamics, and Indian elections.", color: "#1D4ED8", priority: 3, showInMenu: true, status: "active" },
  { id: "cat-economy", name: "Economy", slug: "economy", description: "Macroeconomics, RBI policy, infrastructure corridors, markets, and industrial growth.", seoTitle: "India Economy & Markets — RBI Policy, Equities & Capex", seoDescription: "Analysis of Indian macroeconomics, RBI monetary decisions, bond yields, manufacturing PMI, and capital flows.", color: "#8B6A25", priority: 4, showInMenu: true, status: "active" },
  { id: "cat-defence", name: "Defence", slug: "defence", description: "Strategic security, indigenous defence manufacturing, border readiness, and geopolitics.", seoTitle: "Defence & National Security News India — DRDO, Armed Forces", seoDescription: "Tracking India's defence procurement, DRDO trials, aerospace inductions, and border security preparedness.", color: "#0F172A", priority: 5, showInMenu: true, status: "active" },
  { id: "cat-technology", name: "Technology", slug: "technology", description: "AI ecosystems, semiconductors, digital public infrastructure, cybersecurity, and enterprise tech.", seoTitle: "Technology, AI & Semiconductors News India", seoDescription: "Coverage of sovereign AI compute, India Semiconductor Mission, digital public infrastructure, and cybersecurity.", color: "#0369A1", priority: 6, showInMenu: true, status: "active" },
  { id: "cat-sports", name: "Sports", slug: "sports", description: "Indian cricket, Olympic disciplines, athletics, chess, and tournament analytics.", seoTitle: "Indian Sports & Cricket News — Test Series, Olympics & Athletics", seoDescription: "Live match analytics, Indian cricket coverage, Olympic qualifiers, and national sporting federations.", color: "#15803D", priority: 7, showInMenu: true, status: "active" },
  { id: "cat-education", name: "Education", slug: "education", description: "Higher education, NEP reforms, national entrance exams, skill missions, and research fellowships.", seoTitle: "Education News India — Universities, Exams, NEP & Fellowships", seoDescription: "Coverage of IITs, central universities, national competitive exams, curriculum reforms, and vocational skill programs.", color: "#4338CA", priority: 8, showInMenu: true, status: "active" },
  { id: "cat-health", name: "Health", slug: "health", description: "Public health policy, medical research, hospital infrastructure, pharma, and preventive wellness.", seoTitle: "Health & Medical Research News India — Public Health & Wellness", seoDescription: "Verified reporting on public healthcare systems, clinical research, pharmaceuticals, nutrition, and diagnostics.", color: "#0F766E", priority: 9, showInMenu: true, status: "active" },
  { id: "cat-science", name: "Science", slug: "science", description: "ISRO missions, astrophysics, ocean research, quantum computing, and Vedic astronomical traditions.", seoTitle: "Science & ISRO Space News India — Missions & Discoveries", seoDescription: "ISRO spaceflights, quantum research, deep-ocean expeditions, scientific breakthroughs, and astronomical observations.", color: "#0E7490", priority: 10, showInMenu: true, status: "active" },
  { id: "cat-environment", name: "Environment", slug: "environment", description: "Climate policy, clean energy transitions, Himalayan ecology, wildlife conservation, and water security.", seoTitle: "Environment, Climate & Clean Energy News India", seoDescription: "Reporting on India's renewable energy buildout, monsoon hydrology, conservation corridors, and climate resilience.", color: "#166534", priority: 11, showInMenu: true, status: "active" },
  { id: "cat-automobile", name: "Automobile", slug: "automobile", description: "EV mobility, passenger & commercial vehicles, battery supply chains, and highway safety tech.", seoTitle: "Automobile & EV Mobility News India — Launches, EVs & Policy", seoDescription: "Coverage of electric vehicles, automotive manufacturing, battery localisation, two-wheelers, and mobility regulations.", color: "#B45309", priority: 12, showInMenu: true, status: "active" },
  { id: "cat-entertainment", name: "Entertainment", slug: "entertainment", description: "Indian cinema, regional storytelling, OTT originals, music, and cultural festivals.", seoTitle: "Entertainment & Indian Cinema News — Film, OTT & Arts", seoDescription: "Reporting on Indian cinema across languages, streaming platforms, awards, music, and stage performances.", color: "#9D174D", priority: 13, showInMenu: true, status: "active" },
  { id: "cat-lifestyle", name: "Lifestyle", slug: "lifestyle", description: "Modern living, urban architecture, Indian culinary craft, design, and mindful routines.", seoTitle: "Lifestyle, Design & Contemporary Living India", seoDescription: "Stories on contemporary Indian living, culinary heritage, design, wellness practices, and consumer trends.", color: "#7C2D12", priority: 14, showInMenu: true, status: "active" },
  { id: "cat-travel", name: "Travel", slug: "travel", description: "Heritage circuits, aviation connectivity, eco-tourism, rail journeys, and regional destinations.", seoTitle: "Travel & Heritage Circuits India — Aviation, Rail & Destinations", seoDescription: "Guides and news on Indian heritage circuits, regional airport expansion, scenic rail routes, and sustainable travel.", color: "#0369A1", priority: 15, showInMenu: true, status: "active" },
  { id: "cat-culture", name: "Culture", slug: "culture", description: "Civilizational heritage, classical arts, literature, spiritual traditions, and Vedic Jyotish.", seoTitle: "Indian Culture, Heritage, Classical Arts & Vedic Traditions", seoDescription: "Exploring India's civilizational heritage, classical music & dance, archaeological preservation, and Jyotish traditions.", color: "#7C4DFF", priority: 16, showInMenu: true, status: "active" },
  { id: "cat-trending", name: "Trending", slug: "trending", description: "High-velocity public conversations, viral explainers, citizen discourse, and top national briefs.", seoTitle: "Trending Across India — Most Discussed & High-Velocity Stories", seoDescription: "Track the fastest-moving national stories, high-engagement explainers, and public interest dispatches across India.", color: "#EA661B", priority: 17, showInMenu: true, status: "active" },
];

export const SEED_SUBCATEGORIES: Subcategory[] = [
  // National
  { id: "sub-nat-states", categoryId: "cat-national", name: "States & Governance", slug: "states-governance", description: "State policy, infrastructure corridors, and civic reforms across Indian states.", seoTitle: "States & Governance News India", seoDescription: "State administration, urban civic missions, and regional development.", priority: 1, status: "active" },
  { id: "sub-nat-judiciary", categoryId: "cat-national", name: "Supreme Court & Law", slug: "supreme-court-law", description: "Constitutional benches, regulatory orders, and landmark judgments.", seoTitle: "Supreme Court & Legal News India", seoDescription: "High Court and Supreme Court rulings, constitutional petitions, and law reform.", priority: 2, status: "active" },
  { id: "sub-nat-infra", categoryId: "cat-national", name: "Rail, Highways & Cities", slug: "rail-highways-cities", description: "Expressways, Vande Bharat corridors, metro networks, and smart cities.", seoTitle: "Indian Infrastructure, Rail & Urban Transit News", seoDescription: "Updates on expressways, railways, metros, and urban planning.", priority: 3, status: "active" },
  { id: "sub-nat-society", categoryId: "cat-national", name: "Social Policy & Welfare", slug: "social-policy-welfare", description: "Rural development, housing, sanitation, and citizen welfare delivery.", seoTitle: "Social Policy & Public Welfare India", seoDescription: "Coverage of rural missions, direct benefit delivery, and social programmes.", priority: 4, status: "active" },

  // International
  { id: "sub-int-indopacific", categoryId: "cat-international", name: "Indo-Pacific & Neighbourhood", slug: "indo-pacific-neighbourhood", description: "South Asia ties, maritime corridors, QUAD diplomacy, and subsea networks.", seoTitle: "Indo-Pacific & South Asia News", seoDescription: "Regional diplomacy across South Asia and the Indo-Pacific.", priority: 1, status: "active" },
  { id: "sub-int-summits", categoryId: "cat-international", name: "Global Diplomacy & Summits", slug: "global-diplomacy-summits", description: "UN, G20, BRICS, bilateral summits, and strategic partnerships.", seoTitle: "Global Diplomacy & Multilateral Summits", seoDescription: "India's multilateral engagements and bilateral strategic accords.", priority: 2, status: "active" },
  { id: "sub-int-trade", categoryId: "cat-international", name: "Geoeconomics & Trade", slug: "geoeconomics-trade", description: "FTAs, global supply chains, energy corridors, and diaspora affairs.", seoTitle: "Global Trade & Geoeconomics News", seoDescription: "Free trade negotiations, tariff shifts, and global supply chains.", priority: 3, status: "active" },

  // Politics
  { id: "sub-parliament-and-judiciary", categoryId: "cat-politics", name: "Parliament & Judiciary", slug: "parliament-and-judiciary", description: "Coverage of Parliament, legislative proceedings, courts, constitutional matters, and major judgments.", seoTitle: "Parliament & Judiciary News India", seoDescription: "Lok Sabha & Rajya Sabha debates, bills, and constitutional proceedings.", priority: 1, status: "active" },
  { id: "sub-pol-elections", categoryId: "cat-politics", name: "Campaigns & Elections", slug: "campaigns-elections", description: "State and Lok Sabha election strategies, alliances, and manifestos.", seoTitle: "Indian Elections & Political Campaigns", seoDescription: "Constituency trends, alliances, and electoral strategy.", priority: 2, status: "active" },
  { id: "sub-pol-cabinet", categoryId: "cat-politics", name: "Cabinet & Federalism", slug: "cabinet-federalism", description: "Union cabinet decisions, Centre-State relations, and coalition politics.", seoTitle: "Union Cabinet & Centre-State Politics", seoDescription: "Cabinet briefings, GST Council consensus, and federal governance.", priority: 3, status: "active" },

  // Economy
  { id: "sub-eco-rbi", categoryId: "cat-economy", name: "RBI, Banking & Markets", slug: "rbi-banking-markets", description: "Monetary policy, equity institutional flows, sovereign bonds, and UPI.", seoTitle: "RBI Monetary Policy & Indian Markets", seoDescription: "Interest rates, inflation trajectory, equities, and banking liquidity.", priority: 1, status: "active" },
  { id: "sub-eco-capex", categoryId: "cat-economy", name: "Industry & Manufacturing", slug: "industry-manufacturing", description: "PLI schemes, ports, freight corridors, and industrial capex.", seoTitle: "Indian Manufacturing & Industrial Capex", seoDescription: "PLI expansion, industrial corridors, and export competitiveness.", priority: 2, status: "active" },
  { id: "sub-eco-fiscal", categoryId: "cat-economy", name: "Budget, Tax & Start-ups", slug: "budget-tax-startups", description: "Union Budget, GST collections, venture capital, and MSME credit.", seoTitle: "Budget, Taxation & Indian Start-ups", seoDescription: "Public finance, GST growth, venture funding, and MSME policy.", priority: 3, status: "active" },

  // Defence
  { id: "sub-def-border", categoryId: "cat-defence", name: "Border & Security", slug: "border-security", description: "High-altitude readiness, surveillance grids, and command updates.", seoTitle: "Border Readiness & National Security India", seoDescription: "Armed forces preparedness and border infrastructure.", priority: 1, status: "active" },
  { id: "sub-def-drdo", categoryId: "cat-defence", name: "DRDO & Aerospace", slug: "drdo-aerospace", description: "Indigenous missiles, radar systems, fighter upgrades, and UAVs.", seoTitle: "DRDO Trials & Indian Aerospace Defence", seoDescription: "Indigenous missile trials, AESA radars, and aerospace programmes.", priority: 2, status: "active" },
  { id: "sub-def-navy", categoryId: "cat-defence", name: "Maritime & Defence Exports", slug: "maritime-defence-exports", description: "Indian Navy fleets, shipyards, submarines, and defence production.", seoTitle: "Indian Navy & Defence Manufacturing", seoDescription: "Naval fleet inductions and Atmanirbhar defence exports.", priority: 3, status: "active" },

  // Technology
  { id: "sub-tech-ai", categoryId: "cat-technology", name: "AI & Sovereign Compute", slug: "ai-sovereign-compute", description: "IndiaAI mission, foundation models, GPU clusters, and AI regulation.", seoTitle: "Artificial Intelligence & Sovereign Compute India", seoDescription: "AI governance, domestic GPU clusters, and enterprise adoption.", priority: 1, status: "active" },
  { id: "sub-tech-chips", categoryId: "cat-technology", name: "Semiconductors & Telecom", slug: "semiconductors-telecom", description: "Domestic fabs, OSAT plants, 5G/6G networks, and chip design.", seoTitle: "India Semiconductor Mission & Telecom", seoDescription: "Chip manufacturing fabs, telecom spectrum, and electronics.", priority: 2, status: "active" },
  { id: "sub-tech-dpi", categoryId: "cat-technology", name: "DPI & Cybersecurity", slug: "dpi-cybersecurity", description: "UPI global rails, ONDC, DPDP compliance, and cyber defence.", seoTitle: "Digital Public Infrastructure & Cybersecurity", seoDescription: "DPI standards, data protection, and critical network security.", priority: 3, status: "active" },

  // Sports
  { id: "sub-spt-cricket", categoryId: "cat-sports", name: "Indian Cricket", slug: "indian-cricket", description: "Test series, white-ball analytics, IPL auctions, and Team India.", seoTitle: "Indian Cricket News, Tests & Analytics", seoDescription: "In-depth Team India coverage, domestic cricket, and match analysis.", priority: 1, status: "active" },
  { id: "sub-spt-olympics", categoryId: "cat-sports", name: "Olympics & Athletics", slug: "olympics-athletics", description: "Track and field, badminton, shooting, wrestling, and national camps.", seoTitle: "Indian Olympics & Athletics News", seoDescription: "Olympic qualifiers, athletics, and national sports federations.", priority: 2, status: "active" },
  { id: "sub-spt-chess", categoryId: "cat-sports", name: "Chess, Football & Leagues", slug: "chess-football-leagues", description: "Indian grandmasters, ISL football, kabaddi, and hockey leagues.", seoTitle: "Indian Chess, Hockey & Sporting Leagues", seoDescription: "Global chess championships, Indian football, and domestic leagues.", priority: 3, status: "active" },

  // Education
  { id: "sub-edu-higher", categoryId: "cat-education", name: "Universities & Research", slug: "universities-research", description: "IITs, central universities, NEP implementation, and global campuses.", seoTitle: "Higher Education & University News India", seoDescription: "Campus expansion, academic research grants, and NEP milestones.", priority: 1, status: "active" },
  { id: "sub-edu-exams", categoryId: "cat-education", name: "Competitive Exams & Admissions", slug: "competitive-exams-admissions", description: "UPSC, JEE, NEET, CUET calendars, and transparent testing reforms.", seoTitle: "Competitive Exams & Admissions India", seoDescription: "Exam schedules, regulatory reforms, and admission updates.", priority: 2, status: "active" },
  { id: "sub-edu-skills", categoryId: "cat-education", name: "EdTech & Skill India", slug: "edtech-skill-india", description: "Vocational institutes, AI literacy, and apprenticeship programmes.", seoTitle: "Vocational Training & Skill India", seoDescription: "Digital skilling, industrial apprenticeships, and school innovation.", priority: 3, status: "active" },

  // Health
  { id: "sub-hlth-policy", categoryId: "cat-health", name: "Public Health & Hospitals", slug: "public-health-hospitals", description: "AIIMS network, Ayushman Bharat, digital health records, and clinics.", seoTitle: "Public Health & Hospital Infrastructure India", seoDescription: "Healthcare access, tertiary hospitals, and digital health IDs.", priority: 1, status: "active" },
  { id: "sub-hlth-pharma", categoryId: "cat-health", name: "Medical Research & Pharma", slug: "medical-research-pharma", description: "Vaccines, clinical trials, generics manufacturing, and med-tech.", seoTitle: "Medical Research & Pharmaceuticals India", seoDescription: "Biotech breakthroughs, clinical diagnostics, and pharma exports.", priority: 2, status: "active" },
  { id: "sub-hlth-wellness", categoryId: "cat-health", name: "Nutrition & Preventive Care", slug: "nutrition-preventive-care", description: "Cardiometabolic health, mental wellness, and preventive screening.", seoTitle: "Nutrition & Preventive Healthcare", seoDescription: "Evidence-based nutrition, fitness, and chronic care guidance.", priority: 3, status: "active" },

  // Science
  { id: "sub-sci-isro", categoryId: "cat-science", name: "Space & ISRO", slug: "space-isro", description: "Sriharikota orbital missions, cryogenic propulsion, and Gaganyaan.", seoTitle: "ISRO Missions & Indian Space Science", seoDescription: "Launch schedules, Gaganyaan milestones, and deep-space probes.", priority: 1, status: "active" },
  { id: "sub-sci-deep", categoryId: "cat-science", name: "Physics, Biotech & Ocean", slug: "physics-biotech-ocean", description: "Quantum labs, genome sequencing, Samudrayaan, and clean fission.", seoTitle: "Deep Science, Quantum & Ocean Missions India", seoDescription: "Frontier physics, genomics, and deep-ocean exploration.", priority: 2, status: "active" },
  { id: "sub-sci-astronomy", categoryId: "cat-science", name: "Astronomy & Ephemeris", slug: "astronomy-ephemeris", description: "Observatories, solar activity, eclipses, and sidereal sky charts.", seoTitle: "Indian Observatories & Astronomical Events", seoDescription: "Celestial transits, solar observatories, and skywatching.", priority: 3, status: "active" },

  // Environment
  { id: "sub-env-energy", categoryId: "cat-environment", name: "Clean Energy & Grid", slug: "clean-energy-grid", description: "Solar parks, green hydrogen, pumped hydro, and grid storage.", seoTitle: "Renewable Energy & Green Hydrogen India", seoDescription: "Clean power auctions, solar corridors, and decarbonization.", priority: 1, status: "active" },
  { id: "sub-env-climate", categoryId: "cat-environment", name: "Climate, Monsoon & Water", slug: "climate-monsoon-water", description: "IMD forecasts, river basin management, and urban air quality.", seoTitle: "Climate Resilience, Monsoon & Water India", seoDescription: "Monsoon patterns, glacier hydrology, and clean air action.", priority: 2, status: "active" },
  { id: "sub-env-wildlife", categoryId: "cat-environment", name: "Forests & Wildlife", slug: "forests-wildlife", description: "Tiger reserves, wetlands conservation, biodiversity corridors, and forestry.", seoTitle: "Wildlife Conservation & Forests India", seoDescription: "National parks, Ramsar wetlands, and biodiversity protection.", priority: 3, status: "active" },

  // Automobile
  { id: "sub-auto-ev", categoryId: "cat-automobile", name: "Electric Vehicles & Batteries", slug: "electric-vehicles-batteries", description: "EV launches, gigafactories, charging highways, and two-wheeler EVs.", seoTitle: "Electric Vehicles & Battery Tech India", seoDescription: "EV market growth, charging infrastructure, and cell localization.", priority: 1, status: "active" },
  { id: "sub-auto-cars", categoryId: "cat-automobile", name: "Passenger & Commercial Fleet", slug: "passenger-commercial-fleet", description: "SUVs, hybrid powertrains, export hubs, and fleet logistics.", seoTitle: "Cars, SUVs & Commercial Vehicles India", seoDescription: "Vehicle launches, safety ratings, and domestic manufacturing.", priority: 2, status: "active" },
  { id: "sub-auto-policy", categoryId: "cat-automobile", name: "Road Safety & Emission Norms", slug: "road-safety-emission-norms", description: "BNCAP crash ratings, CAFE norms, ethanol blending, and tolling.", seoTitle: "Auto Policy, BNCAP & Emission Standards", seoDescription: "Safety regulations, flex-fuel policy, and transport modernization.", priority: 3, status: "active" },

  // Entertainment
  { id: "sub-ent-cinema", categoryId: "cat-entertainment", name: "Indian Cinema & Box Office", slug: "indian-cinema-box-office", description: "Hindi, Tamil, Telugu, Malayalam, Bengali, and Marathi cinema.", seoTitle: "Indian Cinema & Regional Film Industry News", seoDescription: "Film releases, box-office milestones, and filmmaker interviews.", priority: 1, status: "active" },
  { id: "sub-ent-ott", categoryId: "cat-entertainment", name: "OTT, Music & Stage", slug: "ott-music-stage", description: "Original streaming series, classical & indie music, and theatre.", seoTitle: "OTT Series, Music & Performing Arts India", seoDescription: "Streaming premieres, music festivals, and theatre coverage.", priority: 2, status: "active" },
  { id: "sub-ent-awards", categoryId: "cat-entertainment", name: "Festivals & Global Recognition", slug: "festivals-global-recognition", description: "IFFI, international film festivals, and National Film Awards.", seoTitle: "Film Festivals & Cultural Honors", seoDescription: "Global showcases and national cinema awards.", priority: 3, status: "active" },

  // Lifestyle
  { id: "sub-life-food", categoryId: "cat-lifestyle", name: "Culinary Craft & Regional Food", slug: "culinary-craft-regional-food", description: "Regional Indian kitchens, millet revival, and artisan dining.", seoTitle: "Indian Food, Culinary Heritage & Dining", seoDescription: "Regional cuisines, slow food, and contemporary gastronomy.", priority: 1, status: "active" },
  { id: "sub-life-design", categoryId: "cat-lifestyle", name: "Architecture & Urban Living", slug: "architecture-urban-living", description: "Sustainable homes, interior craft, handlooms, and design.", seoTitle: "Architecture, Handlooms & Urban Living", seoDescription: "Vernacular design, contemporary architecture, and craft.", priority: 2, status: "active" },
  { id: "sub-life-mindful", categoryId: "cat-lifestyle", name: "Mindfulness & Everyday Habits", slug: "mindfulness-everyday-habits", description: "Yoga traditions, digital balance, personal finance habits, and home.", seoTitle: "Mindful Living & Everyday Habits", seoDescription: "Practical routines, yoga, and balanced urban lifestyles.", priority: 3, status: "active" },

  // Travel
  { id: "sub-trv-heritage", categoryId: "cat-travel", name: "Heritage & Pilgrimage Circuits", slug: "heritage-pilgrimage-circuits", description: "UNESCO sites, temple corridors, forts, and living cultural towns.", seoTitle: "Indian Heritage & Spiritual Travel Circuits", seoDescription: "Architectural landmarks, spiritual circuits, and monument trails.", priority: 1, status: "active" },
  { id: "sub-trv-aviation", categoryId: "cat-travel", name: "Aviation, Rail & Cruises", slug: "aviation-rail-cruises", description: "New UDAN airports, international routes, luxury trains, and rivers.", seoTitle: "Indian Aviation & Scenic Rail Journeys", seoDescription: "Airport connectivity, airline expansion, and rail travel.", priority: 2, status: "active" },
  { id: "sub-trv-eco", categoryId: "cat-travel", name: "Himalayan & Coastal Trails", slug: "himalayan-coastal-trails", description: "Responsible mountain treks, Northeast valleys, and coastal retreats.", seoTitle: "Himalayan, Northeast & Coastal Travel India", seoDescription: "Sustainable mountain and coastal destinations across India.", priority: 3, status: "active" },

  // Culture
  { id: "sub-cul-heritage", categoryId: "cat-culture", name: "Heritage & Archaeology", slug: "heritage-archaeology", description: "ASI excavations, manuscript preservation, museums, and epigraphy.", seoTitle: "Indian Heritage, Archaeology & Museums", seoDescription: "Archaeological discoveries, archives, and temple restoration.", priority: 1, status: "active" },
  { id: "sub-cul-arts", categoryId: "cat-culture", name: "Classical Arts & Literature", slug: "classical-arts-literature", description: "Hindustani & Carnatic music, dance traditions, and regional literature.", seoTitle: "Classical Arts, Music & Literature India", seoDescription: "Performances, literary festivals, and regional literary traditions.", priority: 2, status: "active" },
  { id: "sub-cul-jyotish", categoryId: "cat-culture", name: "Vedic Panchang & Jyotish", slug: "vedic-panchang-jyotish", description: "Sidereal Gochar alerts, Tithi festivals, Nakshatra almanac, and Kundli.", seoTitle: "Vedic Panchang, Transits & Jyotish Traditions", seoDescription: "Daily Sidereal Panchang, planetary transits, and festival calendars.", priority: 3, status: "active" },

  // Trending
  { id: "sub-trd-explainers", categoryId: "cat-trending", name: "Viral Explainers & Fact-Checks", slug: "viral-explainers-fact-checks", description: "Verified context behind fast-moving headlines and public debates.", seoTitle: "Trending Explainers & Verified Context India", seoDescription: "Clear, verified reporting on trending national conversations.", priority: 1, status: "active" },
  { id: "sub-trd-pulse", categoryId: "cat-trending", name: "National Pulse & Most Read", slug: "national-pulse-most-read", description: "High-readership dispatches, civic debates, and breaking spotlights.", seoTitle: "Most Read & National Pulse India", seoDescription: "Top-read reports across politics, economy, science, and society.", priority: 2, status: "active" },
  { id: "sub-trd-spotlight", categoryId: "cat-trending", name: "Youth, Careers & Digital India", slug: "youth-careers-digital-india", description: "Tech careers, creator economy, public apps, and civic innovation.", seoTitle: "Youth, Digital India & Careers Trending", seoDescription: "Stories shaping young India's careers and digital culture.", priority: 3, status: "active" },
];

export const SEED_ARTICLES: Article[] = [];

export const SEED_LIVE_EVENTS: LiveEvent[] = [];

export const SEED_POLLS: Poll[] = [];

export const SEED_ADS: AdSlot[] = [];

export const SEED_NEWS_SOURCES: NewsSource[] = [
  { id: "src-1", name: "Press Information Bureau (PIB)", rssUrl: "https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1", category: "India", region: "New Delhi", priorityWeight: 10, isActive: true },
  { id: "src-2", name: "ISRO Mission Updates", rssUrl: "https://www.isro.gov.in/rss.xml", category: "Technology", region: "Bengaluru", priorityWeight: 9, isActive: true },
  { id: "src-3", name: "RBI Monetary & Press Releases", rssUrl: "https://rbi.org.in/scripts/rss.aspx", category: "Economy", region: "Mumbai", priorityWeight: 9, isActive: true },
  { id: "src-4", name: "Election Commission of India Bulletins", rssUrl: "https://eci.gov.in/rss", category: "Politics", region: "India", priorityWeight: 10, isActive: true },
];

export const SEED_INGESTED_FEEDS: IngestedFeedItem[] = [];

export const SEED_PARTIES: ElectionParty[] = [
  { code: "BJP", name: "Bharatiya Janata Party", alliance: "NDA", colorHex: "#EA661B" },
  { code: "INC", name: "Indian National Congress", alliance: "INDIA", colorHex: "#19AAED" },
  { code: "SP", name: "Samajwadi Party", alliance: "INDIA", colorHex: "#DC2626" },
  { code: "TMC", name: "All India Trinamool Congress", alliance: "INDIA", colorHex: "#16A34A" },
  { code: "DMK", name: "Dravida Munnetra Kazhagam", alliance: "INDIA", colorHex: "#B91C1C" },
  { code: "TDP", name: "Telugu Desam Party", alliance: "NDA", colorHex: "#EAB308" },
  { code: "JDU", name: "Janata Dal (United)", alliance: "NDA", colorHex: "#15803D" },
  { code: "SHS", name: "Shiv Sena", alliance: "NDA", colorHex: "#F97316" },
  { code: "AAP", name: "Aam Aadmi Party", alliance: "Others", colorHex: "#0284C7" },
  { code: "OTH", name: "Other Parties & Independents", alliance: "Others", colorHex: "#64748B" },
];

export const SEED_ELECTIONS: ElectionRecord[] = [
  {
    id: "elec-ls-2024",
    name: "18th Lok Sabha General Election 2024",
    slug: "lok-sabha-2024",
    electionType: "lok_sabha",
    state: "India (All States & UTs)",
    year: 2024,
    totalSeats: 543,
    majorityMark: 272,
    turnoutPct: 65.79,
    status: "completed",
    automationEnabled: true,
    lastSyncedAt: "2024-06-05T18:30:00.000Z",
    partyTallies: [
      { partyCode: "BJP", partyName: "Bharatiya Janata Party", alliance: "NDA", colorHex: "#EA661B", won: 240, leading: 0, voteSharePct: 36.56 },
      { partyCode: "INC", partyName: "Indian National Congress", alliance: "INDIA", colorHex: "#19AAED", won: 99, leading: 0, voteSharePct: 21.19 },
      { partyCode: "SP", partyName: "Samajwadi Party", alliance: "INDIA", colorHex: "#DC2626", won: 37, leading: 0, voteSharePct: 4.58 },
      { partyCode: "TMC", partyName: "All India Trinamool Congress", alliance: "INDIA", colorHex: "#16A34A", won: 29, leading: 0, voteSharePct: 4.37 },
      { partyCode: "DMK", partyName: "Dravida Munnetra Kazhagam", alliance: "INDIA", colorHex: "#B91C1C", won: 22, leading: 0, voteSharePct: 1.82 },
      { partyCode: "TDP", partyName: "Telugu Desam Party", alliance: "NDA", colorHex: "#EAB308", won: 16, leading: 0, voteSharePct: 1.98 },
      { partyCode: "JDU", partyName: "Janata Dal (United)", alliance: "NDA", colorHex: "#15803D", won: 12, leading: 0, voteSharePct: 1.25 },
      { partyCode: "SHS", partyName: "Shiv Sena", alliance: "NDA", colorHex: "#F97316", won: 7, leading: 0, voteSharePct: 1.15 },
      { partyCode: "OTH", partyName: "Other Parties & Independents", alliance: "Others", colorHex: "#64748B", won: 81, leading: 0, voteSharePct: 27.10 },
    ],
    results: [
      { id: "res-1", electionId: "elec-ls-2024", constituencyName: "Varanasi", constituencyCode: "UP-77", state: "Uttar Pradesh", reservedCategory: "GEN", candidateName: "Narendra Modi", partyCode: "BJP", alliance: "NDA", votes: 612970, voteSharePct: 54.24, runnerUpName: "Ajay Rai", runnerUpParty: "INC", margin: 152513, resultStatus: "won", isManuallyLocked: true },
      { id: "res-2", electionId: "elec-ls-2024", constituencyName: "Rae Bareli", constituencyCode: "UP-36", state: "Uttar Pradesh", reservedCategory: "GEN", candidateName: "Rahul Gandhi", partyCode: "INC", alliance: "INDIA", votes: 687649, voteSharePct: 66.17, runnerUpName: "Dinesh Pratap Singh", runnerUpParty: "BJP", margin: 390030, resultStatus: "won", isManuallyLocked: true },
      { id: "res-3", electionId: "elec-ls-2024", constituencyName: "Kannauj", constituencyCode: "UP-42", state: "Uttar Pradesh", reservedCategory: "GEN", candidateName: "Akhilesh Yadav", partyCode: "SP", alliance: "INDIA", votes: 642292, voteSharePct: 52.74, runnerUpName: "Subrat Pathak", runnerUpParty: "BJP", margin: 170922, resultStatus: "won", isManuallyLocked: true },
      { id: "res-4", electionId: "elec-ls-2024", constituencyName: "Gandhinagar", constituencyCode: "GJ-06", state: "Gujarat", reservedCategory: "GEN", candidateName: "Amit Shah", partyCode: "BJP", alliance: "NDA", votes: 1010972, voteSharePct: 76.48, runnerUpName: "Sonal Patel", runnerUpParty: "INC", margin: 744716, resultStatus: "won", isManuallyLocked: true },
      { id: "res-5", electionId: "elec-ls-2024", constituencyName: "Diamond Harbour", constituencyCode: "WB-21", state: "West Bengal", reservedCategory: "GEN", candidateName: "Abhishek Banerjee", partyCode: "TMC", alliance: "INDIA", votes: 1048230, voteSharePct: 68.48, runnerUpName: "Abhijit Das", runnerUpParty: "BJP", margin: 710930, resultStatus: "won", isManuallyLocked: true },
      { id: "res-6", electionId: "elec-ls-2024", constituencyName: "Guntur", constituencyCode: "AP-13", state: "Andhra Pradesh", reservedCategory: "GEN", candidateName: "Chandra Sekhar Pemmasani", partyCode: "TDP", alliance: "NDA", votes: 864948, voteSharePct: 60.68, runnerUpName: "Kilari Venkata Rosaiah", runnerUpParty: "OTH", margin: 344695, resultStatus: "won", isManuallyLocked: true },
      { id: "res-7", electionId: "elec-ls-2024", constituencyName: "Chennai Central", constituencyCode: "TN-04", state: "Tamil Nadu", reservedCategory: "GEN", candidateName: "Dayanidhi Maran", partyCode: "DMK", alliance: "INDIA", votes: 413848, voteSharePct: 56.65, runnerUpName: "Vinoj P. Selvam", runnerUpParty: "BJP", margin: 244689, resultStatus: "won", isManuallyLocked: true },
      { id: "res-8", electionId: "elec-ls-2024", constituencyName: "Nagpur", constituencyCode: "MH-10", state: "Maharashtra", reservedCategory: "GEN", candidateName: "Nitin Gadkari", partyCode: "BJP", alliance: "NDA", votes: 655027, voteSharePct: 54.08, runnerUpName: "Vikas Thakre", runnerUpParty: "INC", margin: 137603, resultStatus: "won", isManuallyLocked: true },
    ],
  },
  {
    id: "elec-ls-2019",
    name: "17th Lok Sabha General Election 2019",
    slug: "lok-sabha-2019",
    electionType: "lok_sabha",
    state: "India (All States & UTs)",
    year: 2019,
    totalSeats: 542,
    majorityMark: 272,
    turnoutPct: 67.40,
    status: "completed",
    automationEnabled: false,
    lastSyncedAt: "2019-05-24T12:00:00.000Z",
    partyTallies: [
      { partyCode: "BJP", partyName: "Bharatiya Janata Party", alliance: "NDA", colorHex: "#EA661B", won: 303, leading: 0, voteSharePct: 37.36 },
      { partyCode: "INC", partyName: "Indian National Congress", alliance: "INDIA", colorHex: "#19AAED", won: 52, leading: 0, voteSharePct: 19.49 },
      { partyCode: "DMK", partyName: "Dravida Munnetra Kazhagam", alliance: "INDIA", colorHex: "#B91C1C", won: 24, leading: 0, voteSharePct: 2.26 },
      { partyCode: "TMC", partyName: "All India Trinamool Congress", alliance: "INDIA", colorHex: "#16A34A", won: 22, leading: 0, voteSharePct: 4.07 },
      { partyCode: "SHS", partyName: "Shiv Sena", alliance: "NDA", colorHex: "#F97316", won: 18, leading: 0, voteSharePct: 2.10 },
      { partyCode: "JDU", partyName: "Janata Dal (United)", alliance: "NDA", colorHex: "#15803D", won: 16, leading: 0, voteSharePct: 1.46 },
      { partyCode: "OTH", partyName: "Other Parties & Independents", alliance: "Others", colorHex: "#64748B", won: 107, leading: 0, voteSharePct: 33.26 },
    ],
    results: [
      { id: "res-19-1", electionId: "elec-ls-2019", constituencyName: "Varanasi", constituencyCode: "UP-77", state: "Uttar Pradesh", reservedCategory: "GEN", candidateName: "Narendra Modi", partyCode: "BJP", alliance: "NDA", votes: 674664, voteSharePct: 63.62, runnerUpName: "Shalini Yadav", runnerUpParty: "SP", margin: 479505, resultStatus: "won" },
      { id: "res-19-2", electionId: "elec-ls-2019", constituencyName: "Wayanad", constituencyCode: "KL-04", state: "Kerala", reservedCategory: "GEN", candidateName: "Rahul Gandhi", partyCode: "INC", alliance: "INDIA", votes: 706367, voteSharePct: 64.67, runnerUpName: "P. P. Suneer", runnerUpParty: "OTH", margin: 431770, resultStatus: "won" },
    ],
  },
  {
    id: "elec-ls-2014",
    name: "16th Lok Sabha General Election 2014",
    slug: "lok-sabha-2014",
    electionType: "lok_sabha",
    state: "India (All States & UTs)",
    year: 2014,
    totalSeats: 543,
    majorityMark: 272,
    turnoutPct: 66.44,
    status: "completed",
    automationEnabled: false,
    lastSyncedAt: "2014-05-17T12:00:00.000Z",
    partyTallies: [
      { partyCode: "BJP", partyName: "Bharatiya Janata Party", alliance: "NDA", colorHex: "#EA661B", won: 282, leading: 0, voteSharePct: 31.00 },
      { partyCode: "INC", partyName: "Indian National Congress", alliance: "INDIA", colorHex: "#19AAED", won: 44, leading: 0, voteSharePct: 19.31 },
      { partyCode: "TMC", partyName: "All India Trinamool Congress", alliance: "Others", colorHex: "#16A34A", won: 34, leading: 0, voteSharePct: 3.84 },
      { partyCode: "SHS", partyName: "Shiv Sena", alliance: "NDA", colorHex: "#F97316", won: 18, leading: 0, voteSharePct: 1.85 },
      { partyCode: "TDP", partyName: "Telugu Desam Party", alliance: "NDA", colorHex: "#EAB308", won: 16, leading: 0, voteSharePct: 2.55 },
      { partyCode: "OTH", partyName: "Other Parties & Independents", alliance: "Others", colorHex: "#64748B", won: 149, leading: 0, voteSharePct: 41.45 },
    ],
    results: [
      { id: "res-14-1", electionId: "elec-ls-2014", constituencyName: "Vadodara", constituencyCode: "GJ-20", state: "Gujarat", reservedCategory: "GEN", candidateName: "Narendra Modi", partyCode: "BJP", alliance: "NDA", votes: 845464, voteSharePct: 72.75, runnerUpName: "Madhusudan Mistry", runnerUpParty: "INC", margin: 570128, resultStatus: "won" },
    ],
  },
  {
    id: "elec-mh-2024",
    name: "Maharashtra Vidhan Sabha Assembly Election",
    slug: "maharashtra-assembly-2024",
    electionType: "vidhan_sabha",
    state: "Maharashtra",
    year: 2024,
    totalSeats: 288,
    majorityMark: 145,
    turnoutPct: 66.05,
    status: "live",
    automationEnabled: true,
    lastSyncedAt: "2026-12-02T03:50:00.000Z",
    partyTallies: [
      { partyCode: "BJP", partyName: "Bharatiya Janata Party", alliance: "NDA", colorHex: "#EA661B", won: 118, leading: 14, voteSharePct: 26.77 },
      { partyCode: "SHS", partyName: "Shiv Sena", alliance: "NDA", colorHex: "#F97316", won: 50, leading: 7, voteSharePct: 12.38 },
      { partyCode: "INC", partyName: "Indian National Congress", alliance: "INDIA", colorHex: "#19AAED", won: 14, leading: 2, voteSharePct: 12.42 },
      { partyCode: "OTH", partyName: "Other Parties & Independents", alliance: "Others", colorHex: "#64748B", won: 74, leading: 9, voteSharePct: 48.43 },
    ],
    results: [
      { id: "res-mh-1", electionId: "elec-mh-2024", constituencyName: "Nagpur South West", constituencyCode: "MH-AC-52", state: "Maharashtra", reservedCategory: "GEN", candidateName: "Devendra Fadnavis", partyCode: "BJP", alliance: "NDA", votes: 129401, voteSharePct: 56.88, runnerUpName: "Prafulla Gudadhe", runnerUpParty: "INC", margin: 39710, resultStatus: "won" },
      { id: "res-mh-2", electionId: "elec-mh-2024", constituencyName: "Kopri-Pachpakhadi", constituencyCode: "MH-AC-147", state: "Maharashtra", reservedCategory: "GEN", candidateName: "Eknath Shinde", partyCode: "SHS", alliance: "NDA", votes: 159060, voteSharePct: 78.40, runnerUpName: "Kedar Dighe", runnerUpParty: "OTH", margin: 120717, resultStatus: "won" },
      { id: "res-mh-3", electionId: "elec-mh-2024", constituencyName: "Worli", constituencyCode: "MH-AC-182", state: "Maharashtra", reservedCategory: "GEN", candidateName: "Aaditya Thackeray", partyCode: "OTH", alliance: "INDIA", votes: 63324, voteSharePct: 45.10, runnerUpName: "Milind Deora", runnerUpParty: "SHS", margin: 8801, resultStatus: "leading" },
    ],
  },
  {
    id: "elec-up-2022",
    name: "Uttar Pradesh Vidhan Sabha Election 2022",
    slug: "uttar-pradesh-assembly-2022",
    electionType: "vidhan_sabha",
    state: "Uttar Pradesh",
    year: 2022,
    totalSeats: 403,
    majorityMark: 202,
    turnoutPct: 60.67,
    status: "completed",
    automationEnabled: false,
    lastSyncedAt: "2022-03-11T16:00:00.000Z",
    partyTallies: [
      { partyCode: "BJP", partyName: "Bharatiya Janata Party", alliance: "NDA", colorHex: "#EA661B", won: 255, leading: 0, voteSharePct: 41.29 },
      { partyCode: "SP", partyName: "Samajwadi Party", alliance: "INDIA", colorHex: "#DC2626", won: 111, leading: 0, voteSharePct: 32.06 },
      { partyCode: "INC", partyName: "Indian National Congress", alliance: "INDIA", colorHex: "#19AAED", won: 2, leading: 0, voteSharePct: 2.33 },
      { partyCode: "OTH", partyName: "Other Parties & Independents", alliance: "Others", colorHex: "#64748B", won: 35, leading: 0, voteSharePct: 24.32 },
    ],
    results: [
      { id: "res-up-1", electionId: "elec-up-2022", constituencyName: "Gorakhpur Urban", constituencyCode: "UP-AC-322", state: "Uttar Pradesh", reservedCategory: "GEN", candidateName: "Yogi Adityanath", partyCode: "BJP", alliance: "NDA", votes: 165499, voteSharePct: 66.16, runnerUpName: "Subhawati Upendra Dutt Shukla", runnerUpParty: "SP", margin: 103390, resultStatus: "won", isManuallyLocked: true },
      { id: "res-up-2", electionId: "elec-up-2022", constituencyName: "Karhal", constituencyCode: "UP-AC-110", state: "Uttar Pradesh", reservedCategory: "GEN", candidateName: "Akhilesh Yadav", partyCode: "SP", alliance: "INDIA", votes: 148197, voteSharePct: 60.12, runnerUpName: "S. P. Singh Baghel", runnerUpParty: "BJP", margin: 67504, resultStatus: "won", isManuallyLocked: true },
    ],
  },
  {
    id: "elec-dl-2020",
    name: "Delhi Legislative Assembly Election 2020",
    slug: "delhi-assembly-2020",
    electionType: "vidhan_sabha",
    state: "Delhi NCR",
    year: 2020,
    totalSeats: 70,
    majorityMark: 36,
    turnoutPct: 62.59,
    status: "completed",
    automationEnabled: false,
    lastSyncedAt: "2020-02-12T10:00:00.000Z",
    partyTallies: [
      { partyCode: "AAP", partyName: "Aam Aadmi Party", alliance: "Others", colorHex: "#0284C7", won: 62, leading: 0, voteSharePct: 53.57 },
      { partyCode: "BJP", partyName: "Bharatiya Janata Party", alliance: "NDA", colorHex: "#EA661B", won: 8, leading: 0, voteSharePct: 38.51 },
      { partyCode: "INC", partyName: "Indian National Congress", alliance: "INDIA", colorHex: "#19AAED", won: 0, leading: 0, voteSharePct: 4.26 },
    ],
    results: [
      { id: "res-dl-1", electionId: "elec-dl-2020", constituencyName: "New Delhi", constituencyCode: "DL-AC-40", state: "Delhi NCR", reservedCategory: "GEN", candidateName: "Arvind Kejriwal", partyCode: "AAP", alliance: "Others", votes: 46758, voteSharePct: 61.10, runnerUpName: "Sunil Kumar Yadav", runnerUpParty: "BJP", margin: 21697, resultStatus: "won", isManuallyLocked: true },
    ],
  },
];

export const SEED_STORIES: NewsStory[] = [];

export const SEED_POSTERS: PosterDesign[] = [];

export const SEED_DEFAULT_USERS: Array<AuthUser & { passwordHash?: string }> = [];
