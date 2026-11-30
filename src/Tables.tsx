import { Fragment, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { count, displayDate, money, rate, sorted } from './analytics';
import type { CellValue, DataIndex, Selection, Sort, SummaryRow } from './analytics';
import { detailsFor, factoryRows, summarize } from './analytics';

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
  { key: 'totalExpenses', label: 'Общие расходы', numeric: true, title: 'Сумма гарантийных расходов за выбранный период затрат' },
];

const summaryValue = (row: SummaryRow, key: string) =>
  row[key as 'name' | 'rate' | 'defective' | 'costPerMachine' | 'totalExpenses'];

function SummaryNumbers({ row, inlineCounts = false }: { row: SummaryRow; inlineCounts?: boolean }) {
  const counts = <>{count.format(row.defective)} <span className="muted">/ {count.format(row.shipped)}</span></>;
  return <>
    <td className="numeric measure">{rate(row.rate)}{inlineCounts && <small className="row-meta">{counts}</small>}</td>
    {!inlineCounts && <td className="numeric tabular">{counts}</td>}
    <td className="numeric tabular">{money(row.costPerMachine)}</td>
    <td className="numeric tabular">{money(row.totalExpenses)}</td>
  </>;
}

function useExpandedRows() {
  const [expanded, setExpanded] = useState(new Set<string>());
  const toggle = (id: string) => setExpanded((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  return { expanded, setExpanded, toggle };
}

export function DirectionTable({ rows, index, scope, openFactory }: {
  rows: SummaryRow[]; index: DataIndex; scope: Selection; openFactory: (direction: string, factory: string) => void;
}) {
  const [sort, setSort] = useState<Sort>({ key: 'default', direction: 'asc' });
  const { expanded, toggle } = useExpandedRows();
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
            </tr>) : <Empty columns={1 + summaryNumbers.length}>Нет заводов по этим фильтрам</Empty>)}
          </Fragment>;
        })}{!view.length && <Empty columns={1 + summaryNumbers.length}>Нет направлений по этим фильтрам</Empty>}</tbody>
      </table>
    </div>
    <div className="card-note direction-note"><span className="info-icon" aria-hidden="true">i</span>
      <span>Раскройте направление, чтобы увидеть заводы, и выберите завод для просмотра его моделей.</span></div>
  </section>;
}

export function FactoryTable({ rows, average, index, scope, openModel }: {
  rows: SummaryRow[]; average: number | null; index: DataIndex; scope: Selection;
  openModel: (direction: string, factory: string, model: string) => void;
}) {
  const [sort, setSort] = useState<Sort>({ key: 'rate', direction: 'desc' });
  const { expanded, toggle } = useExpandedRows();
  return <section className="panel summary-card" aria-labelledby="factories-heading">
    <div className="card-heading">
      <h2 id="factories-heading">Заводы-изготовители</h2><span className="count-pill" aria-label={`Заводов: ${rows.length}`}>{rows.length}</span>
    </div>
    <div className="table-scroll summary-scroll" tabIndex={0} aria-label="Таблица заводов-изготовителей">
      <table className="data-table summary-table factory-table">
        <Head columns={[{ key: 'name', label: 'Завод-изготовитель' }, ...summaryNumbers]} sort={sort} change={setSort} />
        <tbody>{sorted(rows, sort, summaryValue).map((row) => {
          const open = expanded.has(row.id);
          const models = open ? scope.models.filter((model) => model.factoryId === row.id).map((model) => ({
            ...model, ...summarize(index, scope, [model.id]),
          })) : [];
          return <Fragment key={row.id}>
            <tr className={row.highlighted ? 'flagged' : open ? 'open-row' : undefined}>
              <th scope="row"><button className="row-button" aria-expanded={open} onClick={() => toggle(row.id)}>
                <i className={`chevron row-chevron ${open ? 'is-open' : ''}`} aria-hidden="true" />
                {row.highlighted && <span className="flag-icon" role="img" aria-label="В ТОП‑15 по браку и ремонт дороже среднего">!</span>}
                {row.name}
              </button></th>
              <SummaryNumbers row={row} />
            </tr>
            {open && sorted(models, sort, summaryValue).map((model) => <tr key={model.id} className="child-row">
              <th scope="row"><button className="row-button factory-drill" onClick={() => openModel(model.directionId, row.id, model.id)}>
                <span>{model.name}<small className="row-meta">{index.direction.get(model.directionId)?.name}</small></span>
              </button></th>
              <SummaryNumbers row={model} />
            </tr>)}
          </Fragment>;
        })}{!rows.length && <Empty columns={1 + summaryNumbers.length}>Нет заводов по этим фильтрам</Empty>}</tbody>
      </table>
    </div>
    <div className="card-note factory-note">
      <div className="average">В среднем на станок <strong>{money(average)}</strong></div>
      <div className="legend"><span className="flag-key" aria-hidden="true" />ТОП‑15 по браку и ремонт на станок строго дороже среднего.</div>
    </div>
  </section>;
}

