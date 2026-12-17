import type { ItemUnit } from "@/types/database";

export interface SeedCategory {
  key: string;
  name_hi: string;
  name_en: string;
  sort_order: number;
}

export interface SeedItem {
  categoryKey: string;
  name_hi: string;
  name_en: string;
  unit: ItemUnit;
  price: number;
  quantity: number;
  low_stock_threshold: number;
  group: "kirana" | "bakery";
}

export const SEED_CATEGORIES: SeedCategory[] = [
  {
    key: "grains",
    name_hi: "आटा, चावल और दाल",
    name_en: "Atta, Rice & Dal",
    sort_order: 1,
  },
  {
    key: "oil_spices",
    name_hi: "तेल, घी और मसाले",
    name_en: "Oil, Ghee & Spices",
    sort_order: 2,
  },
  {
    key: "tea_dairy",
    name_hi: "चाय, चीनी और दूध",
    name_en: "Tea, Sugar & Dairy",
    sort_order: 3,
  },
  {
    key: "snacks",
    name_hi: "बिस्कुट और नमकीन",
    name_en: "Biscuits & Snacks",
    sort_order: 4,
  },
  {
    key: "household",
    name_hi: "साबुन और घरेलू सामान",
    name_en: "Soap & Household",
    sort_order: 5,
  },
  {
    key: "bakery_bread",
    name_hi: "ब्रेड, पाव और बन",
    name_en: "Bread, Pav & Buns",
    sort_order: 6,
  },
  {
    key: "bakery_treats",
    name_hi: "केक, टोस्ट और बेकरी",
    name_en: "Cake, Toast & Bakery",
    sort_order: 7,
  },
];

