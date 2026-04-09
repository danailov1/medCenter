import { t, translateField, translateList } from "../../i18n/index.js";

export function renderDoctorCards(rootElement, doctors) {
  if (!doctors.length) {
    rootElement.innerHTML = `<p class="history-empty">${t("doctors.empty")}</p>`;
    return;
  }

  rootElement.innerHTML = doctors
    .map((doctor) => {
      const specialties = translateList(doctor, "specialties").length
        ? translateList(doctor, "specialties").join(", ")
        : t("common.generalPractice");

      return `
      <article class="card" id="doctor-${doctor.id}" aria-label="${translateField(doctor, "fullName")}">
        <p class="card__tag">${specialties}</p>
        <h3>${translateField(doctor, "fullName")}</h3>
        <p>${translateField(doctor, "bio")}</p>
        <p class="card__meta">${t("doctors.cardMeta")}</p>
      </article>
    `;
    })
    .join("");
}

export function renderHours(rootElement, doctors, workingHours) {
  rootElement.innerHTML = doctors
    .map((doctor) => {
      const doctorHours = workingHours.find((entry) => entry.doctorId === doctor.id);
      if (!doctorHours) {
        return "";
      }

      return `
        <article class="hours-card" id="hours-${doctor.id}">
          <h3>${translateField(doctor, "fullName")}</h3>
          <p>${doctorHours.dayOfWeek}</p>
          <p>${doctorHours.startTime} - ${doctorHours.endTime}</p>
          <p>Break: ${doctorHours.breaks.join(", ")}</p>
        </article>
      `;
    })
    .join("");
}
