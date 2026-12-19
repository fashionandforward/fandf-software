export type MasterCollectionKey =
  | "products"
  | "categories"
  | "brands"
  | "customers"
  | "vendors";

const PRODUCT_SAMPLES: Record<string, string>[] = [
  { shortCode: "FCS01", name: "Formal Cotton Shirt - White", category: "Formal Shirts", hsnCode: "6205" },
  { shortCode: "FCS02", name: "Formal Cotton Shirt - Sky Blue", category: "Formal Shirts", hsnCode: "6205" },
  { shortCode: "FTS03", name: "Formal Twill Shirt - Navy", category: "Formal Shirts", hsnCode: "6205" },
  { shortCode: "CCS04", name: "Checkered Casual Shirt - Red/Black", category: "Casual Shirts", hsnCode: "6205" },
  { shortCode: "LCS05", name: "Linen Mandarin Collar Shirt - Olive", category: "Linen Shirts", hsnCode: "6205" },
  { shortCode: "LCS06", name: "Linen Half Sleeve Shirt - Beige", category: "Linen Shirts", hsnCode: "6205" },
  { shortCode: "OXS07", name: "Oxford Button-Down Shirt - Light Pink", category: "Casual Shirts", hsnCode: "6205" },
  { shortCode: "DCS08", name: "Denim Casual Shirt - Washed Blue", category: "Denim Shirts", hsnCode: "6205" },
  { shortCode: "PRS09", name: "Printed Resort Shirt - Tropical", category: "Casual Shirts", hsnCode: "6205" },
  { shortCode: "FLS10", name: "Flannel Plaid Shirt - Charcoal", category: "Flannel & Check Shirts", hsnCode: "6205" },
  { shortCode: "SDJ11", name: "Slim Fit Denim Jeans - Indigo", category: "Denim Jeans", hsnCode: "6203" },
  { shortCode: "STJ12", name: "Straight Fit Denim Jeans - Dark Wash", category: "Denim Jeans", hsnCode: "6203" },
  { shortCode: "TSJ13", name: "Tapered Stretch Jeans - Jet Black", category: "Slim Fit Jeans", hsnCode: "6203" },
  { shortCode: "DDJ14", name: "Distressed Denim Jeans - Ice Blue", category: "Denim Jeans", hsnCode: "6203" },
  { shortCode: "CHT15", name: "Chinos Trouser - Khaki", category: "Chinos & Khakis", hsnCode: "6203" },
  { shortCode: "CHT16", name: "Chinos Trouser - Navy Blue", category: "Chinos & Khakis", hsnCode: "6203" },
  { shortCode: "CHT17", name: "Chinos Trouser - Olive Green", category: "Chinos & Khakis", hsnCode: "6203" },
  { shortCode: "FPT18", name: "Formal Pleated Trouser - Charcoal", category: "Formal Trousers", hsnCode: "6203" },
  { shortCode: "FFT19", name: "Formal Flat Front Trouser - Black", category: "Formal Trousers", hsnCode: "6203" },
  { shortCode: "LDT20", name: "Linen Drawstring Trouser - Cream", category: "Linen Trousers", hsnCode: "6203" },
  { shortCode: "POL21", name: "Polo T-Shirt - Classic Navy", category: "Polo T-Shirts", hsnCode: "6105" },
  { shortCode: "POL22", name: "Polo T-Shirt - Bottle Green", category: "Polo T-Shirts", hsnCode: "6105" },
  { shortCode: "POL23", name: "Striped Collar Polo - White/Maroon", category: "Polo T-Shirts", hsnCode: "6105" },
  { shortCode: "POL24", name: "Tipped Collar Polo - Black", category: "Polo T-Shirts", hsnCode: "6105" },
  { shortCode: "RNT25", name: "Crew Neck Cotton T-Shirt - White", category: "Round Neck T-Shirts", hsnCode: "6109" },
  { shortCode: "RNT26", name: "Crew Neck Cotton T-Shirt - Jet Black", category: "Round Neck T-Shirts", hsnCode: "6109" },
  { shortCode: "OST27", name: "Oversized Drop-Shoulder Tee - Sage", category: "Oversized T-Shirts", hsnCode: "6109" },
  { shortCode: "HNT28", name: "Henley Full Sleeve T-Shirt - Rust", category: "Henley T-Shirts", hsnCode: "6109" },
  { shortCode: "VNT29", name: "V-Neck Modal T-Shirt - Heather Grey", category: "V-Neck T-Shirts", hsnCode: "6109" },
  { shortCode: "GST30", name: "Graphic Streetwear Tee - Charcoal", category: "Round Neck T-Shirts", hsnCode: "6109" },
  { shortCode: "BLZ31", name: "Single Breasted Blazer - Charcoal", category: "Blazers & Sport Coats", hsnCode: "6203" },
  { shortCode: "BLZ32", name: "Linen Summer Blazer - Sand", category: "Blazers & Sport Coats", hsnCode: "6203" },
  { shortCode: "SUT33", name: "2-Piece Formal Suit - Midnight Blue", category: "Formal Suits", hsnCode: "6203" },
  { shortCode: "TUX34", name: "3-Piece Tuxedo Suit - Black", category: "Tuxedos", hsnCode: "6203" },
  { shortCode: "NHR35", name: "Nehru Jacket - Maroon Raw Silk", category: "Nehru Jackets", hsnCode: "6211" },
  { shortCode: "NHR36", name: "Nehru Jacket - Navy Jacquard", category: "Nehru Jackets", hsnCode: "6211" },
  { shortCode: "KRT37", name: "Festive Cotton Kurta - Ivory", category: "Ethnic Kurtas", hsnCode: "6205" },
  { shortCode: "KPS38", name: "Chikankari Kurta Pajama Set - Mint", category: "Kurta Pajama Sets", hsnCode: "6205" },
  { shortCode: "PTH39", name: "Pathani Suit Set - Black", category: "Pathani Suits", hsnCode: "6211" },
  { shortCode: "HOD40", name: "Hooded Fleece Sweatshirt - Grey Melange", category: "Hoodies & Sweatshirts", hsnCode: "6110" },
  { shortCode: "HOD41", name: "Zip-Up Hoodie - Navy", category: "Hoodies & Sweatshirts", hsnCode: "6110" },
  { shortCode: "SWT42", name: "Cable Knit Pullover Sweater - Wine", category: "Sweaters & Cardigans", hsnCode: "6110" },
  { shortCode: "BMB43", name: "Bomber Jacket - Olive", category: "Bomber Jackets", hsnCode: "6201" },
  { shortCode: "DMJ44", name: "Classic Denim Jacket - Mid Blue", category: "Denim Jackets", hsnCode: "6201" },
  { shortCode: "PFJ45", name: "Puffer Winter Jacket - Black", category: "Winter & Puffer Jackets", hsnCode: "6201" },
  { shortCode: "CGS46", name: "Cargo Shorts - Khaki", category: "Shorts & Bermudas", hsnCode: "6203" },
  { shortCode: "TRK47", name: "Cotton Track Pants - Charcoal", category: "Track Pants & Joggers", hsnCode: "6103" },
  { shortCode: "BLT48", name: "Genuine Leather Belt - Reversible", category: "Leather Belts", hsnCode: "4203" },
  { shortCode: "TIE49", name: "Silk Jacquard Necktie - Burgundy", category: "Neckties & Bow Ties", hsnCode: "6215" },
  { shortCode: "SCK50", name: "Combed Cotton Socks (Pack of 3)", category: "Socks & Hosiery", hsnCode: "6115" },
];

