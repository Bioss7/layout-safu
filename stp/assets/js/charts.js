// Адаптация диаграмм главной: самостоятельные экземпляры Chart.js в карточках СТП.
(() => {
  // Дожидается локальных шрифтов и подключает столбчатую и кольцевую диаграммы.
  async function initCharts() {
    const canvases = document.querySelectorAll(".js-stat-card-chart");

    if (!canvases.length) return;

    if (typeof Chart === "undefined") {
      console.warn("Графики СТП: Chart.js недоступен, данные сохранены в описаниях и легенде.");
      return;
    }

    await document.fonts.ready;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const charts = [];
    const styles = getComputedStyle(canvases[0]);
    const fontFamily = styles.fontFamily;
    const labelColor = styles.color;
    const BRAND = {
      blue: styles.getPropertyValue("--stp-accent").trim(),
    };

    // Формат чисел: 1 870, 70.3 → 70,3
    const fmt = (v) => new Intl.NumberFormat("ru-RU").format(v);

    // Формат в рубли: 70268872.71 → 70 268 872,71 ₽
    const fmtRub = (v) =>
      new Intl.NumberFormat("ru-RU", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(v) + " ₽";

    canvases.forEach((canvas) => {
      if (Chart.getChart(canvas)) return;

      const type = canvas.dataset.chart;
      const labels = canvas.dataset.labels?.split(",").map((label) => label.trim()) ?? [];
      const values = canvas.dataset.values?.split(",").map(Number) ?? [];
      const colors = canvas.dataset.colors?.split(",") ?? [BRAND.blue];

      const common = {
        responsive: true,
        maintainAspectRatio: false,
        animation: reducedMotion.matches ? false : { duration: 1000 },
        font: { family: fontFamily, weight: "400", size: 12 },
        color: labelColor,
        plugins: {
          legend: { display: type === "doughnut" || type === "pie" },
          tooltip: {
            bodyFont: { family: fontFamily, size: 12, weight: "400" },
            titleFont: { family: fontFamily, size: 12, weight: "600" },
            callbacks: {
              label: (ctx) => ` ${ctx.label}: ${fmt(ctx.parsed.y ?? ctx.parsed)}`,
            },
          },
        },
      };

      let config;

      if (type === "bar") {
        config = {
          type: "bar",
          data: {
            labels,
            datasets: [
              {
                data: values,
                label: canvas.dataset.label,
                backgroundColor: BRAND.blue,
                borderRadius: 0,
                barThickness: "flex",
                maxBarThickness: 48,
              },
            ],
          },
          options: {
            ...common,
            layout: {
              padding: {
                top: 50,
              },
            },
            plugins: {
              ...common.plugins,
              legend: { display: false },
            },
            scales: {
              x: {
                display: true,
                grid: { display: false },
                border: { display: false },
                ticks: {
                  color: labelColor,
                  font: {
                    family: fontFamily,
                    size: 12,
                    weight: "400",
                  },
                },
              },
              y: {
                display: false,
                beginAtZero: true,
                grid: { display: false },
                border: { display: false },
              },
            },
          },
          plugins: [
            {
              id: "barValueLabels",

              // Рисует подписи значений поверх готовых столбцов диаграммы.
              afterDatasetsDraw(chart) {
                const { ctx } = chart;
                const meta = chart.getDatasetMeta(0);

                ctx.save();
                ctx.font = `400 12px ${fontFamily}`;
                ctx.fillStyle = labelColor;
                ctx.textAlign = "center";
                ctx.textBaseline = "bottom";

                meta.data.forEach((bar, i) => {
                  const value = chart.data.datasets[0].data[i];

                  ctx.fillText(fmt(value), bar.x, bar.y - 6);
                });

                ctx.restore();
              },
            },
          ],
        };
      }

      if (type === "doughnut") {
        config = {
          type: "doughnut",
          data: {
            labels,
            datasets: [{ data: values, backgroundColor: colors, borderWidth: 0, hoverOffset: 4 }],
          },
          options: {
            ...common,
            responsive: true,
            maintainAspectRatio: false,
            cutout: "65%",
            plugins: {
              ...common.plugins,
              legend: { display: false },
              tooltip: {
                ...common.plugins.tooltip,
                // В canvas 140px название остаётся в заголовке, сумма — отдельной строкой.
                displayColors: false,
                callbacks: { label: (ctx) => fmtRub(ctx.parsed) },
              },
            },
          },
        };
      }

      if (config) charts.push(new Chart(canvas, config));
    });

    if (!charts.length) return;

    // Отключает движение при смене системной настройки без потери данных графиков.
    reducedMotion.addEventListener("change", () => {
      charts.forEach((chart) => {
        chart.options.animation = reducedMotion.matches ? false : { duration: 1000 };
        chart.update("none");
      });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initCharts, { once: true });
  } else {
    initCharts();
  }
})();
