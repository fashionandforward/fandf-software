export type MasterCollectionKey =
  | "products"
  | "categories"
  | "brands"
  | "customers"
  | "vendors";

const PRODUCT_SAMPLES: Record<string, string>[] = [
  { name: "Formal Cotton Shirt - White", hsnCode: "6205" },
  { name: "Formal Cotton Shirt - Sky Blue", hsnCode: "6205" },
  { name: "Formal Twill Shirt - Navy", hsnCode: "6205" },
  { name: "Checkered Casual Shirt - Red/Black", hsnCode: "6205" },
  { name: "Linen Mandarin Collar Shirt - Olive", hsnCode: "6205" },
  { name: "Linen Half Sleeve Shirt - Beige", hsnCode: "6205" },
  { name: "Oxford Button-Down Shirt - Light Pink", hsnCode: "6205" },
  { name: "Denim Casual Shirt - Washed Blue", hsnCode: "6205" },
  { name: "Printed Resort Shirt - Tropical", hsnCode: "6205" },
  { name: "Flannel Plaid Shirt - Charcoal", hsnCode: "6205" },
  { name: "Slim Fit Denim Jeans - Indigo", hsnCode: "6203" },
  { name: "Straight Fit Denim Jeans - Dark Wash", hsnCode: "6203" },
  { name: "Tapered Stretch Jeans - Jet Black", hsnCode: "6203" },
  { name: "Distressed Denim Jeans - Ice Blue", hsnCode: "6203" },
  { name: "Chinos Trouser - Khaki", hsnCode: "6203" },
  { name: "Chinos Trouser - Navy Blue", hsnCode: "6203" },
  { name: "Chinos Trouser - Olive Green", hsnCode: "6203" },
  { name: "Formal Pleated Trouser - Charcoal", hsnCode: "6203" },
  { name: "Formal Flat Front Trouser - Black", hsnCode: "6203" },
  { name: "Linen Drawstring Trouser - Cream", hsnCode: "6203" },
  { name: "Polo T-Shirt - Classic Navy", hsnCode: "6105" },
  { name: "Polo T-Shirt - Bottle Green", hsnCode: "6105" },
  { name: "Striped Collar Polo - White/Maroon", hsnCode: "6105" },
  { name: "Tipped Collar Polo - Black", hsnCode: "6105" },
  { name: "Crew Neck Cotton T-Shirt - White", hsnCode: "6109" },
  { name: "Crew Neck Cotton T-Shirt - Jet Black", hsnCode: "6109" },
  { name: "Oversized Drop-Shoulder Tee - Sage", hsnCode: "6109" },
  { name: "Henley Full Sleeve T-Shirt - Rust", hsnCode: "6109" },
  { name: "V-Neck Modal T-Shirt - Heather Grey", hsnCode: "6109" },
  { name: "Graphic Streetwear Tee - Charcoal", hsnCode: "6109" },
  { name: "Single Breasted Blazer - Charcoal", hsnCode: "6203" },
  { name: "Linen Summer Blazer - Sand", hsnCode: "6203" },
  { name: "2-Piece Formal Suit - Midnight Blue", hsnCode: "6203" },
  { name: "3-Piece Tuxedo Suit - Black", hsnCode: "6203" },
  { name: "Nehru Jacket - Maroon Raw Silk", hsnCode: "6211" },
  { name: "Nehru Jacket - Navy Jacquard", hsnCode: "6211" },
  { name: "Festive Cotton Kurta - Ivory", hsnCode: "6205" },
  { name: "Chikankari Kurta Pajama Set - Mint", hsnCode: "6205" },
  { name: "Pathani Suit Set - Black", hsnCode: "6211" },
  { name: "Hooded Fleece Sweatshirt - Grey Melange", hsnCode: "6110" },
  { name: "Zip-Up Hoodie - Navy", hsnCode: "6110" },
  { name: "Cable Knit Pullover Sweater - Wine", hsnCode: "6110" },
  { name: "Bomber Jacket - Olive", hsnCode: "6201" },
  { name: "Classic Denim Jacket - Mid Blue", hsnCode: "6201" },
  { name: "Puffer Winter Jacket - Black", hsnCode: "6201" },
  { name: "Cargo Shorts - Khaki", hsnCode: "6203" },
  { name: "Cotton Track Pants - Charcoal", hsnCode: "6103" },
  { name: "Genuine Leather Belt - Reversible", hsnCode: "4203" },
  { name: "Silk Jacquard Necktie - Burgundy", hsnCode: "6215" },
  { name: "Combed Cotton Socks (Pack of 3)", hsnCode: "6115" },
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
