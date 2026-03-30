import { initAppointmentsController } from "./controller.js";

export async function initAppointmentsFeature({ formElement, feedbackElement }) {
  await initAppointmentsController(formElement, feedbackElement);
}
