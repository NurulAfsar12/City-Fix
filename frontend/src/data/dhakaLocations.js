// Dhaka 3-level location hierarchy: City Corporation -> Thana/Area -> Ward
// DNCC: 54 wards (1-54), DSCC: 75 wards (1-75)
export const DHAKA_LOCATIONS = [
  {
    id: "dncc",
    name: "Dhaka North City Corporation",
    slug: "dhaka-north-city-corporation",
    thanas: [
      { name: "Uttara East", wards: ["1", "2", "3", "4"] },
      { name: "Uttara West", wards: ["1", "2", "50", "51", "52", "53", "54"] },
      { name: "Turag", wards: ["1", "2", "3"] },
      { name: "Airport", wards: ["1", "2", "17"] },
      { name: "Dakshinkhan", wards: ["46", "47", "48", "49"] },
      { name: "Uttarkhan", wards: ["44", "45", "46"] },
      { name: "Khilkhet", wards: ["17", "18", "43"] },
      { name: "Bhatara", wards: ["39", "40", "41", "42"] },
      { name: "Badda", wards: ["21", "22", "23", "37", "38"] },
      { name: "Gulshan", wards: ["18", "19", "20"] },
      { name: "Banani", wards: ["19", "20"] },
      { name: "Tejgaon", wards: ["24", "25", "26", "27"] },
      { name: "Tejgaon Industrial", wards: ["24", "25", "26"] },
      { name: "Sher-e-Bangla Nagar", wards: ["27", "28", "29", "30"] },
      { name: "Mohammadpur", wards: ["29", "30", "31", "32", "33"] },
      { name: "Adabor", wards: ["30", "31", "32"] },
      { name: "Pallabi", wards: ["2", "3", "4", "5", "6"] },
      { name: "Mirpur", wards: ["2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14"] },
      { name: "Kafrul", wards: ["15", "16", "17"] },
      { name: "Shah Ali", wards: ["4", "5", "6", "7"] },
      { name: "Darus Salam", wards: ["9", "10", "11"] },
      { name: "Cantonment", wards: ["15", "16"] },
      { name: "Rampura", wards: ["22", "23", "24", "35", "36"] },
    ],
  },
  {
    id: "dscc",
    name: "Dhaka South City Corporation",
    slug: "dhaka-south-city-corporation",
    thanas: [
      { name: "Kotwali", wards: ["20", "21", "22"] },
      { name: "Sutrapur", wards: ["36", "37", "38", "39"] },
      { name: "Wari", wards: ["40", "41", "42"] },
      { name: "Gandaria", wards: ["31", "32", "33", "34"] },
      { name: "Bangshal", wards: ["35", "36", "37"] },
      { name: "Chawkbazar", wards: ["28", "29", "30"] },
      { name: "Lalbagh", wards: ["23", "24", "25", "26", "27"] },
      { name: "Hazaribagh", wards: ["22", "23", "24", "25"] },
      { name: "Dhanmondi", wards: ["15", "16", "17", "18", "19"] },
      { name: "New Market", wards: ["17", "18", "19", "20"] },
      { name: "Shahbagh", wards: ["14", "15", "16"] },
      { name: "Ramna", wards: ["13", "14", "15"] },
      { name: "Paltan", wards: ["10", "11", "12"] },
      { name: "Motijheel", wards: ["8", "9", "10"] },
      { name: "Sabujbagh", wards: ["26", "27", "28"] },
      { name: "Khilgaon", wards: ["1", "2", "3", "4", "5", "6"] },
      { name: "Mugda", wards: ["4", "5", "6", "7"] },
      { name: "Jatrabari", wards: ["48", "49", "50", "51", "52"] },
      { name: "Kadamtali", wards: ["53", "54", "55", "56", "57"] },
      { name: "Shyampur", wards: ["58", "59", "60"] },
      { name: "Demra", wards: ["64", "65", "66", "67", "68", "69", "70"] },
      { name: "Kamrangirchar", wards: ["55", "56", "57", "58"] },
    ],
  },
];

export const getWardsForCorporation = (corpId) => {
  if (corpId === "dncc") return Array.from({ length: 54 }, (_, i) => String(i + 1));
  if (corpId === "dscc") return Array.from({ length: 75 }, (_, i) => String(i + 1));
  return [];
};
