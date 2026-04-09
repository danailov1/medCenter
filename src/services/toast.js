const TOAST_LIFETIME_MS = 4200;

let toastContainer = null;

function ensureToastContainer() {
  if (toastContainer instanceof HTMLElement) {
    return toastContainer;
  }

  toastContainer = document.createElement("div");
  toastContainer.className = "toast-stack";
  toastContainer.setAttribute("aria-live", "polite");
  toastContainer.setAttribute("aria-atomic", "false");
  document.body.appendChild(toastContainer);
  return toastContainer;
}

function removeToast(toastElement) {
  if (!(toastElement instanceof HTMLElement)) {
    return;
  }

  toastElement.classList.remove("is-visible");
  window.setTimeout(() => {
    toastElement.remove();
  }, 180);
}

export function showToast(message, options = {}) {
  const normalizedMessage = String(message || "").trim();
  if (!normalizedMessage) {
    return null;
  }

  const tone = String(options.tone || "info").trim() || "info";
  const lifetimeMs = Number(options.duration || TOAST_LIFETIME_MS);
  const container = ensureToastContainer();
  const toastElement = document.createElement("article");
  const closeButton = document.createElement("button");
  const textElement = document.createElement("p");

  toastElement.className = `toast toast--${tone}`;
  textElement.className = "toast__message";
  textElement.textContent = normalizedMessage;

  closeButton.type = "button";
  closeButton.className = "toast__close";
  closeButton.setAttribute("aria-label", "Dismiss notification");
  closeButton.textContent = "Close";
  closeButton.addEventListener("click", () => removeToast(toastElement));

  toastElement.append(textElement, closeButton);
  container.appendChild(toastElement);

  window.requestAnimationFrame(() => {
    toastElement.classList.add("is-visible");
  });

  window.setTimeout(() => {
    removeToast(toastElement);
  }, Number.isFinite(lifetimeMs) && lifetimeMs > 0 ? lifetimeMs : TOAST_LIFETIME_MS);

  return toastElement;
}

export function showSuccessToast(message, options = {}) {
  return showToast(message, { ...options, tone: "success" });
}

export function showErrorToast(message, options = {}) {
  return showToast(message, { ...options, tone: "error" });
}

export function showInfoToast(message, options = {}) {
  return showToast(message, { ...options, tone: "info" });
}
