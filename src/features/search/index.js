import { initSearchController } from "./controller.js";

export function initSearchFeature({ formElement, resultsRoot, errorElement }) {
  initSearchController(formElement, resultsRoot, errorElement);
}
