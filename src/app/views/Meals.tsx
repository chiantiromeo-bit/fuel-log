import { go } from '../util.ts';

// Saved meals live in the Add screen's "Saved meals" tab.
export function MealsView({ params }: { params: Record<string, string> }) {
  go('/add', { ...params, tab: 'meals' });
  return null;
}
