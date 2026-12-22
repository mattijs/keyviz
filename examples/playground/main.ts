declare const __KEYVIZ_IS_PRIVATE__: boolean;

const button = document.querySelector("button");
const status = document.querySelector('[role="status"]');

if (!button || !status) {
  throw new Error("Package check controls are missing.");
}

button.addEventListener("click", () => {
  status.textContent = __KEYVIZ_IS_PRIVATE__
    ? "Keyviz is a private package."
    : "Package privacy check failed.";
});
button.disabled = false;
