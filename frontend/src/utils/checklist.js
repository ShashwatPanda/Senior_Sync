const STORAGE_KEY = 'seniorsync_daily_tasks';

export const DEFAULT_TASKS = [
  {
    id: 1,
    time: '8:00 AM',
    title: 'Morning Blood Pressure Pill (Amlovas 5mg)',
    completed: true,
    tag: 'Medication',
    note: 'Take with full glass of water after breakfast',
  },
  {
    id: 2,
    time: '11:00 AM',
    title: 'Learn 1 Modern Word ("No Cap")',
    completed: false,
    tag: 'Learning',
    note: 'Gen Z slang audio flashcard',
  },
  {
    id: 3,
    time: '1:30 PM',
    title: 'Afternoon Diabetes Tablet (Metformin 500mg)',
    completed: false,
    tag: 'Medication',
    note: 'Take immediately after lunch',
  },
  {
    id: 4,
    time: '5:00 PM',
    title: 'Review Emergency Sign Gesture ("HELP!")',
    completed: false,
    tag: 'Safety',
    note: 'Practice 2-hand upward gesture',
  },
];

function getTodayKey() {
  return new Date().toISOString().slice(0, 10);
}

export function loadDailyTasks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.date === getTodayKey() && Array.isArray(parsed.tasks)) {
        return parsed.tasks;
      }
    }
  } catch (e) {}
  return DEFAULT_TASKS;
}

export function saveDailyTasks(tasks) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ date: getTodayKey(), tasks })
    );
    window.dispatchEvent(new Event('seniorsync_tasks_updated'));
  } catch (e) {}
}

export function completeChecklistTaskById(taskId) {
  const tasks = loadDailyTasks();
  let changed = false;
  const updated = tasks.map((t) => {
    if (t.id === taskId && !t.completed) {
      changed = true;
      return { ...t, completed: true };
    }
    return t;
  });
  if (changed) {
    saveDailyTasks(updated);
  }
  return changed;
}

export function completeNextTaskByTag(tag) {
  const tasks = loadDailyTasks();
  const target = tasks.find((t) => t.tag === tag && !t.completed);
  if (target) {
    return completeChecklistTaskById(target.id);
  }
  return false;
}

export function syncScannedMedicationsToChecklist(medicines = []) {
  if (!Array.isArray(medicines) || medicines.length === 0) return;

  const currentTasks = loadDailyTasks();
  const nonMedTasks = currentTasks.filter((t) => t.tag !== 'Medication');

  const medTasks = medicines.map((med, idx) => ({
    id: 100 + idx,
    time: med.time || med.timing || med.dosage || 'Daily',
    title: med.name || med.medicine_name || 'Prescription Medicine',
    completed: false,
    tag: 'Medication',
    note: med.instructions || med.purpose || 'Follow prescribed dosage.',
  }));

  saveDailyTasks([...medTasks, ...nonMedTasks]);
}
