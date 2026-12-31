// Display exactly the files served to this page, independently of demo startup.
const group = document.querySelector("#source [role=group]");
const preview = document.querySelector("#source pre code");
const status = document.querySelector("#copied");
const copy = document.querySelector("#copy");
async function contents(url) {
  const file = await fetch(url);
  if (!file.ok) throw new Error("Could not load " + url);
  return file.text();
}

async function start() {
  const { pages } = JSON.parse(await contents("../../inventory.json"));
  const directory = new URL(".", location.href).pathname;
  const { sources } = pages.find(({ route }) =>
    directory.endsWith("/" + route),
  );
  const names = [
    "example.js",
    ...sources.filter((name) => name !== "example.js"),
  ];
  if (document.querySelector('link[href="../../example.css"]:not([data-expo-shell])'))
    names.push("example.css");
  const contentsByFile = await Promise.allSettled(
    names.map((name) => {
      if (name === "index.html") return contents("example.html");
      if (name === "example.css") return contents("../../example.css");
      return contents(name);
    }),
  );
  for (const [index, file] of contentsByFile.entries()) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = names[index];
    button.addEventListener("click", () => {
      for (const other of group.children) {
        other.setAttribute("aria-pressed", String(other === button));
      }
      preview.textContent = file.status === "fulfilled" ? file.value : "";
      status.textContent =
        file.status === "fulfilled" ? "" : file.reason.message;
      copy.disabled = file.status === "rejected";
      preview.parentElement.scrollTo(0, 0);
    });
    group.append(button);
  }
  group.firstElementChild.click();
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(preview.textContent);
      status.textContent = "File copied.";
    } catch {
      const selection = getSelection();
      selection.selectAllChildren(preview);
      status.textContent = "Text selected. Copy with Ctrl+C or ⌘C.";
    }
  });
}
start().catch((error) => {
  status.textContent = error.message;
  copy.hidden = true;
});
