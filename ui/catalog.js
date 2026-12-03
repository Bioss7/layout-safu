import pages from "virtual:ui-pages";

const catalog = document.querySelector(".js-catalog");
const total = document.querySelector(".js-catalog-total");
const dateFormat = new Intl.DateTimeFormat("ru-RU", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Asia/Tomsk",
});

// Счётчик обновляется из того же реестра, что и плитки каталога.
if (total) {
  total.textContent = pages.length;
}

// Подтверждённые даты выводятся в часовом поясе проекта, неизвестные — явно отмечаются.
function createDate(label, value) {
  const group = document.createElement("div");
  const term = document.createElement("dt");
  const description = document.createElement("dd");
  const date = value ? new Date(value) : null;

  term.textContent = label;

  if (date && !Number.isNaN(date.getTime())) {
    const time = document.createElement("time");
    time.dateTime = value;
    time.textContent = dateFormat.format(date);
    description.append(time);
  } else {
    description.textContent = "Нет данных";
  }

  group.append(term, description);

  return group;
}

// Порядок реестра сохраняется, каждая страница получает сквозной номер.
pages.forEach((page, index) => {
  const card = document.createElement("article");
  const number = document.createElement("span");
  const heading = document.createElement("h2");
  const link = document.createElement("a");
  const status = document.createElement("p");
  const dates = document.createElement("dl");

  card.className = "catalog__card";
  number.className = "catalog__number";
  number.textContent = `№ ${index + 1}`;
  link.href =
    document.documentElement.dataset.staticPreview === "true" && page.staticUrl
      ? page.staticUrl
      : page.url;
  link.textContent = page.name;
  heading.append(link);
  status.textContent = page.status;
  dates.className = "catalog__dates";
  dates.append(createDate("Создана", page.createdAt), createDate("Изменена", page.updatedAt));
  card.append(number, heading, dates, status);

  if (page.design) {
    const design = document.createElement("a");
    design.href = page.design;
    design.textContent = "Макет Figma";
    card.append(design);
  } else {
    const text = document.createElement("p");
    text.textContent = "Ссылка на макет: нет данных";
    card.append(text);
  }

  catalog.append(card);
});

try {
  const response = await fetch(document.documentElement.dataset.remarksUrl || "/__ui/remarks");

  if (!response.ok) throw new Error();

  const remarks = await response.json();
  document.querySelector(".js-remarks-status").textContent = `Замечаний: ${remarks.length}`;
  remarks.forEach((remark) => {
    const item = document.createElement("li");
    // Данные поступают из единого JSON-реестра; textContent не выполняет их как HTML.
    item.textContent = `${remark.text} (${remark.file}:${remark.line})`;
    document.querySelector(".js-remarks").append(item);
  });
} catch {
  document.querySelector(".js-remarks-status").textContent =
    "Не удалось загрузить JSON-реестр замечаний. Проверьте pnpm project:data:check и доступность локального preview.";
}
