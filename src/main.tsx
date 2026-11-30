import { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { comparison, createIndex, detailsFor, factoryRows, initialFilters, selection, summarize } from './analytics';
import type { DemoData, Filters } from './analytics';
import { FilterBar, SelectField } from './Filters';
import { DirectionTable, FactoryTable, ModelTable, Records } from './Tables';
import './style.css';

function Methodology() {
  return <details className="methodology">
    <summary><i className="chevron row-chevron" aria-hidden="true" />Как рассчитаны показатели</summary>
    <ul>
      <li><strong>Процент брака.</strong> Уникальные станки с подтверждённым заводским дефектом в выбранном периоде делятся на станки, отгруженные к концу этого периода. В строке узла учитываются дефекты этого узла и станки, на которых он установлен.</li>
      <li><strong>Ремонт на станок или узел.</strong> Общие гарантийные расходы по дате затрат делятся на число разных станков, по которым в этом периоде учтены расходы на завершённый гарантийный ремонт. Для узла учитываются только адресно привязанные расходы. Дата поломки этот показатель не ограничивает.</li>
      <li><strong>Среднее по заводам.</strong> Среднее арифметическое доступных показателей по заводам. Верхний выбор заводов не меняет базу сравнения. Остальные верхние фильтры применяются. При равном проценте брака места в ТОП‑15 определяются по названию завода. Сравнение проводится до округления.</li>
      <li><strong>Модели и узлы.</strong> Из верхних фильтров к блоку применяются только период поломок и период затрат. Направление и завод выбираются в самом блоке.</li>
      <li><strong>Расходы без узла.</strong> Сумма учитывается на уровне модели. При выборе узла в верхнем фильтре сводные таблицы и отдельные записи учитывают расходы с явной привязкой к этому узлу.</li>
    </ul>
    <p>Перед подключением 1С нужно подтвердить признаки заводского дефекта и гарантии, даты начала и окончания гарантии, состав отгрузок, знаменатели и базу сравнения.</p>
  </details>;
}

function Dashboard({ data }: { data: DemoData }) {
  const [filters, setFilters] = useState<Filters>(initialFilters);
  const [detail, setDetail] = useState<{ direction: string; factory: string; model?: { id: string } }>({ direction: '', factory: '' });
  const detailCard = useRef<HTMLElement>(null);
  const detailHeading = useRef<HTMLHeadingElement>(null);
  const index = useMemo(() => createIndex(data), [data]);
  const scope = useMemo(() => selection(index, filters), [index, filters]);
  const { failurePeriod, costPeriod } = filters;
  const detailScope = useMemo(() => selection(index, { ...initialFilters(), failurePeriod, costPeriod }),
    [index, failurePeriod, costPeriod]);
  const { average, highlighted } = useMemo(() => comparison(factoryRows(index,
    selection(index, { ...filters, factories: new Set() }))),
  [index, filters.costPeriod, filters.failurePeriod, filters.direction, filters.model, filters.node]);
  const directions = data.directions.filter((direction) => !filters.direction || direction.id === filters.direction);
  const directionRows = directions.map((direction) => ({
    ...direction,
    ...summarize(index, scope, scope.models.filter((model) => model.directionId === direction.id).map((model) => model.id)),
  }));
  const factories = factoryRows(index, scope).map((row) => ({ ...row, highlighted: highlighted.has(row.id) }));

  const detailDirection = detail.direction || data.directions[0]?.id || '';
  const detailFactoryIds = new Set(detailScope.models.filter((model) => model.directionId === detailDirection).map((model) => model.factoryId));
  const detailFactories = data.factories.filter((factory) => detailFactoryIds.has(factory.id)).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  const detailFactory = detailFactoryIds.has(detail.factory) ? detail.factory : '';
  const modelDetails = useMemo(() => detailsFor(index, detailScope, detailDirection, detailFactory),
    [index, detailScope, detailDirection, detailFactory]);

  const drill = (direction: string, factory: string, model?: string) => {
    setDetail({ direction, factory, model: model ? { id: model } : undefined });
    detailHeading.current?.focus({ preventScroll: true });
    detailCard.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return <>
    <FilterBar data={data} filters={filters} setFilters={setFilters} reset={() => setFilters(initialFilters())} />
    <div className="summary-grid">
      <DirectionTable rows={directionRows} index={index} scope={scope} openFactory={drill} />
      <FactoryTable rows={factories} average={average} index={index} scope={scope} openModel={drill} />
    </div>
    <section className="panel details-card" aria-labelledby="models-heading" ref={detailCard}>
      <div className="card-heading detail-heading">
        <div className="title-with-count"><h2 id="models-heading" ref={detailHeading} tabIndex={-1}>Модели и узлы</h2>
          <span className="count-pill" aria-label={`Моделей: ${modelDetails.models.length}`}>{modelDetails.models.length}</span></div>
        <div className="detail-filters">
          <SelectField label="Направление деятельности" id="detail-direction" value={detailDirection}
            onChange={(direction) => setDetail({ direction, factory: '' })}>
            {data.directions.map((direction) => <option key={direction.id} value={direction.id}>{direction.name}</option>)}
          </SelectField>
          <SelectField label="Завод-изготовитель" id="detail-factory" value={detailFactory}
            onChange={(factory) => setDetail({ direction: detailDirection, factory })}>
            <option value="">Все заводы направления</option>
            {detailFactories.map((factory) => <option key={factory.id} value={factory.id}>{factory.name}</option>)}
          </SelectField>
        </div>
      </div>
      <ModelTable index={index} details={modelDetails} showFactory={!detailFactory} requestedModel={detail.model} />
    </section>
    <Records index={index} scope={scope} />
    <Methodology />
  </>;
}

function App() {
  const [data, setData] = useState<DemoData>();
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch(new URL('api/demo.json', document.baseURI), { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json() as Promise<DemoData>;
      })
      .then(setData)
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [attempt]);

  return <>
    <header className="masthead">
      <div className="masthead-inner">
        <div className="brand"><span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
          <span>Надёжность оборудования</span></div>
        <span className="demo-badge"><i aria-hidden="true" />Демонстрационные данные</span>
      </div>
    </header>
    <main className="page">
      <div className="page-heading">
        <h1>Сводка надёжности</h1>
        <p>Заводской брак, поломки и расходы на гарантийный ремонт</p>
      </div>
      {data ? <Dashboard data={data} /> : <div className="panel load-state" role={error ? 'alert' : 'status'}>
        {error ? <>Не удалось загрузить демонстрационные данные. <button className="secondary-button" onClick={() => {
          setError(false);
          setAttempt((current) => current + 1);
        }}>Повторить</button></> : 'Загружаем демонстрационные данные…'}
      </div>}
    </main>
  </>;
}

createRoot(document.getElementById('root')!).render(<App />);
