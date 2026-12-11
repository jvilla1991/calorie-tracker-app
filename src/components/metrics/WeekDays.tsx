import { useState } from 'react'
import { useQueries, useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { getDiary } from '../../api/diary'
import { getGoals } from '../../api/goals'
import { parseLocalDate, shortDate } from '../../utils/date'
import { MEAL_LABELS, MEAL_ORDER } from '../../utils/meals'
import { budgetOf, comma, isLogged, isOverGoal } from '../../utils/metrics'
import type { DailyGoal, DaySummary, DiaryResponse } from '../../types'
import MealNote from '../MealNote'

const CHEVRON = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M9 5l7 7-7 7" />
  </svg>
)

const g = (n: number) => Math.round(n)
const weekday = (date: string) => parseLocalDate(date).toLocaleDateString('en-US', { weekday: 'long' })
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

/** "1,980 under" / "120 over" against the day's budget; today is still in progress, so "left". */
function statusOf(d: DaySummary, isToday: boolean): { text: string; tone: 'good' | 'over' | 'plain' } | null {
  const budget = budgetOf(d)
  if (!isLogged(d)) return { text: 'Nothing logged', tone: 'plain' }
  if (budget <= 0) return null
  const diff = Math.round(budget - d.calories)
  if (diff < 0) return { text: `${comma(-diff)} over`, tone: isOverGoal(d) ? 'over' : 'plain' }
  return isToday ? { text: `${comma(diff)} left`, tone: 'plain' } : { text: `${comma(diff)} under`, tone: 'good' }
}

/** One bar of the macros panel: value against its goal (no bar when the goal is unknown). */
function MacroBar({ label, value, goal, unit, color }: { label: string; value: number; goal: number | null; unit: string; color: string }) {
  const pct = goal && goal > 0 ? Math.min(100, (value / goal) * 100) : 0
  return (
    <div className="ct-wd-bar">
      <div className="ct-wd-bar-top">
        <span className="ct-wd-bar-label">{label}</span>
        <span className="ct-wd-bar-val">
          <b>{comma(value)}</b>{goal ? ` / ${comma(goal)} ${unit}` : ` ${unit}`}
        </span>
      </div>
      {goal != null && goal > 0 && (
        <div className="ct-wd-bar-track"><div className="ct-wd-bar-fill" style={{ width: `${pct}%`, background: color }} /></div>
      )}
    </div>
  )
}

interface DayPanelProps {
  day: DaySummary
  diary: DiaryResponse
  goals: DailyGoal | undefined
  closedMeals: Set<string>
  onToggleMeal: (key: string) => void
}

