import { useEffect, useState } from 'preact/hooks';
import { route, go, toast } from './util.ts';
import { dbProgress, foods } from './foods.ts';
import { TodayView } from './views/Today.tsx';
import { AddView } from './views/Add.tsx';
import { FoodView } from './views/Food.tsx';
import { QuickView } from './views/Quick.tsx';
import { ScanView } from './views/Scan.tsx';
import { LabelView } from './views/Label.tsx';
import { RecipesView, RecipeEditView } from './views/Recipes.tsx';
import { MealsView } from './views/Meals.tsx';
import { StatsView } from './views/Stats.tsx';
import { SettingsView } from './views/Settings.tsx';
import { AboutView } from './views/About.tsx';

const TABS = [
  { path: '/', label: 'Today', icon: '◐' },
  { path: '/add', label: 'Add', icon: '＋' },
  { path: '/stats', label: 'Trends', icon: '▤' },
  { path: '/settings', label: 'Me', icon: '☰' },
];

export function App() {
  const { path, params } = route.value;
  const [online, setOnline] = useState(navigator.onLine);
  const [dbError, setDbError] = useState<string | null>(null);
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    addEventListener('online', on);
    addEventListener('offline', off);
    foods.init().catch((e) => setDbError(e.message)); // start loading the food database right away
    return () => { removeEventListener('online', on); removeEventListener('offline', off); };
  }, []);

  let view;
  if (path === '/' || path === '/today') view = <TodayView params={params} />;
  else if (path === '/add') view = <AddView params={params} />;
  else if (path.startsWith('/food/')) view = <FoodView ref_={decodeURIComponent(path.slice(6))} params={params} />;
  else if (path === '/quick') view = <QuickView params={params} />;
  else if (path === '/scan') view = <ScanView params={params} />;
  else if (path === '/label') view = <LabelView params={params} />;
  else if (path === '/recipes') view = <RecipesView params={params} />;
  else if (path.startsWith('/recipe/')) view = <RecipeEditView id={path.slice(8)} params={params} />;
  else if (path === '/meals') view = <MealsView params={params} />;
  else if (path === '/stats') view = <StatsView />;
  else if (path === '/settings') view = <SettingsView />;
  else if (path === '/about') view = <AboutView />;
  else view = <p class="pad">Page not found. <a href="#/">Go to Today</a></p>;

  const p = dbProgress.value;
  return (
    <div class="shell">
      {!online && <div class="banner warn">Offline: search, logging and your data work normally. Barcode lookups of new products and voice input need internet.</div>}
      {p && (
        <div class="banner">
          {p.stage === 'open' && 'Opening the food database…'}
          {p.stage === 'download' && `Downloading the food database (one time)… ${p.total ? Math.round((p.done / p.total) * 100) + '%' : (p.done / 1e6).toFixed(1) + ' MB'}`}
          {p.stage === 'unpack' && 'Unpacking the food database…'}
          {p.stage === 'install' && 'Saving the food database on this device…'}
        </div>
      )}
      {dbError && (
        <div class="banner error">
          {dbError} <button class="link" onClick={() => { setDbError(null); foods.init().catch((e) => setDbError(e.message)); }}>Try again</button>
        </div>
      )}
      <main>{view}</main>
      {toast.value && <div class="toast" role="status">{toast.value}</div>}
      <nav class="tabs">
        {TABS.map((t) => (
          <button class={'tab' + ((t.path === '/' ? path === '/' || path === '/today' : path.startsWith(t.path)) ? ' on' : '')} onClick={() => go(t.path)}>
            <span class="ti">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