const CATEGORY_NAMES = [
  "Formal Shirts",
  "Casual Shirts",
  "Linen Shirts",
  "Denim Shirts",
  "Flannel & Check Shirts",
  "Denim Jeans",
  "Slim Fit Jeans",
  "Chinos & Khakis",
  "Formal Trousers",
  "Linen Trousers",
  "Polo T-Shirts",
  "Round Neck T-Shirts",
  "V-Neck T-Shirts",
  "Oversized T-Shirts",
  "Henley T-Shirts",
  "Blazers & Sport Coats",
  "Formal Suits",
  "Tuxedos",
  "Nehru Jackets",
  "Waistcoats",
  "Ethnic Kurtas",
  "Kurta Pajama Sets",
  "Sherwanis",
  "Pathani Suits",
  "Indo-Western Wear",
  "Hoodies & Sweatshirts",
  "Sweaters & Cardigans",
  "Bomber Jackets",
  "Denim Jackets",
  "Winter & Puffer Jackets",
  "Windcheaters & Rainwear",
  "Track Pants & Joggers",
  "Cargo Pants",
  "Shorts & Bermudas",
  "Gym & Activewear",
  "Loungewear & Nightwear",
  "Innerwear & Vests",
  "Boxers & Briefs",
  "Thermal Wear",
  "Socks & Hosiery",
  "Leather Belts",
  "Wallets & Cardholders",
  "Neckties & Bow Ties",
  "Pocket Squares & Ties",
  "Cufflinks & Tie Pins",
  "Caps & Hats",
  "Scarves & Mufflers",
  "Wedding Collection",
  "Festive Collection",
  "Plus Size Menswear",
];

const BRAND_NAMES = [
  "Raymond",
  "Peter England",
  "Allen Solly",
  "Van Heusen",
  "Louis Philippe",
  "Arrow",
  "Park Avenue",
  "Blackberrys",
  "ColorPlus",
  "Zodiac",
  "Mufti",
  "Spykar",
  "Pepe Jeans",
  "Levi's",
  "Wrangler",
  "Lee",
  "Flying Machine",
  "Killer Jeans",
  "Numero Uno",
  "U.S. Polo Assn.",
  "Tommy Hilfiger",
  "Calvin Klein",
  "Lacoste",
  "Jack & Jones",
  "Selected Homme",
  "Rare Rabbit",
  "Snitch",
  "The Bear House",
  "Andamen",
  "Powerlook",
  "Celio",
  "Marks & Spencer",
  "H&M Men",
  "Zara Man",
  "Indian Terrain",
  "John Players",
  "J. Hampstead",
  "Manyavar",
  "Tasva",
  "Ethnix by Raymond",
  "Fabindia",
  "Monte Carlo",
  "Duke",
  "Octave",
  "Jockey",
  "Puma",
  "Adidas",
  "Nike",
  "Reebok",
  "Under Armour",
];