// 40 common Kirana items + 20 common Bakery items = 60 items total
export const SEED_ITEMS: SeedItem[] = [
  // ================= KIRANA ITEMS (1 - 40) =================
  // Grains, Atta, Rice & Dal (1 - 12)
  { categoryKey: "grains", group: "kirana", name_hi: "गेहूँ का आटा (खुला)", name_en: "Wheat Atta (Loose)", unit: "kg", price: 38, quantity: 45, low_stock_threshold: 10 },
  { categoryKey: "grains", group: "kirana", name_hi: "आशीर्वाद आटा (5 किलो)", name_en: "Aashirvaad Atta 5kg", unit: "packet", price: 235, quantity: 12, low_stock_threshold: 4 },
  { categoryKey: "grains", group: "kirana", name_hi: "बासमती चावल", name_en: "Basmati Rice", unit: "kg", price: 95, quantity: 30, low_stock_threshold: 8 },
  { categoryKey: "grains", group: "kirana", name_hi: "कोलम / सादा चावल", name_en: "Kolam Regular Rice", unit: "kg", price: 54, quantity: 40, low_stock_threshold: 10 },
  { categoryKey: "grains", group: "kirana", name_hi: "तूर (अरहर) दाल", name_en: "Toor (Arhar) Dal", unit: "kg", price: 155, quantity: 18.5, low_stock_threshold: 5 },
  { categoryKey: "grains", group: "kirana", name_hi: "मूंग दाल (धुली)", name_en: "Moong Dal Yellow", unit: "kg", price: 130, quantity: 12, low_stock_threshold: 4 },
  { categoryKey: "grains", group: "kirana", name_hi: "मसूर दाल", name_en: "Masoor Dal", unit: "kg", price: 110, quantity: 14, low_stock_threshold: 4 },
  { categoryKey: "grains", group: "kirana", name_hi: "चना दाल", name_en: "Chana Dal", unit: "kg", price: 92, quantity: 16, low_stock_threshold: 5 },
  { categoryKey: "grains", group: "kirana", name_hi: "बेसन", name_en: "Besan (Gram Flour)", unit: "kg", price: 98, quantity: 10, low_stock_threshold: 3 },
  { categoryKey: "grains", group: "kirana", name_hi: "सूजी / रवा", name_en: "Sooji / Rava", unit: "kg", price: 56, quantity: 9.5, low_stock_threshold: 3 },
  { categoryKey: "grains", group: "kirana", name_hi: "पोहा", name_en: "Poha (Flattened Rice)", unit: "kg", price: 58, quantity: 15, low_stock_threshold: 4 },
  { categoryKey: "grains", group: "kirana", name_hi: "काबुली चना", name_en: "Kabuli Chana", unit: "kg", price: 145, quantity: 8, low_stock_threshold: 3 },

  // Oil, Ghee & Spices (13 - 22)
  { categoryKey: "oil_spices", group: "kirana", name_hi: "सरसों का तेल (1 लीटर)", name_en: "Mustard Oil 1L", unit: "litre", price: 158, quantity: 24, low_stock_threshold: 6 },
  { categoryKey: "oil_spices", group: "kirana", name_hi: "रिफाइंड सोयाबीन तेल (1 लीटर)", name_en: "Refined Soybean Oil 1L", unit: "litre", price: 136, quantity: 22, low_stock_threshold: 6 },
  { categoryKey: "oil_spices", group: "kirana", name_hi: "अमूल देसी घी (500 ग्राम)", name_en: "Amul Desi Ghee 500g", unit: "packet", price: 325, quantity: 8, low_stock_threshold: 3 },
  { categoryKey: "oil_spices", group: "kirana", name_hi: "टाटा नमक (1 किलो)", name_en: "Tata Salt 1kg", unit: "packet", price: 28, quantity: 35, low_stock_threshold: 10 },
  { categoryKey: "oil_spices", group: "kirana", name_hi: "हल्दी पाउडर (100 ग्राम)", name_en: "Turmeric Powder 100g", unit: "packet", price: 36, quantity: 20, low_stock_threshold: 5 },
  { categoryKey: "oil_spices", group: "kirana", name_hi: "लाल मिर्च पाउडर (100 ग्राम)", name_en: "Red Chilli Powder 100g", unit: "packet", price: 42, quantity: 18, low_stock_threshold: 5 },
  { categoryKey: "oil_spices", group: "kirana", name_hi: "धनिया पाउडर (100 ग्राम)", name_en: "Coriander Powder 100g", unit: "packet", price: 34, quantity: 16, low_stock_threshold: 5 },
  { categoryKey: "oil_spices", group: "kirana", name_hi: "जीरा", name_en: "Jeera (Cumin Seeds)", unit: "kg", price: 380, quantity: 3.5, low_stock_threshold: 1 },
  { categoryKey: "oil_spices", group: "kirana", name_hi: "गरम मसाला (50 ग्राम)", name_en: "Garam Masala 50g", unit: "packet", price: 48, quantity: 15, low_stock_threshold: 4 },
  { categoryKey: "oil_spices", group: "kirana", name_hi: "हल्की / हरी इलायची (50 ग्राम)", name_en: "Green Cardamom 50g", unit: "packet", price: 140, quantity: 6, low_stock_threshold: 2 },

  // Tea, Sugar & Dairy (23 - 29)
  { categoryKey: "tea_dairy", group: "kirana", name_hi: "चीनी (शक्कर)", name_en: "Sugar (Cheeni)", unit: "kg", price: 46, quantity: 50, low_stock_threshold: 10 },
  { categoryKey: "tea_dairy", group: "kirana", name_hi: "गुड़ (देसी)", name_en: "Jaggery (Gud)", unit: "kg", price: 62, quantity: 12, low_stock_threshold: 4 },
  { categoryKey: "tea_dairy", group: "kirana", name_hi: "ताजा / टाटा चाय पत्ती (250 ग्राम)", name_en: "Tea Patti 250g", unit: "packet", price: 135, quantity: 18, low_stock_threshold: 5 },
  { categoryKey: "tea_dairy", group: "kirana", name_hi: "कॉफी पाउच (₹10)", name_en: "Coffee Sachet ₹10", unit: "piece", price: 10, quantity: 40, low_stock_threshold: 10 },
  { categoryKey: "tea_dairy", group: "kirana", name_hi: "अमूल ताजा दूध (500 ml)", name_en: "Amul Taaza Milk 500ml", unit: "packet", price: 28, quantity: 24, low_stock_threshold: 6 },
  { categoryKey: "tea_dairy", group: "kirana", name_hi: "दही पैकेट (400 ग्राम)", name_en: "Fresh Curd Pack 400g", unit: "packet", price: 36, quantity: 10, low_stock_threshold: 3 },
  { categoryKey: "tea_dairy", group: "kirana", name_hi: "अमूल मक्खन (100 ग्राम)", name_en: "Amul Butter 100g", unit: "packet", price: 60, quantity: 14, low_stock_threshold: 4 },

  // Biscuits & Snacks (30 - 34)
  { categoryKey: "snacks", group: "kirana", name_hi: "पार्ले-जी बिस्कुट", name_en: "Parle-G Biscuit", unit: "packet", price: 10, quantity: 48, low_stock_threshold: 12 },
  { categoryKey: "snacks", group: "kirana", name_hi: "गुड डे बिस्कुट", name_en: "Britannia Good Day", unit: "packet", price: 20, quantity: 30, low_stock_threshold: 8 },
  { categoryKey: "snacks", group: "kirana", name_hi: "हल्दीराम भुजिया (200 ग्राम)", name_en: "Haldiram Bhujia 200g", unit: "packet", price: 55, quantity: 16, low_stock_threshold: 5 },
  { categoryKey: "snacks", group: "kirana", name_hi: "मैगी नूडल्स", name_en: "Maggi Noodles", unit: "packet", price: 14, quantity: 36, low_stock_threshold: 10 },
  { categoryKey: "snacks", group: "kirana", name_hi: "टोमैटो केचप पाउच", name_en: "Tomato Ketchup Pack", unit: "packet", price: 15, quantity: 20, low_stock_threshold: 5 },

  // Soap & Household (35 - 40)
  { categoryKey: "household", group: "kirana", name_hi: "लक्स / लाइफबॉय नहाने का साबुन", name_en: "Bath Soap", unit: "piece", price: 36, quantity: 28, low_stock_threshold: 8 },
  { categoryKey: "household", group: "kirana", name_hi: "सर्फ एक्सेल / व्हील डिटर्जेंट (1 किलो)", name_en: "Detergent Powder 1kg", unit: "packet", price: 115, quantity: 14, low_stock_threshold: 4 },
  { categoryKey: "household", group: "kirana", name_hi: "विम बर्तन साबुन", name_en: "Vim Dishwash Bar", unit: "piece", price: 20, quantity: 25, low_stock_threshold: 6 },
  { categoryKey: "household", group: "kirana", name_hi: "कोलगेट टूथपेस्ट (100 ग्राम)", name_en: "Colgate Toothpaste 100g", unit: "piece", price: 62, quantity: 12, low_stock_threshold: 4 },
  { categoryKey: "household", group: "kirana", name_hi: "माचिस डिब्बी", name_en: "Matchbox", unit: "piece", price: 2, quantity: 60, low_stock_threshold: 15 },
  { categoryKey: "household", group: "kirana", name_hi: "अगरबत्ती पैकेट", name_en: "Agarbatti Pack", unit: "packet", price: 20, quantity: 22, low_stock_threshold: 5 },

  // ================= BAKERY ITEMS (41 - 60) =================
  // Bread, Pav & Buns (41 - 48)
  { categoryKey: "bakery_bread", group: "bakery", name_hi: "सफेद सैंडविच ब्रेड (बड़ी)", name_en: "White Sandwich Bread", unit: "packet", price: 45, quantity: 20, low_stock_threshold: 5 },
  { categoryKey: "bakery_bread", group: "bakery", name_hi: "ब्राउन आटा ब्रेड", name_en: "Brown Wheat Bread", unit: "packet", price: 50, quantity: 12, low_stock_threshold: 4 },
  { categoryKey: "bakery_bread", group: "bakery", name_hi: "लादी पाव (6 पीस)", name_en: "Ladi Pav (6 pcs)", unit: "packet", price: 30, quantity: 18, low_stock_threshold: 5 },
  { categoryKey: "bakery_bread", group: "bakery", name_hi: "बर्गर बन (2 पीस)", name_en: "Burger Bun (2 pcs)", unit: "packet", price: 25, quantity: 15, low_stock_threshold: 4 },
  { categoryKey: "bakery_bread", group: "bakery", name_hi: "मीठा मस्का बन", name_en: "Sweet Maska Bun", unit: "piece", price: 15, quantity: 24, low_stock_threshold: 6 },
  { categoryKey: "bakery_bread", group: "bakery", name_hi: "कुलचा पैकेट (4 पीस)", name_en: "Kulcha Pack (4 pcs)", unit: "packet", price: 40, quantity: 10, low_stock_threshold: 3 },
  { categoryKey: "bakery_bread", group: "bakery", name_hi: "पिज्जा बेस (2 पीस)", name_en: "Pizza Base (2 pcs)", unit: "packet", price: 45, quantity: 8, low_stock_threshold: 3 },
  { categoryKey: "bakery_bread", group: "bakery", name_hi: "मिल्क ब्रेड (छोटी)", name_en: "Small Milk Bread", unit: "packet", price: 25, quantity: 16, low_stock_threshold: 5 },

  // Cake, Toast, Khari, Rusk & Cookies (49 - 60)
  { categoryKey: "bakery_treats", group: "bakery", name_hi: "खारी पफ (200 ग्राम)", name_en: "Crispy Khari Puff 200g", unit: "packet", price: 55, quantity: 18, low_stock_threshold: 5 },
  { categoryKey: "bakery_treats", group: "bakery", name_hi: "जीरा मस्का खारी", name_en: "Jeera Butter Khari", unit: "packet", price: 65, quantity: 14, low_stock_threshold: 4 },
  { categoryKey: "bakery_treats", group: "bakery", name_hi: "सूजी रस्क / टोस्ट (250 ग्राम)", name_en: "Suji Rusk Toast 250g", unit: "packet", price: 45, quantity: 22, low_stock_threshold: 6 },
  { categoryKey: "bakery_treats", group: "bakery", name_hi: "इलायची टी टोस्ट (300 ग्राम)", name_en: "Elaichi Tea Toast 300g", unit: "packet", price: 55, quantity: 16, low_stock_threshold: 5 },
  { categoryKey: "bakery_treats", group: "bakery", name_hi: "फ्रूट टी केक (स्लाइस)", name_en: "Tutti Frutti Tea Cake", unit: "packet", price: 60, quantity: 10, low_stock_threshold: 3 },
  { categoryKey: "bakery_treats", group: "bakery", name_hi: "चॉकलेट केक (आधा किलो)", name_en: "Chocolate Cake 500g", unit: "piece", price: 320, quantity: 3, low_stock_threshold: 1 },
  { categoryKey: "bakery_treats", group: "bakery", name_hi: "पाइनएप्पल पेस्ट्री", name_en: "Pineapple Pastry", unit: "piece", price: 45, quantity: 12, low_stock_threshold: 4 },
  { categoryKey: "bakery_treats", group: "bakery", name_hi: "चॉकलेट ट्रफल पेस्ट्री", name_en: "Chocolate Truffle Pastry", unit: "piece", price: 55, quantity: 10, low_stock_threshold: 3 },
  { categoryKey: "bakery_treats", group: "bakery", name_hi: "बेकरी बटर कुकीज (250 ग्राम)", name_en: "Bakery Butter Cookies 250g", unit: "packet", price: 85, quantity: 15, low_stock_threshold: 4 },
  { categoryKey: "bakery_treats", group: "bakery", name_hi: "नानखटाई बिस्कुट (250 ग्राम)", name_en: "Nankhatai Biscuits 250g", unit: "packet", price: 90, quantity: 14, low_stock_threshold: 4 },
  { categoryKey: "bakery_treats", group: "bakery", name_hi: "वेज पफ / पेटीज़", name_en: "Veg Puff Patties", unit: "piece", price: 25, quantity: 20, low_stock_threshold: 5 },
  { categoryKey: "bakery_treats", group: "bakery", name_hi: "क्रीम रोल", name_en: "Cream Roll", unit: "piece", price: 20, quantity: 18, low_stock_threshold: 5 },
];
