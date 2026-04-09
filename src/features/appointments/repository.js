import {
  acceptAppointmentProposalInFirebase,
  cancelAppointmentInFirebase,
  createAppointmentInFirebase,
  declineAppointmentProposalInFirebase,
  fetchAppointmentsFromFirebase,
  fetchDoctorAppointmentsFromFirebase,
  fetchPatientAppointmentsFromFirebase,
  proposeAppointmentRescheduleInFirebase,
  rescheduleAppointmentInFirebase,
  updateAppointmentStatusInFirebase,
} from "../../firebase/appointments-adapter.js";

export async function fetchAppointmentsForScope(scope) {
  if (scope?.role === "patient") {
    return fetchPatientAppointmentsFromFirebase(scope.uid);
  }

  if (scope?.role === "doctor") {
    return fetchDoctorAppointmentsFromFirebase(scope.doctorId);
  }

  if (scope?.role === "super_admin") {
    return fetchAppointmentsFromFirebase();
  }

  return [];
}

export async function fetchAppointments() {
  return fetchAppointmentsFromFirebase();
}

export async function createAppointment(appointment) {
  return createAppointmentInFirebase(appointment);
}

export async function cancelAppointment(appointmentId, scope) {
  return cancelAppointmentInFirebase(appointmentId, scope);
}

export async function rescheduleAppointment(appointmentId, scope, date, time) {
  return rescheduleAppointmentInFirebase(appointmentId, scope, date, time);
}

export async function proposeAppointmentReschedule(appointmentId, scope, date, time) {
  return proposeAppointmentRescheduleInFirebase(appointmentId, scope, date, time);
}

export async function acceptAppointmentProposal(appointmentId, scope) {
  return acceptAppointmentProposalInFirebase(appointmentId, scope);
}

export async function declineAppointmentProposal(appointmentId, scope) {
  return declineAppointmentProposalInFirebase(appointmentId, scope);
}

export async function updateAppointmentStatus(appointmentId, scope, status, meta = {}) {
  return updateAppointmentStatusInFirebase(appointmentId, scope, status, meta);
}