const CITIES = [
  "Hyderabad, TS",
  "Secunderabad, TS",
  "Bengaluru, KA",
  "Mumbai, MH",
  "Pune, MH",
  "Chennai, TN",
  "New Delhi, DL",
  "Ahmedabad, GJ",
  "Surat, GJ",
  "Jaipur, RJ",
];

const FIRST_NAMES = [
  "Aarav",
  "Vivaan",
  "Aditya",
  "Vihaan",
  "Arjun",
  "Sai",
  "Reyansh",
  "Ayaan",
  "Krishna",
  "Ishaan",
  "Rohan",
  "Karthik",
  "Siddharth",
  "Nikhil",
  "Pranav",
  "Varun",
  "Rahul",
  "Vikram",
  "Harsha",
  "Sandeep",
  "Mahesh",
  "Suresh",
  "Ramesh",
  "Deepak",
  "Manish",
];

const LAST_NAMES = [
  "Sharma",
  "Reddy",
  "Patel",
  "Verma",
  "Nair",
  "Rao",
  "Gupta",
  "Kulkarni",
  "Iyer",
  "Mehta",
  "Singh",
  "Joshi",
  "Agarwal",
  "Bansal",
  "Choudhary",
  "Desai",
  "Menon",
  "Kapoor",
  "Malhotra",
  "Tiwari",
];

const CUSTOMER_SAMPLES: Record<string, string | number>[] = Array.from(
  { length: 50 },
  (_, i) => {
    const first = FIRST_NAMES[i % FIRST_NAMES.length];
    const last = LAST_NAMES[(i * 3) % LAST_NAMES.length];
    const fullName = `${first} ${last}`;
    const phone = `98${String(10000000 + i * 13791).slice(0, 8)}`;
    const city = CITIES[i % CITIES.length];
    const discount = i % 5 === 0 ? 10 : i % 3 === 0 ? 5 : 0;
    return {
      name: fullName,
      phone,
      email: `${first.toLowerCase()}.${last.toLowerCase()}${i + 1}@example.com`,
      gstin: i % 4 === 0 ? `36AABCU${1000 + i}R1Z5` : "",
      city,
      discountPercent: discount,
      address: `Plot ${12 + i}, MG Road, ${city.split(",")[0]}`,
    };
  }
);

const VENDOR_PREFIXES = [
  "Shree",
  "Royal",
  "Classic",
  "Metro",
  "Apex",
  "Deccan",
  "Tirupati",
  "Bharat",
  "Prime",
  "Heritage",
];

const VENDOR_SUFFIXES = [
  "Textiles",
  "Apparels",
  "Garments",
  "Menswear Mills",
  "Fabrics",
  "Clothing Co.",
  "Fashion House",
  "Suitings",
  "Denim Works",
  "Knitwear",
];

const PAYMENT_TERMS = ["Net 30", "Net 15", "Net 45", "Cash on Delivery", "UPI / Advance"];

const VENDOR_SAMPLES: Record<string, string>[] = Array.from({ length: 50 }, (_, i) => {
  const prefix = VENDOR_PREFIXES[i % VENDOR_PREFIXES.length];
  const suffix = VENDOR_SUFFIXES[Math.floor(i / 5) % VENDOR_SUFFIXES.length];
  const company = `${prefix} ${suffix} #${i + 1}`;
  const contact = `${FIRST_NAMES[(i + 5) % FIRST_NAMES.length]} ${
    LAST_NAMES[(i + 2) % LAST_NAMES.length]
  }`;
  const city = CITIES[(i + 2) % CITIES.length];
  const phone = `97${String(20000000 + i * 19381).slice(0, 8)}`;
  return {
    name: company,
    contactPerson: contact,
    phone,
    email: `orders@${prefix.toLowerCase()}${i + 1}.com`,
    gstin: `27AAACS${2000 + i}M1Z${(i % 9) + 1}`,
    city,
    paymentTerms: PAYMENT_TERMS[i % PAYMENT_TERMS.length],
    address: `Wholesale Textile Market, Shop ${101 + i}, ${city.split(",")[0]}`,
  };
});

export function getSampleDataForMaster(
  collectionName: MasterCollectionKey
): Record<string, string | number>[] {
  switch (collectionName) {
    case "products":
      return PRODUCT_SAMPLES;
    case "categories":
      return CATEGORY_NAMES.map((name) => ({ name }));
    case "brands":
      return BRAND_NAMES.map((name) => ({ name }));
    case "customers":
      return CUSTOMER_SAMPLES;
    case "vendors":
      return VENDOR_SAMPLES;
  }
}
