export interface Named {
  id: string;
  name: string;
}

export interface Factory extends Named {
  directions: string[];
}

export interface Model extends Named {
  factoryId: string;
  directionId: string;
  nodes: string[];
}

export interface Machine {
  serial: string;
  modelId: string;
  shipped: string;
}

export interface Failure {
  id: string;
  serial: string;
  date: string;
  node: string;
  confirmed: boolean;
  warrantyRepaired: boolean;
}

export interface Expense {
  id: string;
  serial: string;
  failureId: string;
  date: string;
  node: string | null;
  category: string;
  amount: number;
}

export interface DemoData {
  directions: Named[];
  factories: Factory[];
  models: Model[];
  machines: Machine[];
  failures: Failure[];
  expenses: Expense[];
}

export interface Period {
  from: string;
  to: string;
}

export interface Filters {
  failurePeriod: Period;
  costPeriod: Period;
  factories: Set<string>;
  model: string;
  node: string;
  direction: string;
}

export const initialFilters = (): Filters => ({
  failurePeriod: { from: '', to: '' },
  costPeriod: { from: '', to: '' },
  factories: new Set(), model: '', node: '', direction: '',
});

export function toggleFactories(current: Set<string>, ids: string[]) {
  const next = new Set(current);
  const remove = ids.every((id) => next.has(id));
  for (const id of ids) {
    if (remove) next.delete(id);
    else next.add(id);
  }
  return next;
}

export function inPeriod(date: string, period: Period) {
  return (!period.from || date >= period.from) && (!period.to || date <= period.to);
}

export function matchingModels(data: DemoData, filters: Filters, exclude?: 'model' | 'node') {
  return data.models.filter((model) =>
    (!filters.direction || model.directionId === filters.direction) &&
    (!filters.factories.size || filters.factories.has(model.factoryId)) &&
    (exclude === 'model' || !filters.model || model.id === filters.model) &&
    (exclude === 'node' || !filters.node || model.nodes.includes(filters.node)),
  );
}

export function createIndex(data: DemoData) {
  return {
    data,
    model: new Map(data.models.map((model) => [model.id, model])),
    machine: new Map(data.machines.map((machine) => [machine.serial, machine])),
    failure: new Map(data.failures.map((failure) => [failure.id, failure])),
    factory: new Map(data.factories.map((factory) => [factory.id, factory])),
    direction: new Map(data.directions.map((direction) => [direction.id, direction])),
  };
}

export type DataIndex = ReturnType<typeof createIndex>;

export function selection(index: DataIndex, filters: Filters) {
  const models = matchingModels(index.data, filters);
  const modelIds = new Set(models.map((model) => model.id));
  const machines = index.data.machines.filter((machine) => modelIds.has(machine.modelId));
  const serials = new Set(machines.map((machine) => machine.serial));
  const shipped = machines.filter((machine) => !filters.failurePeriod.to || machine.shipped <= filters.failurePeriod.to);
  const shippedSerials = new Set(shipped.map((machine) => machine.serial));
  const failures = index.data.failures.filter((failure) =>
    shippedSerials.has(failure.serial) && inPeriod(failure.date, filters.failurePeriod) &&
    (!filters.node || filters.node === failure.node),
  );
  const expenses = index.data.expenses.filter((expense) => {
    const linked = index.failure.get(expense.failureId);
    return serials.has(expense.serial) && linked?.serial === expense.serial && linked.warrantyRepaired &&
      inPeriod(expense.date, filters.costPeriod) && (!filters.node || filters.node === expense.node);
  });
  return { models, shipped, failures, expenses };
}

export type Selection = ReturnType<typeof selection>;

export interface Metrics {
  shipped: number;
  defective: number;
  rate: number | null;
  costPerMachine: number | null;
  totalExpenses: number;
}

export function summarize(index: DataIndex, source: Selection, modelIds: Iterable<string>, node?: string): Metrics {
  const ids = new Set(modelIds);
  const includes = (serial: string) => ids.has(index.machine.get(serial)?.modelId ?? '');
  const shipped = new Set(source.shipped.filter((machine) => ids.has(machine.modelId)).map((machine) => machine.serial)).size;
  const defective = new Set(source.failures.filter((failure) =>
    failure.confirmed && includes(failure.serial) && (node === undefined || failure.node === node))
    .map((failure) => failure.serial)).size;
  const costs = source.expenses.filter((expense) => includes(expense.serial) && (node === undefined || expense.node === node));
  const repaired = new Set(costs.map((expense) => expense.serial)).size;
  const totalExpenses = costs.reduce((total, expense) => total + expense.amount, 0);
  return {
    shipped, defective, totalExpenses,
    rate: shipped ? defective / shipped * 100 : null,
    costPerMachine: repaired ? totalExpenses / repaired : null,
  };
}

export interface SummaryRow extends Named, Metrics {
  highlighted?: boolean;
}

const collator = new Intl.Collator('ru', { numeric: true });

export function comparison(rows: SummaryRow[]) {
  const costs = rows.flatMap((row) => row.costPerMachine === null ? [] : [row.costPerMachine]);
  const average = costs.length ? costs.reduce((total, cost) => total + cost, 0) / costs.length : null;
  const ranked = rows.filter((row) => row.rate !== null).sort((left, right) =>
    (right.rate ?? 0) - (left.rate ?? 0) || collator.compare(left.name, right.name) || collator.compare(left.id, right.id),
  );
  const highlighted = new Set(ranked.slice(0, 15)
    .filter((row) => average !== null && row.costPerMachine !== null && row.costPerMachine > average)
    .map((row) => row.id));
  return { average, highlighted };
}

export function factoryRows(index: DataIndex, source: Selection, direction?: string): SummaryRow[] {
  const grouped = new Map<string, string[]>();
  for (const model of source.models) {
    if (direction && model.directionId !== direction) continue;
    const group = grouped.get(model.factoryId) ?? [];
    group.push(model.id);
    grouped.set(model.factoryId, group);
  }
  return [...grouped].map(([id, models]) => ({
    id, name: index.factory.get(id)?.name ?? id, ...summarize(index, source, models),
  }));
}

export function detailsFor(index: DataIndex, source: Selection, direction: string, factory: string) {
  const models = source.models.filter((model) => model.directionId === direction && (!factory || model.factoryId === factory));
  const modelIds = new Set(models.map((model) => model.id));
  const includes = (serial: string) => modelIds.has(index.machine.get(serial)?.modelId ?? '');
  const shipped = source.shipped.filter((machine) => modelIds.has(machine.modelId));
  const failures = source.failures.filter((failure) => includes(failure.serial));
  const expenses = source.expenses.filter((expense) => includes(expense.serial));
  return { models, shipped, failures, expenses };
}

export type Sort = { key: string; direction: 'asc' | 'desc' };
export type CellValue = string | number | null;

export function sorted<T>(rows: readonly T[], sort: Sort, value: (row: T, key: string) => CellValue) {
  return [...rows].sort((left, right) => {
    const a = value(left, sort.key);
    const b = value(right, sort.key);
    if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1;
    const comparison = typeof a === 'number' && typeof b === 'number' ? a - b : collator.compare(String(a), String(b));
    return sort.direction === 'asc' ? comparison : -comparison;
  });
}

export const count = new Intl.NumberFormat('ru-RU');
const rubles = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 });
const percent = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export const money = (value: number | null) => value === null ? '—' : rubles.format(value);
export const rate = (value: number | null) => value === null ? '—' : `${percent.format(value)} %`;
export const displayDate = (date: string | null) => date ? date.split('-').reverse().join('.') : '—';
