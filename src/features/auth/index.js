import { initAuthController } from "./controller.js";

export function initAuthFeature({ formElement, badgeElement, feedbackElement }) {
  initAuthController(formElement, badgeElement, feedbackElement);
}
