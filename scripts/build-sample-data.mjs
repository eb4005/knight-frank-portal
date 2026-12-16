// Builds data/properties.json from the FICTIONAL sample listings below.
// Usage: node scripts/build-sample-data.mjs
//
// Every listing is sample data (isSample: true), clearly labelled in the UI.
// Only the inputs are written by hand. Derived fields are calculated so the
// numbers are always consistent:
//   region        ← country (data/countries.json)
//   netIncome     ← price × yield
//   priceUsd etc. ← fixed demo FX rates (data/fx.json)
// When Knight Frank's real dataset arrives, an import script converts it into
// the same shape; the app does not change.
import { readFileSync, writeFileSync } from "node:fs";

const fx = JSON.parse(readFileSync(new URL("../data/fx.json", import.meta.url))).rates;
const countryRegions = JSON.parse(
  readFileSync(new URL("../data/countries.json", import.meta.url)),
).regions;

const m = 1_000_000;

const listings = [
  // ───────────── EUROPE ─────────────
  {
    id: "rhine-gateway-logistics-park", name: "Rhine Gateway Logistics Park", city: "Duisburg", country: "Germany",
    assetClass: "industrial", subType: "Logistics warehouse", size: 68000, sizeBasis: "GLA",
    price: 92 * m, currency: "EUR", yield: 6.8, tenure: "freehold", wault: 8.5, occupancy: 100, yearBuilt: 2019,
    tenants: "Single let to a pan-European 3PL operator", strategy: "Core-plus", lat: 51.43, lng: 6.76,
    summary: "Modern, single-let cross-dock warehouse beside Europe's largest inland port.",
    description: "A 68,000 sq m Grade A logistics facility completed in 2019 on a 14 ha site at the Duisburg port cluster. It is let to a pan-European third-party logistics operator, with 8.5 years remaining and annual CPI-linked indexation.",
    highlights: ["8.5-year WAULT with CPI-linked indexation", "Tri-modal access: rail, road and Rhine barge", "12.2 m clear height, 74 dock doors", "BREEAM Very Good, rooftop solar installed"],
  },
  {
    id: "randstad-cross-dock-hub", name: "Randstad Cross-Dock Hub", city: "Tilburg", country: "Netherlands",
    assetClass: "industrial", subType: "Logistics warehouse", size: 41500, sizeBasis: "GLA",
    price: 58 * m, currency: "EUR", yield: 6.6, tenure: "freehold", wault: 6.2, occupancy: 100, yearBuilt: 2017,
    tenants: "Two e-commerce fulfilment occupiers", strategy: "Core-plus", lat: 51.56, lng: 5.09,
    summary: "Multi-let e-commerce hub on the Rotterdam–Antwerp–Ruhr logistics corridor.",
    description: "A 41,500 sq m distribution centre in Tilburg, one of the Netherlands' top logistics hotspots. It is let to two e-commerce fulfilment occupiers on staggered leases, giving an average 6.2 years of secure income.",
    highlights: ["Prime Dutch logistics corridor location", "Two tenants on staggered expiries", "Low site coverage (52%) offers expansion land", "Rents 8% below market estimate"],
  },
  {
    id: "coslada-urban-logistics", name: "Coslada Urban Logistics Portfolio", city: "Madrid", country: "Spain",
    assetClass: "industrial", subType: "Urban logistics portfolio", size: 36200, sizeBasis: "GLA",
    price: 74 * m, currency: "EUR", yield: 7.1, tenure: "leasehold", leaseYearsRemaining: 62, wault: 4.1, occupancy: 96, yearBuilt: 2008,
    tenants: "11 last-mile and parcel occupiers", strategy: "Value-add", lat: 40.42, lng: -3.56,
    summary: "Four last-mile warehouses 12 minutes from central Madrid and Barajas airport.",
    description: "A portfolio of four urban logistics units close to Madrid-Barajas airport, held on a long ground lease. Rents are under-rented, giving value-add potential through lease events and refurbishment.",
    highlights: ["Last-mile location inside the M-40 ring road", "11 tenants spread the occupier risk", "Reversionary rents ~12% above passing", "62 years remaining on the ground lease"],
  },
  {
    id: "saint-priest-distribution-centre", name: "Saint-Priest Distribution Centre", city: "Lyon", country: "France",
    assetClass: "industrial", subType: "Logistics warehouse", size: 52000, sizeBasis: "GLA",
    price: 81 * m, currency: "EUR", yield: 6.2, tenure: "freehold", wault: 5.4, occupancy: 95, yearBuilt: 2015,
    tenants: "National grocery retailer and a parcel carrier", strategy: "Core-plus", lat: 45.7, lng: 4.94,
    summary: "Grocery-anchored distribution centre in Lyon's prime eastern logistics belt.",
    description: "A 52,000 sq m distribution centre in Saint-Priest, the core of the Lyon logistics market on the north–south European corridor. It is anchored by a national grocery retailer that has invested significantly in the site.",
    highlights: ["Anchor tenant with significant on-site investment", "Direct A43 / A46 motorway access", "Lyon vacancy below 3%", "Temperature-controlled section (8,000 sq m)"],
  },
  {
    id: "main-valley-data-centre", name: "Main Valley Data Centre", city: "Frankfurt", country: "Germany",
    assetClass: "industrial", subType: "Data centre", size: 18000, sizeBasis: "GIA",
    price: 310 * m, currency: "EUR", yield: 5.4, tenure: "freehold", wault: 12, occupancy: 100, yearBuilt: 2021,
    tenants: "Global hyperscale cloud provider", strategy: "Core", lat: 50.11, lng: 8.68,
    summary: "Hyperscale-let 36 MW data centre in Europe's largest interconnection market.",
    description: "A 36 MW powered data centre let to a global hyperscale cloud provider on a 15-year lease with 12 years remaining. Frankfurt is Europe's leading data centre and interconnection hub.",
    highlights: ["36 MW secured grid capacity", "12-year unexpired term to a hyperscaler", "Adjacent to the DE-CIX interconnection ecosystem", "Power and cooling costs passed through to the tenant"],
  },
  {
    id: "vistula-logistics-campus", name: "Vistula Logistics Campus", city: "Warsaw", country: "Poland",
    assetClass: "industrial", subType: "Logistics park", size: 95000, sizeBasis: "GLA",
    price: 128 * m, currency: "EUR", yield: 7.4, tenure: "freehold", wault: 4.8, occupancy: 92, yearBuilt: 2020,
    tenants: "14 tenants including two European retailers", strategy: "Core-plus", lat: 52.23, lng: 21.01,
    summary: "Off-market 95,000 sq m logistics campus serving Central and Eastern Europe.",
    description: "An off-market, five-building logistics campus on the Warsaw ring road. Its euro-denominated leases and a diverse tenant base offer a yield premium over Western Europe, with Polish market fundamentals behind it.",
    highlights: ["Off-market opportunity: NDA required", "Euro-denominated, indexed leases", "8% vacancy offers letting upside", "Five modern buildings completed since 2020"],
  },
  {
    id: "rue-de-courcelles-offices", name: "Rue de Courcelles Office Building", city: "Paris", country: "France",
    assetClass: "offices", subType: "Grade A office", size: 14800, sizeBasis: "NLA",
    price: 265 * m, currency: "EUR", yield: 4.1, tenure: "freehold", wault: 7.6, occupancy: 100, yearBuilt: 1912,
    tenants: "Law firm and private bank", strategy: "Core", lat: 48.88, lng: 2.3,
    summary: "Fully refurbished Haussmann-era office building in the Paris Central Business District.",
    description: "A landmark Haussmann-style building comprehensively refurbished in 2022 to a high environmental standard. It is fully let to a leading law firm and a private bank in Paris's tightest office sub-market.",
    highlights: ["Paris CBD: vacancy under 2%", "Refurbished in 2022, HQE Excellent", "Two blue-chip professional services tenants", "Rare freehold of an entire building"],
  },
  {
    id: "porta-nuova-retail-gallery", name: "Porta Nuova Retail Gallery", city: "Milan", country: "Italy",
    assetClass: "retail", subType: "Shopping centre", size: 32000, sizeBasis: "GLA",
    price: 145 * m, currency: "EUR", yield: 6.9, tenure: "freehold", wault: 5.1, occupancy: 97, yearBuilt: 2012,
    tenants: "85 units, fashion and food & beverage led", strategy: "Core-plus", lat: 45.48, lng: 9.19,
    summary: "Dominant urban shopping gallery in Milan's fastest-growing business district.",
    description: "A 32,000 sq m urban retail gallery at the base of Milan's Porta Nuova business district, with 14 million visitors a year. Its tenant line-up is fashion and food & beverage led, and turnover-linked rents bring additional upside.",
    highlights: ["14 million annual visitors", "Turnover rents on top of base rent", "Metro interchange on site", "97% occupancy across 85 units"],
  },
  {
    id: "alfama-riverside-hotel", name: "Alfama Riverside Hotel", city: "Lisbon", country: "Portugal",
    assetClass: "hotels", subType: "Lifestyle hotel", size: 12400, sizeBasis: "GIA", keys: 168,
    price: 96 * m, currency: "EUR", yield: 5.6, tenure: "freehold", wault: 18, occupancy: 100, yearBuilt: 2018,
    tenants: "Leased to an international lifestyle hotel operator", strategy: "Core", lat: 38.71, lng: -9.13,
    summary: "168-key lifestyle hotel on Lisbon's waterfront, on a long lease to an operator.",
    description: "A 168-room lifestyle hotel overlooking the Tagus river in the historic Alfama district. It is let on a 25-year lease (18 years remaining) to an international operator, with indexed rent and a top-up linked to the hotel's turnover.",
    highlights: ["18 years remaining on an indexed lease", "Hotel occupancy of 84% in 2025", "Rooftop bar and riverside terrace", "Lisbon tourism at record levels"],
  },
  {
    id: "zuidas-quarter", name: "Zuidas Quarter", city: "Amsterdam", country: "Netherlands",
    assetClass: "mixed-use", subType: "Office, residential & retail", size: 46000, sizeBasis: "GIA",
    price: 410 * m, currency: "EUR", yield: 4.6, tenure: "leasehold", leaseYearsRemaining: 87, wault: 8.2, occupancy: 98, yearBuilt: 2022,
    tenants: "Offices, 180 apartments and ground-floor retail", strategy: "Core", lat: 52.34, lng: 4.87,
    summary: "New mixed-use block in Amsterdam's international business district.",
    description: "A 2022-built mixed-use scheme of offices, 180 rental apartments and ground-floor shops in Amsterdam Zuidas. The ground lease (erfpacht) has been bought off for its remaining term, so no ground rent is payable.",
    highlights: ["Three income streams spread the risk", "Ground rent paid off for the full term", "BREEAM Outstanding", "Next to Amsterdam Zuid station"],
  },
  {
    id: "grand-canal-office-development", name: "Grand Canal Office Development", city: "Dublin", country: "Ireland",
    assetClass: "offices", subType: "Office development (forward funding)", size: 22000, sizeBasis: "NLA",
    price: 160 * m, currency: "EUR", yield: null, tenure: "freehold", yearBuilt: 2028,
    tenants: "38% pre-let to a technology company", strategy: "Development", lat: 53.34, lng: -6.24,
    summary: "Forward-funding opportunity for a Grade A office building in Dublin's Docklands.",
    description: "A forward-funding opportunity for a 22,000 sq m Grade A office building with full planning permission, due to complete in 2028. A technology company has pre-let 38%, and the developer guarantees the rent on the rest during letting.",
    highlights: ["Full planning consent secured", "38% pre-let to a technology occupier", "Targeting a 6.5% yield on cost", "Developer rent guarantee on the unlet space"],
  },
  {
    id: "munich-international-school-campus", name: "Munich International School Campus", city: "Munich", country: "Germany",
    assetClass: "other", subType: "Education campus", size: 21000, sizeBasis: "GIA",
    price: 78 * m, currency: "EUR", yield: 5.9, tenure: "freehold", wault: 25, occupancy: 100, yearBuilt: 2016,
    tenants: "Leased to an international schools operator", strategy: "Core", lat: 48.18, lng: 11.58,
    summary: "Purpose-built international school on a 25-year lease to a schools operator.",
    description: "A purpose-built campus for 1,400 pupils in northern Munich. It is let to an international schools operator on a 25-year lease with annual CPI indexation, giving long, bond-like income.",
    highlights: ["25-year lease with annual CPI uplifts", "1,400 pupils with a waiting list", "Long-income asset that holds up through cycles", "Sports hall and 4G pitches included"],
  },

  // ───────────── UK ─────────────
  {
    id: "moorgate-place", name: "Moorgate Place", city: "London", country: "United Kingdom",
    assetClass: "offices", subType: "Grade A office", size: 21500, sizeBasis: "NLA",
    price: 285 * m, currency: "GBP", yield: 5.2, tenure: "freehold", wault: 9.1, occupancy: 100, yearBuilt: 2018,
    tenants: "Insurance group and global consultancy", strategy: "Core", lat: 51.518, lng: -0.089,
    summary: "Prime City of London office building beside the Elizabeth line.",
    description: "A 21,500 sq m Grade A office building completed in 2018, moments from Moorgate's Elizabeth line station. It is fully let to an insurance group and a global consultancy, with 9.1 years of average unexpired term.",
    highlights: ["9.1-year average unexpired term to strong tenants", "Elizabeth line station within 2 minutes' walk", "BREEAM Excellent, EPC A", "Rare City freehold"],
  },
  {
    id: "spinningfields-exchange", name: "Spinningfields Exchange", city: "Manchester", country: "United Kingdom",
    assetClass: "offices", subType: "Grade A office", size: 15200, sizeBasis: "NLA",
    price: 96 * m, currency: "GBP", yield: 6.4, tenure: "freehold", wault: 7.3, occupancy: 100, yearBuilt: 2016,
    tenants: "Bank, law firm and government department", strategy: "Core-plus", lat: 53.48, lng: -2.25,
    summary: "Multi-let Grade A offices in Manchester's prime business district.",
    description: "A 15,200 sq m Grade A office building in Spinningfields, Manchester's prime business district. It is let to three tenants, including a government department, and its rents are below the new prime level in the area.",
    highlights: ["Government-backed income (40% of rent)", "Prime Manchester rents now at £42 per sq ft", "EPC B, with a clear path to A", "Freehold"],
  },
  {
    id: "colmore-row-house", name: "Colmore Row House", city: "Birmingham", country: "United Kingdom",
    assetClass: "offices", subType: "Office", size: 11800, sizeBasis: "NLA",
    price: 62 * m, currency: "GBP", yield: 6.9, tenure: "leasehold", leaseYearsRemaining: 110, wault: 5.8, occupancy: 94, yearBuilt: 2009,
    tenants: "Six professional services occupiers", strategy: "Core-plus", lat: 52.48, lng: -1.9,
    summary: "Well-let office building on Birmingham's premier business street.",
    description: "An 11,800 sq m office building on Colmore Row, Birmingham's central business district. It is held on a 125-year ground lease (110 years remaining) at a peppercorn rent, and is let to six professional services firms.",
    highlights: ["Higher yield than comparable London offices", "Peppercorn ground rent (no meaningful ground rent)", "HS2 regeneration nearby", "Six tenants spread the risk"],
  },
  {
    id: "quartermile-two", name: "Quartermile Two", city: "Edinburgh", country: "United Kingdom",
    assetClass: "offices", subType: "Grade A office", size: 9600, sizeBasis: "NLA",
    price: 48 * m, currency: "GBP", yield: 6.1, tenure: "freehold", wault: 6.8, occupancy: 100, yearBuilt: 2014,
    tenants: "Asset manager and technology company", strategy: "Core-plus", lat: 55.94, lng: -3.19,
    summary: "Grade A offices in Edinburgh's leading mixed-use regeneration quarter.",
    description: "A 9,600 sq m Grade A office building in the Quartermile regeneration quarter, overlooking The Meadows. It is let to an asset manager and a technology company, in a market with a severe shortage of Grade A space.",
    highlights: ["Under 1 year of Grade A supply in Edinburgh", "Owned outright (Scottish equivalent of freehold)", "6.8 years of average unexpired term", "Parkside setting in the city centre"],
  },
  {
    id: "m1-junction-15-distribution-park", name: "M1 Junction 15 Distribution Park", city: "Northampton", country: "United Kingdom",
    assetClass: "industrial", subType: "Logistics warehouse", size: 74000, sizeBasis: "GLA",
    price: 118 * m, currency: "GBP", yield: 5.3, tenure: "freehold", wault: 11.5, occupancy: 100, yearBuilt: 2021,
    tenants: "Single let to a national retailer", strategy: "Core", lat: 52.2, lng: -0.9,
    summary: "Golden Triangle 'big box' warehouse let to a national retailer for 11.5 years.",
    description: "A 74,000 sq m distribution warehouse in the UK's Golden Triangle logistics region, which can reach 90% of the population within a four-hour drive. It is single-let to a national retailer, with rent reviews every five years.",
    highlights: ["11.5 years of income with five-yearly reviews", "Golden Triangle location (90% of UK within 4 hours)", "15 m clear height, BREEAM Excellent", "Direct access to M1 junction 15"],
  },
  {
    id: "southern-care-home-portfolio", name: "Southern Care Home Portfolio", city: "Southampton", country: "United Kingdom",
    assetClass: "other", subType: "Care homes (6 homes)", size: 24000, sizeBasis: "GIA",
    price: 84 * m, currency: "GBP", yield: 6.75, tenure: "freehold", wault: 24, occupancy: 100, yearBuilt: 2015,
    tenants: "Leased to a regional care operator", strategy: "Core", lat: 50.9, lng: -1.4,
    summary: "Six modern care homes on 25-year inflation-linked leases. Confidential.",
    description: "A confidential sale of six purpose-built care homes (420 beds) across Hampshire. They are let to a regional operator on 25-year leases with annual inflation-linked increases (capped at 4%), and the homes rated Good or Outstanding by the regulator.",
    highlights: ["24-year unexpired term with inflation-linked uplifts", "420 beds, all with en-suite wet rooms", "Ageing population drives long-term demand", "Confidential: NDA required"],
  },
  {
    id: "cribbs-gate-retail-park", name: "Cribbs Gate Retail Park", city: "Bristol", country: "United Kingdom",
    assetClass: "retail", subType: "Retail park", size: 28500, sizeBasis: "GLA",
    price: 52 * m, currency: "GBP", yield: 7.8, tenure: "freehold", wault: 6.4, occupancy: 100, yearBuilt: 2004,
    tenants: "Food store, homewares and discount retailers", strategy: "Core-plus", lat: 51.52, lng: -2.59,
    summary: "Fully let, food-store-anchored retail park in a dominant Bristol location.",
    description: "A 28,500 sq m retail park anchored by a food store, next to a regional shopping centre. It is fully let to value and essential retailers, and its rents are sustainable at the current level.",
    highlights: ["Food store anchor (35% of income)", "Rents low as a share of tenants' sales", "Fully let, 1,100 parking spaces", "7.8% yield"],
  },
  {
    id: "bloomsbury-square-hotel", name: "Bloomsbury Square Hotel", city: "London", country: "United Kingdom",
    assetClass: "hotels", subType: "Upscale hotel", size: 9800, sizeBasis: "GIA", keys: 214,
    price: 138 * m, currency: "GBP", yield: 4.9, tenure: "leasehold", leaseYearsRemaining: 94, wault: 20, occupancy: 100, yearBuilt: 1930,
    tenants: "Leased to an international upscale brand", strategy: "Core", lat: 51.52, lng: -0.125,
    summary: "214-key upscale hotel in central London on a 20-year indexed lease.",
    description: "A 214-room upscale hotel occupying a period building on a Bloomsbury garden square. It is let to an international hotel brand on a lease with 20 years remaining, and the rent rises in line with inflation (between 1% and 4% a year).",
    highlights: ["20-year lease with inflation-linked rent (1–4%)", "London hotel occupancy at 83%", "Fully renovated in 2023", "Walking distance to the British Museum"],
  },

  // ───────────── USA ─────────────
  {
    id: "lone-star-logistics-center", name: "Lone Star Logistics Center", city: "Dallas", country: "United States",
    assetClass: "industrial", subType: "Logistics warehouse", size: 88000, sizeBasis: "GLA",
    price: 112 * m, currency: "USD", yield: 5.6, tenure: "freehold", wault: 7.2, occupancy: 100, yearBuilt: 2022,
    tenants: "Two national distribution occupiers", strategy: "Core", lat: 32.9, lng: -96.97,
    summary: "New Class A distribution center near DFW airport.",
    description: "A 950,000 sq ft Class A logistics facility completed in 2022 in the Dallas–Fort Worth airport submarket. It is let to two national distribution occupiers with fixed rental increases of 3.5% a year.",
    highlights: ["3.5% annual rent increases", "Dallas–Fort Worth: largest US industrial market by absorption", "36 ft clear height, ESFR sprinklers", "Fee simple (US equivalent of freehold)"],
  },
  {
    id: "park-avenue-south-tower", name: "Park Avenue South Tower", city: "New York", country: "United States",
    assetClass: "offices", subType: "Trophy office", size: 38000, sizeBasis: "NLA",
    price: 640 * m, currency: "USD", yield: 5.1, tenure: "freehold", wault: 10.4, occupancy: 97, yearBuilt: 2019,
    tenants: "Financial services and media tenants", strategy: "Core", lat: 40.74, lng: -73.99,
    summary: "Trophy Midtown South tower. Confidential, off-market process.",
    description: "A confidential, off-market sale of a 2019-built trophy office tower in Midtown South, Manhattan's tightest office sub-market. It is 97% let to financial services and media tenants, with over 10 years of average remaining lease term.",
    highlights: ["Off-market: NDA required", "10.4 years of average remaining lease term", "LEED Platinum, WELL certified", "Midtown South trophy vacancy under 5%"],
  },
  {
    id: "south-congress-offices", name: "South Congress Offices", city: "Austin", country: "United States",
    assetClass: "offices", subType: "Creative office", size: 16500, sizeBasis: "NLA",
    price: 142 * m, currency: "USD", yield: 6.8, tenure: "freehold", wault: 4.2, occupancy: 82, yearBuilt: 2017,
    tenants: "Technology and creative tenants", strategy: "Value-add", lat: 30.25, lng: -97.75,
    summary: "Value-add creative office campus in Austin's most popular neighbourhood.",
    description: "A 178,000 sq ft creative office campus on South Congress. It is currently 82% let, giving a new owner the chance to raise income by letting the remaining space as Austin's tech-driven office demand recovers.",
    highlights: ["18% vacancy to let up", "Popular, walkable South Congress location", "Rooftop terraces and dedicated parking", "Bought at well below replacement cost"],
  },
  {
    id: "brickell-bay-hotel", name: "Brickell Bay Hotel", city: "Miami", country: "United States",
    assetClass: "hotels", subType: "Upper-upscale hotel", size: 24000, sizeBasis: "GIA", keys: 285,
    price: 210 * m, currency: "USD", yield: 6.3, tenure: "freehold", occupancy: 100, yearBuilt: 2016,
    tenants: "Managed under a global brand agreement", strategy: "Core-plus", lat: 25.76, lng: -80.19,
    summary: "285-key waterfront hotel in Miami's Brickell financial district.",
    description: "A 285-room upper-upscale hotel on Biscayne Bay, run under a management agreement with a global hotel brand. It has a strong mix of corporate and leisure guests, plus 2,000 sq m of meeting space.",
    highlights: ["Average revenue per room up 9% year on year", "Waterfront with a private marina", "2,000 sq m of conference space", "Brand management agreement can be terminated on sale"],
  },
  {
    id: "sonoran-commons-shopping-center", name: "Sonoran Commons Shopping Center", city: "Phoenix", country: "United States",
    assetClass: "retail", subType: "Grocery-anchored centre", size: 41000, sizeBasis: "GLA",
    price: 88 * m, currency: "USD", yield: 7.6, tenure: "freehold", wault: 6.9, occupancy: 96, yearBuilt: 2007,
    tenants: "Anchored by a national grocer", strategy: "Core-plus", lat: 33.45, lng: -112.07,
    summary: "Grocery-anchored neighbourhood centre in one of the fastest-growing US metros.",
    description: "A 441,000 sq ft shopping centre anchored by a national grocer in north Phoenix, where the population is growing fast. Its essential-needs tenants have proven resilient to e-commerce.",
    highlights: ["Population within 3 miles growing 2.4% a year", "Grocer sales 30% above the national average", "96% occupied, 40 tenants", "7.6% yield"],
  },
  {
    id: "loudoun-data-campus", name: "Loudoun Data Campus", city: "Ashburn", country: "United States",
    assetClass: "industrial", subType: "Data centre", size: 24000, sizeBasis: "GIA",
    price: 480 * m, currency: "USD", yield: 5.9, tenure: "freehold", wault: 11, occupancy: 100, yearBuilt: 2020,
    tenants: "Two hyperscale cloud providers", strategy: "Core", lat: 39.04, lng: -77.49,
    summary: "48 MW data center campus in 'Data Center Alley', the world's largest market.",
    description: "A two-building, 48 MW data center campus in Ashburn, Virginia, the world's largest data center market. Both buildings are let to hyperscale cloud providers on triple-net leases, where the tenants pay all running costs.",
    highlights: ["48 MW of critical IT capacity", "Triple-net leases to two hyperscalers", "Grid power capacity in the region is scarce", "11 years of average remaining lease term"],
  },
  {
    id: "seaport-life-sciences-building", name: "Seaport Life Sciences Building", city: "Boston", country: "United States",
    assetClass: "other", subType: "Life sciences / laboratory", size: 19000, sizeBasis: "NLA",
    price: 265 * m, currency: "USD", yield: 5.7, tenure: "freehold", wault: 9.5, occupancy: 100, yearBuilt: 2021,
    tenants: "Two publicly listed biotech companies", strategy: "Core", lat: 42.35, lng: -71.04,
    summary: "Purpose-built lab building in Boston's Seaport innovation district.",
    description: "A 205,000 sq ft purpose-built laboratory and office building in Boston's Seaport district, part of the world's leading life sciences cluster. It is let to two listed biotech companies.",
    highlights: ["Boston: world's leading life sciences cluster", "Specialist lab fit-out (60/40 lab-to-office)", "9.5 years of average remaining lease term", "Rare purpose-built lab space"],
  },

  // ───────────── MIDDLE EAST ─────────────
  {
    id: "marina-crescent-hotel", name: "Marina Crescent Hotel", city: "Dubai", country: "United Arab Emirates",
    assetClass: "hotels", subType: "Upscale hotel", size: 28000, sizeBasis: "GIA", keys: 320,
    price: 450 * m, currency: "AED", yield: 7.4, tenure: "freehold", occupancy: 100, yearBuilt: 2015,
    tenants: "Managed by an international brand", strategy: "Core-plus", lat: 25.08, lng: 55.14,
    summary: "320-key branded hotel in Dubai Marina, owned outright in a freehold zone.",
    description: "A 320-room upscale hotel in Dubai Marina, within a designated freehold area where foreign buyers can own property outright. It is run by an international brand and benefits from record visitor numbers to Dubai and year-round demand.",
    highlights: ["Dubai hotel occupancy at 78%", "Freehold ownership open to foreign investors", "Beach access, 5 food & beverage outlets", "No income tax on rental income"],
  },
  {
    id: "saadiyat-shore-resort", name: "Saadiyat Shore Resort", city: "Abu Dhabi", country: "United Arab Emirates",
    assetClass: "hotels", subType: "Luxury resort", size: 31000, sizeBasis: "GIA", keys: 240,
    price: 780 * m, currency: "AED", yield: 6.1, tenure: "freehold", occupancy: 100, yearBuilt: 2019,
    tenants: "Managed by a luxury brand", strategy: "Core", lat: 24.54, lng: 54.43,
    summary: "240-key luxury beach resort beside Saadiyat's cultural district.",
    description: "A 240-key luxury resort on Saadiyat Island beach, near Abu Dhabi's museums and cultural district. Average room rates are among the highest in the region.",
    highlights: ["Among the highest average room rates in the UAE", "400 m of private beach", "Cultural district drives year-round demand", "Freehold"],
  },
  {
    id: "downtown-boulevard-hotel", name: "Downtown Boulevard Hotel", city: "Dubai", country: "United Arab Emirates",
    assetClass: "hotels", subType: "Upper-midscale hotel", size: 15000, sizeBasis: "GIA", keys: 190,
    price: 320 * m, currency: "AED", yield: 8.2, tenure: "leasehold", leaseYearsRemaining: 45, occupancy: 100, yearBuilt: 2017,
    tenants: "Operated under a franchise agreement", strategy: "Core-plus", lat: 25.19, lng: 55.27,
    summary: "190-key franchised hotel steps from Dubai Mall: a high-yield entry point.",
    description: "A 190-room upper-midscale hotel in Downtown Dubai, a short walk from Dubai Mall. It is held on a 45-year lease and offers one of the highest yields in Dubai's hotel market.",
    highlights: ["8.2% yield", "Walking distance to Dubai Mall", "Rebrand option on sale", "45 years remaining on the lease"],
  },
  {
    id: "jebel-ali-logistics-hub", name: "Jebel Ali Logistics Hub", city: "Dubai", country: "United Arab Emirates",
    assetClass: "industrial", subType: "Logistics warehouse", size: 56000, sizeBasis: "GLA",
    price: 260 * m, currency: "AED", yield: 8.4, tenure: "leasehold", leaseYearsRemaining: 30, wault: 5.5, occupancy: 100, yearBuilt: 2018,
    tenants: "Regional distributor and freight forwarder", strategy: "Core-plus", lat: 25.01, lng: 55.1,
    summary: "Free-zone logistics hub next to Jebel Ali Port, the region's largest.",
    description: "A 56,000 sq m logistics facility in the Jebel Ali Free Zone, next to the Middle East's largest port. Tenants benefit from customs-free trade, and rents are paid in US-dollar-pegged dirhams.",
    highlights: ["Free-zone benefits: no customs duty", "Next to Jebel Ali Port and Al Maktoum airport", "Income in dirhams, pegged to the US dollar", "8.4% yield"],
  },
  {
    id: "olaya-business-gate", name: "Olaya Business Gate", city: "Riyadh", country: "Saudi Arabia",
    assetClass: "offices", subType: "Grade A office", size: 34000, sizeBasis: "NLA",
    price: 690 * m, currency: "SAR", yield: 7.2, tenure: "freehold", wault: 6.1, occupancy: 99, yearBuilt: 2020,
    tenants: "Government-related entities and banks", strategy: "Core-plus", lat: 24.69, lng: 46.68,
    summary: "Grade A tower on Riyadh's main business corridor, near fully let.",
    description: "A 34,000 sq m Grade A office tower on Olaya Street. Demand is driven by Vision 2030 and the rule requiring multinationals to have a regional headquarters in Riyadh, and Grade A vacancy is close to zero.",
    highlights: ["Riyadh Grade A vacancy below 2%", "Regional headquarters rule drives demand", "99% let, mainly to government-related tenants", "Freehold"],
  },
  {
    id: "al-malqa-mixed-use-quarter", name: "Al Malqa Mixed-Use Quarter", city: "Riyadh", country: "Saudi Arabia",
    assetClass: "mixed-use", subType: "Retail, office & residential", size: 52000, sizeBasis: "GIA",
    price: 540 * m, currency: "SAR", yield: 7.9, tenure: "freehold", wault: 5.2, occupancy: 93, yearBuilt: 2021,
    tenants: "Retail, offices and 210 apartments", strategy: "Core-plus", lat: 24.8, lng: 46.61,
    summary: "Confidential: mixed-use community in north Riyadh's prime growth area.",
    description: "A confidential sale of a 2021-built mixed-use scheme in Al Malqa, combining retail, offices and 210 serviced apartments. North Riyadh is the city's main area of growth.",
    highlights: ["Confidential: NDA required", "Three income streams", "North Riyadh rents growing over 10% a year", "7.9% yield"],
  },

  // ───────────── ASIA ─────────────
  {
    id: "marina-view-office-tower", name: "Marina View Office Tower", city: "Singapore", country: "Singapore",
    assetClass: "offices", subType: "Grade A office", size: 28000, sizeBasis: "NLA",
    price: 720 * m, currency: "SGD", yield: 3.9, tenure: "leasehold", leaseYearsRemaining: 82, wault: 4.6, occupancy: 98, yearBuilt: 2011,
    tenants: "Banks and technology companies", strategy: "Core", lat: 1.28, lng: 103.85,
    summary: "Grade A tower in Marina Bay, Singapore's prime financial district.",
    description: "A 28,000 sq m Grade A office tower in Marina Bay, held on a 99-year government lease (82 years remaining). It is let to global banks and technology companies.",
    highlights: ["Marina Bay: Singapore's prime business district", "Very little new office supply until 2028", "Green Mark Platinum", "98% let"],
  },
  {
    id: "ginza-garden-hotel", name: "Ginza Garden Hotel", city: "Tokyo", country: "Japan",
    assetClass: "hotels", subType: "Upscale hotel", size: 14000, sizeBasis: "GIA", keys: 260,
    price: 24_000 * m, currency: "JPY", yield: 4.3, tenure: "freehold", wault: 15, occupancy: 100, yearBuilt: 2019,
    tenants: "Leased to a Japanese hotel operator", strategy: "Core", lat: 35.67, lng: 139.77,
    summary: "260-key upscale hotel in Ginza on a fixed lease to a Japanese operator.",
    description: "A 260-room upscale hotel in Ginza, Tokyo's premier shopping district. It is let on a fixed-term lease to a domestic operator, with 15 years remaining and a top-up rent linked to the hotel's turnover.",
    highlights: ["15-year fixed lease plus turnover-linked rent", "Inbound tourism to Japan at record levels", "Ginza: prime shopping location", "Low-cost yen financing available"],
  },
  {
    id: "kowloon-harbour-hotel", name: "Kowloon Harbour Hotel", city: "Hong Kong", country: "Hong Kong",
    assetClass: "hotels", subType: "Upscale hotel", size: 21000, sizeBasis: "GIA", keys: 340,
    price: 1_650 * m, currency: "HKD", yield: 5.1, tenure: "leasehold", leaseYearsRemaining: 50, occupancy: 100, yearBuilt: 2010,
    tenants: "Owner-operated, management contract available", strategy: "Value-add", lat: 22.3, lng: 114.17,
    summary: "340-key harbour-view hotel in Tsim Sha Tsui with repositioning upside.",
    description: "A 340-room hotel in Tsim Sha Tsui with views of Victoria Harbour. The buyer can bring in a new operator or brand and refurbish the rooms to lift room rates toward those of nearby competitors.",
    highlights: ["Harbour views from 60% of rooms", "Potential to reposition and rebrand", "Mainland China visitor numbers recovering", "Currency pegged to the US dollar"],
  },
  {
    id: "seminyak-beach-resort", name: "Seminyak Beach Resort", city: "Bali", country: "Indonesia",
    assetClass: "hotels", subType: "Resort", size: 26000, sizeBasis: "GIA", keys: 180,
    price: 74 * m, currency: "USD", yield: 8.6, tenure: "leasehold", leaseYearsRemaining: 30, occupancy: 100, yearBuilt: 2014,
    tenants: "Operated by an Asian resort brand", strategy: "Value-add", lat: -8.69, lng: 115.16,
    summary: "180-key beachfront resort with villa expansion land: high-yield hospitality.",
    description: "A 180-key beachfront resort in Seminyak, held on a 30-year lease (the usual structure for foreign investors in Indonesia). It includes land for 24 additional pool villas.",
    highlights: ["8.6% yield", "Planning approved for 24 additional villas", "Average revenue per room up 14% since 2023", "Income in US dollars"],
  },
  {
    id: "navi-mumbai-data-centre", name: "Navi Mumbai Data Centre", city: "Mumbai", country: "India",
    assetClass: "industrial", subType: "Data centre", size: 20000, sizeBasis: "GIA",
    price: 14_500 * m, currency: "INR", yield: 8.1, tenure: "freehold", wault: 10, occupancy: 100, yearBuilt: 2023,
    tenants: "Hyperscale and enterprise customers", strategy: "Core-plus", lat: 19.03, lng: 73.03,
    summary: "30 MW data centre in India's largest data centre hub.",
    description: "A 30 MW data centre completed in 2023 in Navi Mumbai, the landing point for most of India's subsea internet cables. It is let to a mix of hyperscale and enterprise customers on long contracts.",
    highlights: ["30 MW, with expansion land for 20 MW more", "Mumbai has over half of India's data centre capacity", "8.1% yield in a fast-growing market", "Freehold"],
  },
  {
    id: "tuas-logistics-hub", name: "Tuas Logistics Hub", city: "Singapore", country: "Singapore",
    assetClass: "industrial", subType: "Ramp-up logistics", size: 46000, sizeBasis: "GLA",
    price: 165 * m, currency: "SGD", yield: 5.8, tenure: "leasehold", leaseYearsRemaining: 30, wault: 4.4, occupancy: 100, yearBuilt: 2016,
    tenants: "Third-party logistics and electronics occupiers", strategy: "Core", lat: 1.32, lng: 103.64,
    summary: "Multi-storey ramp-up warehouse next to the new Tuas Mega Port.",
    description: "A 46,000 sq m multi-storey logistics building with ramps so lorries can reach every floor. It sits next to the Tuas Mega Port, which will become the world's largest fully automated container terminal.",
    highlights: ["Next to Tuas Mega Port", "Lorry ramps serve every floor", "Fully let to logistics and electronics firms", "Government land lease (JTC), 30 years remaining"],
  },
  {
    id: "saigon-riverside-hotel", name: "Saigon Riverside Hotel", city: "Ho Chi Minh City", country: "Vietnam",
    assetClass: "hotels", subType: "Upscale hotel", size: 19000, sizeBasis: "GIA", keys: 230,
    price: 96 * m, currency: "USD", yield: 7.8, tenure: "leasehold", leaseYearsRemaining: 41, occupancy: 100, yearBuilt: 2018,
    tenants: "Managed by an international brand", strategy: "Core-plus", lat: 10.78, lng: 106.7,
    summary: "Confidential: branded riverside hotel in District 1.",
    description: "A confidential sale of a 230-room upscale hotel on the Saigon River in District 1. It is run by an international brand, and Vietnam is one of Asia's fastest-growing tourism markets.",
    highlights: ["Confidential: NDA required", "7.8% yield", "Vietnam: one of Asia's fastest-growing tourism markets", "Income in US dollars"],
  },

  // ───────────── AUSTRALIA ─────────────
  {
    id: "harbourside-office-tower", name: "Harbourside Office Tower", city: "Sydney", country: "Australia",
    assetClass: "offices", subType: "Premium office", size: 31000, sizeBasis: "NLA",
    price: 540 * m, currency: "AUD", yield: 5.4, tenure: "freehold", wault: 7.8, occupancy: 96, yearBuilt: 2015,
    tenants: "Bank, insurer and law firm", strategy: "Core", lat: -33.86, lng: 151.2,
    summary: "Premium-grade tower on Sydney's western harbour corridor.",
    description: "A 31,000 sq m premium-grade office tower in the Sydney CBD with harbour views. It is let to a bank, an insurer and a law firm, with fixed rent increases of 3.75% a year.",
    highlights: ["Fixed 3.75% annual rent increases", "6-star energy rating (NABERS Energy)", "Harbour views from upper floors", "Freehold"],
  },
  {
    id: "westgate-logistics-estate", name: "Westgate Logistics Estate", city: "Melbourne", country: "Australia",
    assetClass: "industrial", subType: "Logistics estate", size: 62000, sizeBasis: "GLA",
    price: 138 * m, currency: "AUD", yield: 5.9, tenure: "freehold", wault: 6.3, occupancy: 100, yearBuilt: 2019,
    tenants: "Four national logistics occupiers", strategy: "Core", lat: -37.8, lng: 144.88,
    summary: "Four-building logistics estate in Melbourne's tightly supplied west.",
    description: "A four-building, 62,000 sq m logistics estate in Melbourne's western industrial area, near the port and the main motorways. It is fully let with fixed rent increases.",
    highlights: ["Western Melbourne vacancy around 1%", "Fixed 3.5% annual rent increases", "Close to the Port of Melbourne", "Four tenants spread the risk"],
  },
  {
    id: "broadbeach-ocean-hotel", name: "Broadbeach Ocean Hotel", city: "Gold Coast", country: "Australia",
    assetClass: "hotels", subType: "Beachfront hotel", size: 24000, sizeBasis: "GIA", keys: 280,
    price: 168 * m, currency: "AUD", yield: 7.3, tenure: "freehold", occupancy: 100, yearBuilt: 2012,
    tenants: "Managed by a global brand", strategy: "Core-plus", lat: -28.03, lng: 153.43,
    summary: "280-key beachfront hotel in Broadbeach, the Gold Coast's leisure hub.",
    description: "A 280-room beachfront hotel in Broadbeach, next to the convention centre and casino precinct. Demand is driven by both leisure visitors and conferences, and the 2032 Brisbane Olympics should add a further boost.",
    highlights: ["7.3% yield", "Next to the Gold Coast Convention Centre", "2032 Olympics boost expected", "Freehold beachfront site"],
  },
  {
    id: "kelvin-grove-student-residences", name: "Kelvin Grove Student Residences", city: "Brisbane", country: "Australia",
    assetClass: "other", subType: "Purpose-built student accommodation", size: 18000, sizeBasis: "GIA",
    price: 92 * m, currency: "AUD", yield: 6.4, tenure: "freehold", occupancy: 99, yearBuilt: 2020,
    tenants: "720 beds, operated by a specialist manager", strategy: "Core-plus", lat: -27.45, lng: 153.01,
    summary: "720-bed student residence next to a major Brisbane university campus.",
    description: "A 720-bed purpose-built student residence opposite a major university campus. Occupancy has been 99% for three consecutive years, as student numbers grow faster than the supply of beds.",
    highlights: ["99% occupancy for three academic years", "Student numbers growing faster than bed supply", "Next to the university campus", "Freehold"],
  },
  {
    id: "swan-valley-shopping-centre", name: "Swan Valley Shopping Centre", city: "Perth", country: "Australia",
    assetClass: "retail", subType: "Sub-regional shopping centre", size: 36000, sizeBasis: "GLA",
    price: 115 * m, currency: "AUD", yield: 7.1, tenure: "freehold", wault: 5.9, occupancy: 98, yearBuilt: 2009,
    tenants: "Two supermarkets, discount department store", strategy: "Core-plus", lat: -31.89, lng: 115.95,
    summary: "Twin-supermarket sub-regional centre in a fast-growing Perth corridor.",
    description: "A 36,000 sq m sub-regional shopping centre anchored by two supermarkets and a discount department store. It serves one of Perth's fastest-growing residential areas.",
    highlights: ["Two supermarket anchors", "Catchment population growing 3% a year", "98% let, 75 specialty shops", "7.1% yield"],
  },

  // ───────────── AFRICA ─────────────
  {
    id: "sandton-central-office-park", name: "Sandton Central Office Park", city: "Johannesburg", country: "South Africa",
    assetClass: "offices", subType: "Office park", size: 24000, sizeBasis: "NLA",
    price: 1_250 * m, currency: "ZAR", yield: 9.6, tenure: "freehold", wault: 5.6, occupancy: 95, yearBuilt: 2013,
    tenants: "Financial services and mining houses", strategy: "Core-plus", lat: -26.11, lng: 28.05,
    summary: "Green-certified office park in Sandton, Africa's richest square mile.",
    description: "A three-building office park in the Sandton CBD with a Green Star rating and backup power and water. It is let to financial services firms and mining companies.",
    highlights: ["9.6% yield", "Full backup power and water", "4-star Green Star rating", "Close to Sandton Gautrain station"],
  },
  {
    id: "waterfront-bay-hotel", name: "Waterfront Bay Hotel", city: "Cape Town", country: "South Africa",
    assetClass: "hotels", subType: "Upscale hotel", size: 17000, sizeBasis: "GIA", keys: 210,
    price: 1_450 * m, currency: "ZAR", yield: 8.9, tenure: "freehold", occupancy: 100, yearBuilt: 2011,
    tenants: "Managed by an international brand", strategy: "Core-plus", lat: -33.9, lng: 18.42,
    summary: "210-key hotel at the V&A Waterfront with Table Mountain views.",
    description: "A 210-room upscale hotel at Cape Town's V&A Waterfront, Africa's most visited destination. Tourism has fully recovered, with average room rates now above pre-pandemic levels.",
    highlights: ["8.9% yield", "V&A Waterfront: 24 million visitors a year", "Views of Table Mountain", "Average room rate above 2019 level"],
  },
  {
    id: "nairobi-gateway-logistics-park", name: "Nairobi Gateway Logistics Park", city: "Nairobi", country: "Kenya",
    assetClass: "industrial", subType: "Logistics park", size: 38000, sizeBasis: "GLA",
    price: 46 * m, currency: "USD", yield: 9.4, tenure: "leasehold", leaseYearsRemaining: 92, wault: 6, occupancy: 100, yearBuilt: 2021,
    tenants: "Multinational consumer-goods distributors", strategy: "Core-plus", lat: -1.32, lng: 36.92,
    summary: "Grade A logistics park on the Nairobi–Mombasa corridor, with rents in US dollars.",
    description: "An EDGE-certified Grade A logistics park near Jomo Kenyatta International Airport, let to multinational consumer-goods distributors. Rents are paid in US dollars, which removes currency risk for foreign investors.",
    highlights: ["9.4% yield, rents in US dollars", "Gateway to the East African Community market", "EDGE green certification", "99-year lease, 92 years remaining"],
  },
  {
    id: "victoria-island-mixed-use", name: "Victoria Island Mixed-Use Development", city: "Lagos", country: "Nigeria",
    assetClass: "mixed-use", subType: "Development (office, retail & residential)", size: 40000, sizeBasis: "GIA",
    price: 120 * m, currency: "USD", yield: null, tenure: "leasehold", leaseYearsRemaining: 99, yearBuilt: 2029,
    tenants: "Pre-development: planning approved", strategy: "Development", lat: 6.43, lng: 3.42,
    summary: "Joint-venture development opportunity on Victoria Island, Lagos.",
    description: "A joint-venture opportunity to develop a 40,000 sq m mixed-use scheme on Victoria Island, Lagos's main business district. Planning is approved, and an experienced local development partner is in place.",
    highlights: ["Planning approved", "Experienced local joint-venture partner", "Development profit target of 20%+", "Rents agreed in US dollars"],
  },

  // ───────────── REST OF THE WORLD ─────────────
  {
    id: "faria-lima-corporate-tower", name: "Faria Lima Corporate Tower", city: "São Paulo", country: "Brazil",
    assetClass: "offices", subType: "Triple-A office", size: 29000, sizeBasis: "NLA",
    price: 980 * m, currency: "BRL", yield: 8.7, tenure: "freehold", wault: 5.2, occupancy: 97, yearBuilt: 2017,
    tenants: "Investment banks and asset managers", strategy: "Core-plus", lat: -23.58, lng: -46.68,
    summary: "Triple-A tower on Avenida Faria Lima, Latin America's leading financial address.",
    description: "A 29,000 sq m triple-A office tower on Avenida Faria Lima. It is let to investment banks and asset managers, with rents rising each year in line with inflation (IPCA).",
    highlights: ["8.7% yield, inflation-linked rents", "LEED Gold", "97% let", "Latin America's leading financial district"],
  },
  {
    id: "golden-horseshoe-distribution-centre", name: "Golden Horseshoe Distribution Centre", city: "Toronto", country: "Canada",
    assetClass: "industrial", subType: "Logistics warehouse", size: 54000, sizeBasis: "GLA",
    price: 128 * m, currency: "CAD", yield: 5.5, tenure: "freehold", wault: 8, occupancy: 100, yearBuilt: 2020,
    tenants: "National grocery distributor", strategy: "Core", lat: 43.65, lng: -79.61,
    summary: "Single-let distribution centre near Toronto Pearson airport.",
    description: "A 580,000 sq ft distribution centre in the Greater Toronto Area, close to Pearson airport and the 401 and 407 highways. It is let to a national grocery distributor on a net lease with 8 years remaining.",
    highlights: ["8-year net lease to an essential-goods tenant", "Toronto: one of the lowest-vacancy markets in North America", "Close to Highways 401 and 407", "Freehold"],
  },
  {
    id: "polanco-lifestyle-centre", name: "Polanco Lifestyle Centre", city: "Mexico City", country: "Mexico",
    assetClass: "retail", subType: "Lifestyle centre", size: 27000, sizeBasis: "GLA",
    price: 1_900 * m, currency: "MXN", yield: 9.1, tenure: "freehold", wault: 4.9, occupancy: 96, yearBuilt: 2015,
    tenants: "Luxury, fashion and dining", strategy: "Core-plus", lat: 19.43, lng: -99.2,
    summary: "Open-air luxury and lifestyle centre in Polanco, Mexico City.",
    description: "A 27,000 sq m open-air lifestyle centre in Polanco, Mexico City's most affluent neighbourhood. It is let to luxury brands, fashion retailers and restaurants, many of whom pay rent in US dollars.",
    highlights: ["9.1% yield", "Affluent Polanco catchment", "40% of rent paid in US dollars", "96% let"],
  },
  {
    id: "false-creek-mixed-use-quarter", name: "False Creek Mixed-Use Quarter", city: "Vancouver", country: "Canada",
    assetClass: "mixed-use", subType: "Residential, office & retail", size: 33000, sizeBasis: "GIA",
    price: 310 * m, currency: "CAD", yield: 4.8, tenure: "freehold", wault: 6.5, occupancy: 99, yearBuilt: 2019,
    tenants: "Rental apartments, offices and retail", strategy: "Core", lat: 49.27, lng: -123.12,
    summary: "Waterfront mixed-use block with 260 rental apartments in Vancouver.",
    description: "A 2019-built waterfront mixed-use scheme with 260 rental apartments, offices and ground-floor shops. Vancouver has one of the lowest rental vacancy rates in North America.",
    highlights: ["Vancouver rental vacancy around 1%", "Apartments are 62% of income", "Waterfront seawall location", "Freehold"],
  },
];

