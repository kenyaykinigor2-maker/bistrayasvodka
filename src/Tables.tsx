import { Fragment, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { count, displayDate, money, rate, sorted } from './analytics';
import type { CellValue, DataIndex, Selection, Sort, SummaryRow } from './analytics';
import { detailsFor, factoryRows } from './analytics';

interface Column {
  key: string;
  label: string;
  numeric?: boolean;
  title?: string;
}

function Head({ columns, sort, change }: { columns: Column[]; sort: Sort; change: (sort: Sort) => void }) {
  return <thead><tr>{columns.map((column) => {
    const active = sort.key === column.key;
    const descending = active && sort.direction === 'desc';
    return <th key={column.key} scope="col" className={column.numeric ? 'numeric' : undefined}
      aria-sort={active ? descending ? 'descending' : 'ascending' : undefined} title={column.title}>
      <button className={active ? 'sort-button active' : 'sort-button'} onClick={() => change({
        key: column.key, direction: active ? descending ? 'asc' : 'desc' : column.numeric ? 'desc' : 'asc',
      })}>
        {column.label}<span className="sort-icon" aria-hidden="true">{active ? descending ? '↓' : '↑' : '↕'}</span>
      </button>
    </th>;
  })}</tr></thead>;
}

export function Empty({ children, columns }: { children: ReactNode; columns: number }) {
  return <tr><td colSpan={columns} className="empty">{children}</td></tr>;
}

const summaryNumbers: Column[] = [
  { key: 'rate', label: 'Брак, %', numeric: true },
  { key: 'defective', label: 'С браком / всего', numeric: true, title: 'Количество уникальных станков с браком и всего отгруженных. Сортировка по числу станков с браком.' },
  { key: 'costPerMachine', label: 'Ремонт на станок', numeric: true, title: 'Стоимость гарантийного ремонта на один станок' },
];

const summaryValue = (row: SummaryRow, key: string) => row[key as 'name' | 'rate' | 'defective' | 'costPerMachine'];

function SummaryNumbers({ row }: { row: SummaryRow }) {
  return <>
    <td className="numeric measure">{rate(row.rate)}</td>
    <td className="numeric tabular">{count.format(row.defective)} <span className="muted">/ {count.format(row.shipped)}</span></td>
    <td className="numeric tabular">{money(row.costPerMachine)}</td>
  </>;
}

export function DirectionTable({ rows, index, scope, openFactory }: {
  rows: SummaryRow[]; index: DataIndex; scope: Selection; openFactory: (direction: string, factory: string) => void;
}) {
  const [sort, setSort] = useState<Sort>({ key: 'default', direction: 'asc' });
  const [expanded, setExpanded] = useState(new Set<string>());
  const toggle = (id: string) => setExpanded((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const view = sort.key === 'default' ? rows : sorted(rows, sort, summaryValue);
  return <section className="panel summary-card" aria-labelledby="directions-heading">
    <div className="card-heading">
      <h2 id="directions-heading">Направления деятельности</h2><span className="count-pill" aria-label={`Направлений: ${rows.length}`}>{rows.length}</span>
    </div>
    <div className="table-scroll summary-scroll" tabIndex={0} aria-label="Таблица направлений деятельности">
      <table className="data-table summary-table direction-table">
        <Head columns={[{ key: 'name', label: 'Направление' }, ...summaryNumbers]} sort={sort} change={setSort} />
        <tbody>{view.map((row) => {
          const open = expanded.has(row.id);
          const children = open ? sorted(factoryRows(index, scope, row.id), sort.key === 'default'
            ? { key: 'name', direction: 'asc' } : sort, summaryValue) : [];
          return <Fragment key={row.id}>
            <tr className={open ? 'open-row' : undefined}>
              <th scope="row"><button className="row-button" aria-expanded={open} onClick={() => toggle(row.id)}>
                <i className={`chevron row-chevron ${open ? 'is-open' : ''}`} aria-hidden="true" />{row.name}
              </button></th>
              <SummaryNumbers row={row} />
            </tr>
            {open && (children.length ? children.map((factory) => <tr key={factory.id} className="child-row">
              <th scope="row"><button className="row-button factory-drill" onClick={() => openFactory(row.id, factory.id)}>{factory.name}</button></th>
              <SummaryNumbers row={factory} />
            </tr>) : <Empty columns={4}>Нет заводов по этим фильтрам</Empty>)}
          </Fragment>;
        })}{!view.length && <Empty columns={4}>Нет направлений по этим фильтрам</Empty>}</tbody>
      </table>
    </div>
    <div className="card-note direction-note"><span className="info-icon" aria-hidden="true">i</span>
      <span>Раскройте направление, чтобы увидеть заводы, и выберите завод для просмотра его моделей.</span></div>
  </section>;
}

export function FactoryTable({ rows, average }: { rows: SummaryRow[]; average: number | null }) {
  const [sort, setSort] = useState<Sort>({ key: 'rate', direction: 'desc' });
  return <section className="panel summary-card" aria-labelledby="factories-heading">
    <div className="card-heading">
      <h2 id="factories-heading">Заводы-изготовители</h2><span className="count-pill" aria-label={`Заводов: ${rows.length}`}>{rows.length}</span>
    </div>
    <div className="table-scroll summary-scroll" tabIndex={0} aria-label="Таблица заводов-изготовителей">
      <table className="data-table summary-table factory-table">
        <Head columns={[{ key: 'name', label: 'Завод-изготовитель' }, ...summaryNumbers]} sort={sort} change={setSort} />
        <tbody>{sorted(rows, sort, summaryValue).map((row) => <tr key={row.id} className={row.highlighted ? 'flagged' : undefined}>
          <th scope="row"><span className="factory-name">
            {row.highlighted && <span className="flag-icon" role="img" aria-label="В ТОП‑15 по браку и ремонт дороже среднего">!</span>}{row.name}
          </span></th>
          <SummaryNumbers row={row} />
        </tr>)}{!rows.length && <Empty columns={4}>Нет заводов по этим фильтрам</Empty>}</tbody>
      </table>
    </div>
    <div className="card-note factory-note">
      <div className="average">В среднем на станок <strong>{money(average)}</strong></div>
      <div className="legend"><span className="flag-key" aria-hidden="true" />ТОП‑15 по браку и ремонт на станок строго дороже среднего.</div>
    </div>
  </section>;
}

interface Breakdown {
  id: string;
  name: string;
  failures: number;
  costs: number;
}

const breakdownValue = (row: Breakdown, key: string) => row[key as 'name' | 'failures' | 'costs'];

export function ModelTable({ index, details, node, showFactory }: {
  index: DataIndex; details: ReturnType<typeof detailsFor>; node: string; showFactory: boolean;
}) {
  const [expanded, setExpanded] = useState(new Set<string>());
  const [sort, setSort] = useState<Sort>({ key: 'failures', direction: 'desc' });

  const modelRows = useMemo(() => details.models.map((model) => {
    const failures = details.failures.filter((failure) => index.machine.get(failure.serial)?.modelId === model.id);
    const expenses = details.expenses.filter((expense) => index.machine.get(expense.serial)?.modelId === model.id);
    const sum = (rows: typeof expenses) => rows.reduce((total, item) => total + item.amount, 0);
    return {
      id: model.id, name: model.name, factory: index.factory.get(model.factoryId)?.name,
      failures: failures.length, costs: sum(expenses),
      nodes: model.nodes.filter((name) => !node || node === name).map((name) => ({
        id: name, name, failures: failures.filter((failure) => failure.node === name).length,
        costs: sum(expenses.filter((expense) => expense.node === name)),
      })),
      unlinked: sum(expenses.filter((expense) => !expense.node)),
    };
  }), [details, index, node]);

  return <div className="table-scroll model-scroll">
    <table className="data-table model-table">
      <Head columns={[{ key: 'name', label: 'Модель / узел' }, { key: 'failures', label: 'Количество поломок', numeric: true },
        { key: 'costs', label: 'Гарантийные расходы', numeric: true }]} sort={sort} change={setSort} />
      <tbody>{sorted(modelRows, sort, breakdownValue).map((row) => {
        const open = expanded.has(row.id);
        return <Fragment key={row.id}>
          <tr className={open ? 'open-row' : undefined}>
            <th scope="row"><button className="row-button model-button" aria-expanded={open} onClick={() => setExpanded((current) => {
              const next = new Set(current);
              if (next.has(row.id)) next.delete(row.id);
              else next.add(row.id);
              return next;
            })}>
              <i className={`chevron row-chevron ${open ? 'is-open' : ''}`} aria-hidden="true" />
              <span>{row.name}{showFactory && <small>{row.factory}</small>}</span>
            </button></th>
            <td className="numeric measure">{count.format(row.failures)}</td>
            <td className="numeric tabular">{money(row.costs)}</td>
          </tr>
          {open && sorted(row.nodes, sort, breakdownValue).map((component) => <tr className="child-row" key={component.id}>
            <th className="node-name" scope="row">{component.name}</th>
            <td className="numeric">{count.format(component.failures)}</td>
            <td className="numeric">{money(component.costs)}</td>
          </tr>)}
          {open && row.unlinked > 0 && <tr className="child-row unlinked-row">
            <th className="node-name" scope="row">Без привязки к узлу <small>учтено в сумме модели</small></th>
            <td className="numeric">—</td><td className="numeric">{money(row.unlinked)}</td>
          </tr>}
        </Fragment>;
      })}{!modelRows.length && <Empty columns={3}>Нет моделей по этим фильтрам</Empty>}</tbody>
    </table>
  </div>;
}

interface RecordRow {
  id: string;
  type: string;
  serial: string;
  failureDate: string | null;
  expenseDate: string | null;
  factory: string | null;
  model: string | null;
  node: string | null;
  direction: string | null;
  amount: number | null;
}

const pageSize = 20;
const recordColumns: Column[] = [
  { key: 'failureDate', label: 'Дата поломки' }, { key: 'expenseDate', label: 'Дата затрат' },
  { key: 'factory', label: 'Изготовитель' }, { key: 'model', label: 'Модель' }, { key: 'node', label: 'Узел' },
  { key: 'direction', label: 'Направление' }, { key: 'serial', label: 'Серийный №' },
  { key: 'type', label: 'Запись' }, { key: 'amount', label: 'Расходы', numeric: true },
];

export function Records({ index, scope }: { index: DataIndex; scope: Selection }) {
  const [sort, setSort] = useState<Sort>({ key: 'failureDate', direction: 'desc' });
  const [page, setPage] = useState(0);
  const rows = useMemo(() => {
    const describe = (serial: string) => {
      const model = index.model.get(index.machine.get(serial)?.modelId ?? '');
      return { model: model?.name ?? null, factory: index.factory.get(model?.factoryId ?? '')?.name ?? null,
        direction: index.direction.get(model?.directionId ?? '')?.name ?? null };
    };
    const records: RecordRow[] = [
      ...scope.failures.map((failure) => ({
        ...describe(failure.serial), id: failure.id,
        type: failure.confirmed ? 'Заводской дефект' : 'Поломка', serial: failure.serial,
        failureDate: failure.date, expenseDate: null, node: failure.node, amount: null,
      })),
      ...scope.expenses.map((expense) => ({
        ...describe(expense.serial), id: expense.id, type: expense.category, serial: expense.serial,
        failureDate: index.failure.get(expense.failureId)?.date ?? null,
        expenseDate: expense.date, node: expense.node, amount: expense.amount,
      })),
    ];
    return sorted(records, sort, (row, key): CellValue => row[key as keyof RecordRow]);
  }, [index, scope, sort]);

  const last = Math.max(0, Math.ceil(rows.length / pageSize) - 1);
  const current = Math.min(page, last);
  const start = current * pageSize;
  const end = Math.min(start + pageSize, rows.length);
  return <details className="panel records-card">
    <summary><span><i className="chevron row-chevron" aria-hidden="true" />Записи о поломках и затратах</span>
      <span className="count-pill">{count.format(rows.length)}</span></summary>
    <p className="records-note">Записи по шести верхним фильтрам</p>
    <div className="table-scroll records-scroll" tabIndex={0} aria-label="Таблица отдельных записей">
      <table className="data-table records-table">
        <Head columns={recordColumns} sort={sort} change={(value) => { setPage(0); setSort(value); }} />
        <tbody>{rows.slice(start, end).map((row) => <tr key={row.id}>
          <td className="tabular">{displayDate(row.failureDate)}</td><td className="tabular">{displayDate(row.expenseDate)}</td>
          <td>{row.factory ?? '—'}</td><td>{row.model ?? '—'}</td><td>{row.node ?? '—'}</td><td>{row.direction ?? '—'}</td>
          <td className="tabular">{row.serial}</td><td>{row.type}</td><td className="numeric tabular">{money(row.amount)}</td>
        </tr>)}{!rows.length && <Empty columns={recordColumns.length}>Нет записей по этим фильтрам</Empty>}</tbody>
      </table>
    </div>
    {rows.length > 0 && <div className="pagination">
      <span aria-live="polite">{count.format(start + 1)}–{count.format(end)} из {count.format(rows.length)}</span>
      <div><button className="secondary-button" disabled={current === 0} onClick={() => setPage(current - 1)}>Назад</button>
        <button className="secondary-button" disabled={current === last} onClick={() => setPage(current + 1)}>Далее</button></div>
    </div>}
  </details>;
}
