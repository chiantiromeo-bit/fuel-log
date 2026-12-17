// Prints the top matches for everyday foods, to eyeball the search ranking: node scripts/search-check.ts [n] [query...]
import { DatabaseSync } from 'node:sqlite';
import { searchFoods } from '../src/shared/search.ts';
const db = new DatabaseSync('data/build/foods.sqlite', { readOnly: true });
const [n, ...own] = process.argv.slice(2);
const common = ['egg', 'eggs', 'egg cooked', 'scrambled eggs', 'boiled egg', 'egg white', 'oeuf', 'oatmeal', 'oats', 'gruau', 'rice', 'cooked rice', 'white rice cooked', 'brown rice', 'riz cuit', 'milk', 'milk 2%', 'lait 2%', 'chocolate milk', 'banana', 'apple', 'pomme', 'orange', 'orange juice', 'strawberries', 'blueberries', 'grapes', 'chicken', 'chicken breast', 'chicken breast cooked', 'poitrine de poulet', 'ground beef', 'steak', 'salmon', 'tuna', 'turkey', 'ham', 'bacon', 'bread', 'whole wheat bread', 'pain', 'bagel', 'pasta', 'spaghetti', 'cooked pasta', 'potato', 'baked potato', 'sweet potato', 'french fries', 'broccoli', 'carrot', 'spinach', 'tomato', 'cucumber', 'lettuce', 'onion', 'avocado', 'peanut butter', 'almonds', 'yogurt', 'greek yogurt', 'yogourt grec', 'cheddar', 'cheese', 'fromage', 'mozzarella', 'cottage cheese', 'butter', 'beurre', 'olive oil', 'honey', 'maple syrup', 'sugar', 'cereal', 'cheerios', 'granola bar', 'pizza', 'hamburger', 'hot dog', 'nutella', 'lentils', 'chickpeas', 'black beans', 'tofu', 'hummus', 'water', 'coffee', 'ice cream', 'chocolate', 'pancakes', 'waffle', 'protein powder', 'shrimp', 'pork chop', 'corn', 'peas', 'flour', 'mayonnaise', 'ketchup', 'crackers', 'popcorn', 'chips', 'muffin', 'cookie', 'mango', 'pineapple', 'watermelon', 'pear', 'peach'];
for (const t of own.length ? [own.join(' ')] : common) {
  const r = searchFoods((s, p) => db.prepare(s).all(...(p as any[])) as any[], t, Number(n) || 3);
  console.log(`${t.padEnd(22)} ${r.map((h) => `${h.name_en.slice(0, 58)}{${h.src.replace('fdc_', '')}}`).join(' | ')}`);
}
