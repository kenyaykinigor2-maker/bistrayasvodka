from datetime import date, timedelta
import json
from pathlib import Path
from random import Random


ROOT = Path(__file__).resolve().parents[1]
DIRECTIONS = [
    ("sheet", "Листообработка", "ЛО", ["Лазерная головка", "Гидравлика", "Система подачи", "Контроллер"]),
    ("metal", "Металлорежущие", "МР", ["Шпиндель", "Редуктор", "Система охлаждения", "Подшипники"]),
    ("cnc", "ЧПУ", "ЧПУ", ["Шпиндель", "Сервопривод", "Контроллер", "Направляющие"]),
    ("furniture", "Мебель", "МБ", ["Система подачи", "Прижимной узел", "Датчики", "Направляющие"]),
    ("nansing", "Нансинг", "НС", ["Клеевой узел", "Система подачи", "Датчики", "Прижимной узел"]),
    ("wood", "Деревообработка", "ДО", ["Шпиндель", "Режущий узел", "Редуктор", "Система охлаждения"]),
]
FACTORIES = [
    ("Мехатрон Север", [0, 2], 29, 1.4), ("ПромЛазер", [0], 25, 1.65),
    ("Вектор Станко", [0, 1], 27, 0.52), ("ЛистТех", [0], 18, 0.74),
    ("Гидроформ", [0], 8, 1.45), ("МеталлПроект", [1], 24, 1.55),
    ("Резец Маш", [1, 2], 16, 0.60), ("ТочМех", [1], 10, 0.8),
    ("ФрезерКомплект", [1], 5, 2.1), ("Контур ЧПУ", [2], 20, 1.5),
    ("Интегра Маш", [2], 11, 0.7), ("Ось Привод", [2], 7, 0.58),
    ("МебельМеханика", [3, 4], 22, 1.32), ("Кромка Тех", [3], 12, 0.61),
    ("Формат Системы", [3], 13, 0.89), ("Плита Сервис", [3], 4, 0.85),
    ("Нансинг Системы", [4], 19, 1.35), ("КромЛайн", [4], 15, 0.9),
    ("Панель Авто", [4, 5], 9, 0.62), ("ЛесМех", [5], 20, 1.9),
    ("Стружка Про", [5], 12, 0.76), ("Тайга Станко", [5], 6, 1.7),
]
CATEGORIES = [
    ("Покупка запчастей", 18500), ("Командировочные", 8200),
    ("Работы инженера", 11500), ("Доставка", 3300),
    ("Услуги сторонних организаций", 15400),
]


def generate():
    rng = Random(753)
    start = date(2025, 1, 1)
    cutoff = date(2026, 11, 20)
    directions = [{"id": row[0], "name": row[1]} for row in DIRECTIONS]
    factories, models, machines, failures, expenses = [], [], [], [], []

    for factory_index, (name, groups, defect_percent, expense_scale) in enumerate(FACTORIES, 1):
        factory_id = f"f{factory_index:02}"
        factories.append({"id": factory_id, "name": name, "directions": [DIRECTIONS[i][0] for i in groups]})
        for group in groups:
            direction, _, prefix, vocabulary = DIRECTIONS[group]
            for model_index in range(2):
                model_id = f"{factory_id}-{direction}-{model_index + 1}"
                nodes = vocabulary[:3] if model_index == 0 else vocabulary[1:]
                models.append({"id": model_id, "name": f"{prefix}-{factory_index * 10 + 100 + model_index * 5}",
                               "factoryId": factory_id, "directionId": direction, "nodes": nodes})
                count = rng.randint(12, 22)
                defective = set(rng.sample(range(count), max(1, round(count * defect_percent / 100))))
                for unit_index in range(count):
                    serial = f"EQ-{factory_index:02}{group + 1}{model_index + 1}-{unit_index + 1:03}"
                    shipped = start + timedelta(days=rng.randrange(510))
                    machines.append({"serial": serial, "modelId": model_id, "shipped": shipped.isoformat()})
                    confirmed = unit_index in defective
                    if not confirmed and rng.random() > 0.09:
                        continue
                    repeats = 2 if confirmed and rng.random() < 0.27 else 1
                    broken = shipped + timedelta(days=rng.randint(15, 150))
                    for _ in range(repeats):
                        if broken > cutoff:
                            break
                        node = rng.choice(nodes)
                        repaired_under_warranty = (confirmed and rng.random() < 0.88) or rng.random() < 0.10
                        failure_id = f"B-{len(failures) + 1:04}"
                        failures.append({"id": failure_id, "serial": serial, "date": broken.isoformat(),
                                         "node": node, "confirmed": confirmed,
                                         "warrantyRepaired": repaired_under_warranty})
                        if repaired_under_warranty:
                            for category, base_amount in rng.sample(CATEGORIES, rng.randint(1, 4)):
                                spent = broken + timedelta(days=rng.randint(0, 45))
                                if spent <= cutoff:
                                    expenses.append({"id": f"R-{len(expenses) + 1:04}", "serial": serial,
                                                     "failureId": failure_id, "date": spent.isoformat(),
                                                     "node": node if rng.random() < 0.80 else None,
                                                     "category": category,
                                                     "amount": round(base_amount * expense_scale * rng.uniform(0.7, 1.4) / 10) * 10})
                        broken += timedelta(days=rng.randint(25, 95))

    return dict(directions=directions, factories=factories, models=models,
                machines=machines, failures=failures, expenses=expenses)


if __name__ == "__main__":
    destination = ROOT / "public" / "api" / "demo.json"
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(json.dumps(generate(), ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
