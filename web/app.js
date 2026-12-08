function element(tag, value = "", className = "") {
  const node = document.createElement(tag);
  node.textContent = value;
  if (className) node.className = className;
  return node;
}

function link(text, href) {
  const anchor = element("a", text);
  anchor.href = href;
  return anchor;
}

function describe(label, value) {
  const p = element("p");
  p.append(element("strong", label + " "), value);
  return p;
}

async function main() {
  const response = await fetch("./catalog.json");
  if (!response.ok) throw new Error("The catalog could not be loaded.");
  const data = await response.json();
  const byId = Object.fromEntries(data.papers.map(paper => [paper.id, paper]));
  const byStatus = Object.fromEntries(data.statuses.map(status => [status.id, status]));
  document.querySelector("#scope").append(
    `An audit of ${data.papers.length} papers against `,
    link(data.projectName, data.repository),
    " (FQFP). ",
    data.scope,
  );
  document.querySelector("#method-note").textContent = data.method;
  const commit = document.querySelector("#commit");
  commit.textContent = data.commit;
  commit.href = data.repository + "/commit/" + data.commit;
  document.querySelector("#date").textContent = data.auditDate;

  function citations(sources) {
    const list = element("ul", "", "citations");
    for (const source of sources) {
      const item = element("li");
      item.append(link(source.paper + " · " + source.location, byId[source.paper].url + (source.anchor || "")));
      list.append(item);
    }
    return list;
  }

  function declarations(entries) {
    const list = element("ul", "", "declarations");
    for (const entry of entries) {
      const item = element("li");
      const code = element("code", entry.name);
      if (entry.url) {
        const anchor = link("", entry.url);
        anchor.append(code);
        item.append(anchor);
      } else {
        item.append(code, element("span", entry.note, "candidate"));
      }
      list.append(item);
    }
    return list;
  }

  const totals = document.querySelector("#totals");
  const guide = document.querySelector("#status-guide");
  for (const status of data.statuses) {
    const total = element("div", "", "total");
    total.append(element("strong", data.results.filter(result => result.status === status.id).length), status.label);
    totals.append(total);
    guide.append(element("dt", status.label), element("dd", status.description));
  }

  for (const paper of data.papers) {
    const item = element("li");
    item.append(link("arXiv:" + paper.id, paper.url), element("h3", paper.title), element("p", paper.authors, "meta"));
    if (paper.journalUrl) item.append(link("Journal version", paper.journalUrl));
    document.querySelector("#paper-list").append(item);
  }

  for (const issue of data.issues) {
    const card = element("article", "", "issue");
    card.append(element("p", issue.kind, "family"), element("h3", issue.title), element("p", issue.evidence), citations(issue.sources), declarations(issue.lean));
    if (issue.reference) card.append(link(issue.reference.label, issue.reference.url));
    document.querySelector("#issue-list").append(card);
  }

  const filters = document.querySelector("#filters");
  const output = document.querySelector("#rows");
  function setOptions(name, label, pairs) {
    const select = filters.elements.namedItem(name);
    select.add(new Option(label, ""));
    for (const [value, text] of pairs) select.add(new Option(text, value));
  }
  const formulas = [...new Set(data.results.map(result => result.formula))];
  setOptions("formula", "All formulas", formulas.map(formula => [formula, formula]));
  setOptions("paper", "All papers", data.papers.map(paper => [paper.id, paper.id]));
  setOptions("status", "All statuses", data.statuses.map(status => [status.id, status.label]));

  const rows = data.results.map(result => {
    const row = element("tr");
    row.id = result.id;
    const title = element("td");
    title.append(
      element("p", result.formula, "family"),
      element("h3", result.conclusion, "result-title"),
      element("p", result.summary, "result-summary"),
    );

    const sources = element("td");
    sources.dataset.label = "Paper and assumptions";
    sources.append(citations(result.sources), element("p", result.assumptions, "assumptions"));
    const progress = element("td");
    progress.dataset.label = "Progress";
    progress.append(element("span", byStatus[result.status].label, "badge " + result.status));
    progress.append(element("p", result.progress));
    if (result.remaining) progress.append(describe("Remaining", result.remaining));

    const lean = element("td");
    lean.dataset.label = "Lean declarations";
    lean.append(result.lean.length ? declarations(result.lean) : element("p", "No declaration located at this commit.", "meta"));
    if (result.dependency) {
      const detail = element("details");
      detail.append(element("summary", "Proof dependencies"), element("p", result.dependency));
      lean.append(detail);
    }
    row.append(title, sources, progress, lean);
    return { result, row };
  });

  function render() {
    const { formula, paper, status } = Object.fromEntries(new FormData(filters));
    const visible = rows.filter(({ result }) =>
      (!formula || result.formula === formula) &&
      (!paper || result.sources.some(source => source.paper === paper)) &&
      (!status || result.status === status));
    output.replaceChildren(...visible.map(entry => entry.row));
    document.querySelector("#count").textContent = visible.length + " of " + rows.length + " results";
    document.querySelector("#empty").hidden = visible.length > 0;
  }
  filters.addEventListener("change", render);
  filters.addEventListener("reset", () => requestAnimationFrame(render));
  filters.addEventListener("submit", event => event.preventDefault());
  render();
}

main().catch(error => {
  document.querySelector("#count").textContent = error.message;
});
