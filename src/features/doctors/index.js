import { initDoctorsController } from "./controller.js";

export async function initDoctorsFeature({ doctorsRoot, hoursRoot }) {
  await initDoctorsController(doctorsRoot, hoursRoot);
}
