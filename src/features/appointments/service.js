import { combineDateAndTime, isAtLeastHoursAway, normalizeDateInput, normalizeTimeInput } from "../../utils/date-time.js";
import { getAuthState } from "../auth/service.js";
import { fetchClinicConfig } from "../auth/repository.js";
import { fetchDoctors, fetchWorkingHours } from "../doctors/repository.js";
import { fetchAllServices, fetchServices } from "../services/repository.js";
import { validateAppointmentInput } from "./validators.js";
import {
  APPOINTMENT_INVALID_STATE_ERROR_CODE,
  APPOINTMENT_ACCESS_DENIED_ERROR_CODE,
  APPOINTMENT_CONFLICT_ERROR_CODE,
  APPOINTMENT_NOT_FOUND_ERROR_CODE,
  APPOINTMENT_RATE_LIMIT_ERROR_CODE,
} from "../../firebase/appointments-adapter.js";
import {
  acceptAppointmentProposal,
  cancelAppointment,
  createAppointment,
  declineAppointmentProposal,
  fetchAppointments,
  fetchAppointmentsForScope,
  proposeAppointmentReschedule,
  rescheduleAppointment,
  updateAppointmentStatus,
} from "./repository.js";
import { trackBookingEvent } from "../../services/telemetry.js";
import { t } from "../../i18n/index.js";

function getRoleScope(authState = getAuthState()) {
  return {
    role: authState.role,
    uid: authState.uid,
    doctorId: authState.doctorId,
  };
}

function compareAppointmentAsc(first, second) {
  const firstDate = combineDateAndTime(first.date, first.time)?.getTime() || 0;
  const secondDate = combineDateAndTime(second.date, second.time)?.getTime() || 0;
  return firstDate - secondDate;
}

function getPatientFacingAppointmentDateTime(appointment) {
  return combineDateAndTime(
    appointment?.proposedDate || appointment?.date,
    appointment?.proposedTime || appointment?.time,
  );
}

async function getBookingCatalogContext() {
  const [doctors, services, workingHours] = await Promise.all([
    fetchDoctors(),
    fetchServices("all"),
    fetchWorkingHours(),
  ]);

  return { doctors, services, workingHours };
}

function requireAuthenticatedRole(allowedRoles, failureMessage) {
  const authState = getAuthState();
  if (!allowedRoles.includes(authState.role)) {
    return {
      isSuccess: false,
      message: failureMessage,
      authState,
    };
  }

  return null;
}

function mapBookingInput(rawInput, authState) {
  const patientName = String(rawInput.patientName || authState.fullName || authState.displayName || "").trim();
  const patientContact = String(
    rawInput.patientContact || authState.phone || authState.email || authState.patientContact || "",
  ).trim();

  return {
    patientUid: String(authState.uid || "").trim(),
    patientName,
    patientContact,
    doctorId: String(rawInput.doctorId || "").trim(),
    serviceId: String(rawInput.serviceId || "").trim(),
    date: normalizeDateInput(rawInput.date),
    time: normalizeTimeInput(rawInput.time),
    humanCheck: "8",
    website: "",
    consentAccepted: rawInput.consentAccepted !== false,
  };
}

function mapVisibleAppointmentsForPatient(appointments) {
  const sorted = [...appointments].sort((first, second) => {
    const firstDate = getPatientFacingAppointmentDateTime(first)?.getTime() || 0;
    const secondDate = getPatientFacingAppointmentDateTime(second)?.getTime() || 0;
    return firstDate - secondDate;
  });
  const now = Date.now();
  const upcoming = sorted.filter((appointment) => {
    const date = getPatientFacingAppointmentDateTime(appointment);
    return date instanceof Date && date.getTime() >= now && appointment.status !== "canceled";
  });
  const past = sorted.filter((appointment) => !upcoming.includes(appointment));

  return {
    appointments: sorted,
    upcoming,
    past,
    nextAppointment: upcoming[0] || null,
  };
}

function mapTodaySchedule(appointments) {
  const today = new Date().toISOString().slice(0, 10);
  return appointments
    .filter((appointment) => appointment.date === today)
    .sort(compareAppointmentAsc);
}

