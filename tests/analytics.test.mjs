import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { comparison, createIndex, factoryRows, initialFilters, selection, summarize, toggleFactories } from '../src/analytics.ts';

const data = JSON.parse(readFileSync(new URL('../public/api/demo.json', import.meta.url), 'utf8'));
const index = createIndex(data);

test('периоды поломок и затрат независимы', () => {
  const defaults = initialFilters();
  const scope = selection(index, defaults);
  const failurePeriod = { from: '2025-01-01', to: '2025-12-31' };
  const costPeriod = { from: '2026-01-01', to: '2026-03-31' };
  const byFailure = selection(index, { ...defaults, failurePeriod });
  const byCost = selection(index, { ...defaults, costPeriod });
  const both = selection(index, { ...defaults, failurePeriod, costPeriod });
  assert.deepEqual(byFailure.expenses, scope.expenses);
  assert.deepEqual(byCost.failures, scope.failures);
  assert.ok(byFailure.failures.length < scope.failures.length);
  assert.ok(byCost.expenses.length > 0 && byCost.expenses.length < scope.expenses.length);
  assert.deepEqual(both.failures, byFailure.failures);
  assert.deepEqual(both.expenses, byCost.expenses);
  assert.ok(both.expenses.some((expense) => index.failure.get(expense.failureId).date > failurePeriod.to));
});

test('станки с повторными поломками учитываются один раз в доле брака', () => {
  const scope = selection(index, initialFilters());
  const confirmed = scope.failures.filter((failure) => failure.confirmed);
  const serials = new Set(confirmed.map((failure) => failure.serial));
  const metrics = summarize(index, scope, data.models.map((model) => model.id));
  assert.ok(serials.size < confirmed.length);
  assert.equal(metrics.defective, serials.size);
  assert.equal(metrics.shipped, data.machines.length);
  assert.equal(metrics.rate, serials.size / data.machines.length * 100);
  const duplicatedShipment = { ...scope, shipped: [...scope.shipped, scope.shipped[0]] };
  assert.equal(summarize(index, duplicatedShipment, data.models.map((model) => model.id)).shipped, metrics.shipped);
  const expense = scope.expenses.reduce((sum, record) => sum + record.amount, 0);
  assert.equal(metrics.totalExpenses, expense);
  assert.equal(metrics.costPerMachine, expense / new Set(scope.expenses.map((record) => record.serial)).size);
});

test('группы используют общий набор уникальных изготовителей', () => {
  const group = (id) => data.factories.filter((factory) => factory.directions.includes(id)).map((factory) => factory.id);
  const sheet = group('sheet');
  const cnc = group('cnc');
  const shared = sheet.find((id) => cnc.includes(id));
  let factories = toggleFactories(new Set(), sheet);
  factories = toggleFactories(factories, cnc);
  assert.equal(factories.size, sheet.length + cnc.length - 1);
  factories = toggleFactories(factories, [shared]);
  assert.equal(factories.has(shared), false);
  const filtered = factoryRows(index, selection(index, { ...initialFilters(), factories }));
  assert.ok(!filtered.some((factory) => factory.id === shared));
  assert.equal(filtered.length, factories.size);
  assert.equal(factoryRows(index, selection(index, initialFilters())).length, data.factories.length);
});

test('подсветка требует ТОП‑15 и стоимости строго выше среднего', () => {
  const rows = Array.from({ length: 17 }, (_, i) => ({
    id: String(i), name: String(i), rate: 50 - i,
    costPerMachine: [0, 16].includes(i) ? 20 : [1, 15].includes(i) ? 0 : 10,
  }));
  rows.push({ id: 'missing', name: 'missing', rate: 0, costPerMachine: null });
  const result = comparison(rows);
  assert.equal(result.average, 10);
  assert.deepEqual([...result.highlighted], ['0']);
});

test('расходы без узла входят в итог модели и исключаются фильтром узла', () => {
  const defaults = initialFilters();
  const scope = selection(index, defaults);
  const expense = scope.expenses.find((row) => row.node === null);
  assert.ok(expense);
  const model = index.model.get(index.machine.get(expense.serial).modelId);
  const specific = selection(index, { ...defaults, model: model.id, node: model.nodes[0] });
  assert.ok(specific.expenses.every((row) => row.node === model.nodes[0]));
  assert.ok(!specific.expenses.some((row) => row.id === expense.id));
  const metrics = summarize(index, scope, [model.id]);
  const forNode = summarize(index, scope, [model.id], model.nodes[0]);
  assert.deepEqual(forNode, summarize(index, specific, [model.id]));
  assert.equal(forNode.shipped, metrics.shipped);
  const repaired = new Set(specific.expenses.map((row) => row.serial)).size;
  const total = specific.expenses.reduce((sum, row) => sum + row.amount, 0);
  assert.equal(forNode.totalExpenses, total);
  assert.equal(forNode.costPerMachine, repaired ? total / repaired : null);
});
