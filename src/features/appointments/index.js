import { initAppointmentsController } from "./controller.js";

export async function initAppointmentsFeature({
  formElement,
  feedbackElement,
  historyFormElement,
  historyFeedbackElement,
  historyRootElement,
}) {
  await initAppointmentsController(
    formElement,
    feedbackElement,
    historyFormElement,
    historyFeedbackElement,
    historyRootElement,
  );
}
