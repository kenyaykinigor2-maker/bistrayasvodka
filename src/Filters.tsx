import { useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { displayDate, matchingModels, toggleFactories } from './analytics';
import type { DemoData, Filters, Period } from './analytics';

type Popup = 'failures' | 'costs' | 'factories';

export function SelectField({ label, id, value, onChange, children }: {
  label: string; id: string; value: string; onChange: (value: string) => void; children: ReactNode;
}) {
  return <label className="field" htmlFor={id}>
    <span>{label}</span>
    <div className="select-wrap"><select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
      {children}
    </select><i className="chevron" aria-hidden="true" /></div>
  </label>;
}

function DateRange({ period, onApply }: { period: Period; onApply: (period: Period) => void }) {
  const [draft, setDraft] = useState(period);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onApply(draft);
  };
  return <form className="popover date-popover" onSubmit={submit}>
    <div className="date-inputs">
      <label className="field">С даты<input type="date" value={draft.from} max={draft.to || undefined}
        onChange={(event) => setDraft({ ...draft, from: event.target.value })} /></label>
      <label className="field">По дату<input type="date" value={draft.to} min={draft.from || undefined}
        onChange={(event) => setDraft({ ...draft, to: event.target.value })} /></label>
    </div>
    <div className="popover-actions">
      <button className="text-button" type="button" onClick={() => onApply({ from: '', to: '' })}>Весь период</button>
      <button className="primary-button" type="submit">Применить</button>
    </div>
  </form>;
}

function Checkbox({ checked, mixed = false, label, change }: {
  checked: boolean; mixed?: boolean; label: string; change: () => void;
}) {
  return <label className="check-label">
    <input type="checkbox" checked={checked} onChange={change}
      ref={(element) => { if (element) element.indeterminate = mixed; }} />
    {label}
  </label>;
}

export function FilterBar({ data, filters, setFilters, reset }: {
  data: DemoData; filters: Filters; setFilters: (filters: Filters) => void; reset: () => void;
}) {
  const [popup, setPopup] = useState<Popup | null>(null);
  const region = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!popup) return;
    const outside = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && !target.closest(`[data-popup="${popup}"]`)) setPopup(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPopup(null);
        region.current?.querySelector<HTMLButtonElement>(`[data-popup="${popup}"] > button`)?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [popup]);

  const change = (values: Partial<Filters>) => {
    const next = { ...filters, ...values };
    if (next.model && !matchingModels(data, next, 'model').some((model) => model.id === next.model)) next.model = '';
    if (next.node && !matchingModels(data, next, 'node').some((model) => model.nodes.includes(next.node))) next.node = '';
    setFilters(next);
  };

  const dateField = (name: 'failures' | 'costs', label: string, key: 'failurePeriod' | 'costPeriod') => {
    const period = filters[key];
    const caption = period.from && period.to ? `${displayDate(period.from)} – ${displayDate(period.to)}`
      : period.from ? `С ${displayDate(period.from)}` : period.to ? `До ${displayDate(period.to)}` : 'Весь период';
    return <div className="field popup-field" data-popup={name}>
      <span id={`${name}-label`}>{label}</span>
      <button className="field-button" type="button" aria-labelledby={`${name}-label ${name}-caption`}
        title={caption} aria-expanded={popup === name} onClick={() => setPopup(popup === name ? null : name)}>
        <span className="calendar-icon" aria-hidden="true" /><span id={`${name}-caption`}>{caption}</span>
        <i className="chevron" aria-hidden="true" />
      </button>
      {popup === name && <DateRange period={period} onApply={(value) => { change({ [key]: value }); setPopup(null); }} />}
    </div>;
  };

  const nodeOptions = [...new Set(matchingModels(data, filters, 'node').flatMap((model) => model.nodes))].sort((a, b) => a.localeCompare(b, 'ru'));
  const factoryCaption = filters.factories.size === 1
    ? data.factories.find((factory) => filters.factories.has(factory.id))?.name
    : filters.factories.size ? `Выбрано: ${filters.factories.size}` : 'Все заводы';

  return <section className="filter-card panel" aria-labelledby="filters-title" ref={region}>
    <div className="filter-heading">
      <h2 id="filters-title">Фильтры</h2>
      <button className="text-button" onClick={() => { setPopup(null); reset(); }}><span aria-hidden="true">↺</span> Сбросить фильтры</button>
    </div>
    <div className="filter-grid">
      {dateField('failures', 'Период поломок', 'failurePeriod')}
      {dateField('costs', 'Период затрат', 'costPeriod')}
      <div className="field popup-field" data-popup="factories">
        <span id="factory-filter-label">Завод-изготовитель</span>
        <button className="field-button" type="button" aria-labelledby="factory-filter-label factory-filter-choice"
          aria-expanded={popup === 'factories'} onClick={() => setPopup(popup === 'factories' ? null : 'factories')}>
          <span id="factory-filter-choice">{factoryCaption}</span><i className="chevron" aria-hidden="true" />
        </button>
        {popup === 'factories' && <div className="popover factory-popover">
          <div className="popover-heading"><strong>Заводы по направлениям</strong>
            <button type="button" className="text-button" onClick={() => change({ factories: new Set() })}>Сбросить выбор</button></div>
          <div className="factory-options">
            {data.directions.map((direction) => {
              const factories = data.factories.filter((factory) => factory.directions.includes(direction.id));
              const ids = factories.map((factory) => factory.id);
              const selected = ids.filter((id) => filters.factories.has(id)).length;
              return <div className="factory-group" key={direction.id}>
                <Checkbox label={direction.name} checked={selected === ids.length} mixed={selected > 0 && selected < ids.length}
                  change={() => change({ factories: toggleFactories(filters.factories, ids) })} />
                {factories.map((factory) => <Checkbox key={factory.id} label={factory.name} checked={filters.factories.has(factory.id)}
                  change={() => change({ factories: toggleFactories(filters.factories, [factory.id]) })} />)}
              </div>;
            })}
          </div>
          <div className="popover-actions"><span>{filters.factories.size ? `Выбрано заводов: ${filters.factories.size}` : 'Показаны все заводы'}</span>
            <button type="button" className="primary-button" onClick={() => setPopup(null)}>Готово</button></div>
        </div>}
      </div>
      <SelectField label="Модель станка" id="model-filter" value={filters.model} onChange={(model) => change({ model })}>
        <option value="">Все модели</option>
        {matchingModels(data, filters, 'model').map((model) => <option key={model.id} value={model.id}>
          {model.name} · {data.factories.find((factory) => factory.id === model.factoryId)?.name}
        </option>)}
      </SelectField>
      <SelectField label="Узел станка" id="node-filter" value={filters.node} onChange={(node) => change({ node })}>
        <option value="">Все узлы</option>{nodeOptions.map((node) => <option key={node}>{node}</option>)}
      </SelectField>
      <SelectField label="Направление деятельности" id="direction-filter" value={filters.direction} onChange={(direction) => change({ direction })}>
        <option value="">Все направления</option>{data.directions.map((direction) => <option value={direction.id} key={direction.id}>{direction.name}</option>)}
      </SelectField>
    </div>
  </section>;
}
