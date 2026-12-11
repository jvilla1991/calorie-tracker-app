// The four meal slots of a day, shared by the Diary and the Metrics day-by-day list.

export const MEAL_LABELS: Record<string, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snack',
}

/** Display order of the meal slots. */
export const MEAL_ORDER = ['breakfast', 'lunch', 'dinner', 'snack']
