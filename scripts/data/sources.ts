// Every data source the build uses, with its official URL, license and the credit line
// the license asks for. The About page in the app is generated from this list.
// To update a source to a newer release, change its url/version here and re-run `npm run data`.

export type Source = {
  id: string;
  name: string;
  version: string;
  url: string;
  file: string; // file name inside data/raw/
  homepage: string;
  license: string;
  licenseUrl: string;
  credit: string;
  badge: 'verified' | 'label' | 'community';
  optional?: boolean;
};

export const SOURCES: Source[] = [
  {
    id: 'cnf',
    name: 'Canadian Nutrient File (Health Canada)',
    version: '2026',
    url: 'https://open.canada.ca/data/dataset/1b6139bd-ed7e-4043-bc28-ff00e10f3109/resource/019f2a90-e3a9-489d-b6e1-f74f4ba1d006/download/cnf_fcen_all-files-data_2026.zip',
    file: 'cnf_2026.zip',
    homepage: 'https://open.canada.ca/data/en/dataset/1b6139bd-ed7e-4043-bc28-ff00e10f3109',
    license: 'Open Government Licence – Canada 2.0',
    licenseUrl: 'https://open.canada.ca/en/open-government-licence-canada',
    credit: 'Contains information licensed under the Open Government Licence – Canada. (Canadian Nutrient File, Health Canada, 2026). Nutrient values are shown unmodified, only rescaled to portion sizes.',
    badge: 'verified',
  },
  {
    id: 'fdc_foundation',
    name: 'USDA FoodData Central – Foundation Foods',
    version: '2026-10-29',
    // NOTE: the Oct-2026 Foundation *CSV* zip is missing food.csv / food_nutrient.csv, so we use the JSON release.
    url: 'https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_foundation_food_json_2026-10-29.zip',
    file: 'fdc_foundation_2026-10-29.json.zip',
    homepage: 'https://fdc.nal.usda.gov/download-datasets/',
    license: 'Public domain (CC0 1.0)',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    credit: 'U.S. Department of Agriculture, Agricultural Research Service. FoodData Central. fdc.nal.usda.gov.',
    badge: 'verified',
  },
  {
    id: 'fdc_sr',
    name: 'USDA FoodData Central – SR Legacy',
    version: '2018-04 (final release)',
    url: 'https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip',
    file: 'fdc_sr_legacy_2018-04.csv.zip',
    homepage: 'https://fdc.nal.usda.gov/download-datasets/',
    license: 'Public domain (CC0 1.0)',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    credit: 'U.S. Department of Agriculture, Agricultural Research Service. FoodData Central. fdc.nal.usda.gov.',
    badge: 'verified',
  },
  {
    id: 'fdc_fndds',
    name: 'USDA FoodData Central – FNDDS 2021-2023 (Survey foods)',
    version: '2024-10-31',
    url: 'https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_survey_food_json_2024-10-31.zip',
    file: 'fdc_fndds_2024-10-31.json.zip',
    homepage: 'https://fdc.nal.usda.gov/download-datasets/',
    license: 'Public domain (CC0 1.0)',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    credit: 'U.S. Department of Agriculture, Agricultural Research Service. FoodData Central. fdc.nal.usda.gov.',
    badge: 'verified',
  },
  {
    id: 'off',
    name: 'Open Food Facts (products sold in Canada)',
    version: 'nightly export',
    url: 'https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz',
    file: 'off_products.csv.gz',
    homepage: 'https://world.openfoodfacts.org/',
    license: 'Open Database License (ODbL) 1.0; contents: Database Contents License',
    licenseUrl: 'https://opendatacommons.org/licenses/odbl/1-0/',
    credit: 'Contains data from Open Food Facts (https://openfoodfacts.org), available under the Open Database License. The Canadian subset built by this app is also offered under the ODbL.',
    badge: 'community',
  },
];

// Small frozen official tables that are stored in the repo (data/static/) instead of downloaded.
export const STATIC_SOURCES = [
  {
    id: 'usda_yields',
    name: 'USDA Table of Cooking Yields for Meat and Poultry, Release 2 (2014)',
    file: 'data/static/usda_cooking_yields_meat_poultry_r2.csv',
    url: 'https://ndownloader.figshare.com/files/43365402',
    homepage: 'https://catalog.data.gov/dataset/usda-table-of-cooking-yields-for-meat-and-poultry',
    license: 'Public domain (CC0 1.0)',
    credit: 'USDA Agricultural Research Service, Nutrient Data Laboratory. USDA Table of Cooking Yields for Meat and Poultry, Release 2 (2014).',
  },
];
