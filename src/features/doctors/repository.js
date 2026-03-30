import { DOCTORS, WORKING_HOURS } from "../../services/catalog-data.js";

export async function fetchDoctors() {
  return DOCTORS.filter((doctor) => doctor.active);
}

export async function fetchWorkingHours() {
  return WORKING_HOURS;
}