// IDs of the listings that require an NDA before full details are shown.
const confidential = new Set([
  "vistula-logistics-campus",
  "main-valley-data-centre",
  "southern-care-home-portfolio",
  "park-avenue-south-tower",
  "al-malqa-mixed-use-quarter",
  "saigon-riverside-hotel",
]);

// Confidential deals get a neutral public id, because a name-based id like
// "vistula-logistics-campus" would reveal the asset in links before the NDA.
const offMarketId = new Map([...confidential].map((id, k) => [id, `off-market-${1001 + k}`]));

const underOffer = new Set(["brickell-bay-hotel"]);

// ───────────── Images ─────────────
// Sample photos are CC0 / public domain stock (see public/images/credits.json),
// illustrative only: they do not show the actual (fictional) buildings.
const IMG = (key) => `/images/properties/${key}.jpg`;
const range = (prefix, n) => Array.from({ length: n }, (_, k) => `${prefix}-${k + 1}`);
const POOLS = {
  industrial: range("industrial", 5),
  datacentre: range("datacentre", 3),
  office: [...range("office", 7), "city-1", "city-2"],
  resort: ["hotel-2", "hotel-3", "hotel-4", "hotel-5", "hotel-7"], // hotel-8 is near-identical to hotel-2
  cityHotel: ["hotel-1", "hotel-6", "city-1", "city-2"],
  retail: range("retail", 3),
  mixed: range("mixed", 7),
  education: ["education-1", "education-2", "mixed-6"],
  care: ["mixed-6", "mixed-7", "mixed-5"],
};
const RESORT_HOTELS = new Set([
  "alfama-riverside-hotel", "brickell-bay-hotel", "marina-crescent-hotel", "saadiyat-shore-resort",
  "seminyak-beach-resort", "broadbeach-ocean-hotel", "waterfront-bay-hotel",
]);