/** The opened day: the Diary's meal sections (read-only) beside that day's macros. */
function DayPanel({ day, diary, goals, closedMeals, onToggleMeal }: DayPanelProps) {
  const budget = budgetOf(day)
  const macroKcal = day.protein * 4 + day.carbs * 4 + day.fat * 9
  const share = (kcal: number) => (macroKcal > 0 ? Math.round((kcal / macroKcal) * 100) : 0)

  return (
    <div className="ct-wd-panel">
      <div className="ct-wd-meals">
        {MEAL_ORDER.map((mealType) => {
          const meal = diary.meals.find((m) => m.mealType === mealType)
          const label = MEAL_LABELS[mealType] ?? mealType
          const kcal = meal ? Math.round(meal.totals.calories) : 0
          const items = meal?.items ?? []
          const estimate = meal?.estimatedCalories ?? null
          const key = `${day.date}:${mealType}`
          const open = !closedMeals.has(key)
          const empty = items.length === 0 && estimate == null

          return (
            <section key={mealType} className={`ct-wd-meal ct-m-${mealType}`} aria-label={label}>
              <h4 className="ct-wd-meal-h">
                <button type="button" className="ct-wd-meal-btn" aria-expanded={open} onClick={() => onToggleMeal(key)}>
                  <span className="ct-meal-sw" aria-hidden />
                  <span className="ct-meal-title">{label}</span>
                  <span className={'ct-meal-kcal' + (kcal > 0 ? '' : ' none')}>{kcal > 0 ? comma(kcal) : '—'}</span>
                  <span className="ct-wd-meal-chev">{CHEVRON}</span>
                </button>
              </h4>
              {open && (
                <>
                  {meal?.note && <MealNote key={meal.id} text={meal.note} />}
                  {items.map((item) => (
                    <div className="ct-item ct-wd-item" key={item.id}>
                      <span className="ct-wd-item-main">
                        <span className="ct-item-name">{item.food.name}</span>
                        <span className="ct-wd-item-macros">
                          {g(item.quantityGrams)} g · P {g(item.macros.protein)} · C {g(item.macros.carbs)} · F {g(item.macros.fat)}
                        </span>
                      </span>
                      <span className="ct-item-kcal">{comma(item.macros.calories)}</span>
                    </div>
                  ))}
                  {estimate != null && (
                    <div className="ct-item ct-item-est ct-wd-item">
                      <span className="ct-item-name">Estimate</span>
                      <span className="ct-item-kcal">≈ {comma(estimate)}</span>
                    </div>
                  )}
                  {empty && <div className="ct-item ct-wd-item ct-wd-none">Nothing logged</div>}
                </>
              )}
            </section>
          )
        })}
      </div>

      <aside className="ct-wd-macros" aria-label={`Macros for ${weekday(day.date)}, ${shortDate(day.date)}`}>
        <div className="ct-wd-macros-head">
          <span className="ct-wd-macros-title">Macros</span>
          {macroKcal > 0 && (
            <span className="ct-wd-split">
              P {share(day.protein * 4)}% · C {share(day.carbs * 4)}% · F {share(day.fat * 9)}%
            </span>
          )}
        </div>
        <MacroBar label="Calories" value={day.calories} goal={budget || null} unit="kcal" color={isOverGoal(day) ? 'var(--redline)' : 'var(--ink)'} />
        <MacroBar label="Protein" value={day.protein} goal={goals?.protein ?? null} unit="g" color="var(--p)" />
        <MacroBar label="Carbs" value={day.carbs} goal={goals?.carbs ?? null} unit="g" color="var(--c)" />
        <MacroBar label="Fat" value={day.fat} goal={goals?.fat ?? null} unit="g" color="var(--f)" />
        <MacroBar label="Fiber" value={day.fiber} goal={goals?.fiber ?? null} unit="g" color="var(--window)" />

        {diary.exercise.length > 0 && (
          <div className="ct-wd-ex">
            <span className="ct-wd-ex-cap">Exercise</span>
            {diary.exercise.map((e) => (
              <div className="ct-wd-ex-row" key={e.id}>
                <span className="ct-wd-ex-name">{e.name}</span>
                <span className="ct-wd-ex-kcal">−{comma(e.calories)}</span>
              </div>
            ))}
          </div>
        )}

        <Link to={`/diary/${day.date}`} className="ct-wd-open">Open in Diary →</Link>
      </aside>
    </div>
  )
}

interface Props {
  /** The days of the range, oldest first (as the summary returns them). */
  days: DaySummary[]
  today: string
}

/**
 * The week, day by day (wide screens only): each day is a row that opens to show the
 * Diary's meal sections — read-only — beside that day's macros. Newest day first.
 */
