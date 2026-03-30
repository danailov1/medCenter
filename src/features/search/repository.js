import { DOCTORS, SERVICES } from "../../services/catalog-data.js";

const PAGE_RESULTS = [
  {
    id: "page-services",
    title: "Services",
    subtitle: "Catalog",
    description: "Browse all available medical services and categories.",
    keywords: ["services", "catalog", "treatments", "procedures"],
  },
  {
    id: "page-doctors",
    title: "Doctors",
    subtitle: "Team",
    description: "Meet specialists and view doctor profiles.",
    keywords: ["doctors", "team", "specialists", "physicians"],
  },
  {
    id: "page-hours",
    title: "Working Hours",
    subtitle: "Schedule",
    description: "Check clinic and doctor working schedules.",
    keywords: ["hours", "working", "schedule", "open", "closing"],
  },
  {
    id: "page-booking",
    title: "Book Appointment",
    subtitle: "Online Booking",
    description: "Submit an appointment request online with confirmation feedback.",
    keywords: ["book", "booking", "appointment", "reserve", "request"],
  },
];

export async function searchCatalog(query) {
  const normalized = query.toLowerCase();

  const serviceResults = SERVICES.filter(
    (service) =>
      service.active
      && (service.name.toLowerCase().includes(normalized)
        || service.description.toLowerCase().includes(normalized)
        || service.category.toLowerCase().includes(normalized)),
  ).map((service) => ({
    type: "service",
    id: service.id,
    title: service.name,
    subtitle: service.category,
    description: service.description,
  }));

  const doctorResults = DOCTORS.filter(
    (doctor) =>
      doctor.active
      && (doctor.fullName.toLowerCase().includes(normalized)
        || doctor.specialties.join(" ").toLowerCase().includes(normalized)
        || doctor.bio.toLowerCase().includes(normalized)),
  ).map((doctor) => ({
    type: "doctor",
    id: doctor.id,
    title: doctor.fullName,
    subtitle: doctor.specialties.join(", "),
    description: doctor.bio,
  }));

  const pageResults = PAGE_RESULTS.filter(
    (page) =>
      page.title.toLowerCase().includes(normalized)
      || page.subtitle.toLowerCase().includes(normalized)
      || page.description.toLowerCase().includes(normalized)
      || page.keywords.some((keyword) => keyword.toLowerCase().includes(normalized)),
  ).map((page) => ({
    type: "page",
    id: page.id,
    title: page.title,
    subtitle: page.subtitle,
    description: page.description,
  }));

  return [...serviceResults, ...doctorResults, ...pageResults];
}