function poolFor(l) {
  if (l.subType.toLowerCase().includes("data centre")) return POOLS.datacentre;
  if (l.assetClass === "industrial") return POOLS.industrial;
  if (l.assetClass === "offices") return POOLS.office;
  if (l.assetClass === "hotels") return RESORT_HOTELS.has(l.id) ? POOLS.resort : POOLS.cityHotel;
  if (l.assetClass === "retail") return POOLS.retail;
  if (l.assetClass === "mixed-use") return POOLS.mixed;
  if (/care/i.test(l.subType)) return POOLS.care;
  if (/school|education|student/i.test(l.subType)) return POOLS.education;
  return POOLS.office; // e.g. life sciences
}

/**
 * Main photo + two gallery photos. Each pool hands out its photos in turn, so
 * main photos only repeat once a pool's photos have all been used.
 */
const poolCursor = new Map();
function imagesFor(l) {
  const pool = poolFor(l);
  const start = poolCursor.get(pool) ?? 0;
  poolCursor.set(pool, start + 1);
  return [0, 1, 2].map((k) => IMG(pool[(start + k) % pool.length]));
}

// ───────────── Build ─────────────
const round = (n) => Math.round(n);
const errors = [];

const properties = listings.map((l, i) => {
  const region = countryRegions[l.country];
  if (!region) errors.push(`${l.id}: no region for country "${l.country}"`);
  const rate = fx[l.currency];
  if (!rate) errors.push(`${l.id}: no FX rate for ${l.currency}`);

  const netIncome = l.yield == null ? 0 : round((l.price * l.yield) / 100);
  // Stagger listing dates over the last ~4 months so "Newest" sorting is meaningful.
  const listedAt = new Date(Date.UTC(2026, 11, 10) - i * 2.3 * 86_400_000)
    .toISOString()
    .slice(0, 10);

  return {
    id: offMarketId.get(l.id) ?? l.id,
    name: l.name,
    city: l.city,
    country: l.country,
    region,
    assetClass: l.assetClass,
    subType: l.subType,
    size: l.size,
    sizeBasis: l.sizeBasis,
    ...(l.keys && { keys: l.keys }),
    price: l.price,
    currency: l.currency,
    priceUsd: round(l.price * rate),
    netIncome,
    netIncomeUsd: round(netIncome * rate),
    yield: l.yield,
    tenure: l.tenure,
    ...(l.leaseYearsRemaining && { leaseYearsRemaining: l.leaseYearsRemaining }),
    ...(l.wault && { wault: l.wault }),
    ...(l.occupancy && { occupancy: l.occupancy }),
    ...(l.yearBuilt && { yearBuilt: l.yearBuilt }),
    ...(l.tenants && { tenants: l.tenants }),
    strategy: l.strategy,
    summary: l.summary,
    description: l.description,
    highlights: l.highlights,
    images: imagesFor(l),
    lat: l.lat,
    lng: l.lng,
    confidential: confidential.has(l.id),
    status: underOffer.has(l.id) ? "under-offer" : "active",
    isSample: true,
    listedAt,
  };
});

const ids = new Set();
for (const p of properties) {
  if (ids.has(p.id)) errors.push(`duplicate id ${p.id}`);
  ids.add(p.id);
}

if (errors.length) {
  console.error("Sample data errors:\n" + errors.join("\n"));
  process.exit(1);
}

writeFileSync(
  new URL("../data/properties.json", import.meta.url),
  JSON.stringify(properties, null, 2) + "\n",
);

// Summary so the build is easy to sanity-check.
const count = (key) =>
  properties.reduce((acc, p) => ((acc[p[key]] = (acc[p[key]] ?? 0) + 1), acc), {});
console.log(`Wrote ${properties.length} sample properties to data/properties.json`);
console.log("By region:", count("region"));
console.log("By asset class:", count("assetClass"));
console.log("Confidential:", properties.filter((p) => p.confidential).length);