const modelColumns: Column[] = [
  { key: 'name', label: 'Модель / узел' },
  summaryNumbers[0],
  { key: 'costPerMachine', label: 'Ремонт на станок / узел', numeric: true },
  summaryNumbers[3],
];

export function ModelTable({ index, details, showFactory, requestedModel }: {
  index: DataIndex; details: ReturnType<typeof detailsFor>; showFactory: boolean; requestedModel?: { id: string };
}) {
  const { expanded, setExpanded, toggle } = useExpandedRows();
  const [sort, setSort] = useState<Sort>({ key: 'rate', direction: 'desc' });
  useEffect(() => {
    if (requestedModel) setExpanded((current) => new Set(current).add(requestedModel.id));
  }, [requestedModel, setExpanded]);

  const modelRows = useMemo(() => details.models.map((model) => ({
    ...model, factory: index.factory.get(model.factoryId)?.name, ...summarize(index, details, [model.id]),
  })), [details, index]);

  return <div className="table-scroll model-scroll" tabIndex={0} aria-label="Таблица моделей и узлов">
    <table className="data-table model-table">
      <Head columns={modelColumns} sort={sort} change={setSort} />
      <tbody>{sorted(modelRows, sort, summaryValue).map((row) => {
        const open = expanded.has(row.id);
        const nodes = open ? row.nodes.map((name) => ({
          id: name, name, ...summarize(index, details, [row.id], name),
        })) : [];
        const unlinked = open ? details.expenses.filter((expense) => expense.node === null &&
          index.machine.get(expense.serial)?.modelId === row.id).reduce((total, expense) => total + expense.amount, 0) : 0;
        return <Fragment key={row.id}>
          <tr className={open ? 'open-row' : undefined}>
            <th scope="row"><button className="row-button model-button" aria-expanded={open} onClick={() => toggle(row.id)}>
              <i className={`chevron row-chevron ${open ? 'is-open' : ''}`} aria-hidden="true" />
              <span>{row.name}{showFactory && <small>{row.factory}</small>}</span>
            </button></th>
            <SummaryNumbers row={row} inlineCounts />
          </tr>
          {sorted(nodes, sort, summaryValue).map((component) => <tr className="child-row" key={component.id}>
            <th className="node-name" scope="row">{component.name}</th>
            <SummaryNumbers row={component} inlineCounts />
          </tr>)}
          {unlinked !== 0 && <tr className="child-row unlinked-row">
            <th className="node-name" scope="row">Без привязки к узлу <small>учтено в сумме модели</small></th>
            <td className="numeric">—</td><td className="numeric">—</td><td className="numeric">{money(unlinked)}</td>
          </tr>}
        </Fragment>;
      })}{!modelRows.length && <Empty columns={modelColumns.length}>Нет моделей по этим фильтрам</Empty>}</tbody>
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
