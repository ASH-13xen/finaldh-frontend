import Icon from './Icon';
import { PRODUCTS } from '../../lib/mcqProducts';
import { productLive } from '../../lib/features';

// One tap between the two MCQ products, shown at the top of both. Students said they could not tell
// which part of the site to use for what; the switch names both and says what each is for. A product that is
// not open to students yet says "Coming soon" (admins still go in).
export default function ProductSwitch({ current, onSwitch, isAdmin = false }) {
  if (!onSwitch) return null;
  return (
    <div className="flex w-full sm:w-auto rounded-2xl bg-sunken border border-border-default p-1 gap-1" role="tablist" aria-label="MCQ section">
      {[PRODUCTS.practice, PRODUCTS.tests].map((p) => {
        const on = p.key === current;
        const soon = !productLive(p.key) && !isAdmin;
        return (
          <button
            key={p.key}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => !on && onSwitch(p.tab)}
            className={`flex-1 sm:flex-none min-w-0 flex items-center gap-2.5 rounded-xl px-3 sm:px-4 py-2.5 text-left transition-all cursor-pointer ${on ? 'bg-surface shadow-sm border border-border-default' : 'hover:bg-surface/60 border border-transparent'}`}
          >
            <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${on ? 'bg-brand text-text-on-accent' : 'bg-surface text-text-tertiary'}`}><Icon name={p.icon} className="w-4 h-4" /></span>
            <span className="min-w-0">
              <span className={`block text-sm font-extrabold leading-tight ${on ? 'text-text-primary' : 'text-text-secondary'}`}>{p.name}</span>
              <span className="block text-[11px] text-text-tertiary leading-tight truncate">{soon ? 'Coming soon' : p.tagline}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
