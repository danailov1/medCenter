export function validateDoctorCollection(doctors) {
  const isValid = Array.isArray(doctors);
  return {
    isValid,
    error: isValid ? "" : "Doctor list is not available.",
  };
}
