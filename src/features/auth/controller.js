import {
  getAuthState,
  signInAsGuest,
  signInAsPatient,
  signInAsStaff,
  subscribeAuthState,
} from "./service.js";

const roleGuidanceText = {
  guest: "Guest mode keeps the app open for exploration. Switch to Patient mode when you are ready to book.",
  patient:
    "Patient mode needs a contact (email or phone). This lets you quickly load and manage your own appointments.",
  staff:
    "Doctor/Staff mode requires the clinic access key. Use this mode to approve, cancel, and reschedule requests.",
};

const roleSubmitLabel = {
  guest: "Continue As Guest",
  patient: "Sign In As Patient",
  staff: "Sign In As Doctor/Staff",
};

function updateRoleSpecificFields(formElement, role) {
  const patientFields = formElement.querySelector('[data-role-fields="patient"]');
  const staffFields = formElement.querySelector('[data-role-fields="staff"]');

  if (patientFields) {
    patientFields.hidden = role !== "patient";
  }

  if (staffFields) {
    staffFields.hidden = role !== "staff";
  }
}

function renderRoleGuidance(role, guidanceElement, submitButton) {
  if (guidanceElement) {
    guidanceElement.textContent = roleGuidanceText[role] || roleGuidanceText.guest;
  }

  if (submitButton) {
    submitButton.textContent = roleSubmitLabel[role] || "Apply Access Mode";
  }
}

function renderAuthState(badgeElement, feedbackElement, authState, feedbackMessage = "") {
  badgeElement.textContent = `${authState.role.toUpperCase()}: ${authState.displayName}`;
  feedbackElement.textContent = feedbackMessage;
  feedbackElement.classList.toggle("booking-feedback--error", false);
  feedbackElement.classList.toggle("booking-feedback--success", Boolean(feedbackMessage));
}

function renderAuthError(feedbackElement, message) {
  feedbackElement.textContent = message;
  feedbackElement.classList.add("booking-feedback--error");
  feedbackElement.classList.remove("booking-feedback--success");
}

export function initAuthController(formElement, badgeElement, feedbackElement) {
  const roleInput = formElement.querySelector('select[name="role"]');
  const guidanceElement = document.querySelector("#auth-guidance");
  const submitButton = formElement.querySelector("[data-auth-submit-label]");

  function setRole(role) {
    if (roleInput instanceof HTMLSelectElement) {
      roleInput.value = role;
    }

    updateRoleSpecificFields(formElement, role);
    renderRoleGuidance(role, guidanceElement, submitButton);
  }

  roleInput?.addEventListener("change", () => {
    setRole(roleInput.value);
  });

  const roleTriggerButtons = document.querySelectorAll("[data-role-trigger]");
  roleTriggerButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const role = String(button.getAttribute("data-role-trigger") || "guest");
      setRole(role);
      roleInput?.focus();
    });
  });

  formElement.addEventListener("submit", (event) => {
    event.preventDefault();
    const formData = new FormData(formElement);

    const role = String(formData.get("role") || "guest").trim();
    const displayName = String(formData.get("displayName") || "").trim();
    const patientContact = String(formData.get("patientContact") || "").trim();
    const staffAccessKey = String(formData.get("staffAccessKey") || "").trim();

    if (role === "guest") {
      const result = signInAsGuest();
      renderAuthState(badgeElement, feedbackElement, result.authState, result.message);
      return;
    }

    if (role === "patient") {
      const result = signInAsPatient(displayName, patientContact);
      if (!result.isSuccess) {
        renderAuthError(feedbackElement, result.message);
        return;
      }

      renderAuthState(badgeElement, feedbackElement, result.authState, result.message);
      return;
    }

    if (role === "staff") {
      const result = signInAsStaff(displayName, staffAccessKey);
      if (!result.isSuccess) {
        renderAuthError(feedbackElement, result.message);
        return;
      }

      renderAuthState(badgeElement, feedbackElement, result.authState, result.message);
    }
  });

  subscribeAuthState((authState) => {
    const roleSelect = formElement.querySelector('select[name="role"]');
    if (roleSelect instanceof HTMLSelectElement) {
      roleSelect.value = authState.role;
      setRole(authState.role);
    }

    const patientContactInput = formElement.querySelector('input[name="patientContact"]');
    if (patientContactInput instanceof HTMLInputElement && authState.role === "patient") {
      patientContactInput.value = authState.patientContact;
    }

    renderAuthState(badgeElement, feedbackElement, authState);
  });

  const current = getAuthState();
  setRole(current.role);
}
