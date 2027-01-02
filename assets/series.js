// Series pages (ADR-070): marks passed steps, highlights the next one and adds
// its countdown. The page is complete without this. Loaded after logic.js.
document.querySelectorAll(".schedule").forEach((table) => {
  const now = Date.now();
  const featured = table.closest(".is-featured");
  let next = null;
  table.querySelectorAll("tr[data-instant]").forEach((row) => {
    const { instant, until } = row.dataset;
    // The two extra weeks of an estimate (ADR-078) are for single dates, not for the days of a meeting.
    const overdue = Date.parse(until) <= now;
    if (overdue && (instant !== until || stepIsOver({ time: Date.parse(until), estimated: "estimated" in row.dataset }, now))) {
      row.classList.add("is-passed");
      row.querySelector(".state").textContent = "Passed";
    } else if (!next) {
      next = { row, overdue, start: Date.parse(instant) };
    }
  });
  if (!featured || !next) return;
  const { row, overdue, start } = next;
  const left = overdue ? "any day now" : start <= now ? "now" : countdownText(start, now, "estimated" in row.dataset, "dayOnly" in row.dataset);
  row.classList.add("is-next");
  row.querySelector(".state").textContent = "Next";
  const line = featured.querySelector(".next");
  const time = document.createElement("span");
  time.textContent = left;
  line.append(`${row.querySelector("th").textContent}: `, time, start <= now ? "" : " left");
  line.hidden = false;
});

document.querySelectorAll("[data-copy-feed]").forEach((button) => {
  button.addEventListener("click", async () => {
    const label = button.textContent;
    try {
      await navigator.clipboard.writeText(button.dataset.copyFeed);
      button.textContent = "Copied";
    } catch (error) {
      window.prompt("Copy this feed address:", button.dataset.copyFeed);
      return;
    }
    setTimeout(() => { button.textContent = label; }, 2000);
  });
});
