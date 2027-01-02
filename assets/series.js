// Series pages (ADR-070): marks passed steps, highlights the next one and adds
// its countdown. The page is complete without this. Loaded after logic.js.
document.querySelectorAll(".schedule").forEach((table) => {
  const now = Date.now();
  const open = [];
  const closed = new Set();  // papers whose required first step is over
  table.querySelectorAll("tr[data-instant]").forEach((row) => {
    const { type, gateFor, instant, until } = row.dataset;
    const grace = Number(row.dataset.grace);
    if (stepIsOver({ time: Date.parse(until), grace }, now)) {
      row.classList.add("is-passed");
      row.querySelector(".state").textContent = "Passed";
      closed.add(gateFor);
    } else {
      open.push({ row, type, gateFor, grace, time: Date.parse(instant), overdue: Date.parse(until) <= now });
    }
  });
  const featured = table.closest(".is-featured");
  // As in the list: what is due first at the latest, and a paper after its required first step.
  const next = open.filter((step) => !open.some((gate) => gate.gateFor === step.type) && !(step.overdue && closed.has(step.type)))
    .sort((a, b) => latestTime(a) - latestTime(b))[0];
  if (!featured || !next) return;
  const { row, overdue, time } = next;
  const left = overdue ? "any day now" : time <= now ? "now" : countdownText(time, now, "estimated" in row.dataset, "dayOnly" in row.dataset);
  row.classList.add("is-next");
  row.querySelector(".state").textContent = "Next";
  const line = featured.querySelector(".next");
  const node = document.createElement("span");
  node.textContent = left;
  line.append(`${row.querySelector("th").textContent}: `, node, time <= now ? "" : " left");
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
