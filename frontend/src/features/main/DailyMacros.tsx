import type { ActionResponse, MacroGoals } from "@/api/types";

import { MACROS, sumMealMacro } from "@/lib/nutrition";

const grams = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 });

export function DailyMacros({ actions, goals }: { actions: ActionResponse[] | undefined; goals: MacroGoals }) {
  const partial = actions?.some((action) => MACROS.some(({ key }) => action[key] == null));

  return (
    <section aria-label="Белки, жиры и углеводы за день" className="space-y-3 rounded-card bg-surface p-[14px]">
      <h2 className="text-[20px] font-medium text-on">БЖУ за день</h2>
      {MACROS.map(({ key, label }) => {
        const { total, missing } = sumMealMacro(actions ?? [], key);
        const goal = goals[key];
        const available = !!actions && (actions.length === 0 || missing < actions.length);

        return (
          <div key={key} className="space-y-1">
            <div className="flex justify-between gap-2 text-bodySm text-on">
              <span>{label}</span>
              <span className="text-right tabular-nums">{available ? grams.format(total) : "—"}{goal === undefined ? "" : ` / ${grams.format(goal)}`} г</span>
            </div>
            {goal !== undefined && goal > 0 && available && (
              <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-on/15">
                <div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, total / goal * 100)}%` }} />
              </div>
            )}
          </div>
        );
      })}
      {partial && <p className="text-bodySm text-on/75">Не у всех записей есть БЖУ. Показаны только известные значения.</p>}
    </section>
  );
}
