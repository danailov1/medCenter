export function renderDoctorCards(rootElement, doctors) {
  rootElement.innerHTML = doctors
    .map(
      (doctor) => `
      <article class="card" id="doctor-${doctor.id}" aria-label="${doctor.fullName}">
        <p class="card__tag">${doctor.specialties.join(", ")}</p>
        <h3>${doctor.fullName}</h3>
        <p>${doctor.bio}</p>
      </article>
    `,
    )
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
          <h3>${doctor.fullName}</h3>
          <p>${doctorHours.dayOfWeek}</p>
          <p>${doctorHours.startTime} - ${doctorHours.endTime}</p>
          <p>Break: ${doctorHours.breaks.join(", ")}</p>
        </article>
      `;
    })
    .join("");
}
