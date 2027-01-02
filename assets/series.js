// Series pages (ADR-070): marks passed steps, highlights the next one and adds
// its countdown. The page is complete without this. Loaded after logic.js.
document.querySelectorAll(".schedule").forEach((table) => {
  const now = Date.now();
  const featured = table.closest(".is-featured");
  let next = null;
  table.querySelectorAll("tr[data-instant]").forEach((row) => {
    if (stepIsOver({ time: Date.parse(row.dataset.until), estimated: "estimated" in row.dataset }, now)) {
      row.classList.add("is-passed");
      row.querySelector(".state").textContent = "Passed";
    } else if (!next) {
      next = row;
    }
  });
  if (!featured || !next) return;
  const start = Date.parse(next.dataset.instant);
  const estimated = "estimated" in next.dataset;
  const overdue = estimated && Date.parse(next.dataset.until) <= now;
  const left = overdue ? "any day now" : start <= now ? "now" : countdownText(start, now, estimated, "dayOnly" in next.dataset);
  next.classList.add("is-next");
  next.querySelector(".state").textContent = "Next";
  const line = featured.querySelector(".next");
  const time = document.createElement("span");
  time.textContent = left;
  line.append(`${next.querySelector("th").textContent}: `, time, start <= now ? "" : " left");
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