export default function WeekDays({ days, today }: Props) {
  const list = [...days].reverse()

  // Same cache key as the Diary page, so a day opened there is already loaded here.
  const diaries = useQueries({
    queries: list.map((d) => ({ queryKey: ['diary', d.date], queryFn: () => getDiary(d.date) })),
  })
  // Macro targets are the current goals (history is kept only for calories, in the summary).
  const { data: goals } = useQuery({ queryKey: ['goals'], queryFn: getGoals })

  const [openDays, setOpenDays] = useState<Set<string>>(() => new Set([today]))
  const [closedMeals, setClosedMeals] = useState<Set<string>>(() => new Set())

  const toggle = (set: Set<string>, key: string) => {
    const next = new Set(set)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    return next
  }
  const anyOpen = list.some((d) => openDays.has(d.date))
  const endsToday = list[0]?.date === today

  return (
    <section className="ct-weekdays" aria-labelledby="weekdays-title">
      <div className="ct-wd-head">
        <h2 className="ct-wd-title" id="weekdays-title">{endsToday ? 'Past 7 days' : 'Day by day'}</h2>
        <button
          type="button"
          className="ct-wd-all"
          onClick={() => setOpenDays(anyOpen ? new Set() : new Set(list.map((d) => d.date)))}
        >
          {anyOpen ? 'Collapse all' : 'Expand all'}
        </button>
      </div>

      {list.map((day, i) => {
        const q = diaries[i]
        const diary = q.data
        const isToday = day.date === today
        const open = openDays.has(day.date)
        const budget = budgetOf(day)
        const status = statusOf(day, isToday)
        const panelId = `wd-panel-${day.date}`

        // How the day's calories divide across meals, on a scale of the budget (or the
        // intake, when that ran past it).
        const scale = Math.max(budget, day.calories, 1)
        const segments = diary
          ? MEAL_ORDER.map((mealType) => ({
              mealType,
              kcal: diary.meals.find((m) => m.mealType === mealType)?.totals.calories ?? 0,
            })).filter((s) => s.kcal > 0)
          : []
        const itemCount = diary ? diary.meals.reduce((s, m) => s + m.items.length, 0) : 0
        const countLabel = q.isPending
          ? 'Loading…'
          : !diary
            ? 'Couldn’t load meals'
            : [
                `${segments.length} of ${MEAL_ORDER.length} meals`,
                plural(itemCount, 'item'),
                diary.exercise.length > 0 ? plural(diary.exercise.length, 'workout') : null,
              ].filter(Boolean).join(' · ')

        return (
          <div className={'ct-card ct-wd-day' + (open ? ' open' : '')} key={day.date}>
            <h3 className="ct-wd-day-h">
              <button
                type="button"
                className="ct-wd-row"
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => setOpenDays((s) => toggle(s, day.date))}
              >
                <span className="ct-wd-chev">{CHEVRON}</span>
                <span className="ct-wd-date">
                  <span className="ct-wd-weekday">{weekday(day.date)}</span>
                  <span className="ct-wd-sub">
                    {shortDate(day.date)}
                    {isToday && <span className="ct-wd-today">Today</span>}
                  </span>
                </span>
                <span className="ct-wd-mid">
                  <span className="ct-wd-track" aria-hidden>
                    {segments.map((s) => (
                      <span key={s.mealType} className={`ct-wd-seg ct-m-${s.mealType}`} style={{ width: `${(s.kcal / scale) * 100}%` }} />
                    ))}
                  </span>
                  <span className="ct-wd-count">{countLabel}</span>
                </span>
                <span className="ct-wd-pcf">
                  <span><i className="p">P</i> {g(day.protein)}g</span>
                  <span><i className="c">C</i> {g(day.carbs)}g</span>
                  <span><i className="f">F</i> {g(day.fat)}g</span>
                </span>
                <span className="ct-wd-kcal">
                  <span>
                    <b className="ct-wd-kcal-num">{comma(day.calories)}</b>
                    {budget > 0 && <span className="ct-wd-kcal-of"> / {comma(budget)}</span>}
                  </span>
                  {status && <span className={`ct-wd-status ${status.tone}`}>{status.text}</span>}
                </span>
              </button>
            </h3>

            {open && (
              <div id={panelId}>
                {q.isPending ? (
                  <div className="ct-wd-msg">Loading…</div>
                ) : !diary ? (
                  <div className="ct-wd-msg">
                    <span>Couldn’t load this day.</span>
                    <button type="button" className="ct-retry-btn" onClick={() => q.refetch()}>Retry</button>
                  </div>
                ) : (
                  <DayPanel
                    day={day}
                    diary={diary}
                    goals={goals}
                    closedMeals={closedMeals}
                    onToggleMeal={(key) => setClosedMeals((s) => toggle(s, key))}
                  />
                )}
              </div>
            )}
          </div>
        )
      })}
    </section>
  )
}
