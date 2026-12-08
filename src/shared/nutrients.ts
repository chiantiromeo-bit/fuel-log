// The nutrients the app tracks. `nbr` lists the official nutrient numbers (USDA "nutrient_nbr",
// which CNF also uses) in order of preference. The app and the build script share this file, so keep it
// free of Node imports.

export type NutrientDef = {
  key: string;
  id: number; // stable small integer used in the database
  name_en: string;
  name_fr: string;
  unit: 'kcal' | 'g' | 'mg' | 'µg';
  nbr: string[];
  group: 'energy' | 'macro' | 'mineral' | 'vitamin' | 'other';
  decimals: number;
  hidden?: boolean;
};

export const NUTRIENTS: NutrientDef[] = [
  // Foundation Foods publishes energy as Atwater Specific (958) or General (957) instead of 208.
  { key: 'energy', id: 1, name_en: 'Calories', name_fr: 'Calories', unit: 'kcal', nbr: ['208', '958', '957'], group: 'energy', decimals: 0 },
  { key: 'protein', id: 2, name_en: 'Protein', name_fr: 'Protéines', unit: 'g', nbr: ['203'], group: 'macro', decimals: 1 },
  // 205 = carbohydrate by difference; 205.2 = by summation (Foundation only, used when 205 is absent)
  { key: 'carbs', id: 3, name_en: 'Carbohydrate', name_fr: 'Glucides', unit: 'g', nbr: ['205', '205.2'], group: 'macro', decimals: 1 },
  { key: 'fat', id: 4, name_en: 'Fat', name_fr: 'Lipides', unit: 'g', nbr: ['204'], group: 'macro', decimals: 1 },
  { key: 'fiber', id: 5, name_en: 'Fibre', name_fr: 'Fibres', unit: 'g', nbr: ['291', '293'], group: 'macro', decimals: 1 },
  { key: 'sugars', id: 6, name_en: 'Sugars', name_fr: 'Sucres', unit: 'g', nbr: ['269', '269.3'], group: 'macro', decimals: 1 },
  { key: 'satfat', id: 7, name_en: 'Saturated fat', name_fr: 'Lipides saturés', unit: 'g', nbr: ['606'], group: 'macro', decimals: 1 },
  { key: 'transfat', id: 8, name_en: 'Trans fat', name_fr: 'Lipides trans', unit: 'g', nbr: ['605'], group: 'macro', decimals: 2 },
  { key: 'cholesterol', id: 9, name_en: 'Cholesterol', name_fr: 'Cholestérol', unit: 'mg', nbr: ['601'], group: 'other', decimals: 0 },
  { key: 'sodium', id: 10, name_en: 'Sodium', name_fr: 'Sodium', unit: 'mg', nbr: ['307'], group: 'mineral', decimals: 0 },
  { key: 'potassium', id: 11, name_en: 'Potassium', name_fr: 'Potassium', unit: 'mg', nbr: ['306'], group: 'mineral', decimals: 0 },
  { key: 'calcium', id: 12, name_en: 'Calcium', name_fr: 'Calcium', unit: 'mg', nbr: ['301'], group: 'mineral', decimals: 0 },
  { key: 'iron', id: 13, name_en: 'Iron', name_fr: 'Fer', unit: 'mg', nbr: ['303'], group: 'mineral', decimals: 1 },
  { key: 'magnesium', id: 14, name_en: 'Magnesium', name_fr: 'Magnésium', unit: 'mg', nbr: ['304'], group: 'mineral', decimals: 0 },
  { key: 'zinc', id: 15, name_en: 'Zinc', name_fr: 'Zinc', unit: 'mg', nbr: ['309'], group: 'mineral', decimals: 1 },
  // 328 = vitamin D in µg. When only IU (324) exists, the build converts with the defined factor 40 IU = 1 µg.
  { key: 'vitd', id: 16, name_en: 'Vitamin D', name_fr: 'Vitamine D', unit: 'µg', nbr: ['328'], group: 'vitamin', decimals: 1 },
  { key: 'vitc', id: 17, name_en: 'Vitamin C', name_fr: 'Vitamine C', unit: 'mg', nbr: ['401'], group: 'vitamin', decimals: 0 },
  { key: 'b12', id: 18, name_en: 'Vitamin B12', name_fr: 'Vitamine B12', unit: 'µg', nbr: ['418'], group: 'vitamin', decimals: 2 },
  { key: 'folate', id: 19, name_en: 'Folate (DFE)', name_fr: 'Folate (ÉFA)', unit: 'µg', nbr: ['435'], group: 'vitamin', decimals: 0 },
  { key: 'vita', id: 20, name_en: 'Vitamin A (RAE)', name_fr: 'Vitamine A (ÉAR)', unit: 'µg', nbr: ['320'], group: 'vitamin', decimals: 0 },
  { key: 'water', id: 21, name_en: 'Water', name_fr: 'Eau', unit: 'g', nbr: ['255'], group: 'other', decimals: 1, hidden: true },
];

export const NUTRIENT_BY_KEY = Object.fromEntries(NUTRIENTS.map((n) => [n.key, n]));
export const NUTRIENT_BY_ID = Object.fromEntries(NUTRIENTS.map((n) => [n.id, n]));
