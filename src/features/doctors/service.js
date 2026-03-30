import { fetchDoctors, fetchWorkingHours } from "./repository.js";
import { validateDoctorCollection } from "./validators.js";

export async function listDoctorsWithHours() {
  const doctors = await fetchDoctors();
  const validation = validateDoctorCollection(doctors);

  if (!validation.isValid) {
    throw new Error(validation.error);
  }

  const workingHours = await fetchWorkingHours();
  return { doctors, workingHours };
}
