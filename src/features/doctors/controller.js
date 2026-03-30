import { listDoctorsWithHours } from "./service.js";
import { renderDoctorCards, renderHours } from "./view.js";

export async function initDoctorsController(doctorsRoot, hoursRoot) {
  const { doctors, workingHours } = await listDoctorsWithHours();
  renderDoctorCards(doctorsRoot, doctors);
  renderHours(hoursRoot, doctors, workingHours);
}
