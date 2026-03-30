import { initAppointmentsFeature } from "../features/appointments/index.js";
import { initDoctorsFeature } from "../features/doctors/index.js";
import { initSearchFeature } from "../features/search/index.js";
import { initServicesFeature } from "../features/services/index.js";

function requireElement(selector) {
  const element = document.querySelector(selector);
  if (!element) {
    throw new Error(`Missing required element: ${selector}`);
  }

  return element;
}

async function bootstrap() {
  await initServicesFeature({
    listRoot: requireElement("#services-list"),
    filtersRoot: requireElement("#service-filters"),
  });

  await initDoctorsFeature({
    doctorsRoot: requireElement("#doctors-list"),
    hoursRoot: requireElement("#hours-list"),
  });

  initSearchFeature({
    formElement: requireElement("#search-form"),
    resultsRoot: requireElement("#search-results"),
    errorElement: requireElement("#search-error"),
  });

  await initAppointmentsFeature({
    formElement: requireElement("#booking-form"),
    feedbackElement: requireElement("#booking-feedback"),
  });
}

bootstrap().catch((error) => {
  // Keep technical details in console while showing a safe fallback in UI.
  console.error("Application bootstrap failed", error);
});