async function getClinicConfigWithFallback() {
  return fetchClinicConfig();
}

export async function getBookingFormOptions() {
  const { doctors, services, workingHours } = await getBookingCatalogContext();
  return { doctors, services, workingHours };
}

export async function submitAppointment(rawInput) {
  const authState = getAuthState();
  if (authState.role !== "patient" || !authState.isAuthenticated) {
    return {
      isSuccess: false,
      errors: {},
      message: t("appointments.registerBeforeBooking"),
    };
  }

  const input = mapBookingInput(rawInput, authState);
  let bookingContext;
  let clinicConfig;

  try {
    [bookingContext, clinicConfig] = await Promise.all([
      getBookingCatalogContext(),
      getClinicConfigWithFallback(),
    ]);
  } catch {
    return {
      isSuccess: false,
      errors: {},
      message: t("appointments.bookingOptionsFailed"),
    };
  }

  const validation = validateAppointmentInput(input, bookingContext);
  if (!validation.isValid) {
    return {
      isSuccess: false,
      errors: validation.errors,
      message: t("appointments.checkHighlightedFields"),
    };
  }

  if (!isAtLeastHoursAway(input.date, input.time, clinicConfig.bookingLeadHours || 0)) {
    return {
      isSuccess: false,
      errors: {
        time: t("appointments.bookingLeadField", {
          hours: clinicConfig.bookingLeadHours || 0,
        }),
      },
      message: t("appointments.bookingLeadBlocked"),
    };
  }

  const appointment = {
    patientUid: input.patientUid,
    patientName: input.patientName,
    patientContact: input.patientContact,
    doctorId: input.doctorId,
    serviceId: input.serviceId,
    date: input.date,
    time: input.time,
    status: "requested",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  try {
    await createAppointment(appointment);
    trackBookingEvent("submitted", {
      doctorId: appointment.doctorId,
      serviceId: appointment.serviceId,
      date: appointment.date,
      time: appointment.time,
    });
    return {
      isSuccess: true,
      errors: {},
      message: t("appointments.bookingSubmitted"),
    };
  } catch (error) {
    if (error?.code === APPOINTMENT_CONFLICT_ERROR_CODE) {
      trackBookingEvent("failed", {
        reason: "conflict",
        doctorId: appointment.doctorId,
        serviceId: appointment.serviceId,
        date: appointment.date,
        time: appointment.time,
      });
      return {
        isSuccess: false,
        errors: { time: t("appointments.slotOccupied") },
        message: t("appointments.bookingConflict"),
      };
    }

    if (error?.code === APPOINTMENT_RATE_LIMIT_ERROR_CODE) {
      trackBookingEvent("failed", {
        reason: "rate_limit",
        doctorId: appointment.doctorId,
        serviceId: appointment.serviceId,
      });
      return {
        isSuccess: false,
        errors: {
          time: t("appointments.bookingRateLimitedField"),
        },
        message: t("appointments.bookingRateLimited"),
      };
    }

    const normalizedCode = String(error?.code || "").toLowerCase();
    const reason = normalizedCode.includes("permission")
      ? "permission_denied"
      : (normalizedCode.includes("network") ? "network_error" : "unknown_error");
    trackBookingEvent("failed", {
      reason,
      doctorId: appointment.doctorId,
      serviceId: appointment.serviceId,
    });

    return {
      isSuccess: false,
      errors: {},
      message: t("appointments.bookingSubmitFailed"),
    };
  }
}

export async function loadAppointmentsForCurrentRole() {
  const scope = getRoleScope();
  if (!scope.role || scope.role === "public") {
    return {
      isSuccess: false,
      appointments: [],
      message: t("appointments.signInToViewAppointments"),
    };
  }

  try {
    const appointments = await fetchAppointmentsForScope(scope);
    if (scope.role === "patient") {
      return {
        isSuccess: true,
        ...mapVisibleAppointmentsForPatient(appointments),
        message: appointments.length
          ? t("appointments.appointmentsLoaded")
          : t("appointments.noAppointments"),
      };
    }

    return {
      isSuccess: true,
      appointments,
      message: appointments.length
        ? t("appointments.appointmentsLoaded")
        : t("appointments.noAppointments"),
    };
  } catch {
    return {
      isSuccess: false,
      appointments: [],
      message: t("appointments.appointmentsLoadFailed"),
    };
  }
}

export async function getPatientDashboard() {
  const accessError = requireAuthenticatedRole(
    ["patient"],
    t("appointments.patientDashboardAccess"),
  );
  if (accessError) {
    return {
      isSuccess: false,
      nextAppointment: null,
      timeline: [],
      appointments: [],
      message: accessError.message,
    };
  }

  const result = await loadAppointmentsForCurrentRole();
  if (!result.isSuccess) {
    return {
      isSuccess: false,
      nextAppointment: null,
      timeline: [],
      appointments: [],
      message: result.message,
    };
  }

  return {
    isSuccess: true,
    nextAppointment: result.nextAppointment,
    timeline: result.upcoming.slice(0, 4),
    appointments: result.appointments,
    upcoming: result.upcoming,
    past: result.past,
    message: result.message,
  };
}

export async function getDoctorDashboard() {
  const accessError = requireAuthenticatedRole(
    ["doctor", "super_admin"],
    t("appointments.doctorDashboardAccess"),
  );
  if (accessError) {
    return {
      isSuccess: false,
      todaySchedule: [],
      pendingAppointments: [],
      capacity: null,
      message: accessError.message,
    };
  }

  const [appointments, doctors] = await Promise.all([
    accessError ? [] : fetchAppointmentsForScope(getRoleScope()),
    fetchDoctors({ includeInactive: true }),
  ]);
  const scope = getRoleScope();
  const todaySchedule = mapTodaySchedule(appointments);
  const pendingAppointments = appointments
    .filter((appointment) => appointment.status === "requested")
    .sort(compareAppointmentAsc);
  const currentDoctor = scope.role === "doctor"
    ? doctors.find((doctor) => doctor.doctorId === scope.doctorId)
    : null;
  const plannedCapacity = Number(currentDoctor?.dailyCapacity || 12);

  return {
    isSuccess: true,
    todaySchedule,
    pendingAppointments,
    capacity: {
      total: plannedCapacity,
      used: todaySchedule.filter((appointment) => appointment.status !== "canceled").length,
      pending: pendingAppointments.length,
    },
    message: todaySchedule.length
      ? t("appointments.doctorDashboardLoaded")
      : t("appointments.noAppointmentsToday"),
  };
}

export async function getSuperAdminDashboard() {
  const accessError = requireAuthenticatedRole(
    ["super_admin"],
    t("appointments.superAdminAccess"),
  );
  if (accessError) {
    return {
      isSuccess: false,
      summary: null,
      appointments: [],
      message: accessError.message,
    };
  }

  const [appointments, doctors, services] = await Promise.all([
    fetchAppointments(),
    fetchDoctors({ includeInactive: true }),
    fetchAllServices(),
  ]);

  return {
    isSuccess: true,
    appointments,
    summary: {
      totalAppointments: appointments.length,
      activeDoctors: doctors.filter((doctor) => doctor.active !== false).length,
      services: services.filter((service) => service.active !== false).length,
      pendingAppointments: appointments.filter((appointment) => appointment.status === "requested").length,
    },
    message: t("appointments.superAdminLoaded"),
  };
}

function canPatientManageByPolicy(appointment, clinicConfig) {
  return isAtLeastHoursAway(
    appointment.date,
    appointment.time,
    Number(clinicConfig.cancellationWindowHours || 0),
  );
}

export async function cancelAppointmentRequest(appointmentId) {
  const authState = getAuthState();
  if (!authState.isAuthenticated || authState.role === "public") {
    return {
      isSuccess: false,
      message: t("appointments.signInBeforeManaging"),
    };
  }

  const [appointments, clinicConfig] = await Promise.all([
    fetchAppointmentsForScope(getRoleScope(authState)),
    getClinicConfigWithFallback(),
  ]);
  const appointment = appointments.find((item) => item.id === String(appointmentId || "").trim());

  if (!appointment) {
    return {
      isSuccess: false,
      message: t("appointments.appointmentNotFound"),
    };
  }

  if (authState.role === "patient" && !canPatientManageByPolicy(appointment, clinicConfig)) {
    return {
      isSuccess: false,
      message: t("appointments.cancelPolicy", {
        hours: clinicConfig.cancellationWindowHours || 0,
      }),
    };
  }

  try {
    await cancelAppointment(appointmentId, getRoleScope(authState));
    return {
      isSuccess: true,
      message: t("appointments.appointmentCanceled"),
    };
  } catch (error) {
    if (
      error?.code === APPOINTMENT_NOT_FOUND_ERROR_CODE
      || error?.code === APPOINTMENT_ACCESS_DENIED_ERROR_CODE
    ) {
      return {
        isSuccess: false,
        message: t("appointments.appointmentUpdateDenied"),
      };
    }

    return {
      isSuccess: false,
      message: t("appointments.appointmentCancelFailed"),
    };
  }
}

export async function rescheduleAppointmentRequest(appointmentId, nextDate, nextTime) {
  const authState = getAuthState();
  if (!authState.isAuthenticated || authState.role === "public") {
    return {
      isSuccess: false,
      message: t("appointments.signInBeforeManaging"),
      errors: {},
    };
  }

  const [scopeAppointments, bookingContext, clinicConfig] = await Promise.all([
    fetchAppointmentsForScope(getRoleScope(authState)),
    getBookingCatalogContext(),
    getClinicConfigWithFallback(),
  ]);

  const currentAppointment = scopeAppointments.find((item) => item.id === String(appointmentId || "").trim());
  if (!currentAppointment) {
    return {
      isSuccess: false,
      message: t("appointments.appointmentNotFound"),
      errors: {},
    };
  }

  const normalizedDate = normalizeDateInput(nextDate);
  const normalizedTime = normalizeTimeInput(nextTime);

  if (authState.role === "doctor" || authState.role === "super_admin") {
    if (!["requested", "pending_patient_confirmation"].includes(currentAppointment.status)) {
      return {
        isSuccess: false,
        message: t("appointments.proposeRescheduleOnlyRequested"),
        errors: {},
      };
    }

    if (
      (normalizedDate === currentAppointment.date && normalizedTime === currentAppointment.time)
      || (
        currentAppointment.status === "pending_patient_confirmation"
        && normalizedDate === currentAppointment.proposedDate
        && normalizedTime === currentAppointment.proposedTime
      )
    ) {
      return {
        isSuccess: false,
        message: t("appointments.chooseDifferentSlot"),
        errors: {
          time: t("appointments.chooseDifferentSlot"),
        },
      };
    }

    const validation = validateAppointmentInput({
      patientUid: currentAppointment.patientUid,
      patientName: currentAppointment.patientName,
      patientContact: currentAppointment.patientContact,
      serviceId: currentAppointment.serviceId,
      doctorId: currentAppointment.doctorId,
      date: normalizedDate,
      time: normalizedTime,
      humanCheck: "8",
      website: "",
      consentAccepted: true,
    }, bookingContext);

    if (!validation.isValid) {
      return {
        isSuccess: false,
        message: t("appointments.chooseValidReschedule"),
        errors: {
          date: validation.errors.date || "",
          time: validation.errors.time || "",
        },
      };
    }

    if (!isAtLeastHoursAway(normalizedDate, normalizedTime, clinicConfig.bookingLeadHours || 0)) {
      return {
        isSuccess: false,
        message: t("appointments.bookingLeadBlocked"),
        errors: {
          time: t("appointments.bookingLeadField", {
            hours: clinicConfig.bookingLeadHours || 0,
          }),
        },
      };
    }

    try {
      await proposeAppointmentReschedule(appointmentId, getRoleScope(authState), normalizedDate, normalizedTime);
      return {
        isSuccess: true,
        message: t("appointments.appointmentProposalSent"),
        errors: {},
      };
    } catch (error) {
      if (error?.code === APPOINTMENT_CONFLICT_ERROR_CODE) {
        return {
          isSuccess: false,
          message: t("appointments.bookingConflict"),
          errors: {
            time: t("appointments.slotOccupied"),
          },
        };
      }

      if (
        error?.code === APPOINTMENT_NOT_FOUND_ERROR_CODE
        || error?.code === APPOINTMENT_ACCESS_DENIED_ERROR_CODE
      ) {
        return {
          isSuccess: false,
          message: t("appointments.appointmentUpdateDenied"),
          errors: {},
        };
      }

      if (error?.code === APPOINTMENT_INVALID_STATE_ERROR_CODE) {
        return {
          isSuccess: false,
          message: t("appointments.proposeRescheduleOnlyRequested"),
          errors: {},
        };
      }

      return {
        isSuccess: false,
        message: t("appointments.appointmentRescheduleFailed"),
        errors: {},
      };
    }
  }

  if (authState.role === "patient" && !canPatientManageByPolicy(currentAppointment, clinicConfig)) {
    return {
      isSuccess: false,
      message: t("appointments.reschedulePolicy", {
        hours: clinicConfig.cancellationWindowHours || 0,
      }),
      errors: {},
    };
  }

  if (currentAppointment.status === "pending_patient_confirmation") {
    return {
      isSuccess: false,
      message: t("appointments.resolveProposalBeforeReschedule"),
      errors: {},
    };
  }

  if (normalizedDate === currentAppointment.date && normalizedTime === currentAppointment.time) {
    return {
      isSuccess: false,
      message: t("appointments.chooseDifferentSlot"),
      errors: {
        time: t("appointments.chooseDifferentSlot"),
      },
    };
  }

  const validation = validateAppointmentInput({
    patientUid: currentAppointment.patientUid,
    patientName: currentAppointment.patientName,
    patientContact: currentAppointment.patientContact,
    serviceId: currentAppointment.serviceId,
    doctorId: currentAppointment.doctorId,
    date: normalizedDate,
    time: normalizedTime,
    humanCheck: "8",
    website: "",
    consentAccepted: true,
  }, bookingContext);

  if (!validation.isValid) {
    return {
      isSuccess: false,
      message: t("appointments.chooseValidReschedule"),
      errors: {
        date: validation.errors.date || "",
        time: validation.errors.time || "",
      },
    };
  }

  if (!isAtLeastHoursAway(normalizedDate, normalizedTime, clinicConfig.bookingLeadHours || 0)) {
    return {
      isSuccess: false,
      message: t("appointments.bookingLeadBlocked"),
      errors: {
        time: t("appointments.bookingLeadField", {
          hours: clinicConfig.bookingLeadHours || 0,
        }),
      },
    };
  }

  try {
    await rescheduleAppointment(appointmentId, getRoleScope(authState), normalizedDate, normalizedTime);
    return {
      isSuccess: true,
      message: t("appointments.appointmentRescheduled"),
      errors: {},
    };
  } catch (error) {
    if (error?.code === APPOINTMENT_CONFLICT_ERROR_CODE) {
      return {
        isSuccess: false,
        message: t("appointments.bookingConflict"),
        errors: {
          time: t("appointments.slotOccupied"),
        },
      };
    }

    if (
      error?.code === APPOINTMENT_NOT_FOUND_ERROR_CODE
      || error?.code === APPOINTMENT_ACCESS_DENIED_ERROR_CODE
    ) {
      return {
        isSuccess: false,
        message: t("appointments.appointmentUpdateDenied"),
        errors: {},
      };
    }

    if (error?.code === APPOINTMENT_INVALID_STATE_ERROR_CODE) {
      return {
        isSuccess: false,
        message: t("appointments.resolveProposalBeforeReschedule"),
        errors: {},
      };
    }

    return {
      isSuccess: false,
      message: t("appointments.appointmentRescheduleFailed"),
      errors: {},
    };
  }
}

export async function approveAppointmentRequest(appointmentId) {
  const accessError = requireAuthenticatedRole(
    ["doctor", "super_admin"],
    t("appointments.approveOnlyStaff"),
  );
  if (accessError) {
    return {
      isSuccess: false,
      message: accessError.message,
    };
  }

  const scopeAppointments = await fetchAppointmentsForScope(getRoleScope());
  const currentAppointment = scopeAppointments.find((item) => item.id === String(appointmentId || "").trim());
  if (!currentAppointment) {
    return {
      isSuccess: false,
      message: t("appointments.appointmentUpdateDenied"),
    };
  }

  if (currentAppointment.status === "pending_patient_confirmation") {
    return {
      isSuccess: false,
      message: t("appointments.approveAfterPatientResponse"),
    };
  }

  try {
    await updateAppointmentStatus(appointmentId, getRoleScope(), "approved");
    return {
      isSuccess: true,
      message: t("appointments.appointmentApproved"),
    };
  } catch (error) {
    if (
      error?.code === APPOINTMENT_NOT_FOUND_ERROR_CODE
      || error?.code === APPOINTMENT_ACCESS_DENIED_ERROR_CODE
    ) {
      return {
        isSuccess: false,
        message: t("appointments.appointmentUpdateDenied"),
      };
    }

    if (error?.code === APPOINTMENT_INVALID_STATE_ERROR_CODE) {
      return {
        isSuccess: false,
        message: t("appointments.approveAfterPatientResponse"),
      };
    }

    return {
      isSuccess: false,
      message: t("appointments.appointmentApproveFailed"),
    };
  }
}

export async function rejectAppointmentRequest(appointmentId, rejectionReason = "") {
  const accessError = requireAuthenticatedRole(
    ["doctor", "super_admin"],
    t("appointments.rejectOnlyStaff"),
  );
  if (accessError) {
    return {
      isSuccess: false,
      message: accessError.message,
    };
  }

  try {
    await updateAppointmentStatus(appointmentId, getRoleScope(), "rejected", { rejectionReason });
    return {
      isSuccess: true,
      message: t("appointments.appointmentRejected"),
    };
  } catch (error) {
    if (
      error?.code === APPOINTMENT_NOT_FOUND_ERROR_CODE
      || error?.code === APPOINTMENT_ACCESS_DENIED_ERROR_CODE
    ) {
      return {
        isSuccess: false,
        message: t("appointments.appointmentUpdateDenied"),
      };
    }

    return {
      isSuccess: false,
      message: t("appointments.appointmentRejectFailed"),
    };
  }
}

export async function acceptAppointmentProposalRequest(appointmentId) {
  const accessError = requireAuthenticatedRole(
    ["patient"],
    t("appointments.respondOnlyPatient"),
  );
  if (accessError) {
    return {
      isSuccess: false,
      message: accessError.message,
    };
  }

  try {
    await acceptAppointmentProposal(appointmentId, getRoleScope());
    return {
      isSuccess: true,
      message: t("appointments.appointmentProposalAccepted"),
    };
  } catch (error) {
    if (
      error?.code === APPOINTMENT_NOT_FOUND_ERROR_CODE
      || error?.code === APPOINTMENT_ACCESS_DENIED_ERROR_CODE
    ) {
      return {
        isSuccess: false,
        message: t("appointments.appointmentUpdateDenied"),
      };
    }

    if (error?.code === APPOINTMENT_INVALID_STATE_ERROR_CODE) {
      return {
        isSuccess: false,
        message: t("appointments.appointmentProposalMissing"),
      };
    }

    return {
      isSuccess: false,
      message: t("appointments.appointmentRescheduleFailed"),
    };
  }
}

export async function declineAppointmentProposalRequest(appointmentId) {
  const accessError = requireAuthenticatedRole(
    ["patient"],
    t("appointments.respondOnlyPatient"),
  );
  if (accessError) {
    return {
      isSuccess: false,
      message: accessError.message,
    };
  }

  try {
    await declineAppointmentProposal(appointmentId, getRoleScope());
    return {
      isSuccess: true,
      message: t("appointments.appointmentProposalDeclined"),
    };
  } catch (error) {
    if (
      error?.code === APPOINTMENT_NOT_FOUND_ERROR_CODE
      || error?.code === APPOINTMENT_ACCESS_DENIED_ERROR_CODE
    ) {
      return {
        isSuccess: false,
        message: t("appointments.appointmentUpdateDenied"),
      };
    }

    if (error?.code === APPOINTMENT_INVALID_STATE_ERROR_CODE) {
      return {
        isSuccess: false,
        message: t("appointments.appointmentProposalMissing"),
      };
    }

    return {
      isSuccess: false,
      message: t("appointments.appointmentRescheduleFailed"),
    };
  }
}

export async function loadAppointmentHistory() {
  return loadAppointmentsForCurrentRole();
}
