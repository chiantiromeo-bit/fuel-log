// Starting daily targets for a 14–18-year-old athlete. These are starting points to review with a
// sports dietitian or doctor, not medical advice. Every number carries its source.

export type Sex = 'male' | 'female';
export type Activity = 'inactive' | 'low' | 'active' | 'very';
export type DayType = 'rest' | 'training' | 'hard' | 'meet';
export type Profile = { age: number; sex: Sex; heightCm: number; weightKg: number; activity: Activity };

export type Target = { key: string; min?: number; max?: number; target?: number; unit: string; source: string; kind: 'goal' | 'range' | 'limit' };

export const SOURCES = {
  eer: 'Health Canada, Dietary Reference Intakes: Equations to estimate energy requirement (2023 equations, ages 14 to <19). https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/equations-estimate-energy-requirement.html',
  sports: 'Thomas, Erdman & Burke (2016). Nutrition and Athletic Performance. Joint position of the Academy of Nutrition and Dietetics, Dietitians of Canada and ACSM. doi:10.1016/j.jand.2015.12.006',
  amdr: 'Health Canada DRI tables: reference values for macronutrients (AMDR ages 4–18). https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/reference-values-macronutrients-dietary-reference-intakes-tables-2005.html',
  minerals: 'Health Canada DRI tables: reference values for elements (ages 14–18; sodium/potassium 2019). https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/reference-values-elements.html',
  vitamins: 'Health Canada DRI tables: reference values for vitamins (ages 14–18). https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/reference-values-vitamins.html',
};

// EER = a + b·age + c·height(cm) + d·weight(kg) + 20 (energy deposition for growth). kcal/day.
const EER: Record<Sex, Record<Activity, [number, number, number, number]>> = {
  male: {
    inactive: [-447.51, 3.68, 13.01, 13.15],
    low: [19.12, 3.68, 8.62, 20.28],
    active: [-388.19, 3.68, 12.66, 20.46],
    very: [-671.75, 3.68, 15.38, 23.25],
  },
  female: {
    inactive: [55.59, -22.25, 8.43, 17.07],
    low: [-297.54, -22.25, 12.77, 14.73],
    active: [-189.55, -22.25, 11.74, 18.34],
    very: [-709.59, -22.25, 18.22, 14.25],
  },
};

export function eer(p: Profile) {
  const [a, b, c, d] = EER[p.sex][p.activity];
  return a + b * p.age + c * p.heightCm + d * p.weightKg + 20;
}

// Carbohydrate g/kg/day by training load (2016 joint position): light 3–5, moderate (~1 h/day) 5–7, high (1–3 h/day) 6–10.
const CARBS: Record<DayType, [number, number]> = { rest: [3, 5], training: [5, 7], hard: [6, 10], meet: [6, 10] };

export function defaultTargets(p: Profile, day: DayType): Target[] {
  const kcal = eer(p);
  const [cLo, cHi] = CARBS[day];
  const m = p.sex === 'male';
  return [
    // Shown as a range: the equations are not validated for athletes; adjust using your weight trend.
    { key: 'energy', min: Math.round(kcal * 0.9), max: Math.round(kcal * 1.1), target: Math.round(kcal), unit: 'kcal', source: SOURCES.eer, kind: 'range' },
    { key: 'protein', min: round(1.2 * p.weightKg), max: round(2.0 * p.weightKg), target: round(1.6 * p.weightKg), unit: 'g', source: SOURCES.sports + ' (1.2–2.0 g/kg/day)', kind: 'range' },
    { key: 'carbs', min: round(cLo * p.weightKg), max: round(cHi * p.weightKg), unit: 'g', source: SOURCES.sports + ` (${cLo}–${cHi} g/kg/day on a ${day} day)`, kind: 'range' },
    { key: 'fat', min: round((kcal * 0.25) / 9), max: round((kcal * 0.35) / 9), unit: 'g', source: SOURCES.amdr + ' (25–35% of energy)', kind: 'range' },
    { key: 'fiber', target: m ? 38 : 26, unit: 'g', source: SOURCES.amdr + ' (Adequate Intake)', kind: 'goal' },
    { key: 'calcium', target: 1300, max: 3000, unit: 'mg', source: SOURCES.minerals + ' (RDA; upper limit 3000 mg)', kind: 'goal' },
    { key: 'iron', target: m ? 11 : 15, max: 45, unit: 'mg', source: SOURCES.minerals + ' (RDA; upper limit 45 mg)', kind: 'goal' },
    { key: 'magnesium', target: m ? 410 : 360, unit: 'mg', source: SOURCES.minerals + ' (RDA; the 350 mg upper limit applies to supplements only)', kind: 'goal' },
    { key: 'zinc', target: m ? 11 : 9, max: 34, unit: 'mg', source: SOURCES.minerals + ' (RDA; upper limit 34 mg)', kind: 'goal' },
    { key: 'potassium', target: m ? 3000 : 2300, unit: 'mg', source: SOURCES.minerals + ' (Adequate Intake, 2019)', kind: 'goal' },
    { key: 'sodium', target: 1500, max: 2300, unit: 'mg', source: SOURCES.minerals + ' (AI 1500 mg; Chronic Disease Risk Reduction intake 2300 mg. Athletes lose sodium in sweat.)', kind: 'goal' },
    { key: 'vitd', target: 15, max: 100, unit: 'µg', source: SOURCES.vitamins + ' (RDA 15 µg = 600 IU; upper limit 100 µg)', kind: 'goal' },
    { key: 'vitc', target: m ? 75 : 65, max: 1800, unit: 'mg', source: SOURCES.vitamins + ' (RDA; upper limit 1800 mg)', kind: 'goal' },
    { key: 'b12', target: 2.4, unit: 'µg', source: SOURCES.vitamins + ' (RDA)', kind: 'goal' },
    { key: 'folate', target: 400, max: 800, unit: 'µg', source: SOURCES.vitamins + ' (RDA as DFE; the upper limit applies to folic acid)', kind: 'goal' },
    { key: 'vita', target: m ? 900 : 700, max: 2800, unit: 'µg', source: SOURCES.vitamins + ' (RDA as RAE; upper limit 2800 µg preformed)', kind: 'goal' },
  ];
}

const round = (x: number) => Math.round(x);
